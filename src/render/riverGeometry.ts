import type { Tile } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { drapeSegment } from '../world/drape.ts';
import { bankEdges } from '../world/river.ts';
import type { GeometryBuilder, Point } from './geometryBuilder.ts';
import { faceTo } from './loft.ts';
import { BANK, GUARD_RAIL } from './palette.ts';

/** The water is this far below the banks. */
export const RIVER_DEPTH = 1.9;
/** How far into the river the slope of the bank reaches. */
const SLOPE = 2.6;
const RAIL = { from: 0.5, to: 0.82, post: 0.86, spacing: 4, thickness: 0.08 };

/** Sloping banks and the guard rail on top of them. */
export function addBanks(g: GeometryBuilder, tile: Tile, terrain: Terrain): void {
  for (const { a, b, inA, inB } of bankEdges(tile)) {
    const at = (t: number, into: number, up: number): Point => {
      const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
      const dx = inA[0] + (inB[0] - inA[0]) * t, dz = inA[1] + (inB[1] - inA[1]) * t;
      return [x + dx * into, terrain.heightAt(x, z) + up, z + dz * into];
    };
    const nx = inA[0] + inB[0], nz = inA[1] + inB[1];
    const cuts = drapeSegment(a[0], a[2], b[0], b[2], terrain);
    for (let k = 1; k < cuts.length; k++) {
      const s = cuts[k - 1]!, t = cuts[k]!;
      faceTo(g, [at(s, 0, 0), at(t, 0, 0), at(t, SLOPE, -RIVER_DEPTH), at(s, SLOPE, -RIVER_DEPTH)], BANK, nx, 2, nz);
      for (const [into, side] of [[0, -1], [RAIL.thickness, 1]] as const) {
        faceTo(g, [at(s, into, RAIL.from), at(t, into, RAIL.from), at(t, into, RAIL.to), at(s, into, RAIL.to)], GUARD_RAIL, nx * side, 0, nz * side);
      }
      faceTo(g, [at(s, 0, RAIL.to), at(t, 0, RAIL.to), at(t, RAIL.thickness, RAIL.to), at(s, RAIL.thickness, RAIL.to)], GUARD_RAIL, 0, 1, 0);
    }
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const posts = Math.max(1, Math.round(length / RAIL.spacing));
    for (let i = 0; i < posts; i++) {
      const t = i / posts, w = Math.min(0.5, 0.07 / length);
      for (const [into, side] of [[-0.02, -1], [RAIL.thickness + 0.05, 1]] as const) {
        faceTo(g, [at(t, into, 0), at(t + w * 2, into, 0), at(t + w * 2, into, RAIL.post), at(t, into, RAIL.post)], GUARD_RAIL, nx * side, 0, nz * side);
      }
    }
  }
}
