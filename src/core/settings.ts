import { GRAPHICS } from '../config/tuning.ts';

const KEY = 'terra-rasgada:settings';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export interface Graphics {
  resolution: keyof typeof GRAPHICS.resolution;
  shadows: keyof typeof GRAPHICS.shadows;
  detail: keyof typeof GRAPHICS.detail;
}
export const PRESETS: Record<Quality, Graphics> = {
  low: { resolution: 'low', shadows: 'off', detail: 'low' },
  medium: { resolution: 'medium', shadows: 'low', detail: 'high' },
  high: { resolution: 'high', shadows: 'high', detail: 'high' },
  ultra: { resolution: 'ultra', shadows: 'ultra', detail: 'ultra' },
};

/** The preset with exactly these choices, or null when the player mixed them. */
export function qualityOf(g: Graphics): Quality | null {
  return (Object.keys(PRESETS) as Quality[]).find((q) => (Object.keys(PRESETS[q]) as (keyof Graphics)[]).every((k) => PRESETS[q][k] === g[k])) ?? null;
}

export interface Settings {
  /** From 0 to 1. */
  volume: number;
  /** Speed of the mouse. 1 is the usual. */
  sensitivity: number;
  chat: boolean;
  /** The keys at the bottom of the screen. */
  keys: boolean;
  graphics: Graphics;
  /** Fewer pixels while the game is slow. */
  autoResolution: boolean;
  fps: boolean;
}

const DEFAULTS: Settings = { volume: 0.7, sensitivity: 1, chat: true, keys: true, graphics: PRESETS.high, autoResolution: true, fps: false };
const within = (value: unknown, low: number, high: number, other: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : other;

const among = <T extends object>(value: unknown, options: T, other: keyof T): keyof T =>
  typeof value === 'string' && Object.hasOwn(options, value) ? (value as keyof T) : other;

/** `light` is for phones, which start with less. */
export function loadSettings(light = false): Settings {
  let saved: Partial<Settings> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Settings>;
  } catch {
    // Starts again with the default.
  }
  const saw: Partial<Graphics> = saved.graphics ?? {}, usual = light ? PRESETS.medium : DEFAULTS.graphics;
  return {
    volume: within(saved.volume, 0, 1, DEFAULTS.volume),
    sensitivity: within(saved.sensitivity, 0.3, 2.5, DEFAULTS.sensitivity),
    chat: saved.chat ?? DEFAULTS.chat,
    keys: saved.keys ?? DEFAULTS.keys,
    graphics: {
      resolution: among(saw.resolution, GRAPHICS.resolution, usual.resolution),
      shadows: among(saw.shadows, GRAPHICS.shadows, usual.shadows),
      detail: among(saw.detail, GRAPHICS.detail, usual.detail),
    },
    autoResolution: saved.autoResolution ?? DEFAULTS.autoResolution,
    fps: saved.fps ?? DEFAULTS.fps,
  };
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // They last until the page closes.
  }
}
