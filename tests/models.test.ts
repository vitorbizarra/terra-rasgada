import { Color, Vector3 } from 'three';
import type { SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOK, STYLES, optionsOf, shuffleLook } from '../shared/look.ts';
import type { Look, LookKey } from '../shared/look.ts';
import { CAR } from '../src/config/tuning.ts';
import { CarModel, createCarState } from '../src/render/carModel.ts';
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
      expect(high.y).toBeGreaterThan(1.65);
      expect(high.y).toBeLessThan(2.16);
      expect(high.x - low.x).toBeLessThan(1);
    }
  });

  it('has no skin on top of the hair', () => {
    const skin = new Color(LOOK.skin.colors[0][0]);
    LOOK.hair.choices.forEach(([id], hair) => {
      if (id === 'none') return;
      for (const figure of [0, 1]) {
        const { geometry } = new PlayerModel({ ...DEFAULT_LOOK, hat: 1, hair, figure }).root.children[0] as SkinnedMesh;
        const at = geometry.getAttribute('position'), color = geometry.getAttribute('color');
        const top = { skin: 0, hair: 0 };
        for (let i = 0; i < at.count; i++) {
          if (Math.hypot(at.getX(i), at.getZ(i)) > 0.09) continue;
          const isSkin = Math.abs(color.getX(i) - skin.r) + Math.abs(color.getY(i) - skin.g) + Math.abs(color.getZ(i) - skin.b) < 0.02;
          const part = isSkin ? 'skin' : 'hair';
          top[part] = Math.max(top[part], at.getY(i));
        }
        expect(top.skin, id).toBeGreaterThan(1.7);
        expect(top.hair, id).toBeGreaterThan(top.skin + 0.003);
      }
    });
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

describe('options', () => {
  const picture = (look: Look, key: LookKey): string => {
    const car = key.startsWith('car');
    const root = car ? new CarModel(look).root : new PlayerModel(look).root;
    // Shape and colours, of the wheels and the lights too.
    return root.children.filter((c) => c.visible).map((c) => {
      const g = (c as SkinnedMesh).geometry;
      return ['position', 'color'].map((n) => {
        let sum = 7;
        for (const v of g?.getAttribute(n)?.array ?? []) sum = (sum * 31 + Math.round(v * 5000)) % 1e9;
        return sum;
      }).join();
    }).join('|') + (car ? String(((root.children[1] as SkinnedMesh).material as { opacity: number }).opacity) : '');
  };
  // With everything that has a colour of its own.
  const full: Look = { ...DEFAULT_LOOK, top: 4, neck: 1, backpack: 1, makeup: 3, carDecal: 1, carBody: 1 };
  const drawn = (Object.keys(LOOK) as LookKey[]).filter((k) => k !== 'carHorn' && k !== 'height');

  it.each(drawn)('draws every option of %s in its own way', (key) => {
    const seen = optionsOf(key).map((_, i) => picture({ ...full, ...(key === 'hair' || key === 'hairColor' ? { hat: 1 } : {}), [key]: i }, key));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('builds every style without holes in the numbers', () => {
    for (const { look } of STYLES) {
      for (const root of [new PlayerModel({ ...DEFAULT_LOOK, ...look }).root, new CarModel({ ...DEFAULT_LOOK, ...look }).root]) {
        for (const c of root.children) for (const v of (c as SkinnedMesh).geometry?.getAttribute('position')?.array ?? []) expect(Number.isFinite(v)).toBe(true);
      }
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
    // What goes over the roof is not here: these cars have nothing on it.
    expect(max.y).toBeLessThan(1);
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
});
