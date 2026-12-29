import { coil, swell, tag } from './barModels.ts';
import { SUNK, beam, box, ellipse, plate, rect, round, series, sheet, windowPane } from './parts.ts';
import type { LandmarkModel, Part, WindowStyle } from './parts.ts';

/* Fronts of the buildings around Praça Frei Baraúna. The wall itself is at Z 0. */

const BLACK = 0x1e2022;
const INK = 0x2a2c30;
const DARK = 0x3d4246;
const WHITE = 0xefeae0;
const STEEL = 0x8f979b;
const GLASS = 0x33424a;
const barred: WindowStyle = { frame: DARK, pane: GLASS, grid: [4, 3], border: 0.06 };

/** Closed rolling shutter. */
const shutter = (x: number, y1: number, width: number, color = 0x8d9294): Part[] => [
  plate(rect(x, 0, y1, width), 0.02, 0.05, color),
  ...series(Math.round(y1 / 0.28), 0.15, y1 - 0.12).map((y) => plate(rect(x, y, y + 0.05, width), 0.05, 0.065, 0x74797c)),
];

/** Railing of thin bars. */
const rail = (x0: number, x1: number, y0: number, y1: number, z: number, color: number, gap = 0.16): Part[] => [
  ...[y0, y1].map((y) => box((x0 + x1) / 2, z, y, y + 0.05, x1 - x0, 0.05, color, { under: true })),
  ...series(Math.round((x1 - x0) / gap) + 1, x0 + 0.02, x1 - 0.02).map((x) => box(x, z, y0, y1, 0.035, 0.035, color)),
];

const airConditioner = (x: number, y: number): Part[] => [
  box(x, 0.2, y, y + 0.55, 0.8, 0.35, 0xe2e2dc, { under: true }), plate(ellipse(x - 0.12, y + 0.28, 0.2, 0.2, 10), 0.375, 0.385, 0x9aa0a3),
];

/** Convenience store behind its parking lot: red and yellow band under a slanted roof. */
export function convenienceStore(): LandmarkModel {
  return {
    parts: [
      plate(rect(0, 0, 2.8, 11.6), 0, 0.04, DARK), ...series(6, -4.75, 4.75).map((x) => plate(rect(x, 0.1, 2.7, 1.7), 0.04, 0.06, 0x6f8f98)),
      box(0, 0.25, 2.8, 4.1, 12.6, 0.5, 0xc8262c, { under: true }), box(0, 0.28, 2.75, 3.05, 12.62, 0.5, 0xf0c52e, { under: true }),
      plate(rect(0, 4.1, 5.2, 12.2), 0.02, 0.05, 0x3f9a7a), ...series(6, -5, 5).map((x) => plate(rect(x, 4.1, 5.2, 0.08), 0.05, 0.08, DARK)),
      { ...beam([-7, 5.25], [7, 5.9], 0.12, -2, 2.6, 0x70777b) },
      box(6.6, 1, SUNK, 7.4, 0.35, 1.3, 0xc8262c, { solid: 'post' }), box(6.6, 1, 6.2, 6.7, 0.37, 1.32, 0xf0c52e),
    ],
    texts: [{ text: 'CONVENIÊNCIA', x: -1, y: 3.55, z: 0.52, width: 4.6, height: 0.7, background: '#c8262c', ink: '#ffffff' }],
  };
}

