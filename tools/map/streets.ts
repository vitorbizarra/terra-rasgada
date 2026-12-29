import type { Crosswalk, Junction, StreetSign, Vec3 } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { hasSidewalk } from './attributes.ts';
import type { Sidewalks } from './attributes.ts';
import { bufferLine, circle, overlap, overlapArea, toPath } from './geometry.ts';
import type { Paths, Path } from './geometry.ts';
import type { Raster } from './raster.ts';

export interface RoadShape {
  id: string;
  name: string | null;
  kind: string;
  width: number;
  /** The width may shrink down to this one where the buildings leave less room. */
  narrowest: number;
  use: 'vehicle' | 'pedestrian';
  lanes: number;
  oneway: boolean;
  line: Path;
  area: Paths;
  sidewalks: Sidewalks;
  /** Side of the painted parking spaces, once they are placed. */
  parking?: 1 | -1;
}

const FIT = { step: 4, reach: 12, sidewalk: 1.3, share: 0.2 };

/**
 * Narrows the streets whose estimated width does not fit between the real buildings.
 * All the ways of a street get the same limit, or its edges would go in and out.
 */
export function fitBetweenBuildings(roads: RoadShape[], built: Raster, inMap: (x: number, z: number) => boolean): RoadShape[] {
  const streets = new Map<string, RoadShape[]>();
  for (const r of roads) {
    const key = `${r.kind} ${r.name ?? r.id}`;
    if (r.narrowest < r.width) streets.set(key, [...(streets.get(key) ?? []), r]);
  }
  const limits = new Map<RoadShape, number>();
  for (const ways of streets.values()) {
    const room: number[] = [];
    let samples = 0;
    for (const { line } of ways) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!, b = line[i]!;
        const length = Math.hypot(b.x - a.x, b.y - a.y) / 100;
        const dx = (b.x - a.x) / 100 / length, dz = (b.y - a.y) / 100 / length;
        for (let s = FIT.step / 2; s < length; s += FIT.step) {
          const x = a.x / 100 + dx * s, z = a.y / 100 + dz * s;
          if (!inMap(x, z)) continue;
          samples++;
          for (const side of [-1, 1]) {
            for (let d = 1; d < FIT.reach && inMap(x - dz * d * side, z + dx * d * side); d += 0.25) {
              if (!built.isTaken(x - dz * d * side, z + dx * d * side)) continue;
              room.push(d);
              break;
            }
          }
        }
      }
    }
    // A few walls that stick out do not make the whole street narrow.
    if (room.length < Math.max(4, samples * FIT.share)) continue;
    room.sort((a, b) => a - b);
    const limit = 2 * (room[Math.floor(room.length * FIT.share)]! - FIT.sidewalk);
    for (const way of ways) limits.set(way, limit);
  }
  return roads.map((r) => {
    const limit = limits.get(r);
    if (limit === undefined || limit >= r.width) return r;
    const width = round(Math.max(r.narrowest, limit), 10);
    return { ...r, width, area: bufferLine(r.line, width) };
  });
}

const CROSSWALK = {
  length: 3,
  /** Between the crosswalk and the curve of the corner. */
  gap: 0.3,
  /** Room for the line where the cars stop. */
  stop: 1.6,
  /** Farther than this from the middle of the junction, nobody would use it. */
  reach: 24,
  /** Between two of the same street that belong to neighbouring junctions. */
  apart: 17,
};
/** Junctions closer than this are the two halves of the same one. */
const SAME_JUNCTION = 18;

interface Approach {
  road: RoadShape;
  /** Unit vector away from the junction. */
  x: number;
  z: number;
  /** Index of the junction in the line, and the way that leaves it. */
  at: number;
  step: 1 | -1;
}

export interface JunctionData extends Junction {
  approaches: Approach[];
}

