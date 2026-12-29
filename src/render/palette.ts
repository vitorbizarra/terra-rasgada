import { Color } from 'three';
import type { BuildingLook, PavingColor, SurfaceKind } from '../../shared/mapFormat.ts';

const c = (hex: number): Color => new Color(hex);
const list = (...hex: number[]): Color[] => hex.map(c);

/** Whatever shines at night in the models. Nothing else may have this colour. */
export const BULB = 0xf6e3b0;

export const EARTH = c(0xb9694a);

export const SURFACE_COLOR: Record<SurfaceKind, Color> = {
  road: c(0x57555b),
  sidewalk: c(0xc4b8a6),
  plaza: c(0xd2ad88),
  // Rio Sorocaba runs brown with earth.
  river: c(0x7d7452),
  water: c(0x4b8794),
  green: c(0x74903f),
  earth: EARTH,
};

export const BANK = c(0x6f7f42);
export const GUARD_RAIL = c(0xc9cdca);
export const KERB = c(0xddd3c0);
export const PAINT_WHITE = c(0xece8dd);
export const PAINT_YELLOW = c(0xe9b233);
export const PAINT_BLUE = c(0x2d55a8);

export const WALLS = list(
  0xf0e2c8, 0xe8cfa6, 0xe3b48c, 0xd9d3c4, 0xc3cfc6, 0xe9c9b4, 0xe6b95a, 0x9cbcc6, 0xd98f6c, 0xb9c79a, 0xf3efe4, 0xc97f66,
);
export const TOWERS = list(0xe9e2d3, 0xd4cdc0, 0xd8bfa4, 0xc9b39c, 0xdfd9cf);
export const PUBLIC_WALLS = list(0xe8cf8c, 0xe3b48c, 0xf0e2c8);
/** Real places, with colours taken by eye from photos. */
export const LOOKS: Record<BuildingLook, { wall: Color; roof: Color; windows: 'none' | 'house' | 'church'; floor?: number; bay?: number }> = {
  church: { wall: c(0xf1ece0), roof: c(0xb98a68), windows: 'none' },
  monastery: { wall: c(0xb5ada0), roof: c(0x93694f), windows: 'none' },
  oldHouse: { wall: c(0xf3ead6), roof: c(0xb65a38), windows: 'none' },
  yellowHouse: { wall: c(0xead694), roof: c(0xb65a38), windows: 'none' },
  forum: { wall: c(0xe9e4d8), roof: c(0xb65a38), windows: 'house', floor: 4.5, bay: 4 },
  cathedral: { wall: c(0xdfb055), roof: c(0xcbbfa9), windows: 'church', floor: 6.5, bay: 5 },
  market: { wall: c(0xd98a6d), roof: c(0x77726c), windows: 'house' },
  library: { wall: c(0xf1e6cf), roof: c(0xa64b2e), windows: 'house' },
  palace: { wall: c(0xc99a52), roof: c(0xa64b2e), windows: 'house' },
  station: { wall: c(0xf1ece0), roof: c(0x77726c), windows: 'house' },
  warehouse: { wall: c(0xecc163), roof: c(0xc26d45), windows: 'house' },
  beigeHouse: { wall: c(0xe6d3b0), roof: c(0xb65a38), windows: 'house' },
  greyBlock: { wall: c(0x7d8184), roof: c(0x8f8b85), windows: 'house' },
  registry: { wall: c(0x676c71), roof: c(0xb65a38), windows: 'house' },
  depot: { wall: c(0xe4e0d4), roof: c(0xb9b4aa), windows: 'none' },
  ivory: { wall: c(0xe3e4e4), roof: c(0x9b9891), windows: 'none' },
  ochre: { wall: c(0xe0a848), roof: c(0xb65a38), windows: 'house' },
  cream: { wall: c(0xeadfc2), roof: c(0x9c5236), windows: 'none' },
  mint: { wall: c(0xb5cf8a), roof: c(0xa64b2e), windows: 'none' },
  lilac: { wall: c(0x8c9cc8), roof: c(0xa79c90), windows: 'house' },
  slate: { wall: c(0x8d9196), roof: c(0x9b9891), windows: 'none' },
  store: { wall: c(0x74797c), roof: c(0xb97a55), windows: 'none' },
  rose: { wall: c(0xc9b3a8), roof: c(0x9b9891), windows: 'none' },
  concrete: { wall: c(0xb9b2a6), roof: c(0xd9d5cc), windows: 'none' },
  whiteHouse: { wall: c(0xf1ece0), roof: c(0xb65a38), windows: 'house' },
  paleGreen: { wall: c(0xb4bab0), roof: c(0x9b9891), windows: 'house' },
  yellowTower: { wall: c(0xe0b04a), roof: c(0xb9aea0), windows: 'none' },
  steelBlue: { wall: c(0x5b6577), roof: c(0xb65a38), windows: 'none' },
  redTile: { wall: c(0xc3282b), roof: c(0xc9c6bd), windows: 'none' },
  brick: { wall: c(0x99452f), roof: c(0x9b9891), windows: 'none' },
  whiteTower: { wall: c(0xe9e6de), roof: c(0xb9aea0), windows: 'house' },
  darkGlass: { wall: c(0x55585a), roof: c(0x8f8b85), windows: 'none' },
  reading: { wall: c(0xeadcbc), roof: c(0xb65a38), windows: 'house' },
};
export const PAVING: Record<PavingColor, Color> = { white: c(0xece8dd), red: c(0xb4533c), blue: c(0x5f86a6), grey: c(0xa9a59d), stone: c(0xcfa470), beige: c(0xcbb898), asphalt: c(0x6b6967), yellow: c(0xd9b54a) };
export const TILE_ROOFS = list(0xb65a38, 0xa64b2e, 0xc26d45, 0x9c5236);
export const FLAT_ROOFS = list(0xb9aea0, 0xa79c90, 0xc7b8a3, 0x9b9891);
export const AWNINGS = list(0xc0392b, 0x2f6f9f, 0x2e8b57, 0xe08a1e, 0x7a4a8c);
export const STRIPE = c(0xf5efe2);
export const SLAB = c(0xe6ddcd);
export const WATER_TANK = c(0x3f7fb5);
export const METAL = c(0x8c8d90);
export const CONCRETE = c(0xb5aea3);

export const FOLIAGE = list(0x4f7a35, 0x5f8a3a, 0x6f9440, 0x47703a);
export const IPE_YELLOW = list(0xf2b91f, 0xe8a614, 0xf7c93c);
export const IPE_PINK = list(0xd9779f, 0xcb6a98, 0xe592b0);
export const TRUNK = c(0x6e4a34);
export const PALM_TRUNK = c(0xb3a792);
export const PALM_LEAF = c(0x5c8a3c);


export const SKY = { top: c(0x5f95c4), horizon: c(0xf3cda0), sun: c(0xffe2ae), cloud: c(0xfff0dc) };
