/**
 * Pieces of the landmarks, in metres, seen from the front: X goes to the right,
 * Y up and Z towards the viewer. The renderer and the physics read the same
 * list, so what is drawn and what is solid always match.
 */
export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/** 'wall' stops everything; 'post' also stops everything, but the camera ignores it. */
export type Solid = 'wall' | 'post';

/** Rotation around a vertical axis, applied before the piece is put in place. */
export interface Turn {
  x: number;
  z: number;
  angle: number;
}

interface Common {
  color: number;
  solid?: Solid;
  turn?: Turn;
}

/** Outline on the ground that rises to a copy of itself, which may be smaller. */
export interface Prism extends Common {
  shape: 'prism';
  /** Convex, points as [x, z]. */
  ring: P2[];
  y0: number;
  y1: number;
  /** Size of the top in X and Z, from its centre. */
  top: P2;
  /** Also visible from below. */
  under: boolean;
  tiles: boolean;
}

/** Upright outline with a thickness, as in a pediment. */
export interface Plate extends Common {
  shape: 'plate';
  /** Points as [x, y], counterclockwise seen from the front. */
  ring: P2[];
  z0: number;
  z1: number;
  /** Also visible from behind. */
  back: boolean;
}

/** Flat piece that is visible from both sides, as in a flag or a leaf. A solid one can be walked on. */
export interface Sheet extends Common {
  shape: 'sheet';
  points: P3[];
  /** Draws small square floor tiles. */
  floor?: true;
}

/** Invisible slope that makes stairs easy to climb. */
export interface Ramp extends Common {
  shape: 'ramp';
  x0: number;
  x1: number;
  back: { z: number; y: number };
  front: { z: number; y: number };
}

export type Part = Prism | Plate | Sheet | Ramp;

export interface EngravedText {
  text: string;
  y: number;
  x: number;
  z: number;
  width: number;
  height: number;
  /** Colours of a painted sign. Without them, the letters are carved in a white wall. */
  background?: string;
  ink?: string;
  turn?: Turn;
}

export interface LandmarkModel {
  parts: Part[];
  texts?: EngravedText[];
}

/** Pieces that stand on the ground start below it, because the ground slopes. */
export const SUNK = -1.2;

type PrismOptions = Partial<Pick<Prism, 'solid' | 'top' | 'under' | 'tiles' | 'turn'>>;

/** Box around x and z, from y0 to y1. */
export function box(x: number, z: number, y0: number, y1: number, width: number, depth: number, color: number, o: PrismOptions = {}): Prism {
  const w = width / 2;
  const d = depth / 2;
  const ring: P2[] = [[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]];
  return { shape: 'prism', ring, y0, y1, top: [1, 1], under: false, tiles: false, color, ...o };
}

/** Evenly spaced values from one end to the other, both included. */
export const series = (count: number, from: number, to: number): number[] =>
  Array.from({ length: count }, (_, i) => (count === 1 ? (from + to) / 2 : from + ((to - from) * i) / (count - 1)));

/** Upright cylinder or cone with a radius at each end. */
export function round(x: number, z: number, y0: number, y1: number, r0: number, r1: number, color: number, sides = 8, o: PrismOptions = {}): Prism {
  const ring = Array.from({ length: sides }, (_, i): P2 => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    return [x + Math.cos(a) * r0, z + Math.sin(a) * r0];
  });
  return { shape: 'prism', ring, y0, y1, top: [r1 / r0, r1 / r0], under: false, tiles: false, color, ...o };
}

export const plate = (ring: P2[], z0: number, z1: number, color: number, o: Partial<Pick<Plate, 'back' | 'solid' | 'turn'>> = {}): Plate =>
  ({ shape: 'plate', ring, z0, z1, back: false, color, ...o });

export const sheet = (points: P3[], color: number, o: Partial<Pick<Sheet, 'solid' | 'floor' | 'turn'>> = {}): Sheet => ({ shape: 'sheet', points, color, ...o });

/** Rectangle around x, from y0 to y1. */
export const rect = (x: number, y0: number, y1: number, width: number): P2[] =>
  [[x - width / 2, y0], [x + width / 2, y0], [x + width / 2, y1], [x - width / 2, y1]];

