import { PROP_KINDS } from '../../shared/mapFormat.ts';
import type { Bay, BayUse, Bounds, Crosswalk, PropKind, PropPlacement, Vec3 } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { hash01, hasSidewalk } from './attributes.ts';
import { isCommercial } from './lots.ts';
import type { StreetRules } from './placing.ts';
import type { PlanePoint } from './projection.ts';
import { createRandom, pick } from './random.ts';
import type { Raster } from './raster.ts';
import { round } from './streets.ts';
import type { JunctionData, RoadShape } from './streets.ts';

export type Props = Record<PropKind, PropPlacement[]>;

export interface PlacedProp {
  kind: PropKind;
  x: number;
  z: number;
  heading?: number;
  scale?: number;
  /** Height above the ground, for what stands on a terrace. */
  lift?: number;
}

export interface PropInput {
  roads: RoadShape[];
  streets: Record<string, StreetRules>;
  junctions: JunctionData[];
  crosswalks: Crosswalk[];
  /** Not beyond the edge of the map. */
  inside: (x: number, z: number) => boolean;
  terrain: Terrain;
  /** Buildings and walls. */
  built: Raster;
  /** Carriageways. */
  carriageway: Raster;
  green: Raster;
  plaza: Raster;
  water: Raster;
  /** Railways, car parks and the like: no trees. */
  reserved: Raster;
  /** Squares laid out by hand: nothing is scattered on them. */
  designed: Raster;
  /** Old gardens with large trees close together. */
  woods: Raster;
  /** Objects put in place by hand. */
  placed: PlacedProp[];
  signals: PlanePoint[];
  /** No parking spaces around these points. */
  keepFree: PlanePoint[];
  bounds: Bounds;
}

export const POLE_HEIGHT = 8;
const POLE_SPACING = 32;
const WIRE_REACH = 48;
const PARKING = { slot: 5.5, minRoad: 6.6, halfWidth: 0.95, gap: 0.25, halfLength: 2.2, crosswalk: 7 };
const STREET_TREES: readonly PropKind[] = ['tree', 'sibipiruna', 'ipeYellow', 'ipePink', 'tree'];
const PARK_TREES: readonly PropKind[] = ['tree', 'tree', 'ipeYellow', 'ipePink', 'palm', 'tree'];
const WOOD_TREES: readonly PropKind[] = ['tree', 'tree', 'tree', 'tree', 'tree', 'tree', 'palm', 'ipeYellow', 'ipePink'];
const YARD_TREES: readonly PropKind[] = ['tree', 'tree', 'tree', 'tree', 'palm', 'ipeYellow', 'ipePink'];

/**
 * Street furniture. OpenStreetMap has almost none of it here, so apart from the
 * traffic lights the positions are plausible, not real.
 */
