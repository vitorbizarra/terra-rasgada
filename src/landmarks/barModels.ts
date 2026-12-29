import { SUNK, arch, beam, box, ellipse, plate, rect, round, sheet, triangle, windowPane } from './parts.ts';
import type { LandmarkModel, P2, Part, Prism } from './parts.ts';

const RED = 0xd3232a;
const DARK_RED = 0xa81b22;
const GREY = 0x7d8184;
const DARK_GREY = 0x4c5054;
const BLACK = 0x1e2022;
const CREAM = 0xe6dcc6;
const WOOD = 0x8a5230;
const LEAF = 0x5f8f3e;
const CLAY = 0xb65a38;
const YELLOW = 0xf0c52e;
const FELT = 0x2a7a4b;

const series = (count: number, from: number, to: number): number[] =>
  Array.from({ length: count }, (_, i) => (count === 1 ? (from + to) / 2 : from + ((to - from) * i) / (count - 1)));

/** Upright prism over any convex ring. */
const block = (ring: P2[], y0: number, y1: number, color: number, o: Partial<Pick<Prism, 'solid' | 'under'>> = {}): Prism =>
  ({ shape: 'prism', ring, y0, y1, top: [1, 1], under: false, tiles: false, color, ...o });

function widen(ring: P2[], by: number): P2[] {
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  return ring.map(([x, z]): P2 => {
    const d = Math.hypot(x - cx, z - cz);
    return [cx + ((x - cx) * (d + by)) / d, cz + ((z - cz) * (d + by)) / d];
  });
}

/** Red plastic table with four chairs. */
function tableSet(x: number, z: number, y = 0): Part[] {
  const parts: Part[] = [
    box(x, z, y + 0.68, y + 0.73, 0.78, 0.78, RED, { under: true }),
    box(x, z, y, y + 0.68, 0.5, 0.5, DARK_RED, { top: [1.3, 1.3], solid: 'post' }),
  ];
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
    const cx = x + dx * 0.72;
    const cz = z + dz * 0.72;
    parts.push(
      box(cx, cz, y, y + 0.42, 0.36, 0.36, DARK_RED, { solid: 'post' }),
      box(cx, cz, y + 0.42, y + 0.46, 0.44, 0.44, RED),
      box(cx + dx * 0.2, cz + dz * 0.2, y + 0.46, y + 0.88, dx ? 0.05 : 0.42, dz ? 0.05 : 0.42, RED),
    );
  }
  return parts;
}

export const barTables = (): LandmarkModel => ({ parts: tableSet(0, 0) });

function plant(x: number, z: number, y: number, r: number): Part[] {
  return Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + x;
    const cos = Math.cos(a), sin = Math.sin(a);
    const at = (d: number, h: number, s: number) => [x + cos * d - sin * s, y + h, z + sin * d + cos * s] as const;
    return sheet([at(0, 0, 0), at(r * 0.5, r * 0.8, r * 0.14), at(r, r * 0.5, 0), at(r * 0.5, r * 0.8, -r * 0.14)], LEAF);
  });
}

const pot = (x: number, z: number, size = 1): Part[] => [
  round(x, z, SUNK, 0.55 * size, 0.24 * size, 0.36 * size, 0x8d8a83, 8, { solid: 'post' }),
  ...plant(x, z, 0.5 * size, 0.85 * size),
];

/**
 * Corner bar, open to the street, under two floors of a grey building. X follows
 * the square, and the corner with Rua Cesário Mota is on the left.
 */
