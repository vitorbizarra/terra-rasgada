import { describe, expect, it } from 'vitest';
import { SURFACE_KINDS } from '../shared/mapFormat.ts';
import type { Polygon, Vec3 } from '../shared/mapFormat.ts';
import { convert } from '../tools/map/convert.ts';
import { validateResponse } from '../tools/map/osm.ts';
import type { OsmElement } from '../tools/map/osm.ts';
import { contains, createTileCells } from '../tools/map/tiles.ts';
import { latLon, options, response, square, way } from './fixtures.ts';

const ringArea = (r: Vec3[]): number =>
  Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length]![2] - r[(i + 1) % r.length]![0] * p[2], 0)) / 2;
const polygonArea = (p: Polygon): number => ringArea(p.outer) - p.holes.reduce((s, h) => s + ringArea(h), 0);

describe('tiles', () => {
  it('gives every point to exactly one tile', () => {
    const cells = createTileCells(options.bounds, 100);
    expect(cells).toHaveLength(4);
    for (const p of [{ x: 0, z: 0 }, { x: -100, z: -100 }, { x: 0, z: 50 }, { x: 99.9, z: 0 }]) {
      expect(cells.filter((c) => contains(c.bounds, p))).toHaveLength(1);
    }
  });

  it('keeps a building on a boundary whole and in a single tile', () => {
    const { tiles } = convert(response(way(square(-4, 40, 10), { building: 'yes' })), options);
    const owners = tiles.filter((t) => t.buildings.length > 0);
    expect(owners).toHaveLength(1);
    expect(owners[0]!.col).toBe(1);
    expect(polygonArea(owners[0]!.buildings[0]!)).toBeCloseTo(100, 0);
  });

  it('cuts streets at the boundary', () => {
    const { tiles } = convert(response(), options);
    const pieces = tiles.flatMap((t) => t.roads);
    expect(pieces).toHaveLength(2);
    expect(pieces.every((r) => r.name === 'Rua Teste')).toBe(true);
  });

  it('covers each tile with surfaces that do not overlap', () => {
    const park = way(square(-60, -30, 60), { leisure: 'park' });
    const lake = way(square(-50, -20, 20), { natural: 'water' });
    const { tiles } = convert(response(park, lake), options);
    for (const t of tiles) {
      const total = SURFACE_KINDS.flatMap((k) => t.surfaces[k]).reduce((s, p) => s + polygonArea(p), 0);
      expect(total).toBeCloseTo(100 * 100, -1);
    }
  });
});

describe('buildings', () => {
  const multipolygon: OsmElement = {
    type: 'relation',
    id: 900,
    tags: { building: 'yes', type: 'multipolygon' },
    members: [
      { type: 'way', ref: 901, role: 'outer', geometry: latLon(square(20, 20, 30)) },
      { type: 'way', ref: 902, role: 'inner', geometry: latLon(square(30, 30, 10)) },
    ],
  };

  it('keeps the courtyard and does not build the outer way twice', () => {
    const { tiles } = convert(response(multipolygon, way(square(20, 20, 30), { building: 'yes' }, 901)), options);
    const buildings = tiles.flatMap((t) => t.buildings);
    expect(buildings.map((b) => b.id)).toEqual(['r900']);
    expect(buildings[0]!.holes).toHaveLength(1);
  });

  it('counts what it drops', () => {
    const open = way([[20, 20], [30, 20], [30, 30], [20, 30]], { building: 'yes' });
    const flat = way([[20, 20], [30, 20], [25, 20], [20, 20]], { building: 'yes' });
    const { report } = convert(response(open, flat), options);
    expect(report.buildings).toBe(0);
    expect(Object.values(report.discarded).flat()).toHaveLength(2);
  });

  it('ignores buildings centred outside the map', () => {
    const { report } = convert(response(way(square(95, 40, 20), { building: 'yes' })), options);
    expect(report.buildings).toBe(0);
    expect(report.outsideMap).toBe(1);
  });

  it('is deterministic', () => {
    const data = response(way(square(20, 20, 10), { building: 'yes' }), multipolygon);
    expect(convert(data, options)).toEqual(convert(data, options));
  });
});

describe('validateResponse', () => {
  it('rejects errors that come with status 200', () => {
    expect(() => validateResponse({ osm3s: {}, elements: [{}], remark: 'runtime error: Query timed out' })).toThrow();
    expect(() => validateResponse({ osm3s: {}, elements: [] })).toThrow();
  });
});
