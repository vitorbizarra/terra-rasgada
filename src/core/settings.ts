import { DAY_TIMES } from './dayCycle.ts';
import type { DayTime } from './dayCycle.ts';

const KEY = 'terra-rasgada:settings';

export interface Settings {
  /** From 0 to 1. */
  volume: number;
  /** Speed of the mouse. 1 is the usual. */
  sensitivity: number;
  chat: boolean;
  /** The keys at the bottom of the screen. */
  keys: boolean;
  day: DayTime;
}

const DEFAULTS: Settings = { volume: 0.7, sensitivity: 1, chat: true, keys: true, day: 'cycle' };
const within = (value: unknown, low: number, high: number, other: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : other;

export function loadSettings(): Settings {
  let saved: Partial<Settings> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Settings>;
  } catch {
    // Starts again with the default.
  }
  return {
    volume: within(saved.volume, 0, 1, DEFAULTS.volume),
    sensitivity: within(saved.sensitivity, 0.3, 2.5, DEFAULTS.sensitivity),
    chat: saved.chat ?? DEFAULTS.chat,
    keys: saved.keys ?? DEFAULTS.keys,
    day: DAY_TIMES.find((d) => d === saved.day) ?? DEFAULTS.day,
  };
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // They last until the page closes.
  }
}
