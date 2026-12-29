import { coil, swell, tag } from './barModels.ts';
import { SUNK, arch, beam, box, ellipse, plate, rect, round, series, sheet, triangle, windowPane } from './parts.ts';
import type { EngravedText, LandmarkModel, P2, Part, WindowStyle } from './parts.ts';

/*
 * Around the block of the corner bar: shops, parking lot and empty lot on Rua
 * Cesário Mota, old house and walls on Largo de São Bento, and the long walls
 * of Rua Doutor Arthur Martins and Praça Frei Baraúna. Walls are at Z 0.
 */

const BLACK = 0x1e2022;
const INK = 0x2a2c30;
const CHARCOAL = 0x34373c;
const WHITE = 0xefeae0;
const GREY = 0x7d8184;
const STEEL = 0x8f979b;
const GLASS = 0x33424a;
const RED = 0xc8262c;
const BLUE = 0x2456a0;
const YELLOW = 0xf0c52e;
const BROWN = 0x7a4a34;
const RUST = 0x6e5040;
const RAIL_BLUE = 0x2f62ad;
const BRICK = 0xa9583c;

/** Front of the ground floor. Everything else of a shop is drawn over it. */
const FRONT = 0.08;

export const post = (x: number, z: number, y0: number, y1: number, w: number, d: number, color: number): Part => box(x, z, y0, y1, w, d, color, { solid: 'post' });
/** Invisible barrier for things made of thin bars. */
export const barrier = (x0: number, x1: number, y: number, z = 0): Part =>
  ({ shape: 'ramp', x0, x1, color: BLACK, solid: 'post', back: { z: z - 0.05, y }, front: { z: z + 0.05, y } });

export function awning(x: number, width: number, y: number, color: number, reach = 1.1): Part[] {
  const a = x - width / 2, b = x + width / 2;
  return [
    sheet([[a, y, FRONT], [b, y, FRONT], [b, y - 0.45, reach], [a, y - 0.45, reach]], color),
    sheet([[a, y - 0.45, reach], [b, y - 0.45, reach], [b, y - 0.7, reach], [a, y - 0.7, reach]], color),
  ];
}

export const shutter = (x: number, y1: number, width: number, color: number): Part[] => [
  plate(rect(x, 0, y1, width), FRONT, FRONT + 0.03, color),
  ...series(Math.round(y1 / 0.25), 0.15, y1 - 0.1).map((y) => plate(rect(x, y, y + 0.04, width), FRONT + 0.03, FRONT + 0.045, 0x55595c)),
];

/** Glass front with thin metal posts. */
export const glass = (x: number, y1: number, width: number, panes: number): Part[] => [
  plate(rect(x, 0.1, y1, width), FRONT, FRONT + 0.02, GLASS),
  ...series(panes + 1, x - width / 2 + 0.03, x + width / 2 - 0.03).map((p) => plate(rect(p, 0.1, y1, 0.06), FRONT + 0.02, FRONT + 0.06, 0xc9ccc8)),
  plate(rect(x, 0.6, 0.66, width), FRONT + 0.02, FRONT + 0.05, 0xc9ccc8),
];

/** Lit sign over a shop, with its text. */
export const sign = (x: number, y0: number, y1: number, width: number, color: number): Part => box(x, 0.2, y0, y1, width, 0.24, color, { under: true });
const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
export const lettering = (text: string, x: number, y: number, width: number, height: number, background: number, ink = '#ffffff', z = 0.325): EngravedText =>
  ({ text, x, y, z, width, height, background: hex(background), ink });

/** Old concrete marquee and the two floors of the grey building of the bar above it. */
function greyFloors(width: number): Part[] {
  const style: WindowStyle = { frame: 0xb8b2a2, pane: 0x3a4043, grid: [2, 5], border: 0.12 };
  return [
    box(0, 0.7, 3.95, 4.22, width, 1.4, 0x6a6c6c, { under: true }), box(0, 1.36, 4.22, 4.4, width, 0.1, 0x8b8a86),
    ...[-0.36, 0.1, 0.34].map((t) => plate(ellipse(t * width, 4.2, 0.5, 0.09, 7), 1.41, 1.42, 0xb5aea3)),
    ...[4.9, 8].flatMap((y) => [-0.27, 0.27].flatMap((t) => windowPane(t * width, y, y + 1.5, 1.5, 0, style))),
    // Balcony with flower pots.
    box(-0.27 * width, 0.5, 7.2, 7.4, 2.5, 1, 0x6a6c6c, { under: true }), box(-0.27 * width, 0.96, 7.4, 8.15, 2.5, 0.08, 0x8d9194),
    ...series(4, -1, 1).map((x) => round(x - 0.27 * width, 0.84, 8.1, 8.5, 0.16, 0.24, 0x4f7a35, 6)),
    box(0, 0.14, 10.4, 10.6, width, 0.28, 0x55595c, { under: true }),
  ];
}

/** Curtain shop with a black shutter. */
export function curtainShop(): LandmarkModel {
  const pink = 0xc2306e;
  return {
    parts: [
      plate(rect(0, SUNK, 3.95, 6.7), 0, FRONT, 0x9a9a96), ...greyFloors(6.7),
      ...shutter(0.95, 2.75, 4.2, BLACK), plate(rect(3.15, 0, 2.8, 0.3), FRONT, 0.14, BLACK),
      ...[-3, -1.45].map((x) => plate(rect(x, 0, 2.7, 0.5), FRONT, 0.11, 0xd8dad8)), plate(rect(-2.22, 0.3, 2.4, 0.9), FRONT, 0.13, pink),
      ...[1.2, 1.4, 1.6].map((y) => plate(rect(-2.22, y, y + 0.07, 0.6), 0.13, 0.135, WHITE)),
      sign(-0.9, 3.05, 3.9, 4.6, pink), sign(2.35, 3.05, 3.9, 1.9, BLACK),
      ...[3.3, 3.5].map((y) => plate(rect(2.35, y, y + 0.08, 1.3), 0.32, 0.33, WHITE)),
      ...awning(0, 6.4, 3.05, 0x3a3634),
      ...series(6, -2.8, 2.8).map((x) => box(x, 0.45, 3.95, 4, 0.25, 0.2, 0xf6fbff, { under: true })),
    ],
    texts: [lettering('CORTINAS E PERSIANAS', -0.9, 3.48, 4.1, 0.46, pink)],
  };
}

