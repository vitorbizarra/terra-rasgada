import { isStreetTaken } from './bloco.ts';

/*
 * One bus crosses the city again and again. Its place comes from the clock of the server,
 * so everybody sees the same one, and nobody has to send it.
 */

/** Along Rua Cesário Mota and Rua de São Bento, on the right side of the street. */
const PATH = [[-462, 312], [-450, 304], [-419, 283], [-414, 280], [-393, 266], [-387, 262], [-369, 250], [-349, 236], [-336, 228], [-259, 174], [-250, 167], [-244, 163], [-238, 159], [-233, 156], [-229, 155], [-227, 155], [-224, 156], [-222, 157], [-205, 175], [-200, 179], [-195, 181], [-191, 182], [-181, 181], [-177, 179], [-136, 146], [-106, 124], [-93, 115], [-82, 107], [-60, 90], [-54, 85], [-10, 50], [0, 42], [41, 10], [53, 0], [86, -27], [101, -33], [114, -35]] as const;
/** Stops: a point near the line. The last one is the end. */
const STOPS = [
  { name: 'Praça Frei Baraúna', x: -352, z: 246 }, { name: 'Largo de São Bento', x: -196, z: 188 }, { name: 'Rua de São Bento', x: -121, z: 129 }, { name: 'Centro', x: 4, z: 46 },
] as const;
export const BUS = { halfWidth: 1.2, halfLength: 5.2, speed: 8.5, wait: 9, /** Seconds out of the map, between two trips. */ away: 25, fare: 5, door: { x: 1.2, z: -3.7 } };
/** Seconds to stop, and to start again. */
const EASE = 3;

export interface BusStop { name: string; x: number; z: number; /** Metres from the start of the line. */ at: number }
export interface BusState { x: number; z: number; heading: number; speed: number; /** Position in the list of stops, or null on the way. */ stop: number | null; next: number }

const lengths = PATH.slice(1).map(([x, z], i) => Math.hypot(x - PATH[i]![0], z - PATH[i]![1]));
export const LINE_LENGTH = lengths.reduce((a, b) => a + b, 0);

function pointAt(s: number): [x: number, z: number] {
  let left = s;
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i]!;
    if (left <= l || i === lengths.length - 1) {
      const a = PATH[i]!, b = PATH[i + 1]!, k = left / l;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    left -= l;
  }
  return [...PATH[0]];
}

export const BUS_STOPS: readonly BusStop[] = STOPS.map(({ name, x, z }) => {
  let at = 0, closest = Infinity;
  for (let s = 0; s < LINE_LENGTH; s++) {
    const [px, pz] = pointAt(s), d = Math.hypot(px - x, pz - z);
    if (d < closest) [closest, at] = [d, s];
  }
  return { name, x, z, at };
});

/** From stop to stop: metres and seconds. */
const LEGS = [...BUS_STOPS.map((s) => s.at), LINE_LENGTH - BUS.halfLength].map((to, i) => {
  const from = i ? BUS_STOPS[i - 1]!.at : BUS.halfLength;
  return { from, to, time: (to - from) / BUS.speed + EASE };
});
export const TRIP = LEGS.reduce((n, l) => n + l.time, 0) + BUS_STOPS.length * BUS.wait + BUS.away;

/** Where the bus is at a time in seconds, or null while it is out of the map. None leaves when it would meet the bloco. */
export function busAt(time: number): BusState | null {
  let t = ((time % TRIP) + TRIP) % TRIP;
  if (isStreetTaken(time - t, time - t + TRIP - BUS.away)) return null;
  for (const [i, { from, to, time: long }] of LEGS.entries()) {
    if (t < long) {
      // Speeds up, goes on, and slows down.
      const v = BUS.speed, a = v / EASE;
      const s = t < EASE ? (a * t * t) / 2 : t > long - EASE ? to - from - (a * (long - t) ** 2) / 2 : v * (t - EASE / 2);
      return place(from + s, Math.min(v, a * t, a * (long - t)), null, i);
    }
    t -= long;
    if (i === BUS_STOPS.length) return null;
    if (t < BUS.wait) return place(to, 0, i, i);
    t -= BUS.wait;
  }
  return null;
}

function place(s: number, speed: number, stop: number | null, next: number): BusState {
  // The axles follow the line, and the body goes between them.
  const [ax, az] = pointAt(Math.min(LINE_LENGTH, s + 3)), [bx, bz] = pointAt(Math.max(0, s - 3));
  return { x: (ax + bx) / 2, z: (az + bz) / 2, heading: Math.atan2(-(ax - bx), -(az - bz)), speed, stop, next };
}
