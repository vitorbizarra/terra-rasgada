import { PERIOD_LENGTH } from '../core/dayCycle.ts';

/*
 * The bloco: every city night it leaves the Largo and goes down the street to Praça Frei
 * Baraúna. Where it is comes from the clock of the server, so everybody walks with the same one.
 */

/** Of the square of the obelisk, as in events.ts. */
const square = (u: number, v: number): [number, number] => [-338 + 0.8192 * u + 0.5736 * v, 283 - 0.5736 * u + 0.8192 * v];
/** Along Rua de São Bento and Rua Cesário Mota, and into the square. */
const PATH: readonly (readonly [x: number, z: number])[] = [
  // Beside the bollards and the lamps of the avenue.
  [-154, 160.500], [-177, 179], [-181, 182], [-191, 182], [-195, 181], [-200, 179], [-205, 175], [-222, 157], [-227, 155], [-233, 156], [-244, 163], [-259, 174], [-336, 228], [-349, 237], square(-2.6, -46.5), square(-2.6, -20),
];
const lengths = PATH.slice(1).map(([x, z], i) => Math.hypot(x - PATH[i]![0], z - PATH[i]![1]));
const LENGTH = lengths.reduce((a, b) => a + b, 0);
/** From the banner to the last ones. */
const LONG = 16;
/** In m/s, and seconds of waiting at the Largo and of party in the square. */
export const BLOCO = { speed: 0.95, gather: 30, party: 90, ring: 6 };
export const WALK = (LENGTH - LONG) / BLOCO.speed;
/** One each day of the city. It starts with the night. */
const DAY = (3 * PERIOD_LENGTH) / 1000;
const NIGHT = (2 * PERIOD_LENGTH) / 1000;

export type BlocoPhase = 'gather' | 'walk' | 'party';
export interface BlocoState { phase: BlocoPhase; /** Number of the day, to tell one from the other. */ day: number; /** Seconds since this part began. */ time: number; /** Metres of the banner along the way. */ gone: number }

/** What the bloco does at a time in seconds, or null while there is none. */
export function blocoAt(time: number): BlocoState | null {
  const day = Math.floor(time / DAY), t = time - day * DAY - NIGHT;
  if (t < 0 || t >= BLOCO.gather + WALK + BLOCO.party) return null;
  if (t < BLOCO.gather) return { phase: 'gather', day, time: t, gone: LONG };
  const walked = t - BLOCO.gather;
  return walked < WALK ? { phase: 'walk', day, time: walked, gone: LONG + walked * BLOCO.speed } : { phase: 'party', day, time: walked - WALK, gone: LENGTH };
}

/** Seconds until the next one starts to gather. */
export const untilBloco = (time: number): number => (((NIGHT - time) % DAY) + DAY) % DAY;

/** The street is taken between these two moments, so no bus leaves that would meet it. */
export function isStreetTaken(from: number, to: number): boolean {
  for (let day = Math.floor(from / DAY); day * DAY + NIGHT < to; day++) if (day * DAY + NIGHT + BLOCO.gather + WALK > from) return true;
  return false;
}

function pointAt(s: number): [number, number] {
  let left = Math.max(0, s);
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i]!;
    if (left <= l || i === lengths.length - 1) {
      const a = PATH[i]!, b = PATH[i + 1]!, k = Math.min(1, left / l);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    left -= l;
  }
  return [...PATH[0]!];
}

/** Where somebody is who goes `behind` metres after the banner and `side` metres to its right. */
function inFile(gone: number, behind: number, side: number): { x: number; z: number; heading: number } {
  const s = gone - behind, [x, z] = pointAt(s), [ax, az] = pointAt(Math.min(LENGTH, s + 2.5)), [bx, bz] = pointAt(s - 2.5);
  const heading = Math.atan2(-(ax - bx), -(az - bz));
  return { x: x + Math.cos(heading) * side, z: z - Math.sin(heading) * side, heading };
}

/** Between two lamps. */
const CENTRE = square(-0.2, -23.5);
/** The ring is open towards both lamps. */
const OPEN = 0.836;
/** A place in the bloco, and another in the ring of the party: its angle and distance from the middle. */
export interface Place { behind: number; side: number; angle: number; away: number }

/** Fills where that person is. False when there is no bloco. */
export function placeIn(place: Place, time: number, out: { x: number; z: number; heading: number; speed: number }): boolean {
  const now = blocoAt(time);
  if (!now) return false;
  Object.assign(out, inFile(now.gone, place.behind, place.side), { speed: now.phase === 'walk' ? BLOCO.speed : 0 });
  if (now.phase !== 'party') return true;
  const x = CENTRE[0] + Math.sin(place.angle) * place.away, z = CENTRE[1] + Math.cos(place.angle) * place.away;
  const dx = x - out.x, dz = z - out.z, far = Math.hypot(dx, dz), k = Math.min(1, now.time / BLOCO.ring);
  out.x += dx * k;
  out.z += dz * k;
  // To the place first, and then towards the middle.
  out.heading = k < 1 && far > 0.3 ? Math.atan2(-dx, -dz) : Math.atan2(x - CENTRE[0], z - CENTRE[1]);
  out.speed = k < 1 ? far / BLOCO.ring : 0;
  return true;
}

/** The middle of the bloco, for those who look for it. */
export function middleOf(time: number): { x: number; z: number } | null {
  const now = blocoAt(time);
  if (!now) return null;
  const [x, z] = now.phase === 'party' ? CENTRE : pointAt(now.gone - LONG / 2);
  return { x, z };
}

/** The banner, then the drums in threes, then those who dance. */
export function placesOf(players: number, dancers: number): { banner: Place; players: Place[]; dancers: Place[] } {
  const around = (i: number, of: number, away: number): Pick<Place, 'angle' | 'away'> => ({ angle: (i / of) * Math.PI * 2, away });
  return {
    banner: { behind: 0, side: 0, angle: 0, away: 0.01 },
    players: Array.from({ length: players }, (_, i) => ({ behind: 2.2 + Math.floor(i / 3) * 1.6, side: ((i % 3) - 1) * 1.15, ...around(i, players, 1.6) })),
    dancers: Array.from({ length: dancers }, (_, i) => ({ behind: 2.2 + Math.ceil(players / 3) * 1.6 + 0.8 + Math.floor(i / 3) * 1.45 + (i % 2) * 0.35, side: ((i % 3) - 1) * 1.25 + (i % 2 ? 0.2 : -0.15), ...around(i, dancers, 2.8), angle: OPEN + (i / dancers) * Math.PI * 2 })),
  };
}
