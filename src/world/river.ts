import type { Bounds, Tile, Vec3 } from '../../shared/mapFormat.ts';

/** Stretch of the bank, with the direction towards the water at each end. */
export interface BankEdge {
  a: Vec3;
  b: Vec3;
  inA: readonly [x: number, z: number];
  inB: readonly [x: number, z: number];
}

const onSameEdge = (a: Vec3, b: Vec3, t: Bounds): boolean =>
  (a[0] === b[0] && (a[0] === t.minX || a[0] === t.maxX)) ||
  (a[2] === b[2] && (a[2] === t.minZ || a[2] === t.maxZ));

/** Positive is clockwise seen from above. */
export function signedArea(ring: readonly Vec3[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    sum += a[0] * b[2] - b[0] * a[2];
  }
  return sum / 2;
}

/** Banks of the river in a tile, without the lines where the tile cuts it. Drawing and physics both use them. */
export function bankEdges(tile: Tile): BankEdge[] {
  return tile.surfaces.river.flatMap((polygon) => [polygon.outer, ...polygon.holes].flatMap((ring) => {
    const n = ring.length;
    const side = signedArea(ring) > 0 === (ring === polygon.outer) ? 1 : -1;
    /** Direction towards the water of each edge, or null on the limit of the tile. */
    const inward = ring.map((a, i) => {
      const b = ring[(i + 1) % n]!;
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      return onSameEdge(a, b, tile.bounds) || l === 0 ? null : ([(-(b[2] - a[2]) / l) * side, ((b[0] - a[0]) / l) * side] as const);
    });
    /** At a corner, the point that stays at the same distance from both edges. */
    const corner = (i: number): readonly [number, number] => {
      const p = inward[(i + n - 1) % n] ?? inward[i % n]!, q = inward[i % n] ?? p;
      const k = Math.max(0.5, 1 + p[0] * q[0] + p[1] * q[1]);
      return [(p[0] + q[0]) / k, (p[1] + q[1]) / k];
    };
    return ring.flatMap((a, i): BankEdge[] => (inward[i] ? [{ a, b: ring[(i + 1) % n]!, inA: corner(i), inB: corner(i + 1) }] : []));
  }));
}
