/** How long the morning, the afternoon and the night take, in milliseconds. */
export const PERIOD_LENGTH = 10 * 60_000;
/** Hours when each of them starts, and when the last one ends. */
const STARTS = [5, 12, 18, 29] as const;

/** Hour of the city, from 0 to 24, at a moment in milliseconds. It comes from the clock, so everybody sees the same. */
export function hourAt(time: number): number {
  const passed = (((time / PERIOD_LENGTH) % 3) + 3) % 3, i = Math.min(2, Math.floor(passed));
  return (STARTS[i]! + (passed - i) * (STARTS[i + 1]! - STARTS[i]!)) % 24;
}

/** The good light for choosing clothes or a car. */
export const AFTERNOON_HOUR = 15.8;

export type Period = 'Manhã' | 'Tarde' | 'Noite';
export const periodOf = (hour: number): Period => (hour >= 5 && hour < 12 ? 'Manhã' : hour >= 12 && hour < 18 ? 'Tarde' : 'Noite');

/** The bell of the Catedral rests at night. At six, at noon and at six again it rings for longer. */
const BELL = { from: 6, to: 21, usual: 1, long: 9 };
/** Strokes of the bell when the clock goes from one hour to another. */
export function strokesBetween(before: number, after: number): number {
  const hour = Math.floor(after);
  if (Math.floor(before) === hour || hour < BELL.from || hour > BELL.to) return 0;
  return hour % 6 === 0 ? BELL.long : BELL.usual;
}

/** In steps of ten minutes, which pass in some seconds. */
export function clockText(hour: number): string {
  const minutes = Math.floor(hour * 6 + 1e-6) * 10;
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
