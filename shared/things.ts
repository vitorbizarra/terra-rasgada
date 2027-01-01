/*
 * What people do besides walking and driving. The lists are part of the messages of the
 * multiplayer: new entries go at the end, and PROTOCOL has to change.
 */
export const POSTURES = ['stand', 'sit', 'floor', 'bike'] as const;
export type Posture = (typeof POSTURES)[number];

export const ACTS = ['none', 'wave', 'clap', 'dance', 'phone', 'selfie', 'play', 'use', 'samba', 'cheer', 'pose', 'point', 'kiss', 'peace', 'hug'] as const;
export type Act = (typeof ACTS)[number];

export const ITEMS = ['none', 'coffee', 'soda', 'water', 'cane', 'snack', 'icecream', 'flower', 'empty', 'parcel', 'guitar', 'cavaco', 'pandeiro', 'surdo', 'tamborim', 'cuica', 'agogo', 'beer', 'copao', 'caipirinha', 'cachaca', 'timbal', 'atabaque', 'pastel', 'apple', 'umbrella', 'redUmbrella', 'yellowUmbrella', 'banner'] as const;
export type Item = (typeof ITEMS)[number];

/** What somebody can choose to do with the body. 'peace' and 'hug' are for the free hand in a selfie. */
export type Emote = Extract<Act, 'wave' | 'clap' | 'dance' | 'samba' | 'cheer' | 'pose' | 'point' | 'kiss'>;
export const UMBRELLAS: readonly Item[] = ['umbrella', 'redUmbrella', 'yellowUmbrella'];

/** What somebody is doing, as the others see it. */
export interface Gesture { posture: Posture; act: Act; item: Item }
export const STILL: Gesture = { posture: 'stand', act: 'none', item: 'none' };

/** Numbers that come from the network may be anything. */
const pick = <T>(list: readonly T[], n: number): T => list[n] ?? list[0]!;
export const readGesture = (posture: number, act: number, item: number): Gesture => ({ posture: pick(POSTURES, posture), act: pick(ACTS, act), item: pick(ITEMS, item) });
export const writeGesture = (g: Gesture): [number, number, number] => [POSTURES.indexOf(g.posture), ACTS.indexOf(g.act), ITEMS.indexOf(g.item)];

/** Notes of each chord, from the lowest string, as MIDI numbers. The keys 1 to 7 play the first ones, and the songs may use any. */
export const CHORDS = [
  { name: 'Dó', notes: [48, 52, 55, 60, 64] },
  { name: 'Ré m', notes: [50, 57, 62, 65] },
  { name: 'Mi m', notes: [40, 47, 52, 55, 59, 64] },
  { name: 'Fá', notes: [41, 48, 53, 57, 60, 65] },
  { name: 'Sol', notes: [43, 47, 50, 55, 59, 67] },
  { name: 'Lá m', notes: [45, 52, 57, 60, 64] },
  { name: 'Si dim', notes: [47, 53, 59, 62] },
  { name: 'Mi 7', notes: [40, 47, 50, 56, 59, 64] },
] as const;
/** All the strings at once, or one after the other. */
export type Touch = 'strum' | 'pick';
/** One number for a chord and how it is played. The drums use the first ones for their beats. */
export const strumCode = (chord: number, touch: Touch): number => chord + (touch === 'pick' ? CHORDS.length : 0);
export const isStrum = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < CHORDS.length * 2;
export const readStrum = (code: number): { chord: number; touch: Touch } => ({ chord: code % CHORDS.length, touch: code >= CHORDS.length ? 'pick' : 'strum' });
