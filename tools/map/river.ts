import { Terrain } from '../../shared/terrain.ts';
import type { TerrainGrid } from '../../shared/terrain.ts';
import type { PlanePoint } from './projection.ts';

const SAMPLE = 10;
/** Everything this close to the middle of the river is level with its banks. */
const FLAT = 45;
/** Where the change ends. */
const FAR = 110;

/**
 * The satellite sees the river as a slope with bumps. Here the ground beside it becomes
 * level from bank to bank, and never rises downstream. The line follows the current.
 */
export function levelBanks(grid: TerrainGrid, line: readonly PlanePoint[]): TerrainGrid {
  const terrain = new Terrain(grid);
  const maxX = grid.minX + (grid.cols - 1) * grid.step, maxZ = grid.minZ + (grid.rows - 1) * grid.step;
  const samples: { x: number; z: number; level: number }[] = [];
  let level = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!;
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / SAMPLE));
    for (let k = 0; k < count; k++) {
      const x = a.x + ((b.x - a.x) * k) / count, z = a.z + ((b.z - a.z) * k) / count;
      if (x < grid.minX || x > maxX || z < grid.minZ || z > maxZ) continue;
      level = Math.min(level, terrain.heightAt(x, z));
      samples.push({ x, z, level });
    }
  }
  if (!samples.length) return grid;
  const heights = grid.heights.map((h, k) => {
    const x = grid.minX + (k % grid.cols) * grid.step, z = grid.minZ + Math.floor(k / grid.cols) * grid.step;
    let nearest = FAR;
    let target = h;
    for (const s of samples) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d >= nearest) continue;
      nearest = d;
      target = s.level;
    }
    const t = Math.min(1, Math.max(0, (FAR - nearest) / (FAR - FLAT)));
    return Math.round((h + (target - h) * t * t * (3 - 2 * t)) * 100) / 100;
  });
  return { ...grid, heights };
}
