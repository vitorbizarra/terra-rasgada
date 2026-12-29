import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { Color } from 'three';
import type { Polygon } from '../../shared/mapFormat.ts';

export type Point = [x: number, y: number, z: number];
/** Data for the shader of the material. Its meaning depends on the material. */
export type Extra = [number, number, number, number];
const NO_EXTRA: Extra = [0, 0, 0, 0];

/** Collects coloured faces into one geometry. */
export class GeometryBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly extras: number[] = [];
  private readonly indices: number[] = [];
  private readonly extraName: string | null;

  constructor(extraName: string | null = null) {
    this.extraName = extraName;
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color, extra = NO_EXTRA): number {
    this.positions.push(x, y, z);
    this.normals.push(nx * 127, ny * 127, nz * 127);
    this.colors.push(c.r * 255, c.g * 255, c.b * 255);
    if (this.extraName) this.extras.push(...extra);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /** Flat convex face with a computed normal. Points go counterclockwise seen from the front. */
  face(points: Point[], color: Color, extras?: Extra[]): void {
    const [a, b, c] = points as [Point, Point, Point];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    const first = this.positions.length / 3;
    points.forEach((p, i) => this.vertex(p[0], p[1], p[2], nx / l, ny / l, nz / l, color, extras?.[i]));
    for (let i = 2; i < points.length; i++) this.triangle(first, first + i - 1, first + i);
  }

  /** Horizontal polygon at one height. */
  horizontal(polygon: Polygon, y: number, color: Color, up = true, extra?: Extra): void {
    const points = [polygon.outer, ...polygon.holes].flat();
    const first = this.positions.length / 3;
    for (const p of points) this.vertex(p[0], y, p[2], 0, up ? 1 : -1, 0, color, extra);
    for (const [a, b, c] of triangulate(polygon)) {
      if (up) this.triangle(first + a, first + b, first + c);
      else this.triangle(first + a, first + c, first + b);
    }
  }

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  /** Copies the faces of another builder, moved. Both must have the same extra data. */
  append(other: GeometryBuilder, x: number, y: number, z: number): void {
    const first = this.vertexCount;
    other.positions.forEach((v, i) => this.positions.push(v + [x, y, z][i % 3]!));
    for (const n of other.normals) this.normals.push(n);
    for (const c of other.colors) this.colors.push(c);
    for (const e of other.extras) this.extras.push(e);
    for (const i of other.indices) this.indices.push(first + i);
  }

  get empty(): boolean {
    return this.indices.length === 0;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array(this.normals), 3, true));
    g.setAttribute('color', new BufferAttribute(new Uint8Array(this.colors), 3, true));
    if (this.extraName) g.setAttribute(this.extraName, new BufferAttribute(new Float32Array(this.extras), 4));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
}

/** Triangles that face up, as indices into the outer ring followed by the holes. */
export function triangulate(polygon: Polygon): [number, number, number][] {
  const rings = [polygon.outer, ...polygon.holes];
  const flat = rings.map((r) => r.map((p) => new Vector2(p[0], p[2])));
  const points = rings.flat();
  return (ShapeUtils.triangulateShape(flat[0]!, flat.slice(1)) as [number, number, number][]).map(([a, b, c]) => {
    const pa = points[a]!, pb = points[b]!, pc = points[c]!;
    const cross = (pb[0] - pa[0]) * (pc[2] - pa[2]) - (pc[0] - pa[0]) * (pb[2] - pa[2]);
    return cross < 0 ? [a, b, c] : [a, c, b];
  });
}
