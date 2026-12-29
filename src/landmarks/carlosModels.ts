/** Praça Carlos de Campos: the tiled kiosk, the car park and the fronts along the lane. */
import { tag } from './barModels.ts';
import { barrier, glass, lettering, post, shutter } from './blockModels.ts';
import { SUNK, arch, beam, box, plate, rect, round, series, sheet, turned, windowPane } from './parts.ts';
import type { LandmarkModel, P2, Part, WindowStyle } from './parts.ts';

const WHITE = 0xefece4;
const RED = 0xc3282b;
const GREEN = 0x8fb266;
const RAIL_BLUE = 0x2b56a3;
const DARK = 0x24282c;
const STEEL = 0x8f979b;

/** Small building covered in red tiles, with graffiti towards the lane. Shutters to the north and an orange front to the square. */
export function tileKiosk(): LandmarkModel {
  const w = 6, d = 5.4, h = 3.6;
  const grid = [
    ...series(15, -w / 2 + 0.2, w / 2 - 0.2).map((x) => plate(rect(x, 0, h, 0.025), d / 2 + 0.03, d / 2 + 0.035, 0xe08a84)),
    ...series(9, 0.4, h - 0.2).map((y) => plate(rect(0, y, y + 0.025, w), d / 2 + 0.03, d / 2 + 0.035, 0xe08a84)),
  ];
  const z = d / 2 + 0.04;
  return {
    parts: [
      plate(rect(0, SUNK, h, w), d / 2, d / 2 + 0.03, RED), ...grid,
      ...windowPane(-1.7, 1.9, 2.4, 1.9, d / 2 + 0.03, { frame: 0xe8e4da, pane: 0x5a6468, grid: [3, 1], border: 0.07 }),
      ...tag(1.2, 0.6, 7, 1.1, 0x3f7a58, z), ...tag(-0.6, 0.6, 5, 1.1, 0xb9a6d6, z), ...tag(-2, 0.5, 6, 1.2, 0xd9a32c, z),
      box(0, 0, h, h + 0.14, w + 0.3, d + 0.3, 0xd9d6cc, { under: true }),
      // Side to Rua Miranda Azevedo: white, with two shutters.
      ...turned([plate(rect(0, SUNK, h, d), w / 2, w / 2 + 0.03, WHITE), ...shutter(-1.2, 2.6, 2, 0xb9bcc0).map((p) => lift(p, w / 2)), ...shutter(1.2, 2.6, 2, 0xb9bcc0).map((p) => lift(p, w / 2))], 0, 0, Math.PI / 2),
      // Side to the square: orange frame around the glass.
      ...turned([plate(rect(0, SUNK, h, w), d / 2, d / 2 + 0.03, 0xe5a02a), ...glass(0, 2.6, 4.6, 3).map((p) => lift(p, d / 2)), box(0, d / 2 + 0.6, 2.8, 2.95, w, 1.2, 0x7b8fae, { under: true })], 0, 0, Math.PI),
    ],
  };
}
/** Moves a piece of a front forward. */
function lift(p: Part, by: number): Part {
  if (p.shape === 'plate') return { ...p, z0: p.z0 + by, z1: p.z1 + by };
  if (p.shape === 'prism') return { ...p, ring: p.ring.map(([x, z]): P2 => [x, z + by]) };
  if (p.shape === 'sheet') return { ...p, points: p.points.map(([x, y, z]) => [x, y, z + by] as const) };
  return p;
}

/** Four floors of dark bricks with white shutters, behind a stained wall. */
export function brickFlats(): LandmarkModel {
  const w = 7.7, brick = 0x99452f;
  return {
    parts: [
      plate(rect(0, SUNK, 12, w), 0, 0.03, brick), ...series(30, 0.4, 11.8).map((y) => plate(rect(0, y, y + 0.03, w), 0.03, 0.035, 0x7d3626)),
      ...[1.2, 4.1, 7, 9.9].flatMap((y) => [
        ...windowPane(2.1, y, y + 1.3, 2.7, 0.03, { frame: 0xd8d6ce, pane: 0xe4e2da, grid: [3, 2], border: 0.05 }), ...series(5, y + 0.2, y + 1.1).map((v) => plate(rect(2.1, v, v + 0.03, 2.6), 0.11, 0.115, 0xb9b6ac)),
        plate(rect(-1.8, y - 0.1, y + 1.3, 3), 0.03, 0.05, 0x2a2320), ...series(11, -3.2, -0.4).map((x) => plate(rect(x, y - 0.1, y + 0.7, 0.04), 0.09, 0.12, 0x4a4038)),
      ]),
      box(0, 0.06, 11.8, 12.1, w + 0.2, 0.3, 0xcfcabd, { under: true }),
      box(-0.6, 1.5, SUNK, 1.9, 6.4, 0.18, 0xc9c4b8, { solid: 'wall' }), ...tag(-1.6, 0.6, 5, 0.7, 0x2b2b2e, 1.6), plate(rect(-0.6, 1.4, 1.9, 6.4), 1.59, 1.6, 0x8d877c),
    ],
  };
}

