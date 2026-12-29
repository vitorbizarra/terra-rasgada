import { fromUrl } from 'geotiff';
import { hash01 } from './attributes.ts';
import type { Box } from './overture.ts';
import type { LatLon } from './projection.ts';

/*
 * Heights of buildings without a measure. GHSL gives the average height of the
 * buildings in squares of about 90 m. Here it is about twice the heights known to
 * OpenStreetMap, so it is not used as a height: it tells where the tall part of
 * the centre is.
 */

/** Average height of buildings in metres, row by row from the north-west corner. */
export interface RegionalHeights {
  west: number;
  north: number;
  /** Size of a cell in degrees. */
  step: number;
  cols: number;
  rows: number;
  values: number[];
}

const GHSL = 'https://jrc-ghsl.s3.amazonaws.com/ghs-built-h-anbh/r2023a/4326/3asec/2018/GHS_BUILT_H_ANBH_E2018_GLOBE_R2023A_4326_3ss_V1_0.tif';

export async function fetchRegionalHeights(box: Box): Promise<RegionalHeights> {
  const image = await (await fromUrl(GHSL)).getImage();
  const [west, north] = image.getOrigin() as [number, number];
  const step = image.getResolution()[0]!;
  const x0 = Math.floor((box.west - west) / step) - 1, x1 = Math.ceil((box.east - west) / step) + 1;
  const y0 = Math.floor((north - box.north) / step) - 1, y1 = Math.ceil((north - box.south) / step) + 1;
  const [values] = (await image.readRasters({ window: [x0, y0, x1, y1] })) as unknown as [ArrayLike<number>];
  const heights = Array.from(values, (v) => Math.round(v * 10) / 10);
  const cols = x1 - x0, rows = y1 - y0;
  if (heights.length !== cols * rows || heights.some((v) => !(v >= 0 && v < 200))) throw new Error('resposta incompleta');
  return { west: west + x0 * step, north: north - y0 * step, step, cols, rows, values: heights };
}

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** From 0 on the low outskirts to 1 in the tallest part, without steps between the cells. */
export function tallness(grid: RegionalHeights, p: LatLon): number {
  const gx = clamp((p.lon - grid.west) / grid.step - 0.5, 0, grid.cols - 1.001);
  const gy = clamp((grid.north - p.lat) / grid.step - 0.5, 0, grid.rows - 1.001);
  const i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j;
  const at = (a: number, b: number): number => grid.values[(j + b) * grid.cols + i + a]!;
  const height = mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
  const t = clamp((height - LOW) / (HIGH - LOW), 0, 1);
  return t * t * (3 - 2 * t);
}
const LOW = 11.5;
const HIGH = 22;

export interface KnownHeight { x: number; z: number; height: number }

const NEAR = 45;
/** How much the region counts, as a number of neighbours at no distance. */
const REGION_WEIGHT = 1.5;

/** Usual height around a point: the neighbours that were measured, and the region where there are none. */
export function usualHeight(x: number, z: number, tall: number, known: readonly KnownHeight[]): number {
  let sum = mix(4.6, 9, tall) * REGION_WEIGHT;
  let weight = REGION_WEIGHT;
  for (const k of known) {
    const d2 = (k.x - x) ** 2 + (k.z - z) ** 2;
    if (d2 > (NEAR * 3) ** 2) continue;
    const w = Math.exp(-d2 / (2 * NEAR ** 2));
    // One tower does not make its neighbours tall.
    sum += w * Math.min(k.height, 15);
    weight += w;
  }
  return sum / weight;
}

const FLOOR = 3;

/** Plausible height for an outline, always the same for the same building. */
export function estimateHeight(id: string, area: number, perimeter: number, tall: number, usual: number): number {
  const r = hash01(`height/${id}`), q = hash01(`floors/${id}`);
  const round = (h: number): number => Math.round(h * 100) / 100;
  if (area < 30) return round(2.7 + r * 0.6);
  /** Side of the square with the same proportion of walls: long and narrow buildings are never towers. */
  const side = (4 * area) / perimeter;
  let floors: number;
  if (area > 350) {
    if (side > 14 && q < 0.35 * tall) floors = 4 + Math.floor(r * 10 * tall);
    else return round(4.8 + r * 3 + (q < tall * 0.6 ? FLOOR : 0));
  } else if (side > 10 && q < 0.18 * tall) {
    floors = 4 + Math.floor(r * 8 * tall);
  } else {
    const upper = clamp((usual - 3) / 6.5, 0.12, 0.75);
    floors = r > upper ? 1 : r < upper * tall * 0.35 ? 3 : 2;
  }
  return round(floors * FLOOR + 0.3 + q * 0.8);
}
