import { LOOK_KEYS } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { lookLock } from '../../shared/prices.ts';

const KEY = 'terra-rasgada:pocket';
const START = 50;
const MOST = 99_999;
/** Pictures of the album are small, but the storage of a browser is too. */
const LONGEST_PICTURE = 20_000;

/** What the player has. It stays in this browser. */
export interface Pocket {
  /** In reais. */
  money: number;
  /** Names of the places where the player has been. */
  places: string[];
  deliveries: number;
  /** What was bought to keep: see shared/prices.ts. */
  owned: string[];
  /** Best result of each challenge. */
  records: Record<string, number>;
  /** Small pictures of the album, by the name of their challenge. */
  photos: Record<string, string>;
  /** Tiles that were found. */
  tiles: string[];
  /** The treasure of a day, and how many clues were solved. */
  hunt: { day: number; found: number };
}

const count = (value: unknown, other: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(MOST, Math.max(0, Math.floor(value))) : other);
const texts = (value: unknown): string[] => [...new Set(Array.isArray(value) ? value.filter((p): p is string => typeof p === 'string') : [])];
const entries = (value: unknown): [string, unknown][] => (typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.entries(value) : []);

/** Whatever was saved, made valid. */
export function cleanPocket(value: unknown): Pocket {
  const saved = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof Pocket, unknown>>;
  const hunt = Object.fromEntries(entries(saved.hunt));
  return {
    money: count(saved.money, START), places: texts(saved.places), deliveries: count(saved.deliveries, 0), owned: texts(saved.owned), tiles: texts(saved.tiles),
    records: Object.fromEntries(entries(saved.records).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] >= 0)),
    photos: Object.fromEntries(entries(saved.photos).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].startsWith('data:image/jpeg;base64,') && /^[\w+/=:;,]+$/.test(e[1]) && e[1].length < LONGEST_PICTURE)),
    hunt: { day: count(hunt['day'], 0), found: count(hunt['found'], 0) },
  };
}

/** Whoever already wore something before it had a price keeps it. */
export function keepWorn(pocket: Pocket, look: Look): void {
  for (const key of LOOK_KEYS) {
    const lock = lookLock(key, look[key]);
    if (lock && !pocket.owned.includes(lock.id)) pocket.owned.push(lock.id);
  }
}

export function loadPocket(): Pocket {
  try {
    return cleanPocket(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanPocket(null);
  }
}

export function savePocket(pocket: Pocket): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pocket));
  } catch {
    // It lasts until the page closes.
  }
}