export function cornerBar(): LandmarkModel {
  const room: P2[] = [[-4.25, 0], [6.25, 0], [7.77, -7.34], [-4.73, -7.34], [-5.84, -1.96], [-5.55, -0.55]];
  const floor = 0.22;
  const shutters = { frame: 0xb8b2a2, pane: 0x3a4043, grid: [1, 5] as P2, border: 0.16 };
  const parts: Part[] = [
    block(widen(room, 0.05), SUNK, floor, 0xcdbf9f, { solid: 'wall' }),
    // Red band over the openings. Its underside is the ceiling.
    block(widen(room, 0.18), 2.85, 3.95, RED, { solid: 'wall', under: true }),
    block(widen(room, 0.75), 3.95, 4.15, DARK_GREY, { under: true }),
    block(room, 4.15, 10.5, GREY, { solid: 'wall' }),
    block(widen(room, 0.3), 7.2, 7.4, DARK_GREY, { under: true }),
    block(widen(room, 0.35), 10.5, 10.8, DARK_GREY, { under: true }),
    ...[-2.2, 1.4, 4.6].flatMap((x) => [...windowPane(x, 4.9, 6.4, 1.7, 0, shutters), ...windowPane(x, 8, 9.5, 1.7, 0, shutters)]),
    // Pillars, with the corner open on both sides.
    ...([[-5.35, -2.1, 0.55], [-3.9, -0.3, 0.6], [0.1, -0.3, 0.6], [3.2, -0.3, 0.55], [5.95, -0.3, 0.55]] as const)
      .map(([x, z, w]) => box(x, z, SUNK, 2.85, w, 0.55, RED, { solid: 'post' })),
    // Closed sides and the back, with patterned tiles up to the middle.
    block([[5.95, -0.2], [6.25, -0.2], [7.75, -7.34], [7.45, -7.34]], SUNK, 2.85, CREAM, { solid: 'wall' }),
    block([[-5.6, -3], [-5.35, -3], [-4.45, -7.34], [-4.7, -7.34]], SUNK, 2.85, RED, { solid: 'wall' }),
    plate(rect(1.5, floor, 2.85, 12.4), -7.34, -7.26, CREAM),
    plate(rect(1.5, floor, 1.4, 12.4), -7.26, -7.24, 0x9fb0b8),
    ...series(12, -4, 7).map((x) => plate(rect(x, floor, 1.4, 0.05), -7.24, -7.23, 0x7f929c)),
    // Barred gate beside the pillar at the end.
    box(4.6, -0.3, floor, 0.35, 2.3, 0.06, BLACK),
    box(4.6, -0.3, floor, 2.8, 2.3, 0.05, BLACK, { top: [1, 1], solid: 'wall' }),
    ...series(9, 3.6, 5.6).map((x) => box(x, -0.24, floor, 2.8, 0.05, 0.05, 0x55595c)),
    // Counter with stools, shelf with bottles, fridge and freezer.
    box(2.6, -4.7, floor, 1.2, 5, 0.65, WOOD, { solid: 'wall' }),
    box(2.6, -4.65, 1.2, 1.27, 5.2, 0.85, CREAM, { under: true }),
    ...[0.8, 2, 3.2, 4.4].flatMap((x) => [round(x, -3.8, floor, 0.9, 0.05, 0.05, BLACK, 5, { solid: 'post' }), round(x, -3.8, 0.9, 0.98, 0.2, 0.2, RED, 8, { under: true })]),
    ...[1.6, 2.05, 2.5].flatMap((y) => [
      box(2.6, -7.05, y - 0.05, y, 4.8, 0.35, WOOD, { under: true }),
      ...series(11, 0.6, 4.6).map((x, i) => round(x, -7.05, y, y + 0.24 + (i % 3) * 0.04, 0.05, 0.03, [0x3f6b3a, 0x8a4a1f, 0xd8d2bc, 0x6b2420][(i + Math.round(y * 10)) % 4]!, 5)),
    ]),
    box(6.2, -6.4, floor, 2.3, 0.9, 0.8, RED, { solid: 'wall' }),
    plate(rect(6.2, 0.5, 2, 0.7), -6, -5.98, 0xbcd0d6),
    box(-1.9, -0.75, floor, 1.05, 1.2, 0.7, YELLOW, { solid: 'wall' }),
    box(-1.9, -0.75, 1.05, 1.1, 1.24, 0.74, 0xe9f0f2),
    ...tableSet(-2.6, -3.1, floor),
    ...tableSet(-2.4, -5.6, floor),
    round(3.2, 0.35, SUNK, 0.8, 0.22, 0.28, RED, 8, { solid: 'post' }),
    round(3.2, 0.35, 0.8, 0.86, 0.3, 0.26, BLACK, 8),
  ];
  return {
    parts,
    texts: [
      { text: 'BAR E LANCHES', x: 1.5, y: 3.4, z: 0.16, width: 4.4, height: 0.7, background: '#1e2022', ink: '#ffffff' },
      { text: 'PORÇÕES', x: 5.2, y: 3.4, z: 0.16, width: 1.5, height: 0.6, background: '#f0c52e', ink: '#5a1d12' },
      { text: 'SALGADOS', x: -2.4, y: 3.4, z: 0.16, width: 1.6, height: 0.6, background: '#f0c52e', ink: '#5a1d12' },
    ],
  };
}

