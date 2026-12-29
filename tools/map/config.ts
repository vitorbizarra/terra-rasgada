import { fileURLToPath } from 'node:url';
import type { AreaRing } from '../../shared/area.ts';
import type { Bounds } from '../../shared/mapFormat.ts';

const root = new URL('../../', import.meta.url);

/** Centre of Praça Coronel Fernando Prestes. map:build checks it against the data. */
export const ORIGIN = { lat: -23.500224, lon: -47.457806 };
export const ORIGIN_FEATURE_NAME = 'Praça Coronel Fernando Prestes';
export const ORIGIN_TOLERANCE_M = 30;

export const TILE_SIZE = 250;
/** Whole tiles around the area below. The sides have to be multiples of SURROUNDINGS.step. */
export const MAP_BOUNDS: Bounds = { minX: -500, minZ: -250, maxX: 250, maxZ: 500 };

/**
 * Outermost streets of the map, along their middle: the blocks around Praça Frei Baraúna,
 * Largo de São Bento, and Rua de São Bento up to Praça Coronel Fernando Prestes.
 */
export const OUTER_STREETS: AreaRing = [
  // Rua 13 de Maio, Rua Miranda Azevedo and Rua da Penha.
  [-480, 166], [-286, 114], [-330, 46], [-191, -38], [-116, -84],
  // North and east of the main square, and back along Rua de São Bento.
  [-64, -58], [0, -66], [45, -60], [86, -29], [-41, 89], [-93, 116],
  // Rua Santa Clara, Rua Doutor Arthur Martins, Rua Capitão José Dias and Rua Machado de Assis.
  [-36, 230], [-107, 266], [-64, 334], [-177, 416],
  // Rua Voluntários de Sorocaba, Rua Rosalia Speers, Rua Coronel José Loureiro, Rua Cesário Mota and Rua Professor Toledo.
  [-282, 380], [-355, 375], [-432, 366], [-450, 298], [-418, 275],
];
/** The map ends this far beyond them, behind the buildings on the other side. */
export const BEYOND_STREETS = 30;

/** Extra area fetched so that streets do not end before the edge of the map. */
export const FETCH_MARGIN_M = 60;

export const CACHE_FILE = fileURLToPath(new URL('.cache/osm/centro.json', root));
export const ELEVATION_CACHE_FILE = fileURLToPath(new URL('.cache/elevation/centro.json', root));
export const FOOTPRINT_CACHE_FILE = fileURLToPath(new URL('.cache/overture/centro.json', root));
export const HEIGHT_CACHE_FILE = fileURLToPath(new URL('.cache/ghsl/centro.json', root));
/** Records filled in on fichas.html. */
export const RECORDS_FILE = fileURLToPath(new URL('tools/map/facades.json', root));
export const OUTPUT_DIR = fileURLToPath(new URL('public/map/', root));

export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

/** SRTM, public domain, by NASA. */
export const ELEVATION_ENDPOINT = 'https://api.opentopodata.org/v1/srtm30m';
/** A fine grid for the map, with a margin, and a coarse one for the horizon, centred on the origin. */
export const TERRAIN = { step: 25, margin: 75, smoothing: 38 };
export const SURROUNDINGS = { step: 125, half: 2500 };

/** Tiles with a smaller built share than this are reported as possibly incomplete. */
export const LOW_COVERAGE = 0.1;
