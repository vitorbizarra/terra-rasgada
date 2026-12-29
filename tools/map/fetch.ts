import { existsSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Bounds } from '../../shared/mapFormat.ts';
import type { TerrainGrid } from '../../shared/terrain.ts';
import {
  CACHE_FILE,
  ELEVATION_CACHE_FILE,
  ELEVATION_ENDPOINT,
  FETCH_MARGIN_M,
  FOOTPRINT_CACHE_FILE,
  HEIGHT_CACHE_FILE,
  MAP_BOUNDS,
  ORIGIN,
  OVERPASS_ENDPOINTS,
  SURROUNDINGS,
  TERRAIN,
} from './config.ts';
import { emptyGrid, gridPoints } from './elevation.ts';
import type { ElevationCache } from './elevation.ts';
import { buildQuery, validateResponse } from './osm.ts';
import { fetchRegionalHeights } from './heights.ts';
import { fetchFootprints } from './overture.ts';
import { createProjection } from './projection.ts';

const MAX_ATTEMPTS = 6;
const FIRST_WAIT_MS = 5_000;
const REQUEST_TIMEOUT_MS = 100_000;
/** Limits of the public OpenTopoData server: 100 points per request, one request per second. */
const ELEVATION_BATCH = 100;
const ELEVATION_PAUSE_MS = 1_100;

const HEADERS = { 'User-Agent': 'osm-map-pipeline/0.2' };
const projection = createProjection(ORIGIN);

/** Tries again with growing waits. */
async function retry<T>(label: string, run: (attempt: number) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run(attempt);
    } catch (error) {
      console.error(`${label} falhou: ${error instanceof Error ? error.message : String(error)}`);
      if (attempt >= MAX_ATTEMPTS - 1) throw new Error(`${label}: sem resposta após ${MAX_ATTEMPTS} tentativas`);
      const wait = FIRST_WAIT_MS * 2 ** attempt;
      console.log(`Nova tentativa em ${wait / 1000} s`);
      await sleep(wait);
    }
  }
}

async function save(file: string, text: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
  console.log(`Salvo em ${file} (${(text.length / 1024).toFixed(0)} KB)`);
}

const widen = (b: Bounds, by: number): Bounds => ({ minX: b.minX - by, minZ: b.minZ - by, maxX: b.maxX + by, maxZ: b.maxZ + by });
const area = widen(MAP_BOUNDS, FETCH_MARGIN_M);
const nw = projection.toLatLon({ x: area.minX, z: area.minZ });
const se = projection.toLatLon({ x: area.maxX, z: area.maxZ });
const box = { west: nw.lon, south: se.lat, east: se.lon, north: nw.lat };

async function fetchMap(): Promise<void> {
  const query = buildQuery(box.south, box.west, box.north, box.east);
  const text = await retry('Overpass', async (attempt) => {
    const endpoint = OVERPASS_ENDPOINTS[attempt % OVERPASS_ENDPOINTS.length]!;
    console.log(`Baixando o mapa de ${endpoint}`);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: HEADERS,
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text();
    validateResponse(JSON.parse(body));
    return body;
  });
  await save(CACHE_FILE, text);
}

async function fetchGrid(area: Bounds, step: number): Promise<TerrainGrid> {
  const grid = emptyGrid(area, step);
  const points = gridPoints(grid).map(projection.toLatLon);
  for (let i = 0; i < points.length; i += ELEVATION_BATCH) {
    const batch = points.slice(i, i + ELEVATION_BATCH);
    const locations = batch.map((p) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`).join('|');
    const heights = await retry('Relevo', async () => {
      const res = await fetch(ELEVATION_ENDPOINT, {
        method: 'POST',
        headers: { ...HEADERS, 'Content-Type': 'application/json' },
        body: JSON.stringify({ locations, interpolation: 'cubic' }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { results: { elevation: number | null }[] };
      const values = data.results.map((r) => r.elevation);
      if (values.length !== batch.length || values.some((v) => typeof v !== 'number')) {
        throw new Error('resposta incompleta');
      }
      return values as number[];
    });
    grid.heights.push(...heights);
    await sleep(ELEVATION_PAUSE_MS);
  }
  return grid;
}

async function fetchElevation(): Promise<void> {
  console.log('Baixando o relevo (cerca de um minuto)');
  const cache: ElevationCache = {
    terrain: await fetchGrid(widen(MAP_BOUNDS, TERRAIN.margin), TERRAIN.step),
    surroundings: await fetchGrid(widen({ minX: 0, minZ: 0, maxX: 0, maxZ: 0 }, SURROUNDINGS.half), SURROUNDINGS.step),
  };
  await save(ELEVATION_CACHE_FILE, JSON.stringify(cache));
}

async function fetchBuildings(): Promise<void> {
  console.log('Baixando os prédios do Overture Maps (alguns megabytes)');
  await save(FOOTPRINT_CACHE_FILE, JSON.stringify(await retry('Overture Maps', () => fetchFootprints(box))));
}

async function fetchHeights(): Promise<void> {
  console.log('Baixando as alturas médias do GHSL');
  await save(HEIGHT_CACHE_FILE, JSON.stringify(await retry('GHSL', () => fetchRegionalHeights(box))));
}

const force = process.argv.includes('--force');
const tasks: [string, () => Promise<void>][] = [
  [CACHE_FILE, fetchMap],
  [ELEVATION_CACHE_FILE, fetchElevation],
  [FOOTPRINT_CACHE_FILE, fetchBuildings],
  [HEIGHT_CACHE_FILE, fetchHeights],
];
const results = await Promise.allSettled(
  tasks.map(async ([file, run]) => {
    if (existsSync(file) && !force) console.log(`Cache encontrado em ${file}. Use --force para baixar de novo.`);
    else await run();
  }),
);
for (const r of results) {
  if (r.status === 'rejected') {
    console.error(`${(r.reason as Error).message}. O cache anterior não foi alterado; tente mais tarde.`);
    process.exitCode = 1;
  }
}
