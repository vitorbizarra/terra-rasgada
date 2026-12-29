/** Shared by the places detailed by hand: their types, and helpers to put things in line. */
import type { BuildingLook, BuildingUse, LandmarkKind, Mosaic, PavingColor } from '../../shared/mapFormat.ts';
import { cleanRings, roundCorners, toPath, unite } from './geometry.ts';
import type { PlacedProp } from './props.ts';

export type XZ = readonly [x: number, z: number];
export type Ring = readonly XZ[];

export interface KnownBuilding {
  look?: BuildingLook;
  height?: number;
  /** Point that sets the height of the floor, usually the main door. */
  floorAt?: XZ;
  /** Replaces the outline, when one outline holds different buildings or a portico. */
  parts?: { ring: Ring; look?: BuildingLook; height?: number }[];
}

export interface PlacedLandmark {
  kind: LandmarkKind;
  x: number;
  z: number;
  heading: number;
  /** Height above the ground, for what stands on a terrace. */
  lift?: number;
  /** Half of its width and length, for what lies on the ground and follows its slope. */
  reach?: readonly [across: number, along: number];
}

/** What differs from the usual on one street, by the id of the way. */
export interface StreetRules {
  /** Side of the parked cars and the poles, along the way. The usual one is the right. */
  parking?: 'left';
  bays?: false;
  /** Not a street: the lanes of a car park, which is drawn as one floor. */
  hidden?: true;
  trees?: false;
  /** Painted lanes, when the tags have another number. The width stays. */
  lanes?: number;
  /** Measured, where the tags and the usual widths are wrong. */
  width?: number;
}

export interface PlacedPaving {
  ring: Ring;
  color: PavingColor;
  mosaic?: Mosaic;
  onRoad?: true;
  /** Kerb of a garden, which ends where a sidewalk begins. */
  garden?: true;
}

export interface PlacedPoint {
  x: number;
  z: number;
  heading: number;
}

export interface ChosenSpawn {
  player: PlacedPoint;
  car: PlacedPoint;
}

export interface Places {
  /** Without it, the game starts at the clear street closest to the centre. */
  spawn?: ChosenSpawn;
  /** By id of the element in OpenStreetMap. */
  buildings: Record<string, KnownBuilding>;
  streets: Record<string, StreetRules>;
  extraBuildings: { id: string; floorAt?: XZ; ring: Ring; height: number; use: BuildingUse; look: BuildingLook }[];
  /** Squares that are gardens. The others are mainly paved. */
  greenSquares: string[];
  plazas: Ring[];
  /** Where a sidewalk is wider than the usual. */
  sidewalks: Ring[];
  greens: Ring[];
  /** Gardens of bare earth, inside the greens. */
  bare: Ring[];
  /** Where the trees of the greens are large and close together. */
  woods: Ring[];
  /** Areas where the objects are placed one by one. */
  designed: Ring[];
  props: PlacedProp[];
  landmarks: PlacedLandmark[];
  paving: PlacedPaving[];
}

export const mid = (a: XZ, b: XZ, t = 0.5): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const distance = (a: XZ, b: XZ): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const headingTo = (from: XZ, to: XZ): number => Math.atan2(from[0] - to[0], from[1] - to[1]);
export const cm = (v: number): number => Math.round(v * 100) / 100;

export const landmark = (kind: LandmarkKind, [x, z]: XZ, heading: number): PlacedLandmark => ({ kind, x: cm(x), z: cm(z), heading });

/** Model on the wall from a to b, facing away from `inside`. */
export function onWall(kind: LandmarkKind, a: XZ, b: XZ, inside: XZ, t = 0.5): PlacedLandmark {
  const p = mid(a, b, t);
  let nx = b[1] - a[1];
  let nz = a[0] - b[0];
  if (nx * (inside[0] - p[0]) + nz * (inside[1] - p[1]) > 0) [nx, nz] = [-nx, -nz];
  return landmark(kind, p, Math.atan2(-nx, -nz));
}

/** Lies on the ground and follows its slope, so that no end sinks or floats. */
export const lying = (l: PlacedLandmark, across: number, along: number): PlacedLandmark => ({ ...l, reach: [across, along] });

const WALL = { thickness: 0.24, piece: 5 };
/** Garden wall from point to point, in short pieces that step down with the ground. */
export function walls(id: string, points: readonly XZ[], height: number, look: BuildingLook): Places['extraBuildings'] {
  return points.slice(1).flatMap((to, i) => {
    const from = points[i]!, l = distance(from, to), count = Math.ceil(l / WALL.piece);
    // Up to the outer side of the corners.
    const at = (s: number): XZ => mid(from, to, s / l);
    return Array.from({ length: count }, (_, k) => {
      const a = at(k ? (k * l) / count : -WALL.thickness / 2), b = at(k + 1 < count ? ((k + 1) * l) / count : l + WALL.thickness / 2);
      return { id: `${id}-${i}-${k}`, floorAt: mid(a, b), ring: strip(a, b, WALL.thickness), height, use: 'wall' as const, look };
    });
  });
}

