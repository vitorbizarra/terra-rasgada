import { fileURLToPath } from 'node:url';
import type { Bounds } from '../../shared/mapFormat.ts';

const root = new URL('../../', import.meta.url);

/** Centre of Praça Coronel Fernando Prestes. map:build checks it against the data. */
export const ORIGIN = { lat: -23.500224, lon: -47.457806 };
export const ORIGIN_FEATURE_NAME = 'Praça Coronel Fernando Prestes';
export const ORIGIN_TOLERANCE_M = 30;

export const TILE_SIZE = 250;
/** Whole tiles around the origin. To the east it goes further, to reach the Sorocaba river. */
export const MAP_BOUNDS: Bounds = { minX: -500, minZ: -500, maxX: 750, maxZ: 500 };

/** Extra area fetched so that streets do not end before the edge of the map. */
export const FETCH_MARGIN_M = 60;

export const CACHE_FILE = fileURLToPath(new URL('.cache/osm/centro.json', root));
export const ELEVATION_CACHE_FILE = fileURLToPath(new URL('.cache/elevation/centro.json', root));
export const FOOTPRINT_CACHE_FILE = fileURLToPath(new URL('.cache/overture/centro.json', root));
export const HEIGHT_CACHE_FILE = fileURLToPath(new URL('.cache/ghsl/centro.json', root));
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
