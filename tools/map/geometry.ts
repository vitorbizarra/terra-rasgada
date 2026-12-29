import {
  ClipType,
  EndType,
  FillRule,
  JoinType,
  PolyPath64,
  PolyTree64,
  area,
  booleanOpWithPolyTree,
  difference,
  inflatePaths,
  intersect,
  rectClipLines,
  trimCollinear,
  union,
} from 'clipper2-ts';
import type { Path64, Paths64, Rect64 } from 'clipper2-ts';
import { insideArea } from '../../shared/area.ts';
import type { AreaRing } from '../../shared/area.ts';
import type { Bounds, Polygon, Vec3 } from '../../shared/mapFormat.ts';
import type { OsmElement } from './osm.ts';
import type { Terrain } from '../../shared/terrain.ts';
import type { LatLon, PlanePoint, Projection } from './projection.ts';

/**
 * Everything here runs on integer centimetres, where path.y holds Z. Integers
 * make the boolean operations robust and match the precision of the output.
 */
export type { Path64 as Path, Paths64 as Paths };
const CM = 100;
const ARC_TOLERANCE_CM = 6;

export interface Shape {
  outer: Path64;
  holes: Paths64;
}

export function toPath(points: PlanePoint[]): Path64 {
  return points.map((p) => ({ x: Math.round(p.x * CM), y: Math.round(p.z * CM) }));
}

export function rectPath(b: Bounds): Path64 {
  return toPath([
    { x: b.minX, z: b.minZ },
    { x: b.maxX, z: b.minZ },
    { x: b.maxX, z: b.maxZ },
    { x: b.minX, z: b.maxZ },
  ]);
}

export function toVec3(path: Path64, terrain: Terrain): Vec3[] {
  return path.map((p) => {
    const x = p.x / CM;
    const z = p.y / CM;
    return [x, Math.round(terrain.heightAt(x, z) * CM) / CM, z];
  });
}

export function toPolygon(shape: Shape, terrain: Terrain): Polygon {
  return { outer: toVec3(shape.outer, terrain), holes: shape.holes.map((h) => toVec3(h, terrain)) };
}

/** Grows closed paths by a distance in metres. */
export const grow = (paths: Paths64, by: number): Paths64 =>
  inflatePaths(paths, by * CM, JoinType.Miter, EndType.Polygon);

/** Area in square metres, without holes. */
export function shapeArea(shape: Shape): number {
  const holes = shape.holes.reduce((sum, h) => sum + Math.abs(area(h)), 0);
  return (Math.abs(area(shape.outer)) - holes) / CM ** 2;
}

/** Area centroid in metres. */
export function centroid(shape: Shape): PlanePoint {
  // Relative to the first point, so that far away shapes keep their precision.
  const o = shape.outer[0]!;
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (const ring of [shape.outer, ...shape.holes]) {
    const sign = ring === shape.outer ? 1 : -1;
    let ra = 0;
    let rx = 0;
    let ry = 0;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!;
      const q = ring[(i + 1) % ring.length]!;
      const cross = (p.x - o.x) * (q.y - o.y) - (q.x - o.x) * (p.y - o.y);
      ra += cross;
      rx += (p.x + q.x - 2 * o.x) * cross;
      ry += (p.y + q.y - 2 * o.y) * cross;
    }
    const s = sign * Math.sign(ra);
    a += s * ra;
    cx += s * rx;
    cy += s * ry;
  }
  return { x: (o.x + cx / (3 * a)) / CM, z: (o.y + cy / (3 * a)) / CM };
}

