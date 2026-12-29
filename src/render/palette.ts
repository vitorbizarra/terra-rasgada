import { Color } from 'three';
import type { SurfaceKind } from '../../shared/mapFormat.ts';

const c = (hex: number): Color => new Color(hex);

export const EARTH = c(0xb9694a);

export const SURFACE_COLOR: Record<SurfaceKind, Color> = {
  road: c(0x5d5a60),
  sidewalk: c(0xcdbfa9),
  plaza: c(0xdba87c),
  water: c(0x4f8f9c),
  green: c(0x7c9447),
  earth: EARTH,
};

export const KERB = c(0xe6dcc8);

export const WALLS = [0xf0e2c8, 0xe8cfa6, 0xe3b48c, 0xd9d3c4, 0xc9d0c4, 0xe9c9b4].map(c);
export const TOWERS = [0xe9e2d3, 0xd4cdc0, 0xd8bfa4].map(c);
export const TILE_ROOFS = [0xb65a38, 0xa64b2e, 0xc26d45].map(c);
export const FLAT_ROOFS = [0xb9aea0, 0xa79c90, 0xc7b8a3].map(c);

export const FOLIAGE = [0x5f7d36, 0x73903f, 0x8a9a45].map(c);
export const TRUNK = c(0x6e4a34);

export const SKY = { top: c(0x6f9fc4), horizon: c(0xf3cda0), sun: c(0xffe2ae) };
