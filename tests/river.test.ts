import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { Terrain } from '../shared/terrain.ts';
import { PhysicsWorld } from '../src/physics/physicsWorld.ts';
import { insidePolygon } from '../src/world/polygon.ts';
import { bankEdges } from '../src/world/river.ts';
import { levelBanks } from '../tools/map/river.ts';
import { convert } from '../tools/map/convert.ts';
import { options, response, square, way } from './fixtures.ts';
import { insideBuilding, manifest, tiles } from './harness.ts';

const river = tiles.flatMap((t) => t.surfaces.river);
const inRiver = (x: number, z: number): boolean => river.some((p) => insidePolygon(x, z, p));

describe('Rio Sorocaba', () => {
  it('crosses the east of the map', () => {
    const area = tiles.map((t) => [t.col, t.surfaces.river.length] as const).filter(([, n]) => n > 0);
    expect(new Set(area.map(([col]) => col))).toEqual(new Set([4]));
    expect(area.length).toBeGreaterThanOrEqual(3);
  });

  it('has nothing standing in the water', () => {
    expect(tiles.flatMap((t) => t.buildings).filter((b) => b.outer.some(([x, , z]) => inRiver(x, z))).map((b) => b.id)).toEqual([]);
    expect(tiles.flatMap((t) => Object.values(t.props).flat()).filter(([x, , z]) => inRiver(x, z))).toEqual([]);
  });

  it('has banks that point to the water and are closed by a wall', async () => {
    const physics = await PhysicsWorld.create(manifest.bounds, manifest.terrain);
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
    expect(checked).toBeGreaterThan(300);
    expect(open).toEqual([]);
  });

  it('has room to walk along it', () => {
    const blocked = tiles.flatMap(bankEdges).filter(({ a, inA }) => insideBuilding(a[0] - inA[0] * 2, a[2] - inA[1] * 2));
    expect(blocked).toEqual([]);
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
