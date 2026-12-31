import { CHORDS, readStrum } from '../../shared/things.ts';
import { INSTRUMENTS, SONGS, hasChords, hasPart, hitAt } from '../../shared/samba.ts';
import type { Instrument } from '../../shared/samba.ts';

/** Seconds of music for each tip. */
const TIP_TIME = 18;
/** Tips that the people of one place give, until the hour of the day changes. */
const TIPS_HERE = 5;
/** Further than this, it is another place. */
const PLACE_SIZE = 40;

export interface Audience { playing: boolean; listeners: number; /** Different instruments in the same song, the own one included. */ parts: number; x: number; z: number; period: string }

/** The hat on the ground, in front of whoever plays. */
export class Hat {
  private time = 0;
  private spots: { x: number; z: number; tips: number }[] = [];
  private period = '';

  /** More when more people play together, and when more people listen. */
  static tip({ listeners, parts }: Pick<Audience, 'listeners' | 'parts'>): number {
    return 1 + Math.min(4, parts - 1) + Math.min(5, listeners);
  }

  /** The tip of this moment, 0 for none, or null when nobody here gives more. That is told only once. */
  update(dt: number, a: Audience): number | null {
    if (a.period !== this.period) {
      this.period = a.period;
      this.spots = [];
    }
    if (!a.playing) {
      this.time = 0;
      return 0;
    }
    this.time += dt;
    if (this.time < TIP_TIME) return 0;
    this.time = 0;
    let spot = this.spots.find((s) => Math.hypot(s.x - a.x, s.z - a.z) < PLACE_SIZE);
    if (!spot) this.spots.push((spot = { x: a.x, z: a.z, tips: 0 }));
    if (spot.tips > TIPS_HERE) return 0;
    if (++spot.tips > TIPS_HERE) return null;
    return Hat.tip(a);
  }
}

/** `time` is in seconds of the clock that everybody shares. */
export interface Note { time: number; digit: number; code: number; label: string; result: 'great' | 'good' | 'miss' | null }
/** Seconds of the challenge, and of the silence before it. */
export const CHART = { length: 30, lead: 4 };
const CLOSEST = 0.34;
export const WINDOW = { great: 0.085, good: 0.18 };

/** The notes for one instrument, taken from its part in a song and thinned out for the fingers. */
export function makeChart(song: number, kind: Instrument, clock: number): Note[] {
  const length = SONGS[song - 1]!.step, notes: Note[] = [];
  // From the start of a bar.
  const first = Math.ceil((clock + CHART.lead) / (length * 16)) * 16;
  for (let step = first; (step - first) * length < CHART.length; step++) {
    const code = hitAt(song, kind, step), time = step * length;
    if (code === null || (notes.length && time - notes.at(-1)!.time < CLOSEST)) continue;
    const { chord } = readStrum(code);
    // The last chord has no key of its own: it takes the one of Mi m.
    const digit = hasChords(kind) ? (chord < 7 ? chord + 1 : 3) : code + 1;
    notes.push({ time, digit, code, label: hasChords(kind) ? CHORDS[chord]!.name : INSTRUMENTS[kind].hits[code]!, result: null });
  }
  return notes;
}

/** A song with parts for the whole roda, a different one each time. */
export function songFor(kind: Instrument, times: number): number {
  const songs = SONGS.map((_, i) => i + 1).filter((s) => hasPart(s, kind) && hasPart(s, 'surdo'));
  return songs[times % songs.length]!;
}

/** Playing along: the right number at the right time. */
export class Rhythm {
  readonly notes: Note[];
  readonly song: number;
  readonly kind: Instrument;
  combo = 0;

  constructor(kind: Instrument, song: number, clock: number) {
    this.kind = kind;
    this.song = song;
    this.notes = makeChart(song, kind, clock);
  }

  /** The note that was played, or null when there was none to play. */
  hit(digit: number, clock: number): Note | null {
    const note = this.notes.filter((n) => !n.result && n.digit === digit && Math.abs(n.time - clock) < WINDOW.good).sort((a, b) => Math.abs(a.time - clock) - Math.abs(b.time - clock))[0];
    if (!note) {
      this.combo = 0;
      return null;
    }
    note.result = Math.abs(note.time - clock) < WINDOW.great ? 'great' : 'good';
    this.combo++;
    return note;
  }

  /** Counts what passed. True when the song is over. */
  update(clock: number): boolean {
    for (const n of this.notes) {
      if (n.result || clock - n.time < WINDOW.good) continue;
      n.result = 'miss';
      this.combo = 0;
    }
    return clock > this.notes.at(-1)!.time + 0.8;
  }

  /** From 0 to 100. */
  get score(): number {
    const points = this.notes.reduce((n, { result }) => n + (result === 'great' ? 1 : result === 'good' ? 0.6 : 0), 0);
    return Math.round((points / this.notes.length) * 100);
  }
}

/** In reais, for a score. */
export const rhythmPrize = (score: number): number => (score >= 90 ? 15 : score >= 70 ? 9 : score >= 45 ? 4 : 0);
