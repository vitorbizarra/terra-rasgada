import { Color } from 'three';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { PERIOD_LENGTH, clockText, hourAt, periodOf } from '../src/core/dayCycle.ts';
import { buildBuildings } from '../src/render/buildingGeometry.ts';
import { CarModel, createCarState } from '../src/render/carModel.ts';
import { createDaylight, daylightAt } from '../src/render/daylight.ts';
import { lampsOf, updateNight } from '../src/render/nightLight.ts';
import { BULB, SKY } from '../src/render/palette.ts';
import { PROP_MODELS } from '../src/render/propModels.ts';
import { DEFAULT_LOOK } from '../shared/look.ts';
import { tiles } from './harness.ts';

const MINUTE = 60_000;

/** Centres of the vertices with the colour of the bulbs, each one near its lamp. */
function bulbs(geometry: BufferGeometry): [number, number, number][] {
  const at = geometry.getAttribute('position'), color = geometry.getAttribute('color'), c = new Color(BULB);
  const found: [number, number, number][] = [];
  for (let i = 0; i < at.count; i++) {
    if (Math.abs(color.getX(i) - c.r) + Math.abs(color.getY(i) - c.g) + Math.abs(color.getZ(i) - c.b) < 0.012) found.push([at.getX(i), at.getY(i), at.getZ(i)]);
  }
  return found;
}

describe('day cycle', () => {
  it('spends ten minutes in each part of the day, always in the same order', () => {
    const seen: string[] = [];
    for (let m = 0; m < 30; m += 0.5) seen.push(periodOf(hourAt(m * MINUTE)));
    expect(PERIOD_LENGTH).toBe(10 * MINUTE);
    expect(seen).toEqual([...Array<string>(20).fill('Manhã'), ...Array<string>(20).fill('Tarde'), ...Array<string>(20).fill('Noite')]);
    // A date of today, and one before 1970.
    for (const t of [1_798_600_000_000, -12345]) {
      expect(hourAt(t)).toBeGreaterThanOrEqual(0);
      expect(hourAt(t)).toBeLessThan(24);
      expect(hourAt(t + 30 * MINUTE)).toBeCloseTo(hourAt(t), 5);
    }
  });

  it('writes the hour', () => {
    expect([0, 5, 8.5, 15.8, 23.99].map(clockText)).toEqual(['00:00', '05:00', '08:30', '15:40', '23:50']);
  });

  it('changes the light without jumps', () => {
    const last = daylightAt(0, createDaylight()), now = createDaylight();
    for (let h = 1 / 60; h <= 24.0001; h += 1 / 60) {
      daylightAt(Math.min(24, h), now);
      for (const c of ['light', 'above', 'below', 'top', 'horizon', 'glow', 'cloud'] as const) {
        // The colour of a light that is off does not matter.
        if (c === 'light' && now.strength < 0.12) continue;
        expect(Math.abs(now[c].r - last[c].r) + Math.abs(now[c].g - last[c].g) + Math.abs(now[c].b - last[c].b), `${c} at ${h}`).toBeLessThan(0.05);
      }
      for (const n of ['strength', 'ambient', 'night', 'stars'] as const) expect(Math.abs(now[n] - last[n]), `${n} at ${h}`).toBeLessThan(0.08);
      // The shadows may only turn around when nothing gives light.
      if (now.source.distanceTo(last.source) > 0.05) expect(now.strength, `shadows at ${h}`).toBeLessThan(0.05);
      expect(now.source.y).toBeGreaterThan(0.1);
      daylightAt(Math.min(24, h), last);
    }
  });

  it('has the sun by day, and lamps and stars by night', () => {
    const light = createDaylight();
    expect(daylightAt(15.8, light)).toMatchObject({ night: 0, stars: 0 });
    expect(light.horizon.getHex()).toBe(SKY.horizon.getHex());
    expect(daylightAt(8.5, light).sun.x).toBeGreaterThan(0.5);
    expect(daylightAt(17, light).sun.x).toBeLessThan(-0.5);
    expect(daylightAt(22, light)).toMatchObject({ night: 1, stars: 1 });
    expect(light.sun.y).toBeLessThan(0);
    expect(light.moon.y).toBeGreaterThan(0.5);
  });
});

describe('lights of the night', () => {
  const lamps = lampsOf(tiles);
  const nearest = ([x, y, z]: [number, number, number]): number => Math.min(...lamps.map((l) => Math.hypot(l.x - x, l.y - y, l.z - z)));

  it('has the light of each post where its bulb is', () => {
    expect(lamps.length).toBeGreaterThan(100);
    let posts = 0;
    for (const kind of ['pole', 'transformerPole', 'lamp', 'twinLamp'] as const) {
      const local = bulbs(PROP_MODELS[kind]());
      expect(local.length, kind).toBeGreaterThan(0);
      for (const [x, y, z, heading, scale] of tiles.flatMap((t) => t.props[kind])) {
        posts++;
        for (const [bx, by, bz] of local) {
          const at: [number, number, number] = [x + (bx * Math.cos(heading) + bz * Math.sin(heading)) * scale, y + by * scale, z + (bz * Math.cos(heading) - bx * Math.sin(heading)) * scale];
          expect(nearest(at), `${kind} at ${x}, ${z}`).toBeLessThan(0.6);
        }
      }
    }
    expect(posts).toBeGreaterThan(90);
  });

  it('gives the colour of the bulbs only to what has a lamp nearby', () => {
    let count = 0;
    for (const tile of tiles) for (const geometry of buildBuildings(tile).geometries) for (const p of bulbs(geometry)) {
      count++;
      expect(nearest(p), p.map((v) => v.toFixed(1)).join(', ')).toBeLessThan(9);
    }
    expect(count).toBeGreaterThan(0);
  });

  it('turns on the lights of a car only at night and with a driver', () => {
    const car = new CarModel(DEFAULT_LOOK), state = createCarState();
    const lit = (night: number, driven: boolean): boolean => {
      updateNight(night, state.position);
      const before = car.root.children.filter((c) => c.visible).length;
      car.update({ ...state, driven }, 0);
      const after = car.root.children.filter((c) => c.visible).length;
      car.update({ ...state, driven: false }, 0);
      return after > before;
    };
    expect([lit(1, true), lit(1, false), lit(0, true)]).toEqual([true, false, false]);
    updateNight(0, state.position);
  });
});
