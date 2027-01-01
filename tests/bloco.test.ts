import { Scene } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { LOOK_KEYS, cleanLook } from '../shared/look.ts';
import { SONGS } from '../shared/samba.ts';
import { CALL_KINDS, babble, call } from '../src/audio/voices.ts';
import { hourAt, periodOf, strokesBetween } from '../src/core/dayCycle.ts';
import { cleanPocket } from '../src/core/pocket.ts';
import { keepPictures, makeCode, readCode } from '../src/core/recovery.ts';
import { Crowd } from '../src/render/crowd.ts';
import { photoName } from '../src/ui/photo.ts';
import { BLOCO, WALK, blocoAt, isStreetTaken, middleOf, placeIn, placesOf, untilBloco } from '../src/world/bloco.ts';
import { TRIP, busAt } from '../src/world/busLine.ts';
import { castOf } from '../src/world/cast.ts';
import type { Role } from '../src/world/cast.ts';
import { findSpots } from '../src/world/spots.ts';
import { findWalkways } from '../src/world/walkways.ts';
import { createHarness, insideBuilding, random, tiles } from './harness.ts';
import type { Harness } from './harness.ts';

let sim: Harness['sim'];
beforeAll(async () => {
  ({ sim } = await createHarness());
});
const NIGHT = 1200, DAY = 1800, all = placesOf(6, 14);
const everybody = [all.banner, ...all.players, ...all.dancers];

describe('the bloco', () => {
  it('goes from the Largo to the square every night', () => {
    expect(blocoAt(NIGHT - 1)).toBeNull();
    expect(blocoAt(NIGHT)?.phase).toBe('gather');
    expect(blocoAt(NIGHT + BLOCO.gather + 1)?.phase).toBe('walk');
    expect(blocoAt(NIGHT + BLOCO.gather + WALK + 1)?.phase).toBe('party');
    expect(periodOf(hourAt((NIGHT + BLOCO.gather + WALK + BLOCO.party) * 1000))).toBe('Noite');
    expect(untilBloco(NIGHT - 60)).toBe(60);
    const from = middleOf(NIGHT)!, to = middleOf(NIGHT + BLOCO.gather + WALK + 1)!;
    expect(Math.hypot(from.x + 180, from.z - 192)).toBeLessThan(35);
    expect(Math.hypot(to.x + 338, to.z - 283)).toBeLessThan(25);
    expect(middleOf(NIGHT + DAY)).toEqual(from);
  });

  it('has room on the whole way, and nobody jumps', () => {
    const blocked = new Set<string>(), out = { x: 0, z: 0, heading: 0, speed: 0 };
    for (const place of everybody) {
      let before: { x: number; z: number } | null = null;
      for (let t = NIGHT; placeIn(place, t, out); t += 0.5) {
        expect(insideBuilding(out.x, out.z)).toBeUndefined();
        // On the way to the ring they may pass by a lamp.
        const now = blocoAt(t)!;
        if (!(now.phase === 'party' && now.time < BLOCO.ring) && sim.freeGround(out.x, out.z) === null) blocked.add(`${out.x.toFixed()},${out.z.toFixed()}`);
        if (before) expect(Math.hypot(out.x - before.x, out.z - before.z), `${t}`).toBeLessThan(1.3);
        before = { x: out.x, z: out.z };
      }
    }
    expect([...blocked]).toEqual([]);
  });

  it('never meets the bus', () => {
    for (let t = 0; t < DAY * 5; t += 1) {
      const now = blocoAt(t);
      if (now && now.phase !== 'party') expect(busAt(t)).toBeNull();
    }
    expect(isStreetTaken(0, TRIP)).toBe(false);
    expect(isStreetTaken(NIGHT - 5, NIGHT + 5)).toBe(true);
  });

  it('plays its own march', () => {
    const cast = castOf(findSpots(tiles), findWalkways(tiles, () => 0), () => 0, 0), bloco = cast.filter((r) => r.street);
    expect(bloco).toHaveLength(everybody.length);
    expect(SONGS[bloco.find((r) => r.music)!.music!.song - 1]!.name).toBe('Marcha do Centro');
    expect(bloco.filter((r) => r.gesture.item === 'banner')).toHaveLength(1);
    for (const { look } of bloco) expect(cleanLook(look)).toEqual(look);
  });
});

