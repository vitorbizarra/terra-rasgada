import type { TerrainGrid } from './terrain.ts';

/**
 * Format of the files in public/map. Written by tools/map, read by the game.
 * Units are metres on a local plane: X points east, Z points south, Y is elevation.
 */
export const MAP_FORMAT_VERSION = 2;

export type Vec3 = [x: number, y: number, z: number];

/** Open rings (last point is not repeated). */
export interface Polygon {
  outer: Vec3[];
  holes: Vec3[][];
}

export type HeightSource = 'height' | 'levels' | 'default';

export const BUILDING_USES = [
  'house', 'shop', 'office', 'apartments', 'church', 'cathedral', 'public', 'warehouse', 'canopy', 'wall',
] as const;
export type BuildingUse = (typeof BUILDING_USES)[number];

export interface Building extends Polygon {
  id: string;
  /** Elevation of the floor. The ground around it can be higher or lower. */
  level: number;
  /** Height of the underside above the floor; only canopies are above 0. */
  base: number;
  height: number;
  heightSource: HeightSource;
  use: BuildingUse;
  /** Kind of business, for the sign. Never the name of a brand. */
  trade?: string;
  /** Edges of the outer ring that face a street, as the index of their first point. */
  fronts: number[];
  /** Not in OpenStreetMap: fills an empty lot. */
  generated?: true;
}

export type RoadUse = 'vehicle' | 'pedestrian';

export interface Road {
  id: string;
  name: string | null;
  kind: string;
  use: RoadUse;
  width: number;
  lanes: number;
  oneway: boolean;
  line: Vec3[];
}

/** Surfaces never overlap, and together they cover the whole tile. */
export const SURFACE_KINDS = ['road', 'sidewalk', 'plaza', 'water', 'green', 'earth'] as const;
export type SurfaceKind = (typeof SURFACE_KINDS)[number];

export const PROP_KINDS = [
  'tree', 'ipeYellow', 'ipePink', 'palm', 'pole', 'lamp', 'trafficLight', 'parkedCar', 'bench', 'bin',
] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/** Heading is a rotation around Y; 0 faces -Z. */
export type PropPlacement = [x: number, y: number, z: number, heading: number, scale: number];

export interface Junction {
  x: number;
  z: number;
  /** No lane markings or parked cars inside this distance. */
  radius: number;
}

export interface Crosswalk {
  position: Vec3;
  /** Direction of the street that is crossed. */
  heading: number;
  width: number;
}

export interface StreetSign {
  position: Vec3;
  /** One plate per street, each one parallel to its street. */
  plates: { name: string; heading: number }[];
}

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
  junctions: Junction[];
  crosswalks: Crosswalk[];
  signs: StreetSign[];
  props: Record<PropKind, PropPlacement[]>;
  /** Pairs of pole tops joined by power lines. */
  wires: [Vec3, Vec3][];
}

export interface TileInfo {
  file: string;
  col: number;
  row: number;
  bounds: Bounds;
  buildingCount: number;
  generatedCount: number;
  /** Share of the tile covered by buildings of OpenStreetMap, from 0 to 1. */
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
  /** Covers the map and a little beyond it. */
  terrain: TerrainGrid;
  /** Coarser grid that reaches the horizon. */
  surroundings: TerrainGrid;
  tiles: TileInfo[];
}