/** Runs a boolean operation and returns outer rings with their holes. */
function toShapes(op: ClipType, subject: Paths64, clip: Paths64 | null, rule: FillRule): Shape[] {
  const tree = new PolyTree64();
  booleanOpWithPolyTree(op, subject, clip, tree, rule);
  const shapes: Shape[] = [];
  const visit = (node: PolyPath64): void => {
    for (let i = 0; i < node.count; i++) {
      const outer = node.child(i);
      const holes: Paths64 = [];
      for (let j = 0; j < outer.count; j++) {
        const hole = outer.child(j);
        const ring = trimCollinear(hole.poly!);
        if (ring.length >= 3) holes.push(ring);
        visit(hole);
      }
      const ring = trimCollinear(outer.poly!);
      if (ring.length >= 3) shapes.push({ outer: ring, holes });
    }
  };
  visit(tree);
  return shapes;
}

/** Turns raw rings into valid shapes: fixes self-intersections, merges overlaps. */
export function cleanRings(outers: Paths64, inners: Paths64, minArea: number): Shape[] {
  const solid = union(outers, FillRule.EvenOdd);
  const shapes = inners.length
    ? toShapes(ClipType.Difference, solid, union(inners, FillRule.EvenOdd), FillRule.NonZero)
    : toShapes(ClipType.Union, solid, null, FillRule.NonZero);
  return shapes.filter((s) => shapeArea(s) >= minArea);
}

export const shapePaths = (shapes: Shape[]): Paths64 => shapes.flatMap((s) => [s.outer, ...s.holes]);
export const unite = (paths: Paths64): Paths64 => union(paths, FillRule.NonZero);
export const subtract = (a: Paths64, b: Paths64): Paths64 =>
  a.length && b.length ? difference(a, b, FillRule.NonZero) : a;
export const overlapArea = (a: Paths64, b: Paths64): number =>
  Math.abs(intersect(a, b, FillRule.NonZero).reduce((s, p) => s + area(p), 0)) / CM ** 2;

export function clipToBounds(paths: Paths64, bounds: Bounds): Shape[] {
  if (!paths.length) return [];
  return toShapes(ClipType.Intersection, paths, [rectPath(bounds)], FillRule.NonZero).filter(
    (s) => shapeArea(s) >= 0.05,
  );
}

export function clipLine(line: Path64, b: Bounds): Paths64 {
  const rect: Rect64 = { left: b.minX * CM, top: b.minZ * CM, right: b.maxX * CM, bottom: b.maxZ * CM };
  return rectClipLines(rect, [line]);
}

/** Pieces of a line that are inside a ring. */
export function clipLineToRing(line: Path64, ring: Path64): Paths64 {
  const area: AreaRing = ring.map((p) => [p.x, p.y]);
  const pieces: Paths64 = [];
  let piece: Path64 = [];
  const close = (): void => {
    if (piece.length >= 2) pieces.push(piece);
    piece = [];
  };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const cuts = [0, 1];
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % ring.length]!;
      const ex = q.x - p.x, ey = q.y - p.y;
      const cross = dx * ey - dy * ex;
      if (cross === 0) return;
      const t = ((p.x - a.x) * ey - (p.y - a.y) * ex) / cross;
      const u = ((p.x - a.x) * dy - (p.y - a.y) * dx) / cross;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
    });
    cuts.sort((s, t) => s - t);
    const at = (t: number): Path64[number] => ({ x: Math.round(a.x + dx * t), y: Math.round(a.y + dy * t) });
    for (let k = 1; k < cuts.length; k++) {
      const from = at(cuts[k - 1]!), to = at(cuts[k]!);
      if (from.x === to.x && from.y === to.y) continue;
      if (!insideArea(area, (from.x + to.x) / 2, (from.y + to.y) / 2)) {
        close();
        continue;
      }
      if (!piece.length) piece.push(from);
      piece.push(to);
    }
  }
  close();
  return pieces;
}

/** Polygon covering a line with the given total width in metres. */
export function bufferLine(line: Path64, width: number): Paths64 {
  return inflatePaths([line], (width * CM) / 2, JoinType.Round, EndType.Round, 2, ARC_TOLERANCE_CM);
}