/** Gate covered with a mural, and a brick wall with a face. */
export function paintedGate(): LandmarkModel {
  return {
    parts: [
      box(-0.9, 0, SUNK, 2.6, 3.9, 0.12, 0x232a4a, { solid: 'wall' }), box(-0.9, 0, 2.6, 3.4, 3.9, 0.04, 0x5a4a40), box(-2.95, 0, SUNK, 4.2, 0.25, 0.3, 0xb5aea3, { solid: 'wall' }),
      ...([[-2.2, 1.3], [-1.4, 1.25], [-0.55, 1.35], [0.3, 1.3]] as const).flatMap(([x, y], i) => swell(x, y, 0.4, i % 2 ? 0.72 : 0.6, 0x3a4a8c, 0.07)),
      ...([[-2.2, 1.3], [-1.4, 1.25], [-0.55, 1.35]] as const).map(([x, y]) => plate(ellipse(x, y, 0.12, 0.25, 7), 0.1, 0.11, WHITE)), ...swell(0.82, 1.5, 0.16, 0.4, 0xc8262c, 0.07),
      box(2, 0, SUNK, 3.4, 1.7, 0.3, 0xa9583c, { solid: 'wall' }), ...series(9, 0.2, 3.1).map((y) => plate(rect(2, y, y + 0.03, 1.7), 0.15, 0.155, 0x8a4630)),
      plate(ellipse(2, 1.35, 0.78, 1, 12), 0.155, 0.165, WHITE), plate(ellipse(2.1, 1.85, 0.34, 0.2, 9), 0.165, 0.175, INK), plate(ellipse(2.1, 1.85, 0.12, 0.13, 8), 0.175, 0.18, WHITE),
      plate(rect(1.95, 0.75, 1.05, 0.9), 0.165, 0.175, INK), ...series(5, 1.6, 2.3).map((x) => plate(rect(x, 0.8, 1, 0.13), 0.175, 0.18, WHITE)),
      ...series(5, 1.4, 2.6).map((x) => box(x, -0.05, 3.4, 4.3 + (x % 0.6), 0.04, 0.04, 0x6e5a4c)),
    ],
  };
}

/** Blue building with balconies over closed shops. */
export function blueFlats(): LandmarkModel {
  const floors = [4.1, 7.1, 10.1];
  return {
    parts: [
      plate(rect(0, 0, 3.4, 14.8), 0, 0.02, 0xa9a49c),
      ...[-7, -4.3, 0, 3.9].map((x) => plate(rect(x, 0, 3.4, 0.7), 0.02, 0.09, DARK)),
      ...shutter(-5.6, 2.5, 2), ...shutter(-2.2, 2.6, 3.4), ...shutter(2, 2.6, 3.2),
      ...tag(-6.4, 0.9, 7, 0.7, INK, 0.06), ...tag(-3.6, 0.9, 10, 0.8, INK, 0.06), ...tag(0.7, 1, 9, 0.8, INK, 0.06), ...tag(-4.5, 1.3, 2, 0.8, WHITE, 0.09),
      plate(rect(-5.4, 2.6, 3.4, 2.4), 0.03, 0.08, 0xc98a5a),
      plate(rect(2, 2.65, 3.65, 3.9), 0.05, 0.12, 0xf4f2ec), plate(ellipse(2, 3.15, 0.45, 0.35, 12), 0.12, 0.13, 0x2f6fb0), plate(rect(1, 3.1, 3.18, 1.5), 0.12, 0.13, 0x5a9ad0), plate(rect(3.1, 3.1, 3.18, 1.2), 0.12, 0.13, 0x5a9ad0),
      plate(rect(5, 0.4, 2.2, 0.8), 0.02, 0.05, 0xe8762c), plate(rect(6.3, 0, 2.6, 1), 0.02, 0.03, 0x23282c),
      ...floors.flatMap((y) => [
        box(-1.6, 0.6, y - 0.25, y, 10.4, 1.2, 0x6f86b4, { under: true, solid: 'wall' }),
        ...rail(-6.8, 3.6, y, y + 0.95, 1.15, 0x3c4a66, 0.4), ...rail(-6.8, 3.6, y + 0.5, y + 0.55, 1.15, 0x3c4a66, 5),
        ...[-5.2, -1.4, 2.2].flatMap((x) => windowPane(x, y + 0.9, y + 2.1, 1.7, 0, barred)), plate(rect(0.4, y, y + 2.15, 0.85), 0, 0.03, GLASS),
        ...windowPane(5.4, y + 0.8, y + 2, 1.5, 0, barred),
      ]),
      ...airConditioner(3.1, 6.2), ...airConditioner(-3.4, 9.3), ...airConditioner(4.2, 4.4),
    ],
  };
}

