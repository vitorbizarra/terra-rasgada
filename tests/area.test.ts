import { describe, expect, it } from 'vitest';
import { areaEdges, distanceToEdge, insideArea } from '../shared/area.ts';
import type { AreaRing } from '../shared/area.ts';
import { convert } from '../tools/map/convert.ts';
import { crop } from '../tools/map/elevation.ts';
import { clipLineToRing, toPath } from '../tools/map/geometry.ts';
import { options, response, square, way } from './fixtures.ts';
import { createHarness, manifest, tiles } from './harness.ts';

/** An L: the corner at the south-east is missing. */
const ell: AreaRing = [[-80, -80], [80, -80], [80, 0], [0, 0], [0, 80], [-80, 80]];

describe('area', () => {
  it('knows its inside, its margin and its edge', () => {
    expect(insideArea(ell, -40, 40)).toBe(true);
    expect(insideArea(ell, 40, 40)).toBe(false);
    expect(insideArea(ell, -5, 40, 4)).toBe(true);
    expect(insideArea(ell, -5, 40, 6)).toBe(false);
    expect(distanceToEdge(ell, 40, 30)).toBeCloseTo(30);
  });

  it('has edges that point out, whichever way round it goes', () => {
    for (const ring of [ell, [...ell].reverse()]) {
      for (const { a, b, out } of areaEdges(ring)) {
        const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
        expect(insideArea(ring, x + out[0], z + out[1])).toBe(false);
        expect(insideArea(ring, x - out[0], z - out[1])).toBe(true);
      }
    }
  });

  it('cuts a line that leaves and comes back', () => {
    const path = (points: AreaRing) => toPath(points.map(([x, z]) => ({ x, z })));
    expect(clipLineToRing(path([[-40, 40], [40, 40], [40, -40]]), path(ell))).toEqual([path([[-40, 40], [0, 40]]), path([[40, 0], [40, -40]])]);
  });
});

it('leaves only earth beyond the area', () => {
  const building = (x: number, z: number, id: number) => way(square(x, z, 12), { building: 'yes' }, id);
  const { tiles: cut, report } = convert(response(building(-40, 40, 900), building(40, 40, 901), building(-6, 60, 902)), { ...options, area: ell, fillEmptyLots: true });
  const ids = cut.flatMap((t) => t.buildings).map((b) => b.id);
  // The last one stands across the edge, with half of it inside.
  expect(ids).toEqual(expect.arrayContaining(['w900', 'w902']));
  expect(ids).not.toContain('w901');
  expect(report.buildings).toBe(2);
  const points = cut.flatMap((t) => [...t.surfaces.road, ...t.surfaces.sidewalk].flatMap((p) => p.outer).concat(t.roads.flatMap((r) => r.line), Object.values(t.props).flat().map(([x, y, z]) => [x, y, z])));
  expect(points.length).toBeGreaterThan(20);
  expect(points.filter(([x, , z]) => !insideArea(ell, x, z) && distanceToEdge(ell, x, z) > 0.05)).toEqual([]);
});

it('crops the elevation without moving it', () => {
  const grid = { minX: 0, minZ: 0, step: 10, cols: 5, rows: 4, heights: Array.from({ length: 20 }, (_, i) => i) };
  expect(crop(grid, { minX: 10, minZ: 20, maxX: 30, maxZ: 30 })).toEqual({ minX: 10, minZ: 20, step: 10, cols: 3, rows: 2, heights: [11, 12, 13, 16, 17, 18] });
  expect(() => crop(grid, { minX: 10, minZ: 20, maxX: 50, maxZ: 30 })).toThrow();
});

describe('the real map', () => {
  it('keeps the three squares', () => {
    const names = new Set(tiles.flatMap((t) => t.roads).map((r) => r.name));
    for (const name of ['Praça Frei Baraúna', 'Largo de São Bento', 'Rua de São Bento', 'Rua Cesário Mota']) expect(names).toContain(name);
    expect(insideArea(manifest.area, 0, 0, 20)).toBe(true);
  });

  it('stops the player at every edge', async () => {
    const { sim, run, playerAt } = await createHarness();
    const { terrain } = sim.physics;
    for (const { a, b, out } of areaEdges(manifest.area)) {
      const x = (a[0] + b[0]) / 2 - out[0] * 3, z = (a[1] + b[1]) / 2 - out[1] * 3;
      sim.player.place(x, terrain.heightAt(x, z), z, 0);
      run(2.5, { forward: 1, run: true, jump: true, cameraYaw: Math.atan2(-out[0], -out[1]) });
      expect(sim.physics.isInside(playerAt().x, playerAt().z, 0), `${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(true);
    }
  });
});
