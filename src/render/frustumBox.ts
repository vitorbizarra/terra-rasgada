import type { Color } from 'three';
import type { GeometryBuilder } from './geometryBuilder.ts';

export interface Slab {
  y: number;
  /** Half width. */
  x: number;
  front: number;
  back: number;
}

/** Box whose top and bottom can have different sizes. The front is towards -Z. */
export function addFrustum(g: GeometryBuilder, low: Slab, high: Slab, color: Color, x = 0, top = color): void {
  const corners = (s: Slab): [number, number, number][] => [
    [x - s.x, s.y, s.front],
    [x + s.x, s.y, s.front],
    [x + s.x, s.y, s.back],
    [x - s.x, s.y, s.back],
  ];
  const a = corners(low);
  const b = corners(high);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    g.face([a[j]!, a[i]!, b[i]!, b[j]!], color);
  }
  g.face([b[3]!, b[2]!, b[1]!, b[0]!], top);
  g.face([a[0]!, a[1]!, a[2]!, a[3]!], color);
}

export function addBox(
  g: GeometryBuilder,
  centre: [x: number, y: number, z: number],
  size: [x: number, y: number, z: number],
  color: Color,
): void {
  const [x, y, z] = centre;
  const [w, h, d] = size;
  const slab = (yy: number): Slab => ({ y: yy, x: w / 2, front: z - d / 2, back: z + d / 2 });
  addFrustum(g, slab(y - h / 2), slab(y + h / 2), color, x);
}
