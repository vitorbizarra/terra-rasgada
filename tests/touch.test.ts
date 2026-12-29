import { describe, expect, it } from 'vitest';
import { codeOf, isFull, stickAt } from '../src/controls/touch.ts';

describe('touch controls', () => {
  it('reads the thumb', () => {
    expect(stickAt(0, 0)).toEqual({ x: 0, y: 0 });
    // A thumb that rests does not walk.
    expect(stickAt(3, -4)).toEqual({ x: 0, y: 0 });
    const half = stickAt(0, -26);
    expect(half.x).toBeCloseTo(0);
    expect(half.y).toBeGreaterThan(0.3);
    expect(isFull(half)).toBe(false);
    // Far outside of the stick, it is still 1.
    const far = stickAt(300, 400);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
    expect(far.y).toBeLessThan(0);
    expect(isFull(far)).toBe(true);
  });

  it('knows the key of each button', () => {
    expect(['W', 'Espaço', '7', 'Tab', 'Esc'].map(codeOf)).toEqual(['KeyW', 'Space', 'Digit7', 'Tab', 'Esc']);
  });
});
