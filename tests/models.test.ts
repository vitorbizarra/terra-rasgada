import { Color, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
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

/** Where the boot starts, in the cars that have one. */
const BOOT: Record<string, number> = { sedan: 1.36, classic: 1.46, coupe: 1.66 };

/** First thing that a ray meets in a car, from either side of its faces. */
function carRays(look: Look): (from: number[], to: number[], glass?: boolean) => { point: Vector3; wheel: boolean } | undefined {
  const car = new CarModel(look);
  // Low on its springs, where the wheels come up the most.
  car.update({ ...createCarState(), wheels: [-0.15, -0.15, -0.15, -0.15] }, 0);
  car.root.updateMatrixWorld(true);
  const both = new MeshBasicMaterial({ side: DoubleSide });
  const parts = (car.root.children as Mesh[]).filter((m) => m.visible).map((m) => {
    const part = new Mesh(m.geometry, both);
    part.matrixAutoUpdate = false;
    part.matrixWorld.copy(m.matrixWorld);
    return { part, wheel: Math.abs(m.position.x) > 0.5, glass: (m.material as MeshBasicMaterial).transparent };
  });
  return (from, to, glass = true) => {
    const ray = new Raycaster(new Vector3(...from), new Vector3(...to));
    const hit = ray.intersectObjects(parts.filter((p) => glass || !p.glass).map((p) => p.part), false)[0];
    return hit && { point: hit.point, wheel: parts.find((p) => p.part === hit.object)!.wheel };
  };
}

describe('car', () => {
  const bodies = LOOK.carBody.choices.map((_, carBody): Look => ({ ...DEFAULT_LOOK, carBody }));

  it('closes the sides of every cabin that has a roof', () => {
    for (const look of bodies) {
      const id = LOOK.carBody.choices[look.carBody]![0];
      if (id === 'convertible' || id === 'jeep') continue;
      const first = carRays(look);
      let points = 0;
      for (let y = 0.4; y < 0.72; y += 0.08) for (let z = -1; z < 1.9; z += 0.1) {
        // Only under the roof or a window.
        if (!first([0, y, z], [0, 1, 0]) || !first([0, y, z], [0, -1, 0])) continue;
        points++;
        expect(first([3, y, z], [-1, 0, 0])?.point.x ?? -9, `${id} y ${y.toFixed(2)} z ${z.toFixed(1)}`).toBeGreaterThan(0.45);
      }
      expect(points, id).toBeGreaterThan(20);
    }
  });

  it('keeps the boxes over the wheels under the body', () => {
    for (const look of bodies) {
      const id = LOOK.carBody.choices[look.carBody]![0], behind = BOOT[id];
      if (!behind) continue;
      const first = carRays(look);
      // The body goes down smoothly behind the cabin. A box that comes out makes a step.
      for (let x = 0.6; x < 0.75; x += 0.02) for (let z = behind; z < 1.84; z += 0.02) {
        const [a, b] = [first([x, 2, z], [0, -1, 0]), first([x, 2, z + 0.02], [0, -1, 0])];
        expect(Math.abs(a!.point.y - b!.point.y), `${id} x ${x.toFixed(2)} z ${z.toFixed(2)}`).toBeLessThan(0.03);
      }
    }
  });

  it('shows no wheel inside the cabin', () => {
    const offroad = LOOK.carWheels.choices.findIndex(([id]) => id === 'offroad');
    for (const look of bodies) for (const carWheels of [0, offroad]) {
      const first = carRays({ ...look, carWheels }), id = LOOK.carBody.choices[look.carBody]![0];
      for (let x = -0.72; x < 0.73; x += 0.04) for (let z = -0.9; z < 1.75; z += 0.05) expect(first([x, 0.6, z], [0, -1, 0], false)?.wheel ?? false, `${id} x ${x.toFixed(2)} z ${z.toFixed(2)}`).toBe(false);
    }
  });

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
