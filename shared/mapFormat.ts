import type { AreaRing } from './area.ts';
import type { Facade } from './facade.ts';
import type { TerrainGrid } from './terrain.ts';

/**
 * Format of the files in public/map. Written by tools/map, read by the game.
 * Units are metres on a local plane: X points east, Z points south, Y is elevation.
 */
export const MAP_FORMAT_VERSION = 9;

export type Vec3 = [x: number, y: number, z: number];

/** Open rings (last point is not repeated). */
export interface Polygon {
  outer: Vec3[];
  holes: Vec3[][];
}

export type HeightSource = 'height' | 'levels' | 'record' | 'estimated' | 'default';

export const BUILDING_USES = [
  'house', 'shop', 'office', 'apartments', 'church', 'cathedral', 'public', 'warehouse', 'canopy', 'wall',
] as const;
export type BuildingUse = (typeof BUILDING_USES)[number];

/** Colours and roof of real places, chosen by hand from photos. */
export const BUILDING_LOOKS = [
  'church', 'monastery', 'oldHouse', 'yellowHouse', 'forum', 'cathedral', 'market', 'library', 'palace', 'station', 'warehouse', 'beigeHouse', 'reading', 'greyBlock', 'registry',
  'depot', 'ivory', 'ochre', 'cream', 'mint', 'lilac', 'slate', 'store', 'rose', 'concrete', 'whiteHouse', 'paleGreen', 'yellowTower', 'steelBlue',
  'redTile', 'brick', 'whiteTower', 'darkGlass',
] as const;
export type BuildingLook = (typeof BUILDING_LOOKS)[number];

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
  look?: BuildingLook;
  /** From the record filled in by hand. */
  facade?: Facade;
  /** From Overture Maps: a real building, but only its outline is known. */
  traced?: true;
  /** In no data: fills an empty lot. */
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
  /** Painted parking spaces on the right side of the line, or on the left if -1. The lanes share the rest. */
  parking?: 1 | -1;
  line: Vec3[];
}

/** Surfaces never overlap, and together they cover the whole tile. */
export const SURFACE_KINDS = ['road', 'sidewalk', 'plaza', 'river', 'water', 'green', 'earth'] as const;
export type SurfaceKind = (typeof SURFACE_KINDS)[number];

export const PROP_KINDS = [
  'tree', 'ipeYellow', 'ipePink', 'sibipiruna', 'palm', 'pole', 'transformerPole', 'lamp', 'twinLamp', 'trafficLight', 'signPost', 'phoneBooth',
  'bench', 'bin', 'manhole',
] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/** Heading is a rotation around Y; 0 faces -Z. */
export type PropPlacement = [x: number, y: number, z: number, heading: number, scale: number];