/** Two narrow shops under the same marquee, orange and blue. */
export function loanShops(): LandmarkModel {
  const orange = 0xe8842c;
  return {
    parts: [
      plate(rect(0, SUNK, 3.95, 6.7), 0, FRONT, 0xd98a78), ...greyFloors(6.7),
      ...glass(1.7, 2.6, 2.6, 3), plate(rect(1.05, 0.8, 2.3, 0.8), 0.14, 0.15, orange), ...[0.2, 3.2].map((x) => plate(rect(x, 0, 2.9, 0.28), FRONT, 0.14, 0xe0907c)),
      sign(1.7, 2.95, 3.9, 3.1, orange), ...awning(1.7, 3.1, 2.95, 0x9a968e),
      plate(rect(-1.7, 0, 2.9, 3.3), FRONT, 0.1, BLUE), plate(rect(-1.9, 0.05, 2.5, 1.7), 0.1, 0.12, GLASS), ...[-2.72, -1.9, -1.08].map((x) => plate(rect(x, 0.05, 2.5, 0.07), 0.12, 0.15, 0xe4e7e6)),
      sign(-1.7, 2.95, 3.9, 3.2, 0x1f3f8a), plate(ellipse(-1.7, 3.72, 0.5, 0.1, 12), 0.32, 0.33, 0x8fb4e0), ...awning(-1.7, 3.2, 2.95, 0x9a968e),
    ],
    texts: [lettering('EMPRÉSTIMOS', 1.7, 3.42, 2.7, 0.5, orange), lettering('CRÉDITO', -1.7, 3.34, 2.3, 0.46, 0x1f3f8a)],
  };
}

/** Three floors of the pink building, all scribbled. */
function pinkFloors(width: number): Part[] {
  const style: WindowStyle = { frame: 0xb9b9b4, pane: 0x4c5a60, grid: [6, 2], border: 0.07 };
  const bay = width / 3;
  return [
    ...[5.9, 8.5, 11.1].flatMap((y, floor) => [
      ...[-bay, 0, bay].flatMap((x) => windowPane(x, y, y + 1.35, bay - 0.55, 0, style)),
      ...[-bay, 0, bay].flatMap((x, i) => ((i + floor) % 2 ? [] : tag(x - bay * 0.38, y - 0.85, 8 + i, 0.55, INK, 0))),
      box(0, 0.06, y + 1.6, y + 1.72, width, 0.12, 0xa98f86, { under: true }),
    ]),
    ...[-1.5, -0.5, 0.5, 1.5].map((k) => box(Math.max(-width / 2 + 0.12, Math.min(width / 2 - 0.12, k * bay)), 0.07, 4.5, 13, 0.24, 0.14, 0xb59a90)),
  ];
}

/** Lunch counter with yellow and blue pillars, beside a shop with a painted shutter. */
export function lunchCounter(): LandmarkModel {
  const sky = 0xbcd6e4;
  return {
    parts: [
      plate(rect(0, SUNK, 4.5, 10), 0, FRONT, 0xc9b3a8), ...pinkFloors(10),
      box(0, 0.5, 4.2, 4.42, 10, 1, 0x8b8a86, { under: true }),
      // On the left when seen from the street, a shop for papers.
      plate(rect(-2.4, 0, 3, 5), FRONT, 0.1, BLUE), ...shutter(-2.6, 2.5, 3.4, 0xaeb2b2).map((p): Part => (p.shape === 'plate' ? { ...p, z0: p.z0 + 0.02, z1: p.z1 + 0.02 } : p)),
      ...([[-3.7, 1.2, 0xd98aa4], [-2.9, 1.3, 0x8fb4a0], [-2.1, 1.2, 0xd98aa4], [-1.4, 1.3, 0xb9bcc0]] as const).flatMap(([x, y, c], i) => swell(x, y, 0.42, 0.65 - (i % 2) * 0.1, c, 0.15)),
      sign(-2.4, 3, 4.1, 4.9, sky), box(-2.4, 0.55, 2.75, 2.95, 4.9, 1, BLUE, { under: true }),
      // Counter for coffee and snacks.
      plate(rect(2.6, 0, 2.8, 4.6), FRONT, 0.09, 0x3a2f2a), ...[0.35, 2.7, 4.8].map((x, i) => post(x, 0.12, SUNK, 2.9, 0.36, 0.3, i % 2 ? BLUE : YELLOW)),
      box(1.5, 0.2, 0, 1.05, 1.9, 0.24, 0xe0d8c8, { solid: 'post' }), box(1.5, 0.2, 1.05, 1.1, 2, 0.4, 0x8b5a34, { under: true }), box(1.2, 0.18, 1.1, 1.5, 0.9, 0.2, 0xd3e2e6),
      ...series(5, 0.85, 1.55).map((x, i) => plate(ellipse(x, 1.25, 0.07, 0.05, 6), 0.285, 0.295, i % 2 ? 0xb5702c : 0xd29a4a)),
      sign(2.55, 2.95, 4.1, 4.8, 0x5a3322), ...awning(2.55, 4.8, 2.95, 0x6a4634, 1.3),
    ],
    texts: [
      lettering('CAFÉ', 1.3, 3.55, 1.4, 0.56, 0x5a3322, '#f0c52e'), lettering('LANCHES', 3.5, 3.55, 2.1, 0.5, 0x5a3322, '#f0c52e'),
      lettering('DOCUMENTOS', -2.4, 3.55, 3.4, 0.5, sky, '#24508f'),
    ],
  };
}

/** Optician at the end of the pink building, with a tall red and yellow sign. */
export function opticianShop(): LandmarkModel {
  return {
    parts: [
      plate(rect(0, SUNK, 4.5, 8.4), 0, FRONT, RED), ...pinkFloors(8.4),
      ...glass(-1.6, 2.7, 4.2, 3), plate(rect(-2.6, 0.1, 1, 2), 0.14, 0.17, WHITE), ...[1.12, 1.6, 2.05].map((y) => plate(rect(-2.6, y, y + 0.05, 1.9), 0.14, 0.16, 0xd8b98a)),
      ...series(8, -3.4, -1.8).flatMap((x, i) => [-0.06, 0.06].map((d) => plate(ellipse(x + d, 1.25 + (i % 2) * 0.48, 0.045, 0.035, 7), 0.16, 0.17, INK))),
      // Barred gate on the right.
      plate(rect(2.4, 0.05, 2.6, 2.1), FRONT, 0.1, 0x6a5a58), ...series(9, 1.45, 3.35).map((x) => plate(rect(x, 0.05, 2.6, 0.05), 0.1, 0.14, 0xd8c9c4)), ...[0.05, 1.3, 2.55].map((y) => plate(rect(2.4, y, y + 0.06, 2.1), 0.1, 0.15, 0xd8c9c4)),
      box(-1, 0.45, 2.85, 5.5, 6.4, 0.9, RED, { under: true }), box(3.2, 0.45, 2.85, 5.5, 2, 0.9, YELLOW, { under: true }),
      // An eye.
      plate(ellipse(-3, 4.65, 0.62, 0.34, 14), 0.9, 0.91, WHITE), plate(ellipse(-3, 4.65, 0.46, 0.24, 14), 0.91, 0.92, RED), plate(ellipse(-3, 4.65, 0.2, 0.2, 12), 0.92, 0.93, WHITE),
      ...[-0.36, 0.36].flatMap((d) => [plate(ellipse(3.2 + d, 4.3, 0.33, 0.26, 12), 0.9, 0.91, 0x6a3a8a), plate(ellipse(3.2 + d, 4.3, 0.23, 0.17, 12), 0.91, 0.92, 0xbfd3e0)]), plate(rect(3.2, 4.3, 4.35, 0.2), 0.91, 0.92, 0x6a3a8a),
    ],
    texts: [lettering('ÓTICA', -0.6, 4.35, 3, 1, RED, '#ffffff', 0.925)],
  };
}

