import type { HeightSource, RoadUse } from '../../shared/mapFormat.ts';
import type { Tags } from './osm.ts';

const METRES_PER_LEVEL = 3;
const MAX_HEIGHT = 250;
const METRES_PER_LANE = 3.3;
const MIN_LANES_WIDTH = 4;

/** Parses OSM lengths: "12", "12.5 m", "12,5", "40 ft", "6'2\"". Returns metres. */
export function parseLength(value: string | undefined): number | null {
  if (!value) return null;
  const v = value.trim().replace(',', '.');
  const feet = /^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/i.exec(v);
  if (feet) return positive(Number(feet[1]) * 0.3048 + Number(feet[2] ?? 0) * 0.0254);
  const metres = /^(\d+(?:\.\d+)?)\s*(?:m|metros?|met(?:er|re)s?)?$/i.exec(v);
  return metres ? positive(Number(metres[1])) : null;
}

function positive(n: number): number | null {
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Stable value in [0, 1) for an id. */
export function hash01(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

export function buildingHeight(tags: Tags, id: string): { height: number; source: HeightSource } {
  const height = parseLength(tags['height']);
  if (height !== null && height <= MAX_HEIGHT) return { height, source: 'height' };
  const levels = parseLength(tags['building:levels']);
  if (levels !== null && levels * METRES_PER_LEVEL <= MAX_HEIGHT) {
    return { height: levels * METRES_PER_LEVEL, source: 'levels' };
  }
  // Mostly one and two storey buildings, as in the tagged part of the centre.
  const r = hash01(id);
  const base = r < 0.45 ? 3.4 : r < 0.88 ? 6.2 : 9.2;
  return { height: base + hash01(`${id}#`) * 1.2, source: 'default' };
}

const DEFAULT_WIDTH: Record<string, number> = {
  motorway: 11,
  trunk: 11,
  primary: 10,
  secondary: 9,
  tertiary: 8,
  unclassified: 7,
  residential: 7,
  living_street: 6,
  road: 7,
  busway: 4,
  service: 4,
  pedestrian: 7,
  footway: 2,
  path: 2,
  steps: 2,
  cycleway: 2.5,
};

const PEDESTRIAN_KINDS = new Set(['pedestrian', 'footway', 'path', 'steps', 'cycleway']);

export function roadUse(kind: string): RoadUse | null {
  if (PEDESTRIAN_KINDS.has(kind)) return 'pedestrian';
  return baseKind(kind) in DEFAULT_WIDTH ? 'vehicle' : null;
}

function baseKind(kind: string): string {
  return kind.replace(/_link$/, '');
}

export function roadWidth(tags: Tags): number {
  const width = parseLength(tags['width']);
  if (width !== null && width <= 60) return width;
  const kind = tags['highway'] ?? '';
  const lanes = parseLength(tags['lanes']);
  if (lanes !== null && lanes <= 12 && !PEDESTRIAN_KINDS.has(kind)) {
    return Math.max(MIN_LANES_WIDTH, lanes * METRES_PER_LANE);
  }
  if (kind.endsWith('_link')) return 5;
  return DEFAULT_WIDTH[kind] ?? 6;
}

/** Ways without a sidewalk of their own: alleys, bus lanes and pedestrian ways. */
export function hasSidewalk(kind: string): boolean {
  return roadUse(kind) === 'vehicle' && kind !== 'service' && kind !== 'busway';
}
