import { afterEach, expect, it, vi } from 'vitest';
import { PRESETS, loadSettings, qualityOf } from '../src/core/settings.ts';
import type { Quality } from '../src/core/settings.ts';

const saved = (value: unknown): void => void vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(value) });
afterEach(() => void vi.unstubAllGlobals());

it('starts with less on a phone', () => {
  saved(null);
  expect(qualityOf(loadSettings().graphics)).toBe('high');
  expect(qualityOf(loadSettings(true).graphics)).toBe('medium');
});

it('keeps what was saved before there were graphics', () => {
  saved({ volume: 0.2, chat: false });
  expect(loadSettings()).toMatchObject({ volume: 0.2, chat: false, graphics: PRESETS.high, autoResolution: true, fps: false });
});

it('ignores choices that do not exist', () => {
  saved({ graphics: { resolution: 'toString', shadows: 'off', detail: 7 } });
  expect(loadSettings().graphics).toEqual({ resolution: 'high', shadows: 'off', detail: 'high' });
});

it('knows its presets, and a mix', () => {
  for (const q of Object.keys(PRESETS) as Quality[]) expect(qualityOf({ ...PRESETS[q] })).toBe(q);
  expect(qualityOf({ ...PRESETS.high, shadows: 'off' })).toBeNull();
});
