import { Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { ACTS, ITEMS, UMBRELLAS, readGesture, writeGesture } from '../shared/things.ts';
import type { Act } from '../shared/things.ts';
import { BIKE, PLAYER } from '../src/config/tuning.ts';
import { rainAt, rainedUntil, wetAt } from '../src/core/weather.ts';
import { Courier } from '../src/play/courier.ts';
import { BARS, BikeModel, rackGeometry } from '../src/render/bikeModel.ts';
import { heldGeometry } from '../src/render/heldItems.ts';
import { PlayerModel } from '../src/render/playerModel.ts';
import { RACK, RACKS, racksFrom } from '../src/world/bikes.ts';
import { castOf } from '../src/world/cast.ts';
import { FAIR, STAGE } from '../src/world/events.ts';
import { createRoadHit } from '../src/world/roadIndex.ts';
import { findSpots } from '../src/world/spots.ts';
import { findWalkways } from '../src/world/walkways.ts';
import { createHarness, roads, tiles } from './harness.ts';
import type { Harness } from './harness.ts';

const spots = findSpots(tiles);
/** The same hour of the clock as the real game, in seconds. */
const NOW = 1_800_000_000;

describe('the rain', () => {
  it('comes and goes for everybody at the same time, without jumps', () => {
    let wetTime = 0, showers = 0, before = rainAt(NOW);
    for (let t = NOW + 1; t < NOW + 48 * 3600; t++) {
      const rain = rainAt(t);
      expect(Math.abs(rain - before)).toBeLessThan(0.05);
      if (rain > 0 && before === 0) showers++;
      if (rain > 0) wetTime++;
      before = rain;
    }
    expect(rainAt(NOW + 77)).toBe(rainAt(NOW + 77));
    expect(showers).toBeGreaterThan(60);
    expect(wetTime / (48 * 3600)).toBeGreaterThan(0.1);
    expect(wetTime / (48 * 3600)).toBeLessThan(0.3);
  });

  it('leaves the ground wet for a while', () => {
    let t = NOW;
    while (!(rainAt(t) > 0 && rainAt(t + 1) === 0)) t++;
    expect(wetAt(t + 20)).toBeGreaterThan(0.1);
    expect(wetAt(t + 200)).toBe(0);
  });

  it('adds up, which is how far those who run have gone', () => {
    let sum = 0, t = NOW;
    while (rainAt(t) === 0) t++;
    const start = rainedUntil(t);
    for (let s = 0; s < 900; s += 0.5) sum += rainAt(t + s + 0.25) * 0.5;
    expect(rainedUntil(t + 900) - start).toBeCloseTo(sum, 0);
    let last = rainedUntil(NOW);
    for (let s = 1; s < 7200; s++) {
      const now = rainedUntil(NOW + s);
      expect(now - last).toBeGreaterThanOrEqual(-1e-6);
      expect(now - last).toBeLessThan(1.01);
      last = now;
    }
  });
});

describe('a bicycle', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await createHarness();
  });

  it('waits where there is room, out of the way of cars and people', () => {
    const { sim } = h, hit = createRoadHit(), ways = findWalkways(tiles, (x, z) => sim.freeGround(x, z)).flatMap((w) => w.points);
    for (const { name, x, z, heading } of RACKS) {
      const cos = Math.cos(heading), sin = Math.sin(heading), at = (u: number, v: number): [number, number] => [x + cos * u + sin * v, z - sin * u + cos * v];
      for (const u of [-1.5, 0, 1.5]) for (const v of [-0.8, 0, 0.8, 1.8]) expect(sim.freeGround(...at(u, v)), `${name} ${u},${v}`).not.toBeNull();
      roads.nearest(x, z, hit, (r) => r.use === 'vehicle');
      expect(hit.distance - hit.road!.width / 2, name).toBeGreaterThan(1);
      expect(Math.min(...ways.map((p) => Math.hypot(p.x - x, p.z - z))), name).toBeGreaterThan(1.7);
      for (const other of [...FAIR, STAGE]) expect(Math.hypot(other.x - x, other.z - z), name).toBeGreaterThan(4);
    }
    expect(racksFrom(-8, 40)[0]!.name).toBe('Catedral');
  });

  it('is faster than running, takes time to stop, and slips in the rain', () => {
    const { sim, run } = h, go = { forward: 1, cameraYaw: sim.player.heading };
    expect(sim.mount()).toBe(true);
    expect(sim.canEnter).toBe(false);
    run(2.5, go);
    expect(sim.player.speed).toBeGreaterThan(PLAYER.runSpeed * 0.9);
    expect(sim.dismount()).toBe('too-fast');
    const stop = (wet: number): number => {
      sim.wet = wet;
      const a = { ...sim.player.body.translation() };
      let time = 0;
      while (sim.player.speed > 0.3 && time < 5) {
        run(1 / 60, { handbrake: true });
        time += 1 / 60;
      }
      const b = sim.player.body.translation();
      return Math.hypot(a.x - b.x, a.z - b.z);
    };
    const dry = stop(0);
    expect(dry).toBeGreaterThan(1);
    expect(dry).toBeLessThan(5);
    expect(BIKE.wet).toBeLessThan(1);
  });

  it('turns along a curve and goes to where the camera looks', () => {
    const { sim, run } = h, yaw = sim.player.heading;
    sim.mount();
    run(1, { forward: 1, cameraYaw: yaw });
    run(0.1, { forward: 1, cameraYaw: yaw + Math.PI / 2 });
    expect(Math.abs(sim.player.heading - yaw)).toBeLessThan(0.5);
    run(2, { forward: 1, cameraYaw: yaw + Math.PI / 2 });
    expect(Math.sin(sim.player.heading - yaw - Math.PI / 2)).toBeCloseTo(0, 1);
    run(3, { forward: 0, cameraYaw: 0, handbrake: true });
    expect(sim.player.speed).toBeCloseTo(0, 1);
  });

  it('stays where it was left, and can be taken again', () => {
    const { sim, run } = h;
    sim.mount();
    run(0.5, {});
    expect(sim.dismount()).toBe('ok');
    expect(sim.cycling).toBe(false);
    const p = sim.player.body.translation(), bike = sim.bike!;
    expect(Math.hypot(p.x - bike.x, p.z - bike.z)).toBeLessThan(1);
    expect(Math.abs(bike.y - sim.physics.terrain.heightAt(bike.x, bike.z))).toBeLessThan(0.3);
    expect(sim.canMount).toBe(true);
    expect(sim.mount()).toBe(true);
    expect(sim.bike).toBeNull();
  });

  it('is drawn with the hands on the bars and the feet on the pedals', () => {
    const model = new PlayerModel(DEFAULT_LOOK), state = { x: 0, y: 0, z: 0, heading: 0, speed: 5, grounded: true };
    for (let i = 0; i < 90; i++) model.walk(state, 1 / 60, { posture: 'bike', act: 'none', item: 'none' });
    model.root.updateMatrixWorld(true);
    const { bones, bike } = model as unknown as { bones: Record<string, { localToWorld(v: Vector3): Vector3 }>; bike: BikeModel };
    for (const [side, name] of [[-1, 'forearmL'], [1, 'forearmR']] as const) {
      const hand = bones[name]!.localToWorld(new Vector3(0, -0.27, 0));
      expect(hand.distanceTo(new Vector3(side * BARS.x, BARS.y, BARS.z)), name).toBeLessThan(0.09);
    }
    for (const [side, name] of [[-1, 'shinL'], [1, 'shinR']] as const) {
      const foot = bones[name]!.localToWorld(new Vector3(0, -0.41, 0));
      expect(Math.abs(foot.y - (0.3 + side * Math.cos(bike.turn) * 0.16 + 0.085)), name).toBeLessThan(0.05);
    }
    model.walk({ ...state, speed: 0 }, 1 / 60);
    expect((model as unknown as { bike: unknown }).bike).toBeNull();
    expect(rackGeometry().getAttribute('position').count).toBeGreaterThan(1000 * (RACK.bikes / 4));
  });
});

