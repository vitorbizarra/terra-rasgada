import type { LandmarkKind } from '../../shared/mapFormat.ts';
import { antares } from './antaresModel.ts';
import { barTables, billiardGarage, cornerBar, flowerKiosk, graffitiWall, muralWall, umbrellaTable } from './barModels.ts';
import {
  curtainShop, loanShops, lunchCounter, opticianShop, fabricShop, sewingMural, fashionMural, peelingWall, tanWall, tanCornerWall, greyWall,
  paintedGreyWall, greyWallDoor, daisyWall, rosyWall, parkingWall, lotWall, lotGate, billboardWall, sacristyFront, churchyardWall, wingWall,
  sunWall, yellowHouseFront, greenGates, rustyFence, scrollGate, skirtPalm, plantedRailing, hoop, dumpster, lotSign,
} from './blockModels.ts';
import {
  antennas, balusterHouse, balusterSide, blueFrame, brickFlats, carShop, gateHall, glassShop, greenOffices, labFront, lotFence, lotCorner, lotEntrance, monsterWall, clinicSide, carShed, railedBed, roundGable, tileKiosk,
} from './carlosModels.ts';
import {
  blackFence, blueHouseFront, blueHouseSide, brickBalcony, dishYard, fencedBed, greenCorner, largoTerrace, marbleGlass, marbleShutters, ribbonOffices,
  taxiShelter, towerSide, yellowTower,
} from './largoModels.ts';
import {
  beigeDepot, blueFlats, convenienceStore, cornerBazaar, creamHouse, greenHouse, greyShop, ivyHouse,
  paintedGate, registryFront, registryGate, slattedFence, slattedOffice, tealGarage, yellowBalcony,
} from './facadeModels.ts';
import { SUNK, arch, beam, box, cross, dome, ellipse, plate, rect, round, series, sheet, stairs, triangle, turned, windowPane } from './parts.ts';
import type { LandmarkModel, P2, Part, WindowStyle } from './parts.ts';
import {
  brickBox, busShelter, figTree, grassBed, grassTuft, floodLamp, gardenBed, grassIsland, hedgeBushes, hydrant, meterPole, newsstand, pathBed, treePit,
  parkingSign, rainTree, taxiStand, totem, turnSign,
} from './squareModels.ts';

const WHITE = 0xf1ece0;
const OFF_WHITE = 0xe2dccd;
const SHADE = 0xcfc8b8;
const STONE = 0xb9b0a2;
const GRANITE = 0xc49a8e;
const DARK_STONE = 0x6f675f;
const GLASS = 0x1d2730;
const HOLLOW = 0x17130f;
const WOOD = 0x6b3d22;
const DARK_WOOD = 0x46281a;
const BRONZE = 0x5a4a33;
const IRON = 0x3a3c40;
const LEAF = 0x5f8f3e;
const GRASS = 0x74903f;

/** The four sides of a square tower: `side` draws one of them on a wall at `half`. */
const fourSides = (x: number, z: number, side: () => Part[]): Part[] =>
  [0, 1, 2, 3].flatMap((i) => turned(side(), x, z, (i * Math.PI) / 2));

/** Sant'Ana church: white gable with a brown door, and the bell tower on the right. */
function churchFront(): LandmarkModel {
  const navy = -2.15;
  const tower = 4.15;
  const half = 2.1;
  const brown: WindowStyle = { frame: DARK_WOOD, pane: WOOD, grid: [1, 2], border: 0.1 };
  const gable: P2[] = [[-6.35, 8.2], [2.05, 8.2], [2.05, 8.7], [navy, 11.6], [-6.35, 8.7]];
  const parts: Part[] = [
    plate(rect(navy, SUNK, 8.2, 8.4), -0.3, 0.2, WHITE),
    plate(gable, -0.3, 0.2, WHITE, { back: true }),
    beam([-6.6, 8.6], [navy, 11.6], 0.28, -0.35, 0.5, OFF_WHITE),
    beam([navy, 11.6], [2.1, 8.7], 0.28, -0.35, 0.5, OFF_WHITE),
    box(navy, 0.3, 8, 8.35, 8.6, 0.5, OFF_WHITE, { under: true }),
    plate(ellipse(navy, 9.7, 0.5, 0.5), 0.2, 0.26, SHADE),
    ...cross(navy, 0.1, 11.7, 1.5, IRON),
    ...[-6.05, 1.75].map((x) => box(x, 0.3, SUNK, 8, 0.6, 0.3, OFF_WHITE)),
    box(navy, 0.3, SUNK, 0.6, 8.5, 0.3, SHADE),
    // Door and the triple window above it.
    plate(rect(navy, 0, 4.3, 2.9), 0.2, 0.32, SHADE),
    ...windowPane(navy, 0, 3.9, 2.1, 0.32, { ...brown, grid: [2, 4] }),
    plate(triangle(navy, 4.3, 3.2, 0.7), 0.2, 0.4, OFF_WHITE),
    ...[-1.05, 0, 1.05].flatMap((d) => windowPane(navy + d, 5.5, d ? 7 : 7.4, 0.8, 0.2, brown, true)),
    // Tower.
    box(tower, 0.25 - half, SUNK, 12.6, 2 * half, 2 * half, WHITE, { solid: 'wall' }),
    box(tower, 0.25 - half, 8, 8.4, 2 * half + 0.35, 2 * half + 0.35, OFF_WHITE, { under: true }),
    box(tower, 0.25 - half, 12.4, 12.9, 2 * half + 0.6, 2 * half + 0.6, OFF_WHITE, { under: true }),
    ...fourSides(tower, 0.25 - half, () => [-0.85, 0.85].flatMap((d) => [
      plate(arch(tower + d, 9.1, 11.7, 1.2), 0.25, 0.3, OFF_WHITE),
      plate(arch(tower + d, 9.2, 11.55, 0.9), 0.3, 0.32, HOLLOW),
    ])),
    plate(ellipse(tower, 6.2, 0.45, 0.65), 0.25, 0.3, HOLLOW),
    plate(rect(tower, 2.2, 3.2, 1.3), 0.25, 0.3, DARK_STONE),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => round(tower + sx * 1.95, 0.25 - half + sz * 1.95, 12.9, 14.2, 0.25, 0.04, OFF_WHITE, 6))),
    box(tower, 0.25 - half, 12.9, 13.7, 3, 3, WHITE),
    box(tower, 0.25 - half, 13.7, 14.3, 2.1, 2.1, OFF_WHITE),
    ...dome(tower, 0.25 - half, 14.3, 0.9, 1, WHITE, 8),
    ...cross(tower, 0.25 - half, 15.2, 1.3, IRON),
  ];
  return { parts };
}

