import { describe, expect, it } from 'vitest';
import type { OsmElement } from '../tools/map/osm.ts';
import { assembleRings, centroid, cleanRings, readOutline, shapeArea, toPath } from '../tools/map/geometry.ts';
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
