import type { Bounds } from '../../shared/mapFormat.ts';
import { centroid, cleanRings, grow, overlap, rectPath, shapeArea, shapePaths, subtract, toPath, unite } from './geometry.ts';
import type { Paths, Shape } from './geometry.ts';
import type { Footprint } from './overture.ts';
import type { Projection } from './projection.ts';
import { contains } from './tiles.ts';

const CELL = 125;
/** The land around a cell that its buildings may reach. */
const REACH = 60;
const MIN_AREA = 12;
/** Share of the outline that has to stay after what other data already occupies is cut off. */
const MIN_LEFT = 0.55;
/** Strips narrower than twice this are left out. */
const SLIVER = 0.6;

export interface FittedFootprint { footprint: Footprint; shape: Shape }

/**
 * Fits outlines traced from aerial images between streets, water and the buildings that
 * are already there, which are more reliable. What hardly fits is dropped.
 */
export function fitFootprints(
  footprints: readonly Footprint[], occupied: Paths, bounds: Bounds, projection: Projection, onDrop: (reason: string, id: string) => void,
): FittedFootprint[] {
  const cells = new Map<string, Paths>();
  const col = (x: number): number => Math.floor((x - bounds.minX) / CELL);
  const row = (z: number): number => Math.floor((z - bounds.minZ) / CELL);
  const cellAt = (i: number, j: number): Paths => {
    const key = `${i},${j}`;
    let cell = cells.get(key);
    if (!cell) {
      const x = bounds.minX + i * CELL, z = bounds.minZ + j * CELL;
      cells.set(key, (cell = overlap(occupied, [rectPath({ minX: x - REACH, minZ: z - REACH, maxX: x + CELL + REACH, maxZ: z + CELL + REACH })])));
    }
    return cell;
  };

  const candidates = footprints
    .map((footprint) => ({ footprint, shape: cleanRings([toPath(footprint.ring.map(projection.toPlane))], [], 1)[0] }))
    .filter((c): c is FittedFootprint => {
      if (!c.shape) onDrop('contorno do Overture inválido', c.footprint.id);
      return c.shape !== undefined && contains(bounds, centroid(c.shape));
    })
    // Where outlines overlap, the larger one stays whole.
    .sort((a, b) => shapeArea(b.shape) - shapeArea(a.shape) || (a.footprint.id < b.footprint.id ? -1 : 1));

  const result: FittedFootprint[] = [];
  for (const { footprint, shape } of candidates) {
    const whole = shapeArea(shape);
    if (whole < MIN_AREA) {
      onDrop(`contorno do Overture menor que ${MIN_AREA} m²`, footprint.id);
      continue;
    }
    const { x, z } = centroid(shape);
    const free = subtract(shapePaths([shape]), cellAt(col(x), row(z)));
    const opened = free.length ? grow(grow(free, -SLIVER), SLIVER) : [];
    const [best] = cleanRings(unite(opened), [], MIN_AREA).sort((a, b) => shapeArea(b) - shapeArea(a));
    if (!best || shapeArea(best) < whole * MIN_LEFT || !contains(bounds, centroid(best))) {
      onDrop('contorno do Overture sobre rua, água ou outro prédio', footprint.id);
      continue;
    }
    result.push({ footprint, shape: best });
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) cellAt(col(x) + i, row(z) + j).push(...shapePaths([best]));
  }
  return result;
}
