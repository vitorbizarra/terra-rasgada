import { Color } from 'three';
import type { SurfaceKind } from '../../shared/mapFormat.ts';

const c = (hex: number): Color => new Color(hex);
const list = (...hex: number[]): Color[] => hex.map(c);

export const EARTH = c(0xb9694a);

export const SURFACE_COLOR: Record<SurfaceKind, Color> = {
  road: c(0x57555b),
  sidewalk: c(0xc4b8a6),
  plaza: c(0xd2ad88),
  water: c(0x4b8794),
  green: c(0x74903f),
  earth: EARTH,
};

export const KERB = c(0xddd3c0);
export const PAINT_WHITE = c(0xece8dd);
export const PAINT_YELLOW = c(0xe9b233);

export const WALLS = list(
  0xf0e2c8, 0xe8cfa6, 0xe3b48c, 0xd9d3c4, 0xc3cfc6, 0xe9c9b4, 0xe6b95a, 0x9cbcc6, 0xd98f6c, 0xb9c79a, 0xf3efe4, 0xc97f66,
);
export const TOWERS = list(0xe9e2d3, 0xd4cdc0, 0xd8bfa4, 0xc9b39c, 0xdfd9cf);
export const PUBLIC_WALLS = list(0xe8cf8c, 0xe3b48c, 0xf0e2c8);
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
export const PALM_TRUNK = c(0xa08a6c);
export const PALM_LEAF = c(0x5c8a3c);

export const CAR_PAINTS = list(0xe9e7e2, 0xb9bbbe, 0x3b3d42, 0x8e2f2a, 0x2f4f78, 0xd8d2c0, 0x6c6f73, 0xc7a13a);

export const SKY = { top: c(0x5f95c4), horizon: c(0xf3cda0), sun: c(0xffe2ae), cloud: c(0xfff0dc) };
