import type { BufferGeometry } from 'three';
import { SURFACE_KINDS } from '../../shared/mapFormat.ts';
import type { Bounds, Tile, Vec3 } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { drapePolygon, drapeSegment } from '../world/drape.ts';
import { GeometryBuilder, triangulate } from './geometryBuilder.ts';
import type { Extra, Point } from './geometryBuilder.ts';
import { GROUND_PATTERN } from './materials.ts';
import { KERB, SURFACE_COLOR } from './palette.ts';

/** The road is drawn this far below the sidewalk. The ground for physics stays level with the sidewalk. */
export const KERB_HEIGHT = 0.1;

export function buildGround(tile: Tile, terrain: Terrain): BufferGeometry {
  const g = new GeometryBuilder('ground');
  for (const kind of SURFACE_KINDS) {
    const offset = kind === 'road' || kind === 'water' ? -KERB_HEIGHT : 0;
    const extra: Extra = [GROUND_PATTERN[kind], 0, 0, 0];
    for (const polygon of tile.surfaces[kind]) {
      const points = [polygon.outer, ...polygon.holes].flat();
      for (const triangle of triangulate(polygon)) {
        drapePolygon(triangle.map((i): [number, number] => [points[i]![0], points[i]![2]]), terrain, (piece) => {
          g.face(
            piece.map(([x, z]): Point => [x, terrain.heightAt(x, z) + offset, z]),
            SURFACE_COLOR[kind],
            piece.map(() => extra),
          );
        });
      }
      if (offset < 0) {
        for (const ring of [polygon.outer, ...polygon.holes]) addKerb(g, ring, ring === polygon.outer, tile.bounds, terrain);
      }
    }
  }
  return g.build();
}

/** Positive is clockwise seen from above. */
export function signedArea(ring: Vec3[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    sum += a[0] * b[2] - b[0] * a[2];
  }
  return sum / 2;
}

const onSameEdge = (a: Vec3, b: Vec3, t: Bounds): boolean =>
  (a[0] === b[0] && (a[0] === t.minX || a[0] === t.maxX)) ||
  (a[2] === b[2] && (a[2] === t.minZ || a[2] === t.maxZ));

function addKerb(g: GeometryBuilder, ring: Vec3[], isOuter: boolean, tile: Bounds, terrain: Terrain): void {
  const flip = signedArea(ring) > 0 !== isOuter;
  for (let i = 0; i < ring.length; i++) {
    let a = ring[i]!;
    let b = ring[(i + 1) % ring.length]!;
    if (onSameEdge(a, b, tile)) continue;
    if (flip) [a, b] = [b, a];
    const cuts = drapeSegment(a[0], a[2], b[0], b[2], terrain);
    for (let k = 1; k < cuts.length; k++) {
      const point = (t: number, down: number): Point => {
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[2] + (b[2] - a[2]) * t;
        return [x, terrain.heightAt(x, z) - down, z];
      };
      const s = cuts[k - 1]!;
      const t = cuts[k]!;
      // Faces the road, which is inside the ring.
      g.face([point(s, KERB_HEIGHT), point(t, KERB_HEIGHT), point(t, 0), point(s, 0)], KERB);
    }
  }
}
