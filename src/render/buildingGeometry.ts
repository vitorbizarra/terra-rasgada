import { Color } from 'three';
import type { BufferGeometry } from 'three';
import type { Facade } from '../../shared/facade.ts';
import type { Building, Landmark, Tile, Vec3 } from '../../shared/mapFormat.ts';
import { insidePolygon } from '../world/polygon.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Extra, Point } from './geometryBuilder.ts';
import { signedArea } from '../world/river.ts';
import { addLandmark } from './landmarks.ts';
import { FACADE } from './materials.ts';
import {
  AWNINGS, CONCRETE, EARTH, FLAT_ROOFS, LOOKS, METAL, PUBLIC_WALLS, SLAB, STRIPE, TILE_ROOFS, TOWERS, WALLS, WATER_TANK,
} from './palette.ts';
import { PLATE } from './signs.ts';
import type { Label } from './signs.ts';

const FOUNDATION = 0.4;
const FLOOR_HEIGHT = 3;
const BAY_WIDTH = 2.7;
const SHOP_BAY_WIDTH = 3.4;
/** Height of the red dust stain at the foot of the walls. */
const STAIN_HEIGHT = 0.7;
/** Longer fronts are split, so that doors and signs keep up with the slope. */
const MAX_FRONT = 11;
const PARAPET = 0.6;
const EAVES = 0.4;
const TOWER_HEIGHT = 14;
const PLAIN: Extra = [0, -1, FACADE.plain, 0];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

const choose = (list: Color[], h: number): Color => list[h % list.length]!;

/** Wall seen from outside, going from left to right. */
interface Wall {
  from: Vec3;
  to: Vec3;
  length: number;
  /** Outward direction. */
  nx: number;
  nz: number;
  front: boolean;
  /** A landmark model covers it. */
  modelled: boolean;
  /** Height of the ground floor. It follows the street, which may be steep. */
  floor: number;
  floors: number;
  floorHeight: number;
}

interface Look {
  wall: Color;
  stained: Color;
  roof: Color;
  accent: Color;
  seed: number;
  h: number;
}

/** Buildings of a tile, plus the signs that hang on them. */
export function buildBuildings(tile: Tile): { geometries: BufferGeometry[]; labels: Label[] } {
  // Four pieces per tile, so that fewer buildings are drawn for the shadows.
  const pieces = Array.from({ length: 4 }, () => new GeometryBuilder('facade'));
  const pieceAt = ([x, , z]: Vec3): GeometryBuilder => {
    const { minX, maxX, minZ, maxZ } = tile.bounds;
    return pieces[(x > (minX + maxX) / 2 ? 1 : 0) + (z > (minZ + maxZ) / 2 ? 2 : 0)]!;
  };
  const labels: Label[] = [];
  const trades = [...new Set(tile.buildings.map((b) => b.trade).filter((t) => t !== undefined))];
  for (const b of tile.buildings) addBuilding(pieceAt(b.outer[0]!), b, tile.landmarks, trades, labels);
  for (const l of tile.landmarks) addLandmark(pieceAt(l.position), l, labels);
  for (const s of tile.signs) addPost(pieceAt(s.position), ...s.position, 0.04, PLATE.y + 0.25);
  return { geometries: pieces.filter((g) => !g.empty).map((g) => g.build()), labels };
}

