import type { OsmElement, OverpassResponse, Tags } from '../tools/map/osm.ts';
import { createProjection } from '../tools/map/projection.ts';
import type { LatLon } from '../tools/map/projection.ts';

export const ORIGIN = { lat: -23.5, lon: -47.45 };
export const projection = createProjection(ORIGIN);

type XZ = [x: number, z: number];
export const latLon = (points: XZ[]): LatLon[] => points.map(([x, z]) => projection.toLatLon({ x, z }));

export const square = (x: number, z: number, size: number): XZ[] => [
  [x, z],
  [x + size, z],
  [x + size, z + size],
  [x, z + size],
  [x, z],
];

let nextId = 1;
export const way = (points: XZ[], tags: Tags, id = nextId++): OsmElement => ({
  type: 'way',
  id,
  tags,
  geometry: latLon(points),
});

/** Every map needs one clear street for the starting point. */
export const street = (): OsmElement =>
  way([[-90, 5], [90, 5]], { highway: 'residential', name: 'Rua Teste' });

export const response = (...elements: OsmElement[]): OverpassResponse => ({
  osm3s: { timestamp_osm_base: '2026-01-01T00:00:00Z' },
  elements: [street(), ...elements],
});

const flat = { minX: -200, minZ: -200, step: 200, cols: 3, rows: 3, heights: Array<number>(9).fill(0) };

export const options = {
  origin: ORIGIN,
  bounds: { minX: -100, minZ: -100, maxX: 100, maxZ: 100 },
  tileSize: 100,
  terrain: flat,
  surroundings: flat,
  fillEmptyLots: false,
};
