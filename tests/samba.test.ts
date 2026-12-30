import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { INSTRUMENTS, INSTRUMENT_KINDS, SONGS, hasChords, hitAt } from '../shared/samba.ts';
import type { Instrument } from '../shared/samba.ts';
import { CHORDS, readStrum } from '../shared/things.ts';
import { AHEAD, Band } from '../src/audio/band.ts';
import type { Hit, Musician } from '../src/audio/band.ts';
import { BEAT_PATHS, beat } from '../src/audio/percussion.ts';
import { measure } from '../src/audio/recordings.ts';
import { cavacoNotes, recordedNotes, recordingPath } from '../src/audio/strings.ts';

it('has a whole part for every instrument of a samba', () => {
  for (const { name, parts, bars } of SONGS) {
    const lengths = new Set(Object.values(parts).map((p) => p.length));
    // Bars of different lengths would change chords at different times.
    expect(lengths.size, name).toBe(1);
    for (const chord of bars) expect(CHORDS[chord], name).toBeDefined();
    for (const [kind, part] of Object.entries(parts) as [Instrument, string][]) {
      if (hasChords(kind)) expect(part).toMatch(/^[sp.]+$/);
      else for (const mark of part.replaceAll('.', '')) expect(INSTRUMENTS[kind].hits[Number(mark) - 1], `${name} ${kind} ${mark}`).toBeDefined();
    }
  }
  expect(Object.keys(SONGS[0]!.parts).sort()).toEqual([...INSTRUMENT_KINDS].sort());
  for (const song of [0, -1, 1.5, 99]) expect(hitAt(song, 'surdo', 0)).toBeNull();
});

/** The times at which one computer plays, with its own frames. */
function listen(from: number, frame: number, who: Musician[]): Map<string, number[]> {
  const band = new Band(), heard = new Map<string, number[]>();
  for (let t = from; t < from + 6; t += frame) {
    for (const { id, code, delay } of band.play(t, who)) {
      const key = `${id} ${code}`;
      heard.set(key, [...(heard.get(key) ?? []), t + delay]);
    }
  }
  return heard;
}

it('keeps the roda together on computers of any speed', () => {
  const who: Musician[] = [{ id: 1, song: 1, instrument: 'surdo' }, { id: 2, song: 1, instrument: 'cavaco' }];
  const start = 1_798_000_000;
  const fast = listen(start, 1 / 144, who), slow = listen(start + 0.05, 1 / 22, who);
  expect([...slow.keys()].sort()).toEqual([...fast.keys()].sort());
  for (const [key, times] of slow) {
    for (const t of times.filter((x) => x > start + 1 && x < start + 5)) expect(Math.min(...fast.get(key)!.map((f) => Math.abs(f - t))), key).toBeLessThan(0.001);
    expect(new Set(times.map((t) => t.toFixed(3))).size).toBe(times.length);
  }
});

it('goes on from now after a pause', () => {
  const band = new Band(), who: Musician[] = [{ id: 1, song: 1, instrument: 'pandeiro' }];
  band.play(1000, who);
  const late: Hit[] = band.play(1060, who);
  expect(late.length).toBeLessThan(3);
  for (const { delay } of late) expect(delay).toBeLessThanOrEqual(AHEAD);
  // The clock of another server may be behind.
  expect(band.play(500, who).length + band.play(500.2, who).length).toBeGreaterThan(0);
  expect(band.play(501, [])).toEqual([]);
});

it('makes every beat without clipping or clicks', () => {
  for (const kind of INSTRUMENT_KINDS) {
    if (kind === 'guitar' || kind === 'cavaco') continue;
    INSTRUMENTS[kind].hits.forEach((name, i) => {
      const wave = beat(kind, i)!, peak = wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak, `${kind} ${name}`).toBeGreaterThan(0.25);
      expect(peak, `${kind} ${name}`).toBeLessThan(1.4);
      expect(Math.abs(wave.at(-1)!)).toBeLessThan(0.01);
    });
    expect(beat(kind, 13)).toBeNull();
  }
});

it('plays the same chords on the cavaquinho', () => {
  for (let c = 0; c < CHORDS.length; c++) {
    const notes = cavacoNotes(c), chord = new Set(CHORDS[c]!.notes.map((n) => n % 12));
    for (const n of notes) expect(chord.has(n % 12)).toBe(true);
    expect(new Set(notes.map((n) => n % 12)), CHORDS[c]!.name).toEqual(chord);
  }
  expect(readStrum(hitAt(1, 'cavaco', 16)!).chord).toBe(5);
});

it('has B diminished in the key 7, and E7 only in the songs', () => {
  for (const kind of ['guitar', 'cavaco'] as const) expect(INSTRUMENTS[kind].hits).toEqual(['Dó', 'Ré m', 'Mi m', 'Fá', 'Sol', 'Lá m', 'Si dim']);
  expect([...new Set(CHORDS[6].notes.map((n) => n % 12))].sort((a, b) => a - b)).toEqual([2, 5, 11]);
  expect(CHORDS[readStrum(hitAt(2, 'guitar', 32)!).chord]!.name).toBe('Mi 7');
});

it('has a recording of every note and of every beat', () => {
  const strings = (['nylon', 'steel'] as const).flatMap((kind) => recordedNotes(kind).map((note) => recordingPath(kind, note)));
  expect(BEAT_PATHS.length).toBe(22);
  for (const path of [...strings, ...BEAT_PATHS]) {
    const file = readFileSync(`public/${path}`);
    expect(file.length, path).toBeGreaterThan(1000);
    expect(file.subarray(0, 3).toString() === 'ID3' || file[0] === 0xff, path).toBe(true);
  }
});

it('skips the silence before a recording', () => {
  const wave = new Float32Array(1000);
  wave.fill(0.3, 500);
  expect(measure(wave, 1000).from).toBeCloseTo(0.498);
  expect(measure(wave, 1000).level).toBeCloseTo(2);
  expect(measure(new Float32Array(10), 1000).level).toBe(0);
});