/** Narrow grey building with bands of windows and a painted shutter. */
export function greyShop(): LandmarkModel {
  return {
    parts: [
      plate(rect(0, 2.6, 3.9, 4.1), 0, 0.03, GLASS), ...shutter(0, 2.6, 4.1, 0xd5d5d0),
      ...([[-1.5, 1.3], [-0.6, 1.2], [0.35, 1.3], [1.35, 1.2]] as const).flatMap(([x, y], i) => swell(x, y, 0.5, 0.75 - (i % 2) * 0.1, 0xb9bcc0, 0.065)),
      ...[-0.7, 0, 1].map((x, i) => plate(rect(x, 2, 2.4, 0.55), 0.1, 0.11, i === 1 ? 0xc8262c : 0x2456a0)),
      ...[5.4, 8].flatMap((y) => windowPane(0, y, y + 1.3, 5.6, 0, { frame: 0x9a9fa3, pane: 0x5c7376, grid: [8, 2], border: 0.08 })),
      ...tag(-2.6, 7.2, 15, 0.6, WHITE, 0), box(0, 0.1, 4.2, 4.35, 6.2, 0.2, 0x8d9294, { under: true }),
    ],
  };
}

/** Office with a black front and a screen of dark slats above. */
export function slattedOffice(): LandmarkModel {
  return {
    parts: [
      plate(rect(0, 0, 3.1, 5.2), 0, 0.03, BLACK), plate(rect(-0.5, 0.1, 2.5, 3.2), 0.03, 0.05, 0x2c3a40), ...[-1.3, 0.3].map((x) => plate(rect(x, 0.1, 2.5, 0.06), 0.05, 0.08, STEEL)),
      box(0, 0.25, 3.1, 4.6, 5.3, 0.5, 0xf1efe9, { under: true }), box(0.2, 0.54, 3.55, 4.45, 3.9, 0.06, BLACK, { under: true }),
      ...series(27, -2.55, 2.55).map((x) => box(x, 0.4, 4.6, 6.9, 0.07, 0.07, 0x26292c)), ...[4.65, 5.7, 6.85].map((y) => box(0, 0.4, y, y + 0.06, 5.2, 0.05, 0x26292c, { under: true })),
    ],
    texts: [{ text: 'ADVOCACIA', x: 0.2, y: 4, z: 0.58, width: 3.2, height: 0.6, background: '#1e2022', ink: '#f4f2ec' }],
  };
}

/** Dark fence of narrow slats. */
export const slattedFence = (): LandmarkModel => ({
  parts: [
    box(0, 0, SUNK, 0.35, 8, 0.2, DARK, { solid: 'post' }), ...series(33, -3.9, 3.9).map((x) => box(x, 0, 0.35, 2.4, 0.16, 0.04, 0x4c5054)),
    ...[-4, 0, 4].map((x) => box(x, 0, SUNK, 2.6, 0.2, 0.2, DARK, { solid: 'post' })), box(0, -0.05, 0.3, 2.4, 8, 0.02, DARK, { solid: 'wall' }),
  ],
});

