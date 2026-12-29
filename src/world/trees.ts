import type { Polygon, Tile, Vec3 } from '../../shared/mapFormat.ts';
import { createRoadHit } from './roadIndex.ts';
import type { RoadIndex } from './roadIndex.ts';

export interface Tree {
  x: number;
  y: number;
  z: number;
  scale: number;
  /** 0 to 1, for colour and rotation. */
  variation: number;
}

const SPACING_GREEN = 9;
const SPACING_PLAZA = 11;
const ROAD_CLEARANCE = 2;
const BUILDING_CLEARANCE = 2.5;

function noise(x: number, z: number, seed: number): number {
  let h = Math.imul(Math.round(x * 100), 0x1f1f1f1f) ^ Math.imul(Math.round(z * 100), 0x6c8e9cf5) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

function insideRing(x: number, z: number, ring: Vec3[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a[2] > z !== b[2] > z && x < ((b[0] - a[0]) * (z - a[2])) / (b[2] - a[2]) + a[0]) inside = !inside;
  }
  return inside;
}

const insidePolygon = (x: number, z: number, p: Polygon): boolean =>
  insideRing(x, z, p.outer) && !p.holes.some((h) => insideRing(x, z, h));

function clearOf(x: number, z: number, polygons: Polygon[]): boolean {
  for (const p of polygons) {
    for (let k = 0; k < 9; k++) {
      const angle = (k * Math.PI) / 4;
      const r = k === 8 ? 0 : BUILDING_CLEARANCE;
      if (insideRing(x + Math.cos(angle) * r, z + Math.sin(angle) * r, p.outer)) return false;
    }
  }
  return true;
}

/**
 * Decorative trees on squares and green areas. OSM maps almost none here, so the
 * positions are made up, but always the same.
 */
export function placeTrees(tile: Tile, allTiles: Tile[], roads: RoadIndex): Tree[] {
  const b = tile.bounds;
  const nearby = allTiles
    .filter((t) => Math.abs(t.col - tile.col) <= 1 && Math.abs(t.row - tile.row) <= 1)
    .flatMap((t) => t.buildings);
  const hit = createRoadHit();
  const trees: Tree[] = [];
  const scatter = (polygons: Polygon[], spacing: number, chance: number): void => {
    if (!polygons.length) return;
    for (let gx = b.minX + spacing / 2; gx < b.maxX; gx += spacing) {
      for (let gz = b.minZ + spacing / 2; gz < b.maxZ; gz += spacing) {
        if (noise(gx, gz, 1) > chance) continue;
        const x = gx + (noise(gx, gz, 2) - 0.5) * spacing * 0.7;
        const z = gz + (noise(gx, gz, 3) - 0.5) * spacing * 0.7;
        if (!polygons.some((p) => insidePolygon(x, z, p))) continue;
        if (roads.nearest(x, z, hit) && hit.distance < hit.road!.width / 2 + ROAD_CLEARANCE) continue;
        if (!clearOf(x, z, nearby)) continue;
        trees.push({ x, y: 0, z, scale: 0.75 + noise(gx, gz, 4) * 0.6, variation: noise(gx, gz, 5) });
      }
    }
  };
  scatter(tile.surfaces.green, SPACING_GREEN, 0.8);
  scatter(tile.surfaces.plaza, SPACING_PLAZA, 0.75);
  return trees;
}
