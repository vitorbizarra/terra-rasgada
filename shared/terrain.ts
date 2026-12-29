/** Regular grid of heights. Heights go along X first, then row by row along Z. */
export interface TerrainGrid {
  minX: number;
  minZ: number;
  step: number;
  cols: number;
  rows: number;
  heights: number[];
}

/**
 * Ground made of flat triangles. The map pipeline, the renderer and the physics
 * all use this same surface, so nothing floats or sinks.
 */
export class Terrain {
  readonly grid: TerrainGrid;

  constructor(grid: TerrainGrid) {
    this.grid = grid;
  }

  heightAt(x: number, z: number): number {
    const { minX, minZ, step, cols, rows, heights } = this.grid;
    const gx = Math.min(cols - 1.000001, Math.max(0, (x - minX) / step));
    const gz = Math.min(rows - 1.000001, Math.max(0, (z - minZ) / step));
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const u = gx - i;
    const v = gz - j;
    const k = j * cols + i;
    const h00 = heights[k]!;
    const h10 = heights[k + 1]!;
    const h01 = heights[k + cols]!;
    const h11 = heights[k + cols + 1]!;
    // Each cell is split along the diagonal from (1, 0) to (0, 1).
    return u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  }
}
