import { describe, expect, it } from 'vitest';
import type { Building } from '../shared/mapFormat.ts';
import { convert } from '../tools/map/convert.ts';
import { estimateHeight, tallness, usualHeight } from '../tools/map/heights.ts';
import { toFootprints } from '../tools/map/overture.ts';
import type { Footprint, OvertureRow } from '../tools/map/overture.ts';
import { overlapArea, toPath, unite } from '../tools/map/geometry.ts';
import { latLon, options, response, square, way } from './fixtures.ts';
import { tiles as realTiles } from './harness.ts';

const traced = (id: string, x: number, z: number, size: number): Footprint => ({
  id, dataset: 'Google Open Buildings', confidence: 0.8, kind: null, ring: latLon(square(x, z, size).slice(0, -1)),
});
const build = (footprints: Footprint[], ...elements: Parameters<typeof response>) => {
  const { tiles, report } = convert(response(...elements), { ...options, footprints });
  return { buildings: tiles.flatMap((t) => t.buildings), report };
};

describe('outlines from Overture Maps', () => {
  it('fill the places that OpenStreetMap leaves empty', () => {
    const { buildings, report } = build([traced('oa', 40, 40, 12)], way(square(60, 40, 12), { building: 'yes' }, 500));
    expect(buildings.map((b) => [b.id, b.traced ?? false]).sort()).toEqual([['oa', true], ['w500', false]]);
    expect(report).toMatchObject({ buildings: 1, traced: 1, generated: 0 });
  });

  it('give way to buildings of OpenStreetMap and to streets', () => {
    const { buildings, report } = build(
      [traced('oa', 41, 41, 12), traced('ob', -40, 0, 10), traced('oc', 80, 80, 2)],
      way(square(40, 40, 12), { building: 'yes' }, 501),
    );
    expect(buildings.map((b) => b.id)).toEqual(['w501']);
    expect(Object.values(report.discarded).flat().sort()).toEqual(['oa', 'ob', 'oc']);
  });

  it('do not build the same place twice', () => {
    expect(build([traced('oa', 40, 40, 14), traced('ob', 42, 42, 10)]).buildings.map((b) => b.id)).toEqual(['oa']);
  });

  it('leave out what comes from OpenStreetMap, which is read directly', () => {
    const row = (dataset: string): OvertureRow => ({
      id: 'ab-cd', bbox: { xmin: 0, xmax: 1, ymin: 0, ymax: 1 }, class: null, is_underground: null, sources: [{ dataset, confidence: null }],
      geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
    });
    expect(toFootprints(row('OpenStreetMap'))).toEqual([]);
    expect(toFootprints(row('Microsoft ML Buildings'))).toMatchObject([{ id: 'oabcd', ring: [{}, {}, {}] }]);
  });
});

describe('heights', () => {
  const grid = { west: -47.46, north: -23.49, step: 0.01, cols: 3, rows: 3, values: [9, 9, 9, 9, 25, 9, 9, 9, 9] };

  it('are the same every time and stay plausible', () => {
    for (let i = 0; i < 400; i++) {
      const height = estimateHeight(`w${i}`, 20 + i * 3, 4 * Math.sqrt(20 + i * 3), (i % 11) / 10, 6);
      expect(height).toBe(estimateHeight(`w${i}`, 20 + i * 3, 4 * Math.sqrt(20 + i * 3), (i % 11) / 10, 6));
      expect(height).toBeGreaterThan(2.5);
      expect(height).toBeLessThan(45);
    }
  });

  it('follow the region: towers only where it is tall', () => {
    expect(tallness(grid, { lat: -23.505, lon: -47.445 })).toBe(1);
    expect(tallness(grid, { lat: -23.495, lon: -47.455 })).toBe(0);
    const tallest = (tall: number): number => Math.max(...Array.from({ length: 300 }, (_, i) => estimateHeight(`w${i}`, 200, 57, tall, 6)));
    expect(tallest(0)).toBeLessThan(11);
    expect(tallest(1)).toBeGreaterThan(15);
  });

  it('follow the neighbours that were measured', () => {
    expect(usualHeight(0, 0, 0, [{ x: 10, z: 0, height: 12 }, { x: 0, z: 9, height: 12 }])).toBeGreaterThan(usualHeight(0, 0, 0, []) + 2);
    expect(usualHeight(0, 0, 0, [{ x: 900, z: 0, height: 12 }])).toBe(usualHeight(0, 0, 0, []));
  });

  it('that OpenStreetMap knows are not replaced', () => {
    const { tiles } = convert(response(way(square(40, 40, 12), { building: 'yes', 'building:levels': '7' }, 502), way(square(60, 40, 12), { building: 'yes' }, 503)), { ...options, regionalHeights: grid });
    const found = new Map(tiles.flatMap((t) => t.buildings).map((b) => [b.id, b]));
    expect(found.get('w502')).toMatchObject({ height: 21, heightSource: 'levels' });
    expect(found.get('w503')!.heightSource).toBe('estimated');
  });
});

describe('the real map', () => {
  const all = realTiles.flatMap((t) => t.buildings);

  it('has more real buildings than invented ones', () => {
    const count = (test: (b: Building) => boolean): number => all.filter(test).length;
    expect(count((b) => b.traced === true)).toBeGreaterThan(200);
    expect(count((b) => !b.generated)).toBeGreaterThan(count((b) => b.generated === true) * 1.5);
  });

  it('has no traced building over another one', () => {
    const boxes = all.map((b) => {
      const xs = b.outer.map((p) => p[0]), zs = b.outer.map((p) => p[2]);
      return { b, path: unite([toPath(b.outer.map(([x, , z]) => ({ x, z })))]), minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    });
    const over: string[] = [];
    for (const [i, a] of boxes.entries()) {
      if (!a.b.traced) continue;
      for (const [j, c] of boxes.entries()) {
        if (i === j || (c.b.traced && j < i)) continue;
        if (a.maxX < c.minX || c.maxX < a.minX || a.maxZ < c.minZ || c.maxZ < a.minZ) continue;
        if (overlapArea(a.path, c.path) > 1) over.push(`${a.b.id} x ${c.b.id}`);
      }
    }
    expect(over).toEqual([]);
  });
});
