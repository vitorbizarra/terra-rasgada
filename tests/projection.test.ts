import { describe, expect, it } from 'vitest';
import { ORIGIN, projection } from './fixtures.ts';

describe('projection', () => {
  it('puts the origin at zero', () => {
    const p = projection.toPlane(ORIGIN);
    expect(p.x).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(0);
  });

  it('points X east and Z south', () => {
    expect(projection.toPlane({ lat: ORIGIN.lat, lon: ORIGIN.lon + 0.001 }).x).toBeGreaterThan(0);
    expect(projection.toPlane({ lat: ORIGIN.lat - 0.001, lon: ORIGIN.lon }).z).toBeGreaterThan(0);
  });

  it('matches WGS84 distances at this latitude', () => {
    const p = projection.toPlane({ lat: ORIGIN.lat - 0.01, lon: ORIGIN.lon + 0.01 });
    expect(p.z).toBeCloseTo(1107.5, 0);
    expect(p.x).toBeCloseTo(1021.4, 0);
  });

  it('round-trips', () => {
    const back = projection.toPlane(projection.toLatLon({ x: 432.1, z: -321.5 }));
    expect(back.x).toBeCloseTo(432.1, 6);
    expect(back.z).toBeCloseTo(-321.5, 6);
  });
});