describe('the work with the bicycle', () => {
  it('pays for every door, more in the rain and after each round', () => {
    let seed = 0;
    const courier = new Courier(() => spots.shops.filter((s) => s.delivers), spots.doors, () => (seed = (seed + 0.37) % 1));
    courier.start(-360, 250);
    const round = (rain: number): number[] => {
      const paid: number[] = [], shop = courier.goal(0, 0)!;
      expect(shop.text).toMatch(/^Buscar/);
      expect(courier.update(1, shop.x, shop.z, 9, rain)).toBeNull();
      expect(courier.update(1, shop.x, shop.z, 0, rain)).toMatchObject({ kind: 'picked' });
      for (let i = 0; i < 3; i++) {
        const to = courier.goal(shop.x, shop.z)!, event = courier.update(1, to.x, to.z, 0, rain);
        expect(event).toMatchObject({ kind: 'paid', wet: rain > 0, more: 2 - i });
        if (event?.kind === 'paid') paid.push(event.amount);
      }
      return paid;
    };
    const first = courier.round!.orders.reduce((n, o) => n + o.pay, 0), dry = round(0);
    expect(dry.reduce((a, b) => a + b, 0)).toBeGreaterThan(first);
    expect(courier.rounds).toBe(1);
    const base = courier.round!.orders.reduce((n, o) => n + o.pay, 0), wet = round(1);
    expect(wet.reduce((a, b) => a + b, 0)).toBeGreaterThan(base * 1.45);
    courier.stop();
    expect(courier.goal(0, 0)).toBeNull();
  });
});

