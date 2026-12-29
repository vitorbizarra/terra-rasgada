import { MAP_FORMAT_VERSION, SURFACE_KINDS } from '../../shared/mapFormat.ts';
import type {
  Bounds,
  Building,
  HeightSource,
  Manifest,
  Road,
  SpawnPoint,
  SurfaceKind,
  Tile,
  TileInfo,
} from '../../shared/mapFormat.ts';
import { buildingHeight, hasSidewalk, parseLength, roadUse, roadWidth } from './attributes.ts';
import {
  bufferLine,
  centroid,
  cleanRings,
  clipLine,
  clipToBounds,
  overlapArea,
  readOutline,
  shapeArea,
  shapePaths,
  subtract,
  toPath,
  toPolygon,
  toVec3,
  unite,
} from './geometry.ts';
import type { Path, Paths, Shape } from './geometry.ts';
import type { OsmElement, OverpassResponse, Tags } from './osm.ts';
import { createProjection, elevationAt } from './projection.ts';
import type { LatLon, PlanePoint, Projection } from './projection.ts';
import { contains, createTileCells, tileFileName } from './tiles.ts';

const MIN_BUILDING_AREA = 2;
const SIDEWALK_WIDTH = 2.2;
const CANOPY_THICKNESS = 0.4;
const STREAM_WIDTH: Record<string, number> = { river: 12, canal: 6, stream: 3, drain: 1.5, ditch: 1.5 };
/** Overlaps smaller than this come from the default street widths and are harmless. */
const MIN_REPORTED_OVERLAP = 5;

export interface ConvertOptions {
  origin: LatLon;
  bounds: Bounds;
  tileSize: number;
}

export interface Report {
  buildings: number;
  heightSources: Record<HeightSource, number>;
  repaired: number;
  /** Reason to ids of the elements that were dropped. */
  discarded: Record<string, string[]>;
  outsideMap: number;
  roads: number;
  unnamedVehicleRoads: number;
  roadsThroughBuildings: { road: string; building: string; area: number }[];
}

export interface ConvertResult {
  tiles: Tile[];
  manifest: Manifest;
  report: Report;
}

interface BuildingShape {
  data: Building;
  shape: Shape;
  centre: PlanePoint;
}

interface RoadShape {
  id: string;
  name: string | null;
  kind: string;
  width: number;
  use: 'vehicle' | 'pedestrian';
  line: Path;
  area: Paths;
}

const elementId = (el: OsmElement): string => `${el.type[0]}${el.id}`;

const isUnderground = (t: Tags): boolean =>
  (t['tunnel'] !== undefined && t['tunnel'] !== 'no' && t['tunnel'] !== 'building_passage') ||
  t['location'] === 'underground' ||
  Number(t['layer'] ?? 0) < 0;

export function convert(osm: OverpassResponse, options: ConvertOptions): ConvertResult {
  const projection = createProjection(options.origin);
  const report: Report = {
    buildings: 0,
    heightSources: { height: 0, levels: 0, default: 0 },
    repaired: 0,
    discarded: {},
    outsideMap: 0,
    roads: 0,
    unnamedVehicleRoads: 0,
    roadsThroughBuildings: [],
  };

  const buildings = readBuildings(osm.elements, projection, options.bounds, report);
  const roads = readRoads(osm.elements, projection, report);
  const layers = buildLayers(osm.elements, roads, projection, report);
  findOverlaps(roads, buildings, report);

  const cells = createTileCells(options.bounds, options.tileSize);
  const tiles: Tile[] = [];
  const infos: TileInfo[] = [];
  for (const cell of cells) {
    const own = buildings.filter((b) => contains(cell.bounds, b.centre));
    const surfaces = {} as Tile['surfaces'];
    for (const kind of SURFACE_KINDS) {
      surfaces[kind] = clipToBounds(layers[kind], cell.bounds).map(toPolygon);
    }
    tiles.push({
      version: MAP_FORMAT_VERSION,
      col: cell.col,
      row: cell.row,
      bounds: cell.bounds,
      buildings: own.map((b) => b.data),
      roads: roads.flatMap((r) =>
        clipLine(r.line, cell.bounds)
          .filter((line) => line.length >= 2)
          .map((line): Road => ({
            id: r.id,
            name: r.name,
            kind: r.kind,
            use: r.use,
            width: r.width,
            line: toVec3(line),
          })),
      ),
      surfaces,
    });
    const built = own.reduce((sum, b) => sum + shapeArea(b.shape), 0);
    infos.push({
      file: tileFileName(cell),
      col: cell.col,
      row: cell.row,
      bounds: cell.bounds,
      buildingCount: own.length,
      buildingCoverage: Number((built / options.tileSize ** 2).toFixed(3)),
    });
  }

  return {
    tiles,
    report,
    manifest: {
      version: MAP_FORMAT_VERSION,
      origin: options.origin,
      tileSize: options.tileSize,
      bounds: options.bounds,
      dataTimestamp: osm.osm3s.timestamp_osm_base,
      attribution: '© colaboradores do OpenStreetMap',
      license: 'ODbL-1.0',
      spawn: findSpawn(roads, buildings),
      tiles: infos,
    },
  };
}

