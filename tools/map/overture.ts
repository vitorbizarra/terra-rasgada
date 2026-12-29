import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import type { ColumnChunk } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import type { LatLon } from './projection.ts';

/** Outline of a building that OpenStreetMap does not have, traced from aerial images. */
export interface Footprint {
  id: string;
  dataset: string;
  confidence: number | null;
  /** Kind of building in the terms of OpenStreetMap, when known. */
  kind: string | null;
  ring: LatLon[];
}

export interface FootprintCache {
  release: string;
  footprints: Footprint[];
}

export interface Box { west: number; south: number; east: number; north: number }

const CATALOG = 'https://stac.overturemaps.org/';
/** Overture already contains OpenStreetMap, which the pipeline reads by itself. */
const OSM = 'OpenStreetMap';
const PARALLEL = 40;

interface StacItem { bbox: [number, number, number, number]; assets: Record<string, { href: string }> }
interface StacLink { rel: string; href: string }
export interface OvertureRow {
  id: string;
  bbox: { xmin: number; xmax: number; ymin: number; ymax: number };
  geometry: { type: string; coordinates: number[][][] | number[][][][] };
  class: string | null;
  is_underground: boolean | null;
  sources: { dataset: string; confidence: number | null }[] | null;
}

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  return (await res.json()) as T;
}

/** Reads only the parts of the public files that cover the box: a few megabytes of hundreds of gigabytes. */
export async function fetchFootprints(box: Box): Promise<FootprintCache> {
  const { latest: release } = await json<{ latest: string }>(`${CATALOG}catalog.json`);
  const collection = `${CATALOG}${release}/buildings/building/collection.json`;
  const items = (await json<{ links: StacLink[] }>(collection)).links.filter((l) => l.rel === 'item').map((l) => new URL(l.href, collection).href);
  const files: string[] = [];
  for (let i = 0; i < items.length; i += PARALLEL) {
    for (const item of await Promise.all(items.slice(i, i + PARALLEL).map((url) => json<StacItem>(url)))) {
      const [west, south, east, north] = item.bbox;
      const file = Object.values(item.assets).find((a) => a.href.includes('amazonaws.com') && a.href.endsWith('.parquet'));
      if (west <= box.east && east >= box.west && south <= box.north && north >= box.south) {
        if (!file) throw new Error('arquivo de prédios sem endereço público');
        files.push(file.href);
      }
    }
  }
  if (!files.length) throw new Error('nenhum arquivo cobre a área');
  const footprints = (await Promise.all(files.map((url) => readFile(url, box)))).flat();
  if (!footprints.length) throw new Error('resposta sem prédios');
  return { release, footprints: footprints.sort((a, b) => (a.id < b.id ? -1 : 1)) };
}

async function readFile(url: string, box: Box): Promise<Footprint[]> {
  const file = await asyncBufferFromUrl({ url });
  const metadata = await parquetMetadataAsync(file);
  const result: Footprint[] = [];
  let rowStart = 0;
  for (const group of metadata.row_groups) {
    const rowEnd = rowStart + Number(group.num_rows);
    const limit = (name: string, end: 'min' | 'max'): number => {
      const column = group.columns.find((c: ColumnChunk) => c.meta_data?.path_in_schema.join('.') === `bbox.${name}`);
      const s = column?.meta_data?.statistics;
      // Without statistics the group has to be read.
      return Number((end === 'min' ? (s?.min_value ?? s?.min) : (s?.max_value ?? s?.max)) ?? NaN);
    };
    const away = limit('xmin', 'min') > box.east || limit('xmax', 'max') < box.west || limit('ymin', 'min') > box.north || limit('ymax', 'max') < box.south;
    if (!away) {
      const rows = (await parquetReadObjects({
        file, metadata, compressors, rowStart, rowEnd, columns: ['id', 'bbox', 'geometry', 'class', 'is_underground', 'sources'],
      })) as unknown as OvertureRow[];
      for (const row of rows) {
        const b = row.bbox;
        if (b.xmin > box.east || b.xmax < box.west || b.ymin > box.north || b.ymax < box.south) continue;
        result.push(...toFootprints(row));
      }
    }
    rowStart = rowEnd;
  }
  return result;
}

/** One outline for each part. Courtyards are rare in this data and are left out. */
export function toFootprints(row: OvertureRow): Footprint[] {
  const source = row.sources?.[0];
  if (!source || source.dataset === OSM || row.is_underground) return [];
  const { type, coordinates } = row.geometry;
  const polygons = (type === 'Polygon' ? [coordinates] : type === 'MultiPolygon' ? coordinates : []) as number[][][][];
  return polygons.map((rings, i) => ({
    id: `o${row.id.replaceAll('-', '').slice(0, 12)}${i ? `-${i}` : ''}`,
    dataset: source.dataset,
    confidence: source.confidence,
    kind: row.class,
    ring: rings[0]!.slice(0, -1).map(([lon, lat]) => ({ lat: lat!, lon: lon! })),
  }));
}
