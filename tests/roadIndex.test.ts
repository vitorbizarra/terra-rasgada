import { describe, expect, it } from 'vitest';
import type { Road, Tile } from '../shared/mapFormat.ts';
import { RoadIndex, createRoadHit } from '../src/world/roadIndex.ts';

const road = (name: string | null, line: Road['line']): Road => ({
  id: name ?? 'x', name, kind: 'residential', use: 'vehicle', width: 7, lanes: 2, oneway: false, line,
});

describe('RoadIndex', () => {
  const index = new RoadIndex();
  index.addTile({
    roads: [road('Leste', [[0, 0, 0], [100, 0, 0]]), road(null, [[0, 0, 10], [100, 0, 10]])],
  } as Partial<Tile> as Tile);
  const hit = createRoadHit();

  it('finds the closest point and the direction of the street', () => {
    expect(index.nearest(40, 3, hit)).toBe(true);
    expect(hit).toMatchObject({ x: 40, z: 0, distance: 3 });
    expect(hit.heading).toBeCloseTo(-Math.PI / 2);
  });

  it('stops at the end of the street', () => {
    index.nearest(103, 4 - 8, hit);
    expect(hit.x).toBe(100);
    expect(hit.distance).toBe(5);
  });

  it('applies the filter', () => {
    index.nearest(40, 9, hit, (r) => r.name !== null);
    expect(hit.road!.name).toBe('Leste');
    expect(index.nearest(40, 9, hit, () => false)).toBe(false);
  });
});
