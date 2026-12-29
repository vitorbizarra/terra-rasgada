import type { Crosswalk, Junction, StreetSign, Vec3 } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { hasSidewalk } from './attributes.ts';
import type { Sidewalks } from './attributes.ts';
import { bufferLine } from './geometry.ts';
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

const CROSSWALK_GAP = 0.8;
const CROSSWALK_LENGTH = 3;
/** Shorter pieces are usually links between two halves of the same junction. */
const MIN_APPROACH = 16;

interface Approach {
  road: RoadShape;
  /** Unit vector away from the junction. */
  x: number;
  z: number;
  length: number;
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
      for (const step of [-1, 1]) {
        const q = road.line[i + step];
        if (!q) continue;
        const dx = (q.x - p.x) / 100;
        const dz = (q.y - p.y) / 100;
        const d = Math.hypot(dx, dz);
        let length = 0;
        for (let k = i; road.line[k + step]; k += step) {
          const a = road.line[k]!;
          const b = road.line[k + step]!;
          length += Math.hypot(b.x - a.x, b.y - a.y) / 100;
        }
        node.approaches.push({ road, x: dx / d, z: dz / d, length });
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

export function findCrosswalks(junctions: JunctionData[], terrain: Terrain): Crosswalk[] {
  const result: Crosswalk[] = [];
  for (const j of junctions) {
    for (const arm of j.approaches) {
      const distance = clearDistance(arm, j.approaches) + CROSSWALK_GAP + CROSSWALK_LENGTH / 2;
      if (arm.length < Math.max(MIN_APPROACH, distance + 4) || arm.road.width < 5) continue;
      const x = j.x + arm.x * distance;
      const z = j.z + arm.z * distance;
      if (result.some((c) => Math.hypot(c.position[0] - x, c.position[2] - z) < 6)) continue;
      result.push({ position: vec(x, z, terrain), heading: round(Math.atan2(-arm.x, -arm.z), 1000), width: arm.road.width });
    }
  }
  return result;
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
