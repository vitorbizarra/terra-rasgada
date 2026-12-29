import { BULB } from '../render/palette.ts';
import { SUNK, arch, beam, box, ellipse, plate, rect, round, series, sheet, triangle, turned, windowPane } from './parts.ts';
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

/** Plastic table with four chairs. */
function tableSet(x: number, z: number, y = 0, chair = RED): Part[] {
  const legs = chair === RED ? DARK_RED : BLACK;
  const parts: Part[] = [
    box(x, z, y + 0.68, y + 0.73, 0.78, 0.78, RED, { under: true }),
    box(x, z, y, y + 0.68, 0.5, 0.5, DARK_RED, { top: [1.3, 1.3], solid: 'post' }),
    ...drinks(x, z, y + 0.73),
  ];
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
    const cx = x + dx * 0.72;
    const cz = z + dz * 0.72;
    parts.push(
      box(cx, cz, y, y + 0.42, 0.36, 0.36, legs, { solid: 'post' }),
      box(cx, cz, y + 0.42, y + 0.46, 0.44, 0.44, chair),
      box(cx + dx * 0.2, cz + dz * 0.2, y + 0.46, y + 0.88, dx ? 0.05 : 0.42, dz ? 0.05 : 0.42, chair),
    );
  }
  return parts;
}

/** Bottle in a cooler sleeve and two cups. */
const drinks = (x: number, z: number, y: number): Part[] => [
  round(x + 0.1, z - 0.08, y, y + 0.2, 0.07, 0.07, 0xe8e2d8, 7),
  round(x + 0.1, z - 0.08, y + 0.2, y + 0.36, 0.035, 0.018, 0x4a2a16, 6),
  round(x - 0.16, z + 0.1, y, y + 0.12, 0.035, 0.045, 0xf07a2a, 6),
  round(x + 0.05, z + 0.2, y, y + 0.12, 0.035, 0.045, 0xf07a2a, 6),
];

/** Folding table of varnished wood with two folding chairs. */
function woodenSet(x: number, z: number, y: number): Part[] {
  const varnish = 0xc06a2c;
  const cross = (cx: number, cz: number, w: number, h: number, d: number): Part[] => [-d, d].flatMap((o) => [
    beam([cx - w, y], [cx + w, y + h], 0.05, cz + o - 0.02, cz + o + 0.02, WOOD),
    beam([cx - w, y + h], [cx + w, y], 0.05, cz + o - 0.02, cz + o + 0.02, WOOD),
  ]);
  return [
    box(x, z, y + 0.7, y + 0.74, 1.25, 0.75, varnish, { under: true }),
    box(x, z, y + 0.1, y + 0.7, 0.9, 0.5, WOOD, { solid: 'post', top: [0.02, 0.02] }),
    ...cross(x, z, 0.5, 0.7, 0.3),
    ...drinks(x, z, y + 0.74),
    ...[-1, 1].flatMap((side) => [
      box(x + side * 0.95, z, y + 0.42, y + 0.46, 0.4, 0.42, varnish, { under: true, solid: 'post' }),
      ...cross(x + side * 0.95, z, 0.18, 0.42, 0.18),
      box(x + side * 1.14, z, y + 0.46, y + 0.88, 0.04, 0.42, varnish),
    ]),
  ];
}

export const barTables = (): LandmarkModel => ({ parts: tableSet(0, 0, 0, BLACK) });

/** Table under a red parasol. */
export const umbrellaTable = (): LandmarkModel => ({
  parts: [
    ...tableSet(0, 0),
    round(0, 0, 0.73, 2.75, 0.03, 0.03, 0xd8d8d4, 6),
    round(0, 0, 2.25, 2.72, 1.5, 0.08, 0xd8434a, 8, { under: true }),
    round(0, 0, 2.1, 2.25, 1.5, 1.5, 0xb8323a, 8, { under: true }),
  ],
});