/** Fabric shop: clothes at the door, and a brick veranda above the black sign. */
export function fabricShop(): LandmarkModel {
  const gold = 0xd8a94a;
  const cloth = [0xd23a2e, 0xe87a2c, 0x2f4a8a, 0xb0306a, 0x3a7a5a, 0xf0c052, 0x5a2f6a, 0xe4a0b0];
  return {
    parts: [
      plate(rect(0, SUNK, 9, 9.2), 0, 0.02, 0xcfc8ba), plate(rect(0, 0, 3, 9.2), 0.02, FRONT, 0x3a3430),
      // Rolls of cloth on the shelves, and dresses on the racks in front.
      ...[1.45, 1.85, 2.25].flatMap((y, row) => series(22, -3.9, 1.9).map((x, i) => plate(ellipse(x, y, 0.11, 0.11, 7), FRONT, 0.09, cloth[(i * 3 + row) % 8]!))),
      ...series(13, -3.9, 1.7).flatMap((x, i): Part[] => {
        const h = 1.15 + ((i * 7) % 4) * 0.12;
        const c = cloth[(i * 5) % 8]!;
        return [plate([[x - 0.26, 0.2], [x + 0.26, 0.2], [x + 0.13, h], [x - 0.13, h]], 0.25 + (i % 2) * 0.12, 0.34 + (i % 2) * 0.12, c, { back: true }), plate(ellipse(x, 0.55, 0.1, 0.08, 6), 0.46, 0.47, cloth[(i * 5 + 3) % 8]!)];
      }),
      post(-1.1, 0.34, 1.2, 1.25, 6, 0.06, STEEL), barrier(-4.1, 1.95, 1.2, 0.34),
      ...[-4.4, 2.2, 4.4].map((x) => post(x, 0.12, SUNK, 3, 0.4, 0.26, BLACK)),
      // White door with glass bricks.
      plate(rect(3.3, 0, 2.7, 1.5), FRONT, 0.1, 0xdad9d4), ...series(18, 0, 17).map((i) => plate(rect(2.95 + (i % 3) * 0.36, 0.3 + Math.floor(i / 3) * 0.38, 0.62 + Math.floor(i / 3) * 0.38, 0.29), 0.1, 0.12, 0x3c4648)),
      box(0, 0.24, 3, 4.6, 9.3, 0.48, BLACK, { under: true }), ...awning(0, 9, 3.15, 0x3a3634, 1.4),
      // Crest.
      ...[0, 0.04].flatMap((d, i) => [plate(ellipse(-2.9, 3.75, 0.55 - d * 2, 0.55 - d * 2, 14), 0.48 + i * 0.01, 0.49 + i * 0.01, i ? BLACK : gold)]),
      plate([[-3.25, 4.2], [-2.55, 4.2], [-2.45, 4.55], [-2.72, 4.36], [-2.9, 4.6], [-3.08, 4.36], [-3.35, 4.55]], 0.49, 0.51, gold),
      // Veranda.
      plate(rect(0, 5.4, 7.7, 8.6), 0.02, 0.04, 0x6e5a48), box(0, 0.3, 4.6, 5.5, 9.2, 0.35, BRICK), ...series(4, 4.75, 5.35).map((y) => plate(rect(0, y, y + 0.02, 9.2), 0.475, 0.48, 0xc58a70)),
      ...[-4.4, -1.5, 1.5, 4.4].map((x) => box(x, 0.25, 5.5, 7.5, 0.45, 0.4, BRICK)),
      ...[-2.95, 0, 2.95].flatMap((x) => [...windowPane(x, 5.5, 6.9, 1.6, 0.04, { frame: BROWN, pane: 0x2a2420, grid: [4, 1], border: 0.08 })]),
      box(0, 0.35, 7.5, 9, 9.3, 0.75, 0xd9d2c2, { under: true }), box(0, 0.4, 7.45, 7.5, 9.1, 0.6, 0xe8dcc0, { under: true }),
    ],
    texts: [lettering('TECIDOS', 0.6, 3.78, 4.6, 0.85, BLACK, '#e6bf6a', 0.495)],
  };
}

/** Drawing of an old sewing machine on its iron table. */
function sewingMachine(x: number, s: number): Part[] {
  const line = (a: P2, b: P2, w = 0.07): Part => beam([x + a[0] * s, a[1] * s], [x + b[0] * s, b[1] * s], w * s, 0.05, 0.065, INK);
  const spot = (cx: number, cy: number, rx: number, ry: number, color: number, z = 0.05): Part => plate(ellipse(x + cx * s, cy * s, rx * s, ry * s, 14), z, z + 0.012, color);
  return [
    line([-1.25, 1.45], [1.25, 1.45], 0.12), line([-1, 0.1], [-0.6, 1.45]), line([-0.5, 0.1], [-0.85, 1.45]), line([1, 0.1], [0.6, 1.45]), line([0.5, 0.1], [0.85, 1.45]), line([-1.1, 0.1], [1.1, 0.1]),
    line([-0.8, 0.75], [0.8, 0.45]), line([-0.8, 0.45], [0.8, 0.75]), spot(0.55, 0.75, 0.42, 0.42, INK), spot(0.55, 0.75, 0.35, 0.35, WHITE, 0.062), line([0.2, 0.72], [0.9, 0.72], 0.05),
    line([-0.95, 1.6], [0.95, 1.6], 0.14), line([0.8, 1.6], [0.8, 2.35], 0.3), line([-0.75, 2.2], [0.8, 2.3], 0.24), line([-0.62, 1.75], [-0.62, 2.3], 0.22), line([-0.7, 1.55], [-0.7, 1.8], 0.05),
    spot(1.02, 2.2, 0.26, 0.26, INK), spot(1.02, 2.2, 0.14, 0.14, WHITE, 0.062), line([-0.3, 2.4], [-0.3, 2.75], 0.12),
  ];
}

/** Side of the fabric shop on the parking lot: sewing machines in black on white. The street is on the left. */
export function sewingMural(): LandmarkModel {
  const w = 25;
  return {
    parts: [
      plate(rect(0, SUNK, 3.5, w), 0, 0.04, WHITE), plate(rect(0, 3.5, 9, w), 0, 0.05, CHARCOAL), plate(rect(0, SUNK, 0.35, w), 0.04, 0.05, 0xb9b2a6),
      ...sewingMachine(-9.6, 1.12), ...sewingMachine(-3.9, 1.05), ...sewingMachine(7.6, 1.12),
      // Someone sewing, only an outline.
      plate(ellipse(1.6, 2.55, 0.3, 0.36, 10), 0.05, 0.06, INK), plate([[1.1, 0.5], [2.4, 0.5], [2.05, 2.15], [1.45, 2.25]], 0.05, 0.06, INK),
      beam([1.95, 1.9], [2.9, 1.5], 0.16, 0.05, 0.065, INK), ...sewingMachine(3.6, 0.75),
      // Thread that ties it all together.
      ...series(24, 0, 23).map((i) => beam([-12 + i, 2.95 + Math.sin(i * 0.9) * 0.22], [-11 + i, 2.95 + Math.sin((i + 1) * 0.9) * 0.22], 0.035, 0.05, 0.06, INK)),
      ...tag(9.6, 0.6, 14, 0.5, INK, 0.05),
    ],
    texts: [lettering('TECIDOS', -8.2, 6.3, 6.6, 1.5, CHARCOAL, '#efeae0', 0.07)],
  };
}

