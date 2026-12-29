import { BULB } from '../render/palette.ts';
import { plant, tag } from './barModels.ts';
import { SUNK, beam, box, ellipse, plate, rect, round, series, sheet, turned } from './parts.ts';
import type { LandmarkModel, P2, Part } from './parts.ts';

/* Objects of Praça Frei Baraúna, seen from the front like every landmark. */

const RED = 0xc8262c;
const BLACK = 0x1e2022;
const STEEL = 0x8f979b;
const BARK = 0x6b5140;
const WHITE = 0xefeae0;
const INK = 0x2a2c30;
const EARTH = 0xa0623f;
const LEAVES = [0x4f7a35, 0x5f8a3a, 0x6f9440, 0x47703a];

/** Rounded mass of leaves: a wide belt that closes above and below. */
const clump = (x: number, y: number, z: number, r: number, h: number, color: number): Part[] => [
  round(x, z, y - h * 0.4, y, r * 0.62, r, color, 8, { under: true }),
  round(x, z, y, y + h * 0.6, r, r * 0.45, color, 8),
];

/** Branch that leaves the trunk towards an angle. */
const branch = (angle: number, from: P2, to: P2, width: number): Part =>
  turned([beam(from, to, width, -width / 2, width / 2, BARK)], 0, 0, angle)[0]!;

/** Huge spreading tree of Rua Frei Baraúna, with ferns on the trunk. */
export function rainTree(): LandmarkModel {
  const arms = [0.3, 1.5, 2.6, 3.9, 5.1];
  return {
    parts: [
      round(0, 0, SUNK, 0.5, 1.15, 0.72, BARK, 9),
      round(0, 0, 0.5, 3.4, 0.72, 0.6, BARK, 9, { solid: 'post' }),
      ...arms.flatMap((a, i) => [branch(a, [0.1, 2.7], [3, 6.2 + (i % 2) * 0.5], 0.42), branch(a + 0.12, [2.8, 6], [5.6, 8.1], 0.24)]),
      ...arms.flatMap((a, i) => {
        const r = 5.1 + (i % 2) * 0.8;
        return clump(Math.cos(a) * r, 8.4 + (i % 3) * 0.5, -Math.sin(a) * r, 3.5, 2.5, LEAVES[i % 4]!);
      }),
      ...clump(0, 9.9, 0, 4.2, 2.6, LEAVES[2]!),
      ...[0.4, 2.4, 4.5].flatMap((a) => plant(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 2.7, 0.7)),
    ],
  };
}

/** Old fig tree, with roots like walls and others that hang from the branches. */
export function figTree(): LandmarkModel {
  const arms = [0.2, 1.3, 2.4, 3.6, 4.7, 5.6];
  return {
    parts: [
      round(0, 0, SUNK, 3.6, 1.5, 1, 0x7b6a5a, 10, { solid: 'post' }),
      ...series(9, 0, 5.6).map((a, i): Part => turned([
        plate([[0.7, 0], [2.6 + (i % 3) * 0.7, 0], [0.7, 1.5 + (i % 2) * 0.7]], -0.12, 0.12, 0x7b6a5a, { back: true }),
      ], 0, 0, a)[0]!),
      ...arms.flatMap((a, i) => [branch(a, [0.4, 2.8], [4.4, 5.8 + (i % 2) * 0.6], 0.55)]),
      ...arms.flatMap((a, i) => clump(Math.cos(a) * 4.6, 7.2 + (i % 2) * 0.7, -Math.sin(a) * 4.6, 3.6, 3.1, [0x3f6a30, 0x47703a, 0x3a6330][i % 3]!)),
      ...clump(0, 8.8, 0, 4.4, 3.2, 0x47703a),
      ...arms.flatMap((a) => [2.2, 3].map((r, k) => box(Math.cos(a + k * 0.3) * r, -Math.sin(a + k * 0.3) * r, SUNK, 5, 0.09, 0.09, 0x8a7868))),
    ],
  };
}

/** Outline with round ends, as low as a kerb and longer towards the viewer. */
const capsule = (half: number, width: number, y0: number, y1: number, color: number): Part[] => [
  box(0, 0, y0, y1, width, half * 2, color),
  ...[-half, half].map((z) => round(0, z, y0, y1, width / 2, width / 2, color, 12)),
];