/** Blind side of the building of the bar: peeling plaster over old salmon paint. */
export function muralWall(): LandmarkModel {
  const w = 20.9;
  const blob = (x: number, y: number, rx: number, ry: number, color: number): Part => plate(ellipse(x, y, rx, ry, 7), 0.06, 0.075, color);
  const blobs = (color: number, list: [x: number, y: number, rx: number, ry: number][]): Part[] => list.map((b) => blob(...b, color));
  return {
    parts: [
      plate(rect(0, SUNK, 5.4, w), 0, 0.06, 0xcf7a68),
      plate(rect(0, 5.4, 10.4, w), 0, 0.05, 0xd8cfc2),
      ...blobs(0xcf7a68, [[-8, 5.5, 2, 0.6], [-3, 5.3, 2.4, 0.5], [3, 5.6, 2, 0.7], [8, 5.2, 2.2, 0.5]]),
      ...blobs(0x9a8f84, [[-6.5, 8.6, 0.8, 0.5], [2.4, 9.2, 1.1, 0.4], [7.2, 7.4, 0.6, 0.9]]),
      ...blobs(0xe5dccf, [[-7.4, 2.8, 1, 0.5], [-1.6, 3.6, 0.8, 0.7], [5.4, 2.6, 0.9, 0.6]]),
      blob(5.8, 9.4, 1.2, 0.4, 0x9c5a3c),
      // Graffiti, only shapes.
      ...([[-4.6, 1.4, 0x5fa3c4], [-2.9, 1.2, 0xf1ece0], [1.4, 1.5, 0x6b4a86], [3.1, 1.3, 0x5fa3c4], [7.6, 1.4, 0xf1ece0]] as const)
        .map(([x, y, c]) => blob(x, y, 0.65, 0.4, c)),
      box(-3.8, 0.12, 0, 3.4, 0.12, 0.12, 0xe6e2d8),
    ],
  };
}

/** Flower stand: a small blue house with a tiled roof and plants all around. */
export function flowerKiosk(): LandmarkModel {
  const blue = 0x2c5c9c;
  const flowers = [0xe0457b, YELLOW, 0xf1ece0, 0xe8762c, 0x9a55b0];
  const boxes: P2[] = [[-2.3, 3.1], [-1.4, 3.3], [1.5, 3.3], [2.4, 3.1], [3.2, 2.2], [3.3, 0.9], [-3.1, 1.2]];
  return {
    parts: [
      box(0, 0, SUNK, 0.12, 5, 4.8, 0x9c958a, { solid: 'wall' }),
      box(0, 0, 0.12, 2.6, 4.2, 4, blue, { solid: 'wall' }),
      ...[1, -1].map((side) => plate(triangle(0, 2.6, 4.2, 0.95), side > 0 ? 1.8 : -2, side > 0 ? 2 : -1.8, blue, { back: true })),
      beam([-2.65, 2.35], [0, 3.55], 0.13, -2.4, 2.45, CLAY),
      beam([0, 3.55], [2.65, 2.35], 0.13, -2.4, 2.45, CLAY),
      // Door between white shutters, under the awning.
      plate(rect(0, 0.12, 2, 1.1), 2, 2.03, BLACK),
      ...[-0.85, 0.85].flatMap((x) => windowPane(x, 0.3, 2, 0.5, 2, { frame: 0xeee6d4, pane: 0xcfc6b2, grid: [1, 5], border: 0.05 })),
      ...series(7, -1.5, 1.5).map((x, i) => sheet([[x - 0.25, 2.35, 2.02], [x + 0.25, 2.35, 2.02], [x + 0.25, 1.95, 3.15], [x - 0.25, 1.95, 3.15]], i % 2 ? 0xe9c9c4 : 0xb8434a)),
      // Crates with flowers.
      ...boxes.flatMap(([x, z], i) => [
        box(x, z, SUNK, 0.3, 0.8, 0.5, WOOD, { solid: 'post' }),
        ...[-0.25, 0, 0.25].map((d, k) => round(x + d, z, 0.3, 0.62, 0.1, 0.16, k === 1 ? LEAF : flowers[(i + k) % flowers.length]!, 5)),
      ]),
      ...pot(-3.6, 3.4, 1.1), ...pot(4.2, 3.5, 1.2), ...pot(6.6, 3.4, 0.9), ...pot(4.4, -1, 0.9),
    ],
    texts: [{ text: 'FLORICULTURA', x: 0, y: 2.62, z: 2.03, width: 2.5, height: 0.36, background: '#2c5c9c', ink: '#f4f7fb' }],
  };
}

