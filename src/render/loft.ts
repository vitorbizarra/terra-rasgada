import type { Color } from 'three';
import type { GeometryBuilder, Point } from './geometryBuilder.ts';

/** Adds a face turned towards a direction, whatever the order of its points. */
export function faceTo(g: GeometryBuilder, points: Point[], color: Color, dx: number, dy: number, dz: number): void {
  const [a, b, c] = points as [Point, Point, Point];
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const dot = (uy * vz - uz * vy) * dx + (uz * vx - ux * vz) * dy + (ux * vy - uy * vx) * dz;
  g.face(dot < 0 ? [...points].reverse() : points, color);
}

/** Horizontal section of a limb, a body or a head: half sizes, and its centre. */
export interface Ring { y: number; x: number; z: number; cx?: number; cz?: number }

/** Rounded rectangle. The front is at -Z. */
const OUTLINE = [[0.55, -1], [1, -0.5], [1, 0.5], [0.6, 1], [-0.6, 1], [-1, 0.5], [-1, -0.5], [-0.55, -1]] as const;
/** Sides of the outline: 7 is the front, 3 the back, 1 the right and 5 the left. */
export type Side = number;
export const FRONT_SIDES: readonly Side[] = [6, 7, 0];

type Paint = Color | ((side: Side, level: number) => Color);

/** Joins rings from bottom to top. `sides` draws only a part of the way around. */
export function loft(g: GeometryBuilder, rings: Ring[], paint: Paint, sides?: readonly Side[]): void {
  const at = (r: Ring, i: number): Point => {
    const [x, z] = OUTLINE[i % 8]!;
    return [(r.cx ?? 0) + x * r.x, r.y, (r.cz ?? 0) + z * r.z];
  };
  const color = (side: Side, level: number): Color => (typeof paint === 'function' ? paint(side, level) : paint);
  for (let k = 1; k < rings.length; k++) {
    const a = rings[k - 1]!, b = rings[k]!;
    for (const i of sides ?? [0, 1, 2, 3, 4, 5, 6, 7]) {
      const [p, q] = [OUTLINE[i]!, OUTLINE[(i + 1) % 8]!];
      faceTo(g, [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], color(i, k - 1), p[0] + q[0], (a.x - b.x) * 0.01, p[1] + q[1]);
    }
  }
  if (sides) return;
  const cap = (r: Ring, up: number, level: number): void => faceTo(g, OUTLINE.map((_, i) => at(r, i)), color(7, level), 0, up, 0);
  cap(rings[0]!, -1, 0);
  cap(rings.at(-1)!, 1, rings.length - 2);
}

/** Thin bar through some points, in any direction. */
export function tube(g: GeometryBuilder, points: readonly Point[], r: number, color: Color): void {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, l = Math.hypot(...d) || 1;
    const [x, y, z] = [d[0] / l, d[1] / l, d[2] / l];
    // Two directions across it.
    const flat = Math.hypot(x, z);
    const u: Point = flat > 0.1 ? [-z / flat, 0, x / flat] : [1, 0, 0];
    const v: Point = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]];
    const side = (k: number): Point => (k % 2 ? v : u).map((c) => (k < 2 ? c : -c)) as Point;
    for (let k = 0; k < 4; k++) {
      const p = side(k), q = side((k + 1) % 4);
      const at = (from: Point, o: Point): Point => [from[0] + o[0] * r, from[1] + o[1] * r, from[2] + o[2] * r];
      faceTo(g, [at(a, p), at(b, p), at(b, q), at(a, q)], color, p[0] + q[0], p[1] + q[1], p[2] + q[2]);
    }
  }
}