/** Yellow house from the forties: white balcony over the porch, stone wall with palings. */
export function yellowBalcony(): LandmarkModel {
  const brown: WindowStyle = { frame: 0x5a3322, pane: 0x7a4630, grid: [2, 7], border: 0.08 };
  const stone = 0xa49c90;
  return {
    parts: [
      plate(rect(0, SUNK, 1.1, 7.8), 0, 0.05, WHITE),
      plate(rect(0, 0, 3.1, 2.3), 0.05, 0.07, 0x9a6a2c), plate(rect(-0.1, 0.1, 2.5, 1.1), 0.07, 0.1, 0x5a3322), ...[-1.25, 1.25].map((x) => box(x, 0.45, SUNK, 3.3, 0.22, 0.8, 0xe0a848, { solid: 'post' })),
      box(0, 0.5, 3.3, 3.5, 3.5, 1.05, WHITE, { under: true }), box(0, 0.98, 3.5, 4.35, 3.5, 0.1, WHITE), ...[-1.72, 1.72].map((x) => box(x, 0.5, 3.5, 4.35, 0.1, 1, WHITE)), box(0, 0.98, 4.35, 4.43, 3.6, 0.18, WHITE, { under: true }),
      ...series(9, -1.3, 1.3).flatMap((x) => [plate([[x - 0.13, 3.93], [x, 3.72], [x + 0.13, 3.93], [x, 4.14]], 1.03, 1.04, 0xb58a3c)]),
      plate(rect(0, 3.5, 5.6, 1), 0, 0.05, 0x5a3322), sheet([[-1.9, 6.3, 0.05], [1.9, 6.3, 0.05], [2.2, 5.9, 1.1], [-2.2, 5.9, 1.1]], 0xd8d2c4),
      ...[-2.7, 2.7].flatMap((x) => [...windowPane(x, 4, 5.6, 1.1, 0, brown), ...windowPane(x, 1.4, 2.7, 0.9, 0.05, barred)]),
      box(0, 0.15, 7.1, 7.35, 7.9, 0.3, 0xe0a848, { under: true }),
      box(0, 1.35, SUNK, 0.75, 7.8, 0.3, stone, { solid: 'post' }), ...series(26, -3.7, 3.7).map((x, i) => plate(ellipse(x, 0.2 + (i % 3) * 0.2, 0.17, 0.12, 6), 1.5, 1.51, i % 2 ? 0xbab2a4 : 0x8d857a)),
      ...[-3.7, -1.3, 1.3, 3.7].map((x) => box(x, 1.35, SUNK, 1.35, 0.5, 0.45, stone, { solid: 'post' })), ...rail(-3.7, 3.7, 0.8, 1.9, 1.35, 0xc9ccc8, 0.15),
    ],
  };
}

/** Beige depot behind a white gate with razor wire. */
export function beigeDepot(): LandmarkModel {
  return {
    parts: [
      plate(rect(0, SUNK, 3.4, 8.8), 0, 0.03, 0xe4e0d4), box(0, 0.06, 3.4, 3.5, 8.8, 0.12, 0xbfb8a4, { under: true }),
      ...[-2.8, 0.8, 3.1].map((x, i) => plate(rect(x, 1.4, 2.9, i === 1 ? 1.9 : 1.4), 0.03, 0.06, 0x8fa8bc)), ...series(6, 1.6, 2.7).map((y) => plate(rect(-0.9, y, y + 0.08, 1.2), 0.03, 0.08, DARK)),
      round(-3.4, 0.3, 4.6, 5.1, 0.28, 0.28, 0x6e6a60, 9, { under: true }), box(4.2, 0.12, 0, 6.2, 0.16, 0.16, STEEL),
      ...[-4.3, 1.5, 4.3].map((x) => box(x, 1.4, SUNK, 2.6, 0.4, 0.4, WHITE, { solid: 'post' })), ...rail(-4.1, 4.1, 0.15, 2.3, 1.4, 0xd5d8d6, 0.13), ...rail(-4.1, 4.1, 1.2, 1.25, 1.4, 0xd5d8d6, 5),
      { shape: 'ramp', x0: -4.3, x1: 4.3, color: STEEL, solid: 'post', back: { z: 1.35, y: 2.4 }, front: { z: 1.45, y: 2.4 } },
      ...coil(-4.1, 4.1, 2.35, 1.4),
    ],
  };
}