/** Other side, on the empty lot: women in long dresses on white. The street is on the right. */
export function fashionMural(): LandmarkModel {
  const w = 25;
  const figure = (x: number, dress: number, hat: number): Part[] => [
    plate([[x - 0.75, 0.35], [x + 0.75, 0.35], [x + 0.2, 1.55], [x - 0.2, 1.55]], 0.05, 0.06, dress), plate(rect(x, 1.5, 2.05, 0.36), 0.05, 0.062, dress),
    plate(ellipse(x, 2.32, 0.17, 0.21, 9), 0.05, 0.06, 0xc08a68), plate(ellipse(x, 2.5, 0.42, 0.09, 10), 0.06, 0.07, hat), plate(ellipse(x, 2.58, 0.2, 0.15, 9), 0.06, 0.07, hat),
    beam([x + 0.15, 1.95], [x + 0.6, 1.5], 0.09, 0.05, 0.06, 0xc08a68),
  ];
  return {
    parts: [
      plate(rect(0, SUNK, 3.2, w), 0, 0.04, WHITE), plate(rect(0, 3.2, 9, w), 0, 0.03, 0xaaa396),
      ...[[-7, 6.6, 2, 0.6], [2, 7.6, 1.4, 0.8], [7, 5, 1.6, 0.5], [-1.5, 4.6, 1.2, 0.4]].map(([x, y, rx, ry]) => plate(ellipse(x!, y!, rx!, ry!, 8), 0.03, 0.04, 0x958e82)),
      ...figure(9.4, 0x5fa3a0, 0x3a7a5a), ...figure(6.6, 0xc85a72, 0x6a2f3a), ...figure(3.8, 0xe0b04a, 0x7a4a34), ...figure(1, 0x4a5a9a, 0x2a3a6a),
      ...tag(-10.8, 1, 15, 0.7, INK, 0.05), ...tag(-5, 1.6, 9, 0.6, BLUE, 0.05),
    ],
  };
}

/** Blind end of the pink building, behind the palms. The street is on the right. */
export function peelingWall(): LandmarkModel {
  const w = 17.6;
  const stain = (x: number, y: number, rx: number, ry: number, c: number): Part => plate(ellipse(x, y, rx, ry, 7), 0.04, 0.05, c);
  return {
    parts: [
      plate(rect(0, SUNK, 13, w), 0, 0.04, 0xb9b3a8), plate(rect(0, SUNK, 2.6, w), 0.04, 0.05, 0xd5d0c6),
      stain(-4, 9.5, 2.2, 1.2, 0xa49d92), stain(3.4, 11, 1.6, 0.8, 0xa49d92), stain(2, 6.4, 2.4, 0.9, 0xc9a394), stain(-6.4, 5, 1.3, 1.5, 0x9a9288),
      ...tag(-8, 0.9, 15, 0.8, INK, 0.05), ...tag(-2.4, 1.1, 10, 0.7, 0x4a7a8a, 0.05), ...tag(1.8, 0.8, 14, 0.8, INK, 0.05),
      // Red sign of the optician around the corner.
      box(8.1, 0.06, 2.85, 5.5, 1.4, 0.12, RED, { under: true }), box(8.45, 0.06, SUNK, 2.85, 0.7, 0.12, RED),
    ],
  };
}

/** Section of a wall with graffiti, and razor wire if it closes the block to the street. */
function wall(width: number, height: number, color: number, art: Part[], wire = true): LandmarkModel {
  const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255].map((v) => Math.round(v * 0.72)) as [number, number, number];
  const dark = (r << 16) | (g << 8) | b;
  return {
    parts: [
      box(0, 0, SUNK, height, width, 0.24, color, { solid: 'wall' }), box(0, 0, height, height + 0.08, width, 0.32, dark, { under: true }),
      plate(rect(0, SUNK, 0.22, width), 0.12, 0.125, dark),
      ...[-0.31, 0.06, 0.38].map((t, i) => plate(ellipse(t * width, height - 0.2, 0.7 + i * 0.2, 0.16, 7), 0.12, 0.125, dark)),
      ...(wire ? [...coil(-width / 2, width / 2, height + 0.08, 0), ...series(4, -width / 2 + 0.2, width / 2 - 0.2).map((x) => box(x, 0, height, height + 0.6, 0.04, 0.04, STEEL))] : []),
      ...art,
    ],
  };
}

/** Fat letters with an outline, one beside the other. They spell nothing. */
const bubbles = (x: number, y: number, count: number, size: number, colors: number[]): Part[] =>
  Array.from({ length: count }, (_, i) => swell(x + i * size * 1.35, y + (i % 2 ? 0.06 : -0.04), size * 0.72, size * (i % 3 ? 1 : 0.86), colors[i % colors.length]!, 0.12)).flat();

const TAN = 0xd8b67c;
const CEMENT = 0x9c968c;

export const tanWall = (): LandmarkModel => wall(8.05, 2.45, TAN, [
  ...tag(-3.8, 1.5, 11, 0.55, 0xb8323a, 0.12), ...bubbles(-0.8, 1.2, 4, 0.55, [0xe6d2a4]), ...tag(2.2, 1.3, 12, 0.7, INK, 0.12), ...tag(-3.6, 0.4, 9, 0.5, INK, 0.12),
]);

/** End of the wall at Praça Frei Baraúna, covered in blue. */
export const tanCornerWall = (): LandmarkModel => wall(8.05, 2.45, TAN, [
  ...bubbles(-2.2, 1.25, 5, 0.75, [0xe0c48e]), ...tag(-3.95, 1.7, 5, 0.55, BLUE, 0.12), ...tag(-3.95, 1, 5, 0.5, BLUE, 0.12), ...tag(-3.95, 0.3, 10, 0.6, BLUE, 0.12),
  plate(ellipse(2.6, 1, 0.42, 0.42, 10), 0.12, 0.13, INK), plate(ellipse(2.6, 1, 0.34, 0.34, 10), 0.13, 0.14, 0xe0c48e), ...[-0.13, 0.13].map((d) => plate(ellipse(2.6 + d, 1.05, 0.07, 0.09, 7), 0.14, 0.15, INK)),
  ...tag(3.1, 0.6, 4, 0.7, INK, 0.12),
]);