/** Finds the points where at least three street arms meet. */
export function findJunctions(roads: RoadShape[]): JunctionData[] {
  const nodes = new Map<string, { x: number; z: number; approaches: Approach[] }>();
  for (const road of roads) {
    if (!hasSidewalk(road.kind)) continue;
    road.line.forEach((p, i) => {
      const key = `${p.x},${p.y}`;
      const node = nodes.get(key) ?? { x: p.x / 100, z: p.y / 100, approaches: [] };
      nodes.set(key, node);
      for (const step of [-1, 1] as const) {
        const q = road.line[i + step];
        if (!q) continue;
        const dx = (q.x - p.x) / 100;
        const dz = (q.y - p.y) / 100;
        const d = Math.hypot(dx, dz);
        node.approaches.push({ road, x: dx / d, z: dz / d, at: i, step });
      }
    });
  }
  return [...nodes.values()]
    .filter((n) => n.approaches.length >= 3)
    .map((n) => {
      const walk = Math.max(...n.approaches.map(({ road }) => Math.max(road.sidewalks.left, road.sidewalks.right)));
      return { ...n, radius: Math.max(...n.approaches.map((a) => clearDistance(a, n.approaches))) + walk };
    });
}

/** Distance along an arm at which it has left the carriageways of the other arms. */
function clearDistance(arm: Approach, all: Approach[]): number {
  let distance = arm.road.width / 2;
  for (const other of all) {
    if (other === arm) continue;
    const sin = Math.abs(arm.x * other.z - arm.z * other.x);
    const cos = arm.x * other.x + arm.z * other.z;
    // The other half of the same street does not cross this one.
    if (sin < 0.3) continue;
    distance = Math.max(distance, (other.road.width / 2 + (arm.road.width / 2) * Math.abs(cos)) / sin);
  }
  return Math.min(distance, 16);
}

/** Position and unit direction at a distance from the junction, following the bends of the street. */
function alongArm({ road, at, step }: Approach, distance: number): { x: number; z: number; dx: number; dz: number; index: number } | null {
  let left = distance;
  for (let i = at; road.line[i + step]; i += step) {
    const a = road.line[i]!, b = road.line[i + step]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y) / 100;
    const dx = (b.x - a.x) / 100 / length, dz = (b.y - a.y) / 100 / length;
    if (left <= length) return { x: a.x / 100 + dx * left, z: a.y / 100 + dz * left, dx, dz, index: i + step };
    left -= length;
  }
  return null;
}

/** Rectangle along a direction: `from` and `to` ahead of the point, `left` and `right` across it. */
function rectangleAt(p: { x: number; z: number; dx: number; dz: number }, from: number, to: number, left: number, right: number): Path {
  return toPath([[from, left], [from, right], [to, right], [to, left]].map(([s, o]) => ({ x: p.x + p.dx * s! - p.dz * o!, z: p.z + p.dz * s! + p.dx * o! })));
}

/** The stripes and the line where the cars stop. */
export const crosswalkArea = (x: number, z: number, heading: number, width: number): Path => {
  return rectangleAt({ x, z, dx: -Math.sin(heading), dz: -Math.cos(heading) }, -CROSSWALK.length / 2 - 0.3, CROSSWALK.length / 2 + CROSSWALK.stop, -width / 2, width / 2);
};

/**
 * One crosswalk on each street that leaves a junction, at the first place where it goes
 * straight from one kerb to the other. Without such a place there is none.
 */