export function plant(x: number, z: number, y: number, r: number): Part[] {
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

const TILE = 0x93a4ae;

/** Patterned wall tiles up to eye level, on a wall at `z`. */
function tiles(x0: number, x1: number, y: number, z: number): Part[] {
  const size = 0.46;
  const top = y + 4 * size;
  const columns = Math.floor((x1 - x0) / size);
  return [
    plate([[x0, y], [x1, y], [x1, top], [x0, top]], z, z + 0.015, TILE),
    ...Array.from({ length: columns * 4 }, (_, i) => {
      const x = x0 + ((i % columns) + 0.5) * size;
      const cy = y + (Math.floor(i / columns) + 0.5) * size;
      const r = size * 0.4;
      const color = [0x5b6f7e, 0xd9d3c4, 0x9a5a50][(i + Math.floor(i / columns)) % 3]!;
      return plate([[x - r, cy], [x, cy - r], [x + r, cy], [x, cy + r]], z + 0.015, z + 0.02, color);
    }),
  ];
}

/** Tall wooden stool. */
const stool = (x: number, z: number, y: number): Part[] => [
  box(x, z, y, y + 0.74, 0.36, 0.36, 0x6a4426, { top: [0.7, 0.7], solid: 'post' }),
  round(x, z, y + 0.74, y + 0.8, 0.18, 0.18, WOOD, 8, { under: true }),
];

/** Fridge with a glass door and rows of drinks. */
const drinksFridge = (x: number, z: number, y: number, color: number): Part[] => [
  box(x, z, y, y + 2, 0.66, 0.6, color, { solid: 'post' }),
  plate(rect(x, y + 0.35, y + 1.72, 0.54), z + 0.3, z + 0.31, 0x2a3a40),
  ...series(4, y + 0.4, y + 1.4).flatMap((row, r) => [
    plate(rect(x, row - 0.03, row, 0.54), z + 0.31, z + 0.33, 0xc9ced0),
    ...series(5, x - 0.2, x + 0.2).map((at, i) => plate(rect(at, row, row + 0.2, 0.07), z + 0.31, z + 0.32, [RED, 0x3f8f4a, 0xe8762c, 0x3a5a8a][(i + r) % 4]!)),
  ]),
];

/** Round black sign with a yellow ring. */
const badge = (x: number, y: number, z: number): Part[] => [
  plate(ellipse(x, y, 0.5, 0.5, 16), z, z + 0.02, YELLOW),
  plate(ellipse(x, y, 0.45, 0.45, 16), z + 0.02, z + 0.03, BLACK),
  beam([x - 0.28, y - 0.3], [x + 0.28, y - 0.24], 0.05, z + 0.03, z + 0.04, 0xf1ece0),
];

/** Picture of fried snacks on the band of the bar. */
const picture = (x: number, width: number): Part[] => [
  plate(rect(x, 2.92, 3.88, width), 0.18, 0.2, 0xe9d25a),
  plate(rect(x, 2.92, 3.13, width), 0.2, 0.22, BLACK),
  plate(ellipse(x, 3.48, width * 0.42, 0.3, 12), 0.2, 0.21, 0x7fa34a),
  ...([[-0.24, 3.38], [0, 3.34], [0.24, 3.4], [-0.13, 3.58], [0.13, 3.6]] as const).map(([dx, y], i) =>
    plate(ellipse(x + dx * width, y, 0.13, 0.115, 9), 0.21, 0.22 + i * 0.002, i % 2 ? 0x9a5a24 : 0xb5702c)),
];

/**
 * Corner bar, open to the street, under two floors of a grey building. X follows
 * the square, and the corner with Rua Cesário Mota is on the left.
 */
export function cornerBar(): LandmarkModel {
  const room: P2[] = [[-4.25, 0], [6.25, 0], [7.77, -7.34], [-4.73, -7.34], [-5.84, -1.96], [-5.55, -0.55]];
  /** Bands go around the two streets and stop at the painted wall, on the right. */
  const slant = (7.77 - 6.25) / 7.34;
  const band = (by: number): P2[] => widen(room, by).map((p, i): P2 => (i === 1 || i === 2 ? [6.27 - p[1] * slant, p[1]] : p));
  const floor = 0.22;
  const hall = { x0: 1, back: -3.7 };
  const shutters = { frame: 0xb8b2a2, pane: 0x3a4043, grid: [1, 5] as P2, border: 0.16 };
  const parts: Part[] = [
    block(widen(room, 0.05), SUNK, floor, 0xcdbf9f, { solid: 'wall' }),
    // Red band over the openings. Its underside is the ceiling.
    block(band(0.18), 2.85, 3.95, RED, { solid: 'wall', under: true }),
    block(band(0.75), 3.95, 4.15, DARK_GREY, { under: true }),
    block(room, 4.15, 10.5, GREY, { solid: 'wall' }),
    block(band(0.3), 7.2, 7.4, DARK_GREY, { under: true }),
    block(band(0.35), 10.5, 10.8, DARK_GREY, { under: true }),
    ...[-2.2, 1.4, 4.6].flatMap((x) => [...windowPane(x, 4.9, 6.4, 1.7, 0, shutters), ...windowPane(x, 8, 9.5, 1.7, 0, shutters)]),
    ...[[-2.4, -1.7], [-2.2, -4.8], [3.4, -1.9], [3.6, -5.6]].map(([x, z]) => box(x!, z!, 2.72, 2.79, 1.2, 0.14, BULB, { under: true })),
    // Ceiling and pillars, with the corner open to both streets.
    block(room, 2.79, 2.86, CREAM, { under: true }),
    ...([[-5.35, -2.1, 0.55], [-3.7, -0.3, 0.9], [hall.x0, -0.3, 0.6], [5.95, -0.3, 0.55]] as const)
      .map(([x, z, w]) => box(x, z, SUNK, 2.85, w, 0.55, RED, { solid: 'post' })),
    box(-1.6, -0.2, floor, 2.85, 0.08, 0.08, BLACK, { solid: 'post' }),
    // Rolling shutter, half way up, and mats at both entrances.
    box(-2.45, -0.3, 2.3, 2.85, 1.65, 0.08, 0x3a3d40, { under: true }),
    ...series(4, 2.36, 2.76).map((y) => box(-2.45, -0.25, y, y + 0.03, 1.65, 0.03, 0x55595c)),
    box(-0.4, -0.6, floor, floor + 0.02, 1.3, 0.7, BLACK),
    ...turned([box(-4.45, -1.15, floor, floor + 0.02, 1.3, 0.7, BLACK)], -4.45, -1.15, -0.85),
    // Closed sides and the back, with patterned tiles.
    block([[5.95, -0.2], [6.25, -0.2], [7.75, -7.34], [7.45, -7.34]], SUNK, 2.85, CREAM, { solid: 'wall' }),
    block([[-5.6, -3], [-5.35, -3], [-4.45, -7.34], [-4.7, -7.34]], SUNK, 2.85, RED, { solid: 'wall' }),
    block([[-5.35, -3], [-5.32, -3], [-4.42, -7.34], [-4.45, -7.34]], floor, 2.79, CREAM),
    block([[-5.32, -3], [-5.3, -3], [-4.4, -7.34], [-4.42, -7.34]], floor, 2.05, TILE),
    plate(rect(1.5, floor, 2.85, 12.4), -7.34, -7.26, CREAM),
    ...tiles(-4.4, 7.4, floor, -7.26),
    // Hall behind the bars, on the right, with the wall that parts it from the bar.
    box(hall.x0 + 0.1, hall.back / 2, SUNK, 2.85, 0.15, -hall.back, CREAM, { solid: 'wall' }),
    ...turned(tiles(hall.x0 + 0.02, hall.x0 - 0.6 - hall.back, floor, hall.back), hall.x0 + 0.02, hall.back, -Math.PI / 2),
    box((hall.x0 + 6.8) / 2, hall.back, SUNK, 2.85, 6.8 - hall.x0, 0.15, CREAM, { solid: 'wall' }),
    ...series(6, 3.6, 5.2).map((x, i) => plate(rect(x, 0.7, 2.1, 0.32), hall.back + 0.08, hall.back + 0.1, i % 2 ? 0xf1ece0 : YELLOW)),
    ...[floor, 1.35, 2.7].map((y) => box((hall.x0 + 6) / 2, -0.3, y, y + 0.06, 6 - hall.x0, 0.06, BLACK, { under: true })),
    ...series(26, hall.x0 + 0.35, 5.65).map((x) => box(x, -0.3, floor, 2.8, 0.035, 0.035, BLACK)),
    { shape: 'ramp', x0: hall.x0, x1: 6, color: BLACK, solid: 'post', back: { z: -0.35, y: 2.8 }, front: { z: -0.25, y: 2.8 } },
    // Counter with a front of wooden slats, open on the left for who serves.
    box(-2, -3.1, floor, 1.2, 2, 0.6, WOOD, { solid: 'post' }),
    box(-1.3, -4.3, floor, 1.2, 0.6, 1.8, WOOD, { solid: 'post' }),
    ...series(17, -2.95, -1.05).map((x) => box(x, -2.79, floor, 1.2, 0.06, 0.03, 0xa9693c)),
    ...series(17, -5.15, -2.85).map((z) => box(-0.99, z, floor, 1.2, 0.03, 0.06, 0xa9693c)),
    box(-2, -3.08, 1.2, 1.26, 2.15, 0.78, 0xd9d0bd, { under: true }), box(-1.3, -4.4, 1.2, 1.26, 0.78, 1.9, 0xd9d0bd, { under: true }),
    // Glass case with snacks, and the till.
    box(-2.45, -3.05, 1.26, 1.72, 1, 0.5, 0xd3e2e6), box(-2.45, -3.05, 1.72, 1.76, 1.06, 0.56, 0x9aa0a3),
    ...[1.36, 1.55].flatMap((y) => series(6, -2.82, -2.08).map((x, i) => plate(ellipse(x, y, 0.06, 0.05, 6), -2.8, -2.785, i % 2 ? 0xb5702c : 0xd29a4a))),
    box(-1.35, -3.1, 1.26, 1.5, 0.36, 0.34, BLACK), box(-1.75, -3.02, 1.26, 1.62, 0.05, 0.05, BLACK), plate(rect(-1.75, 1.6, 1.82, 0.62), -3.03, -3, BLACK, { back: true }),
    ...[[-2.5, -2.4], [-1.5, -2.4], [-0.6, -4], [-0.6, -4.8]].flatMap(([x, z]) => stool(x!, z!, floor)),
    // Bottles from the floor of the shelf to the ceiling.
    box(-2.3, -7.1, floor, 0.9, 2.6, 0.45, WOOD, { solid: 'post' }),
    ...[0.9, 1.35, 1.8, 2.25].flatMap((y, row) => [
      box(-2.3, -7.08, y, y + 0.05, 2.6, 0.36, WOOD, { under: true }),
      ...series(13, -3.45, -1.15).map((x, i) => round(x, -7.05, y + 0.05, y + 0.31 + (i % 3) * 0.03, 0.05, 0.03, [0x3f6b3a, 0x8a4a1f, 0xd8d2bc, 0x6b2420][(i + row * 3) % 4]!, 5)),
    ]),
    ...drinksFridge(0.62, -1.25, floor, RED), ...drinksFridge(0.7, -6.9, floor, 0xd5d8d8),
    // Ice cream freezer by the big pillar, with a cardboard cone behind it.
    box(-2.75, -0.8, floor, 1.05, 0.9, 0.65, YELLOW, { solid: 'post' }), box(-2.75, -0.8, 1.05, 1.1, 0.94, 0.69, 0xe9f0f2),
    plate(ellipse(-2.75, 0.68, 0.2, 0.24, 9), -0.475, -0.46, 0x7a3a1c), plate(ellipse(-2.68, 0.76, 0.09, 0.1, 8), -0.46, -0.45, 0xf1ece0),
    plate([[-2.2, 1.15], [-2.02, 1.7], [-2.38, 1.7]], -1.3, -1.27, 0xd29a4a, { back: true }), plate(ellipse(-2.2, 1.82, 0.2, 0.2, 9), -1.3, -1.27, 0xf1ece0, { back: true }),
    ...tableSet(-4.5, -2.95, floor), ...tableSet(-4.05, -5.3, floor), ...tableSet(2.3, -5.4, floor), ...tableSet(4.9, -5.6, floor),
    ...pot(-4.05, -6.85, 0.8).map((p): Part => (p.shape === 'prism' ? { ...p, y1: p.y1 + floor } : p)),
    ...[-3, 0].map((x) => box(x, -4.2, 2.72, 2.79, 1.3, 0.14, 0xf6fbff, { under: true })),
    round(hall.x0 + 0.1, 0.35, SUNK, 0.8, 0.22, 0.28, RED, 8, { solid: 'post' }),
    round(hall.x0 + 0.1, 0.35, 0.8, 0.86, 0.3, 0.26, BLACK, 8),
    // Round signs and pictures of food on the red band.
    ...badge(2.2, 3.4, 0.18), ...turned(badge(-4.9, 3.4, 0.2), -4.9, -0.275, -0.4).map((p): Part => (p.shape === 'plate' ? { ...p, z0: p.z0 - 0.275, z1: p.z1 - 0.275 } : p)),
    ...picture(-1.6, 1.25), ...picture(5, 0.95),
  ];
  return {
    parts,
    texts: [
      { text: 'BAR', x: 2.2, y: 3.42, z: 0.225, width: 0.78, height: 0.36, background: '#1e2022', ink: '#ffffff' },
      { text: 'BAR', x: -4.9, y: 3.42, z: -0.03, width: 0.78, height: 0.36, background: '#1e2022', ink: '#ffffff', turn: { x: -4.9, z: -0.275, angle: -0.4 } },
      { text: 'SALGADOS', x: -1.6, y: 3.02, z: 0.23, width: 1.05, height: 0.2, background: '#1e2022', ink: '#f0c52e' },
      { text: 'PORÇÕES', x: 5, y: 3.02, z: 0.23, width: 0.8, height: 0.2, background: '#1e2022', ink: '#f0c52e' },
      { text: 'CAIXA', x: -1.75, y: 1.71, z: -2.99, width: 0.54, height: 0.18, background: '#1e2022', ink: '#ffffff' },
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
      // Barred window under a small metal awning, and two pipes. The street is on the left.
      ...windowPane(-6.6, 2.3, 3.7, 0.9, 0.07, { frame: 0x6a5a52, pane: BLACK, grid: [4, 1], border: 0.08 }),
      sheet([[-7.9, 4.5, 0.07], [-5.3, 4.5, 0.07], [-5.3, 3.85, 1.1], [-7.9, 3.85, 1.1]], 0x8c8780),
      ...[-7.8, -5.4].map((x) => box(x, 0.55, 3.8, 3.86, 0.05, 1, DARK_GREY)),
      box(-5, 0.14, 0, 4.4, 0.14, 0.14, 0xe6e2d8),
      box(-2.4, 0.14, 0, 3.2, 0.14, 0.14, 0xe6e2d8),
      plate(rect(-8.6, 1.7, 2.5, 0.6), 0.06, 0.1, 0xe6d8cc),
    ],
  };
}

const INK = 0x2a2c30;

/** Tag in one jagged line, on a wall at `z`. It spells nothing. */
export function tag(x: number, y: number, count: number, size: number, color: number, z = 0.15): Part[] {
  const heights = [0, 1, 0.35, 1.15, -0.1, 0.8, 0.45, 1, 0.1, 0.65, 0.2, 1.2];
  const at = (i: number): P2 => [x + i * size * 0.34, y + size * heights[(i + count) % heights.length]!];
  const line = Array.from({ length: count }, (_, i) => beam(at(i), at(i + 1), size * 0.1, z + 0.01, z + 0.03, color));
  return [...line, beam([x - 0.1, y - size * 0.25], [x + count * size * 0.34, y - size * 0.1], size * 0.08, z + 0.01, z + 0.03, color)];
}

/** Round letter with an outline. */
export const swell = (x: number, y: number, rx: number, ry: number, color: number, z = 0.15): Part[] => [
  plate(ellipse(x, y, rx + 0.07, ry + 0.07, 9), z, z + 0.015, INK),
  plate(ellipse(x, y, rx, ry, 9), z + 0.015, z + 0.03, color),
];

/** Wall behind the garden, painted all over. The bar is on its left. */
export function graffitiWall(): LandmarkModel {
  const pink = 0xe0489a;
  return {
    parts: [
      box(-7.5, 0, SUNK, 7.2, 7, 0.3, 0xdccdc4, { solid: 'wall' }),
      box(0, 0, SUNK, 5, 8, 0.3, 0xe2ddd4, { solid: 'wall' }),
      box(7.5, 0, SUNK, 3.4, 7, 0.3, 0xdedad0, { solid: 'wall' }),
      box(-7.5, 0, 7.2, 7.35, 7.1, 0.45, 0xa89a90), box(0, 0, 5, 5.15, 8.1, 0.45, 0xa89a90),
      plate(rect(-7.5, SUNK, 3, 6.9), 0.15, 0.16, 0xc9665c),
      plate(ellipse(-5.6, 5.8, 1.1, 0.5, 7), 0.15, 0.16, 0xc4b0a6),
      ...tag(-10.3, 1.5, 14, 0.75, 0xf1ece0), ...tag(-6.2, 1.2, 8, 0.6, 0x3a5a8a),
      ...tag(-3.6, 2.6, 13, 0.65, INK), ...tag(-3.5, 1.2, 9, 0.6, 0x3a5a8a), ...tag(1.4, 2.5, 10, 0.6, INK), ...tag(5, 2.4, 16, 0.55, 0x3a6a4a),
      // Pink heart with a grin.
      plate(ellipse(-0.45, 1.75, 0.52, 0.5, 10), 0.15, 0.17, pink), plate(ellipse(0.45, 1.75, 0.52, 0.5, 10), 0.15, 0.17, pink),
      plate([[0, 0.55], [0.93, 1.6], [0, 1.95], [-0.93, 1.6]], 0.15, 0.17, pink),
      plate(rect(0, 1.25, 1.5, 0.9), 0.17, 0.18, 0x7a2458),
      ...series(5, -0.34, 0.34).map((x) => plate(rect(x, 1.29, 1.46, 0.12), 0.18, 0.185, 0xf1ece0)),
      ...[-0.36, 0.36].map((x) => plate(ellipse(x, 1.8, 0.1, 0.13, 7), 0.17, 0.18, INK)),
      ...swell(2.4, 1.2, 0.6, 0.65, 0xf1ece0), ...swell(3.4, 1.25, 0.55, 0.7, 0xf0c52e), ...swell(4.4, 1.2, 0.6, 0.65, 0xf1ece0),
      ...swell(6.6, 1.3, 0.7, 0.6, 0x6fae7a), ...swell(7.8, 1.25, 0.6, 0.65, 0x5fa3c4), ...swell(8.9, 1.3, 0.6, 0.6, pink),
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

interface PoolColors {
  body: number;
  rim: number;
}

/** Pool table along the walls, on a floor at `y`. */
function poolTable(x: number, z: number, y: number, { body, rim }: PoolColors): Part[] {
  const balls = [0xf1ece0, RED, YELLOW, 0x2c5c9c, 0x1e2022, 0xe8762c];
  return turned([
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(x + sx * 1, z + sz * 0.48, y, y + 0.6, 0.22, 0.22, body, { solid: 'post' }))),
    box(x, z, y + 0.42, y + 0.62, 2.2, 1.15, body, { under: true }),
    box(x, z, y + 0.62, y + 0.82, 2.5, 1.4, rim, { under: true, solid: 'post' }),
    box(x, z, y + 0.82, y + 0.83, 2.2, 1.1, FELT),
    ...[-1.08, 0, 1.08].flatMap((dx) => [-0.53, 0.53].map((dz) => round(x + dx, z + dz, y + 0.83, y + 0.84, 0.075, 0.075, BLACK, 7))),
    ...balls.map((c, i) => round(x - 0.7 + ((i * 7) % 5) * 0.32, z - 0.3 + ((i * 3) % 4) * 0.19, y + 0.83, y + 0.89, 0.035, 0.025, c, 6)),
    beam([x - 0.5, y + 0.85], [x + 0.8, y + 0.85], 0.025, z + 0.2, z + 0.225, CREAM),
  ], x, z, Math.PI / 2);
}

/** Wire mesh between two corners, as a lattice of thin strips. */
function mesh(x0: number, x1: number, y0: number, y1: number, z: number, step = 0.24): Part[] {
  const parts: Part[] = [];
  const h = y1 - y0;
  const t = 0.012;
  for (let c = step / 2; c < x1 - x0 + h; c += step) {
    // Rising to the right, cut at the frame, and its mirror image.
    const from = Math.max(0, c - h);
    const to = Math.min(x1 - x0, c);
    if (to - from < 0.05) continue;
    for (const side of [1, -1]) {
      const at = (d: number, lift: number): readonly [number, number, number] =>
        [side > 0 ? x0 + d : x1 - d, Math.min(y1, y0 + (d - c) + h + lift), z];
      parts.push(sheet([at(from, 0), at(to, 0), at(to, t), at(from, t)], 0x6c7074));
    }
  }
  return parts;
}

/** Coil of razor wire along the top of a wall. */
export function coil(x0: number, x1: number, y: number, z: number): Part[] {
  const r = 0.24;
  const pitch = 0.34;
  const sides = 8;
  return Array.from({ length: Math.round(((x1 - x0) / pitch) * sides) }, (_, i) => {
    const at = (k: number, shift: number): readonly [number, number, number] => {
      const a = (k / sides) * Math.PI * 2;
      return [x0 + (k / sides) * pitch + shift, y + r + Math.sin(a) * r, z + Math.cos(a) * r];
    };
    return sheet([at(i, 0), at(i + 1, 0), at(i + 1, 0.025), at(i, 0.025)], 0xb9bdc0);
  });
}

/** Stacked beer crates with the necks of the bottles on top. */
function crates(x: number, z: number, y: number, count: number, color: number): Part[] {
  const h = 0.3;
  return [
    ...Array.from({ length: count }, (_, i) => box(x, z, y + i * h, y + (i + 1) * h - 0.025, 0.36, 0.5, i % 3 === 1 ? DARK_RED : color, { under: i > 0 })),
    box(x, z, y, y + count * h - 0.03, 0.32, 0.46, BLACK, { solid: 'post' }),
    ...[-0.09, 0.09].flatMap((dx) => [-0.15, 0, 0.15].map((dz) => round(x + dx, z + dz, y + count * h - 0.03, y + count * h + 0.05, 0.03, 0.02, 0x4a2a16, 5))),
  ];
}

/**
 * Garage of the bar: a long yard of cracked concrete, open to the sky, with low
 * metal roofs along both walls and a sliding gate. The origin is in the middle of
 * the front and the lot goes back from there. The garden of the flower stand is on the left.
 */
export function billiardGarage(): LandmarkModel {
  const half = 8;
  const depth = 30;
  const floor = 0.1;
  const outside = 0xb3aa9c;
  const white = 0xe6e9e6;
  /** Bluish, because the light from below is warm. */
  const metal = 0x93a6b4;
  const steel = 0xb4b8ba;
  /** The roof on the left runs from here to the back wall. */
  const start = -3;
  const length = depth + start;
  const left = -4.1;
  const right = 2;
  /** The gate closes the front from here to there. It is slid open to the left. */
  const gate = { x0: -3.4, x1: 1.2, slid: 3.6 };
  /** The roof on the right stops at the toilet. */
  const toilet = { x0: 4.3, z0: -10.6, z1: -7 };
  const roofs: P2[] = [[toilet.z1 + 0.4, -1], [-depth, toilet.z0 - 0.4]];

  /** Corrugated roof that goes up from a to b, seen from the front. */
  const roof = (a: P2, b: P2, z0: number, z1: number): Part[] => [
    { ...beam(a, b, 0.06, z0, z1, metal), solid: 'wall' },
    ...series(Math.round((z1 - z0) / 0.9), z0 + 0.3, z1 - 0.18).map((z) => beam([a[0], a[1] + 0.06], [b[0], b[1] + 0.06], 0.04, z - 0.18, z + 0.18, 0x9aa0a3)),
  ];
  /** Posts along the yard, with braces to the beam they hold. */
  const posts = (x: number, top: number, at: number[]): Part[] => at.flatMap((z, i) => [
    box(x, z, SUNK, top, 0.14, 0.14, i % 2 ? steel : DARK_GREY, { solid: 'post' }),
    ...turned([beam([x, top - 0.7], [x + 0.6, top - 0.05], 0.06, z - 0.03, z + 0.03, steel)], x, z, Math.PI / 2),
  ]);
  const bays = 27;
  /** Lattice girder under the edge of the roof on the left. */
  const girder = turned([
    beam([left, 2.28], [left + length, 2.28], 0.05, start - 0.03, start + 0.03, DARK_GREY),
    beam([left, 2.54], [left + length, 2.54], 0.05, start - 0.03, start + 0.03, DARK_GREY),
    ...Array.from({ length: bays }, (_, i) => {
      const x = left + (i * length) / bays;
      return beam([x, i % 2 ? 2.54 : 2.32], [x + length / bays, i % 2 ? 2.32 : 2.54], 0.03, start - 0.02, start + 0.02, DARK_GREY);
    }),
  ], left, start, Math.PI / 2);
  /** Rack for the cues: a narrow wooden frame on the wall. */
  const rack = (z: number): Part[] => [
    ...[-0.2, 0.2].map((d) => box(-half + 0.2, z + d, 0.95, 2.35, 0.08, 0.05, 0xb98a4e)),
    box(-half + 0.2, z, 2.3, 2.36, 0.1, 0.45, 0xb98a4e),
    box(-half + 0.2, z, 0.9, 1.15, 0.12, 0.45, DARK_GREY),
    ...[-0.08, 0.06].map((d) => box(-half + 0.2, z + d, 1.1, 2.3, 0.03, 0.03, CREAM)),
  ];
  /** Invisible collider of something see-through. */
  const barrier = (x0: number, x1: number, z: number): Part =>
    ({ shape: 'ramp', x0, x1, color: BLACK, solid: 'post', back: { z: z - 0.05, y: 2.7 }, front: { z: z + 0.05, y: 2.7 } });
  /** Sliding gate: a frame with large panes, filled with mesh. */
  const slidingGate = (x0: number, x1: number, z: number): Part[] => [
    ...series(5, x0 + 0.04, x1 - 0.04).map((x) => box(x, z, 0.16, 2.75, 0.07, 0.06, BLACK, { under: true })),
    ...[0.16, 0.85, 1.55, 2.2, 2.68].map((y) => box((x0 + x1) / 2, z, y, y + 0.07, x1 - x0, 0.06, BLACK, { under: true })),
    ...mesh(x0, x1, 0.2, 2.7, z),
    barrier(x0, x1, z),
  ];
  /** Decoration on the garden side of the wall on the left. X grows towards the street. */
  const gardenSide = (parts: Part[]): Part[] => turned(parts, 0, 0, -Math.PI / 2)
    .map((p) => ({ ...p, turn: { x: -half - 0.11, z: 0, angle: -Math.PI / 2 } }));
  const along = (x: number): number => x - half - 0.11;
  const tube = (x: number, y: number, z: number): Part => box(x, z, y, y + 0.06, 0.12, 1.2, 0xf6fbff, { under: true });
  const weeds = (x: number, z: number, r: number): Part[] => [
    round(x, z, floor, floor + 0.015, r, r * 0.8, 0x6f8a4a, 7),
    ...plant(x + 0.1, z, floor, 0.28),
  ];
  const crack = (x: number, z: number, l: number, angle: number): Part[] =>
    turned([box(x, z, floor, floor + 0.006, l, 0.05, 0x6e6b66)], x, z, angle);
  const barrel = (x: number, z: number): Part[] => [
    round(x, z, SUNK, floor + 0.88, 0.3, 0.3, 0x2456a0, 10, { solid: 'post' }),
    round(x, z, floor + 0.28, floor + 0.33, 0.32, 0.32, 0x1c4684, 10), round(x, z, floor + 0.6, floor + 0.65, 0.32, 0.32, 0x1c4684, 10),
  ];
  return {
    parts: [
      // The lot slopes down to the back, so the floor is solid.
      box(0, -depth / 2, SUNK, floor, 2 * half, depth, 0x9b978f, { solid: 'wall' }),
      // Front: a low wall with wire mesh, up to the gate.
      box(-half, 0, SUNK, 3.15, 0.4, 0.4, BLACK, { solid: 'wall' }),
      box((gate.x0 - half) / 2, 0, SUNK, 0.72, half + gate.x0, 0.2, BLACK, { solid: 'post' }),
      ...series(4, -half + 0.3, gate.x0 - 0.05).map((x) => box(x, 0, 0.7, 2.65, 0.06, 0.06, DARK_GREY)),
      box((gate.x0 - half) / 2, 0, 2.6, 2.65, half + gate.x0, 0.05, DARK_GREY, { under: true }),
      ...mesh(-half + 0.2, gate.x0, 0.72, 2.6, 0),
      barrier(-half, gate.x0, 0),
      ...coil(-half + 0.2, gate.x0, 2.62, 0),
      // The gate runs on a rail behind the mesh.
      ...[gate.x0, gate.x1].map((x) => box(x, 0, SUNK, 2.9, 0.12, 0.12, BLACK, { solid: 'post' })),
      box((gate.x0 - gate.slid + gate.x1) / 2, -0.24, floor, floor + 0.03, gate.x1 - gate.x0 + gate.slid, 0.06, 0x55595c),
      ...slidingGate(gate.x0 - gate.slid, gate.x1 - gate.slid, -0.24),
      // Grey wall up to the entrance of the register office, next door.
      box((gate.x1 + half) / 2, 0, SUNK, 2.75, half - gate.x1, 0.25, 0x5a5e63, { solid: 'wall' }),
      box((gate.x1 + half) / 2, 0.02, SUNK, 0.45, half - gate.x1, 0.25, DARK_GREY),
      box(half - 0.95, 0, 2.7, 3.05, 1.9, 0.25, 0x5a5e63, { solid: 'wall' }),
      plate(arch(half - 0.95, 0, 2.4, 1.1), 0.145, 0.16, BLACK),
      ...coil(gate.x1 + 0.1, half - 2, 2.72, 0),
      // Old meter cabin on the sidewalk, all scribbled.
      box(-half - 0.85, 0.05, SUNK, 1.75, 1, 1, 0x8e8c88, { solid: 'wall' }),
      box(-half - 0.85, 0.05, 1.75, 1.87, 1.25, 1.25, 0xa59b86, { under: true }),
      ...swell(-half - 1.05, 1.1, 0.2, 0.34, 0xf1ece0, 0.55), ...swell(-half - 0.65, 0.75, 0.2, 0.3, 0xe0a63a, 0.55),
      ...gardenSide([
        ...swell(along(-4), 1.9, 0.5, 0.45, 0xe0a63a, 0), ...swell(along(-5), 1.9, 0.5, 0.45, 0xe0a63a, 0), ...swell(along(-6), 1.85, 0.45, 0.4, 0xe8762c, 0),
        ...tag(along(-11), 1.8, 10, 0.6, INK, 0), ...tag(along(-9.5), 0.7, 16, 0.65, 0xe6e9e6, 0), ...tag(along(-18), 1.2, 14, 0.7, 0x3a5a8a, 0),
      ]),
      // Walls, painted white inside.
      ...[-1, 1].flatMap((side) => {
        const top = side < 0 ? 2.98 : 3.4;
        return [
          box(side * half, -depth / 2, SUNK, top, 0.22, depth, outside, { solid: 'wall' }),
          box(side * (half - 0.13), -depth / 2, floor, top - 0.05, 0.05, depth - 0.3, white),
        ];
      }),
      box(0, -depth, SUNK, 3.3, 2 * half, 0.22, outside, { solid: 'wall' }),
      box(0, -depth + 0.13, floor, 3.2, 2 * half - 0.3, 0.05, white),
      // Bare bricks where the paint is gone.
      ...([[-6, 0.5, 2.4], [-15, 0.45, 3.2], [-24, 0.6, 2]] as const).map(([z, y, l]) => box(-half + 0.17, z, floor, floor + y, 0.03, l, 0xc9c6bf)),
      ...roof([-half - 0.1, 2.98], [left + 0.3, 2.62], -depth, start),
      ...posts(left, 2.6, series(8, start - 0.2, -depth + 1)),
      ...girder,
      ...roofs.flatMap(([z0, z1]) => [
        ...roof([right - 0.35, 2.72], [half + 0.1, 3.4], z0, z1),
        box(right, (z0 + z1) / 2, 2.52, 2.7, 0.14, z1 - z0, steel, { under: true }),
      ]),
      ...posts(right, 2.66, [-1.3, -6.3, -11.3, -15.7, -20.1, -24.5, -29]),
      // Toilet, painted red, with a tiled roof.
      box((toilet.x0 + half) / 2, (toilet.z0 + toilet.z1) / 2, SUNK, 2.75, half - toilet.x0, toilet.z1 - toilet.z0, 0xb3262c, { solid: 'wall' }),
      { ...beam([toilet.x0 - 0.35, 2.7], [half, 3.5], 0.12, toilet.z0 - 0.25, toilet.z1 + 0.35, CLAY), solid: 'wall' },
      plate([[toilet.x0, 2.7], [half, 2.7], [half, 3.5]], toilet.z1 - 0.2, toilet.z1, 0xb3262c, { back: true }),
      ...windowPane(5.4, 1.35, 2.25, 0.8, toilet.z1, { frame: 0x6e1a1e, pane: BLACK, grid: [4, 3], border: 0.06 }),
      // Its door faces the yard, with a small window beside it.
      box(toilet.x0 - 0.02, -7.9, floor, 2.15, 0.06, 0.8, 0xe6dcc6), box(toilet.x0 - 0.04, -7.62, 1.05, 1.13, 0.06, 0.08, BLACK),
      box(toilet.x0 - 0.02, -8.9, 1.8, 2.2, 0.06, 0.5, BLACK),
      // Beer crates piled up beside it.
      ...crates(3.95, -9.1, floor, 5, YELLOW), ...crates(3.95, -9.65, floor, 6, RED), ...crates(3.95, -10.2, floor, 4, YELLOW),
      ...crates(3.55, -9.9, floor, 3, RED), ...crates(3.55, -10.45, floor, 2, YELLOW),
      ...[-1.6, -6, -11.6, -17.4, -23.2, -29].map((z) => beam([right, 2.62], [half, 3.28], 0.08, z - 0.05, z + 0.05, steel)),
      ...[-5, -11, -17, -23, -28].map((z) => tube(-6, 2.64, z)), ...[-4, -13, -19, -26].map((z) => tube(5, 2.88, z)),
      // Pool tables, each from a different set.
      ...poolTable(-6, -7.2, floor, { body: BLACK, rim: 0x2c2e30 }),
      ...poolTable(-6, -13.6, floor, { body: 0xa82848, rim: 0xc43a5c }),
      ...poolTable(-6, -20, floor, { body: 0xd9d9d4, rim: 0xeceae4 }),
      ...poolTable(-6, -26.6, floor, { body: WOOD, rim: 0x9a6236 }),
      ...poolTable(5.2, -16.4, floor, { body: 0xd9d9d4, rim: 0xe6dcc6 }),
      ...[-7.2, -13.6, -20, -26.6].flatMap(rack),
      ...woodenSet(-6, -10.4, floor), ...woodenSet(5.2, -13, floor), ...woodenSet(5.2, -23, floor),
      ...tableSet(-5.8, -4.6, floor), ...tableSet(-5.8, -16.8, floor, BLACK), ...tableSet(-6, -23.2, floor),
      ...tableSet(5, -3.8, floor), ...tableSet(4.8, -19.8, floor, BLACK), ...tableSet(4.9, -26.4, floor),
      // Barrels and a closed parasol by the street.
      ...barrel(-7.3, -1), ...barrel(-6.4, -1.1), ...barrel(-5.2, -0.95),
      round(-7.2, -2.4, floor, 2.3, 0.03, 0.03, steel, 6), round(-7.2, -2.4, 0.9, 2.2, 0.2, 0.04, 0xe2532f, 7, { under: true, solid: 'post' }),
      ...weeds(0.4, -8.4, 0.7), ...weeds(-2.2, -14.6, 0.55), ...weeds(0.7, -19.5, 0.8), ...weeds(-2, -25.5, 0.6),
      ...crack(-0.8, -5.6, 4, 0.5), ...crack(-0.4, -11.6, 4.4, -0.35), ...crack(-1, -17.3, 3.8, 0.8), ...crack(-0.6, -23, 4.2, -0.2),
    ],
  };
}