/** Monastery of São Bento during its restoration: bare bricks, what is left of the plaster, light blue windows and a hoarding along the base. */
function monasteryFront(): LandmarkModel {
  const half = 16.9;
  const blue: WindowStyle = { frame: 0xd8dccf, pane: 0x7fa9bd, grid: [2, 3], border: 0.14 };
  const columns = series(11, -15, 15);
  const parts: Part[] = [
    ...series(12, -half + 0.35, half - 0.35).filter((_, i) => i % 2 === 0 || i === 11).map((x) => box(x, 0.12, SUNK, 7.5, 0.55, 0.24, 0xb8ab94)),
    box(0, 0.12, SUNK, 0.7, 2 * half, 0.24, 0x8d857a),
    box(0, 0.25, 7.5, 7.9, 2 * half + 0.2, 0.5, 0xc5bdae, { under: true }),
    box(0, -0.05, 7.9, 9, 2 * half, 0.3, 0xada598),
    box(0, -0.05, 9, 9.15, 2 * half + 0.1, 0.45, 0xc5bdae),
    ...series(9, -half + 0.4, half - 0.4).map((x) => round(x, -0.05, 9.15, 9.9, 0.2, 0.04, 0xc5bdae, 6)),
    // Between the pilasters the plaster is gone: bricks, earth and patches of old paint.
    ...([[-15, 3, 0], [-9.4, 5.6, 1], [-3.7, 2.4, 0], [3.9, 2.6, 1], [9.4, 5.4, 0], [15, 2.8, 1]] as const).flatMap(([x, w, k]) => [plate(rect(x, 0.7, 7.4, w), 0, 0.015, k ? 0xb5603a : 0xa8553a), plate(rect(x + 0.2, 0.7, 3.2 + k, w * 0.7), 0.015, 0.02, k ? 0xa9977e : 0xc7703f)]),
    ...([[-12, 5.4, 0.9, 1.4], [-8.8, 6.8, 1.4, 0.4], [-2.6, 5.2, 0.5, 1.5], [3.4, 6.9, 1.6, 0.35], [9.2, 5.2, 0.8, 1.6], [12.4, 3.6, 0.6, 1.8], [-6, 3.5, 0.6, 0.8]] as const).map(([x, y, rx, ry]) => plate(ellipse(x, y, rx, ry, 7), 0.02, 0.03, 0xe0cfa8)),
    ...([[-13.4, 3.4, 1.5, 0.9], [-7.6, 2.6, 1, 1.3], [-4.4, 6.9, 1.2, 0.45], [4.7, 1.6, 1.1, 0.8], [7.6, 3.7, 1.7, 0.5], [13.5, 5.6, 0.6, 1.2], [10.6, 1.3, 0.8, 0.6]] as const)
      .map(([x, y, rx, ry]) => plate(ellipse(x, y, rx, ry, 7), 0.03, 0.035, 0xb8694a)),
    // Balcony in the middle, between small columns.
    ...[-1.5, -0.95, 0.95, 1.5].map((x) => round(x, 0.3, 4.3, 6.7, 0.13, 0.11, 0xd9d0bc, 7)), box(0, 0.35, 6.7, 7.05, 3.7, 0.5, 0xd9d0bc, { under: true }), box(0, 0.45, 4, 4.3, 3.9, 0.8, 0xd9d0bc, { under: true }),
    // White boards with old pictures, on red posts.
    ...series(12, -half + 1.4, half - 1.4).flatMap((x, i) => [box(x, 1.3, SUNK, 2.05, 2.66, 0.08, 0xf0eee8, { solid: 'wall' }), plate(rect(x, 0.6, 1.65, 1.5), 1.34, 1.35, [0xc9c5bc, 0xb9b4a9, 0xd6d2c8][i % 3]!), plate(rect(x - 0.3 + (i % 3) * 0.2, 0.75, 1.3, 0.6), 1.35, 1.355, 0x8f8a80), plate(rect(x + 0.35, 0.75, 1.05, 0.35), 1.35, 1.355, 0xa39e93)]),
    ...series(13, -half, half).map((x) => box(x, 1.32, SUNK, 2.15, 0.14, 0.14, 0x9c2f2a)),
    ...columns.flatMap((x, i) => [
      ...windowPane(x, 4.7, 6.5, 1.15, 0, blue),
      plate(triangle(x, 6.75, 1.8, 0.5), 0, 0.22, 0xd8dccf),
      ...(i === 5
        ? [plate(arch(x, 0, 3.6, 2.4), 0, 0.12, 0xc5bdae), plate(arch(x, 0, 3.3, 1.8), 0.12, 0.14, DARK_WOOD)]
        : windowPane(x, 1.2, 2.9, 1.15, 0, blue)),
    ]),
  ];
  return { parts };
}

