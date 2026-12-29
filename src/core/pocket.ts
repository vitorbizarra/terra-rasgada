const KEY = 'terra-rasgada:pocket';
const START = 50;
const MOST = 99_999;

/** What the player has. It stays in this browser. */
export interface Pocket {
  /** In reais. */
  money: number;
  /** Names of the places where the player has been. */
  places: string[];
  deliveries: number;
}

const count = (value: unknown, other: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(MOST, Math.max(0, Math.floor(value))) : other);

/** Whatever was saved, made valid. */
export function cleanPocket(value: unknown): Pocket {
  const saved = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof Pocket, unknown>>;
  const places = Array.isArray(saved.places) ? saved.places.filter((p): p is string => typeof p === 'string') : [];
  return { money: count(saved.money, START), places: [...new Set(places)], deliveries: count(saved.deliveries, 0) };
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