/** Long bed in the middle of the promenade: white kerb, grass and slender trees. */
export function gardenBed(): LandmarkModel {
  const trees = [[-9, 1.7], [-3.2, 1.9], [3.2, 2], [9, 2]] as const;
  return {
    parts: [
      ...capsule(9.8, 2.6, -0.5, 0.14, WHITE), ...capsule(9.8, 2.2, 0, 0.18, 0x6f8a3c),
      ...trees.flatMap(([z, r], i) => {
        const x = (i % 2 ? 1 : -1) * 0.2;
        return [
          round(x, z, 0.1, 3.9, 0.15, 0.1, BARK, 6, { solid: 'post' as const }),
          ...clump(x, 4.7, z, r, 2.1, LEAVES[(i + 2) % 4]!), ...clump(x + 0.5, 5.9, z - 0.4, r * 0.7, 1.5, LEAVES[(i + 1) % 4]!),
        ];
      }),
      ...[-10.4, -6.3, -0.4, 6, 10.4].flatMap((z, i) => (i % 2 ? clump((i % 3) * 0.2 - 0.2, 0.5, z, 0.62, 0.8, LEAVES[i % 4]!) : plant(0.1, z, 0.18, 0.65))),
    ],
  };
}

/** Strip of grass that divides the way in from Rua Frei Baraúna. */
export const grassIsland = (): LandmarkModel => ({
  parts: [...capsule(6.5, 1.9, -0.5, 0.14, WHITE), ...capsule(6.5, 1.5, 0, 0.18, 0x6f8a3c), ...[-5, 0.4, 5.4].flatMap((z) => plant(0, z, 0.18, 0.5))],
});

/** Bed of bare earth in the middle of the path that comes from the street of the bar. */
export const pathBed = (): LandmarkModel => ({
  parts: [
    ...capsule(4, 1.7, -0.5, 0.14, WHITE), ...capsule(4, 1.3, 0, 0.17, EARTH),
    round(0, 2.6, 0.1, 2, 0.06, 0.04, BARK, 6, { solid: 'post' }), ...clump(0, 2.3, 2.6, 0.75, 1.2, LEAVES[1]!),
    ...plant(0.1, -0.6, 0.17, 0.6), ...plant(-0.1, -3.4, 0.17, 0.5),
  ],
});

/** Earth that was left open in the pavement around a great tree. */
export const treePit = (): LandmarkModel => ({ parts: [round(0, 0, -0.4, 0.05, 2, 1.95, EARTH, 9)] });

/** Pole beside the bus stop, with the box of the electricity meter and a floodlight. */
export const meterPole = (): LandmarkModel => ({
  parts: [
    round(0, 0, SUNK, 6.2, 0.07, 0.06, STEEL, 8, { solid: 'post' }),
    box(0, 0.16, 2.2, 3.3, 0.7, 0.3, 0xb9bdba, { under: true }), box(0.22, 0.32, 2.7, 2.85, 0.05, 0.03, BLACK),
    box(0, 0.12, 4.2, 4.7, 0.3, 0.2, 0x4a4f52, { under: true }), box(0.2, 0.2, 5.3, 5.5, 0.45, 0.3, BLACK, { under: true }),
  ],
});

/** Red newsstand, closed, with its band and its scribbles. */
export function newsstand(): LandmarkModel {
  return {
    parts: [
      box(0, 0, SUNK, 0.12, 5.2, 2.8, 0xa8a096, { solid: 'wall' }),
      box(0, 0, 0.12, 2.35, 4.9, 2.4, 0xb3222a, { solid: 'wall' }),
      box(0, 0.15, 2.35, 2.85, 5.4, 3.1, RED, { under: true }),
      box(0, 0.15, 2.85, 2.9, 5.2, 2.9, 0x8e1c22),
      ...[-1.3, 1.25].flatMap((x) => [
        plate(rect(x, 0.35, 2.15, 2.1), 1.2, 1.23, 0x9c1d25),
        ...series(9, 0.45, 2.05).map((y) => plate(rect(x, y, y + 0.04, 2.1), 1.23, 1.25, 0x7d161d)),
      ]),
      ...tag(0.4, 1.1, 9, 0.5, 0xefeae0, 1.24), ...tag(-2.1, 1.3, 7, 0.4, INK, 1.24),
    ],
    texts: [{ text: 'BANCA', x: -1.2, y: 2.6, z: 1.72, width: 1.5, height: 0.36, background: '#c8262c', ink: '#ffffff' }],
  };
}

