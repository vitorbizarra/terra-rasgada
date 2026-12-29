import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { areaOfBounds } from '../shared/area.ts';
import { Terrain } from '../shared/terrain.ts';
import { PhysicsWorld } from '../src/physics/physicsWorld.ts';
import { insidePolygon } from '../src/world/polygon.ts';
import { bankEdges } from '../src/world/river.ts';
import { levelBanks } from '../tools/map/river.ts';
import { convert } from '../tools/map/convert.ts';
import { options, response, square, way } from './fixtures.ts';

/** The real map has no river for now, so this one runs from north to south through a made-up block. */
const water = way([[40, -100], [36, -30], [44, 40], [40, 100]], { waterway: 'river', name: 'Rio Teste' });
const { tiles } = convert(response(water), { ...options, fillEmptyLots: true });
const river = tiles.flatMap((t) => t.surfaces.river);
const inRiver = (x: number, z: number): boolean => river.some((p) => insidePolygon(x, z, p));

describe('a river', () => {
  it('has nothing standing in the water', () => {
    const buildings = tiles.flatMap((t) => t.buildings);
    expect(river.length).toBeGreaterThan(0);
    expect(buildings.length).toBeGreaterThan(5);
    expect(buildings.filter((b) => b.outer.some(([x, , z]) => inRiver(x, z))).map((b) => b.id)).toEqual([]);
    expect(tiles.flatMap((t) => Object.values(t.props).flat()).filter(([x, , z]) => inRiver(x, z))).toEqual([]);
  });

  it('has banks that point to the water and are closed by a wall', async () => {
    const physics = await PhysicsWorld.create(areaOfBounds(options.bounds), options.terrain);
    for (const t of tiles) physics.addTile(t);
    physics.world.step();
    let checked = 0;
    const open: string[] = [];
    for (const { a, b, inA, inB } of tiles.flatMap(bankEdges)) {
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (length < 2) continue;
      const nx = (inA[0] + inB[0]) / 2, nz = (inA[1] + inB[1]) / 2;
      for (let s = 1; s < length; s += 4) {
        const x = a[0] + ((b[0] - a[0]) * s) / length, z = a[2] + ((b[2] - a[2]) * s) / length;
        const from = { x: x - nx * 1.5, y: physics.terrain.heightAt(x, z) + 1, z: z - nz * 1.5 };
        const hit = physics.world.castRay(new RAPIER.Ray(from, { x: nx, y: 0, z: nz }), 3, true);
        if (!hit) open.push(`${Math.round(x)},${Math.round(z)}`);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(40);
    expect(open).toEqual([]);
  });
});

it('does not wall a bank where a tile cuts the river', () => {
  const water = way(square(-20, -40, 40), { natural: 'water', water: 'river' });
  const cut = convert(response(water), options).tiles;
  const lines = cut.flatMap(bankEdges).filter(({ a, b }) => a[0] === 0 && b[0] === 0);
  expect(cut.flatMap((t) => t.surfaces.river).length).toBeGreaterThan(1);
  expect(lines).toEqual([]);
});

it('levels the banks and never lets the river climb', () => {
  const heights = Array.from({ length: 21 * 21 }, (_, k) => (k % 21) * 0.5 + (Math.floor(k / 21) % 3));
  const grid = { minX: 0, minZ: 0, step: 25, cols: 21, rows: 21, heights };
  const t = new Terrain(levelBanks(grid, [{ x: 250, z: 0 }, { x: 250, z: 500 }]));
  let last = Infinity;
  for (let z = 25; z < 500; z += 25) {
    expect(Math.abs(t.heightAt(225, z) - t.heightAt(275, z))).toBeLessThan(0.3);
    expect(t.heightAt(250, z)).toBeLessThanOrEqual(last + 0.01);
    last = t.heightAt(250, z);
  }
  expect(t.heightAt(0, 100)).toBe(new Terrain(grid).heightAt(0, 100));
});
