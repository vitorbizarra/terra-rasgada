import { beforeEach, describe, expect, it } from 'vitest';
import { CAR, PLAYER } from '../src/config/tuning.ts';
import { FIXED_STEP } from '../src/core/loop.ts';
import { createHarness, insideBuilding, manifest, random } from './harness.ts';
import type { Harness } from './harness.ts';

let sim: Harness['sim'];
let run: Harness['run'];
let walkToCar: Harness['walkToCar'];
let playerAt: Harness['playerAt'];
beforeEach(async () => {
  ({ sim, run, walkToCar, playerAt } = await createHarness());
});

const groundAt = (p: { x: number; z: number }): number => sim.physics.terrain.heightAt(p.x, p.z);

describe('on foot', () => {
  it('starts on the ground, out of buildings and close to the car', () => {
    run(1, {});
    expect(playerAt().y - groundAt(playerAt())).toBeCloseTo(PLAYER.halfHeight + PLAYER.radius, 1);
    expect(insideBuilding(playerAt().x, playerAt().z)).toBeUndefined();
    const car = sim.car.body.translation();
    expect(Math.hypot(playerAt().x - car.x, playerAt().z - car.z)).toBeLessThan(8);
    walkToCar();
    run(0.5, {});
    expect(sim.canEnter).toBe(true);
  });

  it('walks, runs and jumps', () => {
    run(1, { forward: 1, cameraYaw: manifest.spawn.player.heading });
    expect(sim.player.speed).toBeCloseTo(PLAYER.walkSpeed, 0);
    run(1, { forward: 1, run: true, cameraYaw: manifest.spawn.player.heading });
    expect(sim.player.speed).toBeCloseTo(PLAYER.runSpeed, 0);
    run(0.5, {});
    const height = (): number => playerAt().y - groundAt(playerAt());
    const standing = height();
    run(FIXED_STEP, { jump: true });
    run(0.3, {});
    expect(height()).toBeGreaterThan(standing + 0.6);
    run(1, {});
    expect(height()).toBeCloseTo(standing, 1);
  });

  it('does not slide down a slope while standing', () => {
    run(1, {});
    const { x, z } = playerAt();
    run(5, {});
    expect(Math.hypot(playerAt().x - x, playerAt().z - z)).toBeLessThan(0.05);
  });

  it('stands on the roof of the car', () => {
    run(1, {});
    const { x, y, z } = sim.car.body.translation();
    const roof = y + CAR.cabin.y + CAR.cabin.halfHeight;
    const heading = sim.car.heading;
    sim.player.place(x + Math.sin(heading) * CAR.cabin.z, roof + 0.5, z + Math.cos(heading) * CAR.cabin.z, 0);
    run(1.5, {});
    // The car stands on a slope, so the roof is not level.
    expect(Math.abs(playerAt().y - PLAYER.halfHeight - PLAYER.radius - roof)).toBeLessThan(0.15);
  });

  it('never enters a building or leaves the map', () => {
    const next = random(7);
    for (let i = 0; i < 150; i++) {
      run(1.2, { forward: 1, run: true, jump: next() < 0.3, cameraYaw: next() * Math.PI * 2 });
      const p = playerAt();
      expect(insideBuilding(p.x, p.z)).toBeUndefined();
      expect(sim.physics.isInside(p.x, p.z, 0)).toBe(true);
    }
  });
});