/** Teal building with wide mesh gates and a dark neighbour at its side. */
export function tealGarage(): LandmarkModel {
  const teal = 0x5fb3b8;
  const pale = 0xe4e7e6;
  return {
    parts: [
      plate(rect(-2.4, SUNK, 3.4, 10.2), 0, 0.03, teal), plate(rect(-2.4, 3.4, 6.2, 10.2), 0, 0.02, 0xdcd9e2),
      box(-2.4, 0.1, 3.35, 3.6, 10.2, 0.2, 0x3f8f96, { under: true }),
      ...[-4.6, 0].flatMap((x) => [
        plate(rect(x, 0, 2.6, 3.6), 0.03, 0.05, 0xb9d6d8), ...rail(x - 1.8, x + 1.8, 0.05, 2.55, 0.1, pale, 0.2),
        ...[0.9, 1.7].map((y) => plate(rect(x, y, y + 0.06, 3.6), 0.09, 0.12, pale)),
      ]),
      plate(rect(-4.6, 2.7, 3.3, 1.8), 0.05, 0.12, WHITE), plate(rect(-4.6, 2.85, 3.15, 1.2), 0.12, 0.13, 0x4fa05a),
      ...windowPane(-2.4, 4.3, 5.4, 3, 0.02, barred),
      plate(rect(5.2, SUNK, 6.2, 4.8), 0, 0.04, 0x2a2d31), plate(rect(5.2, 0, 2.7, 3.6), 0.04, 0.06, 0x3a4a34),
      ...rail(3.4, 7, 0.1, 2.6, 0.12, BLACK, 0.18),
    ],
  };
}

/** White modern house: a closed box over the garage, and a wall of ivy. */
export function ivyHouse(): LandmarkModel {
  return {
    parts: [
      plate(rect(-1.5, 0, 2.7, 11), 0, 0.03, 0x6b5a48), box(0, 0.7, 2.9, 6.1, 14.4, 1.4, 0xe3e4e4, { under: true, solid: 'wall' }),
      ...[1.8, 5.4].flatMap((x) => [plate(rect(x, 3.5, 5.6, 1.2), 1.4, 1.43, 0xb4babd), ...series(7, 3.6, 5.4).map((y) => plate(rect(x, y, y + 0.05, 1.2), 1.43, 1.46, 0x8f979b))]),
      box(-3.6, 1.9, SUNK, 0.6, 7, 0.25, 0xa49c90, { solid: 'post' }), ...rail(-7, -0.2, 0.6, 1.9, 1.9, 0xc9ccc8, 0.15),
      box(3.8, 1.9, SUNK, 2.5, 6.8, 0.5, 0x47703a, { solid: 'wall' }),
      // Sides of the front garden, up to the house.
      ...[-7, 7.1].map((x) => box(x, 0.95, SUNK, 1.9, 0.2, 1.9, 0xa49c90, { solid: 'wall' })),
      ...Array.from({ length: 42 }, (_, i) => plate(ellipse(0.7 + (i % 14) * 0.48, 0.4 + Math.floor(i / 14) * 0.8 + (i % 3) * 0.12, 0.3, 0.34, 6), 2.15, 2.18 + (i % 4) * 0.02, [0x4f7a35, 0x5f8a3a, 0x3f6a30][i % 3]!)),
    ],
  };
}

/** Small cream house with a tall green door, scribbled all over. */
export function creamHouse(): LandmarkModel {
  const green: WindowStyle = { frame: 0x1f4a40, pane: 0x12302a, grid: [3, 4], border: 0.05 };
  return {
    parts: [
      plate(rect(-2.4, 0, 3, 1.2), 0, 0.05, 0x1f4a40), ...series(4, -2.8, -2).map((x) => plate(rect(x, 0.15, 2.9, 0.05), 0.05, 0.07, 0x3f7a6a)),
      ...[0.2, 1.9].flatMap((x) => windowPane(x, 1.7, 2.9, 0.8, 0, green)), plate(rect(1, 0, 0.9, 4.4), 0, 0.02, 0xd8c6a4),
      ...tag(-0.6, 3.15, 11, 0.5, INK, 0), ...tag(-1.2, 1, 12, 0.6, 0x3f8f96, 0.02), ...tag(-1, 0.25, 15, 0.45, INK, 0.02), box(0, 0.2, 3.95, 4.1, 6.8, 0.5, 0x5a463c, { under: true }),
    ],
  };
}