const HOUSE: WindowStyle = { frame: 0xe9eaec, pane: 0x39434d, grid: [2, 3], border: 0.12 };
/** White balusters between two rails. */
const balusters = (width: number, y: number, z: number): Part[] => [
  box(0, z, y, y + 0.12, width, 0.22, 0xe9eaec, { under: true }), box(0, z, y + 0.75, y + 0.9, width, 0.24, 0xe9eaec, { under: true }),
  ...series(Math.round(width / 0.32), -width / 2 + 0.16, width / 2 - 0.16).map((x) => plate(rect(x, y + 0.12, y + 0.75, 0.14), z - 0.05, z + 0.05, 0xdfe1e4, { back: true })),
];
function balusterFront(w: number, arcade: boolean): LandmarkModel {
  const columns = series(Math.round(w / 3) + 1, -w / 2 + 0.25, w / 2 - 0.25);
  const bays = columns.slice(1).map((x, i) => (x + columns[i]!) / 2);
  return {
    parts: [
      plate(rect(0, SUNK, 7.6, w), 0, 0.04, 0x707d92),
      ...bays.flatMap((x) => [...(arcade ? glass(x, 2.7, 2.2, 2) : windowPane(x, 1.1, 2.6, 1.2, 0.04, HOUSE)), ...windowPane(x, 4.4, 6.2, 1.1, 0.04, HOUSE)]),
      ...columns.map((x) => box(x, 0.12, SUNK, 3.2, 0.5, 0.34, 0xe9eaec)), ...columns.map((x) => plate(rect(x, 4.2, 6.7, 0.3), 0.04, 0.12, 0xe9eaec)),
      box(0, 0.4, 3.2, 3.5, w, 0.9, 0xe9eaec, { under: true }), ...balusters(w, 3.5, 0.7),
      box(0, 0.2, 6.75, 7.05, w + 0.2, 0.6, 0xe9eaec, { under: true }), ...balusters(w, 7.6, 0),
    ],
  };
}
/** Old grey-blue house with balustrades, on the corner. */
export const balusterHouse = (): LandmarkModel => balusterFront(13.2, true);
export const balusterSide = (): LandmarkModel => balusterFront(10, false);

/** White public office inside a green frame, with a band of mirrored glass. */
export function greenOffices(): LandmarkModel {
  const w = 15.5;
  return {
    parts: [
      plate(rect(0, SUNK, 7.8, w), 0, 0.04, WHITE), box(0, 0.25, 6.2, 7.9, w, 0.5, GREEN, { under: true }), ...[-7.45, -3.1, 7.45].map((x) => box(x, 0.25, SUNK, 6.2, 0.6, 0.5, GREEN, { solid: 'wall' })),
      ...windowPane(-5.3, 3.9, 6, 3.6, 0.04, { frame: 0xb8bcba, pane: 0x7c8d92, grid: [3, 1], border: 0.05 }), ...windowPane(2.2, 3.9, 6, 9.4, 0.04, { frame: 0xb8bcba, pane: 0x7c8d92, grid: [6, 1], border: 0.05 }),
      plate(rect(-5.3, 0, 2.9, 3.5), 0.04, 0.1, 0xdad8d0), ...series(12, -6.9, -3.7).map((x) => plate(rect(x, 0, 2.9, 0.04), 0.1, 0.12, 0xb2b0a8)),
      plate(rect(-1.6, 0, 3, 2.2), 0.04, 0.07, 0x9c3a34), ...glass(1.6, 2.8, 3.6, 3), ...glass(5.4, 2.8, 3, 2),
      box(1.6, 0.75, 2.95, 3.65, 5, 1.1, 0x7d878a, { under: true }),
      // Ramp with handrails.
      ...[0.5, 0.95].map((y) => box(5.2, 1.7, y, y + 0.05, 4.4, 0.05, STEEL, { under: true })), ...[3, 4.5, 6, 7.4].map((x) => post(x, 1.7, SUNK, 1, 0.05, 0.05, STEEL)),
    ],
    texts: [lettering('ATENDIMENTO', 1.6, 3.3, 4.2, 0.42, 0x7d878a, '#ffffff', 1.32)],
  };
}