function addBuilding(g: GeometryBuilder, b: Building, landmarks: Landmark[], trades: string[], labels: Label[]): void {
  const h = hash(b.id);
  const shade = 0.94 + ((h >>> 8) % 100) * 0.0011;
  const palette = b.height >= TOWER_HEIGHT ? TOWERS : isPublic(b) ? PUBLIC_WALLS : WALLS;
  const known = b.look ? LOOKS[b.look] : null;
  const wall = known?.wall ?? (b.facade?.wall ? new Color(b.facade.wall) : null) ?? choose(palette, h >>> 3).clone().multiplyScalar(shade);
  const usual = (b.use === 'house' || b.use === 'public' || b.use === 'warehouse' || b.use === 'cathedral' || b.use === 'church')
    && (b.height < 13 || b.look !== undefined) && b.holes.length === 0 && b.outer.length === 4;
  const roof = b.facade?.roof;
  const pitched = roof ? roof === 'tile' && b.holes.length === 0 && b.outer.length === 4 : usual;
  const look: Look = {
    wall,
    stained: wall.clone().lerp(EARTH, 0.5),
    roof: known?.roof ?? (roof === 'metal' ? METAL.clone() : null) ?? choose(pitched || roof === 'tile' ? TILE_ROOFS : FLAT_ROOFS, h >>> 5).clone().multiplyScalar(shade),
    accent: b.facade?.accent ? new Color(b.facade.accent) : choose(AWNINGS, h >>> 7),
    seed: (h % 97) + 100 * entranceOf(b),
    h,
  };

  if (b.use === 'canopy') {
    addCanopy(g, b, look);
    return;
  }
  const walls = wallsOf(b, b.look ? landmarks : []);
  for (const w of walls) addWall(g, b, w, look);
  if (b.use === 'wall') {
    g.horizontal(b, b.level + b.height, look.wall, true, PLAIN);
    return;
  }

  const roofed = pitched && addHipRoof(g, b, look.roof);
  if (!roofed) {
    g.horizontal(b, b.level + b.height, look.roof, true, PLAIN);
    for (const w of walls) addParapet(g, b, w, look.wall);
    if (!known) addRoofThings(g, b, look);
  }
  let shops = 0;
  for (const w of walls) {
    if (!w.front) continue;
    // A long front holds several shops.
    if (b.use === 'shop') addShopFront(g, w, look, shops++ && !b.facade ? trades[(look.h + shops * 7) % trades.length] : b.trade, labels, b.facade);
    if (b.use === 'apartments' && w.length > 6) addBalconies(g, w, look);
  }
  if (b.use === 'cathedral' || b.use === 'church') addBellTower(g, b, walls, look);
}

/** Kind of ground floor, for the shader. It has to match the list in materials.ts. */
function entranceOf({ use, facade }: Building): number {
  const entrance = facade?.entrance;
  if (use === 'shop') return entrance === 'shutter' || entrance === 'gate' ? 1 : entrance === 'glass' ? 2 : 0;
  return entrance === 'gate' || entrance === 'shutter' ? 3 : 0;
}

const isPublic = (b: Building): boolean => b.use === 'public' || b.use === 'church' || b.use === 'cathedral';

const NEAR_WALL = 60;

/** Whether the wall lies on the front of a landmark. */
function isModelled(from: Vec3, to: Vec3, landmarks: Landmark[]): boolean {
  return landmarks.some((l) => [from, to].every((p) => {
    const dx = p[0] - l.position[0], dz = p[2] - l.position[2];
    return Math.abs(dx * Math.sin(l.heading) + dz * Math.cos(l.heading)) < 0.8 && Math.hypot(dx, dz) < NEAR_WALL;
  }));
}

function wallsOf(b: Building, landmarks: Landmark[] = []): Wall[] {
  const walls: Wall[] = [];
  for (const ring of [b.outer, ...b.holes]) {
    const outer = ring === b.outer;
    const flip = signedArea(ring) > 0 === outer;
    ring.forEach((p, i) => {
      let from = p;
      let to = ring[(i + 1) % ring.length]!;
      if (flip) [from, to] = [to, from];
      const dx = to[0] - from[0];
      const dz = to[2] - from[2];
      const length = Math.hypot(dx, dz);
      if (length < 0.01) return;
      const front = outer && b.fronts.includes(i);
      const modelled = isModelled(from, to, landmarks);
      const pieces = front && !modelled && b.height < TOWER_HEIGHT && b.use !== 'wall' ? Math.ceil(length / MAX_FRONT) : 1;
      const at = (t: number): Vec3 => [from[0] + dx * t, from[1] + (to[1] - from[1]) * t, from[2] + dz * t];
      for (let k = 0; k < pieces; k++) {
        const a = at(k / pieces);
        const c = at((k + 1) / pieces);
        const ground = (a[1] + c[1]) / 2;
        const floor = front ? ground : Math.max(b.level, ground);
        const height = Math.max(1, b.level + b.height - floor);
        const floors = b.facade?.floors ?? Math.max(1, Math.round(height / ((b.look && LOOKS[b.look].floor) ?? (b.use === 'shop' ? 3.6 : FLOOR_HEIGHT))));
        walls.push({
          from: a, to: c, length: length / pieces, nx: -dz / length, nz: dx / length,
          front, modelled, floor, floors, floorHeight: height / floors,
        });
      }
    });
  }
  return walls;
}

