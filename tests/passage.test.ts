import RAPIER from '@dimforge/rapier3d-compat';
import { expect, it } from 'vitest';
import type { Road } from '../shared/mapFormat.ts';
import { CAR } from '../src/config/tuning.ts';
import { Car } from '../src/physics/car.ts';
import { GROUPS } from '../src/physics/physicsWorld.ts';
import { createHarness, tiles } from './harness.ts';

const STEP = 2;
const SIDE_STEP = 0.25;
/** The car can also use the sidewalk, which has no physical kerb. */
const SIDEWALK = 1.2;

it('lets the car through every street', async () => {
  const { sim } = await createHarness();
  const { world } = sim.physics;
  const shape = new RAPIER.Cuboid(CAR.halfWidth + 0.1, CAR.halfHeight, CAR.halfLength);
  const fits = (x: number, z: number, heading: number): boolean =>
    !world.intersectionWithShape(
      { x, y: sim.physics.terrain.heightAt(x, z) + Car.rideHeight + 0.35, z },
      { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) },
      shape,
      undefined,
      GROUPS.car,
      undefined,
      sim.car.body,
      (c) => c.parent()?.handle !== sim.player.body.handle,
    );

  const passes = (road: Road, x: number, z: number, dx: number, dz: number): boolean => {
    const heading = Math.atan2(-dx, -dz);
    for (let offset = 0; offset <= road.width / 2 + SIDEWALK; offset += SIDE_STEP) {
      for (const side of [offset, -offset]) {
        for (const turn of [0, 0.25, -0.25]) {
          if (fits(x - dz * side, z + dx * side, heading + turn)) return true;
        }
      }
    }
    return false;
  };

  const blocked: string[] = [];
  let samples = 0;
  for (const road of tiles.flatMap((t) => t.roads)) {
    if (road.use !== 'vehicle') continue;
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1]!;
      const b = road.line[i]!;
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (length < 0.5) continue;
      const dx = (b[0] - a[0]) / length;
      const dz = (b[2] - a[2]) / length;
      for (let s = 0; s <= length; s += STEP) {
        const x = a[0] + dx * s;
        const z = a[2] + dz * s;
        if (!sim.physics.isInside(x, z, CAR.halfLength + 1)) continue;
        samples++;
        if (!passes(road, x, z, dx, dz)) {
          blocked.push(`${road.name ?? 'sem nome'} ${road.id} ${road.kind} ${road.width} m (${x.toFixed(0)}, ${z.toFixed(0)})`);
        }
      }
    }
  }
  expect(samples).toBeGreaterThan(1000);
  expect(blocked).toEqual([]);
});
