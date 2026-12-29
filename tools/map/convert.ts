import { areaOfBounds, insideArea } from '../../shared/area.ts';
import type { AreaRing } from '../../shared/area.ts';
import type { FacadeRecord, FacadeRecords } from '../../shared/facade.ts';
import { MAP_FORMAT_VERSION, PROP_KINDS, SURFACE_KINDS } from '../../shared/mapFormat.ts';
import type {
  Bounds,
  Building,
  Crosswalk,
  HeightSource,
  Landmark,
  Manifest,
  Paving,
  Road,
  SpawnPoint,
  SurfaceKind,
  Tile,
  TileInfo,
} from '../../shared/mapFormat.ts';
import { Terrain } from '../../shared/terrain.ts';
import type { TerrainGrid } from '../../shared/terrain.ts';
import { buildingHeight, hash01, hasSidewalk, narrowestWidth, parseLength, roadUse, roadWidth, sidewalks, usualLanes } from './attributes.ts';
import {
  bufferLine,
  bufferSides,
  centroid,
  circle,
  cleanRings,
  clipLine,
  clipLineToRing,
  clipToBounds,
  grow,
  overlap,
  overlapArea,
  rectPath,
  readOutline,
  roundCorners,
  shapeArea,
  shapePaths,
  subtract,
  toPath,
  toPolygon,
  toVec3,
  unite,
} from './geometry.ts';
import type { Path, Paths, Shape } from './geometry.ts';
import { fitFootprints } from './footprints.ts';
import { estimateHeight, tallness, usualHeight } from './heights.ts';
import type { RegionalHeights } from './heights.ts';
import { fillLots, isCommercial } from './lots.ts';
import type { OsmElement, OverpassResponse, Tags } from './osm.ts';
import type { Footprint } from './overture.ts';
import { createProjection } from './projection.ts';
import type { LatLon, PlanePoint, Projection } from './projection.ts';
import { pick } from './random.ts';
import type { ChosenSpawn, PlacedLandmark, PlacedPaving, PlacedPoint, Places, Ring } from './placing.ts';
import { placeProps } from './props.ts';
import { Raster } from './raster.ts';
import { levelBanks } from './river.ts';
import { crosswalkArea, findCrosswalks, findJunctions, fitBetweenBuildings, placeSigns, round } from './streets.ts';
import type { RoadShape } from './streets.ts';
import { contains, createTileCells, tileFileName } from './tiles.ts';
import { COMMON_TRADES, buildingUse, tradeOf } from './uses.ts';

const MIN_BUILDING_AREA = 2;
const CANOPY_THICKNESS = 0.4;
const EVERYTHING = rectPath({ minX: -1e4, minZ: -1e4, maxX: 1e4, maxZ: 1e4 });
const STREAM_WIDTH: Record<string, number> = { river: 12, canal: 6, stream: 3, drain: 1.5, ditch: 1.5 };
/** Share of a building that has to be inside the area. The edge of the map passes behind the others. */
const MIN_INSIDE = 0.3;
/** Overlaps smaller than this come from the default street widths and are harmless. */
const MIN_REPORTED_OVERLAP = 5;

export interface ConvertOptions {
  origin: LatLon;
  bounds: Bounds;
  /** Playable part of the bounds. Without it, all of them. */
  area?: AreaRing;
  tileSize: number;
  /** Heights relative to the origin. */
  terrain: TerrainGrid;
  surroundings: TerrainGrid;
  /** Outlines of buildings that OpenStreetMap does not have. */
  footprints?: readonly Footprint[];
  /** Average heights of the region, for the buildings without a measure. */
  regionalHeights?: RegionalHeights;
  /** Fill the lots that stay empty with buildings that are in no data. */
  fillEmptyLots: boolean;
  /** Real places detailed by hand. */
  places?: Places;
  /** What is known about each building, by id. */
  records?: FacadeRecords;
}

export interface Report {
  buildings: number;
  heightSources: Record<HeightSource, number>;
  repaired: number;
  /** Reason to ids of the elements that were dropped. */
  discarded: Record<string, string[]>;
  /** Buildings that come from Overture Maps. */
  traced: number;
  generated: number;
  /** Records filled in by hand, and the ids of those that match no building. */
  records: { used: number; unused: string[] };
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
  tags: Tags;
}

const NO_PLACES: Places = {
  buildings: {}, streets: {}, extraBuildings: [], greenSquares: [], plazas: [], sidewalks: [], greens: [], bare: [], woods: [], designed: [], props: [], landmarks: [], paving: [],
};

/** All rings go the same way round, or overlapping ones would cancel each other. */
function ringOf(ring: Ring): Path {
  const path = toPath(ring.map(([x, z]) => ({ x, z })));
  return ringArea(path) < 0 ? path.reverse() : path;
}

const ringArea = (path: Path): number => path.reduce((sum, p, i) => sum + p.x * path[(i + 1) % path.length]!.y - path[(i + 1) % path.length]!.x * p.y, 0);

const joined = (rings: readonly Ring[]): Paths => unite(rings.map(ringOf));

const elementId = (el: OsmElement): string => `${el.type[0]}${el.id}`;

const isUnderground = (t: Tags): boolean =>
  (t['tunnel'] !== undefined && t['tunnel'] !== 'no' && t['tunnel'] !== 'building_passage') ||
  t['location'] === 'underground' ||
  Number(t['layer'] ?? 0) < 0;