export const greyWall = (): LandmarkModel => wall(8.05, 2.5, CEMENT, [
  ...bubbles(-3, 1.2, 5, 0.62, [0x5f9ac4, 0x7ab0d4]), ...tag(1.4, 0.8, 16, 0.9, INK, 0.12), ...tag(-3.8, 0.35, 8, 0.4, 0x4a7a5a, 0.12),
]);

export const paintedGreyWall = (): LandmarkModel => wall(8.05, 2.5, CEMENT, [
  ...bubbles(-3.3, 1.2, 4, 0.6, [0xc9d06a, 0x8fc4a0]), ...bubbles(0.6, 1.15, 4, 0.66, [0xb9b4aa]), ...tag(-0.4, 0.4, 5, 0.7, 0xa03a6a, 0.12),
]);

/** Last section before the yellow house, with a small brown door. */
export function greyWallDoor(): LandmarkModel {
  const model = wall(8.05, 2.5, CEMENT, [...tag(-3.7, 0.7, 17, 0.95, INK, 0.12), ...tag(3.1, 1.2, 6, 0.6, INK, 0.12)]);
  model.parts.push(...[1.3, 2.7].map((x) => box(x, 0, SUNK, 2.75, 0.3, 0.36, 0x8b857b)), plate(rect(2, 0, 2.25, 1.1), 0.12, 0.16, 0x4a241c), plate(rect(2, 0.1, 2.1, 0.04), 0.16, 0.17, 0x2f1510));
  return model;
}

/** Wall of Praça Frei Baraúna with a purple creature and a big daisy. */
export function daisyWall(): LandmarkModel {
  const purple = 0x7a3a6a;
  return wall(9.32, 2.35, 0xc9a486, [
    ...swell(-3.9, 1.5, 0.42, 0.6, purple, 0.12), ...[-0.15, 0.15].flatMap((d) => [plate(ellipse(-3.9 + d, 1.65, 0.1, 0.14, 8), 0.15, 0.16, WHITE), plate(ellipse(-3.9 + d, 1.62, 0.04, 0.06, 6), 0.16, 0.17, INK)]),
    ...[-4.2, -3.6].map((x) => beam([x, 0.4], [x + 0.1, 1.1], 0.14, 0.12, 0.13, purple)),
    ...[[-3.2, 2], [-3, 1.65]].map(([x, y]) => plate([[x!, y! - 0.13], [x! + 0.14, y! + 0.06], [x!, y! + 0.01], [x! - 0.14, y! + 0.06]], 0.12, 0.13, RED)),
    ...Array.from({ length: 11 }, (_, i): Part => {
      const a = (i / 11) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const at = (d: number, k: number): P2 => [-1.75 + c * d - s * k, 1.25 + s * d + c * k];
      return plate([at(0.25, 0), at(0.7, -0.16), at(1, 0), at(0.7, 0.16)], 0.12, 0.13, 0xe8b93a);
    }),
    plate(ellipse(-1.75, 1.25, 0.32, 0.32, 12), 0.13, 0.14, BROWN), ...tag(-2.5, 1.05, 7, 0.45, INK, 0.13),
    ...tag(0.2, 1, 15, 1, 0x3f8f86, 0.12), ...tag(0.4, 0.3, 17, 0.45, INK, 0.12),
  ]);
}

export const rosyWall = (): LandmarkModel => wall(9.32, 2.35, 0xc9a486, [
  ...tag(-4.4, 1.05, 14, 1, 0x3f8f86, 0.12), ...tag(0.5, 1, 11, 1.1, 0x3f8f86, 0.12), ...tag(-3.8, 0.3, 21, 0.5, INK, 0.12),
]);

/** Low walls behind the parking lot and the empty lot. */
export const parkingWall = (): LandmarkModel => wall(7.12, 2.9, 0xdcd8ce, [
  ...tag(-3.4, 0.6, 12, 0.8, INK, 0.12), ...tag(0.6, 0.7, 14, 0.7, INK, 0.12), ...tag(-1.2, 1.7, 9, 0.5, 0x8a4a5a, 0.12),
], false);
export const lotWall = (): LandmarkModel => wall(7.96, 2.3, 0xd3c2a4, [
  ...series(6, 0.3, 2).map((y) => plate(rect(0, y, y + 0.025, 7.96), 0.12, 0.13, 0xb8a88c)), ...tag(-2, 0.8, 9, 0.6, 0x8a4a5a, 0.13),
], false);

/** Way in to the house behind the empty lot, under a small tiled roof. */
export function lotGate(): LandmarkModel {
  const model = wall(7.96, 2.3, 0xd3c2a4, [], false);
  model.parts.push(
    ...[-0.1, 1.9].map((x) => post(x, 0.5, SUNK, 2.6, 0.24, 0.24, 0xc4694c)), plate(rect(0.9, 0, 2.15, 0.95), 0.12, 0.17, 0x5a2f22),
    box(0.9, 0.35, 2.6, 3.4, 3.2, 1.7, 0xb65a38, { under: true, tiles: true, top: [0.75, 0.12] }),
  );
  return model;
}

/** Side of the old house on the empty lot: a tall blind wall with an empty billboard. The largo is on the left. */
export function billboardWall(): LandmarkModel {
  return {
    parts: [
      box(-6, 0, SUNK, 5.5, 9.8, 0.3, 0xe9e3d8, { solid: 'wall' }), box(-6, 0, 5.5, 5.6, 9.9, 0.42, 0x8d867c, { under: true }),
      box(4.95, 0, SUNK, 4.3, 12.1, 0.3, 0xe2dacd, { solid: 'wall' }), box(4.95, 0, 4.3, 4.4, 12.2, 0.42, 0x8d867c, { under: true }),
      // Frame of the billboard, with stained boards.
      box(-6.2, 0.2, 2.5, 5.2, 8.8, 0.12, 0xf1ece2, { under: true }), ...series(6, -10.55, -1.85).map((x) => box(x, 0.28, 2.45, 5.25, 0.07, 0.05, 0xa8a196)), ...[2.45, 5.2].map((y) => box(-6.2, 0.28, y, y + 0.07, 8.9, 0.05, 0xa8a196, { under: true })),
      ...[-9.4, -5, -2.8].map((x) => plate(rect(x, 3.6, 5.1, 0.16), 0.26, 0.265, 0xcfc7b8)), ...[-0.6, 3, 7.6].map((x) => plate([[x - 0.5, 4.3], [x - 0.15, 2.4], [x + 0.1, 4.3]], 0.15, 0.155, 0xc4bbac)),
      ...bubbles(-10, 0.95, 3, 0.55, [YELLOW, 0x5fa3c4, 0xe0489a]), ...tag(-7.4, 1.1, 20, 0.7, RED, 0.15), ...tag(1.4, 1.2, 9, 0.9, RED, 0.15), ...tag(5.4, 1.4, 12, 0.6, INK, 0.15), ...tag(8.4, 0.7, 5, 0.8, 0x4a5a8a, 0.15),
    ],
  };
}

