import { beforeEach, describe, expect, it } from 'vitest';
import { createRoadHit } from '../src/world/roadIndex.ts';
import { createHarness, insideBuilding, random, roads, tiles } from './harness.ts';
import type { Harness } from './harness.ts';

let sim: Harness['sim'];
let run: Harness['run'];
let walkToCar: Harness['walkToCar'];
let carAt: Harness['carAt'];
beforeEach(async () => {
  ({ sim, run, walkToCar, carAt } = await createHarness());
});

/** Middle of the steepest long stretch, facing uphill. */
function steepestStreet(): { x: number; z: number; heading: number; slope: number } {
  let best = { x: 0, z: 0, heading: 0, slope: 0 };
  for (const road of tiles.flatMap((t) => t.roads)) {
    if (road.use !== 'vehicle' || road.width < 6) continue;
    for (let i = 1; i < road.line.length; i++) {
      let [a, b] = [road.line[i - 1]!, road.line[i]!];
      if (a[1] > b[1]) [a, b] = [b, a];
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const slope = (b[1] - a[1]) / length;
      if (length < 40 || slope <= best.slope) continue;
      best = { x: a[0] + (b[0] - a[0]) * 0.3, z: a[2] + (b[2] - a[2]) * 0.3, heading: Math.atan2(a[0] - b[0], a[2] - b[2]), slope };
    }
  }
  return best;
}

describe('by car', () => {
  beforeEach(() => {
    walkToCar();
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

  it('holds on the steepest street and can climb it', () => {
    const { x, z, heading, slope } = steepestStreet();
    expect(slope).toBeGreaterThan(0.06);
    const place = (): void => sim.car.place(x, sim.physics.terrain.heightAt(x, z), z, heading);
    place();
    run(1, { handbrake: true });
    const start = { ...carAt() };
    run(5, { handbrake: true });
    expect(Math.hypot(carAt().x - start.x, carAt().z - start.z)).toBeLessThan(0.2);
    run(3, { throttle: 1 });
    expect(carAt().y).toBeGreaterThan(start.y + 0.5);
  });

  it('survives reckless driving without rolling over or going through walls', () => {
    const next = random(3);
    for (let i = 0; i < 120; i++) {
      run(1.5, { throttle: next() < 0.8 ? 1 : -1, steer: Math.round(next() * 2 - 1), handbrake: next() < 0.15 });
      const p = carAt();
      expect(sim.car.upright).toBe(true);
      expect(p.y - sim.physics.terrain.heightAt(p.x, p.z)).toBeLessThan(1.6);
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