export function convert(osm: OverpassResponse, options: ConvertOptions): ConvertResult {
  const projection = createProjection(options.origin);
  const report: Report = {
    buildings: 0,
    heightSources: { height: 0, levels: 0, record: 0, estimated: 0, default: 0 },
    repaired: 0,
    discarded: {},
    traced: 0,
    generated: 0,
    records: { used: 0, unused: [] },
    outsideMap: 0,
    roads: 0,
    unnamedVehicleRoads: 0,
    roadsThroughBuildings: [],
  };

  const ground = levelBanks(options.terrain, readRiver(osm.elements, projection));
  const terrain = new Terrain(ground);
  const { bounds, area = areaOfBounds(options.bounds) } = options;
  const edge = ringOf(area);
  const places = options.places ?? NO_PLACES;
  const buildings = readBuildings(osm.elements, projection, options, terrain, report);
  const real = new Raster({ minX: bounds.minX - 10, minZ: bounds.minZ - 10, maxX: bounds.maxX + 10, maxZ: bounds.maxZ + 10 });
  for (const b of buildings) if (b.data.base === 0) real.fill(shapePaths([b.shape]));
  const roads = fitBetweenBuildings(readRoads(osm.elements, projection, report, places.streets), real, (x, z) => contains(bounds, { x, z }));
  for (const extra of options.fillEmptyLots ? places.extraBuildings : []) {
    const shape = { outer: ringOf(extra.ring), holes: [] };
    buildings.push({
      shape,
      centre: centroid(shape),
      tags: {},
      data: {
        id: extra.id, level: extra.floorAt ? round(terrain.heightAt(...extra.floorAt)) : levelOf(shape, terrain), base: 0, height: extra.height, heightSource: 'default',
        use: extra.use, look: extra.look, fronts: [], generated: true, ...toPolygon(shape, terrain),
      },
    });
  }
  const records = options.records ?? {};
  // Drawn by hand: they come first, so that traced and invented buildings give way.
  for (const [id, record] of Object.entries(records)) {
    if (id.startsWith('m') && record.kind !== 'empty') buildings.push(...recordedBuilding(id, record, terrain));
  }
  const layers = buildLayers(osm.elements, roads, projection, places, buildings, report);
  trimBuildings(buildings, layers.road, terrain);
  const around = { minX: bounds.minX - 10, minZ: bounds.minZ - 10, maxX: bounds.maxX + 10, maxZ: bounds.maxZ + 10 };
  const rasterOf = (...groups: Paths[]): Raster => {
    const raster = new Raster(around);
    for (const paths of groups) raster.fill(paths);
    return raster;
  };
  const drop = (reason: string, id: string): void => void (report.discarded[reason] ??= []).push(id);
  if (options.footprints?.length) {
    const occupied = unite([
      ...layers.road, ...layers.sidewalk, ...layers.plaza, ...layers.river, ...layers.water, ...joined(places.designed),
      ...grow(buildings.flatMap((b) => shapePaths([b.shape])), 0.1),
    ]);
    for (const { footprint, shape } of fitFootprints(options.footprints, occupied, bounds, projection, drop)) {
      buildings.push({
        shape,
        centre: centroid(shape),
        tags: footprint.kind ? { building: footprint.kind } : {},
        data: { id: footprint.id, level: levelOf(shape, terrain), base: 0, height: 4, heightSource: 'default', use: 'house', fronts: [], traced: true, ...toPolygon(shape, terrain) },
      });
    }
  }
  const { regionalHeights } = options;
  const tall = (p: PlanePoint): number => (regionalHeights ? tallness(regionalHeights, projection.toLatLon(p)) : 0);
  if (regionalHeights) estimateHeights(buildings, places, tall);

  const open = rasterOf(layers.road, layers.sidewalk, layers.plaza);
  const built = new Raster(around);
  for (const b of buildings) built.fill(shapePaths([b.shape]));

  if (options.fillEmptyLots) {
    const taken = rasterOf(layers.road, layers.sidewalk, layers.plaza, layers.river, layers.water, layers.green, joined(places.bare));
    for (const b of buildings) taken.fill(unite(grow(shapePaths([b.shape]), 0.3)));
    for (const paths of readKeepFree(osm.elements, projection)) taken.fill(paths);
    // Invented lots that got a record keep the outline they had then, and the others make room.
    const fixed = Object.entries(records).filter(([id, r]) => id.startsWith('g') && r.ring);
    const reserved = joined(fixed.map(([, r]) => r.ring!));
    for (const [id, record] of fixed) {
      if (record.kind === 'empty') continue;
      const shapes = recordedBuilding(id, record, terrain);
      for (const { shape } of shapes) built.fill([shape.outer]);
      buildings.push(...shapes);
    }
    for (const lot of fillLots(roads, taken, (p) => contains(bounds, p), tall)) {
      // The front wall of a yard goes with its house.
      const owner = records[lot.id.replace(/w$/, '')];
      if (records[lot.id] || (owner && owner.kind !== 'house') || overlapArea([lot.ring], reserved) > 1) continue;
      const shape = { outer: lot.ring, holes: [] };
      const centre = centroid(shape);
      if (!contains(bounds, centre)) continue;
      built.fill([lot.ring]);
      buildings.push({
        shape,
        centre,
        tags: {},
        data: {
          id: lot.id,
          level: levelOf(shape, terrain),
          base: 0,
          height: lot.height,
          heightSource: 'default',
          use: lot.use,
          ...(lot.trade ? { trade: lot.trade } : {}),
          fronts: [],
          generated: true,
          ...toPolygon(shape, terrain),
        },
      });
    }
  }
  for (const b of buildings) {
    const record = b.data.look ? undefined : records[b.data.id];
    if (record) applyHeight(b.data, record);
    if (b.data.base === 0) b.data.height = heightOnSlope(b.data);
    describeBuilding(b, roads, open, built);
    if (record) applyRecord(b.data, record);
  }

  const junctions = findJunctions(roads);
  const inArea = ([x, , z]: readonly number[]): boolean => insideArea(area, x!, z!);
  const crosswalks = findCrosswalks(junctions, layers.road, (x, z) => inArea([x, 0, z]), terrain);
  const spawn = places.spawn ? spawnAt(places.spawn, buildings, terrain) : findSpawn(roads, buildings, terrain);
  const carriageway = rasterOf(layers.road);
  const obstacles = rasterOf(layers.road);
  for (const b of buildings) obstacles.fill(shapePaths([b.shape]));
  const signs = placeSigns(junctions, obstacles, terrain);
  const { props, wires, bays } = placeProps({
    roads,
    streets: places.streets,
    junctions,
    crosswalks,
    inside: (x, z) => inArea([x, 0, z]),
    terrain,
    built,
    carriageway,
    green: rasterOf(layers.green),
    plaza: rasterOf(layers.plaza),
    water: rasterOf(layers.river, layers.water),
    designed: rasterOf(joined(places.designed)),
    woods: rasterOf(joined(places.woods)),
    placed: places.props,
    reserved: rasterOf(...readKeepFree(osm.elements, projection)),
    signals: osm.elements
      .filter((e) => e.type === 'node' && e.tags?.['highway'] === 'traffic_signals')
      .map((e) => projection.toPlane({ lat: e.lat!, lon: e.lon! })),
    keepFree: [spawn.car, spawn.player].map((p) => ({ x: p.position[0], z: p.position[2] })),
    bounds,
  });

  // Only now, so that what is beyond the edge still counts for heights and street widths.
  const kept = buildings.filter((b) => overlapArea(shapePaths([b.shape]), [edge]) >= MIN_INSIDE * shapeArea(b.shape) && (b.data.look || records[b.data.id]?.kind !== 'empty'));
  const known = new Set(buildings.filter((b) => !b.data.look).map((b) => b.data.id));
  report.records.unused = Object.keys(records).filter((id) => !known.has(id) && records[id]!.kind !== 'empty');
  report.records.used = Object.keys(records).length - report.records.unused.length;
  countBuildings(kept, buildings.length, report);
  findOverlaps(roads, kept.filter((b) => !b.data.traced && !b.data.id.startsWith('g')), report);
  paveGaps(layers, kept, roads, joined(places.bare));
  const surfaces = cutLayers(layers, edge);
  const paving = fitPaving(places.paving, layers.road, layers.sidewalk, crosswalks, terrain);
  const lines = roads.map((r) => clipLineToRing(r.line, edge));
  report.roads = lines.filter((l) => l.length).length;
  report.unnamedVehicleRoads = roads.filter((r, i) => lines[i]!.length && !r.name && r.use === 'vehicle').length;

  const tiles: Tile[] = [];
  const infos: TileInfo[] = [];
  for (const cell of createTileCells(bounds, options.tileSize)) {
    const inCell = (p: readonly number[]): boolean => contains(cell.bounds, { x: p[0]!, z: p[2]! }) && inArea(p);
    const own = kept.filter((b) => contains(cell.bounds, b.centre));
    const ground = {} as Tile['surfaces'];
    for (const kind of SURFACE_KINDS) {
      ground[kind] = clipToBounds(surfaces[kind], cell.bounds).map((s) => toPolygon(s, terrain));
    }
    tiles.push({
      version: MAP_FORMAT_VERSION,
      col: cell.col,
      row: cell.row,
      bounds: cell.bounds,
      buildings: own.map((b) => b.data),
      roads: roads.flatMap(({ line: _line, area: _area, sidewalks: _sidewalks, narrowest: _narrowest, ...road }, i) =>
        lines[i]!.flatMap((line) => clipLine(line, cell.bounds))
          .filter((line) => line.length >= 2)
          .map((line): Road => ({ ...road, lanes: places.streets[road.id]?.lanes ?? road.lanes, line: toVec3(line, terrain) })),
      ),
      surfaces: ground,
      junctions: junctions
        .filter((j) => inCell([j.x, 0, j.z]))
        .map((j) => ({ x: j.x, z: j.z, radius: round(j.radius) })),
      crosswalks: crosswalks.filter((c) => inCell(c.position)),
      bays: bays.filter((b) => inCell(b.position)),
      signs: signs.filter((s) => inCell(s.position)),
      props: Object.fromEntries(PROP_KINDS.map((k) => [k, props[k].filter(inCell)])) as Tile['props'],
      landmarks: places.landmarks
        .filter((l) => inCell([l.x, 0, l.z]))
        .map((l) => seat(l, terrain)),
      paving: paving.filter((p) => inCell(p.ring[0]!)),
      wires: wires.filter(([from, to]) => inCell(from) && inArea(to)),
    });
    const real = own.filter((b) => !b.data.generated);
    const covered = real.reduce((sum, b) => sum + shapeArea(b.shape), 0);
    const playable = overlapArea([edge], [rectPath(cell.bounds)]);
    infos.push({
      file: tileFileName(cell),
      col: cell.col,
      row: cell.row,
      bounds: cell.bounds,
      buildingCount: real.length,
      tracedCount: real.filter((b) => b.data.traced).length,
      generatedCount: own.length - real.length,
      buildingCoverage: playable ? Number((covered / playable).toFixed(3)) : 0,
    });
  }

  return {
    tiles,
    report,
    manifest: {
      version: MAP_FORMAT_VERSION,
      origin: options.origin,
      tileSize: options.tileSize,
      bounds,
      area,
      dataTimestamp: osm.osm3s.timestamp_osm_base,
      attribution: '© colaboradores do OpenStreetMap, Overture Maps Foundation',
      license: 'ODbL-1.0',
      spawn,
      terrain: ground,
      surroundings: options.surroundings,
      tiles: infos,
    },
  };
}