/** Old low house beside the church: brown door and two windows under a painted frieze. */
export function sacristyFront(): LandmarkModel {
  const wood = 0x8a5a40;
  const opening: WindowStyle = { frame: wood, pane: 0x4a4038, grid: [3, 5], border: 0.17 };
  return {
    parts: [
      plate(rect(0, SUNK, 4.1, 8), 0, 0.05, WHITE), plate(rect(0, SUNK, 0.3, 8), 0.05, 0.07, 0xcfc8b8),
      plate(rect(0, 3.45, 3.85, 8), 0.05, 0.08, 0xe0cdb4), ...series(17, -3.75, 3.75).map((x, i) => plate(ellipse(x, 3.65, 0.17, i % 2 ? 0.07 : 0.12, 8), 0.08, 0.09, 0xb98a68)),
      box(0, 0.2, 3.85, 4.1, 8.3, 0.4, wood, { under: true }),
      // Door on the left, with panes above it.
      plate(rect(-2.6, 0, 2.95, 1.35), 0.05, 0.1, wood), plate(rect(-2.6, 0, 2.2, 1), 0.1, 0.12, 0xa06a4c), plate(rect(-2.6, 2.3, 2.75, 1), 0.1, 0.12, 0x3a322c), plate(rect(-2.6, 0, 2.2, 0.04), 0.12, 0.13, 0x5a3828),
      ...[0.2, 2.6].flatMap((x) => [...windowPane(x, 1.15, 2.5, 1.15, 0.05, opening), plate(rect(x, 2.67, 2.98, 1.5), 0.05, 0.12, 0xe0cdb4), box(x, 0.13, 2.98, 3.08, 1.65, 0.2, wood, { under: true })]),
      plate(rect(-1.35, 1.7, 2, 0.45), 0.05, 0.08, BLUE), ...tag(1, 0.6, 9, 0.5, INK, 0.05), plate(ellipse(3.3, 0.7, 0.35, 0.18, 6), 0.05, 0.06, INK),
    ],
  };
}

/** White wall between the old house and the church, with its gate. */
export const churchyardWall = (): LandmarkModel => ({
  parts: [
    box(0, 0, SUNK, 2.6, 6.3, 0.26, WHITE, { solid: 'wall' }), box(0, 0, 2.6, 2.75, 6.4, 0.44, 0xb98a68, { under: true }),
    plate(rect(1.6, 0, 2.2, 1.1), 0.13, 0.17, 0x9aa0a0), ...series(4, 1.2, 2).map((x) => plate(rect(x, 0, 2.2, 0.03), 0.17, 0.18, 0x6f7678)), plate(rect(1.6, 1.05, 1.12, 1.1), 0.17, 0.18, 0x6f7678),
  ],
});

/** Wall of the school yard on the largo, with a blue bird, and the brown gate beside it. */
export function wingWall(): LandmarkModel {
  const feather = (x: number, y: number, side: number, i: number): Part => {
    const a = 0.35 + i * 0.2, c = Math.cos(a), s = Math.sin(a), l = 1.75 - i * 0.12;
    const at = (d: number, k: number): P2 => [x + side * (c * d - s * k), y + s * d + c * k];
    const ring = [at(0, 0), at(l * 0.55, -0.13), at(l, 0), at(l * 0.55, 0.13)];
    return plate(side > 0 ? ring : ring.reverse(), 0.13 + i * 0.002, 0.145 + i * 0.002, [0x24407a, 0x5f9ad0, 0x8a8f9a, 0x3f62a8][i % 4]!);
  };
  const x = -2.6;
  return {
    parts: [
      box(1.9, 0, SUNK, 2.3, 11, 0.26, 0xefece4, { solid: 'wall' }), box(1.9, 0, 2.3, 2.4, 11.1, 0.4, 0xcfc8b8, { under: true }), plate(rect(x + 0.5, 0, 2.3, 4), 0.13, 0.132, 0xead9a8),
      // Bird with open wings and a long beak.
      ...[-1, 1].flatMap((side) => series(6, 0, 5).map((i) => feather(x + side * 0.12, 0.85, side, i))), plate(ellipse(x, 0.95, 0.19, 0.5, 9), 0.15, 0.17, 0x24407a), plate(ellipse(x, 0.8, 0.12, 0.28, 8), 0.17, 0.175, 0xc9d3da), plate(ellipse(x + 0.08, 1.5, 0.17, 0.15, 8), 0.15, 0.17, 0x3f62a8), plate([[x + 0.2, 1.46], [x + 0.75, 1.62], [x + 0.2, 1.54]], 0.15, 0.17, INK),
      ...tag(2.6, 1, 12, 0.6, 0x9aa0a3, 0.13), ...tag(5.6, 0.7, 6, 0.5, INK, 0.13),
      // Small wooden gate.
      ...[-7.25, -3.95].map((p) => post(p, 0, SUNK, 2.6, 0.32, 0.36, 0xe6cf86)), box(-5.6, 0, SUNK, 1.9, 3, 0.08, 0x9a7040, { solid: 'wall' }), ...series(12, -6.9, -4.3).map((p) => plate(rect(p, 0.05, 1.85, 0.05), 0.04, 0.05, 0x6a4a28)),
    ],
  };
}

/** Cream wall with a sun, rings and a face with curly hair. */
export function sunWall(): LandmarkModel {
  const ring = (x: number, y: number, r: number, color: number): Part[] => [0, 1, 2].map((k) => plate(ellipse(x, y, r * (1 - k * 0.3), r * (1 - k * 0.3), 14), 0.13 + k * 0.01, 0.14 + k * 0.01, k === 1 ? 0xe9d9a4 : color));
  const face = 5;
  // Dark hair in the wind.
  const lock = (i: number): Part[] => series(5, 0, 4).map((k) => {
    const y = 1.95 - i * 0.24;
    const at = (n: number): P2 => [face - 0.1 + n * 0.42, y + Math.sin(n * 1.1 + i) * 0.13 + n * 0.02];
    return beam(at(k), at(k + 1), 0.16 - k * 0.02, 0.13, 0.142 + i * 0.001, i % 3 === 1 ? 0x4a3428 : INK);
  });
  return {
    parts: [
      box(1.55, 0, SUNK, 2.3, 11.8, 0.26, 0xe9d9a4, { solid: 'wall' }), box(1.55, 0, 2.3, 2.4, 11.9, 0.4, BROWN, { under: true }), plate(rect(1.55, SUNK, 0.3, 11.8), 0.13, 0.135, 0xc9b77e),
      // Brown gate beside the yellow house.
      ...[-7.3, -4.4].map((x) => post(x, 0, SUNK, 2.7, 0.3, 0.4, 0xe6cf86)), box(-5.85, 0, SUNK, 2.4, 2.7, 0.1, 0x6a3a26, { solid: 'wall' }), ...series(12, -7.05, -4.65).map((x) => plate(rect(x, 0.05, 2.35, 0.04), 0.05, 0.06, 0x4a241a)),
      ...ring(1.7, 1.3, 0.72, 0xb98a3a), ...ring(2.35, 0.75, 0.34, 0xc4694c), plate(ellipse(0.95, 1.85, 0.2, 0.12, 8), 0.13, 0.14, 0x8a5a3a),
      ...series(8, 0, 7).flatMap(lock), plate(ellipse(face + 0.15, 1.75, 0.62, 0.42, 12), 0.142, 0.15, INK),
      plate(ellipse(face - 0.12, 1.25, 0.36, 0.52, 13), 0.155, 0.165, 0xc99a76), plate(ellipse(face + 0.12, 1.66, 0.42, 0.22, 10), 0.165, 0.17, INK), ...[-0.24, 0.02].flatMap((d) => [plate(ellipse(face - 0.12 + d, 1.35, 0.075, 0.03, 8), 0.17, 0.175, INK), plate(rect(face - 0.12 + d, 1.43, 1.455, 0.16), 0.17, 0.175, INK)]), plate(ellipse(face - 0.22, 0.98, 0.11, 0.05, 8), 0.17, 0.175, 0x9a3a34),
      ...series(9, 6.1, 7.2).map((x, i) => beam([x, 0.4], [x + 0.1, 0.9 + (i % 3) * 0.25], 0.05, 0.13, 0.14, 0x4f7a35)),
    ],
    texts: [lettering('QUINTAL', -1.6, 1.35, 3.6, 0.85, 0xe9d9a4, '#5a3322', 0.145)],
  };
}

