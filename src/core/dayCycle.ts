/** What the player chose: the day goes by, or it is always the same time. */
export const DAY_TIMES = ['cycle', 'morning', 'afternoon', 'night'] as const;
export type DayTime = (typeof DAY_TIMES)[number];

/** How long the morning, the afternoon and the night take, in milliseconds. */
export const PERIOD_LENGTH = 10 * 60_000;
/** Hours when each of them starts, and when the last one ends. */
const STARTS = [5, 12, 18, 29] as const;

/** Hour of the city, from 0 to 24, at a moment in milliseconds. It comes from the clock, so everybody sees the same. */
export function hourAt(time: number): number {
  const passed = (((time / PERIOD_LENGTH) % 3) + 3) % 3, i = Math.min(2, Math.floor(passed));
  return (STARTS[i]! + (passed - i) * (STARTS[i + 1]! - STARTS[i]!)) % 24;
}

/** Hours of the choices that do not change. */
export const FIXED_HOUR: Record<Exclude<DayTime, 'cycle'>, number> = { morning: 8.5, afternoon: 15.8, night: 21.5 };

export type Period = 'Manhã' | 'Tarde' | 'Noite';
export const periodOf = (hour: number): Period => (hour >= 5 && hour < 12 ? 'Manhã' : hour >= 12 && hour < 18 ? 'Tarde' : 'Noite');

/** In steps of ten minutes, which pass in some seconds. */
export function clockText(hour: number): string {
  const minutes = Math.floor(hour * 6 + 1e-6) * 10;
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