function discard(report: Report, reason: string, el: OsmElement): void {
  (report.discarded[reason] ??= []).push(elementId(el));
}

function readBuildings(
  elements: OsmElement[],
  projection: Projection,
  bounds: Bounds,
  report: Report,
): BuildingShape[] {
  const candidates = elements.filter((el) => {
    const t = el.tags;
    return t?.['building'] && t['building'] !== 'no' && !isUnderground(t);
  });
  // An outer way that repeats the tags of its multipolygon would be built twice.
  const usedAsOuter = new Set<number>();
  for (const el of candidates) {
    if (el.type !== 'relation') continue;
    for (const id of readOutline(el, projection)?.wayIds ?? []) usedAsOuter.add(id);
  }

  const result: BuildingShape[] = [];
  for (const el of candidates) {
    if (el.type === 'way' && usedAsOuter.has(el.id)) continue;
    const outline = readOutline(el, projection);
    if (!outline) {
      discard(report, 'contorno aberto ou incompleto', el);
      continue;
    }
    const shapes = cleanRings(outline.outers, outline.inners, MIN_BUILDING_AREA);
    if (!shapes.length) {
      discard(report, 'área nula ou menor que 2 m²', el);
      continue;
    }
    if (shapes.length !== outline.outers.length) report.repaired++;

    const tags = el.tags!;
    const id = elementId(el);
    const { height, source } = buildingHeight(tags, id);
    const canopy = tags['building'] === 'roof' || tags['building'] === 'carport';
    const minHeight = canopy ? height - CANOPY_THICKNESS : (parseLength(tags['min_height']) ?? 0);
    const base = Math.min(Math.max(0, minHeight), height - 0.3);

    shapes.forEach((shape, i) => {
      const centre = centroid(shape);
      if (!contains(bounds, centre)) {
        report.outsideMap++;
        return;
      }
      report.buildings++;
      report.heightSources[source]++;
      result.push({
        shape,
        centre,
        data: {
          id: i === 0 ? id : `${id}-${i}`,
          base: round(base),
          height: round(height),
          heightSource: source,
          ...toPolygon(shape),
        },
      });
    });
  }
  return result;
}

const round = (n: number): number => Math.round(n * 100) / 100;

function readRoads(elements: OsmElement[], projection: Projection, report: Report): RoadShape[] {
  const roads: RoadShape[] = [];
  for (const el of elements) {
    const tags = el.tags;
    const kind = tags?.['highway'];
    if (el.type !== 'way' || !tags || !kind || tags['area'] === 'yes' || isUnderground(tags)) continue;
    const use = roadUse(kind);
    if (!use) continue;
    const points = (el.geometry ?? []).filter((p): p is LatLon => p !== null);
    const line = toPath(points.map(projection.toPlane)).filter(
      (p, i, all) => i === 0 || p.x !== all[i - 1]!.x || p.y !== all[i - 1]!.y,
    );
    if (line.length < 2) {
      discard(report, 'rua com menos de dois pontos', el);
      continue;
    }
    const width = roadWidth(tags);
    const name = tags['name'] ?? null;
    report.roads++;
    if (!name && use === 'vehicle') report.unnamedVehicleRoads++;
    roads.push({ id: elementId(el), name, kind, use, width, line, area: bufferLine(line, width) });
  }
  return roads;
}

/** Splits the ground into surfaces that do not overlap, from highest to lowest priority. */
function buildLayers(
  elements: OsmElement[],
  roads: RoadShape[],
  projection: Projection,
  report: Report,
): Record<SurfaceKind, Paths> {
  const water: Paths = [];
  const vegetation: Paths = [];
  const squares: Paths = [];
  const parks: Paths = [];

  for (const el of elements) {
    const t = el.tags;
    if (!t || t['building'] || isUnderground(t)) continue;
    if (t['waterway'] && el.type === 'way') {
      const width = parseLength(t['width']) ?? STREAM_WIDTH[t['waterway']];
      const points = (el.geometry ?? []).filter((p): p is LatLon => p !== null);
      if (width && points.length >= 2) {
        water.push(...bufferLine(toPath(points.map(projection.toPlane)), width));
      }
      continue;
    }
    const target = areaTarget(t, { water, vegetation, squares, parks });
    if (!target) continue;
    const outline = readOutline(el, projection);
    const shapes = outline ? cleanRings(outline.outers, outline.inners, 1) : [];
    if (!shapes.length) {
      discard(report, 'área (praça, verde ou água) sem contorno válido', el);
      continue;
    }
    target.push(...shapePaths(shapes));
  }

  const areaOf = (keep: (r: RoadShape) => boolean): Paths => roads.filter(keep).flatMap((r) => r.area);
  const kerbs = roads
    .filter((r) => hasSidewalk(r.kind))
    .flatMap((r) => bufferLine(r.line, r.width + 2 * SIDEWALK_WIDTH));

  let taken: Paths = [];
  const claim = (paths: Paths): Paths => {
    const free = subtract(unite(paths), taken);
    taken = unite([...taken, ...free]);
    return free;
  };
  const road = claim(areaOf((r) => r.use === 'vehicle'));
  const sidewalk = claim([...kerbs, ...areaOf((r) => r.use === 'pedestrian' && r.kind !== 'pedestrian')]);
  const promenade = claim(areaOf((r) => r.kind === 'pedestrian'));
  const waterArea = claim(water);
  const vegetationArea = claim(vegetation);
  const squareArea = claim(squares);
  const parkArea = claim(parks);
  const everything = toPath([
    { x: -1e4, z: -1e4 },
    { x: 1e4, z: -1e4 },
    { x: 1e4, z: 1e4 },
    { x: -1e4, z: 1e4 },
  ]);
  return {
    road,
    sidewalk,
    plaza: unite([...promenade, ...squareArea]),
    water: waterArea,
    green: unite([...vegetationArea, ...parkArea]),
    earth: subtract([everything], taken),
  };
}

