import type { BuildingUse } from '../../shared/mapFormat.ts';
import { hasSidewalk } from './attributes.ts';
import { toPath } from './geometry.ts';
import type { Path } from './geometry.ts';
import type { PlanePoint } from './projection.ts';
import { createRandom, pick } from './random.ts';
import type { Raster } from './raster.ts';
import type { RoadShape } from './streets.ts';
import { COMMON_TRADES } from './uses.ts';

export interface Lot {
  id: string;
  ring: Path;
  height: number;
  use: BuildingUse;
  trade?: string;
}

const MIN_DEPTH = 7;
/** Room between the carriageway and the lots where there is no sidewalk. */
const NO_SIDEWALK_SETBACK = 0.6;
const WALL_THICKNESS = 0.3;
const COMMERCIAL_KINDS = new Set(['primary', 'secondary', 'tertiary']);
export const isCommercial = (road: RoadShape): boolean => COMMERCIAL_KINDS.has(road.kind);

/** Corners start on the street and follow the direction of the front, so edge 0 is the front. */
type Rect = (along0: number, along1: number, back0: number, back1: number) => PlanePoint[];

/**
 * Fills the empty land beside the streets with plausible lots. `taken` holds
 * everything that has to stay free, and each new lot is added to it.
 */
export function fillLots(roads: RoadShape[], taken: Raster, inMap: (p: PlanePoint) => boolean, tall: (p: PlanePoint) => number): Lot[] {
  const lots: Lot[] = [];
  // Main streets choose first, so they get the corners. Those without cars take what is left.
  const last = (r: RoadShape): number => (r.kind === 'pedestrian' ? 1 : 0);
  const ordered = roads.filter((r) => hasSidewalk(r.kind) || last(r)).sort((a, b) => last(a) - last(b) || b.width - a.width || a.id.localeCompare(b.id));
  for (const road of ordered) {
    const commercial = isCommercial(road);
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1]!;
      const b = road.line[i]!;
      const length = Math.hypot(b.x - a.x, b.y - a.y) / 100;
      const dx = (b.x - a.x) / 100 / length;
      const dz = (b.y - a.y) / 100 / length;
      for (const side of [1, -1]) {
        const random = createRandom(`${road.id}/${i}/${side}`);
        const walk = side > 0 ? road.sidewalks.right : road.sidewalks.left;
        const front = road.width / 2 + Math.max(walk + 0.1, NO_SIDEWALK_SETBACK);
        const rect: Rect = (s0, s1, d0, d1) =>
          ([[s0, d0], [s1, d0], [s1, d1], [s0, d1]] as const).map(([s, d]) => ({
            x: a.x / 100 + dx * s - dz * side * (front + d),
            z: a.y / 100 + dz * s + dx * side * (front + d),
          }));
        let s = 0.5;
        while (s < length - 5) {
          // More towers where the region is tall.
          const tower = random() < (commercial ? 0.07 : 0.035) * (0.4 + 2 * tall({ x: a.x / 100, z: a.y / 100 }));
          let width = tower ? 15 + random() * 7 : 6.5 + random() * 6;
          if (length - s - width < 5) width = Math.min(length - s, 14);
          const wanted = tower ? 16 + random() * 6 : 11 + random() * 11;
          const depth = freeDepth(rect, s, width, wanted, taken);
          if (depth < MIN_DEPTH || !inMap(rect(s, s + width, 0, depth)[0]!)) {
            s += 1;
            continue;
          }
          const id = `g${road.id}-${i}-${side > 0 ? 'r' : 'l'}-${Math.round(s)}`;
          const add = (suffix: string, corners: PlanePoint[], height: number, use: BuildingUse, trade?: string): void => {
            lots.push({ id: id + suffix, ring: toPath(corners), height: Math.round(height * 100) / 100, use, ...(trade ? { trade } : {}) });
          };
          buildLot(rect, s, width, depth, { tower: tower && depth > 13, commercial }, random, add);
          taken.fill([toPath(rect(s, s + width, 0, depth))]);
          s += width;
        }
      }
    }
  }
  return lots;
}

function freeDepth(rect: Rect, s: number, width: number, wanted: number, taken: Raster): number {
  const inset = 0.45;
  let depth = 0;
  for (let d = inset; d <= wanted; d += 0.5) {
    for (let t = s + inset; t <= s + width - inset; t += 0.5) {
      const p = rect(t, t, d, d)[0]!;
      if (taken.isTaken(p.x, p.z)) return Math.max(0, depth - 0.3);
    }
    depth = d + inset;
  }
  return Math.min(depth, wanted);
}

function buildLot(
  rect: Rect,
  s: number,
  width: number,
  depth: number,
  kind: { tower: boolean; commercial: boolean },
  random: () => number,
  add: (suffix: string, corners: PlanePoint[], height: number, use: BuildingUse, trade?: string) => void,
): void {
  const end = s + width;
  const r = random();
  if (kind.tower) {
    add('', rect(s, end, 0, depth), 15 + Math.floor(random() * 11) * 3, random() < 0.7 ? 'apartments' : 'office');
  } else if (r < 0.05) {
    // Empty lot behind a wall.
    add('', rect(s, end, 0, WALL_THICKNESS), 2.3, 'wall');
  } else if (r < (kind.commercial ? 0.75 : 0.25)) {
    const height = random() < 0.45 ? 4.2 + random() : 7 + random() * 2;
    add('', rect(s, end, 0, depth), height, 'shop', pick(COMMON_TRADES, random()));
  } else if (depth > 11 && random() < 0.75) {
    // House behind a front wall.
    const yard = 2.5 + random() * 1.5;
    add('', rect(s, end, yard, depth), random() < 0.7 ? 3.3 + random() * 0.6 : 6.2 + random() * 0.6, 'house');
    add('w', rect(s, end, 0, WALL_THICKNESS), 1.5 + random() * 0.8, 'wall');
  } else {
    add('', rect(s, end, 0, depth), random() < 0.7 ? 3.4 + random() * 0.7 : 6.3 + random() * 0.6, 'house');
  }
}