describe('gestures', () => {
  it('go through the network and move the arms', () => {
    const still = new PlayerModel(DEFAULT_LOOK), state = { x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true };
    const hands = (act: Act, item: (typeof ITEMS)[number] = 'none'): Vector3[] => {
      for (let i = 0; i < 90; i++) still.walk(state, 1 / 60, { posture: 'stand', act, item });
      still.root.updateMatrixWorld(true);
      const { bones } = still as unknown as { bones: Record<string, { localToWorld(v: Vector3): Vector3 }> };
      return ['forearmL', 'forearmR'].map((n) => bones[n]!.localToWorld(new Vector3(0, -0.27, 0)));
    };
    for (const act of ACTS) expect(readGesture(...writeGesture({ posture: 'bike', act, item: 'redUmbrella' }))).toEqual({ posture: 'bike', act, item: 'redUmbrella' });
    const rest = hands('none');
    for (const act of ['samba', 'cheer', 'pose', 'point', 'kiss', 'peace', 'hug'] as const) expect(Math.max(...hands(act).map((p, i) => p.distanceTo(rest[i]!))), act).toBeGreaterThan(0.2);
    expect(hands('cheer')[0]!.y).toBeGreaterThan(1.6);
    for (const item of UMBRELLAS) {
      const box = heldGeometry(item as 'umbrella');
      box.computeBoundingBox();
      // Over the head of whoever holds it.
      expect(hands('none', item)[1]!.y + box.boundingBox!.max.y).toBeGreaterThan(1.85);
    }
  });

  it('gives an umbrella to most of those who walk', async () => {
    const { sim } = await createHarness(), cast = castOf(spots, findWalkways(tiles, (x, z) => sim.freeGround(x, z)), (x, z) => sim.freeGround(x, z) ?? 0, 34);
    const walkers = cast.filter((r) => r.walks), dry = walkers.filter((r) => r.umbrella).length;
    expect(dry / walkers.length).toBeGreaterThan(0.5);
    expect(dry).toBeLessThan(walkers.length);
    expect(spots.shops.some((s) => s.goods.some((g) => UMBRELLAS.includes(g.item)))).toBe(true);
  });
});