function styleOf(b: Building, w: Wall): number {
  if (b.look) {
    const { windows } = LOOKS[b.look];
    // The front has its own model.
    if (windows === 'none' || w.length < 2.2 || w.modelled) return FACADE.plain;
    return windows === 'church' ? FACADE.church : FACADE.house;
  }
  if (b.use === 'wall' || b.use === 'warehouse' || w.length < 2.2) return FACADE.plain;
  if (b.use === 'apartments') return FACADE.apartments;
  if (b.use === 'office') return FACADE.office;
  if (b.use === 'cathedral' || b.use === 'church') return FACADE.church;
  if (b.use === 'public') return FACADE.house;
  if (!w.front) return FACADE.side;
  return b.use === 'shop' ? FACADE.shop : FACADE.house;
}

function addWall(g: GeometryBuilder, b: Building, w: Wall, look: Look): void {
  const style = styleOf(b, w);
  const bays = Math.max(1, Math.round(w.length / ((b.look && LOOKS[b.look].bay) ?? (b.use === 'shop' ? SHOP_BAY_WIDTH : BAY_WIDTH))));
  const top = b.level + b.height;
  const bottom = Math.min(b.level, w.from[1], w.to[1]) - FOUNDATION;
  // The stain follows the ground on both ends.
  const rows: [left: number, right: number, color: Color][] = [
    [bottom, bottom, look.stained],
    [w.from[1], w.to[1], look.stained],
    [w.from[1] + STAIN_HEIGHT, w.to[1] + STAIN_HEIGHT, look.wall],
    [top, top, look.wall],
  ];
  let previous: [number, number] | null = null;
  for (const [yl, yr, color] of rows) {
    const add = (p: Vec3, height: number, bay: number): number => {
      const y = Math.min(height, top);
      return g.vertex(p[0], y, p[2], w.nx, 0, w.nz, color, [bay, (y - w.floor) / w.floorHeight, style, look.seed]);
    };
    const left = add(w.from, yl, 0);
    const right = add(w.to, yr, bays);
    if (previous) {
      g.triangle(previous[0], previous[1], right);
      g.triangle(previous[0], right, left);
    }
    previous = [left, right];
  }
}

function addParapet(g: GeometryBuilder, b: Building, w: Wall, color: Color): void {
  const y0 = b.level + b.height;
  const y1 = y0 + PARAPET;
  const [ax, , az] = w.from;
  const [bx, , bz] = w.to;
  g.face([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], color, [PLAIN, PLAIN, PLAIN, PLAIN]);
  // Seen from the roof.
  g.face([[bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz]], color, [PLAIN, PLAIN, PLAIN, PLAIN]);
}

/** Box against a wall: `s` runs along the wall, `d` is the distance from it. */
function addWallBox(
  g: GeometryBuilder, w: Wall, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, color: Color,
): void {
  const at = (s: number, y: number, d: number): Point => {
    const t = s / w.length;
    return [w.from[0] + (w.to[0] - w.from[0]) * t + w.nx * d, y, w.from[2] + (w.to[2] - w.from[2]) * t + w.nz * d];
  };
  const quad = (...p: [Point, Point, Point, Point]): void => g.face(p, color, [PLAIN, PLAIN, PLAIN, PLAIN]);
  quad(at(s0, y0, d1), at(s1, y0, d1), at(s1, y1, d1), at(s0, y1, d1));
  quad(at(s0, y1, d1), at(s1, y1, d1), at(s1, y1, d0), at(s0, y1, d0));
  quad(at(s0, y0, d0), at(s1, y0, d0), at(s1, y0, d1), at(s0, y0, d1));
  quad(at(s0, y0, d0), at(s0, y0, d1), at(s0, y1, d1), at(s0, y1, d0));
  quad(at(s1, y0, d1), at(s1, y0, d0), at(s1, y1, d0), at(s1, y1, d1));
}