function recordedBuilding(id: string, record: FacadeRecord, terrain: Terrain): BuildingShape[] {
  const [shape] = cleanRings([ringOf(record.ring!)], [], MIN_BUILDING_AREA);
  if (!shape) return [];
  return [{
    shape, centre: centroid(shape), tags: {},
    data: { id, level: levelOf(shape, terrain), base: 0, height: 4, heightSource: 'record', use: 'house', fronts: [], ...toPolygon(shape, terrain) },
  }];
}

/** Heights in metres: ground floor and the ones above it. Shops are taller at street level. */
const STOREY = { ground: 3.5, shop: 4.2, upper: 3, wall: 2.4 };

function applyHeight(data: Building, { kind, floors }: FacadeRecord): void {
  if (kind === 'wall') data.height = STOREY.wall;
  else if (floors) data.height = (kind === 'shop' ? STOREY.shop : STOREY.ground) + (floors - 1) * STOREY.upper;
  else return;
  data.heightSource = 'record';
}

function applyRecord(data: Building, record: FacadeRecord): void {
  const { kind, wall, accent, roof, entrance, awning, trade } = record;
  if (kind === 'empty') return;
  data.use = kind;
  delete data.trade;
  if (trade && kind === 'shop') data.trade = trade;
  const floors = record.floors ?? Math.max(1, Math.round(data.height / STOREY.upper));
  data.facade = Object.fromEntries(Object.entries({ floors, wall, accent, roof, entrance, awning }).filter(([, v]) => v !== undefined)) as unknown as NonNullable<Building['facade']>;
}