/** Yellow house at the corner of the largo: brown frames, double cornice and pilasters. */
export function yellowHouseFront(): LandmarkModel {
  const dark = 0x4a2a1e;
  const style: WindowStyle = { frame: 0x4a2a1e, pane: 0x2c2622, grid: [3, 4], border: 0.16 };
  const xs = series(7, -8.9, 8.9);
  return {
    parts: [
      plate(rect(0, SUNK, 4, 20.6), 0, 0.04, 0xead694), ...series(12, 0.3, 3).map((y) => plate(rect(0, y, y + 0.012, 20.6), 0.04, 0.043, 0xd6c07c)),
      ...[-10.1, -4.45, 4.45, 10.1].flatMap((x) => [box(x, 0.08, SUNK, 3.1, 0.42, 0.16, dark), box(x, 0.1, SUNK, 0.6, 0.6, 0.2, dark)]),
      box(0, 0.1, 3.05, 3.2, 20.7, 0.2, dark, { under: true }), box(0, 0.22, 3.6, 4, 21, 0.45, dark, { under: true }), plate(rect(0, 4, 4.45, 20.7), -0.1, 0.05, 0xead694, { back: true }), box(0, 0, 4.45, 4.55, 20.8, 0.3, dark, { under: true }),
      ...xs.flatMap((x, i) => [
        ...(i === 3 ? [plate(rect(x, 0, 2.7, 1.5), 0.04, 0.1, dark), plate(rect(x, 0.05, 2.05, 1.1), 0.1, 0.12, 0x6a4030), plate(rect(x, 2.15, 2.55, 1.1), 0.1, 0.12, 0x2c2622), plate(rect(x, 0.05, 2.05, 0.05), 0.12, 0.13, dark)] : windowPane(x, 1.15, 2.45, 1.05, 0.04, style)),
        box(x, 0.1, 2.62, 2.78, 1.6, 0.2, dark, { under: true }),
        ...(i === 3 ? [] : [plate(arch(x, 0.15, 0.4, 0.42), 0.04, 0.06, dark)]),
      ]),
    ],
  };
}

/** Green gates of the garden behind the monastery, between rough walls. */
export function greenGates(): LandmarkModel {
  const green = 0x1f5a40;
  const rough = 0x8f8270;
  const diamonds = (x: number, width: number): Part[] => [0.6, 1.7].map((y) => plate([[x - width / 2, y], [x, y - 0.55], [x + width / 2, y], [x, y + 0.55]], 0.07, 0.085, 0x2f6f50));
  return {
    parts: [
      box(-5.2, 0, SUNK, 2.35, 3.5, 0.26, rough, { solid: 'wall' }), box(5.75, 0, SUNK, 2.3, 2.4, 0.26, rough, { solid: 'wall' }),
      ...[-3.05, 1.6, 3.35, 4.45].map((x, i) => box(x, 0, SUNK, 2.5, i < 2 ? 0.8 : 0.3, 0.42, 0xa39884, { solid: 'wall' })), box(2.55, 0, SUNK, 2.5, 1.35, 0.3, 0xa39884, { solid: 'wall' }),
      box(-0.72, 0, SUNK, 2.4, 3.9, 0.12, green, { solid: 'wall' }), plate(rect(-0.72, 0, 2.4, 0.05), 0.06, 0.09, 0x123a28), ...diamonds(-1.7, 1.8), ...diamonds(0.26, 1.8),
      box(3.9, 0, SUNK, 2.3, 0.85, 0.12, green, { solid: 'wall' }), ...diamonds(3.9, 0.8),
      plate(ellipse(2.5, 1.95, 0.24, 0.24, 12), 0.15, 0.17, 0xd08a34), plate(rect(2.5, 1.75, 2.15, 0.05), 0.17, 0.18, 0x8a5418), plate(rect(2.5, 1.98, 2.03, 0.34), 0.17, 0.18, 0x8a5418),
      ...[-3.25, -2.9].map((x) => plate(rect(x, 1.6, 1.95, 0.28), 0.21, 0.22, 0xf4f2ec)), ...[-3.25, -2.9].map((x) => plate(ellipse(x, 1.78, 0.09, 0.09, 8), 0.22, 0.23, RED)),
      ...series(10, 0, 9).map((i) => plate(ellipse(-6.6 + (i % 5) * 0.7, 0.5 + Math.floor(i / 5) * 0.9, 0.24, 0.16, 6), 0.13, 0.135, i % 2 ? 0x7d705f : 0xa09382)),
      ...coil(-6.95, 6.95, 2.5, 0),
    ],
  };
}

/** Rusty fence of the house in the garden. */
export const rustyFence = (): LandmarkModel => ({
  parts: [
    box(0, 0, SUNK, 0.25, 8.5, 0.22, 0x8b857b, { solid: 'post' }), ...series(48, -4.2, 4.2).map((x, i) => box(x, 0, 0.25, 2.15 + (i % 2) * 0.12, 0.035, 0.035, RUST)),
    ...[0.45, 1.2, 1.95].map((y) => box(0, 0, y, y + 0.05, 8.5, 0.05, RUST, { under: true })), barrier(-4.25, 4.25, 2.2), ...coil(-4.25, 4.25, 2.2, 0),
  ],
});