/** The same model again and again along a line, `side` metres to its right, facing left. */
export function chain(kind: LandmarkKind, line: readonly XZ[], length: number, side: number, depth: number): PlacedLandmark[] {
  const unit = (a: XZ, b: XZ): XZ => { const l = distance(a, b); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const moved = line.map((p, i): XZ => {
    const u = unit(line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!);
    return [p[0] - u[1] * side, p[1] + u[0] * side];
  });
  const total = moved.slice(1).reduce((sum, p, i) => sum + distance(moved[i]!, p), 0);
  const count = Math.ceil(total / length);
  const at = (s: number): XZ => {
    for (let i = 0; i + 1 < moved.length; i++) {
      const l = distance(moved[i]!, moved[i + 1]!);
      if (s <= l || i + 2 === moved.length) return mid(moved[i]!, moved[i + 1]!, s / l);
      s -= l;
    }
    return moved[0]!;
  };
  return Array.from({ length: count }, (_, i) => {
    const a = at((i * total) / count), b = at(((i + 1) * total) / count);
    const [ux, uz] = unit(a, b);
    return lying(landmark(kind, mid(a, b), headingTo([0, 0], [uz, -ux])), length / 2, depth);
  });
}

/** Strip along a line, moved sideways to the right by `side`. */
export function strip(a: XZ, b: XZ, width: number, side = 0): Ring {
  const l = distance(a, b);
  const rx = -(b[1] - a[1]) / l;
  const rz = (b[0] - a[0]) / l;
  const at = (p: XZ, s: number): XZ => [cm(p[0] + rx * s), cm(p[1] + rz * s)];
  return [at(a, side - width / 2), at(b, side - width / 2), at(b, side + width / 2), at(a, side + width / 2)];
}

/** One ring around pieces that touch each other. Inner corners get a curve of this radius. */
export function outline(rings: readonly Ring[], radius: number): Ring {
  const oriented = rings.map((ring) => {
    const path = toPath(ring.map(([x, z]) => ({ x, z })));
    return turnOf(ring) < 0 ? path.reverse() : path;
  });
  const [whole, ...rest] = cleanRings(roundCorners(unite(oriented), radius), [], 1);
  if (!whole || rest.length || whole.holes.length) throw new Error('The pieces of an outline must touch each other and leave no holes');
  return whole.outer.map((p): XZ => [p.x / 100, p.y / 100]);
}
const turnOf = (ring: Ring): number => ring.reduce((sum, p, i) => sum + p[0] * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * p[1], 0);

/** Strip around the outside of a ring. Its pieces meet exactly at the corners. */
export function border(ring: Ring, width: number): Ring[] {
  const sign = Math.sign(turnOf(ring)), n = ring.length;
  const normal = (i: number): XZ => {
    const a = ring[i % n]!, b = ring[(i + 1) % n]!, l = distance(a, b);
    return [(sign * (b[1] - a[1])) / l, (-sign * (b[0] - a[0])) / l];
  };
  const outer = ring.map((p, i): XZ => {
    const [ax, az] = normal(i + n - 1), [bx, bz] = normal(i);
    const k = width / Math.max(0.3, 1 + ax * bx + az * bz);
    return [p[0] + (ax + bx) * k, p[1] + (az + bz) * k];
  });
  return ring.map((p, i) => [p, ring[(i + 1) % n]!, outer[(i + 1) % n]!, outer[i]!]);
}

export const circle = ([x, z]: XZ, radius: number, sides = 20): Ring =>
  Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [cm(x + Math.cos(a) * radius), cm(z + Math.sin(a) * radius)];
  });

/** Objects at equal distances along a line, moved to the right by `side`. */
export function row(kind: PlacedProp['kind'], a: XZ, b: XZ, spacing: number, side: number, scale = 1, start = 0): PlacedProp[] {
  const l = distance(a, b);
  const dx = (b[0] - a[0]) / l;
  const dz = (b[1] - a[1]) / l;
  const result: PlacedProp[] = [];
  for (let s = start; s <= l; s += spacing) {
    result.push({ kind, x: a[0] + dx * s - dz * side, z: a[1] + dz * s + dx * side, heading: Math.atan2(dz, -dx), scale });
  }
  return result;
}
