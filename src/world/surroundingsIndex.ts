import type { Tile } from '../../shared/mapFormat.ts';
import { insidePolygon, insideRing } from './polygon.ts';

const TREES = ['tree', 'ipeYellow', 'ipePink', 'sibipiruna'] as const;

/** What is around a point, for the sounds. */
export class SurroundingsIndex {
  private readonly tiles: Tile[];

  constructor(tiles: Tile[]) {
    this.tiles = tiles;
  }

  private at(x: number, z: number): Tile | undefined {
    return this.tiles.find(({ bounds: b }) => x >= b.minX && x < b.maxX && z >= b.minZ && z < b.maxZ);
  }

  /** Grass or earth, where nobody paved it. */
  isSoft(x: number, z: number): boolean {
    const tile = this.at(x, z);
    if (!tile || tile.paving.some((p) => insideRing(x, z, p.ring))) return false;
    return [...tile.surfaces.green, ...tile.surfaces.earth].some((p) => insidePolygon(x, z, p));
  }

  /** Trees nearby, from 0 to 1. */
  leafiness(x: number, z: number): number {
    const tile = this.at(x, z);
    if (!tile) return 0;
    let count = 0;
    for (const kind of TREES) for (const p of tile.props[kind]) if (Math.hypot(p[0] - x, p[2] - z) < 35) count++;
    return Math.min(1, count / 14);
  }
}
