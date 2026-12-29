import { describe, expect, it } from 'vitest';
import type { Tile } from '../shared/mapFormat.ts';
import { convert } from '../tools/map/convert.ts';
import { smooth } from '../tools/map/elevation.ts';
import { Raster } from '../tools/map/raster.ts';
import { buildingUse } from '../tools/map/uses.ts';
import { tiles as realTiles } from './harness.ts';
import { options, response, square, way } from './fixtures.ts';

const crossing = () => way([[5, -90], [5, 5], [5, 90]], { highway: 'secondary', name: 'Rua Dois' });
const all = <T>(tiles: Tile[], read: (t: Tile) => T[]): T[] => tiles.flatMap(read);

describe('empty lots', () => {
  const school = way(square(40, 20, 40), { amenity: 'school' });
  const { tiles, report } = convert(response(crossing(), school), { ...options, fillEmptyLots: true });
  const lots = all(tiles, (t) => t.buildings);

  it('are filled only with buildings marked as generated', () => {
    expect(report.generated).toBeGreaterThan(10);
    expect(lots).toHaveLength(report.generated);
    expect(lots.every((b) => b.generated)).toBe(true);
  });

  it('stay empty when asked', () => {
    const { report: none } = convert(response(crossing()), options);
    expect(none.generated).toBe(0);
  });

  it('keep clear of streets and reserved areas', () => {
    for (const [x, , z] of lots.flatMap((b) => b.outer)) {
      expect(Math.abs(z - 5)).toBeGreaterThan(3);
      expect(Math.abs(x - 5)).toBeGreaterThan(3);
      expect(x > 41 && x < 79 && z > 21 && z < 59).toBe(false);
    }
  });

  it('face the street', () => {
    expect(lots.filter((b) => b.fronts.length > 0).length / lots.length).toBeGreaterThan(0.9);
  });
});

describe('streets', () => {
  it('have crosswalks and name plates where they cross', () => {
    // In OpenStreetMap, streets that cross share a node.
    const a = way([[-90, -50], [-50, -50], [-10, -50]], { highway: 'secondary', name: 'Rua Um' });
    const b = way([[-50, -90], [-50, -50], [-50, -10]], { highway: 'secondary', name: 'Rua Dois' });
    const { tiles } = convert(response(a, b), options);
    expect(all(tiles, (t) => t.junctions)).toHaveLength(1);
    expect(all(tiles, (t) => t.crosswalks)).toHaveLength(4);
    const names = all(tiles, (t) => t.signs).flatMap((s) => s.plates.map((p) => p.name));
    expect(new Set(names)).toEqual(new Set(['Rua Um', 'Rua Dois']));
  });

  it('keep the direction of traffic', () => {
    const oneway = way([[-80, 60], [80, 60]], { highway: 'secondary', lanes: '3', oneway: 'yes' }, 777);
    const { tiles } = convert(response(oneway), options);
    expect(all(tiles, (t) => t.roads).find((r) => r.id === 'w777')).toMatchObject({ lanes: 3, oneway: true });
  });
});

it('puts no object inside a building of the real map', () => {
  const built = new Raster({ minX: -510, minZ: -510, maxX: 510, maxZ: 510 });
  for (const b of all(realTiles, (t) => t.buildings)) {
    built.fill([b.outer.map(([x, , z]) => ({ x: Math.round(x * 100), y: Math.round(z * 100) }))]);
  }
  const inside = all(realTiles, (t) => Object.values(t.props).flat()).filter(([x, , z]) => built.isTaken(x, z));
  expect(inside).toEqual([]);
});

it('smooths elevation without moving a plane', () => {
  const grid = { minX: 0, minZ: 0, step: 10, cols: 5, rows: 5, heights: Array<number>(25).fill(7) };
  expect(smooth(grid, 15).heights.every((h) => Math.abs(h - 7) < 0.01)).toBe(true);
});

it('takes the use of a building from its tags', () => {
  expect(buildingUse({ building: 'church' }, 9, false, 0.5)).toBe('church');
  expect(buildingUse({ building: 'yes', shop: 'shoes' }, 5, false, 0.5)).toBe('shop');
});
