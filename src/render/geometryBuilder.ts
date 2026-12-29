import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import type { Color } from 'three';
import type { Polygon } from '../../shared/mapFormat.ts';

/** Collects coloured faces into one geometry. */
export class GeometryBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly windows: number[] = [];
  private readonly indices: number[] = [];

  /** Window coordinates count bays and floors; negative means a plain face. */
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color, u = -1, v = -1): number {
    this.positions.push(x, y, z);
    this.normals.push(nx * 127, ny * 127, nz * 127);
    this.colors.push(c.r * 255, c.g * 255, c.b * 255);
    this.windows.push(u, v);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /** Flat face with a computed normal. Points go counterclockwise seen from the front. */
  face(points: [number, number, number][], color: Color): void {
    const [a, b, c] = points as [[number, number, number], [number, number, number], [number, number, number]];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    const first = this.positions.length / 3;
    for (const p of points) this.vertex(p[0], p[1], p[2], nx / l, ny / l, nz / l, color);
    for (let i = 2; i < points.length; i++) this.triangle(first, first + i - 1, first + i);
  }

  /** Horizontal polygon. Each point keeps its own elevation, plus the offset. */
  horizontal(polygon: Polygon, offset: number, color: Color, up = true): void {
    const rings = [polygon.outer, ...polygon.holes];
    const flat = rings.map((r) => r.map((p) => new Vector2(p[0], p[2])));
    const points = rings.flat();
    const first = this.positions.length / 3;
    for (const p of points) this.vertex(p[0], p[1] + offset, p[2], 0, up ? 1 : -1, 0, color);
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat[0]!, flat.slice(1)) as [number, number, number][]) {
      const pa = points[a]!, pb = points[b]!, pc = points[c]!;
      const cross = (pb[0] - pa[0]) * (pc[2] - pa[2]) - (pc[0] - pa[0]) * (pb[2] - pa[2]);
      if (cross < 0 === up) this.triangle(first + a, first + b, first + c);
      else this.triangle(first + a, first + c, first + b);
    }
  }

  get empty(): boolean {
    return this.indices.length === 0;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array(this.normals), 3, true));
    g.setAttribute('color', new BufferAttribute(new Uint8Array(this.colors), 3, true));
    if (this.windows.some((w) => w >= 0)) {
      g.setAttribute('window', new BufferAttribute(new Float32Array(this.windows), 2));
    }
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
}