/** Narrow clinic with a grille under a green balcony. */
export const labFront = (): LandmarkModel => ({
  parts: [
    plate(rect(0, SUNK, 6.4, 6), 0, 0.04, WHITE), plate(rect(0, 5.5, 6.4, 6), 0.04, 0.14, GREEN), ...windowPane(0, 3.9, 5.2, 4.8, 0.04, { frame: 0x7a8a78, pane: 0x4c5a5c, grid: [4, 1], border: 0.06 }),
    ...glass(0, 2.5, 5, 3), ...series(24, -2.7, 2.7).map((x) => box(x, 0.3, SUNK, 2.5, 0.04, 0.04, 0xd8dad6)), box(0, 0.3, 2.5, 3.3, 6, 0.4, 0xf2f1ec, { under: true }), barrier(-2.9, 2.9, 2.5, 0.3),
  ],
  texts: [lettering('LABORATÓRIO', 0, 2.92, 4.8, 0.5, 0xf2f1ec, '#1c6a63', 0.52)],
});

/** White hall with two wide openings, set behind the parking spaces. */
export const carShop = (): LandmarkModel => ({
  parts: [
    plate(rect(0, SUNK, 6, 13), 0, 0.04, WHITE), ...[-3.3, 3.3].flatMap((x) => [plate(rect(x, 0, 3.6, 5.4), 0.04, 0.07, DARK), ...series(3, x - 1.35, x + 1.35).map((p) => plate(rect(p, 0, 3.6, 0.07), 0.07, 0.1, 0x6a7074))]),
    box(0, 0.12, 3.6, 3.8, 13, 0.2, 0xb8bab6, { under: true }), box(0, 0.08, 5.8, 6.1, 13, 0.25, 0xcfcdc4, { under: true }), ...[-4.6, -2, 2, 4.6].map((x) => plate(rect(x, 1, 2.2, 0.9), 0.1, 0.11, 0xc8553a)),
  ],
});

/** Dark glazed showroom under a wide white sign. */
export const glassShop = (): LandmarkModel => ({
  parts: [
    plate(rect(0, SUNK, 6.2, 10), 0, 0.04, 0x3a3d40), ...glass(0, 4.3, 9.4, 6), box(0, 0.6, 4.4, 5.9, 10, 1.2, 0xe9e8e4, { under: true }), plate(rect(0, 4.4, 4.55, 10), 1.2, 1.22, 0xc9803a),
    ...[-3.9, -0.8, 2.3].map((x, i) => plate(rect(x, 0.9, 2.9, 1.5), 0.13, 0.15, [0x2b56a3, 0xcf5a34, 0x3a5f9f][i]!)), ...[-3.9, -0.8, 2.3].map((x) => plate(rect(x, 1.2, 1.8, 1.1), 0.15, 0.16, 0xe8e6de)),
  ],
  texts: [lettering('VEÍCULOS', 0, 5.2, 4.6, 0.8, 0xe9e8e4, '#24428c', 1.22)],
});

/** Plain white wall with a tall black door and a grille. */
export const gateHall = (): LandmarkModel => ({
  parts: [
    plate(rect(0, SUNK, 7, 7), 0, 0.04, 0xe6e8ea), plate(rect(-2.2, 0, 4.4, 1.9), 0.04, 0.07, 0xb4b9be), plate(rect(-2.2, 0, 2.7, 1.5), 0.07, 0.1, 0x17191b), ...tag(-2.7, 0.8, 5, 1, 0xd8d8d4, 0.11),
    plate(rect(1.6, 0, 2.6, 3.2), 0.04, 0.08, 0xc9ccca), ...series(17, 0.1, 3.1).map((x) => plate(rect(x, 0, 2.6, 0.06), 0.08, 0.11, 0x9ba09f)), box(0, 0.06, 6.85, 7.1, 7, 0.22, 0xcfd2d2, { under: true }),
  ],
});

/** Four floors in a blue frame, with red panels under the windows. */
export const blueFrame = (): LandmarkModel => ({
  parts: [
    plate(rect(0, SUNK, 12, 9.95), 0, 0.04, WHITE), ...[-4.8, 4.8].map((x) => box(x, 0.3, SUNK, 12.2, 0.4, 0.6, 0x53719f, { solid: 'wall' })), box(0, 0.3, 11.8, 12.2, 9.95, 0.6, 0x53719f, { under: true }),
    box(0, 0.3, 3.4, 3.7, 9.2, 0.6, 0x53719f, { under: true }), ...shutter(-2.4, 2.9, 4, 0xb9bcc0), ...shutter(2.2, 2.9, 3.6, 0xb9bcc0),
    ...[4.7, 7.4, 10].flatMap((y) => [-3, 0, 3].flatMap((x) => [...windowPane(x, y, y + 1.3, 2.3, 0.04, { frame: 0xd4d6d4, pane: 0x4a565c, grid: [3, 1], border: 0.05 }), plate(rect(x, y - 0.8, y - 0.1, 2.3), 0.04, 0.08, 0xa8483a)])),
  ],
});

