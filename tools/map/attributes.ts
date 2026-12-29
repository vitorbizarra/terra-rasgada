import type { HeightSource, RoadUse } from '../../shared/mapFormat.ts';
import type { Tags } from './osm.ts';

const METRES_PER_LEVEL = 3;
const MAX_HEIGHT = 250;
const METRES_PER_LANE = 3.3;
const MIN_LANES_WIDTH = 4;
/** One lane, and room to pass a stopped car. */
const SINGLE_LANE_STREET = 5.5;
/**
 * The `lanes` tag only counts lanes with traffic. Along the kerbs there is also room
 * for parked cars or a shoulder, and more of it on the streets that matter most.
 */
const KERB_ROOM: Record<string, number> = { motorway: 2, trunk: 1.5, primary: 1.5, secondary: 2.6, tertiary: 1.8, unclassified: 1, residential: 1 };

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

/** Width without the room along the kerbs: what a street has at least, however close the buildings are. */
export function narrowestWidth(tags: Tags, lanes: number | null): number {
  const usual = roadWidth(tags, lanes);
  return lanes === null || parseLength(tags['width']) !== null ? usual : Math.min(usual, Math.max(MIN_LANES_WIDTH, lanes * METRES_PER_LANE));
}

/**
 * Uses `width`, then `lanes` plus the room along the kerbs. With two lanes or
 * more, a street is never narrower than the usual one of its type, so that a main
 * street is wider than a side street. `lanes` replaces the tag when it is given.
 */
export function roadWidth(tags: Tags, lanes = parseLength(tags['lanes'])): number {
  const width = parseLength(tags['width']);
  if (width !== null && width <= 60) return width;
  const kind = tags['highway'] ?? '';
  if (lanes !== null && lanes <= 12 && !PEDESTRIAN_KINDS.has(kind)) {
    const room = KERB_ROOM[kind];
    return room === undefined ? Math.max(MIN_LANES_WIDTH, lanes * METRES_PER_LANE) : Math.max(lanes > 1 ? DEFAULT_WIDTH[kind]! : SINGLE_LANE_STREET, lanes * METRES_PER_LANE + room);
  }
  if (kind.endsWith('_link')) return 5;
  return DEFAULT_WIDTH[kind] ?? 6;
}

/**
 * Lanes of each street, from the most common value along it. A street is split into many
 * ways, and one of them with a different or missing tag would make its width jump.
 */
export function usualLanes(ways: { street: string; lanes: number | null; length: number }[]): Map<string, number> {
  const lengths = new Map<string, Map<number, number>>();
  for (const { street, lanes, length } of ways) {
    if (lanes === null) continue;
    const of = lengths.get(street) ?? new Map<number, number>();
    lengths.set(street, of.set(lanes, (of.get(lanes) ?? 0) + length));
  }
  return new Map([...lengths].map(([street, of]) => [street, [...of].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]![0]]));
}

/** Ways without a sidewalk of their own: alleys, bus lanes and pedestrian ways. */
export function hasSidewalk(kind: string): boolean {
  return roadUse(kind) === 'vehicle' && kind !== 'service' && kind !== 'busway';
}

/** Sidewalk widths on each side, seen along the direction of the way. 0 means none. */
export interface Sidewalks {
  left: number;
  right: number;
}

const DEFAULT_SIDEWALK = 2.2;
const SIDEWALK_WIDTH: Record<string, number> = { primary: 2.8, secondary: 2.8, tertiary: 2.5, living_street: 1.8 };

/**
 * Sides come from the `sidewalk` tags. Streets without them get both sides, as is
 * usual in the centre. A sidewalk mapped as a way of its own ("separate") still
 * exists, and it is drawn here because its way is only a thin line.
 */
export function sidewalks(tags: Tags): Sidewalks {
  const kind = tags['highway'] ?? '';
  if (!hasSidewalk(kind)) return { left: 0, right: 0 };
  const usual = SIDEWALK_WIDTH[baseKind(kind)] ?? DEFAULT_SIDEWALK;
  const both = tags['sidewalk:both'];
  const side = (name: 'left' | 'right'): number => {
    const own = tags[`sidewalk:${name}`] ?? both;
    const general = tags['sidewalk'];
    const exists = own ? own !== 'no' && own !== 'none' : !general || !/^(no|none|left|right)$/.test(general) || general === name;
    if (!exists) return 0;
    const width = parseLength(tags[`sidewalk:${name}:width`] ?? tags['sidewalk:both:width'] ?? tags['sidewalk:width']);
    return width !== null && width <= 12 ? width : usual;
  };
  return { left: side('left'), right: side('right') };
}
