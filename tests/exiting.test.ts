import { beforeEach, describe, expect, it } from 'vitest';
import { createHarness, insideBuilding, random } from './harness.ts';
import type { Harness } from './harness.ts';

let sim: Harness['sim'];
let run: Harness['run'];
let walkToCar: Harness['walkToCar'];
let playerAt: Harness['playerAt'];
beforeEach(async () => {
  ({ sim, run, walkToCar, playerAt } = await createHarness());
});

describe('getting out of the car', () => {
  beforeEach(() => {
    walkToCar();
    run(1, {});
    expect(sim.enter()).toBe(true);
  });

  it('gets out on a free side in every part of the map', () => {
    const next = random(11);
    let blocked = 0;
    for (let i = 0; i < 100; i++) {
      sim.car.place((next() - 0.5) * 960, 0, (next() - 0.5) * 960, next() * 6);
      expect(sim.recover()).toBe(true);
      run(0.2, { handbrake: true });
      // Against the wall, to make it harder.
      run(1, { throttle: 0.6, steer: 1 });
      run(1.5, { handbrake: true });
      const result = sim.exit();
      if (result !== 'ok') {
        blocked++;
        continue;
      }
      run(0.3, {});
      const p = playerAt();
      expect(insideBuilding(p.x, p.z)).toBeUndefined();
      expect(p.y - sim.physics.terrain.heightAt(p.x, p.z)).toBeLessThan(1.3);
      expect(sim.enter()).toBe(true);
    }
    expect(blocked).toBeLessThanOrEqual(2);
  });
});