/** Closed iron gate with scrolls, between two dark pillars. */
export function scrollGate(): LandmarkModel {
  const scroll = (x: number, y: number, r: number): Part[] => Array.from({ length: 8 }, (_, i) => {
    const at = (k: number): P2 => [x + Math.cos((k / 8) * Math.PI * 2) * r, y + Math.sin((k / 8) * Math.PI * 2) * r];
    return beam(at(i), at(i + 1), 0.035, -0.02, 0.02, RUST);
  });
  return {
    parts: [
      ...[-2.4, 2.4].flatMap((x) => [box(x, 0, SUNK, 2.75, 0.75, 0.6, 0x6b635a, { solid: 'wall' }), box(x, 0, 2.75, 2.95, 0.95, 0.8, 0x544d46, { under: true })]),
      ...[-1, 1].flatMap((side) => [
        box(side, 0, 0.1, 0.65, 1.95, 0.05, 0x7a5a48), ...series(12, 0.08, 1.92).map((x) => box(side * x, 0, 0.1, 2 + (x / 2) * 0.35, 0.03, 0.03, RUST)),
        ...[0.65, 1.15, 1.95].map((y) => box(side, 0, y, y + 0.045, 1.95, 0.045, RUST, { under: true })),
        ...scroll(side, 1.55, 0.36), ...scroll(side, 1.55, 0.18), ...scroll(side * 0.45, 1.6, 0.17), ...scroll(side * 1.55, 1.6, 0.17),
      ]),
      plate(rect(-2.4, 0.5, 1, 0.45), 0.3, 0.31, 0xf0e8d0), plate(ellipse(-2.4, 0.75, 0.16, 0.12, 8), 0.31, 0.32, 0x4a7ac0), barrier(-2.05, 2.05, 2.4),
    ],
  };
}

/** Fan palm that keeps its dry leaves around the trunk. */
export function skirtPalm(): LandmarkModel {
  /** Round leaf at the end of a stalk. */
  const fan = (angle: number, reach: number, lift: number, color: number): Part[] => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const at = (d: number, y: number, s: number) => [cos * d - sin * s, 5.6 + y, sin * d + cos * s] as const;
    const mid = reach * 0.5;
    return [
      sheet([at(0, 0, 0.03), at(mid, lift, 0.03), at(mid, lift, -0.03), at(0, 0, -0.03)], 0x7d8a48),
      sheet([at(mid, lift, 0), at(mid + 0.25, lift + 0.1, -0.5), at(reach, lift - 0.35, -0.42), at(reach + 0.2, lift - 0.5, 0), at(reach, lift - 0.35, 0.42), at(mid + 0.25, lift + 0.1, 0.5)], color),
    ];
  };
  return {
    parts: [
      round(0, 0, SUNK, 5.6, 0.22, 0.16, 0x8a7a66, 7, { solid: 'post' }),
      round(0, 0, 3.3, 4.6, 0.26, 0.5, 0x9a7f56, 9, { under: true }), round(0, 0, 4.6, 5.5, 0.5, 0.22, 0x7d6844, 9),
      ...series(9, 0, 5.585).flatMap((a) => fan(a, 1.75, -0.35, 0x5c7f38)), ...series(8, 0.3, 5.8).flatMap((a) => fan(a, 1.65, 0.45, 0x6f9440)), ...series(5, 0.1, 5.1).flatMap((a) => fan(a, 1.1, 1.05, 0x7fa34c)),
    ],
  };
}

/** Piece of the blue railing of the largo, two metres long, with a bed of red dracaenas behind it. The next piece continues it. */
export function plantedRailing(): LandmarkModel {
  const leaves = (x: number, z: number, h: number): Part[] => series(3, 0, 2).flatMap((tier) => series(6, 0, 5).map((i): Part => {
    const a = (i / 6) * Math.PI * 2 + tier * 0.5 + x, c = Math.cos(a), s = Math.sin(a);
    const y = h * (0.35 + tier * 0.28), r = 0.52 - tier * 0.1;
    return sheet([[x, y, z], [x + c * r * 0.6 - s * 0.08, y + 0.32, z + s * r * 0.6 + c * 0.08], [x + c * r, y + 0.3, z + s * r], [x + c * r * 0.6 + s * 0.08, y + 0.32, z + s * r * 0.6 - c * 0.08]], [0x6e2a3e, 0x8f3a4c, 0xa8505a][(i + tier) % 3]!);
  }));
  return {
    parts: [
      ...[-1, 1].map((x) => box(x, 0, SUNK, 0.8, 0.07, 0.07, RAIL_BLUE)), ...[0.42, 0.78].map((y) => box(0, 0, y, y + 0.07, 2.06, 0.07, RAIL_BLUE, { under: true })), barrier(-1.02, 1.02, 0.85),
      ...[-0.14, -1.16].map((z) => box(0, z, SUNK, 0.15, 2.06, 0.12, 0xcfc9bd)), box(0, -0.65, SUNK, 0.1, 2.06, 0.94, 0x7a5a3c),
      ...[[-0.62, -0.6, 1.05], [0.05, -0.76, 1.3], [0.66, -0.58, 0.95]].flatMap(([x, z, h]) => leaves(x!, z!, h!)),
    ],
  };
}

/** Basketball hoop of the school yard. */
export const hoop = (): LandmarkModel => ({
  parts: [
    round(0, 0, SUNK, 3.3, 0.08, 0.08, 0xd8dad8, 7, { solid: 'post' }), box(0, 0.45, 3, 3.08, 0.08, 0.9, 0xd8dad8, { under: true }),
    box(0, 0.9, 2.75, 3.8, 1.7, 0.05, WHITE, { under: true }), plate(rect(0, 2.95, 3.35, 0.55), 0.925, 0.935, RED), plate(rect(0, 3, 3.3, 0.45), 0.935, 0.94, WHITE),
    round(0, 1.2, 3, 3.04, 0.24, 0.24, 0xe8762c, 9, { under: true }), round(0, 1.2, 2.6, 3, 0.13, 0.22, 0xe4e7e6, 7),
  ],
});

/** Black bin with wheels, scribbled like everything around it. */
export const dumpster = (): LandmarkModel => ({
  parts: [
    box(0, 0, 0.18, 1.15, 1.25, 0.85, CHARCOAL, { top: [1.08, 1.12], solid: 'post' }), box(0, 0, 1.15, 1.27, 1.42, 1.02, GREY, { under: true }), ...[-0.5, 0.5].flatMap((x) => [-0.3, 0.3].map((z) => box(x, z, 0, 0.18, 0.08, 0.16, BLACK))),
    ...tag(-0.45, 0.6, 7, 0.32, 0x6fc4b0, 0.47), plate(triangle(0.35, 0.95, 0.16, 0.12), 0.48, 0.49, WHITE),
  ],
});

/** Sign of the parking lot. The letter is drawn, because the cells of the text atlas are too wide for it. */
export const lotSign = (): LandmarkModel => ({
  parts: [
    box(0, 0, SUNK, 3.1, 0.09, 0.09, STEEL, { solid: 'post' }), box(0, 0.06, 2.2, 3.1, 0.8, 0.05, BLUE, { under: true }),
    plate(ellipse(0.04, 2.81, 0.2, 0.19, 14), 0.085, 0.09, WHITE), plate(rect(-0.13, 2.32, 3, 0.1), 0.085, 0.095, WHITE), plate(ellipse(0.04, 2.81, 0.1, 0.1, 12), 0.09, 0.1, BLUE),
  ],
});
