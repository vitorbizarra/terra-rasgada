import { describe, expect, it } from 'vitest';
import type { OsmElement } from '../tools/map/osm.ts';
import { assembleRings, bufferLine, bufferSides, centroid, cleanRings, readOutline, roundCorners, shapeArea, toPath, unite } from '../tools/map/geometry.ts';
import type { Paths } from '../tools/map/geometry.ts';
import { latLon, projection, square, way } from './fixtures.ts';

const path = (points: [number, number][]) => toPath(points.map(([x, z]) => ({ x, z })));

describe('assembleRings', () => {
  it('joins pieces in any order and direction', () => {
    const [a, b, c, d] = latLon([[0, 0], [10, 0], [10, 10], [0, 10]]);
    const rings = assembleRings([[a!, b!], [d!, c!], [b!, c!], [a!, d!]]);
    expect(rings).toHaveLength(1);
    expect(rings![0]).toHaveLength(5);
  });

  it('refuses rings that do not close', () => {
    expect(assembleRings([latLon([[0, 0], [10, 0], [10, 10]])])).toBeNull();
  });
});

describe('cleanRings', () => {
  it('splits a self-intersecting ring into valid shapes', () => {
    const shapes = cleanRings([path([[0, 0], [10, 10], [10, 0], [0, 10]])], [], 1);
    expect(shapes).toHaveLength(2);
    expect(shapes.reduce((s, x) => s + shapeArea(x), 0)).toBeCloseTo(50, 1);
  });

  it('drops repeated and collinear points', () => {
    const shapes = cleanRings([path([[0, 0], [5, 0], [5, 0], [10, 0], [10, 10], [0, 10]])], [], 1);
    expect(shapes[0]!.outer).toHaveLength(4);
  });

  it('drops shapes with no area', () => {
    expect(cleanRings([path([[0, 0], [10, 0], [5, 0]])], [], 1)).toEqual([]);
  });

  it('cuts courtyards', () => {
    const shapes = cleanRings([path(square(0, 0, 20).slice(0, 4))], [path(square(5, 5, 10).slice(0, 4))], 1);
    expect(shapes).toHaveLength(1);
    expect(shapes[0]!.holes).toHaveLength(1);
    expect(shapeArea(shapes[0]!)).toBeCloseTo(300);
  });
});

describe('centroid', () => {
  it('takes holes into account', () => {
    const outer = path(square(0, 0, 10).slice(0, 4));
    const c = centroid({ outer, holes: [] });
    expect(c.x).toBeCloseTo(5);
    expect(c.z).toBeCloseTo(5);
    const shifted = centroid({ outer, holes: [path(square(6, 3, 3).slice(0, 4))] });
    expect(shifted.x).toBeLessThan(5);
  });
});

describe('readOutline', () => {
  it('rejects open ways and members without geometry', () => {
    expect(readOutline(way([[0, 0], [10, 0], [10, 10], [0, 10]], {}), projection)).toBeNull();
    const relation: OsmElement = {
      type: 'relation',
      id: 1,
      members: [{ type: 'way', ref: 2, role: 'outer', geometry: [...latLon([[0, 0], [1, 0]]), null] }],
    };
    expect(readOutline(relation, projection)).toBeNull();
  });
});

describe('bufferSides', () => {
  const extent = (points: [number, number][], left: number, right: number) => {
    const all = bufferSides(path(points), left, right).flat();
    const range = (v: number[]) => [Math.min(...v) / 100, Math.max(...v) / 100];
    return { x: range(all.map((p) => p.x)), z: range(all.map((p) => p.y)) };
  };

  it('reaches further on one side', () => {
    // Towards the north (-Z), the right is the east (+X).
    const { x } = extent([[0, 100], [0, 0]], 3.5, 5.7);
    expect(x[0]).toBeCloseTo(-3.5, 1);
    expect(x[1]).toBeCloseTo(5.7, 1);
  });

  it('keeps the reach around a bend', () => {
    const { x, z } = extent([[0, 100], [0, 0], [100, 0]], 3, 5);
    expect(x[0]).toBeCloseTo(-3, 1);
    expect(z[0]).toBeCloseTo(-3, 1);
  });
});

describe('roundCorners', () => {
  const area = (paths: Paths): number => paths.reduce((sum, p) => sum + shapeArea({ outer: p, holes: [] }), 0);
  const cross = unite([...bufferLine(toPath([{ x: -40, z: 0 }, { x: 40, z: 0 }]), 9), ...bufferLine(toPath([{ x: 0, z: -40 }, { x: 0, z: 40 }]), 6)]);

  it('gives the four corners of a crossing the curve of a kerb', () => {
    // Each corner gains a square without a quarter of a circle.
    expect(area(roundCorners(cross, 4)) - area(cross)).toBeCloseTo(4 * (16 - (Math.PI * 16) / 4), 0);
  });

  it('leaves the edges of a straight street where they were', () => {
    const xs = roundCorners(cross, 4).flat().map((p) => p.y).filter((y) => Math.abs(y) < 600);
    expect(Math.max(...xs)).toBeLessThan(860);
    expect(xs.some((y) => Math.abs(y - 450) <= 2)).toBe(true);
  });
});
