/** Playable part of the map: a ring of [x, z] points in metres. The last point is not repeated. */
export type AreaRing = [x: number, z: number][];

export interface AreaEdge {
  a: [x: number, z: number];
  b: [x: number, z: number];
  length: number;
  /** Unit vector that points out of the area. */
  out: [x: number, z: number];
}

export const areaOfBounds = (b: { minX: number; minZ: number; maxX: number; maxZ: number }): AreaRing => [
  [b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ],
];

export function areaEdges(ring: AreaRing): AreaEdge[] {
  const next = (i: number): [number, number] => ring[(i + 1) % ring.length]!;
  const turn = Math.sign(ring.reduce((sum, p, i) => sum + p[0] * next(i)[1] - next(i)[0] * p[1], 0));
  return ring.map((a, i) => {
    const b = next(i);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, length, out: [((b[1] - a[1]) / length) * turn, (-(b[0] - a[0]) / length) * turn] };
  });
}

/** Whether a point is in the area, at least `margin` metres from its edge. */
export function insideArea(ring: AreaRing, x: number, z: number, margin = 0): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!, b = ring[j]!;
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside && (margin <= 0 || distanceToEdge(ring, x, z) > margin);
}

export function distanceToEdge(ring: AreaRing, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]!, [bx, bz] = ring[(i + 1) % ring.length]!;
    const dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