/** One floor, openings in wood, door in the middle. */
function lowFront(width: number, count: number, openings: WindowStyle, trim: number, base: number): LandmarkModel {
  const xs = series(count, -width / 2 + 1.3, width / 2 - 1.3);
  const middle = Math.floor(count / 2);
  return {
    parts: [
      box(0, 0.06, SUNK, 0.55, width, 0.12, base),
      box(0, 0.12, 3.55, 3.85, width + 0.1, 0.25, trim, { under: true }),
      ...xs.flatMap((x, i) => (i === middle ? windowPane(x, 0, 2.75, 1.2, 0, openings) : windowPane(x, 1.05, 2.75, 1.05, 0, openings))),
    ],
  };
}

/** Baltazar Fernandes, founder of the city, in bronze. */
function founderStatue(): LandmarkModel {
  const y = 4;
  return {
    parts: [
      box(0, 0, SUNK, 0.25, 4.6, 4.6, STONE, { solid: 'wall' }),
      box(0, 0, 0.25, 0.5, 3.6, 3.6, OFF_WHITE, { solid: 'wall' }),
      box(0, 0, 0.5, 1.1, 2.5, 2.5, STONE, { solid: 'wall', top: [0.85, 0.85] }),
      box(0, 0, 1.1, 3.5, 1.7, 1.7, OFF_WHITE, { solid: 'wall' }),
      ...fourSides(0, 0, () => [plate(rect(0, 1.5, 3.1, 1.1), 0.85, 0.9, STONE), plate(ellipse(0, 2.4, 0.38, 0.5), 0.9, 0.95, BRONZE)]),
      box(0, 0, 3.5, 3.75, 2.2, 2.2, STONE, { under: true }),
      box(0, 0, 3.75, y, 1.6, 1.6, BRONZE),
      // Boots, coat, arms, head and hat.
      ...[-0.24, 0.24].map((x) => round(x, 0.05, y, y + 1.1, 0.2, 0.19, BRONZE, 6)),
      round(0, 0, y + 0.8, y + 1.7, 0.58, 0.42, BRONZE, 8, { under: true }),
      round(0, 0, y + 1.7, y + 2.5, 0.42, 0.5, BRONZE, 8),
      round(0, 0, y + 2.5, y + 2.65, 0.5, 0.16, BRONZE, 8),
      round(0, 0, y + 2.6, y + 3.05, 0.2, 0.21, BRONZE, 8),
      round(0, 0, y + 3, y + 3.08, 0.5, 0.48, BRONZE, 10, { under: true }),
      round(0, 0, y + 3.08, y + 3.32, 0.26, 0.2, BRONZE, 8),
      box(-0.6, 0.02, y + 1.35, y + 2.5, 0.22, 0.26, BRONZE, { under: true }),
      box(0.62, 0.25, y + 1.85, y + 2.1, 0.22, 0.75, BRONZE, { under: true }),
      box(0.62, 0, y + 1.95, y + 2.5, 0.22, 0.26, BRONZE),
      round(0.62, 0.62, y, y + 2.6, 0.04, 0.04, BRONZE, 5),
    ],
  };
}

function bust(): LandmarkModel {
  return {
    parts: [
      box(0, 0, SUNK, 0.2, 1.3, 1.3, STONE, { solid: 'wall' }),
      box(0, 0, 0.2, 1.7, 0.7, 0.6, GRANITE, { solid: 'post' }),
      plate(rect(0, 0.9, 1.35, 0.45), 0.3, 0.32, BRONZE),
      round(0, 0, 1.7, 2.1, 0.34, 0.2, BRONZE, 8, { top: [0.5, 0.6] }),
      round(0, 0, 2.05, 2.3, 0.11, 0.17, BRONZE, 8),
      round(0, 0, 2.3, 2.52, 0.17, 0.08, BRONZE, 8),
    ],
  };
}

function flagpoles(): LandmarkModel {
  const flag = (x: number, y: number, colors: number[]): Part[] => {
    const h = 1.1 / colors.length;
    return colors.map((c, i) => sheet([[x + 0.05, y + i * h, 0], [x + 0.9, y + i * h - 0.08, 0.18], [x + 1.65, y + i * h - 0.02, 0], [x + 1.65, y + (i + 1) * h - 0.02, 0], [x + 0.9, y + (i + 1) * h - 0.08, 0.18], [x + 0.05, y + (i + 1) * h, 0]], c));
  };
  return {
    parts: [
      box(0, 0, SUNK, 0.3, 6, 1.1, STONE, { solid: 'wall' }),
      ...[-2.3, 0, 2.3].flatMap((x, i) => [
        round(x, 0, 0.3, i === 1 ? 9.5 : 8.7, 0.06, 0.04, 0xd8d8d4, 6, { solid: 'post' }),
        ...flag(x, i === 1 ? 8.2 : 7.4, [[0x1d1d1f, WHITE, 0xb5322a], [0x2d8a48, 0xf0c52e, 0x2d8a48], [WHITE, 0xb9694a, WHITE]][i]!),
      ]),
    ],
  };
}

const planter = (): LandmarkModel => ({
  parts: [
    round(0, 0, SUNK, 0.5, 1.9, 1.9, OFF_WHITE, 14, { solid: 'wall' }),
    round(0, 0, 0.5, 0.62, 1.7, 1.2, GRASS, 14),
  ],
});