export function findCrosswalks(junctions: JunctionData[], carriageway: Paths, inside: (x: number, z: number) => boolean, terrain: Terrain): Crosswalk[] {
  const found: { crosswalk: Crosswalk; group: number; street: string }[] = [];
  const groups = groupJunctions(junctions);
  const nodes = new Set(junctions.map((j) => `${Math.round(j.x * 100)},${Math.round(j.z * 100)}`));
  const half = CROSSWALK.length / 2;
  junctions.forEach((j, n) => {
    if (!inside(j.x, j.z)) return;
    const near = overlap(carriageway, [circle(j.x, j.z, CROSSWALK.reach + 12)]);
    for (const arm of j.approaches) {
      const { road, step } = arm;
      if (road.width < 5) continue;
      const side = road.width / 2;
      for (let s = clearDistance(arm, j.approaches) + half; s < CROSSWALK.reach; s += 0.5) {
        const start = alongArm(arm, s - half), p = alongArm(arm, s), end = alongArm(arm, s + half + CROSSWALK.stop);
        if (!start || !p || !end) break;
        // It got to the next junction, which has its own.
        const next = road.line[end.index - step]!;
        if (end.index - step !== arm.at && nodes.has(`${next.x},${next.y}`)) break;
        if (start.dx * end.dx + start.dz * end.dz < 0.985) continue;
        const share = (path: Path): number => overlapArea([path], near) / overlapArea([path], [path]);
        if (share(rectangleAt(p, -half, half, -side + 0.15, side - 0.15)) < 0.99) continue;
        const kerbs = [rectangleAt(p, -half - CROSSWALK.gap, half, -side - 0.8, -side - 0.3), rectangleAt(p, -half - CROSSWALK.gap, half, side + 0.3, side + 0.8)];
        if (kerbs.some((kerb) => share(kerb) > 0.05)) continue;
        const street = road.name ?? road.id;
        const taken = found.some(({ crosswalk: { position: [x, , z] }, ...other }) => {
          const d = Math.hypot(x - p.x, z - p.z);
          return d < 6 || (other.group !== groups[n] && other.street === street && d < CROSSWALK.apart);
        });
        if (!taken && inside(p.x, p.z)) {
          const stop = !road.oneway ? 'half' : step < 0 ? 'all' : undefined;
          found.push({ group: groups[n]!, street, crosswalk: { position: vec(p.x, p.z, terrain), heading: round(Math.atan2(-p.dx, -p.dz), 1000), width: road.width, ...(stop && { stop }) } });
        }
        break;
      }
    }
  });
  return found.map((f) => f.crosswalk);
}

function groupJunctions(junctions: JunctionData[]): number[] {
  const groups = junctions.map((_, i) => i);
  junctions.forEach((a, i) => {
    for (let k = 0; k < i; k++) {
      const b = junctions[k]!;
      if (Math.hypot(a.x - b.x, a.z - b.z) >= SAME_JUNCTION) continue;
      const from = groups[i]!, to = groups[k]!;
      groups.forEach((g, m) => { if (g === from) groups[m] = to; });
    }
  });
  return groups;
}

/** Name plates on a post at one corner of each junction. */
export function placeSigns(junctions: JunctionData[], taken: Raster, terrain: Terrain): StreetSign[] {
  const signs: StreetSign[] = [];
  for (const j of junctions) {
    const plates = new Map<string, number>();
    for (const a of j.approaches) {
      if (a.road.name && !plates.has(a.road.name)) plates.set(a.road.name, round(Math.atan2(-a.x, -a.z), 1000));
    }
    if (!plates.size) continue;
    if (signs.some((s) => Math.hypot(s.position[0] - j.x, s.position[2] - j.z) < 18 && s.plates.every((p) => plates.has(p.name)))) continue;
    const spot = findCorner(j, taken);
    if (!spot) continue;
    signs.push({
      position: vec(spot.x, spot.z, terrain),
      plates: [...plates].slice(0, 2).map(([name, heading]) => ({ name, heading })),
    });
  }
  return signs;
}

function findCorner(j: JunctionData, taken: Raster): { x: number; z: number } | null {
  for (let r = 4; r < 18; r += 0.5) {
    for (let k = 0; k < 24; k++) {
      const angle = (k / 24) * Math.PI * 2 + 0.6;
      const x = j.x + Math.cos(angle) * r;
      const z = j.z + Math.sin(angle) * r;
      if (taken.isClear(x, z, 0.6)) return { x, z };
    }
  }
  return null;
}

export const round = (n: number, by = 100): number => Math.round(n * by) / by;
export const vec = (x: number, z: number, terrain: Terrain): Vec3 => [round(x), round(terrain.heightAt(x, z)), round(z)];
