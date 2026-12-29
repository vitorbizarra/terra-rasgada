/** Shared by the places detailed by hand: their types, and helpers to put things in line. */
import type { BuildingLook, BuildingUse, LandmarkKind, Mosaic, PavingColor } from '../../shared/mapFormat.ts';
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

/** Strip along a line, moved sideways to the right by `side`. */
export function strip(a: XZ, b: XZ, width: number, side = 0): Ring {
  const l = distance(a, b);
  const rx = -(b[1] - a[1]) / l;
  const rz = (b[0] - a[0]) / l;
  const at = (p: XZ, s: number): XZ => [cm(p[0] + rx * s), cm(p[1] + rz * s)];
  return [at(a, side - width / 2), at(b, side - width / 2), at(b, side + width / 2), at(a, side + width / 2)];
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
