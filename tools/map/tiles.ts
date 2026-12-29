import type { Bounds } from '../../shared/mapFormat.ts';
import type { PlanePoint } from './projection.ts';

export interface TileCell {
  col: number;
  row: number;
  bounds: Bounds;
}

export function createTileCells(map: Bounds, size: number): TileCell[] {
  const cells: TileCell[] = [];
  const cols = Math.round((map.maxX - map.minX) / size);
  const rows = Math.round((map.maxZ - map.minZ) / size);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const minX = map.minX + col * size;
      const minZ = map.minZ + row * size;
      cells.push({ col, row, bounds: { minX, minZ, maxX: minX + size, maxZ: minZ + size } });
    }
  }
  return cells;
}

/** Half-open on the far sides, so a point on a boundary belongs to exactly one tile. */
export function contains(b: Bounds, p: PlanePoint): boolean {
  return p.x >= b.minX && p.x < b.maxX && p.z >= b.minZ && p.z < b.maxZ;
}

export const tileFileName = (c: { col: number; row: number }): string => `tile_${c.col}_${c.row}.json`;
