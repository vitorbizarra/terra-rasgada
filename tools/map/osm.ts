import type { LatLon } from './projection.ts';

export type Tags = Record<string, string>;

export interface OsmMember {
  type: 'node' | 'way' | 'relation';
  ref: number;
  role: string;
  geometry?: (LatLon | null)[];
}

export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  tags?: Tags;
  /** Only on nodes. */
  lat?: number;
  lon?: number;
  geometry?: (LatLon | null)[];
  members?: OsmMember[];
}

export interface OverpassResponse {
  osm3s: { timestamp_osm_base: string };
  remark?: string;
  elements: OsmElement[];
}

export function buildQuery(south: number, west: number, north: number, east: number): string {
  const bbox = [south, west, north, east].map((v) => v.toFixed(6)).join(',');
  const selectors = [
    'way["highway"]',
    'wr["building"]',
    'wr["place"="square"]',
    'wr["leisure"~"^(park|garden|playground|pitch|recreation_ground|sports_centre|stadium)$"]',
    'wr["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|cemetery|flowerbed|basin|reservoir|railway|construction|brownfield|greenfield)$"]',
    'wr["natural"~"^(wood|scrub|grassland|water)$"]',
    'way["waterway"]',
    'way["railway"="rail"]',
    'wr["amenity"~"^(parking|school|university|hospital|bus_station)$"]',
    'node["highway"="traffic_signals"]',
  ];
  return `[out:json][timeout:90][bbox:${bbox}];\n(\n${selectors.map((s) => `  ${s};`).join('\n')}\n);\nout body geom;\n`;
}

/** Overpass can answer 200 with an error in "remark" and partial data. */
export function validateResponse(data: unknown): OverpassResponse {
  const d = data as Partial<OverpassResponse> | null;
  if (!d || !Array.isArray(d.elements) || !d.osm3s) throw new Error('unexpected response shape');
  if (d.remark && /error|timed out|out of memory/i.test(d.remark)) throw new Error(d.remark);
  if (d.elements.length === 0) throw new Error('response has no elements');
  return d as OverpassResponse;
}
