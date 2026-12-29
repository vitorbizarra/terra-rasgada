import { Vector3 } from 'three';
import type { SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOK, shuffleLook } from '../shared/look.ts';
import type { Look } from '../shared/look.ts';
import { CAR } from '../src/config/tuning.ts';
import { CarModel, PARKED_BODIES, createCarState, createParkedCar } from '../src/render/carModel.ts';
import { PlayerModel } from '../src/render/playerModel.ts';
import type { WalkState } from '../src/render/playerModel.ts';
import { random } from './harness.ts';

/** Box around the character as it is posed. */
function extent(model: PlayerModel) {
  model.root.updateMatrixWorld(true);
  const mesh = model.root.children[0] as SkinnedMesh;
  const low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate(), p = new Vector3();
  for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
    mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
    low.min(p);
    high.max(p);
  }
  return { low, high };
}
const state = (change: Partial<WalkState> = {}): WalkState => ({ x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true, ...change });

describe('character', () => {
  it('has the size of a person whatever the look', () => {
    const next = random(5);
    for (let i = 0; i < 60; i++) {
      const model = new PlayerModel(shuffleLook(DEFAULT_LOOK, 'character', next));
      model.walk(state(), 1 / 60);
      const { low, high } = extent(model);
      expect(low.y).toBeGreaterThan(-0.03);
      expect(high.y).toBeGreaterThan(1.74);
      expect(high.y).toBeLessThan(2.05);
      expect(high.x - low.x).toBeLessThan(0.95);
    }
  });

  it.each([1, 3.2, 7.5])('keeps a foot near the ground at %s m/s', (speed) => {
    const model = new PlayerModel(DEFAULT_LOOK);
    for (let i = 0; i < 60; i++) model.walk(state({ speed }), 1 / 60);
    for (let i = 0; i < 40; i++) {
      model.walk(state({ speed }), 1 / 60);
      const { low } = extent(model);
      expect(low.y).toBeGreaterThan(-0.09);
      expect(low.y).toBeLessThan(0.14);
    }
  });
});

describe('car', () => {
  const bodies = LOOK.carBody.choices.map((_, carBody): Look => ({ ...DEFAULT_LOOK, carBody }));

  it.each(bodies)('has the size of the collider', (look) => {
    const box = (new CarModel(look).root.children[0] as SkinnedMesh).geometry;
    box.computeBoundingBox();
    const { min, max } = box.boundingBox!;
    expect(Math.max(-min.z, max.z)).toBeLessThan(CAR.halfLength + 0.06);
    // The mirrors stick out.
    expect(max.x).toBeLessThan(CAR.halfWidth + 0.15);
    expect(max.y).toBeLessThan(0.9);
  });

  it.each(bodies)('has room for the driver', (look) => {
    const car = new CarModel(look), driver = new PlayerModel({ ...DEFAULT_LOOK, hat: 1 });
    car.update(createCarState(), 0);
    car.root.add(driver.root);
    driver.sit(0);
    const { low, high } = extent(driver);
    expect(high.y).toBeLessThan(0.8);
    expect(low.y).toBeGreaterThan(-0.42);
    expect(low.x).toBeGreaterThan(-CAR.halfWidth + 0.08);
    expect(low.z).toBeGreaterThan(-0.95);
  });

  it('is simple when it is parked', () => {
    for (const body of PARKED_BODIES) expect(createParkedCar(body).index!.count / 3).toBeLessThanOrEqual(350);
  });
});
