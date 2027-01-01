import { expect, it } from 'vitest';
import { PHONE_MIN, ResolutionScaler } from '../src/render/resolutionScaler.ts';

const run = (s: ResolutionScaler, fps: number, seconds: number): void => {
  for (let i = 0; i < seconds * fps; i++) s.update(1 / fps);
};

it('keeps full resolution at 60 FPS', () => {
  const s = new ResolutionScaler();
  run(s, 60, 60);
  expect(s.scale).toBe(1);
});

it('lowers the resolution when slow, but not without limit', () => {
  const s = new ResolutionScaler();
  run(s, 30, 3);
  expect(s.scale).toBeLessThan(1);
  run(s, 20, 60);
  expect(s.scale).toBe(0.7);
});

it('goes back up when there is time to spare', () => {
  const s = new ResolutionScaler();
  run(s, 30, 10);
  run(s, 60, 120);
  expect(s.scale).toBe(1);
});

it('tries less often after each failed attempt', () => {
  const s = new ResolutionScaler();
  let changes = 0;
  // A computer that only keeps up below 90%.
  for (let i = 0; i < 60 * 300; i++) if (s.update(s.scale > 0.85 ? 1 / 45 : 1 / 60)) changes++;
  expect(changes).toBeLessThan(16);
});

it('ignores long pauses', () => {
  const s = new ResolutionScaler();
  for (let i = 0; i < 400; i++) s.update(i % 40 ? 1 / 60 : 0.1);
  expect(s.scale).toBe(1);
});

it('goes further down on a phone', () => {
  const phone = new ResolutionScaler(PHONE_MIN);
  for (let i = 0; i < 2000; i++) phone.update(1 / 25);
  expect(phone.scale).toBe(PHONE_MIN);
});

it('leaves the resolution alone when the player says so', () => {
  const s = new ResolutionScaler();
  run(s, 20, 10);
  s.reset(false);
  run(s, 20, 30);
  expect(s.scale).toBe(1);
  s.reset(true);
  run(s, 20, 30);
  expect(s.scale).toBe(0.7);
});