/** Monument to the soldiers of the Italian campaign, inaugurated in 1948. */
function obelisk(): LandmarkModel {
  const green = 0x7c8a72;
  const rose = [0xb08578, 0xbd9385];
  const mark = 0x6d6a62;
  return {
    parts: [
      ...series(6, 7.8, 4.3).map((size, i) => box(0, 0, i ? i * 0.17 : SUNK, (i + 1) * 0.17, size, size, rose[i % 2]!, { solid: 'wall' })),
      box(0, 0, 1.02, 3.3, 3, 3, green, { solid: 'wall' }),
      ...[-1.38, 1.38].flatMap((x) => [-1.38, 1.38].map((z) => box(x, z, 1.02, 3.3, 0.42, 0.42, 0x8d9a83))),
      box(0, 0, 3.3, 3.5, 3.4, 3.4, 0x93a089, { under: true }),
      box(0, 0, 3.5, 5.1, 2.7, 2.7, WHITE, { solid: 'wall' }),
      box(0, 0, 5.1, 5.3, 2.9, 2.9, OFF_WHITE, { under: true }),
      ...fourSides(0, 0, () => [
        plate(rect(0, 1.05, 2.75, 1.25), 1.5, 1.54, 0x5f6e5a), plate(rect(0, 1.05, 2.6, 0.95), 1.54, 1.56, 0x2c312c),
        ...[-0.5, 0.5].flatMap((x) => [3.95, 4.55].map((y) => plate(rect(x, y, y + 0.28, 0.4), 1.35, 1.37, mark))),
      ]),
      box(0, 0, 5.3, 5.9, 2.1, 2.1, OFF_WHITE, { top: [0.8, 0.8] }),
      box(0, 0, 5.9, 20.6, 1.6, 1.6, 0xe0dbcf, { top: [0.58, 0.58], solid: 'post' }),
      box(0, 0, 20.6, 21.6, 0.93, 0.93, 0x7d5a50, { top: [0.05, 0.05] }),
    ],
  };
}

/** Fórum Velho, from 1946: portico with four columns two floors high. */
function forumFront(): LandmarkModel {
  const floor = 1.25;
  const dark: WindowStyle = { frame: 0x49535a, pane: GLASS, grid: [4, 3], border: 0.07 };
  const openings = [-4.4, 0, 4.4];
  const groove = (y: number): Part => plate(rect(0, y, y + 0.05, 29.2), 0, 0.012, 0xbdb7a9);
  const parts: Part[] = [
    ...series(8, 1.9, 7.6).map(groove),
    box(0, 0.08, SUNK, floor - 0.1, 29.2, 0.16, SHADE),
    box(0, 1.8, SUNK, floor, 15.6, 3.6, SHADE, { solid: 'wall' }),
    ...stairs(0, 3.6, 2.6, floor, 15.6, STONE),
    ...[-6.6, -2.25, 2.25, 6.6].flatMap((x) => [
      box(x, 2.9, floor, floor + 0.25, 1.5, 1.4, OFF_WHITE),
      round(x, 2.9, floor + 0.25, 7.2, 0.6, 0.55, WHITE, 12, { solid: 'post' }),
      ...series(6, 2.3, 6.4).map((y) => round(x, 2.9, y, y + 0.06, 0.61, 0.61, 0xbdb7a9, 12)),
      round(x, 2.9, 6.95, 7.25, 0.58, 0.75, OFF_WHITE, 12, { under: true }),
      box(x, 2.9, 7.2, 7.4, 1.6, 1.5, OFF_WHITE, { under: true }),
    ]),
    box(0, 1.8, 7.4, 8.6, 15.2, 3.8, WHITE, { under: true }),
    box(0, 1.9, 8.6, 8.95, 15.9, 4.5, OFF_WHITE, { under: true }),
    box(0, 1.2, 8.95, 10.5, 12.8, 3.6, WHITE),
    box(0, 1.2, 10.5, 10.7, 13.1, 3.9, OFF_WHITE, { under: true }),
    ...series(8, -5, 5).map((x) => plate(rect(x, 9.4, 10.1, 0.7), 3, 3.05, SHADE)),
    box(0, 0.25, 8.4, 8.75, 29.5, 0.5, OFF_WHITE, { under: true }),
    // Openings behind the columns and on the wings.
    ...openings.flatMap((x) => windowPane(x, 5.2, 7, 2.4, 0, dark)),
    ...openings.filter((x) => x).flatMap((x) => windowPane(x, 2.1, 3.8, 2.4, 0, dark)),
    ...windowPane(0, floor, 4.3, 1.8, 0, { frame: 0x2a3036, pane: GLASS, grid: [2, 4], border: 0.12 }),
    ...[-11.4, 11.4].flatMap((x) => [...windowPane(x, 5.2, 7, 2.3, 0, dark), ...windowPane(x, 2.1, 3.8, 2.3, 0, dark)]),
    // White vases with palms at both ends of the stairs.
    ...[-9, 9].flatMap((x) => [
      box(x, 2, SUNK, floor, 1.9, 1.9, STONE, { solid: 'wall' }),
      round(x, 2, floor, floor + 0.8, 0.35, 0.68, WHITE, 10, { solid: 'post' }),
      round(x, 2, floor + 0.8, floor + 1.6, 0.68, 0.5, WHITE, 10, { solid: 'post' }),
      ...fronds(x, 2, floor + 2.3, 1.5),
      // Dry leaves hang around the trunk.
      round(x, 2, floor + 1.55, floor + 2.35, 0.2, 0.17, 0x7d6245, 7),
      ...fronds(x, 2, floor + 2.2, 1.35, 0xa88a5a, -0.75),
    ]),
  ];
  return { parts, texts: [{ text: 'FORVM', x: 0, y: 8, z: 3.72, width: 4.4, height: 0.75 }] };
}

/** Side or back of the building: grooves as on the front, tall windows and the openings of the basement. */
const forumWall = (width: number, windows: number[]): LandmarkModel => ({
  parts: [
    ...series(8, 1.9, 7.6).map((y) => plate(rect(0, y, y + 0.05, width), 0, 0.03, 0xbdb7a9)), box(0, 0.08, SUNK, 1.15, width, 0.16, SHADE), box(0, 0.2, 8.35, 8.75, width, 0.4, OFF_WHITE, { under: true }),
    ...windows.flatMap((x) => [
      ...windowPane(x, 5.1, 7.3, 1.05, 0.02, { frame: 0x49535a, pane: GLASS, grid: [2, 4], border: 0.06 }), ...windowPane(x, 2, 4, 1.05, 0.02, { frame: 0x49535a, pane: GLASS, grid: [2, 4], border: 0.06 }),
      plate(rect(x, 4.35, 4.8, 1.05), 0.02, 0.05, OFF_WHITE), plate(rect(x, 0.35, 0.75, 0.75), 0.16, 0.18, 0x24282b),
    ]),
  ],
});