function countBuildings(kept: BuildingShape[], all: number, report: Report): void {
  report.outsideMap += all - kept.length;
  for (const { data } of kept) {
    if (data.generated) report.generated++;
    else if (data.traced) report.traced++;
    // The other parts of a building that was split by hand do not count.
    else if (!data.id.includes('-')) report.buildings++;
    else continue;
    if (!data.generated) report.heightSources[data.heightSource]++;
  }
}

/** A building drawn over the street, by an error of a few metres in the data, gives way to it and to a narrow sidewalk. */
function trimBuildings(buildings: BuildingShape[], road: Paths, terrain: Terrain): void {
  const clear = grow(road, TRIM.sidewalk);
  const boxes = buildings.map((b) => box(b.shape.outer));
  const onRoad = overlap(unite(buildings.filter((b) => !b.data.look && b.data.base === 0).flatMap((b) => shapePaths([b.shape]))), road).map(box);
  buildings.forEach((b, i) => {
    if (b.data.look || b.data.base > 0) return;
    let paths = shapePaths([b.shape]);
    const before = shapeArea(b.shape);
    const own = boxes[i]!;
    if (onRoad.some((p) => meet(own, p)) && overlapArea(paths, road) > TRIM.overlap) paths = subtract(paths, clear);
    for (const [k, other] of buildings.slice(0, i).entries()) {
      if (other.data.base > 0 || !meet(own, boxes[k]!)) continue;
      if (overlapArea(paths, shapePaths([other.shape])) > TRIM.overlap * 2) paths = subtract(paths, shapePaths([other.shape]));
    }
    const [shape] = cleanRings(paths, [], MIN_BUILDING_AREA).sort((p, q) => shapeArea(q) - shapeArea(p));
    if (!shape || before - shapeArea(shape) < 0.01) return;
    b.shape = shape;
    b.centre = centroid(shape);
    Object.assign(b.data, toPolygon(shape, terrain));
  });
}
const TRIM = { overlap: 0.5, sidewalk: 0.9 };

