import { LOOK, STYLES } from './look.ts';
import type { LookKey } from './look.ts';
import type { Instrument } from './samba.ts';

/*
 * What has to be bought once, in reais. Everything else is free. Nothing of the ready
 * styles is here, or somebody would start with things that were never paid.
 */
export interface Lock { id: string; price: number }

const LOOK_PRICES: Partial<Record<LookKey, Record<string, number>>> = {
  hat: { cowboy: 90, beret: 50, bandana: 40, bucket: 45, bow: 30 },
  glasses: { heart: 60 },
  top: { longdress: 110, polo: 50 },
  bottom: { flared: 70, longskirt: 60 },
  earrings: { drops: 60 },
  neck: { tie: 40, beads: 45 },
  carBody: { convertible: 600 },
  carDecal: { flames: 220 },
  carExtra: { bike: 130, ladder: 60, luggage: 80 },
  carSpoiler: { lip: 90 },
  carWheels: { wire: 180 },
  carGlow: { pink: 160, green: 160 },
  carGlass: { blue: 70 },
};
const INSTRUMENT_PRICES: Partial<Record<Instrument, number>> = { cuica: 80, agogo: 60, timbal: 140, atabaque: 160 };

/** The price of an option of the look, or null when it is free. */
export function lookLock(key: LookKey, option: number): Lock | null {
  const field = LOOK[key];
  if (!('choices' in field)) return null;
  const id = field.choices[option]?.[0], price = id && LOOK_PRICES[key]?.[id];
  return price ? { id: `${key}:${id}`, price } : null;
}

export function instrumentLock(kind: Instrument): Lock | null {
  const price = INSTRUMENT_PRICES[kind];
  return price ? { id: `instrument:${kind}`, price } : null;
}

/** For the tests: every option with a price, and those of the styles. */
export const PRICED = Object.entries(LOOK_PRICES).flatMap(([key, list]) => Object.keys(list).map((id) => ({ key: key as LookKey, id })));
export const stylesAreFree = (): boolean => STYLES.every(({ look }) => Object.entries(look).every(([k, v]) => !lookLock(k as LookKey, v)));