/** Green two-storey house with a balcony of concrete balusters. */
export function greenHouse(): LandmarkModel {
  const light = 0xb5cf8a;
  return {
    parts: [
      plate(rect(0, SUNK, 1.4, 7.3), 0, 0.06, 0x6f8f5a), ...Array.from({ length: 30 }, (_, i) => plate(ellipse(-3.3 + (i % 10) * 0.73, 0.2 + Math.floor(i / 10) * 0.45, 0.2, 0.12, 5), 0.06, 0.075, 0x5f7f4c)),
      ...windowPane(-0.9, 1.6, 2.9, 2.6, 0, { frame: 0xe4e7e0, pane: 0x5c6a5c, grid: [12, 4], border: 0.05 }, false),
      plate(rect(2.3, 0, 2.9, 1.1), 0.06, 0.09, 0xd5d9d4), ...windowPane(2.3, 1.1, 2.6, 0.7, 0.09, { frame: 0xc2c6c2, pane: 0x8fa0a0, grid: [2, 3], border: 0.03 }),
      box(0, 0.35, 3.9, 4.1, 7.3, 0.7, light, { under: true }), ...series(18, -3.4, 3.4).map((x) => box(x, 0.6, 4.1, 4.75, 0.14, 0.12, 0x9ab672)), box(0, 0.6, 4.75, 4.9, 7.3, 0.2, light, { under: true }),
      plate(rect(1, 4.1, 6.8, 4), 0, 0.02, 0x4a4238), ...windowPane(1, 4.6, 6, 1.6, 0.02, barred), ...windowPane(-2.4, 4.7, 6.4, 1.5, 0, { frame: 0x7a8f5a, pane: 0x5c7376, grid: [3, 3], border: 0.08 }),
      box(0, 0.2, 7.4, 7.7, 7.4, 0.4, light, { under: true }),
    ],
  };
}

/** Register office: dark house of one floor, with a tall parapet and slanted awnings. */
export function registryFront(): LandmarkModel {
  const wall = 0x676c71;
  const trim = 0x45494e;
  const windows = [-5, -3.4, -0.9, 0.9, 3.4, 5];
  return {
    parts: [
      box(0, -0.15, SUNK, 6.3, 12.2, 0.35, wall), plate(rect(0, SUNK, 0.55, 12.2), 0.03, 0.09, trim), box(0, 0.08, 1.15, 1.28, 12.2, 0.2, trim, { under: true }),
      ...[-6, -2.15, 2.15, 6].flatMap((x) => [plate(rect(x, 0, 6.3, 0.42), 0.03, 0.12, trim), ...[-0.1, 0.1].map((d) => plate(rect(x + d, 1.4, 4.3, 0.05), 0.12, 0.14, 0x33373b))]),
      ...[[4.3, 0.3], [6.2, 0.4]].map(([y, d]) => box(0, d! / 2, y!, y! + 0.18, 12.6, d!, trim, { under: true })),
      // Deep enough to cover the eaves of the roof behind it.
      box(0, 0.4, 4.52, 5, 12.6, 0.8, trim, { under: true }),
      ...[-4, 0, 4].map((x) => plate(ellipse(x, 5.6, 0.32, 0.32, 12), 0.03, 0.1, trim)),
      ...windows.flatMap((x) => [
        ...windowPane(x, 1.35, 3, 1, 0.03, { frame: BLACK, pane: 0xaab4b4, grid: [3, 4], border: 0.06 }),
        sheet([[x - 0.75, 3.75, 0.05], [x + 0.75, 3.75, 0.05], [x + 0.75, 2.65, 1.05], [x - 0.75, 2.65, 1.05]], 0x3a3d3c),
        sheet([[x - 0.75, 2.65, 1.05], [x + 0.75, 2.65, 1.05], [x + 0.75, 2.42, 1.05], [x - 0.75, 2.42, 1.05]], 0x4a4d4c),
        ...[-0.75, 0.75].map((d) => sheet([[x + d, 3.75, 0.05], [x + d, 2.65, 1.05], [x + d, 2.65, 0.05]], 0x33373b)),
      ]),
      ...[-4.2, -0.9, 0.9, 4.2].map((x) => plate(ellipse(x, 0.28, 0.1, 0.1, 8), 0.09, 0.1, BLACK)),
    ],
  };
}

