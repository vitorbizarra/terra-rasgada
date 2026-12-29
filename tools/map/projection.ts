export interface LatLon {
  lat: number;
  lon: number;
}

export interface PlanePoint {
  x: number;
  z: number;
}

const RAD = Math.PI / 180;

/**
 * Metres per degree on the WGS84 ellipsoid. Over an area of a few kilometres
 * this flat approximation is off by centimetres.
 */
function metresPerDegree(lat: number): { lat: number; lon: number } {
  const p = lat * RAD;
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p),
    lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p) + 0.118 * Math.cos(5 * p),
  };
}

export interface Projection {
  toPlane(p: LatLon): PlanePoint;
  toLatLon(p: PlanePoint): LatLon;
}

export function createProjection(origin: LatLon): Projection {
  const scale = metresPerDegree(origin.lat);
  return {
    toPlane: (p) => ({
      x: (p.lon - origin.lon) * scale.lon,
      z: (origin.lat - p.lat) * scale.lat,
    }),
    toLatLon: (p) => ({
      lat: origin.lat - p.z / scale.lat,
      lon: origin.lon + p.x / scale.lon,
    }),
  };
}

/** The only source of terrain height. Relief can be added here later. */
export function elevationAt(_x: number, _z: number): number {
  return 0;
}