/** Glass bus stop with a bench, open to the street. */
export function busShelter(): LandmarkModel {
  return {
    parts: [
      ...[-2.1, 2.1].flatMap((x) => [-0.6, 0.55].map((z) => box(x, z, SUNK, 2.45, 0.1, 0.1, STEEL, { solid: 'post' }))),
      box(0, 0.05, 2.45, 2.62, 4.8, 1.9, 0x5d666b, { under: true }),
      box(0, -0.62, 0.45, 2.1, 4.1, 0.03, 0x9fbcc4), box(0, -0.62, 0.4, 0.46, 4.2, 0.06, STEEL),
      plate(rect(-0.7, 1, 2, 2.3), -0.6, -0.59, 0x2c5c9c), plate(ellipse(-1.1, 1.5, 0.4, 0.3, 9), -0.59, -0.58, 0xf0c52e), plate(rect(-0.3, 1.35, 1.5, 1), -0.59, -0.58, WHITE),
      box(2.1, 0, 0.35, 2.2, 0.06, 1, 0x3a5a8a),
      box(-0.2, -0.3, 0.42, 0.48, 3, 0.36, STEEL, { under: true, solid: 'post' }), ...[-1.4, 1].map((x) => box(x, -0.3, SUNK, 0.42, 0.08, 0.3, STEEL)),
    ],
  };
}

/** Taxi stand: a light roof on blue posts, with blue benches. */
export function taxiStand(): LandmarkModel {
  const blue = 0x2456a0;
  return {
    parts: [
      ...[-1.9, 1.9].map((x) => box(x, 0, SUNK, 2.6, 0.14, 0.14, blue, { solid: 'post' })),
      { ...beam([-2.6, 2.5], [0, 2.9], 0.07, -1.4, 1.4, 0xc3c8ca) }, { ...beam([0, 2.9], [2.6, 2.5], 0.07, -1.4, 1.4, 0xc3c8ca) },
      ...[-0.45, 0.45].flatMap((z) => [
        box(0, z, 0.42, 0.49, 3.2, 0.36, blue, { under: true, solid: 'post' }),
        ...[-1.4, 1.4].map((x) => box(x, z, SUNK, 0.42, 0.08, 0.3, blue)),
      ]),
      box(0, 0, 0.72, 0.8, 3.2, 0.08, blue, { under: true }),
    ],
    texts: [{ text: 'TÁXI', x: 0, y: 2.2, z: 0.1, width: 0.9, height: 0.32, background: '#f0c52e', ink: '#1e2022' }],
  };
}

export const totem = (): LandmarkModel => ({
  parts: [box(0, 0, SUNK, 2.5, 0.75, 0.2, BLACK, { solid: 'post' }), plate(rect(0, 1.3, 2.1, 0.5), 0.1, 0.11, 0x3a3d40), plate(rect(0, 0.9, 0.94, 0.5), 0.1, 0.11, STEEL)],
});

export const hydrant = (): LandmarkModel => ({
  parts: [
    round(0, 0, SUNK, 0.08, 0.2, 0.2, 0xb03a30, 9), round(0, 0, 0.08, 0.62, 0.13, 0.12, RED, 9, { solid: 'post' }),
    round(0, 0, 0.5, 0.58, 0.18, 0.18, 0xb03a30, 9, { under: true }), round(0, 0, 0.62, 0.8, 0.15, 0.05, RED, 9),
    box(0, 0, 0.34, 0.46, 0.42, 0.12, RED, { under: true }), box(0, 0.12, 0.34, 0.46, 0.12, 0.14, RED, { under: true }),
  ],
});

/** Tall white pole with a light on each side. */
export const floodLamp = (): LandmarkModel => ({
  parts: [
    round(0, 0, SUNK, 9.4, 0.11, 0.06, 0xdfe2e0, 8, { solid: 'post' }),
    box(0, 0, 9.35, 9.43, 2.1, 0.07, 0xdfe2e0, { under: true }),
    ...[-1.15, 1.15].map((x) => box(x, 0, 9.3, 9.46, 0.75, 0.34, 0xf1f2ee, { under: true })),
    ...[-1.15, 1.15].map((x) => box(x, 0, 9.27, 9.3, 0.6, 0.24, BULB, { under: true })),
  ],
});

