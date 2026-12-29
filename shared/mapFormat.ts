/**
 * Format of the files in public/map. Written by tools/map, read by the game.
 * Units are metres on a local plane: X points east, Z points south, Y is elevation.
 */
export const MAP_FORMAT_VERSION = 1;

export type Vec3 = [x: number, y: number, z: number];

/** Open rings (last point is not repeated). */
export interface Polygon {
  outer: Vec3[];
  holes: Vec3[][];
}

export type HeightSource = 'height' | 'levels' | 'default';

export interface Building extends Polygon {
  id: string;
  /** Elevation of the underside above the ground; only canopies are above 0. */
  base: number;
  height: number;
  heightSource: HeightSource;
}

export type RoadUse = 'vehicle' | 'pedestrian';

export interface Road {
  id: string;
  name: string | null;
  kind: string;
  use: RoadUse;
  width: number;
  line: Vec3[];
}

/** Surfaces never overlap, and together they cover the whole tile. */
export const SURFACE_KINDS = ['road', 'sidewalk', 'plaza', 'water', 'green', 'earth'] as const;
export type SurfaceKind = (typeof SURFACE_KINDS)[number];

export interface Bounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface Tile {
  version: number;
  col: number;
  row: number;
  bounds: Bounds;
  buildings: Building[];
  roads: Road[];
  surfaces: Record<SurfaceKind, Polygon[]>;
}

export interface TileInfo {
  file: string;
  col: number;
  row: number;
  bounds: Bounds;
  buildingCount: number;
  /** Share of the tile covered by buildings, from 0 to 1. */
  buildingCoverage: number;
}

export interface SpawnPoint {
  position: Vec3;
  /** Rotation around Y in radians. 0 faces -Z (north). */
  heading: number;
}

export interface Manifest {
  version: number;
  origin: { lat: number; lon: number };
  tileSize: number;
  bounds: Bounds;
  dataTimestamp: string;
  attribution: string;
  license: string;
  spawn: { player: SpawnPoint; car: SpawnPoint };
  tiles: TileInfo[];
}
