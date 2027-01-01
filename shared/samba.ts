import { CHORDS, strumCode } from './things.ts';
import type { Item } from './things.ts';

/*
 * The instruments and the songs that they play by themselves. Everybody has the same
 * clock, that of the server, and each game works out what the others play from it. So a
 * roda stays together with any delay of the network: only the number of the song travels,
 * and it is part of the messages. New songs go at the end, and PROTOCOL has to change.
 */
export type Instrument = Extract<Item, 'guitar' | 'cavaco' | 'pandeiro' | 'surdo' | 'tamborim' | 'cuica' | 'agogo' | 'timbal' | 'atabaque'>;

/** Those of the key of C, one for each number. */
const CHORD_NAMES = CHORDS.slice(0, 7).map((c) => c.name);
/** What each number plays. The first two play chords, and the others beats. */
export const INSTRUMENTS: Record<Instrument, { name: string; hits: readonly string[] }> = {
  guitar: { name: 'Violão', hits: CHORD_NAMES },
  cavaco: { name: 'Cavaquinho', hits: CHORD_NAMES },
  pandeiro: { name: 'Pandeiro', hits: ['Grave', 'Platinela', 'Tapa', 'Rufo'] },
  surdo: { name: 'Surdo', hits: ['Aberto', 'Abafado', 'Agudo'] },
  tamborim: { name: 'Tamborim', hits: ['Seco', 'Abafado', 'Virada'] },
  cuica: { name: 'Cuíca', hits: ['Aguda', 'Grave', 'Subindo', 'Descendo'] },
  agogo: { name: 'Agogô', hits: ['Agudo', 'Grave'] },
  timbal: { name: 'Timbal', hits: ['Grave', 'Aberto', 'Tapa'] },
  atabaque: { name: 'Atabaque', hits: ['Grave', 'Aberto', 'Agudo'] },
};
export const INSTRUMENT_KINDS = Object.keys(INSTRUMENTS) as Instrument[];
/** Tall ones, beaten with both hands. */
export const isTall = (kind: Instrument): kind is 'timbal' | 'atabaque' => kind === 'timbal' || kind === 'atabaque';
export const isInstrument = (item: Item): item is Instrument => item in INSTRUMENTS;
export const hasChords = (kind: Instrument): boolean => kind === 'guitar' || kind === 'cavaco';

/** One bar: s strums the chord, p picks it, a number is a beat, and a dot is silence. */
type Parts = Partial<Record<Instrument, string>>;
interface Song { name: string; /** Seconds of each step. */ step: number; /** Chord of each bar. */ bars: readonly number[]; parts: Parts }

const SAMBA: Parts = {
  guitar: 's..s..s.s..s.s..',
  cavaco: 's.ss.s.ss.s.ss.s',
  pandeiro: '1223122312231223',
  surdo: '2...1...2...1.3.',
  tamborim: '1.1.11.1.1.11.1.',
  cuica: '1..21.3...12..4.',
  agogo: '1.11.2.2.1.1.22.',
  timbal: '1..3..2.1..3.22.',
  atabaque: '1..2..331..2..2.',
};
/** Straight and quick, for the feet. */
const MARCH: Parts = {
  guitar: 's...s.s.s...s.s.',
  cavaco: 's.s.sss.s.s.ssss',
  pandeiro: '1.321.321.321332',
  surdo: '2...1...2...1.1.',
  tamborim: '1.111.1.1.11111.',
  cuica: '1...2...1.1.34..',
  agogo: '1.1.2.1.1.1.222.',
  timbal: '1.3.2.3.1.3.2233',
  atabaque: '1...3.2.1...3322',
};
export const SONGS: readonly Song[] = [
  { name: 'Roda da Baraúna', step: 0.156, bars: [0, 5, 1, 4], parts: SAMBA },
  { name: 'Samba do Largo', step: 0.166, bars: [5, 1, 7, 5, 3, 0, 7, 5], parts: SAMBA },
  { name: 'Partido da Esquina', step: 0.146, bars: [0, 4, 4, 0], parts: { ...SAMBA, guitar: 's.s..s.ss.s..s..', cuica: '3...1.1.4...2.2.' } },
  { name: 'Toada', step: 0.3, bars: [0, 5, 3, 4], parts: { guitar: 'p.....s.', cavaco: 's..s..s.' } },
  { name: 'Balanço', step: 0.21, bars: [5, 3, 0, 4], parts: { guitar: 's..s.ss.', cavaco: 's.ss.ss.' } },
  { name: 'Modinha', step: 0.33, bars: [5, 1, 7, 5, 3, 0, 7, 5], parts: { guitar: 'p.....p.', cavaco: 's.......' } },
  { name: 'Marcha do Centro', step: 0.122, bars: [0, 0, 4, 4, 4, 4, 0, 0, 0, 0, 3, 3, 1, 4, 0, 4], parts: MARCH },
];

/** `song` counts from 1, because 0 is nobody playing. The number may come from the network. */
export const hasPart = (song: number, kind: Instrument): boolean => SONGS[song - 1]?.parts[kind] !== undefined;

/** What an instrument plays in a step of a song, as in the messages. Null is silence. */
export function hitAt(song: number, kind: Instrument, step: number): number | null {
  const it = SONGS[song - 1], part = it?.parts[kind];
  if (!it || !part) return null;
  const mark = part[step % part.length]!;
  if (mark === '.') return null;
  const chord = it.bars[Math.floor(step / part.length) % it.bars.length]!;
  return mark === 's' ? strumCode(chord, 'strum') : mark === 'p' ? strumCode(chord, 'pick') : strumCode(Number(mark) - 1, 'strum');
}