/** Puts a landmark on the ground. What lies on it takes the slope under its whole length. */
function seat(l: PlacedLandmark, terrain: Terrain): Landmark {
  const heading = round(l.heading, 1000);
  const own = terrain.heightAt(l.x, l.z);
  if (!l.reach) return { kind: l.kind, position: [l.x, round(own + (l.lift ?? 0)), l.z], heading };
  const [across, along] = l.reach;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const samples = [-1, -0.5, 0, 0.5, 1].flatMap((i) => [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((j) => {
    const p = i * across, q = j * along;
    const dx = -cos * p - sin * q, dz = sin * p - cos * q;
    return { p, q, dx, dz, rise: terrain.heightAt(l.x + dx, l.z + dz) - own };
  }));
  const fit = (axis: 'p' | 'q'): number => samples.reduce((s, v) => s + v[axis] * v.rise, 0) / samples.reduce((s, v) => s + v[axis] ** 2, 0);
  const a = fit('p'), b = fit('q');
  const slope: [number, number] = [round(-cos * a - sin * b, 10_000), round(sin * a - cos * b, 10_000)];
  // The ground is made of flat pieces: the highest one still has to stay below.
  const above = Math.max(...samples.map((v) => v.rise - slope[0] * v.dx - slope[1] * v.dz));
  return { kind: l.kind, position: [l.x, round(own + above + (l.lift ?? 0)), l.z], heading, slope };
}

/**
 * Narrow strips of earth between a wall and the pavement, or between two pavements, are
 * paved as well. Around the streets without cars, everything up to the walls is paved.
 */
function paveGaps(layers: Record<SurfaceKind, Paths>, buildings: BuildingShape[], roads: RoadShape[], keep: Paths): void {
  const walls = unite(buildings.filter((b) => b.data.base === 0).flatMap((b) => shapePaths([b.shape])));
  const others = unite([...layers.road, ...layers.river, ...layers.water, ...layers.green, ...keep]);
  const mall = grow(unite(roads.filter((r) => r.kind === 'pedestrian').flatMap((r) => r.area)), 25);
  const fill = (kind: 'plaza' | 'sidewalk', floor: Paths, gap: number, islands: number): void => {
    if (!floor.length) return;
    const near = grow(unite(floor), gap);
    const solid = unite([...floor, ...layers.sidewalk, ...layers.plaza, ...overlap(walls, grow(near, 6))]);
    const closed = grow(grow(solid, gap / 2), -gap / 2);
    // Clockwise rings are the holes.
    const filled = islands ? closed.filter((ring) => ringArea(ring) > 0 || -ringArea(ring) / 2e4 > islands) : closed;
    const free = subtract(overlap(filled, near), unite([...others, ...layers.sidewalk, ...layers.plaza]));
    layers[kind] = unite([...layers[kind], ...free]);
  };
  if (mall.length) fill('plaza', overlap(layers.plaza, mall), 8, 150);
  fill('plaza', layers.plaza, 3, 0);
  fill('sidewalk', layers.sidewalk, 2.6, 0);
}

/** The first ones win. Lines and small drawings lie over the floors. */
const FLOORS = ['rosette', 'loops', 'mosaicWalk', 'promenade', 'squareTiles', 'asphalt', 'grey', 'stone', 'beige'];
/** The kerb of a path stops where it meets another path. */
const KERB_REACH = 0.35;

/** Leaves only one floor at each place, and none over the street. */
function fitPaving(all: PlacedPaving[], road: Paths, sidewalk: Paths, crosswalks: Crosswalk[], terrain: Terrain): Paving[] {
  const crossings = crosswalks.map(({ position: [x, , z], heading, width }) => crosswalkArea(x, z, heading, width));
  const pieces = all.map((p) => ({ ...p, paths: [ringOf(p.ring)], rank: p.onRoad ? -1 : FLOORS.indexOf(p.mosaic?.kind ?? p.color) }));
  const paths = unite(pieces.filter((p) => p.mosaic && p.mosaic.kind !== 'squareTiles').flatMap((p) => grow(p.paths, -KERB_REACH)));
  const walked = unite([...sidewalk, ...pieces.filter((p) => p.mosaic).flatMap((p) => p.paths)]);
  // Most pieces are far from the street, and asking for each one takes long.
  const onRoad = overlap(unite(pieces.flatMap((p) => p.paths)), road).map(box);
  const offRoad = (of: Paths): Paths => (of.some((p) => onRoad.some((q) => meet(box(p), q))) ? subtract(of, road) : of);
  let taken: Paths = [];
  for (const p of pieces.filter((p) => p.rank >= 0).sort((a, b) => a.rank - b.rank)) {
    p.paths = subtract(offRoad(p.paths), taken);
    taken = unite([...taken, ...p.paths]);
  }
  for (const p of pieces) {
    if (p.onRoad) {
      const whole = overlap(p.paths, road);
      p.paths = subtract(whole, crossings);
      // What is left of a small mark would mean nothing.
      const area = overlapArea(whole, whole);
      if (area < 1.5 && overlapArea(p.paths, p.paths) < area * 0.9) p.paths = [];
    }
    else if (p.garden) p.paths = subtract(offRoad(p.paths), walked);
    else if (p.rank < 0) p.paths = offRoad(p.color === 'white' ? subtract(p.paths, paths) : p.paths);
  }
  return pieces.flatMap(({ paths: left, color, mosaic, onRoad }) =>
    cleanRings(left, [], 0.01).map((shape): Paving => {
      const { outer, holes } = toPolygon(shape, terrain);
      return { ring: outer, ...(holes.length && { holes }), color, ...(mosaic && { mosaic }), ...(onRoad && { onRoad }) };
    }));
}

/** Beyond the edge there is only earth. */
function cutLayers(layers: Record<SurfaceKind, Paths>, edge: Path): Record<SurfaceKind, Paths> {
  const cut = Object.fromEntries(SURFACE_KINDS.map((kind) => [kind, overlap(layers[kind], [edge])])) as Record<SurfaceKind, Paths>;
  const paved = unite(SURFACE_KINDS.filter((kind) => kind !== 'earth').flatMap((kind) => cut[kind]));
  return { ...cut, earth: subtract([EVERYTHING], paved) };
}

/** Gives a height to the buildings that nobody measured. Those detailed by hand keep theirs. */
function estimateHeights(buildings: BuildingShape[], places: Places, tall: (p: PlanePoint) => number): void {
  const known = buildings.filter((b) => b.data.base === 0 && (b.data.heightSource === 'height' || b.data.heightSource === 'levels')).map((b) => ({ ...b.centre, height: b.data.height }));
  for (const b of buildings) {
    const { data, centre, shape } = b;
    const special = data.generated || data.look || data.heightSource === 'record' || data.base > 0 || places.buildings[data.id] || /^(church|chapel|cathedral|roof|carport)$/.test(b.tags['building'] ?? '');
    if (data.heightSource !== 'default' || special) continue;
    const region = tall(centre);
    const around = lengthOf([...shape.outer, shape.outer[0]!]);
    data.height = estimateHeight(data.id, shapeArea(shape), around, region, usualHeight(centre.x, centre.z, region, known));
    data.heightSource = 'estimated';
  }
}

/** Middle of the river, in the direction of the current. */
function readRiver(elements: OsmElement[], projection: Projection): PlanePoint[] {
  return elements
    .filter((el) => el.type === 'way' && el.tags?.['waterway'] === 'river' && !isUnderground(el.tags))
    .flatMap((el) => (el.geometry ?? []).filter((p): p is LatLon => p !== null).map(projection.toPlane));
}

/** Average ground under the outline, so that a building on a slope is half cut and half fill. */
function levelOf(shape: Shape, terrain: Terrain): number {
  const heights = toVec3(shape.outer, terrain).map((p) => p[1]);
  return round(heights.reduce((sum, h) => sum + h, 0) / heights.length);
}

/** On a steep street, the upper end of a long building would be under the ground. */
function heightOnSlope({ level, height, outer }: Building): number {
  const highest = Math.max(...outer.map((p) => p[1]));
  return round(Math.max(height, highest - level + Math.min(height * 0.7, LOWEST_WALL)));
}

/** Areas that look empty on the map but are not empty lots. */
function readKeepFree(elements: OsmElement[], projection: Projection): Paths[] {
  const result: Paths[] = [];
  for (const el of elements) {
    const t = el.tags;
    if (!t || t['building'] || el.type === 'node') continue;
    if (t['railway'] === 'rail') {
      const points = (el.geometry ?? []).filter((p): p is LatLon => p !== null);
      if (points.length >= 2) result.push(bufferLine(toPath(points.map(projection.toPlane)), 9));
    } else if (/^(parking|school|university|hospital|bus_station)$/.test(t['amenity'] ?? '') || t['landuse'] === 'railway') {
      const outline = readOutline(el, projection);
      if (outline) result.push(shapePaths(cleanRings(outline.outers, outline.inners, 1)));
    }
  }
  return result;
}

/** What is left, at least, of a building above the highest ground beside it. Less for low walls. */
const LOWEST_WALL = 2.6;
const FRONT_REACH = 7;
const MIN_FRONT = 2.4;

/** Finds the walls that face a street and decides what the building is. */
function describeBuilding(b: BuildingShape, roads: RoadShape[], open: Raster, built: Raster): void {
  const ring = b.data.outer;
  const clockwise = signedArea(ring) > 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const length = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (length < MIN_FRONT) return;
    const sign = clockwise ? 1 : -1;
    const nx = ((q[2] - p[2]) / length) * sign;
    const nz = (-(q[0] - p[0]) / length) * sign;
    const x = (p[0] + q[0]) / 2;
    const z = (p[2] + q[2]) / 2;
    for (let d = 0.8; d <= FRONT_REACH; d += 0.5) {
      if (built.isTaken(x + nx * d, z + nz * d)) return;
      if (open.isTaken(x + nx * d, z + nz * d)) {
        b.data.fronts.push(i);
        return;
      }
    }
  });
  if (b.data.generated || b.data.look) return;
  const street = b.data.fronts.length ? closestRoad(roads, b.centre) : null;
  b.data.use = buildingUse(b.tags, b.data.height, street !== null && (isCommercial(street) || street.kind === 'pedestrian'), hash01(`use/${b.data.id}`));
  const trade = tradeOf(b.tags) ?? (b.data.use === 'shop' ? pick(COMMON_TRADES, hash01(`trade/${b.data.id}`)) : undefined);
  if (trade) b.data.trade = trade;
}

