import type { Bounds } from '../../shared/mapFormat.ts';
import type { TerrainGrid } from '../../shared/terrain.ts';
import type { PlanePoint } from './projection.ts';

export interface ElevationCache {
  terrain: TerrainGrid;
  surroundings: TerrainGrid;
}

export function emptyGrid(area: Bounds, step: number): TerrainGrid {
  const count = (from: number, to: number): number => Math.round((to - from) / step) + 1;
  return { minX: area.minX, minZ: area.minZ, step, cols: count(area.minX, area.maxX), rows: count(area.minZ, area.maxZ), heights: [] };
}

export function gridPoints(g: TerrainGrid): PlanePoint[] {
  const points: PlanePoint[] = [];
  for (let j = 0; j < g.rows; j++) {
    for (let i = 0; i < g.cols; i++) points.push({ x: g.minX + i * g.step, z: g.minZ + j * g.step });
  }
  return points;
}

/**
 * SRTM comes in whole metres and includes roofs and tree tops. Without smoothing,
 * the streets would have steps.
 */
export function smooth(g: TerrainGrid, sigma: number): TerrainGrid {
  const reach = Math.ceil((sigma * 2.5) / g.step);
  const heights = g.heights.map((_, k) => {
    const i = k % g.cols;
    const j = Math.floor(k / g.cols);
    let sum = 0;
    let weight = 0;
    for (let b = Math.max(0, j - reach); b <= Math.min(g.rows - 1, j + reach); b++) {
      for (let a = Math.max(0, i - reach); a <= Math.min(g.cols - 1, i + reach); a++) {
        const w = Math.exp((-((a - i) ** 2 + (b - j) ** 2) * g.step ** 2) / (2 * sigma ** 2));
        sum += w * g.heights[b * g.cols + a]!;
        weight += w;
      }
    }
    return sum / weight;
  });
  return { ...g, heights };
}

/** Moves the grid so that the given elevation becomes 0, rounded to centimetres. */
export const lower = (g: TerrainGrid, by: number): TerrainGrid => ({
  ...g,
  heights: g.heights.map((h) => Math.round((h - by) * 100) / 100),
});
