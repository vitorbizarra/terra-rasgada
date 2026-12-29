import { ShapeUtils, Vector2 } from 'three';
import type { Polygon, Vec3 } from '../../shared/mapFormat.ts';

export function insideRing(x: number, z: number, ring: Vec3[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a[2] > z !== b[2] > z && x < ((b[0] - a[0]) * (z - a[2])) / (b[2] - a[2]) + a[0]) inside = !inside;
  }
  return inside;
}

export const insidePolygon = (x: number, z: number, p: Polygon): boolean =>
  insideRing(x, z, p.outer) && !p.holes.some((h) => insideRing(x, z, h));

/** Dents smaller than this, in metres, still count as convex. */
const CONVEX_TOLERANCE = 0.02;

const cross = (a: Vec3, b: Vec3, c: Vec3): number =>
  (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);

function isConvex(ring: number[], points: Vec3[]): boolean {
  for (let i = 0; i < ring.length; i++) {
    const a = points[ring[i]!]!;
    const b = points[ring[(i + 1) % ring.length]!]!;
    const c = points[ring[(i + 2) % ring.length]!]!;
    const span = Math.hypot(c[0] - a[0], c[2] - a[2]);
    if (cross(a, b, c) < -CONVEX_TOLERANCE * span) return false;
  }
  return true;
}

/** Joins two rings along a shared edge, or returns null if they have none. */
function join(a: number[], b: number[]): number[] | null {
  for (let i = 0; i < a.length; i++) {
    const p = a[i]!;
    const q = a[(i + 1) % a.length]!;
    const j = b.indexOf(q);
    if (j < 0 || b[(j + 1) % b.length] !== p) continue;
    const ring: number[] = [];
    for (let k = 1; k <= a.length; k++) ring.push(a[(i + k) % a.length]!);
    for (let k = 2; k < b.length; k++) ring.push(b[(j + k) % b.length]!);
    return ring;
  }
  return null;
}

/** Splits a polygon into convex rings, by joining triangles while the result is convex. */
export function convexParts(polygon: Polygon): Vec3[][] {
  const rings = [polygon.outer, ...polygon.holes];
  const points = rings.flat();
  const flat = rings.map((r) => r.map((p) => new Vector2(p[0], p[2])));
  const parts: number[][] = [];
  for (const [a, b, c] of ShapeUtils.triangulateShape(flat[0]!, flat.slice(1)) as [number, number, number][]) {
    const area = cross(points[a]!, points[b]!, points[c]!);
    if (area !== 0) parts.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const ring = join(parts[i]!, parts[j]!);
      if (!ring || !isConvex(ring, points)) continue;
      parts[i] = ring;
      parts.splice(j, 1);
      j = i;
    }
  }
  return parts.map((ring) => ring.map((k) => points[k]!));
}