function areaTarget(
  t: Tags,
  to: { water: Paths; vegetation: Paths; squares: Paths; parks: Paths },
): Paths | null {
  if (t['natural'] === 'water' || t['landuse'] === 'basin' || t['landuse'] === 'reservoir') return to.water;
  if (t['highway']) return t['area'] === 'yes' ? to.squares : null;
  // Most squares in the centre are tagged as parks, but they are mainly paved.
  if (t['place'] === 'square' || /^(praça|largo)\b/i.test(t['name'] ?? '')) return to.squares;
  if (t['natural'] || t['landuse']) return to.vegetation;
  return t['leisure'] ? to.parks : null;
}

function findOverlaps(roads: RoadShape[], buildings: BuildingShape[], report: Report): void {
  const boxes = buildings.map((b) => box(b.shape.outer));
  for (const r of roads) {
    if (r.use !== 'vehicle') continue;
    const rb = box(r.area.flat());
    buildings.forEach((b, i) => {
      const bb = boxes[i]!;
      if (b.data.base > 0 || bb.x0 > rb.x1 || bb.x1 < rb.x0 || bb.y0 > rb.y1 || bb.y1 < rb.y0) return;
      const area = overlapArea(r.area, shapePaths([b.shape]));
      if (area >= MIN_REPORTED_OVERLAP) {
        report.roadsThroughBuildings.push({
          road: `${r.name ?? 'sem nome'} (${r.id})`,
          building: b.data.id,
          area: Math.round(area),
        });
      }
    });
  }
  report.roadsThroughBuildings.sort((a, b) => b.area - a.area);
}

function box(path: Path): { x0: number; y0: number; x1: number; y1: number } {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of path) {
    b.x0 = Math.min(b.x0, p.x);
    b.y0 = Math.min(b.y0, p.y);
    b.x1 = Math.max(b.x1, p.x);
    b.y1 = Math.max(b.y1, p.y);
  }
  return b;
}

/** Car at the kerb of the closest clear street to the origin, player on the sidewalk beside it. */
function findSpawn(roads: RoadShape[], buildings: BuildingShape[]): Manifest['spawn'] {
  let best: { distance: number; spawn: Manifest['spawn'] } | null = null;
  const solid = shapePaths(buildings.map((b) => b.shape));
  for (const r of roads) {
    if (!hasSidewalk(r.kind) || r.width < 6) continue;
    for (let i = 1; i < r.line.length; i++) {
      const a = r.line[i - 1]!;
      const b = r.line[i]!;
      const length = Math.hypot(b.x - a.x, b.y - a.y) / 100;
      if (length < 14) continue;
      const mid = { x: (a.x + b.x) / 200, z: (a.y + b.y) / 200 };
      const distance = Math.hypot(mid.x, mid.z);
      if (best && best.distance <= distance) continue;
      const dx = (b.x - a.x) / 100 / length;
      const dz = (b.y - a.y) / 100 / length;
      // Right-hand side of the direction of travel.
      const at = (side: number): PlanePoint => ({ x: mid.x - dz * side, z: mid.z + dx * side });
      const car = at(r.width / 2 - 1.3);
      const player = at(r.width / 2 + 1.1);
      const clearance = bufferLine(toPath([car, player]), 1.6);
      if (overlapArea(clearance, solid) > 0) continue;
      const heading = Math.round(Math.atan2(-dx, -dz) * 1000) / 1000;
      const point = (p: PlanePoint): SpawnPoint => ({
        position: [round(p.x), elevationAt(p.x, p.z), round(p.z)],
        heading,
      });
      best = { distance, spawn: { player: point(player), car: point(car) } };
    }
  }
  if (!best) throw new Error('No clear street found for the starting point');
  return best.spawn;
}

/** Distance in metres from the origin to the named feature, or null if it is missing. */
export function distanceToFeature(osm: OverpassResponse, name: string, origin: LatLon): number | null {
  const el = osm.elements.find((e) => e.tags?.['name'] === name && readOutline(e, createProjection(origin)));
  if (!el) return null;
  const outline = readOutline(el, createProjection(origin))!;
  const c = centroid({ outer: outline.outers[0]!, holes: [] });
  return Math.hypot(c.x, c.z);
}