function signedArea(ring: readonly (readonly number[])[]): number {
  return ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    return sum + p[0]! * q[2]! - q[0]! * p[2]!;
  }, 0);
}

function closestRoad(roads: RoadShape[], p: PlanePoint): RoadShape | null {
  let best = Infinity;
  let result: RoadShape | null = null;
  for (const r of roads) {
    if (r.kind !== 'pedestrian' && !hasSidewalk(r.kind)) continue;
    for (let i = 1; i < r.line.length; i++) {
      const ax = r.line[i - 1]!.x / 100, az = r.line[i - 1]!.y / 100;
      const dx = r.line[i]!.x / 100 - ax, dz = r.line[i]!.y / 100 - az;
      const t = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
      if (d < best) {
        best = d;
        result = r;
      }
    }
  }
  return result;
}

function discard(report: Report, reason: string, el: OsmElement): void {
  (report.discarded[reason] ??= []).push(elementId(el));
}

function readBuildings(
  elements: OsmElement[],
  projection: Projection,
  { bounds, places = NO_PLACES }: ConvertOptions,
  terrain: Terrain,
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
    const id = elementId(el);
    const known = places.buildings[id];
    const shapes = known?.parts
      ? known.parts.map((part) => ({ outer: ringOf(part.ring), holes: [] }))
      : cleanRings(outline.outers, outline.inners, MIN_BUILDING_AREA);
    if (!shapes.length) {
      discard(report, 'área nula ou menor que 2 m²', el);
      continue;
    }
    if (!known?.parts && shapes.length !== outline.outers.length) report.repaired++;

    const tags = el.tags!;
    const { height, source } = known?.height ? { height: known.height, source: 'default' as const } : buildingHeight(tags, id);
    const canopy = tags['building'] === 'roof' || tags['building'] === 'carport';
    const minHeight = canopy ? height - CANOPY_THICKNESS : (parseLength(tags['min_height']) ?? 0);
    const base = Math.min(Math.max(0, minHeight), height - 0.3);

    shapes.forEach((shape, i) => {
      const centre = centroid(shape);
      if (!contains(bounds, centre)) {
        report.outsideMap++;
        return;
      }
      const part = known?.parts?.[i];
      const look = part?.look ?? known?.look;
      result.push({
        shape,
        centre,
        tags,
        data: {
          id: i === 0 ? id : `${id}-${i}`,
          level: known?.floorAt ? round(terrain.heightAt(...known.floorAt)) : levelOf(shape, terrain),
          base: round(base),
          height: round(part?.height ?? height),
          heightSource: source,
          use: look ? 'public' : 'house',
          ...(look ? { look } : {}),
          fronts: [],
          ...toPolygon(shape, terrain),
        },
      });
    });
  }
  return result;
}

