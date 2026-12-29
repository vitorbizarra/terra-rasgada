import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { areaOfBounds } from '../shared/area.ts';
import { Terrain } from '../shared/terrain.ts';
import { PhysicsWorld } from '../src/physics/physicsWorld.ts';
import { drapePolygon, drapeSegment } from '../src/world/drape.ts';
import { random } from './harness.ts';

const next = random(5);
const grid = { minX: -40, minZ: -60, step: 10, cols: 9, rows: 13, heights: Array.from({ length: 117 }, () => next() * 6) };
const terrain = new Terrain(grid);
const bounds = { minX: -40, minZ: -60, maxX: 40, maxZ: 60 };

describe('terrain', () => {
  it('passes through the points of the grid', () => {
    expect(terrain.heightAt(-40, -60)).toBeCloseTo(grid.heights[0]!);
    expect(terrain.heightAt(-20, -30)).toBeCloseTo(grid.heights[3 * 9 + 2]!);
  });

  it('is the same surface in the physics', async () => {
    const { world } = await PhysicsWorld.create(areaOfBounds(bounds), grid);
    world.step();
    for (let i = 0; i < 300; i++) {
      const x = (next() - 0.5) * 78;
      const z = (next() - 0.5) * 118;
      const hit = world.castRay(new RAPIER.Ray({ x, y: 20, z }, { x: 0, y: -1, z: 0 }), 40, true);
      expect(20 - hit!.timeOfImpact).toBeCloseTo(terrain.heightAt(x, z), 2);
    }
  });

  it('cuts polygons into pieces that lie flat on it', () => {
    let area = 0;
    drapePolygon([[-33, -47], [31, -20], [4, 52]], terrain, (piece) => {
      const cx = piece.reduce((s, p) => s + p[0], 0) / piece.length;
      const cz = piece.reduce((s, p) => s + p[1], 0) / piece.length;
      const mean = piece.reduce((s, p) => s + terrain.heightAt(...p), 0) / piece.length;
      expect(terrain.heightAt(cx, cz)).toBeCloseTo(mean, 4);
      piece.forEach((p, i) => {
        const q = piece[(i + 1) % piece.length]!;
        area += (p[0] * q[1] - q[0] * p[1]) / 2;
      });
    });
    expect(Math.abs(area)).toBeCloseTo(Math.abs((64 * 99 - 37 * 27) / 2), 1);
  });

  it('cuts segments where the slope changes', () => {
    const cuts = drapeSegment(-35, -55, -15, -55, terrain);
    expect(cuts[0]).toBe(0);
    expect(cuts.at(-1)).toBe(1);
    expect(cuts.length).toBeGreaterThanOrEqual(5);
  });
});