function addShopFront(g: GeometryBuilder, w: Wall, look: Look, trade: string | undefined, labels: Label[], facade?: Facade): void {
  if (w.length < 3 || w.floorHeight < 2.6) return;
  const y = w.floor + w.floorHeight * 0.76;
  const signHeight = Math.min(0.75, w.floorHeight * 0.2);
  const width = Math.min(w.length * 0.8, 6);
  const middle = w.length / 2;
  // A record without a kind of business is a shop without a sign.
  if (trade || !facade) addWallBox(g, w, middle - width / 2 - 0.08, middle + width / 2 + 0.08, y - 0.06, y + signHeight + 0.06, 0, 0.14, look.accent);
  if (trade) {
    labels.push({
      text: trade,
      x: (w.from[0] + w.to[0]) / 2 + w.nx * 0.16,
      y: y + signHeight / 2,
      z: (w.from[2] + w.to[2]) / 2 + w.nz * 0.16,
      nx: w.nx,
      nz: w.nz,
      width,
      height: signHeight,
    });
  }
  if (facade?.awning ?? look.h % 5 < 2) addAwning(g, w, y - 0.12, look.accent);
}

function addAwning(g: GeometryBuilder, w: Wall, y: number, color: Color): void {
  const inset = 0.25;
  const count = Math.max(2, Math.round((w.length - 2 * inset) / 0.7));
  const reach = 1.15;
  const drop = 0.4;
  const at = (s: number, yy: number, d: number): Point => {
    const t = s / w.length;
    return [w.from[0] + (w.to[0] - w.from[0]) * t + w.nx * d, yy, w.from[2] + (w.to[2] - w.from[2]) * t + w.nz * d];
  };
  const pitch = (w.length - 2 * inset) / count;
  for (let i = 0; i < count; i++) {
    const s0 = inset + i * pitch;
    const s1 = s0 + pitch;
    const c = i % 2 ? STRIPE : color;
    const slope: Point[] = [at(s0, y - drop, reach), at(s1, y - drop, reach), at(s1, y, 0), at(s0, y, 0)];
    const lip: Point[] = [at(s0, y - drop - 0.2, reach), at(s1, y - drop - 0.2, reach), at(s1, y - drop, reach), at(s0, y - drop, reach)];
    for (const quad of [slope, lip]) {
      g.face(quad, c, [PLAIN, PLAIN, PLAIN, PLAIN]);
      g.face([...quad].reverse(), c, [PLAIN, PLAIN, PLAIN, PLAIN]);
    }
  }
}

function addBalconies(g: GeometryBuilder, w: Wall, look: Look): void {
  const from = w.length * 0.12;
  const to = w.length * 0.88;
  const rail = look.h % 2 ? look.accent.clone().lerp(look.wall, 0.55) : SLAB;
  for (let floor = 1; floor < w.floors; floor++) {
    const y = w.floor + floor * w.floorHeight;
    addWallBox(g, w, from, to, y - 0.12, y, 0, 1.05, SLAB);
    addWallBox(g, w, from, to, y, y + 0.85, 0.95, 1.05, rail);
  }
}