function poolTable(x: number, z: number): Part[] {
  const balls = [0xf1ece0, RED, YELLOW, 0x2c5c9c, 0x1e2022, 0xe8762c];
  return [
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(x + sx * 0.95, z + sz * 0.45, 0, 0.62, 0.16, 0.16, 0x4d2a18))),
    box(x, z, 0, 0.62, 2.1, 1.05, 0x4d2a18, { top: [1.1, 1.15], solid: 'wall' }),
    box(x, z, 0.62, 0.84, 2.5, 1.4, WOOD, { under: true, solid: 'wall' }),
    box(x, z, 0.84, 0.85, 2.2, 1.1, FELT),
    ...[-1.08, 0, 1.08].flatMap((dx) => [-0.53, 0.53].map((dz) => round(x + dx, z + dz, 0.85, 0.86, 0.075, 0.075, BLACK, 7))),
    ...balls.map((c, i) => round(x - 0.7 + ((i * 7) % 5) * 0.32, z - 0.3 + ((i * 3) % 4) * 0.19, 0.85, 0.91, 0.035, 0.025, c, 6)),
    // Cue on the table and the lamp above it.
    beam([x - 0.5, 0.87], [x + 0.8, 0.87], 0.025, z + 0.2, z + 0.225, CREAM),
    box(x, z, 2.05, 2.25, 1.5, 0.5, 0x2a5a3c, { top: [0.85, 0.5], under: true }),
    box(x, z, 2.03, 2.05, 1.35, 0.4, 0xfff0c0, { under: true }),
    ...[-0.5, 0.5].map((d) => box(x + d, z, 2.25, 3, 0.02, 0.02, BLACK)),
  ];
}

/**
 * Garage of the bar: a walled yard behind a barred gate, with tables in front
 * and the pool tables under a metal roof at the back. The origin is on the gate.
 */
export function billiardGarage(): LandmarkModel {
  const half = 5.7;
  const depth = 17;
  const shed = -8;
  const concrete = 0xa9a49a;
  const wall = 0xb3aa9c;
  const floor = 0.1;
  const bars = (x: number, z: number, width: number, along: boolean): Part[] => [
    box(x, z, 0.1, 2.5, along ? width : 0.05, along ? 0.05 : width, BLACK, { solid: 'wall', top: [1, 1] }),
  ];
  return {
    parts: [
      // The lot slopes down to the back, so the floor is solid.
      box(0, -depth / 2, SUNK, floor, 2 * half, depth, concrete, { solid: 'wall' }),
      // Front: dark walls on both sides of the open gate.
      box(-4.45, 0, SUNK, 2.5, 2.5, 0.25, DARK_GREY, { solid: 'wall' }),
      box(4.2, 0, SUNK, 2.8, 3, 0.25, DARK_GREY, { solid: 'wall' }),
      plate(arch(4.7, 0, 2.3, 1.1), 0.125, 0.14, BLACK),
      ...[-3.15, 2.65].map((x) => box(x, 0, SUNK, 2.8, 0.16, 0.16, BLACK, { solid: 'post' })),
      box(-0.25, 0, 2.7, 2.8, 5.9, 0.1, BLACK, { under: true }),
      ...bars(-3.15, -1.45, 2.7, false), ...bars(2.65, -1.45, 2.7, false),
      ...[-half, half].map((x) => box(x, -depth / 2, SUNK, 2.6, 0.22, depth, wall, { solid: 'wall' })),
      box(0, -depth, SUNK, 3.4, 2 * half, 0.22, wall, { solid: 'wall' }),
      // Roof at the back.
      ...[-half + 0.35, 0, half - 0.35].map((x) => round(x, shed, SUNK, 3.05, 0.08, 0.08, DARK_GREY, 6, { solid: 'post' })),
      box(0, (shed - depth) / 2, 3.05, 3.2, 2 * half + 0.3, depth + shed + 0.8, 0x9aa0a3, { under: true, solid: 'wall' }),
      ...series(12, -half, half).map((x) => box(x, (shed - depth) / 2, 3.2, 3.26, 0.12, depth + shed + 0.8, 0x868c90)),
      ...poolTable(-2.7, -11), ...poolTable(2.6, -11), ...poolTable(-2.7, -14.4),
      ...tableSet(2.8, -14.6, floor), ...tableSet(-3.4, -5.2, floor), ...tableSet(0, -6.3, floor), ...tableSet(3.6, -4.8, floor),
      // Rack with cues and a drinks poster on the back wall.
      box(0, -16.8, 0.9, 1.05, 1.6, 0.12, WOOD), box(0, -16.8, 1.9, 2.05, 1.6, 0.12, WOOD),
      ...series(6, -0.65, 0.65).map((x) => box(x, -16.74, 0.6, 2.2, 0.035, 0.035, CREAM)),
      // Strings of lamps over the yard.
      ...[-3.6, -6.4].flatMap((z) => [
        box(0, z, 2.62, 2.64, 2 * half, 0.02, BLACK, { under: true }),
        ...series(9, -5, 5).map((x) => round(x, z, 2.48, 2.62, 0.06, 0.03, 0xffe08a, 5, { under: true })),
      ]),
    ],
    texts: [{ text: 'SINUCA', x: -4.45, y: 1.75, z: 0.14, width: 1.7, height: 0.45, background: '#d3232a', ink: '#ffffff' }],
  };
}