/** Hipped roof of the whole building and of the stairs at the back. Same origin as the front. */
const forumRoof = (): LandmarkModel => ({
  parts: [
    box(0, -7.4, 8.75, 9.05, 31, 16.4, OFF_WHITE, { under: true }), box(0, -7.4, 9.05, 12.4, 31.2, 16.6, 0xc8704a, { top: [0.52, 0.02], tiles: true }),
    box(0, -15.4, 8.75, 9.05, 6.6, 4.8, OFF_WHITE, { under: true }), box(0, -13.6, 9.05, 10.9, 6.8, 8.6, 0xc8704a, { top: [0.02, 0.5], tiles: true }),
  ],
});

/** `rise` is negative for leaves that hang. */
function fronds(x: number, z: number, y: number, r: number, color = LEAF, rise = 0.75): Part[] {
  return Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    const cos = Math.cos(a), sin = Math.sin(a);
    const at = (d: number, h: number, s: number) => [x + cos * d - sin * s, y + h, z + sin * d + cos * s] as const;
    return sheet([at(0, 0, 0), at(r * 0.55, r * (rise > 0 ? rise : 0.05), 0.2), at(r, r * (rise > 0 ? rise - 0.4 : rise), 0), at(r * 0.55, r * (rise > 0 ? rise : 0.05), -0.2)], color);
  });
}

/** Metropolitan cathedral: columns and pediment, clock tower on the right. */
function cathedralFront(): LandmarkModel {
  const ochre = 0xdfb055;
  const light = 0xecc676;
  const base = 0x8c5342;
  const c = -1.7;
  const tx = 7.6;
  const tz = -2.9;
  const lx = -8.7;
  const floor = 1.3;
  const columns = [-4.9, -3.3, -1.7, 1.7, 3.3, 4.9].map((d) => c + d);
  const parts: Part[] = [
    box(0, 0.9, SUNK, floor, 21.9, 1.8, base, { solid: 'wall' }),
    ...stairs(c, 1.8, 2.7, floor, 12.6, 0xa39a8d),
    plate(rect(c, floor, 14, 11.6), -0.3, 0.25, ochre),
    box(c, 0.45, floor, floor + 1.1, 11.4, 0.6, base),
    ...columns.flatMap((x) => [
      box(x, 0.85, floor, floor + 1.2, 1.15, 1, OFF_WHITE),
      round(x, 0.85, floor + 1.2, 10, 0.45, 0.39, WHITE, 10, { solid: 'post' }),
      round(x, 0.85, 9.8, 10.6, 0.4, 0.66, 0xf7efdc, 8, { under: true }),
    ]),
    box(c, 0.75, 10.6, 11.9, 11.9, 1.6, WHITE, { under: true }),
    box(c, 0.8, 11.9, 12.25, 12.6, 2.1, WHITE, { under: true }),
    plate(triangle(c, 12.25, 11.9, 3), -0.3, 1.3, ochre, { back: true }),
    beam([c - 6.3, 12.25], [c, 15.35], 0.35, -0.4, 1.8, WHITE),
    beam([c, 15.35], [c + 6.3, 12.25], 0.35, -0.4, 1.8, WHITE),
    plate(ellipse(c, 13.45, 0.7, 0.7), 1.3, 1.36, WHITE),
    ...cross(c, 0.7, 15.6, 1.8, WHITE),
    // Door, crest and the niches with statues.
    plate(rect(c, floor, 6.6, 3), 0.25, 0.4, WHITE),
    ...windowPane(c, floor, 6.2, 2.1, 0.4, { frame: DARK_WOOD, pane: HOLLOW, grid: [2, 5], border: 0.1 }),
    plate(triangle(c, 6.6, 3.5, 0.9), 0.25, 0.6, WHITE),
    plate(ellipse(c, 8.6, 0.8, 1), 0.25, 0.4, WHITE),
    ...[-4.1, 4.1].flatMap((d) => [
      plate(arch(c + d, 3.4, 6.2, 0.95), 0.25, 0.3, HOLLOW),
      round(c + d, 0.5, 3.4, 5, 0.28, 0.18, WHITE, 7),
      round(c + d, 0.5, 5, 5.35, 0.14, 0.14, WHITE, 7),
      plate(arch(c + d, 7.3, 9, 0.8), 0.25, 0.3, GLASS),
    ]),
    // Clock tower.
    box(tx, tz, SUNK, 15.4, 6.3, 6.3, ochre, { solid: 'wall' }),
    ...fourSides(tx, tz, () => [
      ...[-2.8, 2.8].map((d) => plate(rect(tx + d, floor, 15, 0.6), 0.25, 0.42, WHITE)),
      plate(arch(tx, 9, 12.6, 1.6), 0.25, 0.3, GLASS),
      plate(arch(tx, 3, 6, 1.4), 0.25, 0.3, GLASS),
    ]),
    box(tx, tz, 15.2, 15.8, 7.1, 7.1, WHITE, { under: true }),
    box(tx, tz, 15.8, 22, 5.4, 5.4, light),
    ...fourSides(tx, tz, () => [
      plate(arch(tx, 16.4, 21, 2.1), -0.2, -0.12, WHITE),
      plate(arch(tx, 16.6, 20.8, 1.6), -0.12, -0.1, HOLLOW),
      ...[-2.4, 2.4].map((d) => plate(rect(tx + d, 15.8, 21.8, 0.5), -0.2, -0.05, WHITE)),
    ]),
    box(tx, tz, 21.8, 22.3, 6.1, 6.1, WHITE, { under: true }),
    box(tx, tz, 22.3, 26, 4.3, 4.3, light),
    ...fourSides(tx, tz, () => [
      plate(ellipse(tx, 24.1, 1.35, 1.35, 16), -0.75, -0.65, IRON),
      plate(ellipse(tx, 24.1, 1.2, 1.2, 16), -0.65, -0.62, WHITE),
      beam([tx, 24.1], [tx, 25], 0.1, -0.62, -0.58, IRON),
      beam([tx, 24.1], [tx + 0.6, 23.8], 0.12, -0.62, -0.58, IRON),
    ]),
    box(tx, tz, 26, 26.4, 5, 5, WHITE, { under: true }),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => round(tx + sx * 2.1, tz + sz * 2.1, 26.4, 27.8, 0.28, 0.05, WHITE, 6))),
    round(tx, tz, 26.4, 27.6, 1.8, 1.7, light, 8),
    ...dome(tx, tz, 27.6, 1.9, 2.4, 0x9a6a4c, 8),
    ...cross(tx, tz, 29.9, 1.8, WHITE),
    // Low turret on the left.
    box(lx, -1.9, SUNK, 13, 4.4, 4.3, ochre, { solid: 'wall' }),
    ...[-1.9, 1.9].map((d) => plate(rect(lx + d, floor, 12.8, 0.45), 0.25, 0.42, WHITE)),
    plate(arch(lx, 7, 10.4, 1.3), 0.25, 0.3, GLASS),
    plate(arch(lx, 2.6, 5.4, 1.2), 0.25, 0.3, GLASS),
    box(lx, -1.9, 12.8, 13.3, 5, 4.9, WHITE, { under: true }),
    round(lx, -1.9, 13.3, 15.4, 1.6, 1.6, light, 8),
    ...dome(lx, -1.9, 15.4, 1.8, 1.7, 0x9a6a4c, 8),
    // Dome over the altar.
    round(-1, -46, 13.5, 16.5, 5.6, 5.6, WHITE, 16),
    round(-1, -46, 16.5, 16.9, 5.9, 5.9, OFF_WHITE, 16),
    ...dome(-1, -46, 16.9, 5.5, 4, 0xe6ddca, 16),
    round(-1, -46, 20.8, 22.2, 0.8, 0.7, WHITE, 8),
    ...cross(-1, -46, 22.2, 1.5, IRON),
  ];
  return { parts, texts: [{ text: 'D.O.M.', x: c, y: 11.25, z: 1.57, width: 3.6, height: 0.7 }] };
}