/** Mobile phone antennas on a machine room, for the top of a tower. */
export const antennas = (): LandmarkModel => ({
  parts: [
    box(0, 0, 0, 7, 3.2, 3.2, 0xe4e1d8), ...[[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5], [0, 0]].flatMap(([x, z], i) => [
      round(x!, z!, 7, 10 + (i % 2), 0.05, 0.05, STEEL, 5), box(x!, z!, 8.2, 9.6 + (i % 2), 0.3, 0.18, 0xd6d8d6, { under: true }), round(x! * 0.6, z! * 0.6, 7.3, 7.9, 0.3, 0.3, 0xe6e6e2, 8, { under: true }),
    ]),
  ],
});

/** White wall with a blue mesh above it and a red gate. */
export function lotFence(): LandmarkModel {
  const w = 17.6;
  return {
    parts: [
      ...[[-8.8, 1.2], [4.8, 8.8]].map(([a, b]) => box((a! + b!) / 2, 0, SUNK, 1.05, b! - a!, 0.2, 0xe9e8e4, { solid: 'wall' })), barrier(-w / 2, w / 2, 2.7),
      ...[1.15, 1.9, 2.65].map((y) => box(0, 0, y, y + 0.05, w, 0.05, RAIL_BLUE, { under: true })), ...series(45, -w / 2, w / 2).filter((x) => x < 1.2 || x > 4.8).map((x) => box(x, 0, 1.05, 2.65, 0.03, 0.03, RAIL_BLUE)), ...series(7, -w / 2, w / 2).map((x) => post(x, 0, SUNK, 2.8, 0.1, 0.1, RAIL_BLUE)),
      box(3, 0, 0.05, 2.5, 3.6, 0.08, 0xcf2f35, { under: true }), ...series(12, 1.4, 4.6).map((x) => plate(rect(x, 0.05, 2.5, 0.04), 0.04, 0.06, 0xa8242a)),
    ],
  };
}

/** Planted bed with rounded blue rails around it. */
export function railedBed(): LandmarkModel {
  const ring: P2[] = series(12, 0, 11).map((i) => [Math.cos((i / 12) * Math.PI * 2) * 2.7, Math.sin((i / 12) * Math.PI * 2) * 1.35]);
  const scaled = (k: number): P2[] => ring.map(([x, z]) => [x * k, z * k]);
  const bed = (k: number, y0: number, y1: number, color: number): Part => ({ shape: 'prism', ring: scaled(k), y0, y1, top: [1, 1], under: false, tiles: false, color });
  return {
    parts: [
      bed(1.05, SUNK, 0.14, 0xd8d4c8), bed(0.97, 0.14, 0.2, 0x8a5a3e),
      ...ring.flatMap(([x, z], i): Part[] => {
        const [bx, bz] = ring[(i + 1) % 12]!;
        const turn = { x, z, angle: Math.atan2(z - bz, bx - x) };
        const l = Math.hypot(bx - x, bz - z);
        return [...(i % 2 ? [] : [post(x, z, SUNK, 0.62, 0.07, 0.07, RAIL_BLUE)]), ...[0.32, 0.58].map((y): Part => ({ ...beam([x, y], [x + l, y], 0.06, z - 0.03, z + 0.03, RAIL_BLUE), solid: 'post', turn }))];
      }),
      // Long arching leaves.
      ...series(26, 0, 25).map((i) => {
        const a = i * 2.4, r = 0.35 + (i % 4) * 0.2, x = Math.cos(a) * r * 2, z = Math.sin(a) * r, c = Math.cos(a * 1.7), s = Math.sin(a * 1.7);
        return sheet([[x - s * 0.07, 0.18, z + c * 0.07], [x + c * 0.35, 0.95 + (i % 3) * 0.12, z + s * 0.35], [x + c * 0.75, 0.6, z + s * 0.6], [x + s * 0.07, 0.18, z - c * 0.07]], [0x5a7a3c, 0x7a9a4a, 0x4a6c34][i % 3]!);
      }),
    ],
  };
}

/** Curved gable with a small oval, on top of the old house with the optician. */
export const roundGable = (): LandmarkModel => ({
  parts: [plate(arch(0, -0.4, 1.9, 3.2), -0.1, 0.2, 0xe9dccb, { back: true }), plate(arch(0, 0, 1.55, 2.4), 0.2, 0.24, WHITE), plate(rect(0, 0.4, 1, 0.35), 0.24, 0.26, 0xb0452f), ...[-1.9, 1.9].map((x) => box(x, 0.05, -0.4, 0.7, 0.4, 0.4, 0xe9dccb))],
});