/** Way in to the parking lot of the register office, with its sign and a painted brick wall. */
export function registryGate(): LandmarkModel {
  const wall = 0x565b60;
  return {
    parts: [
      // Seen from the street, the office is on the left.
      ...[-8.6, -6.4].map((x) => box(x, 0, SUNK, 3.2, 0.7, 0.3, wall, { solid: 'wall' })), box(-7.5, 0, 2.6, 3.4, 2.9, 0.3, wall, { under: true }),
      plate([[-8.25, 2.6], [-8.25, 2], [-7.9, 2.6]], -0.15, 0.15, wall, { back: true }), plate([[-6.75, 2.6], [-7.1, 2.6], [-6.75, 2]], -0.15, 0.15, wall, { back: true }),
      ...[-6.9, -6.1].map((x) => box(x, -0.4, SUNK, 5.6, 0.1, 0.1, BLACK, { solid: 'post' })), box(-6.4, -0.4, 5, 5.7, 2.4, 0.2, 0xe4e7e0, { under: true }), box(-6.1, -0.4, 3.6, 5, 0.6, 0.18, 0xe4e7e0, { under: true }),
      box(4, 0, SUNK, 2.5, 9.6, 0.25, 0x4c4f53, { solid: 'wall' }), ...series(8, 0.25, 2.3).map((y) => plate(rect(4, y, y + 0.025, 9.6), 0.125, 0.13, 0x3a3d40)),
      ...swell(0.6, 0.9, 0.35, 0.5, 0xd8c13a, 0.13), ...swell(1.2, 0.95, 0.35, 0.5, 0xd8c13a, 0.13), ...swell(1.8, 0.9, 0.35, 0.5, 0xd8c13a, 0.13), plate([[0.5, 1.5], [1.9, 1.5], [1.2, 2.2]], 0.13, 0.15, 0x3a7ab0),
      ...tag(3.4, 1.2, 14, 0.6, 0x7a6a9a, 0.12), box(-0.95, 0, SUNK, 2.6, 0.15, 0.15, BLACK, { solid: 'post' }),
    ],
    texts: [{ text: 'CARTÓRIO', x: -6.4, y: 5.35, z: -0.28, width: 2.2, height: 0.5, background: '#e4e7e0', ink: '#2f6a5a' }],
  };
}

/** Shop at the corner of Rua Cesário Mota under a beige block of flats. */
export function cornerBazaar(): LandmarkModel {
  return {
    parts: [
      plate(rect(0, 0, 3.9, 9.8), 0, 0.03, 0x2f7fd0), box(0, 0.15, 2.9, 3.9, 9.9, 0.3, 0x2468b0, { under: true }),
      plate(rect(-2, 0.3, 2.7, 4), 0.03, 0.05, 0x2c3a40), ...rail(-4, 0, 0.35, 2.65, 0.1, 0xd5d8d6, 0.2), plate(rect(2.6, 0.1, 2.7, 3), 0.03, 0.05, 0x4a4238), ...[0.95, 4.25].map((x) => box(x, 0.1, 0.1, 2.7, 0.5, 0.08, 0xc9ccc8)),
      ...[4.8, 7.8, 10.8].flatMap((y) => [-3, 0.2, 3.3].flatMap((x, i) => [
        plate(rect(x, y - 0.3, y + 2.4, 1.9), 0, 0.03, i === 1 ? 0xb5563c : 0xd8cbb0), ...windowPane(x, y + 0.5, y + 1.8, 1.3, 0.03, { frame: 0xc9ccc8, pane: GLASS, grid: [2, 1], border: 0.06 }),
      ])),
    ],
    texts: [{ text: 'BAZAR', x: 0, y: 3.4, z: 0.32, width: 3, height: 0.65, background: '#2468b0', ink: '#ffffff' }],
  };
}
