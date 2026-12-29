import type { Terrain } from '../../shared/terrain.ts';

type P = [x: number, z: number];

/** Keeps the part of a convex polygon where a*x + b*z <= c. */
function clip(points: P[], a: number, b: number, c: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const q = points[(i + 1) % points.length]!;
    const dp = a * p[0] + b * p[1] - c;
    const dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if (dp < 0 !== dq < 0 && dp !== 0 && dq !== 0) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

/** Cuts a convex polygon along the triangles of the terrain, so that each piece lies flat on it. */
export function drapePolygon(points: P[], terrain: Terrain, emit: (piece: P[]) => void): void {
  const { minX, minZ, step } = terrain.grid;
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const i0 = Math.floor((Math.min(...xs) - minX) / step);
  const i1 = Math.ceil((Math.max(...xs) - minX) / step);
  const j0 = Math.floor((Math.min(...zs) - minZ) / step);
  const j1 = Math.ceil((Math.max(...zs) - minZ) / step);
  for (let i = i0; i < i1; i++) {
    const x = minX + i * step;
    const column = clip(clip(points, -1, 0, -x), 1, 0, x + step);
    if (column.length < 3) continue;
    for (let j = j0; j < j1; j++) {
      const z = minZ + j * step;
      const cell = clip(clip(column, 0, -1, -z), 0, 1, z + step);
      if (cell.length < 3) continue;
      const diagonal = x + z + step;
      for (const half of [clip(cell, 1, 1, diagonal), clip(cell, -1, -1, -diagonal)]) {
        if (half.length >= 3) emit(half);
      }
    }
  }
}

/** Splits a segment where it crosses the edges of the terrain. Returns fractions from 0 to 1. */
export function drapeSegment(ax: number, az: number, bx: number, bz: number, terrain: Terrain): number[] {
  const { minX, minZ, step } = terrain.grid;
  const cuts = [0, 1];
  const cross = (from: number, to: number): void => {
    if (from === to) return;
    const low = Math.ceil(Math.min(from, to) / step);
    const high = Math.floor(Math.max(from, to) / step);
    for (let k = low; k <= high; k++) cuts.push((k * step - from) / (to - from));
  };
  cross(ax - minX, bx - minX);
  cross(az - minZ, bz - minZ);
  cross(ax - minX + az - minZ, bx - minX + bz - minZ);
  return cuts.filter((t) => t >= 0 && t <= 1).sort((p, q) => p - q).filter((t, i, all) => i === 0 || t - all[i - 1]! > 1e-4);
}