/** Round pergola of the main square, covered in vines. */
function pergola(): LandmarkModel {
  const r = 6;
  const count = 12;
  const at = (i: number, radius: number): P2 => {
    const a = (i / count) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  };
  const parts: Part[] = [];
  for (let i = 0; i < count; i++) {
    const [x, z] = at(i, r);
    parts.push(box(x, z, SUNK, 0.35, 0.75, 0.75, OFF_WHITE), round(x, z, 0.35, 3.1, 0.24, 0.21, WHITE, 8, { solid: 'post' }));
    // Two rings of beams, joined by short pieces over each column.
    for (const [r0, r1] of [[r - 0.55, r - 0.3], [r + 0.3, r + 0.55]] as const) {
      parts.push({ shape: 'prism', ring: [at(i, r0), at(i, r1), at(i + 1, r1), at(i + 1, r0)], y0: 3.1, y1: 3.4, top: [1, 1], under: true, tiles: false, color: OFF_WHITE });
    }
    parts.push(...turned([box(x, z, 3.4, 3.55, 2.2, 0.16, WOOD, { under: true })], x, z, -(i / count) * Math.PI * 2));
    const [vx, vz] = at(i + 0.5, r);
    parts.push(round(vx, vz, 3.35, 3.95, 1.5, 0.8, i % 3 ? LEAF : 0x4f7a35, 7, { under: true }));
    if (i % 3 === 0) parts.push(round(x, z, 1.9, 3.2, 0.3, 0.55, LEAF, 6));
  }
  return { parts };
}

const kiosk = (): LandmarkModel => ({
  parts: [
    box(0, 0, SUNK, 0.15, 7.4, 7.4, STONE),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => round(sx * 3.1, sz * 3.1, 0.15, 3, 0.09, 0.09, IRON, 6, { solid: 'post' }))),
    box(0, 0, 0.15, 2.5, 3.6, 3, 0x9cbcc6, { solid: 'wall' }),
    plate(rect(0, 1.1, 2.1, 2.8), 1.5, 1.54, HOLLOW),
    box(0, 0, 3, 3.25, 7.4, 7.4, WHITE, { under: true }),
    box(0, 0, 3.25, 4.9, 7.2, 7.2, WHITE, { top: [0.06, 0.06] }),
  ],
});

