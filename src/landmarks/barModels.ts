import { SUNK, arch, beam, box, ellipse, plate, rect, round, sheet, triangle, turned, windowPane } from './parts.ts';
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
  /** Bands go around the two streets and stop at the painted wall, on the right. */
  const slant = (7.77 - 6.25) / 7.34;
  const band = (by: number): P2[] => widen(room, by).map((p, i): P2 => (i === 1 || i === 2 ? [6.27 - p[1] * slant, p[1]] : p));
  const floor = 0.22;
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

/** Wall behind the garden, painted all over. The bar is on its left. */
export function graffitiWall(): LandmarkModel {
  const pink = 0xe0489a;
  const ink = 0x2a2c30;
  /** Tag in one jagged line. It spells nothing. */
  const tag = (x: number, y: number, count: number, size: number, color: number): Part[] => {
    const heights = [0, 1, 0.35, 1.15, -0.1, 0.8, 0.45, 1, 0.1, 0.65, 0.2, 1.2];
    const at = (i: number): P2 => [x + i * size * 0.34, y + size * heights[(i + count) % heights.length]!];
    const line = Array.from({ length: count }, (_, i) => beam(at(i), at(i + 1), size * 0.1, 0.16, 0.18, color));
    return [...line, beam([x - 0.1, y - size * 0.25], [x + count * size * 0.34, y - size * 0.1], size * 0.08, 0.16, 0.18, color)];
  };
  const swell = (x: number, y: number, rx: number, ry: number, color: number): Part[] => [
    plate(ellipse(x, y, rx + 0.07, ry + 0.07, 9), 0.15, 0.165, ink),
    plate(ellipse(x, y, rx, ry, 9), 0.165, 0.18, color),
  ];
  return {
    parts: [
      box(-7.5, 0, SUNK, 7.2, 7, 0.3, 0xdccdc4, { solid: 'wall' }),
      box(0, 0, SUNK, 5, 8, 0.3, 0xe2ddd4, { solid: 'wall' }),
      box(7.5, 0, SUNK, 3.4, 7, 0.3, 0xdedad0, { solid: 'wall' }),
      box(-7.5, 0, 7.2, 7.35, 7.1, 0.45, 0xa89a90), box(0, 0, 5, 5.15, 8.1, 0.45, 0xa89a90),
      plate(rect(-7.5, SUNK, 3, 6.9), 0.15, 0.16, 0xc9665c),
      plate(ellipse(-5.6, 5.8, 1.1, 0.5, 7), 0.15, 0.16, 0xc4b0a6),
      ...tag(-10.3, 1.5, 14, 0.75, 0xf1ece0), ...tag(-6.2, 1.2, 8, 0.6, 0x3a5a8a),
      ...tag(-3.6, 2.6, 13, 0.65, ink), ...tag(-3.5, 1.2, 9, 0.6, 0x3a5a8a), ...tag(1.4, 2.5, 10, 0.6, ink), ...tag(5, 2.4, 16, 0.55, 0x3a6a4a),
      // Pink heart with a grin.
      plate(ellipse(-0.45, 1.75, 0.52, 0.5, 10), 0.15, 0.17, pink), plate(ellipse(0.45, 1.75, 0.52, 0.5, 10), 0.15, 0.17, pink),
      plate([[0, 0.55], [0.93, 1.6], [0, 1.95], [-0.93, 1.6]], 0.15, 0.17, pink),
      plate(rect(0, 1.25, 1.5, 0.9), 0.17, 0.18, 0x7a2458),
      ...series(5, -0.34, 0.34).map((x) => plate(rect(x, 1.29, 1.46, 0.12), 0.18, 0.185, 0xf1ece0)),
      ...[-0.36, 0.36].map((x) => plate(ellipse(x, 1.8, 0.1, 0.13, 7), 0.17, 0.18, ink)),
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

/**
 * Garage of the bar: a long yard of cracked concrete, open to the sky, with low
 * metal roofs along both walls. The gate is at the origin and the lot goes back
 * from there. The garden of the flower stand is on the left.
 */
export function billiardGarage(): LandmarkModel {
  const half = 7.2;
  const depth = 30;
  const floor = 0.1;
  const outside = 0xb3aa9c;
  const white = 0xe6e9e6;
  /** Bluish, because the light from below is warm. */
  const metal = 0x93a6b4;
  const steel = 0xb4b8ba;
  /** Both roofs run from here to the back wall. */
  const start = -3;
  const length = depth + start;
  const left = -3.4;
  const right = 1.7;

  /** Corrugated roof that goes up from a to b, seen from the front. */
  const roof = (a: P2, b: P2): Part[] => [
    { ...beam(a, b, 0.06, -depth, start, metal), solid: 'wall' },
    ...series(Math.round(length / 0.9), -depth + 0.3, start - 0.18).map((z) => beam([a[0], a[1] + 0.06], [b[0], b[1] + 0.06], 0.04, z - 0.18, z + 0.18, 0x9aa0a3)),
  ];
  /** Posts along the yard, with braces to the beam they hold. */
  const posts = (x: number, top: number, count: number): Part[] => series(count, start - 0.2, -depth + 1).flatMap((z, i) => [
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
  /** Iron bars from x0 to x1, with an invisible collider. */
  const railing = (x0: number, x1: number, bottom: number): Part[] => {
    const x = (x0 + x1) / 2;
    const width = x1 - x0;
    return [
      ...[bottom, 1.45, 2.4].map((y) => box(x, 0, y, y + 0.05, width, 0.05, BLACK, { under: true })),
      ...series(Math.round(width / 0.2) + 1, x0 + 0.02, x1 - 0.02).map((at) => box(at, 0, bottom, 2.45, 0.03, 0.03, BLACK)),
      { shape: 'ramp', x0, x1, color: BLACK, solid: 'post', back: { z: -0.04, y: 2.45 }, front: { z: 0.04, y: 2.45 } },
    ];
  };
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
      // Front: railings and an open gate, all of them see-through.
      box(-5.18, 0, SUNK, 0.4, 4.05, 0.2, DARK_GREY, { solid: 'post' }),
      box(3.93, 0, SUNK, 0.4, 2.55, 0.2, DARK_GREY, { solid: 'post' }),
      ...railing(-7.2, -3.15, 0.4),
      ...railing(2.65, 5.2, 0.4),
      ...[-3.15, 2.65].flatMap((x) => [
        box(x, 0, SUNK, 2.6, 0.12, 0.12, BLACK, { solid: 'post' }),
        ...turned(railing(x, x + 2.8, 0.18), x, 0, Math.PI / 2),
      ]),
      // Entrance of the register office, next door.
      box(6.2, 0, SUNK, 3, 2, 0.25, DARK_GREY, { solid: 'wall' }),
      plate(arch(6.2, 0, 2.3, 1.1), 0.125, 0.14, BLACK),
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
      ...roof([-half - 0.1, 2.98], [left + 0.3, 2.62]),
      ...posts(left, 2.6, 8),
      ...girder,
      ...roof([right - 0.35, 2.72], [half + 0.1, 3.4]),
      ...posts(right, 2.66, 7),
      box(right, start - length / 2, 2.52, 2.7, 0.14, length, steel, { under: true }),
      ...series(5, start - 1, -depth + 1).map((z) => beam([right, 2.62], [half, 3.28], 0.08, z - 0.05, z + 0.05, steel)),
      ...[-5, -11, -17, -23, -28].flatMap((z) => [tube(-5.2, 2.62, z), tube(4.4, 2.88, z)]),
      // Pool tables, each from a different set.
      ...poolTable(-5.3, -7.2, floor, { body: BLACK, rim: 0x2c2e30 }),
      ...poolTable(-5.3, -13.6, floor, { body: 0xa82848, rim: 0xc43a5c }),
      ...poolTable(-5.3, -20, floor, { body: 0xd9d9d4, rim: 0xeceae4 }),
      ...poolTable(-5.3, -26.6, floor, { body: WOOD, rim: 0x9a6236 }),
      ...poolTable(4.7, -9, floor, { body: 0xd9d9d4, rim: 0xe6dcc6 }),
      ...[-7.2, -13.6, -20, -26.6].flatMap(rack),
      ...woodenSet(-5.4, -10.4, floor), ...woodenSet(4.6, -12.6, floor), ...woodenSet(4.6, -21.4, floor),
      ...tableSet(-5, -4.6, floor), ...tableSet(-5, -16.8, floor, BLACK), ...tableSet(-5.2, -23.2, floor),
      ...tableSet(4.4, -5.4, floor), ...tableSet(4.2, -16.6, floor, BLACK), ...tableSet(4.4, -25.4, floor),
      // Barrels and a closed parasol by the street.
      ...barrel(-6.5, -1), ...barrel(-5.6, -1.1), ...barrel(-4.4, -0.9),
      round(-6.4, -2.4, floor, 2.3, 0.03, 0.03, steel, 6), round(-6.4, -2.4, 0.9, 2.2, 0.2, 0.04, 0xe2532f, 7, { under: true, solid: 'post' }),
      ...weeds(0.4, -8.4, 0.7), ...weeds(-2.2, -14.6, 0.55), ...weeds(0.7, -19.5, 0.8), ...weeds(-2, -25.5, 0.6),
      ...crack(-0.8, -5.6, 4, 0.5), ...crack(-0.4, -11.6, 4.4, -0.35), ...crack(-1, -17.3, 3.8, 0.8), ...crack(-0.6, -23, 4.2, -0.2),
    ],
  };
}
