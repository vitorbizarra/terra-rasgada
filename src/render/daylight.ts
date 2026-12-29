import { Color, MathUtils, Vector3 } from 'three';
import { SKY } from './palette.ts';

/** Sky and lights at one hour. */
export interface Daylight {
  /** Towards the sun and the moon, which may be under the horizon. */
  sun: Vector3;
  moon: Vector3;
  /** Whichever of the two gives light. */
  source: Vector3;
  light: Color;
  strength: number;
  above: Color;
  below: Color;
  ambient: number;
  top: Color;
  horizon: Color;
  glow: Color;
  cloud: Color;
  /** From 0 to 1: lamps, windows and headlights. */
  night: number;
  stars: number;
}

interface Key {
  hour: number;
  light: number;
  strength: number;
  above: number;
  below: number;
  ambient: number;
  top: number;
  horizon: number;
  glow: number;
  cloud: number;
  night: number;
  stars: number;
}
const DARK = { light: 0x9fb4ff, strength: 0.75, above: 0x7f92d6, below: 0x4a4468, ambient: 0.85, top: 0x0b1433, horizon: 0x2b3560, glow: 0x000000, cloud: 0x323c66, night: 1, stars: 1 };
const AFTERNOON = { light: 0xffd9a8, strength: 3, above: 0xd3d6e6, below: 0xcf9a7c, ambient: 2.3, top: SKY.top.getHex(), horizon: SKY.horizon.getHex(), glow: SKY.sun.getHex(), cloud: SKY.cloud.getHex(), night: 0, stars: 0 };
const KEYS: Key[] = [
  { hour: 0, ...DARK },
  { hour: 4.6, ...DARK },
  // The sun and the moon change places where neither gives light.
  { hour: 5.9, light: 0xffb48a, strength: 0, above: 0xb0a8d0, below: 0x8a6a78, ambient: 1.35, top: 0x3f5f9a, horizon: 0xf0a988, glow: 0xffb27a, cloud: 0xe8a99c, night: 0.5, stars: 0.15 },
  { hour: 6.1, light: 0xffb48a, strength: 0, above: 0xb4aed2, below: 0x90707a, ambient: 1.5, top: 0x4668a4, horizon: 0xf3b48e, glow: 0xffbd84, cloud: 0xf0b8a4, night: 0.3, stars: 0 },
  { hour: 6.9, light: 0xffd0a0, strength: 1.9, above: 0xc6d0ea, below: 0xb49488, ambient: 2, top: 0x5a8cc6, horizon: 0xf3d2b0, glow: 0xffd9a4, cloud: 0xffe6d4, night: 0, stars: 0 },
  { hour: 8.5, light: 0xffeccc, strength: 3, above: 0xcfdcf0, below: 0xc6a78e, ambient: 2.25, top: 0x4c8fd0, horizon: 0xd3e2ea, glow: 0xfff0cc, cloud: 0xffffff, night: 0, stars: 0 },
  { hour: 12, light: 0xfff6e6, strength: 3.2, above: 0xd2deee, below: 0xc9a88c, ambient: 2.3, top: 0x3f86cc, horizon: 0xcfe0ec, glow: 0xfff6dc, cloud: 0xffffff, night: 0, stars: 0 },
  { hour: 14, light: 0xfff0d8, strength: 3.2, above: 0xd2dcec, below: 0xcaa488, ambient: 2.3, top: 0x4a8aca, horizon: 0xdde0dc, glow: 0xfff0cc, cloud: 0xfffaf2, night: 0, stars: 0 },
  { hour: 15.8, ...AFTERNOON },
  { hour: 17.1, light: 0xffb070, strength: 2.2, above: 0xc8bcd8, below: 0xc08068, ambient: 1.95, top: 0x5a7fb8, horizon: 0xf8b276, glow: 0xffb868, cloud: 0xffcfa0, night: 0.1, stars: 0 },
  { hour: 17.9, light: 0xff8a50, strength: 0, above: 0xa89cc8, below: 0x9a6468, ambient: 1.5, top: 0x3e5690, horizon: 0xee8a5c, glow: 0xff8c4a, cloud: 0xe08a78, night: 0.55, stars: 0.05 },
  { hour: 18.1, light: 0x9fb4ff, strength: 0, above: 0xa096c8, below: 0x8c5e68, ambient: 1.35, top: 0x354a84, horizon: 0xd87c60, glow: 0xe87a48, cloud: 0xc07878, night: 0.7, stars: 0.12 },
  { hour: 19.2, ...DARK },
  { hour: 24, ...DARK },
];
const COLORS = ['light', 'above', 'below', 'top', 'horizon', 'glow', 'cloud'] as const;
const NUMBERS = ['strength', 'ambient', 'night', 'stars'] as const;

/**
 * Up in the east at 6 and down in the west at 18, a little to the south, as in the summer.
 * X is east and Z is south.
 */
function skyward(hour: number, out: Vector3): Vector3 {
  const a = ((hour - 6) / 12) * Math.PI;
  return out.set(Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0.342);
}

export function createDaylight(): Daylight {
  const color = (): Color => new Color();
  return {
    sun: new Vector3(), moon: new Vector3(), source: new Vector3(), light: color(), strength: 0, above: color(), below: color(), ambient: 0,
    top: color(), horizon: color(), glow: color(), cloud: color(), night: 0, stars: 0,
  };
}

const other = new Color();

/** Fills `out` with the light of an hour, from 0 to 24. */
export function daylightAt(hour: number, out: Daylight): Daylight {
  const i = Math.max(1, KEYS.findIndex((k) => k.hour >= hour));
  const a = KEYS[i - 1]!, b = KEYS[i]!, t = (hour - a.hour) / (b.hour - a.hour);
  for (const c of COLORS) out[c].setHex(a[c]).lerp(other.setHex(b[c]), t);
  for (const n of NUMBERS) out[n] = MathUtils.lerp(a[n], b[n], t);
  skyward(hour, out.sun);
  skyward(hour + 12, out.moon);
  out.source.copy(hour > 6 && hour < 18 ? out.sun : out.moon);
  // Shadows without end say nothing.
  out.source.y = Math.max(0.13, out.source.y);
  out.source.normalize();
  return out;
}