/** Rectangle with a round top. The height includes the arch. */
export function arch(x: number, y0: number, y1: number, width: number, steps = 6): P2[] {
  const r = width / 2;
  // A half circle has no straight sides, and repeated points would spoil the normal.
  const points: P2[] = y1 - r - y0 > 0.01 ? [[x - r, y0], [x + r, y0]] : [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI;
    points.push([x + Math.cos(a) * r, y1 - r + Math.sin(a) * r]);
  }
  return points;
}

export const triangle = (x: number, y: number, width: number, height: number): P2[] =>
  [[x - width / 2, y], [x + width / 2, y], [x, y + height]];

export function ellipse(x: number, y: number, rx: number, ry: number, sides = 12): P2[] {
  return Array.from({ length: sides }, (_, i): P2 => {
    const a = (i / sides) * Math.PI * 2;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  });
}

/** Band along a line in the plane of the front. */
export function beam(a: P2, b: P2, thickness: number, z0: number, z1: number, color: number): Plate {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const nx = (-(b[1] - a[1]) / l) * thickness;
  const ny = ((b[0] - a[0]) / l) * thickness;
  return plate([a, b, [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], z0, z1, color, { back: true });
}

/** Steps from the ground up to `height`, at `back`, with the first one furthest away. */
export function stairs(x: number, back: number, depth: number, height: number, width: number, color: number): Part[] {
  const count = Math.max(1, Math.round(height / 0.17));
  const rise = height / count;
  const run = depth / count;
  const parts: Part[] = [];
  for (let i = 0; i < count; i++) {
    const reach = depth - i * run;
    parts.push(box(x, back + reach / 2, i ? i * rise : SUNK, (i + 1) * rise, width, reach, color));
  }
  parts.push({
    shape: 'ramp', x0: x - width / 2, x1: x + width / 2, color, solid: 'wall',
    back: { z: back, y: height }, front: { z: back + depth, y: rise },
  });
  return parts;
}

export interface WindowStyle {
  frame: number;
  pane: number;
  /** Panes in each direction. */
  grid?: P2;
  border?: number;
}

/** Framed window on a wall at `z`. */
export function windowPane(x: number, y0: number, y1: number, width: number, z: number, style: WindowStyle, arched = false): Part[] {
  const border = style.border ?? 0.12;
  const outline = arched ? arch : rect;
  const parts: Part[] = [
    plate(outline(x, y0 - border, y1 + border, width + 2 * border), z, z + 0.06, style.frame),
    plate(outline(x, y0, y1, width), z + 0.06, z + 0.07, style.pane),
  ];
  const [cols, rows] = style.grid ?? [1, 1];
  for (let i = 1; i < cols; i++) parts.push(plate(rect(x - width / 2 + (width * i) / cols, y0, y1 - (arched ? width * 0.2 : 0), 0.06), z + 0.07, z + 0.1, style.frame));
  for (let i = 1; i < rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows;
    parts.push(plate(rect(x, y - 0.03, y + 0.03, width), z + 0.07, z + 0.1, style.frame));
  }
  return parts;
}

/** Turns pieces around a vertical axis. */
export const turned = (parts: Part[], x: number, z: number, angle: number): Part[] => parts.map((p) => ({ ...p, turn: { x, z, angle } }));

/** Dome made of a few rings. */
export function dome(x: number, z: number, y: number, radius: number, height: number, color: number, sides = 10): Part[] {
  const levels = [0, 0.5, 0.82, 1];
  const radii = [1, 0.84, 0.5, 0.06];
  return levels.slice(1).map((l, i) => round(x, z, y + levels[i]! * height, y + l * height, radius * radii[i]!, radius * radii[i + 1]!, color, sides));
}

export const cross = (x: number, z: number, y: number, size: number, color: number): Part[] => [
  box(x, z, y, y + size, size * 0.12, size * 0.12, color),
  box(x, z, y + size * 0.6, y + size * 0.72, size * 0.62, size * 0.12, color, { under: true }),
];