export function placeProps(input: PropInput): { props: Props; wires: [Vec3, Vec3][]; bays: Bay[] } {
  const props = Object.fromEntries(PROP_KINDS.map((k) => [k, [] as PropPlacement[]])) as Props;
  const wires: [Vec3, Vec3][] = [];
  const bays: Bay[] = [];
  const { terrain, built, carriageway } = input;
  const { bounds, water } = input;
  const inMap = (x: number, z: number): boolean => x > bounds.minX + 1.5 && x < bounds.maxX - 1.5 && z > bounds.minZ + 1.5 && z < bounds.maxZ - 1.5;
  const add = (kind: PropKind, x: number, z: number, heading = 0, scale = 1, lift = 0): void => {
    props[kind].push([round(x), round(terrain.heightAt(x, z) + lift), round(z), round(heading, 1000), round(scale)]);
  };
  const nearJunction = (x: number, z: number, margin: number): boolean =>
    input.junctions.some((j) => Math.hypot(j.x - x, j.z - z) < j.radius + margin);
  const onSidewalk = (x: number, z: number, radius: number): boolean =>
    inMap(x, z) && !input.crosswalks.some((c) => Math.hypot(c.position[0] - x, c.position[2] - z) < c.width / 2 + 1.4) && built.isClear(x, z, radius) && carriageway.isClear(x, z, 0.3) && water.isClear(x, z, 0.4);

  // Alleys and driveways, where a parked car would close the way.
  const mouths = input.roads.filter((r) => r.use === 'vehicle' && !hasSidewalk(r.kind)).flatMap((r) => [r.line[0]!, r.line.at(-1)!]).map((p) => ({ x: p.x / 100, z: p.y / 100 }));

  for (const road of input.roads) {
    const walk = walkAlong(road);
    if (road.kind === 'pedestrian') {
      for (let s = 9; s < walk.length; s += 18) {
        const p = walk.at(s, road.width / 2 - 1.2);
        if (onSidewalk(p.x, p.z, 0.5)) add(s % 36 < 18 ? 'lamp' : 'bench', p.x, p.z, p.heading + Math.PI / 2);
      }
      continue;
    }
    if (!hasSidewalk(road.kind)) continue;
    const rules = input.streets[road.id] ?? {};
    const kerb = rules.parking === 'left' ? -1 : 1;

    let last: { x: number; z: number; top: Vec3 } | null = null;
    for (let s = 6; s < walk.length; s += POLE_SPACING) {
      const p = walk.at(s, kerb * (road.width / 2 + 0.45));
      if (!onSidewalk(p.x, p.z, 0.3) || nearJunction(p.x, p.z, -3)) continue;
      const kind = hash01(`pole/${road.id}/${s}`) < 0.2 ? 'transformerPole' : 'pole';
      add(kind, p.x, p.z, p.heading + (kerb < 0 ? Math.PI : 0));
      const top: Vec3 = [round(p.x), round(terrain.heightAt(p.x, p.z) + POLE_HEIGHT - 0.7), round(p.z)];
      if (last && Math.hypot(last.x - p.x, last.z - p.z) < WIRE_REACH) wires.push([last.top, top]);
      last = { x: p.x, z: p.z, top };
    }

    const random = createRandom(`props/${road.id}`);
    for (let s = 5; s < walk.length && rules.trees !== false; s += 9 + random() * 14) {
      const p = walk.at(s, -kerb * (road.width / 2 + 0.75));
      if (random() < 0.45 && onSidewalk(p.x, p.z, 0.55) && !nearJunction(p.x, p.z, 1)) {
        add(pick(STREET_TREES, random()), p.x, p.z, random() * 6.28, 0.6 + random() * 0.25);
      }
    }

    // Small things that every street has. Places detailed by hand bring their own.
    const kit = createRandom(`kit/${road.id}`);
    const spare = (x: number, z: number): boolean => onSidewalk(x, z, 0.5) && input.designed.isClear(x, z, 0.5) && !nearJunction(x, z, 0);
    for (let s = 14 + kit() * 12; s < walk.length - 4; s += 38) {
      const p = walk.at(s, 0.9);
      if (inMap(p.x, p.z) && built.isClear(p.x, p.z, 0.5)) add('manhole', p.x, p.z);
    }
    if (isCommercial(road)) {
      for (let s = 20 + kit() * 20; s < walk.length - 4; s += 55) {
        const p = walk.at(s, -kerb * (road.width / 2 + 0.5));
        if (spare(p.x, p.z)) add('bin', p.x, p.z);
      }
      const p = walk.at(walk.length * 0.5, -kerb * (road.width / 2 + 0.9));
      if (kit() < 0.35 && walk.length > 60 && spare(p.x, p.z)) add('phoneBooth', p.x, p.z, p.heading + (kerb * Math.PI) / 2);
    }

    if (road.width < PARKING.minRoad || rules.bays === false) continue;
    if (!isCommercial(road) && hash01(`bays/${road.id}`) >= 0.45) continue;
    let count = 0;
    for (let s = 4; s < walk.length - 4; s += PARKING.slot) {
      const p = walk.at(s, kerb * (road.width / 2 - PARKING.halfWidth - PARKING.gap));
      if (nearJunction(p.x, p.z, 5.5) || !inMap(p.x, p.z)) continue;
      if (input.crosswalks.some((c) => Math.hypot(c.position[0] - p.x, c.position[2] - p.z) < PARKING.crosswalk)) continue;
      // On a bend, or where the street ends, the corners would be on the sidewalk.
      const corners = [-1, 1].flatMap((a) => [-0.85, 0.85].map((b) => walk.at(s + a * PARKING.slot * 0.45, kerb * (road.width / 2 - PARKING.halfWidth - PARKING.gap + b * PARKING.halfWidth))));
      if (s + PARKING.slot / 2 > walk.length || corners.some((c) => !carriageway.isTaken(c.x, c.z) || !input.inside(c.x, c.z))) continue;
      if (mouths.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < road.width / 2 + 4)) continue;
      if (input.keepFree.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 22) || !built.isClear(p.x, p.z, PARKING.halfLength)) continue;
      // The outer side has to be free as well, or there would be no room left to pass.
      const middle = walk.at(s, -kerb * 0.6);
      if (!built.isClear(middle.x, middle.z, 1.6)) continue;
      const use: BayUse = count % 9 === 4 ? 'disabled' : count % 9 === 7 ? 'motorbike' : 'car';
      road.parking = kerb;
      bays.push({ position: [round(p.x), round(terrain.heightAt(p.x, p.z)), round(p.z)], heading: round(p.heading, 1000), kerb, use });
      const post = walk.at(Math.max(0, s - PARKING.slot / 2), kerb * (road.width / 2 + 0.35));
      if (count++ % 5 === 0 && onSidewalk(post.x, post.z, 0.15)) add('signPost', post.x, post.z, p.heading);
    }
  }

  for (const p of input.placed) add(p.kind, p.x, p.z, p.heading, p.scale, p.lift);
  scatter(input, add);
  for (const s of input.signals) placeSignal(s, input, onSidewalk, add);
  return { props, wires, bays };
}