it('takes people along, and they come back by the same way', () => {
  const still = (x: number): Role => ({ id: -100 - x, look: cleanLook({}), lines: ['oi'], walks: true, gesture: { posture: 'stand', act: 'none', item: 'none' }, at: (_, __, out) => { Object.assign(out, { x, y: 0, z: 0, heading: 0, speed: 0 }); return true; } });
  const crowd = new Crowd(new Scene(), [still(1), still(2), still(3)], () => 0), dt = 1 / 30;
  let t = 0, z = 0;
  const run = (seconds: number, speed: number, plays: boolean): void => {
    for (let i = 0; i < seconds / dt; i++) {
      t += dt;
      z -= speed * dt;
      crowd.update(dt, t, 'Tarde', { x: 0, z }, plays, () => false, 0, 0, plays ? [{ id: -1, x: 0, z, speed }] : []);
    }
  };
  const at = (): number[] => crowd.near(100).map((p) => p.z);
  run(1, 0, true);
  expect(crowd.followers(-1)).toBe(0);
  run(12, 2.5, true);
  expect(crowd.followers(-1)).toBe(3);
  for (const p of at()) expect(Math.abs(p - z)).toBeLessThan(7);
  run(0.1, 0, false);
  expect(crowd.followers(-1)).toBe(0);
  run(40, 0, false);
  for (const p of at()) expect(p).toBeCloseTo(0);
});

describe('the recovery code', () => {
  const look = cleanLook(Object.fromEntries(LOOK_KEYS.map((k) => [k, 1]))), picture = 'data:image/jpeg;base64,AAAA';
  const pocket = cleanPocket({ money: 731, places: ['Catedral'], deliveries: 9, owned: ['hat:beret', 'instrument:cuica'], records: { 'trial:volta': 81.25 }, photos: { cathedral: 'data:image/jpeg;base64,BBBB' }, tiles: ['a', 'b'], hunt: { day: 20_000, found: 2 } });

  it('brings everything back, but not the pictures', async () => {
    const code = await makeCode({ profile: { nick: 'João', look }, pocket }), back = (await readCode(` ${code.slice(0, 40)}\n${code.slice(40)} `, picture))!;
    expect(code).toMatch(/^[\w.-]+$/);
    expect(code.length).toBeLessThan(1200);
    expect(back.profile).toEqual({ nick: 'João', look });
    expect(back.pocket).toEqual({ ...pocket, photos: { cathedral: picture } });
    keepPictures(back.pocket, pocket);
    expect(back.pocket).toEqual(pocket);
  });

  it('refuses anything that is not whole', async () => {
    const code = await makeCode({ profile: { nick: 'Ana', look }, pocket });
    for (const bad of ['', 'oi', code.slice(0, -1), code.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), `${code}.x`, 'TERRA1.0000000.AAAA', 'x'.repeat(30_000)]) expect(await readCode(bad, picture)).toBeNull();
  });
});

describe('sounds of places', () => {
  it('rings at the full hours of the day', () => {
    expect(strokesBetween(9.9, 10)).toBe(1);
    expect(strokesBetween(10, 10.4)).toBe(0);
    expect(strokesBetween(11.99, 12.01)).toBe(9);
    expect(strokesBetween(22.9, 23.1)).toBe(0);
    expect(strokesBetween(23.9, 0.1)).toBe(0);
  });

  it('makes voices without clipping, clicks or a seam', () => {
    const talk = babble(22_050, 4, 6, random(5));
    for (const wave of [talk, ...Array.from({ length: CALL_KINDS }, (_, i) => call(22_050, i, 150, random(i + 1)))]) {
      const peak = wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0), energy = Math.sqrt(wave.reduce((n, v) => n + v * v, 0) / wave.length);
      expect(peak).toBeCloseTo(0.8);
      expect(energy).toBeGreaterThan(0.03);
    }
    expect(Math.abs(talk[0]! - talk.at(-1)!)).toBeLessThan(0.3);
  });
});

it('names a postcard', () => expect(photoName('Catedral', 18, true)).toBe('terra-rasgada-postal-catedral-18h00.jpg'));
