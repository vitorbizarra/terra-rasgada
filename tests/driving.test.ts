import { beforeEach, describe, expect, it } from 'vitest';
import { createRoadHit } from '../src/world/roadIndex.ts';
import { createHarness, insideBuilding, random, roads } from './harness.ts';
import type { Harness } from './harness.ts';

let sim: Harness['sim'];
let run: Harness['run'];
let carAt: Harness['carAt'];
beforeEach(async () => {
  ({ sim, run, carAt } = await createHarness());
});

describe('by car', () => {
  beforeEach(() => {
    run(1, {});
    expect(sim.enter()).toBe(true);
  });

  it('accelerates forward, brakes and reverses', () => {
    const start = { ...carAt() };
    const heading = sim.car.heading;
    run(2, { throttle: 1 });
    const p = carAt();
    const along = -(p.x - start.x) * Math.sin(heading) - (p.z - start.z) * Math.cos(heading);
    expect(along).toBeGreaterThan(5);
    expect(sim.car.speed).toBeGreaterThan(6);
    run(1.5, { throttle: -1 });
    expect(sim.car.speed).toBeLessThan(1);
    run(1.5, { throttle: -1 });
    expect(sim.car.speed).toBeLessThan(-2);
  });

  it('turns right with positive steering', () => {
    const heading = sim.car.heading;
    run(1.2, { throttle: 1, steer: 1 });
    const turn = Math.atan2(Math.sin(sim.car.heading - heading), Math.cos(sim.car.heading - heading));
    expect(turn).toBeLessThan(-0.15);
  });

  it('stays parked with the handbrake', () => {
    const start = { ...carAt() };
    run(5, { handbrake: true });
    expect(Math.hypot(carAt().x - start.x, carAt().z - start.z)).toBeLessThan(0.1);
  });

  it('survives reckless driving without rolling over or going through walls', () => {
    const next = random(3);
    for (let i = 0; i < 120; i++) {
      run(1.5, { throttle: next() < 0.8 ? 1 : -1, steer: Math.round(next() * 2 - 1), handbrake: next() < 0.15 });
      const p = carAt();
      expect(sim.car.upright).toBe(true);
      expect(p.y).toBeLessThan(1.5);
      expect(insideBuilding(p.x, p.z)).toBeUndefined();
      expect(sim.physics.isInside(p.x, p.z, 0)).toBe(true);
      if (i % 10 === 9) sim.recover();
    }
  });

  it('does not let the driver out at speed', () => {
    run(2, { throttle: 1 });
    expect(sim.exit()).toBe('too-fast');
  });

  it('recovers onto a street, on the wheels', () => {
    sim.car.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
    expect(sim.recover()).toBe(true);
    run(1, {});
    const hit = createRoadHit();
    roads.nearest(carAt().x, carAt().z, hit, (r) => r.use === 'vehicle');
    expect(hit.distance).toBeLessThan(1);
    expect(sim.car.upright).toBe(true);
  });
});