/** Round "no parking" sign, common around the square. */
export const parkingSign = (): LandmarkModel => ({
  parts: [
    round(0, 0, SUNK, 2.7, 0.035, 0.035, STEEL, 6, { solid: 'post' }),
    plate(rect(0, 1.95, 2.75, 0.62), 0.04, 0.06, 0xf4f2ec, { back: true }),
    plate(ellipse(0, 2.42, 0.27, 0.27, 14), 0.06, 0.065, RED), plate(ellipse(0, 2.42, 0.2, 0.2, 14), 0.065, 0.07, 0xf4f2ec),
    plate(rect(0, 2, 2.08, 0.4), 0.06, 0.065, BLACK),
    // The letter E.
    plate(rect(-0.05, 2.3, 2.54, 0.045), 0.07, 0.075, BLACK), ...[2.3, 2.4, 2.5].map((y) => plate(rect(0, y, y + 0.04, 0.14), 0.07, 0.075, BLACK)),
  ],
});

/** Turn ahead only to the right: white disc with a red ring and an arrow. */
export const turnSign = (): LandmarkModel => ({
  parts: [
    round(0, 0, SUNK, 2.75, 0.035, 0.035, STEEL, 6, { solid: 'post' }),
    plate(ellipse(0, 2.45, 0.32, 0.32, 18), 0.04, 0.06, RED, { back: true }), plate(ellipse(0, 2.45, 0.25, 0.25, 18), 0.06, 0.065, 0xf4f2ec),
    plate(rect(-0.03, 2.425, 2.475, 0.22), 0.065, 0.07, BLACK), plate([[0.06, 2.36], [0.19, 2.45], [0.06, 2.54]], 0.065, 0.07, BLACK),
  ],
});

/** Bushes that close the garden behind the newsstand. */
export const hedgeBushes = (): LandmarkModel => ({
  parts: ([[-2.4, 0, 1.1], [-0.9, 0.5, 1.3], [0.7, -0.3, 1.2], [2.3, 0.3, 1.05]] as const)
    .flatMap(([x, z, r], i) => [...clump(x, 0.75, z, r, 1.7, LEAVES[(i * 2 + 1) % 4]!), ...plant(x + 0.5, z + 0.9, 0.2, 0.8)]),
});


/** Clump of long grass with leaves that arch to all sides. */
const clumpOfGrass = (x: number, z: number, size: number): Part[] => series(16, 0, 15).map((i): Part => {
  const a = i * 2.4 + x * 3, reach = size * (0.45 + (i % 4) * 0.2), high = size * (1.15 - (i % 4) * 0.17), w = 0.07 * size;
  const c = Math.cos(a), s = Math.sin(a);
  const at = (d: number, y: number, side: number) => [x + c * d - s * side, y, z + s * d + c * side] as const;
  return sheet([at(0.05, 0, w), at(reach * 0.55, high, w), at(reach, high * 0.55, 0), at(reach * 0.55, high, -w), at(0.05, 0, -w)], [0x4f7a35, 0x6f9440, 0x5f8a3a, 0x86a05a][i % 4]!);
});
export const grassTuft = (): LandmarkModel => ({ parts: [[-0.7, 0], [0.1, 0.35], [0.8, -0.1]].flatMap(([x, z]) => clumpOfGrass(x!, z!, 0.9)) });

/** Round bed with a white kerb at the corner of the square. The tree has its own model. */
export const grassBed = (): LandmarkModel => ({
  parts: [
    round(0, 0, -0.3, 0.16, 1.75, 1.75, WHITE, 12), round(0, 0, 0.1, 0.18, 1.58, 1.58, EARTH, 12),
    ...series(9, 0, 8).flatMap((i) => clumpOfGrass(Math.cos(i * 0.698) * 1.25, Math.sin(i * 0.698) * 1.25, 1)),
  ],
});

/** Low brick box at the corner of the garden, painted on the side of the street. */
export const brickBox = (): LandmarkModel => ({
  parts: [
    box(0, 0, SUNK, 1.35, 2.2, 1.1, 0xb8643c, { solid: 'wall' }), box(0, 0, 1.35, 1.45, 2.35, 1.25, 0xcbb898, { under: true }),
    ...series(5, 0.2, 1.15).map((y) => plate(rect(0, y, y + 0.02, 2.2), 0.55, 0.56, 0x8f4a2c)), ...tag(-0.7, 0.45, 9, 0.5, 0xe6e9e6, 0.56),
  ],
});