/** Rounds the inner corners and fills the notches that are too tight for a curve of this radius in metres. */
export function roundCorners(paths: Paths64, radius: number): Paths64 {
  const by = (p: Paths64, d: number): Paths64 => inflatePaths(p, d * CM, JoinType.Round, EndType.Polygon, 2, 3);
  return by(by(paths, radius), -radius);
}

export const overlap = (a: Paths64, b: Paths64): Paths64 => (a.length && b.length ? intersect(a, b, FillRule.NonZero) : []);

export const circle = (x: number, z: number, radius: number): Path64 =>
  toPath(Array.from({ length: 24 }, (_, i) => ({ x: x + Math.cos((i / 24) * Math.PI * 2) * radius, z: z + Math.sin((i / 24) * Math.PI * 2) * radius })));

/**
 * Polygon covering a line with a different reach on each side, seen along its direction.
 * It is the usual buffer of the line moved to the middle of the two reaches.
 */
export function bufferSides(line: Path64, left: number, right: number): Paths64 {
  return bufferLine(shiftLine(line, (right - left) / 2), left + right);
}

/** Moves a line to its right by a distance in metres. */
function shiftLine(line: Path64, distance: number): Path64 {
  if (!distance) return line;
  const normals = line.slice(1).map((b, i) => {
    const a = line[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  });
  return line.map((p, i) => {
    const m = normals[i - 1] ?? normals[i]!;
    const n = normals[i] ?? m;
    // Mitre, limited so that a sharp bend does not throw the corner far away.
    const k = (distance * CM) / Math.max(0.5, 1 + m.x * n.x + m.y * n.y);
    return { x: Math.round(p.x + (m.x + n.x) * k), y: Math.round(p.y + (m.y + n.y) * k) };
  });
}

export type Outline = { outers: Paths64; inners: Paths64; wayIds: number[] };

/** Joins way pieces that share end points into closed rings. Null if any piece is left over. */
export function assembleRings(pieces: LatLon[][]): LatLon[][] | null {
  const key = (p: LatLon): string => `${p.lat},${p.lon}`;
  const open = pieces.filter((p) => p.length >= 2).map((p) => [...p]);
  const rings: LatLon[][] = [];
  while (open.length) {
    const ring = open.pop()!;
    while (key(ring[0]!) !== key(ring.at(-1)!)) {
      const end = key(ring.at(-1)!);
      const i = open.findIndex((p) => key(p[0]!) === end || key(p.at(-1)!) === end);
      if (i < 0) return null;
      const next = open.splice(i, 1)[0]!;
      if (key(next[0]!) !== end) next.reverse();
      ring.push(...next.slice(1));
    }
    rings.push(ring);
  }
  return rings;
}

const complete = (g: (LatLon | null)[] | undefined): LatLon[] | null =>
  g && g.every((p) => p !== null) ? g : null;

/** Reads the area of a closed way or multipolygon. Null if it cannot be closed. */
export function readOutline(el: OsmElement, projection: Projection): Outline | null {
  const project = (rings: LatLon[][]): Paths64 =>
    rings.map((r) => toPath(r.slice(0, -1).map(projection.toPlane))).filter((r) => r.length >= 3);

  if (el.type === 'way') {
    const g = complete(el.geometry);
    if (!g || g.length < 4) return null;
    const rings = assembleRings([g]);
    if (!rings) return null;
    return { outers: project(rings), inners: [], wayIds: [] };
  }

  const outerPieces: LatLon[][] = [];
  const innerPieces: LatLon[][] = [];
  const wayIds: number[] = [];
  for (const m of el.members ?? []) {
    if (m.type !== 'way') continue;
    const g = complete(m.geometry);
    if (!g) return null;
    if (m.role === 'inner') {
      innerPieces.push(g);
    } else if (m.role === 'outer' || m.role === '') {
      outerPieces.push(g);
      wayIds.push(m.ref);
    }
  }
  const outers = assembleRings(outerPieces);
  const inners = assembleRings(innerPieces);
  if (!outers?.length || !inners) return null;
  return { outers: project(outers), inners: project(inners), wayIds };
}