/** Monuments and façades modelled by hand. The models are in src/landmarks. */
export const LANDMARK_KINDS = [
  'churchFront', 'monasteryFront', 'oldHouseFront', 'yellowHouseFront', 'founderStatue', 'bust', 'flagpoles', 'planter',
  'obelisk', 'forumFront', 'cathedralFront', 'pergola', 'kiosk', 'marketFront', 'clockColumn', 'libraryFront', 'palaceCorner', 'stationFront',
  'cornerBar', 'muralWall', 'flowerKiosk', 'barTables', 'umbrellaTable', 'graffitiWall', 'billiardGarage',
  'rainTree', 'figTree', 'gardenBed', 'grassIsland', 'pathBed', 'treePit', 'meterPole', 'newsstand', 'busShelter', 'taxiStand', 'totem', 'hydrant', 'floodLamp', 'parkingSign', 'turnSign', 'hedgeBushes',
  'convenienceStore', 'paintedGate', 'blueFlats', 'greyShop', 'slattedOffice', 'slattedFence', 'cornerBazaar',
  'yellowBalcony', 'beigeDepot', 'tealGarage', 'ivyHouse', 'creamHouse', 'greenHouse', 'registryFront', 'registryGate',
  'curtainShop', 'loanShops', 'lunchCounter', 'opticianShop', 'fabricShop', 'peelingWall', 'sewingMural', 'fashionMural', 'parkingWall', 'lotSign', 'dumpster', 'lotWall', 'lotGate', 'skirtPalm',
  'billboardWall', 'sacristyFront', 'churchyardWall', 'plantedRailing', 'wingWall', 'sunWall', 'hoop',
  'largoTerrace', 'taxiShelter', 'fencedBed', 'marbleShutters', 'marbleGlass', 'ribbonOffices', 'blackFence', 'yellowTower', 'towerSide', 'brickBalcony', 'dishYard', 'blueHouseFront', 'blueHouseSide', 'greenCorner',
  'tanWall', 'tanCornerWall', 'greyWall', 'paintedGreyWall', 'greyWallDoor', 'greenGates', 'rustyFence', 'scrollGate', 'daisyWall', 'rosyWall',
  'tileKiosk', 'brickFlats', 'balusterHouse', 'balusterSide', 'greenOffices', 'labFront', 'carShop', 'glassShop', 'gateHall', 'blueFrame', 'antennas', 'lotFence', 'lotCorner', 'lotEntrance', 'monsterWall', 'clinicSide', 'carShed', 'railedBed', 'roundGable',
  'antares', 'forumRoof', 'forumSide', 'forumBack', 'grassTuft', 'grassBed', 'brickBox',
] as const;
export type LandmarkKind = (typeof LANDMARK_KINDS)[number];

export interface Landmark {
  kind: LandmarkKind;
  position: Vec3;
  /** The front faces this way. 0 faces -Z. */
  heading: number;
  /** Rise of the ground per metre along X and Z, for what follows it instead of standing level. */
  slope?: [x: number, z: number];
}

export const PAVING_COLORS = ['white', 'red', 'blue', 'grey', 'stone', 'beige', 'asphalt', 'yellow'] as const;
export type PavingColor = (typeof PAVING_COLORS)[number];

/** Drawing in Portuguese pavement. The heading runs along the path, and `half` is half of its width. */
export interface Mosaic {
  kind: 'promenade' | 'loops' | 'mosaicWalk' | 'rosette' | 'squareTiles';
  x: number;
  z: number;
  heading: number;
  half: number;
}

/** Piece of coloured floor, drawn over the surfaces. */
export interface Paving {
  ring: Vec3[];
  holes?: Vec3[][];
  color: PavingColor;
  mosaic?: Mosaic;
  /** Painted on the road, which is lower than the sidewalk. */
  onRoad?: true;
}

export interface Junction {
  x: number;
  z: number;
  /** No lane markings or parking spaces inside this distance. */
  radius: number;
}

export interface Crosswalk {
  position: Vec3;
  /** Direction of the street that is crossed, away from the junction. */
  heading: number;
  width: number;
  /** Where the cars wait: the whole street, or its half when it has two directions. Without it, they only leave. */
  stop?: 'all' | 'half';
}

/** Painted parking space beside the kerb. */
export interface Bay {
  position: Vec3;
  /** Direction of the street. The kerb is on the right, or on the left if `kerb` is -1. */
  heading: number;
  kerb: 1 | -1;
  use: BayUse;
}
export type BayUse = 'car' | 'disabled' | 'motorbike';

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
  bays: Bay[];
  signs: StreetSign[];
  props: Record<PropKind, PropPlacement[]>;
  landmarks: Landmark[];
  paving: Paving[];
  /** Pairs of pole tops joined by power lines. */
  wires: [Vec3, Vec3][];
}

export interface TileInfo {
  file: string;
  col: number;
  row: number;
  bounds: Bounds;
  buildingCount: number;
  /** Those of `buildingCount` that come from Overture Maps. */
  tracedCount: number;
  generatedCount: number;
  /** Share of the playable part of the tile covered by real buildings, from 0 to 1. */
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
  /** Rectangle covered by the tiles. */
  bounds: Bounds;
  /** Where the player can go. Between it and the bounds there is only bare ground. */
  area: AreaRing;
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
