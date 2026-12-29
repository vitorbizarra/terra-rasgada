import { Color } from 'three';
import type { BufferGeometry } from 'three';
import { SURFACE_KINDS } from '../../shared/mapFormat.ts';
import type { Bounds, Building, Tile, Vec3 } from '../../shared/mapFormat.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import { EARTH, FLAT_ROOFS, KERB, SURFACE_COLOR, TILE_ROOFS, TOWERS, WALLS } from './palette.ts';

/** The road is drawn this far below the sidewalk. The ground for physics stays at 0. */
export const KERB_HEIGHT = 0.1;
const FOUNDATION = 0.3;
const FLOOR_HEIGHT = 3;
const BAY_WIDTH = 2.8;
/** Height of the red dust stain at the foot of the walls. */
const STAIN_HEIGHT = 0.9;
const TOWER_HEIGHT = 14;

export function buildGround(tile: Tile): BufferGeometry {
  const g = new GeometryBuilder();
  for (const kind of SURFACE_KINDS) {
    const offset = kind === 'road' || kind === 'water' ? -KERB_HEIGHT : 0;
    for (const polygon of tile.surfaces[kind]) {
      g.horizontal(polygon, offset, SURFACE_COLOR[kind]);
      if (offset < 0) {
        for (const ring of [polygon.outer, ...polygon.holes]) addKerb(g, ring, ring === polygon.outer, tile.bounds);
      }
    }
  }
  return g.build();
}

/** Same signed area convention for every ring: positive is clockwise seen from above. */
function signedArea(ring: Vec3[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    sum += a[0] * b[2] - b[0] * a[2];
  }
  return sum / 2;
}

const onSameEdge = (a: Vec3, b: Vec3, t: Bounds): boolean =>
  (a[0] === b[0] && (a[0] === t.minX || a[0] === t.maxX)) ||
  (a[2] === b[2] && (a[2] === t.minZ || a[2] === t.maxZ));

function addKerb(g: GeometryBuilder, ring: Vec3[], isOuter: boolean, tile: Bounds): void {
  const flip = signedArea(ring) > 0 !== isOuter;
  for (let i = 0; i < ring.length; i++) {
    let a = ring[i]!;
    let b = ring[(i + 1) % ring.length]!;
    if (onSameEdge(a, b, tile)) continue;
    if (flip) [a, b] = [b, a];
    // Faces the road, which is inside the ring.
    g.face(
      [
        [a[0], a[1] - KERB_HEIGHT, a[2]],
        [b[0], b[1] - KERB_HEIGHT, b[2]],
        [b[0], b[1], b[2]],
        [a[0], a[1], a[2]],
      ],
      KERB,
    );
  }
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

export function buildBuildings(tile: Tile): BufferGeometry | null {
  const g = new GeometryBuilder();
  for (const b of tile.buildings) addBuilding(g, b);
  return g.empty ? null : g.build();
}

function addBuilding(g: GeometryBuilder, b: Building): void {
  const h = hash(b.id);
  const shade = 0.93 + ((h >>> 8) % 100) * 0.0012;
  const walls = b.height >= TOWER_HEIGHT ? TOWERS : WALLS;
  const wall = walls[h % walls.length]!.clone().multiplyScalar(shade);
  const stained = wall.clone().lerp(EARTH, 0.55);
  const pitched = b.base === 0 && b.height < 10 && b.holes.length === 0 && b.outer.length === 4;
  const roofs = pitched ? TILE_ROOFS : FLAT_ROOFS;
  const roof = roofs[(h >>> 4) % roofs.length]!.clone().multiplyScalar(shade);

  const bottom = b.base > 0 ? b.base : -FOUNDATION;
  const floors = Math.max(1, Math.round(b.height / FLOOR_HEIGHT));
  for (const ring of [b.outer, ...b.holes]) {
    const flip = signedArea(ring) > 0 === (ring === b.outer);
    for (let i = 0; i < ring.length; i++) {
      let p = ring[i]!;
      let q = ring[(i + 1) % ring.length]!;
      if (flip) [p, q] = [q, p];
      addWall(g, p, q, bottom, b, floors, wall, stained);
    }
  }
  if (b.base > 0) g.horizontal(b, b.base, roof, false);
  if (!(pitched && addHipRoof(g, b, roof))) g.horizontal(b, b.height, roof);
}

function addWall(
  g: GeometryBuilder,
  p: Vec3,
  q: Vec3,
  bottom: number,
  b: Building,
  floors: number,
  wall: Color,
  stained: Color,
): void {
  const dx = q[0] - p[0];
  const dz = q[2] - p[2];
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return;
  const nx = -dz / length;
  const nz = dx / length;
  const bays = b.base > 0 || length < 2.4 ? -1 : Math.max(1, Math.round(length / BAY_WIDTH));
  const levels = b.base > 0 ? [bottom, b.height] : [bottom, STAIN_HEIGHT, b.height];
  let below: [number, number] | null = null;
  levels.forEach((y, i) => {
    const color = b.base === 0 && i === 0 ? stained : wall;
    const v = bays < 0 ? -1 : (Math.max(0, y) / b.height) * floors;
    const left = g.vertex(p[0], p[1] + y, p[2], nx, 0, nz, color, bays < 0 ? -1 : 0, v);
    const right = g.vertex(q[0], q[1] + y, q[2], nx, 0, nz, color, bays, v);
    if (below) {
      g.triangle(below[0], below[1], right);
      g.triangle(below[0], right, left);
    }
    below = [left, right];
  });
}

/** Four-sided roof over a building that is close to a rectangle. */
function addHipRoof(g: GeometryBuilder, b: Building, color: Color): boolean {
  const ring = signedArea(b.outer) > 0 ? [...b.outer].reverse() : [...b.outer];
  const side = (i: number): number => Math.hypot(ring[(i + 1) % 4]![0] - ring[i]![0], ring[(i + 1) % 4]![2] - ring[i]![2]);
  for (let i = 0; i < 4; i++) {
    const a = ring[i]!, o = ring[(i + 1) % 4]!, c = ring[(i + 2) % 4]!;
    const cos = ((a[0] - o[0]) * (c[0] - o[0]) + (a[2] - o[2]) * (c[2] - o[2])) / (side(i) * side((i + 1) % 4));
    if (!(Math.abs(cos) < 0.35)) return false;
  }
  // Start on a long side, so that the ridge runs along it.
  if (side(0) + side(2) < side(1) + side(3)) ring.push(ring.shift()!);
  const long = (side(0) + side(2)) / 2;
  const short = (side(1) + side(3)) / 2;
  if (short > 22) return false;
  const y = b.height;
  const top = y + Math.min(2.4, short * 0.22);
  const inset = Math.min(0.5, short / 2 / long);
  const corner = (i: number): [number, number, number] => [ring[i]![0], ring[i]![1] + y, ring[i]![2]];
  const ridge = (t: number): [number, number, number] => {
    const mix = (k: 0 | 2): number =>
      ((ring[0]![k] + ring[3]![k]) * (1 - t) + (ring[1]![k] + ring[2]![k]) * t) / 2;
    return [mix(0), ring[0]![1] + top, mix(2)];
  };
  const r0 = ridge(inset);
  const r1 = ridge(1 - inset);
  g.face([corner(0), corner(1), r1, r0], color);
  g.face([corner(2), corner(3), r0, r1], color);
  g.face([corner(1), corner(2), r1], color);
  g.face([corner(3), corner(0), r0], color);
  return true;
}