function readRoads(elements: OsmElement[], projection: Projection, report: Report, rules: Places['streets']): RoadShape[] {
  const roads: RoadShape[] = [];
  const streetOf = (tags: Tags): string => `${tags['highway']} ${tags['name']}`;
  const usual = usualLanes(
    elements
      .filter((el) => el.type === 'way' && el.tags?.['highway'] && el.tags['name'])
      .map((el) => ({ street: streetOf(el.tags!), lanes: parseLength(el.tags!['lanes']), length: lengthOf(toPath((el.geometry ?? []).filter((p): p is LatLon => p !== null).map(projection.toPlane))) })),
  );
  for (const el of elements) {
    const tags = el.tags;
    const kind = tags?.['highway'];
    if (el.type !== 'way' || !tags || !kind || tags['area'] === 'yes' || isUnderground(tags)) continue;
    const use = roadUse(kind);
    if (!use || rules[elementId(el)]?.hidden) continue;
    const points = (el.geometry ?? []).filter((p): p is LatLon => p !== null);
    const line = toPath(points.map(projection.toPlane)).filter(
      (p, i, all) => i === 0 || p.x !== all[i - 1]!.x || p.y !== all[i - 1]!.y,
    );
    if (line.length < 2) {
      discard(report, 'rua com menos de dois pontos', el);
      continue;
    }
    const tagged = Math.max(parseLength(tags['lanes']) ?? 0, usual.get(streetOf(tags)) ?? 0) || null;
    const measured = rules[elementId(el)]?.width;
    const width = measured ?? roadWidth(tags, tagged);
    const name = tags['name'] ?? null;
    const lanes = Math.max(1, Math.round(tagged ?? (width >= 6 ? 2 : 1)));
    const oneway = tags['oneway'] === 'yes' || tags['oneway'] === '-1' || tags['junction'] === 'roundabout';
    roads.push({ id: elementId(el), name, kind, use, width, narrowest: measured ?? narrowestWidth(tags, tagged), lanes, oneway, line, area: bufferLine(line, width), sidewalks: sidewalks(tags) });
  }
  return roads;
}

const lengthOf = (line: Path): number => line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - line[i]!.x, p.y - line[i]!.y) / 100, 0);

/** Width of the grass and the trees beside the river. */
const GREEN_BANK = 14;
/** Curve of the kerbs at the corners. */
const CORNER_RADIUS = 4;
const CORNER_REACH = 8;

/**
 * Ways end in half circles, and streets of different widths meet in steps. Around the
 * ends of the ways, the edge becomes the curve that a kerb has there, except where
 * it would leave no sidewalk in front of a wall.
 */
function smoothJunctions(area: Paths, roads: RoadShape[], radius: number, walls: Paths): Paths {
  const ends = roads.filter((r) => r.use === 'vehicle').flatMap((r) => [r.line[0]!, r.line.at(-1)!].map((p) => circle(p.x / 100, p.y / 100, r.width / 2 + CORNER_REACH)));
  const whole = unite(area);
  return unite([...whole, ...subtract(overlap(roundCorners(whole, radius), unite(ends)), walls)]);
}

/** Streets without a way out end in a straight kerb instead of a half circle. */
function deadEnds(roads: RoadShape[]): { road: Paths; sidewalk: Paths } {
  const uses = new Map<string, number>();
  const key = (p: Path[number]): string => `${p.x},${p.y}`;
  for (const r of roads) for (const p of r.line) uses.set(key(p), (uses.get(key(p)) ?? 0) + 1);
  const result: { road: Paths; sidewalk: Paths } = { road: [], sidewalk: [] };
  for (const r of roads) {
    if (r.use !== 'vehicle' || !hasSidewalk(r.kind)) continue;
    for (const [p, q] of [[r.line[0]!, r.line[1]!], [r.line.at(-1)!, r.line.at(-2)!]] as const) {
      if (uses.get(key(p))! > 1) continue;
      const length = Math.hypot(p.x - q.x, p.y - q.y), dx = (p.x - q.x) / length, dz = (p.y - q.y) / length;
      const cap = (half: number): Path => toPath([[0, -half], [0, half], [half, half], [half, -half]].map(([s, o]) => ({ x: p.x / 100 + dx * s! - dz * o!, z: p.y / 100 + dz * s! + dx * o! })));
      const orient = (path: Path): Path => (ringArea(path) < 0 ? path.reverse() : path);
      result.road.push(orient(cap(r.width / 2)));
      result.sidewalk.push(orient(cap(r.width / 2 + Math.max(r.sidewalks.left, r.sidewalks.right))));
    }
  }
  return result;
}