type Add = (kind: PropKind, x: number, z: number, heading?: number, scale?: number) => void;

function scatter({ green, plaza, designed, woods, reserved, water, built, carriageway, bounds }: PropInput, add: Add): void {
  const each = (area: Raster, spacing: number, key: string, place: (x: number, z: number, r: (n: string) => number) => void): void => {
    for (let gx = bounds.minX + spacing / 2; gx < bounds.maxX; gx += spacing) {
      for (let gz = bounds.minZ + spacing / 2; gz < bounds.maxZ; gz += spacing) {
        const r = (n: string): number => hash01(`${key}/${gx}/${gz}/${n}`);
        const x = gx + (r('x') - 0.5) * spacing * 0.7;
        const z = gz + (r('z') - 0.5) * spacing * 0.7;
        if (area.isTaken(x, z) && designed.isClear(x, z, 1) && built.isClear(x, z, 2.4) && carriageway.isClear(x, z, 1.6) && water.isClear(x, z, 1.5)) place(x, z, r);
      }
    }
  };
  each(green, 8.5, 'green', (x, z, r) => {
    if (woods.isTaken(x, z)) {
      if (r('p') < 0.86) add(pick(WOOD_TREES, r('k')), x, z, r('h') * 6.28, 1.25 + r('s') * 0.75);
    } else if (r('p') < 0.78) add(pick(PARK_TREES, r('k')), x, z, r('h') * 6.28, 0.8 + r('s') * 0.5);
  });
  // Backyards and empty lots.
  for (let x = bounds.minX + 5; x < bounds.maxX; x += 10) {
    for (let z = bounds.minZ + 5; z < bounds.maxZ; z += 10) {
      const r = (n: string): number => hash01(`yard/${x}/${z}/${n}`);
      const px = x + (r('x') - 0.5) * 8;
      const pz = z + (r('z') - 0.5) * 8;
      if (r('p') > 0.5 || !built.isClear(px, pz, 2.2) || !carriageway.isClear(px, pz, 5.5)) continue;
      if (![green, plaza, water, designed, reserved].every((area) => area.isClear(px, pz, 1))) continue;
      add(pick(YARD_TREES, r('k')), px, pz, r('h') * 6.28, 0.6 + r('s') * 0.4);
    }
  }
  each(plaza, 10, 'plaza', (x, z, r) => {
    const p = r('p');
    if (p < 0.42) add(pick(PARK_TREES, r('k')), x, z, r('h') * 6.28, 0.8 + r('s') * 0.45);
    else if (p < 0.6) add('bench', x, z, Math.floor(r('h') * 4) * (Math.PI / 2));
    else if (p < 0.68) add('lamp', x, z);
    else if (p < 0.73) add('bin', x, z);
  });
}

/** OSM puts the traffic light on the street itself; the post goes to the closest sidewalk. */
function placeSignal(s: PlanePoint, input: PropInput, free: (x: number, z: number, r: number) => boolean, add: Add): void {
  let heading = 0;
  let best = Infinity;
  for (const road of input.roads) {
    if (road.use !== 'vehicle') continue;
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1]!;
      const b = road.line[i]!;
      const ax = a.x / 100, az = a.y / 100, dx = b.x / 100 - ax, dz = b.y / 100 - az;
      const t = Math.min(1, Math.max(0, ((s.x - ax) * dx + (s.z - az) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(s.x - ax - dx * t, s.z - az - dz * t);
      if (d < best) {
        best = d;
        heading = Math.atan2(-dx, -dz);
      }
    }
  }
  if (best > 6) return;
  for (let r = 2; r < 12; r += 0.5) {
    // Right-hand side of the direction of travel.
    const x = s.x + Math.cos(heading) * r;
    const z = s.z - Math.sin(heading) * r;
    if (free(x, z, 0.4)) {
      add('trafficLight', x, z, heading);
      return;
    }
  }
}

interface Walk {
  length: number;
  /** Point at a distance along the street, moved to the right by `side`. */
  at(s: number, side: number): PlanePoint & { heading: number };
}

function walkAlong(road: RoadShape): Walk {
  const points = road.line.map((p) => ({ x: p.x / 100, z: p.y / 100 }));
  const starts = [0];
  for (let i = 1; i < points.length; i++) {
    starts.push(starts[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z));
  }
  return {
    length: starts.at(-1)!,
    at(s, side) {
      let i = 1;
      while (i < points.length - 1 && starts[i]! < s) i++;
      const a = points[i - 1]!;
      const b = points[i]!;
      const length = starts[i]! - starts[i - 1]!;
      const dx = (b.x - a.x) / length;
      const dz = (b.z - a.z) / length;
      const t = s - starts[i - 1]!;
      return { x: a.x + dx * t - dz * side, z: a.z + dz * t + dx * side, heading: Math.atan2(-dx, -dz) };
    },
  };
}