/** Water tanks, machine rooms and antennas. */
function addRoofThings(g: GeometryBuilder, b: Building, look: Look): void {
  const cx = b.outer.reduce((s, p) => s + p[0], 0) / b.outer.length;
  const cz = b.outer.reduce((s, p) => s + p[2], 0) / b.outer.length;
  const y = b.level + b.height;
  const fits = (x: number, z: number, r: number): boolean =>
    [[r, r], [-r, r], [r, -r], [-r, -r]].every(([dx, dz]) => insidePolygon(x + dx!, z + dz!, b));
  if (b.height >= TOWER_HEIGHT) {
    if (!fits(cx, cz, 2)) return;
    addUpright(g, cx, y, cz, 2.8, 2.8, 4, look.wall, Math.PI / 4);
    addPost(g, cx + 0.8, y + 2.8, cz, 0.06, 5);
    return;
  }
  const x = cx + ((look.h >>> 11) % 5) - 2;
  const z = cz + ((look.h >>> 14) % 5) - 2;
  if (look.h % 7 < 3 && fits(x, z, 1.1)) {
    addUpright(g, x, y, z, 0.75, 0.5, 4, CONCRETE, Math.PI / 4);
    addUpright(g, x, y + 0.5, z, 0.72, 0.85, 8, WATER_TANK);
    addUpright(g, x, y + 1.35, z, 0.5, 0.12, 8, WATER_TANK);
  } else if (look.h % 7 === 4 && fits(x, z, 1)) {
    addUpright(g, x, y, z, 0.8, 0.8, 4, METAL, Math.PI / 4);
  }
}

/** Upright prism with a flat top. */
function addUpright(
  g: GeometryBuilder, x: number, y: number, z: number, radius: number, height: number, sides: number, color: Color, turn = 0,
): void {
  const at = (i: number, yy: number): Point => {
    const a = turn - (i / sides) * Math.PI * 2;
    return [x + Math.cos(a) * radius, yy, z + Math.sin(a) * radius];
  };
  const top: Point[] = [];
  for (let i = 0; i < sides; i++) {
    g.face([at(i, y), at(i + 1, y), at(i + 1, y + height), at(i, y + height)], color, [PLAIN, PLAIN, PLAIN, PLAIN]);
    top.push(at(i, y + height));
  }
  g.face(top, color, top.map(() => PLAIN));
}

const addPost = (g: GeometryBuilder, x: number, y: number, z: number, radius: number, height: number): void =>
  addUpright(g, x, y, z, radius, height, 5, METAL);

function addCanopy(g: GeometryBuilder, b: Building, look: Look): void {
  const low = b.level + b.base;
  const high = b.level + b.height;
  g.horizontal(b, high, SLAB, true, PLAIN);
  g.horizontal(b, low, SLAB, false, PLAIN);
  for (const w of wallsOf(b)) {
    addWallBox(g, w, 0, w.length, low, high, -0.1, 0.02, look.accent);
    const count = Math.floor(w.length / 9);
    for (let i = 0; i <= count; i++) {
      const s = Math.min(w.length - 0.6, 0.6 + i * 9);
      const x = w.from[0] + ((w.to[0] - w.from[0]) * s) / w.length - w.nx * 0.7;
      const z = w.from[2] + ((w.to[2] - w.from[2]) * s) / w.length - w.nz * 0.7;
      addPost(g, x, Math.min(w.from[1], w.to[1]) - FOUNDATION, z, 0.14, low - Math.min(w.from[1], w.to[1]) + FOUNDATION);
    }
  }
}

/** Generic church tower: the map only gives the outline of the building. */
function addBellTower(g: GeometryBuilder, b: Building, walls: Wall[], look: Look): void {
  const fronts = walls.filter((w) => w.front && w.length > 6);
  // The main square is at the origin, so the closest front is the one that faces it.
  const distance = (w: Wall): number => Math.hypot((w.from[0] + w.to[0]) / 2, (w.from[2] + w.to[2]) / 2);
  const w = fronts.sort((p, q) => distance(p) - distance(q))[0];
  if (!w) return;
  const big = b.use === 'cathedral';
  const half = big ? 3 : 2;
  const x = (w.from[0] + w.to[0]) / 2 - w.nx * (half + 0.05);
  const z = (w.from[2] + w.to[2]) / 2 - w.nz * (half + 0.05);
  const turn = Math.atan2(w.nz, w.nx) + Math.PI / 4;
  const y = b.level;
  const body = b.height + (big ? 14 : 7);
  const r = half * Math.SQRT2;
  addUpright(g, x, y, z, r, body, 4, look.wall, turn);
  for (const level of [b.height + 0.6, body - 4.6, body]) addUpright(g, x, y + level, z, r + 0.4, 0.4, 4, SLAB, turn);
  // Openings for the bells on the four sides.
  for (let i = 0; i < 4; i++) {
    const a = turn + Math.PI / 4 + (i * Math.PI) / 2;
    const nx = Math.cos(a), nz = Math.sin(a);
    const at = (s: number, yy: number): Point => [x + nx * (half + 0.03) + nz * s, y + yy, z + nz * (half + 0.03) - nx * s];
    const m = half * 0.4;
    g.face([at(-m, body - 3.8), at(m, body - 3.8), at(m, body - 1.4), at(0, body - 0.7), at(-m, body - 1.4)], DARK, Array<Extra>(5).fill(PLAIN));
  }
  const apex: Point = [x, y + body + (big ? 7 : 4), z];
  for (let i = 0; i < 4; i++) {
    const at = (k: number): Point => {
      const a = turn - (k * Math.PI) / 2;
      return [x + Math.cos(a) * r, y + body + 0.4, z + Math.sin(a) * r];
    };
    g.face([at(i), at(i + 1), apex], look.roof, [PLAIN, PLAIN, PLAIN]);
  }
  addPost(g, x, apex[1] - 0.3, z, 0.08, 2);
}

