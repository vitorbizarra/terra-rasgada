import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AreaRing } from '../../shared/area.ts';
import { parseRecords } from '../../shared/facade.ts';
import type { Manifest } from '../../shared/mapFormat.ts';
import { Terrain } from '../../shared/terrain.ts';
import {
  BEYOND_STREETS,
  CACHE_FILE,
  ELEVATION_CACHE_FILE,
  FOOTPRINT_CACHE_FILE,
  HEIGHT_CACHE_FILE,
  LOW_COVERAGE,
  MAP_BOUNDS,
  ORIGIN,
  ORIGIN_FEATURE_NAME,
  ORIGIN_TOLERANCE_M,
  OUTER_STREETS,
  OUTPUT_DIR,
  RECORDS_FILE,
  SURROUNDINGS,
  TERRAIN,
  TILE_SIZE,
} from './config.ts';
import { convert, distanceToFeature } from './convert.ts';
import type { Report } from './convert.ts';
import { crop, lower, smooth } from './elevation.ts';
import type { ElevationCache } from './elevation.ts';
import { grow, overlap, rectPath, shapeArea, toPath } from './geometry.ts';
import type { RegionalHeights } from './heights.ts';
import type { FootprintCache } from './overture.ts';
import { PLACES } from './places.ts';
import { validateResponse } from './osm.ts';
import { tileFileName } from './tiles.ts';

function printReport(report: Report, manifest: Manifest, bytes: number): void {
  const h = report.heightSources;
  console.log(`\nDados do OSM de ${manifest.dataTimestamp}`);
  console.log(`Prédios do OSM: ${report.buildings} (fora do mapa: ${report.outsideMap}, corrigidos: ${report.repaired})`);
  console.log(`  altura: ${h.height} por height, ${h.levels} por andares, ${h.default} definida à mão, ${h.record} por ficha; ${h.estimated} estimada, com os do Overture`);
  console.log(`Prédios do Overture Maps: ${report.traced}`);
  console.log(`Prédios gerados para preencher lotes vazios: ${report.generated}`);
  console.log(`Fichas usadas: ${report.records.used}`);
  if (report.records.unused.length) console.log(`  sem construção correspondente na área: ${report.records.unused.join(', ')}`);
  const heights = manifest.terrain.heights;
  console.log(`Relevo: ${(Math.max(...heights) - Math.min(...heights)).toFixed(0)} m entre o ponto mais baixo e o mais alto`);
  console.log(`Ruas: ${report.roads} trechos, ${report.unnamedVehicleRoads} de veículos sem nome`);

  const discarded = Object.entries(report.discarded);
  console.log(`Descartados: ${discarded.reduce((n, [, ids]) => n + ids.length, 0)}`);
  for (const [reason, ids] of discarded) console.log(`  ${reason}: ${ids.length} (${ids.slice(0, 12).join(', ')}${ids.length > 12 ? ', …' : ''})`);

  const overlaps = report.roadsThroughBuildings;
  console.log(`Prédios sobre a pista: ${overlaps.length}`);
  for (const o of overlaps.slice(0, 10)) console.log(`  ${o.road} x ${o.building}: ${o.area} m²`);

  console.log('\nÁrea construída real por bloco (norte em cima; * = podem faltar prédios nos dados):');
  for (let row = 0; manifest.tiles.some((t) => t.row === row); row++) {
    const line = manifest.tiles
      .filter((t) => t.row === row)
      .map((t) => {
        const mark = t.buildingCoverage < LOW_COVERAGE ? '*' : ' ';
        return `${(t.buildingCoverage * 100).toFixed(0).padStart(3)}%${mark} (${String(t.buildingCount).padStart(3)})`;
      });
    console.log(`  ${line.join('  ')}`);
  }
  const low = manifest.tiles.filter((t) => t.buildingCoverage < LOW_COVERAGE).length;
  if (low) console.log(`Atenção: ${low} de ${manifest.tiles.length} blocos têm menos de ${LOW_COVERAGE * 100}% de área construída.`);
  const hectares = shapeArea({ outer: toPath(manifest.area.map(([x, z]) => ({ x, z }))), holes: [] }) / 1e4;
  console.log(`\nÁrea do jogo: ${hectares.toFixed(1)} hectares`);
  console.log(`${manifest.tiles.length} blocos em ${OUTPUT_DIR} (${(bytes / 1024).toFixed(0)} KB)`);
}

