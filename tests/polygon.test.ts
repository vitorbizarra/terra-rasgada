import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../shared/mapFormat.ts';
import { convexParts, insidePolygon } from '../src/world/polygon.ts';

const ring = (points: [number, number][]): Vec3[] => points.map(([x, z]) => [x, 0, z]);
const area = (r: Vec3[]): number =>
  Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length]![2] - r[(i + 1) % r.length]![0] * p[2], 0)) / 2;
const total = (parts: Vec3[][]): number => parts.reduce((s, p) => s + area(p), 0);

const box = ring([[0, 0], [10, 0], [10, 10], [0, 10]]);
const L = ring([[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]]);

describe('convexParts', () => {
  it('keeps a convex polygon in one piece', () => {
    expect(convexParts({ outer: box, holes: [] })).toHaveLength(1);
    expect(convexParts({ outer: [...box].reverse(), holes: [] })).toHaveLength(1);
  });

  it('splits an L into few pieces with the same area', () => {
    const parts = convexParts({ outer: L, holes: [] });
    expect(parts.length).toBeLessThanOrEqual(3);
    expect(total(parts)).toBeCloseTo(64);
  });

  it('leaves the courtyard open', () => {
    const hole = ring([[3, 3], [7, 3], [7, 7], [3, 7]]);
    const parts = convexParts({ outer: box, holes: [hole] });
    expect(total(parts)).toBeCloseTo(84);
    expect(parts.some((p) => insidePolygon(5, 5, { outer: p, holes: [] }))).toBe(false);
  });
});
