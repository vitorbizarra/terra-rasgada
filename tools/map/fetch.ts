import { existsSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CACHE_FILE, FETCH_MARGIN_M, MAP_BOUNDS, ORIGIN, OVERPASS_ENDPOINTS } from './config.ts';
import { buildQuery, validateResponse } from './osm.ts';
import { createProjection } from './projection.ts';

const MAX_ATTEMPTS = 6;
const FIRST_WAIT_MS = 5_000;
const REQUEST_TIMEOUT_MS = 100_000;

async function request(endpoint: string, query: string): Promise<string> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'User-Agent': 'osm-map-pipeline/0.1' },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  validateResponse(JSON.parse(text));
  return text;
}

async function main(): Promise<void> {
  if (existsSync(CACHE_FILE) && !process.argv.includes('--force')) {
    console.log(`Cache encontrado em ${CACHE_FILE}. Use --force para baixar de novo.`);
    return;
  }

  const { toLatLon } = createProjection(ORIGIN);
  const nw = toLatLon({ x: MAP_BOUNDS.minX - FETCH_MARGIN_M, z: MAP_BOUNDS.minZ - FETCH_MARGIN_M });
  const se = toLatLon({ x: MAP_BOUNDS.maxX + FETCH_MARGIN_M, z: MAP_BOUNDS.maxZ + FETCH_MARGIN_M });
  const query = buildQuery(se.lat, nw.lon, nw.lat, se.lon);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const endpoint = OVERPASS_ENDPOINTS[attempt % OVERPASS_ENDPOINTS.length]!;
    try {
      console.log(`Baixando de ${endpoint} (tentativa ${attempt + 1} de ${MAX_ATTEMPTS})`);
      const text = await request(endpoint, query);
      await mkdir(dirname(CACHE_FILE), { recursive: true });
      await writeFile(`${CACHE_FILE}.tmp`, text);
      await rename(`${CACHE_FILE}.tmp`, CACHE_FILE);
      console.log(`Salvo em ${CACHE_FILE} (${(text.length / 1024).toFixed(0)} KB)`);
      return;
    } catch (error) {
      console.error(`Falhou: ${error instanceof Error ? error.message : String(error)}`);
      if (attempt < MAX_ATTEMPTS - 1) {
        const wait = FIRST_WAIT_MS * 2 ** attempt;
        console.log(`Nova tentativa em ${wait / 1000} s`);
        await sleep(wait);
      }
    }
  }
  console.error('A Overpass não respondeu. Nenhum dado foi alterado; tente mais tarde.');
  process.exitCode = 1;
}

await main();
