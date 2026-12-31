import type { Tile } from '../../shared/mapFormat.ts';

/** A stretch of sidewalk where nothing is in the way. A point every `STRIDE` metres. */
export interface Walkway { points: { x: number; y: number; z: number }[]; length: number }
const STRIDE = 2;
const SHORTEST = 9;
/** From the kerb to the middle of the sidewalk. */
const INSIDE = 1.1;

/** Follows both sides of the streets, and the middle of those without cars. `ground` is null where nobody fits. */
export function findWalkways(tiles: readonly Tile[], ground: (x: number, z: number) => number | null): Walkway[] {
  const ways: Walkway[] = [];
  for (const { use, width, line } of tiles.flatMap((t) => t.roads)) {
    for (const side of use === 'vehicle' ? [-1, 1] : [0]) {
      const off = side * (width / 2 + INSIDE);
      let points: Walkway['points'] = [];
      const close = (): void => {
        if (points.length >= SHORTEST) ways.push({ points, length: (points.length - 1) * STRIDE });
        points = [];
      };
      let carry = 0;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!, b = line[i]!, l = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l;
        let d = carry;
        for (; d < l; d += STRIDE) {
          const x = a[0] + ux * d - uz * off, z = a[2] + uz * d + ux * off, y = ground(x, z), last = points.at(-1);
          // Around a corner the steps are not even, so another stretch starts there.
          if (last && Math.abs(Math.hypot(last.x - x, last.z - z) - STRIDE) > 0.7) close();
          if (y === null) close();
          else points.push({ x, y, z });
        }
        carry = d - l;
      }
      close();
    }
  }
  return ways;
}

export interface Pace { x: number; y: number; z: number; heading: number; speed: number }
/** Seconds of rest at each end. */
const REST = 5;

/** Where somebody is who goes back and forth, at a time in seconds. */
export function walkAt({ points, length }: Walkway, speed: number, time: number, out: Pace): Pace {
  const half = length / speed + REST, t = ((time % (2 * half)) + 2 * half) % (2 * half), back = t >= half;
  const gone = Math.min(length, (t % half) * speed), s = back ? length - gone : gone;
  const i = Math.min(points.length - 2, Math.floor(s / STRIDE)), k = s / STRIDE - i, a = points[i]!, b = points[i + 1]!;
  out.x = a.x + (b.x - a.x) * k;
  out.y = a.y + (b.y - a.y) * k;
  out.z = a.z + (b.z - a.z) * k;
  out.heading = Math.atan2(-(b.x - a.x), -(b.z - a.z)) + (back ? Math.PI : 0);
  out.speed = gone < length ? speed : 0;
  return out;
}