/** Mercado Municipal: art déco, with two round turrets at the entrance. */
function marketFront(): LandmarkModel {
  const salmon = 0xd98a6d;
  const trim = 0xf0d9bf;
  const band: WindowStyle = { frame: trim, pane: GLASS, grid: [3, 1], border: 0.1 };
  const turret = 5.75;
  const tz = 2.5;
  const front = 2.75;
  const parts: Part[] = [
    ...[-turret, turret].flatMap((x) => [
      round(x, tz, SUNK, 9.2, 2.3, 2.3, salmon, 16, { solid: 'wall' }),
      ...[1.6, 4.1, 6.5].map((y) => round(x, tz, y, y + 1.15, 2.34, 2.34, GLASS, 16)),
      ...[1.4, 2.75, 3.9, 5.25, 6.3, 7.65].map((y) => round(x, tz, y, y + 0.2, 2.43, 2.43, trim, 16, { under: true })),
      round(x, tz, 9.2, 9.6, 2.5, 2.5, trim, 16, { under: true }),
      round(x, tz, 9.6, 10.1, 1.6, 1.6, salmon, 16),
    ]),
    box(0, front - 1.6, SUNK, 8.2, 2 * turret - 3.4, 3.2, salmon, { solid: 'wall' }),
    box(0, front - 1.6, 8.2, 8.5, 2 * turret - 3.2, 3.4, trim, { under: true }),
    plate(rect(0, 0, 3.4, 5.6), front, front + 0.06, HOLLOW),
    ...[-1.9, 0, 1.9].map((x) => plate(rect(x, 0, 3.4, 0.14), front + 0.06, front + 0.12, trim)),
    box(0, front + 1.4, 3.7, 4, 8.6, 3.2, trim, { under: true }),
    ...[-2.1, -0.7, 0.7, 2.1].map((x) => plate(rect(x, 4.7, 6.4, 0.9), front, front + 0.06, GLASS)),
    ...[-1, 1].flatMap((side) => [
      box(side * 16.6, 0.2, 5.7, 6.2, 17.6, 0.45, trim, { under: true }),
      box(side * 16.6, 0.08, SUNK, 0.9, 17.6, 0.16, 0xb0654d),
      box(side * 16.6, 0.12, 4.4, 4.6, 17.6, 0.24, trim),
      ...series(5, 10, 23.2).flatMap((x) => windowPane(side * x, 1.7, 3.8, 2.3, 0, band)),
    ]),
  ];
  return { parts, texts: [{ text: 'MERCADO MUNICIPAL', x: 0, y: 7.3, z: front + 0.03, width: 6.4, height: 0.75 }] };
}

function clockColumn(): LandmarkModel {
  const cream = 0xf0dfba;
  return {
    parts: [
      box(0, 0, SUNK, 0.35, 3.4, 3.4, GRASS, { solid: 'wall' }),
      box(0, 0, 0.35, 1.3, 1.9, 1.9, DARK_STONE, { solid: 'wall' }),
      box(0, 0, 1.3, 7, 1.15, 1.15, cream, { top: [0.72, 0.72], solid: 'post' }),
      ...fourSides(0, 0, () => [plate(ellipse(0, 7.95, 0.62, 0.62, 14), 0.8, 0.85, IRON), plate(ellipse(0, 7.95, 0.53, 0.53, 14), 0.85, 0.87, WHITE), beam([0, 7.95], [0, 8.35], 0.06, 0.87, 0.9, IRON), beam([0, 7.95], [0.27, 7.8], 0.07, 0.87, 0.9, IRON)]),
      box(0, 0, 7, 8.9, 1.6, 1.6, cream, { under: true }),
      box(0, 0, 8.9, 9.1, 1.9, 1.9, OFF_WHITE, { under: true }),
      box(0, 0, 9.1, 10.8, 1.3, 1.3, cream, { top: [0.05, 0.05] }),
    ],
  };
}

function libraryFront(): LandmarkModel {
  const red = 0xb24a38;
  const window: WindowStyle = { frame: OFF_WHITE, pane: 0x5d3b2a, grid: [1, 2], border: 0.12 };
  return {
    parts: [
      box(0, 0.08, SUNK, 0.8, 15, 0.16, SHADE),
      box(0, 0.2, 4.7, 5, 15.2, 0.45, WHITE, { under: true }),
      plate(rect(0, 5, 6, 15), -0.2, 0.1, WHITE, { back: true }),
      ...series(16, -6.9, 6.9).filter((x) => Math.abs(x) > 2.4).map((x) => plate(rect(x, 5.2, 5.75, 0.45), 0.1, 0.14, red)),
      plate(arch(0, 5, 7.6, 4.6, 10), -0.2, 0.25, WHITE, { back: true }),
      plate(ellipse(0, 6.3, 0.6, 0.6), 0.25, 0.3, red),
      plate(arch(0, 0, 3.6, 2.2), 0, 0.15, WHITE),
      plate(arch(0, 0, 3.35, 1.6), 0.15, 0.18, DARK_WOOD),
      ...[-4.6, 4.6].flatMap((x) => [-1.15, 0, 1.15].flatMap((d) => windowPane(x + d, 1.2, 3.5, 0.8, 0, window, true))),
      ...[-7.2, -2, 2, 7.2].map((x) => box(x, 0.12, SUNK, 4.7, 0.5, 0.24, WHITE)),
      ...[-7.2, 7.2].map((x) => round(x, 0, 6, 7, 0.28, 0.06, red, 6)),
    ],
  };
}

/** Rounded corner of the Palacete Scarpa, with a loggia and a dome. */
function palaceCorner(): LandmarkModel {
  const ochre = 0xc99a52;
  const trim = 0xead7ae;
  const r = 3;
  const sides = 12;
  const around = (make: () => Part[]): Part[] => [-2, -1, 0, 1, 2].flatMap((i) => turned(make(), 0, 0, (i * Math.PI) / 6));
  const face = r * Math.cos(Math.PI / sides);
  return {
    parts: [
      // Half a step round, so that a flat side faces the corner of the street.
      round(0, 0, SUNK, 10.6, r, r, ochre, sides, { solid: 'wall' }),
      ...[3.6, 7, 10.4].map((y) => round(0, 0, y, y + 0.3, r + 0.3, r + 0.3, trim, sides, { under: true })),
      ...around(() => [
        plate(arch(0, 0.3, 3, 1.1), face, face + 0.05, HOLLOW),
        plate(arch(0, 4.4, 6.5, 0.95), face, face + 0.05, GLASS),
        plate(arch(0, 7.6, 9.9, 1.05), face, face + 0.05, HOLLOW),
      ]),
      round(0, 0, 10.7, 11.6, r - 0.3, r - 0.3, trim, sides),
      ...dome(0, 0, 11.6, r - 0.1, 2.4, 0x8d5a40, sides),
      round(0, 0, 13.9, 15.4, 0.12, 0.03, IRON, 5),
    ],
  };
}

