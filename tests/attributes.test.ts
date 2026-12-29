import { describe, expect, it } from 'vitest';
import { buildingHeight, hasSidewalk, parseLength, roadUse, roadWidth, sidewalks } from '../tools/map/attributes.ts';

describe('parseLength', () => {
  it.each([
    ['12', 12],
    ['12.5 m', 12.5],
    ['12,5', 12.5],
    ['10 ft', 3.048],
    ['6\'2"', 1.8796],
  ])('reads %s', (text, metres) => expect(parseLength(text)).toBeCloseTo(metres));

  it.each([undefined, '', 'alto', '-3', '0', '3;4'])('rejects %s', (text) =>
    expect(parseLength(text)).toBeNull(),
  );
});

describe('buildingHeight', () => {
  it('prefers height over levels', () => {
    expect(buildingHeight({ height: '14', 'building:levels': '2' }, 'w1')).toEqual({ height: 14, source: 'height' });
  });

  it('uses 3 m per level when height is missing or invalid', () => {
    expect(buildingHeight({ 'building:levels': '4' }, 'w1')).toEqual({ height: 12, source: 'levels' });
    expect(buildingHeight({ height: '?', 'building:levels': '4' }, 'w1').height).toBe(12);
  });

  it('falls back to a plausible value that depends only on the id', () => {
    const heights = Array.from({ length: 200 }, (_, i) => buildingHeight({}, `w${i}`));
    expect(heights).toEqual(Array.from({ length: 200 }, (_, i) => buildingHeight({}, `w${i}`)));
    for (const h of heights) {
      expect(h.source).toBe('default');
      expect(h.height).toBeGreaterThanOrEqual(3);
      expect(h.height).toBeLessThanOrEqual(11);
    }
    expect(new Set(heights.map((h) => h.height)).size).toBeGreaterThan(100);
  });
});

describe('roadWidth', () => {
  it('prefers width, then lanes, then the default of the type', () => {
    expect(roadWidth({ highway: 'primary', width: '15', lanes: '2' })).toBe(15);
    expect(roadWidth({ highway: 'primary', lanes: '3' })).toBeCloseTo(9.9);
    expect(roadWidth({ highway: 'primary' })).toBe(10);
    expect(roadWidth({ highway: 'residential' })).toBe(7);
  });

  it('keeps single lane streets drivable', () => {
    expect(roadWidth({ highway: 'residential', lanes: '1' })).toBe(4);
  });
});

describe('road classes', () => {
  it('separates vehicles, pedestrians and what is not a street', () => {
    expect(roadUse('primary_link')).toBe('vehicle');
    expect(roadUse('pedestrian')).toBe('pedestrian');
    expect(roadUse('proposed')).toBeNull();
    expect(hasSidewalk('residential')).toBe(true);
    expect(hasSidewalk('footway')).toBe(false);
  });
});

describe('sidewalks', () => {
  it('follows the side in the tags', () => {
    expect(sidewalks({ highway: 'residential', sidewalk: 'both' })).toEqual({ left: 2.2, right: 2.2 });
    expect(sidewalks({ highway: 'residential', sidewalk: 'right' })).toEqual({ left: 0, right: 2.2 });
    expect(sidewalks({ highway: 'residential', sidewalk: 'left' })).toEqual({ left: 2.2, right: 0 });
    expect(sidewalks({ highway: 'residential', sidewalk: 'no' })).toEqual({ left: 0, right: 0 });
    expect(sidewalks({ highway: 'residential', 'sidewalk:left': 'no' })).toEqual({ left: 0, right: 2.2 });
  });

  it('keeps sidewalks that are mapped as a way of their own', () => {
    expect(sidewalks({ highway: 'residential', 'sidewalk:right': 'separate' })).toEqual({ left: 2.2, right: 2.2 });
  });

  it('is wider on main streets and uses a tagged width', () => {
    expect(sidewalks({ highway: 'secondary' }).left).toBeGreaterThan(sidewalks({ highway: 'residential' }).left);
    expect(sidewalks({ highway: 'residential', 'sidewalk:both:width': '3.5' })).toEqual({ left: 3.5, right: 3.5 });
  });

  it('is missing on ways without one', () => {
    expect(sidewalks({ highway: 'service' })).toEqual({ left: 0, right: 0 });
  });
});