/** Outer streets with the buildings on their other side, inside the bounds. */
function playableArea(): AreaRing {
  const streets = toPath(OUTER_STREETS.map(([x, z]) => ({ x, z })));
  const inset = 2;
  const { minX, minZ, maxX, maxZ } = MAP_BOUNDS;
  const whole = rectPath({ minX: minX + inset, minZ: minZ + inset, maxX: maxX - inset, maxZ: maxZ - inset });
  const rings = overlap(grow([streets], BEYOND_STREETS), [whole]);
  if (rings.length !== 1) throw new Error('O contorno do mapa precisa ser uma área só. Corrija OUTER_STREETS.');
  return rings[0]!.map((p) => [p.x / 100, p.y / 100]);
}

async function main(): Promise<void> {
  if (![CACHE_FILE, ELEVATION_CACHE_FILE, FOOTPRINT_CACHE_FILE, HEIGHT_CACHE_FILE].every(existsSync)) throw new Error('Cache não encontrado. Rode "npm run map:fetch" primeiro.');
  const osm = validateResponse(JSON.parse(await readFile(CACHE_FILE, 'utf8')));

  const offset = distanceToFeature(osm, ORIGIN_FEATURE_NAME, ORIGIN);
  if (offset === null) throw new Error(`"${ORIGIN_FEATURE_NAME}" não está nos dados.`);
  if (offset > ORIGIN_TOLERANCE_M) {
    throw new Error(`A origem está a ${offset.toFixed(0)} m de "${ORIGIN_FEATURE_NAME}". Corrija ORIGIN.`);
  }
  console.log(`Origem confirmada: a ${offset.toFixed(1)} m do centro de "${ORIGIN_FEATURE_NAME}"`);

  const onlyOsm = process.argv.includes('--only-osm');
  const readCache = async <T>(file: string): Promise<T> => JSON.parse(await readFile(file, 'utf8')) as T;
  const elevation = await readCache<ElevationCache>(ELEVATION_CACHE_FILE);
  const ground = smooth(elevation.terrain, TERRAIN.smoothing);
  const zero = new Terrain(ground).heightAt(0, 0);

  const { margin } = TERRAIN;
  const { minX, minZ, maxX, maxZ } = MAP_BOUNDS;
  const near = crop(ground, { minX: minX - margin, minZ: minZ - margin, maxX: maxX + margin, maxZ: maxZ + margin });
  const area = playableArea();
  const { tiles, manifest, report } = convert(osm, {
    area,
    terrain: lower(near, zero),
    surroundings: lower(smooth(elevation.surroundings, SURROUNDINGS.step), zero),
    ...(onlyOsm ? {} : { footprints: (await readCache<FootprintCache>(FOOTPRINT_CACHE_FILE)).footprints }),
    regionalHeights: await readCache<RegionalHeights>(HEIGHT_CACHE_FILE),
    fillEmptyLots: !onlyOsm && !process.argv.includes('--no-fill'),
    places: PLACES,
    records: parseRecords(await readCache<unknown>(RECORDS_FILE)),
    origin: ORIGIN,
    bounds: MAP_BOUNDS,
    tileSize: TILE_SIZE,
  });

  await mkdir(OUTPUT_DIR, { recursive: true });
  for (const file of await readdir(OUTPUT_DIR)) {
    if (/^tile_\d+_\d+\.json$/.test(file)) await rm(join(OUTPUT_DIR, file));
  }
  let bytes = 0;
  const write = async (file: string, data: unknown): Promise<void> => {
    const text = JSON.stringify(data);
    bytes += text.length;
    await writeFile(join(OUTPUT_DIR, file), text);
  };
  for (const tile of tiles) await write(tileFileName(tile), tile);
  await write('manifest.json', manifest);
  printReport(report, manifest, bytes);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