/** Railway station: central arch, iron marquee and balustrades. */
function stationFront(): LandmarkModel {
  const window: WindowStyle = { frame: OFF_WHITE, pane: 0x35434c, grid: [2, 3], border: 0.16 };
  const side = [8.2, 11.6, 15, 18.4, 21.8];
  const parts: Part[] = [
    box(0, 0.1, SUNK, 0.8, 50, 0.2, SHADE),
    box(0, 0.15, 4.5, 4.8, 50, 0.3, OFF_WHITE, { under: true }),
    box(0, 0.3, 8.7, 9.1, 50.4, 0.6, OFF_WHITE, { under: true }),
    // Balustrades on both sides of the central body.
    ...[-1, 1].flatMap((s) => [
      box(s * 15.4, 0, 10, 10.2, 19.4, 0.35, WHITE, { under: true }),
      ...series(20, 6, 24.8).map((x) => box(s * x, 0, 9.1, 10, 0.3, 0.25, WHITE)),
      ...side.flatMap((x) => [...windowPane(s * x, 5.6, 7.9, 1.4, 0, window, true), ...windowPane(s * x, 0.9, 3.6, 1.5, 0, window, true)]),
      ...[5.9, 13.3, 20.1, 24.8].map((x) => box(s * x, 0.12, SUNK, 8.7, 0.6, 0.24, OFF_WHITE)),
    ]),
    plate(rect(0, SUNK, 11.4, 11.4), 0, 0.5, WHITE, { back: true }),
    plate(arch(0, 11.4, 14.6, 6.4, 10), 0, 0.5, WHITE, { back: true }),
    box(0, 0.35, 11.2, 11.6, 11.9, 0.9, OFF_WHITE, { under: true }),
    plate(arch(0, 0, 10, 8), 0.5, 0.65, OFF_WHITE),
    plate(arch(0, 0, 9.5, 7), 0.65, 0.68, 0x35434c),
    ...[-2.3, 0, 2.3].map((x) => plate(rect(x, 0, x ? 8.2 : 9.4, 0.16), 0.68, 0.76, OFF_WHITE)),
    ...[4.6, 6.2].map((y) => plate(rect(0, y, y + 0.16, 7), 0.68, 0.76, OFF_WHITE)),
    plate(ellipse(0, 12.8, 0.9, 0.9, 16), 0.5, 0.56, IRON),
    plate(ellipse(0, 12.8, 0.78, 0.78, 16), 0.56, 0.58, WHITE),
    box(0, 2.3, 3.9, 4.1, 13, 3.6, IRON, { under: true }),
    ...[-6, -2, 2, 6].map((x) => round(x, 3.8, SUNK, 3.9, 0.09, 0.09, IRON, 6, { solid: 'post' })),
  ];
  return { parts };
}

const MODELS: Record<LandmarkKind, () => LandmarkModel> = {
  churchFront,
  monasteryFront,
  oldHouseFront: () => lowFront(11.3, 5, { frame: DARK_WOOD, pane: WOOD, grid: [2, 2], border: 0.12 }, WHITE, SHADE),
  curtainShop, loanShops, lunchCounter, opticianShop, fabricShop, sewingMural, fashionMural, peelingWall, tanWall, tanCornerWall, greyWall, paintedGreyWall, greyWallDoor, daisyWall, rosyWall, parkingWall, lotWall, lotGate, billboardWall, sacristyFront, churchyardWall, wingWall, sunWall, yellowHouseFront, greenGates, rustyFence, scrollGate, skirtPalm, plantedRailing, hoop, dumpster, lotSign,
  tileKiosk, brickFlats, balusterHouse, balusterSide, greenOffices, labFront, carShop, glassShop, gateHall, blueFrame, antennas, lotFence, lotCorner, lotEntrance, monsterWall, clinicSide, carShed, railedBed, roundGable,
  antares,
  largoTerrace, taxiShelter, fencedBed, marbleShutters, marbleGlass, ribbonOffices, blackFence, yellowTower, towerSide, brickBalcony, dishYard, blueHouseFront, blueHouseSide, greenCorner,
  founderStatue,
  bust,
  flagpoles,
  planter,
  obelisk,
  forumFront,
  forumRoof,
  forumSide: () => forumWall(14.2, [-5.6, -3.1, -0.4, 2.3, 5]),
  forumBack: () => forumWall(11, [-3.9, -1.3, 1.3, 3.9]),
  grassTuft,
  grassBed,
  brickBox,
  cathedralFront,
  pergola,
  kiosk,
  marketFront,
  clockColumn,
  libraryFront,
  palaceCorner,
  stationFront,
  cornerBar,
  muralWall,
  flowerKiosk,
  barTables,
  umbrellaTable,
  graffitiWall,
  billiardGarage,
  rainTree,
  figTree,
  gardenBed,
  grassIsland,
  newsstand,
  busShelter,
  taxiStand,
  totem,
  hydrant,
  floodLamp,
  parkingSign,
  turnSign,
  pathBed,
  treePit,
  meterPole,
  hedgeBushes,
  convenienceStore,
  paintedGate,
  blueFlats,
  greyShop,
  slattedOffice,
  slattedFence,
  cornerBazaar,
  yellowBalcony,
  beigeDepot,
  tealGarage,
  ivyHouse,
  creamHouse,
  greenHouse,
  registryFront,
  registryGate,
};

const cache = new Map<LandmarkKind, LandmarkModel>();

export function landmarkModel(kind: LandmarkKind): LandmarkModel {
  let model = cache.get(kind);
  if (!model) cache.set(kind, (model = MODELS[kind]()));
  return model;
}