/** Splits the ground into surfaces that do not overlap, from highest to lowest priority. */
function buildLayers(
  elements: OsmElement[],
  roads: RoadShape[],
  projection: Projection,
  places: Places,
  buildings: BuildingShape[],
  report: Report,
): Record<SurfaceKind, Paths> {
  const water: Paths = [];
  const river: Paths = [];
  const vegetation: Paths = [];
  const squares: Paths = [];
  const parks: Paths = [];

  for (const el of elements) {
    const t = el.tags;
    if (!t || el.type === 'node' || t['building'] || isUnderground(t)) continue;
    if (t['waterway'] && el.type === 'way') {
      const width = parseLength(t['width']) ?? STREAM_WIDTH[t['waterway']];
      const points = (el.geometry ?? []).filter((p): p is LatLon => p !== null);
      if (width && points.length >= 2) {
        (t['waterway'] === 'river' ? river : water).push(...bufferLine(toPath(points.map(projection.toPlane)), width));
      }
      continue;
    }
    const target = places.greenSquares.includes(elementId(el)) ? parks : areaTarget(t, { river, water, vegetation, squares, parks });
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
  const ends = deadEnds(roads);
  const kerbs = roads
    .filter((r) => r.sidewalks.left + r.sidewalks.right > 0)
    .flatMap((r) => bufferSides(r.line, r.width / 2 + r.sidewalks.left, r.width / 2 + r.sidewalks.right));

  const walls = unite(grow(buildings.filter((b) => b.data.base === 0).flatMap((b) => shapePaths([b.shape])), 1.3));
  let taken: Paths = [];
  const claim = (paths: Paths): Paths => {
    const free = subtract(unite(paths), taken);
    taken = unite([...taken, ...free]);
    return free;
  };
  const road = claim(smoothJunctions([...areaOf((r) => r.use === 'vehicle'), ...ends.road], roads, CORNER_RADIUS, walls));
  const sidewalk = claim([...smoothJunctions([...kerbs, ...ends.sidewalk], roads, CORNER_RADIUS / 2, []), ...areaOf((r) => r.use === 'pedestrian' && r.kind !== 'pedestrian'), ...joined(places.sidewalks)]);
  const promenade = claim([...areaOf((r) => r.kind === 'pedestrian'), ...joined(places.plazas)]);
  const riverArea = claim(river);
  const waterArea = claim(water);
  const bare = joined(places.bare);
  const vegetationArea = claim(subtract([...joined(places.greens), ...vegetation], bare).concat(river.length ? grow(unite(river), GREEN_BANK) : []));
  const squareArea = claim(squares);
  const parkArea = claim(subtract(parks, bare));
  return {
    road,
    sidewalk,
    plaza: unite([...promenade, ...squareArea]),
    river: riverArea,
    water: waterArea,
    green: unite([...vegetationArea, ...parkArea]),
    earth: subtract([EVERYTHING], taken),
  };
}

function areaTarget(
  t: Tags,
  to: { river: Paths; water: Paths; vegetation: Paths; squares: Paths; parks: Paths },
): Paths | null {
  if (t['natural'] === 'water' && t['water'] === 'river') return to.river;
  if (t['natural'] === 'water' || t['landuse'] === 'basin' || t['landuse'] === 'reservoir') return to.water;
  if (t['highway']) return t['area'] === 'yes' ? to.squares : null;
  // Most squares in the centre are tagged as parks, but they are mainly paved.
  if (t['place'] === 'square' || /^(praça|largo)\b/i.test(t['name'] ?? '')) return to.squares;
  if (/^(railway|construction|brownfield|greenfield)$/.test(t['landuse'] ?? '')) return null;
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

type Box = ReturnType<typeof box>;
const meet = (a: Box, b: Box): boolean => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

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

/** Starting point chosen by hand. */
function spawnAt(spawn: ChosenSpawn, buildings: BuildingShape[], terrain: Terrain): Manifest['spawn'] {
  const solid = shapePaths(buildings.map((b) => b.shape));
  const point = ({ x, z, heading }: PlacedPoint): SpawnPoint => {
    if (overlapArea(bufferLine(toPath([{ x, z }, { x: x + 0.1, z }]), 1.6), solid) > 0) throw new Error('The starting point is inside a building');
    return { position: [round(x), round(terrain.heightAt(x, z)), round(z)], heading: round(heading, 1000) };
  };
  return { player: point(spawn.player), car: point(spawn.car) };
}

/** Car at the kerb of the closest clear street to the origin, player on the sidewalk beside it. */
function findSpawn(roads: RoadShape[], buildings: BuildingShape[], terrain: Terrain): Manifest['spawn'] {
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
        position: [round(p.x), round(terrain.heightAt(p.x, p.z)), round(p.z)],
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