const DARK = METAL.clone().multiplyScalar(0.12);

/** Four-sided roof over a building that is close to a rectangle. */
function addHipRoof(g: GeometryBuilder, b: Building, color: Color): boolean {
  const ring = signedArea(b.outer) > 0 ? [...b.outer].reverse() : [...b.outer];
  const side = (i: number): number => Math.hypot(ring[(i + 1) % 4]![0] - ring[i % 4]![0], ring[(i + 1) % 4]![2] - ring[i % 4]![2]);
  for (let i = 0; i < 4; i++) {
    const a = ring[i]!, o = ring[(i + 1) % 4]!, c = ring[(i + 2) % 4]!;
    const cos = ((a[0] - o[0]) * (c[0] - o[0]) + (a[2] - o[2]) * (c[2] - o[2])) / (side(i) * side(i + 1));
    if (!(Math.abs(cos) < 0.35)) return false;
  }
  // Start on a long side, so that the ridge runs along it.
  if (side(0) + side(2) < side(1) + side(3)) ring.push(ring.shift()!);
  const long = (side(0) + side(2)) / 2;
  const short = (side(1) + side(3)) / 2;
  if (short > 24) return false;
  const cx = ring.reduce((s, p) => s + p[0], 0) / 4;
  const cz = ring.reduce((s, p) => s + p[2], 0) / 4;
  const y = b.level + b.height;
  const rise = Math.min(3.2, short * 0.24);
  const inset = Math.min(0.5, short / 2 / long);
  const slope = Math.hypot(rise, short / 2);
  const corner = (i: number): Point => {
    const p = ring[i]!;
    const d = Math.hypot(p[0] - cx, p[2] - cz);
    return [p[0] + ((p[0] - cx) / d) * EAVES * 1.4, y - 0.08, p[2] + ((p[2] - cz) / d) * EAVES * 1.4];
  };
  const ridge = (t: number): Point => {
    const mix = (k: 0 | 2): number => ((ring[0]![k] + ring[3]![k]) * (1 - t) + (ring[1]![k] + ring[2]![k]) * t) / 2;
    return [mix(0), y + rise, mix(2)];
  };
  const r0 = ridge(inset);
  const r1 = ridge(1 - inset);
  const tile = (u: number, v: number): Extra => [u, v, FACADE.tiles, 0];
  const lengthwise = [tile(0, 0), tile(long, 0), tile(long * (1 - inset), slope), tile(long * inset, slope)];
  g.face([corner(0), corner(1), r1, r0], color, lengthwise);
  g.face([corner(2), corner(3), r0, r1], color, lengthwise);
  const across = [tile(0, 0), tile(short, 0), tile(short / 2, slope)];
  g.face([corner(1), corner(2), r1], color, across);
  g.face([corner(3), corner(0), r0], color, across);
  // Underside of the eaves, visible from the street.
  const low = [corner(3), corner(2), corner(1), corner(0)];
  g.face(low, SLAB, low.map(() => PLAIN));
  return true;
}
