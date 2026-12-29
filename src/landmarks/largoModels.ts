/** Largo de São Bento: the raised garden, the things on the square and the fronts across the street. */
import {
  TERRACE_ANCHOR, TERRACE_BACK, TERRACE_FLOOR, TERRACE_FRONT, TERRACE_STAIRS, terraceFront, terraceGround, terraceLevel,
} from '../../shared/largoTerrace.ts';
import { barrier, glass, lettering, post, shutter, sign } from './blockModels.ts';
import { tag } from './barModels.ts';
import { SUNK, arch, beam, box, ellipse, plate, rect, round, series, sheet, windowPane } from './parts.ts';
import type { LandmarkModel, P2, P3, Part, Turn, WindowStyle } from './parts.ts';

const BLACK = 0x1e2022;
const CHARCOAL = 0x3a3d42;
const WHITE = 0xefeae0;
const STEEL = 0x8f979b;
const RED = 0xc8262c;
const BLUE = 0x2f62ad;
const YELLOW = 0xe2b63a;
const BEIGE = 0xcbb898;
const STONES = [0xc49a5e, 0xa9804c, 0xd0ac74, 0x97734a, 0xb98f58, 0x8a6b48];
const MORTAR = 0x7a6248;
const GRASS = [0x7a8f44, 0x6f863f, 0x85984c];

/** Repeatable value from 0 to 1. */
const chance = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Builds pieces along a line on the ground: X goes along it, and Z to its left when seen from above. */
function onLine([ax, az]: P2, [bx, bz]: P2, build: (x: number, z: number, length: number, turn: Turn) => Part[]): Part[] {
  const turn = { x: ax, z: az, angle: Math.atan2(az - bz, bx - ax) };
  return build(ax, az, Math.hypot(bx - ax, bz - az), turn).map((p) => ({ ...p, turn }));
}

/** Irregular stones on an upright face. The limits depend on the distance along it. */
function stones(x: number, z: number, length: number, low: (s: number) => number, high: (s: number) => number): Part[] {
  const parts: Part[] = [];
  for (let s = 0.28; s < length - 0.1; s += 0.52) {
    for (let y = low(s) + 0.13, row = 0; y < high(s) - 0.07; y += 0.25, row++) {
      const n = s * 13.7 + y * 7.3 + x;
      const cx = x + Math.min(length - 0.2, s + (row % 2 ? 0.22 : 0));
      const ring = Array.from({ length: 5 }, (_, i): P3 => {
        const a = (i / 5) * Math.PI * 2 + chance(n) * 2;
        const r = 0.85 + 0.3 * chance(n + i);
        return [cx + Math.cos(a) * 0.27 * r, Math.min(high(s) - 0.01, y + Math.sin(a) * 0.125 * r), z + 0.015];
      });
      parts.push(sheet(ring, STONES[Math.floor(chance(n + 9) * STONES.length)]!));
    }
  }
  return parts;
}

const local = (t: number, o: number): P2 => [TERRACE_ANCHOR.t - t, TERRACE_ANCHOR.o - o];
const BASE = terraceGround(TERRACE_ANCHOR.t, TERRACE_ANCHOR.o);
const groundAt = (t: number, o: number): number => terraceGround(t, o) - BASE;
const levelAt = (t: number, o: number): number => terraceLevel(t, o) - BASE;

/** Steps between two heights. They go down along Z before they are turned. */
function flight(x: number, z: number, top: number, bottom: number, depth: number, width: number, angle: number): Part[] {
  const count = Math.max(1, Math.round((top - bottom) / 0.17));
  const rise = (top - bottom) / count, run = depth / count;
  const turn = { x, z, angle };
  const steps = Array.from({ length: count }, (_, i): Part => {
    const reach = depth - i * run;
    return box(x, z + reach / 2, i ? bottom + i * rise : bottom - 0.6, bottom + (i + 1) * rise, width, reach, i % 2 ? 0xa8785e : 0xb58468);
  });
  return [...steps, { shape: 'ramp', x0: x - width / 2, x1: x + width / 2, color: BEIGE, solid: 'wall' as const, back: { z, y: top }, front: { z: z + depth, y: bottom + rise } } satisfies Part]
    .map((p): Part => ({ ...p, turn }));
}

/** Rosette of stiff leaves, as an agave. */
const agave = (x: number, y: number, z: number, size: number, color: number): Part[] => series(9, 0, 8).map((i) => {
  const a = (i / 9) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  return sheet([[x - s * 0.07 * size, y, z + c * 0.07 * size], [x + c * size * 0.75, y + size * (0.7 + (i % 2) * 0.3), z + s * size * 0.75], [x + s * 0.07 * size, y, z - c * 0.07 * size]], color);
});

/** Garden, pavement and stairs above the street, held by a wall of ochre stones with a blue railing. */
export function largoTerrace(): LandmarkModel {
  const parts: Part[] = [];
  // Top: a grid of pieces that follow the slope.
  const stations = [15.6, 16, 18, 20, 22, 25, 28, 32, 36, 41, 46, 52, 58.5, 62, 66, 68, 70, 73, 76, 78.5, 80, 80.4];
  const shares = [0, 0.3, 0.55, 0.78, 1];
  stations.slice(1).forEach((t1, i) => {
    const t0 = stations[i]!;
    const paved = t0 >= TERRACE_FLOOR.from && t1 <= TERRACE_FLOOR.to;
    const at = (t: number, share: number): P3 => {
      const front = terraceFront(t);
      const o = front + (TERRACE_BACK - front) * share;
      const [x, z] = local(t, o);
      return [x, levelAt(t, o), z];
    };
    shares.slice(1).forEach((s1, k) => {
      const s0 = shares[k]!;
      parts.push(sheet([at(t0, s0), at(t1, s0), at(t1, s1), at(t0, s1)], paved ? BEIGE : GRASS[(i * 2 + k) % 3]!, { solid: 'wall', ...(paved ? { floor: true as const } : {}) }));
    });
  });

  // Wall and railing, from the south to the north, so that the outside is on the left.
  const front = [...TERRACE_FRONT].reverse();
  front.slice(1).forEach(([t1, o1], i) => {
    const [t0, o0] = front[i]!;
    parts.push(...onLine(local(t0, o0), local(t1, o1), (x, z, l) => {
      const mix = (a: number, b: number) => (s: number): number => a + ((b - a) * s) / l;
      const low = mix(groundAt(t0, o0), groundAt(t1, o1));
      const high = mix(levelAt(t0, o0), levelAt(t1, o1));
      const wall: Part[] = [
        plate([[x, low(0) - 0.7], [x + l, low(l) - 0.7], [x + l, high(l) + 0.03], [x, high(0) + 0.03]], z - 0.35, z, MORTAR, { solid: 'wall', back: true }),
        ...stones(x, z, l, low, high),
      ];
      if (t0 === TERRACE_STAIRS.to) return wall;
      const top = Math.max(high(0), high(l)) + 0.95;
      const posts = Math.max(1, Math.round(l / 2));
      return [
        ...wall,
        ...[0.5, 0.88].map((h): Part => beam([x, high(0) + h], [x + l, high(l) + h], 0.06, z - 0.2, z - 0.14, BLUE)),
        ...series(posts, 0.05, l - l / posts).map((s) => box(x + s, z - 0.17, high(s), high(s) + 0.92, 0.07, 0.07, BLUE)),
        { ...(barrier(x, x + l, top, z - 0.17) as Extract<Part, { shape: 'ramp' }>) },
      ];
    }));
  });

  // Two flights along the wall, with a landing in the middle.
  const { from, to } = TERRACE_STAIRS;
  const top = levelAt((from + to) / 2, TERRACE_ANCHOR.o);
  const [south] = local(to, 0), [north] = local(from, 0);
  const width = 1.7, depth = 2.5;
  const southFoot = groundAt(to + depth, 7.6), northFoot = groundAt(from - depth, 7.6);
  parts.push(
    box((south + north) / 2, width / 2, -1, top, north - south, width, 0xb58468, { solid: 'wall' }),
    ...flight(south, width / 2, top, southFoot, depth, width, -Math.PI / 2),
    ...flight(north, width / 2, top, northFoot, depth, width, Math.PI / 2),
  );
  const slope = (x: number): number => (x < south ? top - ((south - x) / depth) * (top - southFoot) : x > north ? top - ((x - north) / depth) * (top - northFoot) : top);
  const corners: P2[] = [[south - depth, southFoot - 0.3], [north + depth, northFoot - 0.3], [north, top], [south, top]];
  parts.push(plate(corners, width, width + 0.06, MORTAR));
  parts.push(...stones(south - depth, width + 0.06, north - south + 2 * depth, (s) => southFoot + ((northFoot - southFoot) * s) / (north - south + 2 * depth), (s) => slope(south - depth + s) - 0.04));
  parts.push(plate(rect(north - 0.45, northFoot + 0.02, top - 0.12, 0.75), width + 0.08, width + 0.11, 0x2456a0), plate(rect(north - 0.45, top - 0.5, top - 0.3, 0.3), width + 0.11, width + 0.115, WHITE));
  const rail = (a: P2, b: P2): Part => ({ ...beam(a, b, 0.06, width - 0.12, width - 0.05, BLUE), solid: 'post' });
  for (const h of [0.5, 0.92]) parts.push(rail([south - depth, southFoot + h], [south, top + h]), rail([south, top + h], [north, top + h]), rail([north, top + h], [north + depth, northFoot + h]));
  for (const x of [south - depth, south, (south + north) / 2, north, north + depth]) parts.push(box(x, width - 0.09, slope(x) - 0.1, slope(x) + 0.95, 0.07, 0.07, BLUE));

  // Plants along the edges of the two gardens.
  for (const [t, o, size, color] of [
    [64, 11, 1, 0x5a7a62], [69, 13.5, 1.2, 0x4f7058], [74.5, 19, 0.9, 0x6a8a5a], [60.5, 11, 0.8, 0x7a9a4a], [30, 13, 1, 0x4a7a3a], [35, 10.8, 0.9, 0x5a8a42], [21, 17, 1.1, 0x4a7a3a], [38.5, 10.5, 0.8, 0x7a9a4a],
    [19.5, 21, 0.9, 0x5a8a42], [25.5, 14, 1.2, 0x3f6a38],
  ] as const) {
    const [x, z] = local(t, o);
    parts.push(...agave(x, levelAt(t, o), z, size, color));
  }
  return { parts };
}

/** The word TÁXI in thick strokes, centred on x. */
function letters(x: number, y: number, h: number): Part[] {
  const line = (a: P2, b: P2): Part => beam([x + a[0] * h, y + a[1] * h], [x + b[0] * h, y + b[1] * h], 0.17 * h, 0.2, 0.215, BLACK);
  return [
    line([-1.3, 0.83], [-0.7, 0.83]), line([-0.915, 0], [-0.915, 0.9]),
    line([-0.42, 0], [-0.18, 0.95]), line([-0.02, 0.95], [0.22, 0]), line([-0.36, 0.22], [0.12, 0.22]), line([-0.12, 1.06], [0.06, 1.22]),
    line([0.46, 0], [0.92, 0.95]), line([0.4, 0.95], [0.86, 0]), line([1.29, 0], [1.29, 1]),
  ];
}

/** Taxi rank: grey steel, saw-tooth roof, lit panel and blue benches. */
export function taxiShelter(): LandmarkModel {
  const checks = (y: number): Part[] => series(12, -2.55, -0.85).flatMap((x, i) => [0, 1].map((k) => plate(rect(x, y + k * 0.09, y + k * 0.09 + 0.09, 0.155), 0.2, 0.205, (i + k) % 2 ? BLACK : 0xf0c52e)));
  return {
    parts: [
      ...[-2.95, 2.95].map((x) => post(x, -0.4, SUNK, 3.1, 0.13, 0.13, STEEL)),
      box(0, -0.1, 2.5, 2.62, 6.2, 1.5, 0xb4babc, { under: true }), box(0, -0.4, 3.02, 3.09, 6, 0.07, STEEL, { under: true }),
      ...series(5, -2.4, 2.4).flatMap((x): Part[] => [
        sheet([[x - 0.55, 2.64, 0.6], [x + 0.45, 3.02, 0.6], [x + 0.45, 3.02, -0.8], [x - 0.55, 2.64, -0.8]], 0xc9cfd0),
        sheet([[x - 0.55, 2.64, 0.6], [x + 0.45, 3.02, 0.6], [x + 0.45, 2.64, 0.6]], 0xa3abae),
      ]),
      box(-1.7, 0, 0.75, 2.5, 2.1, 0.36, 0xa3abae, { solid: 'post', under: true }), plate(rect(-1.7, 0.95, 2.35, 1.86), 0.18, 0.2, 0xf0c52e), ...checks(0.97), ...checks(2.14),
      // The letters are drawn here: the atlas of texts is too wide for a short word.
      ...letters(-1.7, 1.36, 0.62),
      ...[-0.15, 2.7].flatMap((x) => [box(x, 0.35, SUNK, 0.8, 0.09, 0.09, 0x2456a0), box(x, -0.1, SUNK, 0.45, 0.09, 0.09, 0x2456a0)]),
      box(1.3, 0.1, 0.42, 0.5, 3, 0.42, 0x2456a0, { under: true, solid: 'post' }), box(1.3, -0.15, 0.78, 0.86, 3, 0.07, 0x2456a0, { under: true }),
    ],
  };
}

/** Round bed with bare earth and young plants, inside a yellow fence. */
export function fencedBed(): LandmarkModel {
  const r = 1.95, n = 10;
  const at = (i: number): P2 => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r];
  return {
    parts: [
      round(0, 0, SUNK, 0.1, 2.25, 2.25, 0xb4603f, 14), round(0, 0, 0.1, 0.16, 2, 1.9, 0x7a8f44, 14), round(0.2, 0, 0.16, 0.34, 1.2, 0.5, 0x5a3a2a, 9),
      ...series(n, 0, n - 1).flatMap((i) => [
        post(...at(i), SUNK, 1, 0.07, 0.07, YELLOW),
        ...onLine(at(i), at(i + 1), (x, z, l) => [0.45, 0.92].map((y): Part => ({ ...beam([x, y], [x + l, y], 0.06, z - 0.03, z + 0.03, YELLOW), solid: 'post' }))),
      ]),
      ...agave(0.1, 0.3, 0.1, 0.9, 0x5a8a42), ...agave(-0.8, 0.16, -0.5, 0.6, 0x4a7a3a), ...agave(0.7, 0.16, -0.7, 0.5, 0x7a9a4a),
    ],
  };
}

/** Pillars that look like marble, and dark shops between them. Two floors with rounded balconies on top. */
function marble(variant: 'shutters' | 'glass'): LandmarkModel {
  const w = 13.3, stone = 0xc6bda6;
  const window: WindowStyle = { frame: 0xd4d6ce, pane: 0x3d4a50, grid: [4, 2], border: 0.08 };
  const bays = [-4.4, 0, 4.4];
  return {
    parts: [
      plate(rect(0, SUNK, 4.3, w), 0, 0.08, 0x2c3034),
      ...[-6.4, -2.2, 2.2, 6.4].flatMap((x, i) => [
        box(x, 0.12, SUNK, 4.3, 0.55, 0.3, stone), ...[0.6, 1.9, 3.1].map((y) => plate([[x - 0.25, y + i * 0.1], [x + 0.25, y + 0.35], [x + 0.25, y + 0.4], [x - 0.25, y + 0.06 + i * 0.1]], 0.27, 0.275, 0xa59a82)),
      ]),
      box(0, 0.12, 2.85, 3.1, w, 0.26, stone, { under: true }), box(0, 0.12, SUNK, 0.16, w, 0.26, stone),
      ...bays.flatMap((x, i) => (variant === 'shutters'
        ? i === 1
          ? [plate(rect(x, 0.16, 2.2, 3.7), 0.09, 0.12, 0xdedbd2), ...tag(x - 1.6, 1, 8, 1.1, 0x2f8a4e, 0.12), ...tag(x - 0.8, 0.5, 7, 0.5, 0x8a8f90, 0.12)]
          : shutter(x, 2.8, 3.7, 0x3c3a3c)
        : glass(x, 2.75, 3.7, 3))),
      ...bays.map((x) => plate(rect(x, 3.15, 4.15, 3.7), 0.09, 0.1, 0x49555a)), ...series(18, -6.1, 6.1).map((x) => plate(rect(x, 3.15, 4.15, 0.04), 0.1, 0.12, 0x9aa0a0)),
      // Marquee and the floors above it.
      box(0, 0.7, 4.3, 4.65, w, 1.4, 0xbab7ab, { under: true }),
      ...[5.6, 8.6].flatMap((y) => [
        ...[-4.4, 4.4].flatMap((x) => windowPane(x, y, y + 1.35, 2.7, 0, window)), ...windowPane(0, y - 0.7, y + 1.35, 1.7, 0, window),
        box(0, 0.45, y - 0.95, y - 0.8, 3.2, 0.9, 0xc4c1b4, { under: true }), ...[-1.6, 1.6].map((x) => round(x, 0.45, y - 0.95, y - 0.05, 0.45, 0.45, 0xb4bab0, 8, { under: true })), box(0, 0.86, y - 0.8, y - 0.05, 3.2, 0.08, 0xb4bab0),
        plate(rect(0, y + 1.75, y + 1.9, w), 0, 0.1, 0xd0cdc0),
      ]),
      ...(variant === 'glass' ? [plate(rect(5.35, 4.65, 11, 2.6), 0, 0.02, 0xcaa39a)] : [plate(rect(-5.35, 4.65, 11, 2.6), 0, 0.02, 0xcaa39a)]),
    ],
    ...(variant === 'shutters' ? { texts: [lettering('ALUGA-SE', 0.9, 1.95, 1.5, 0.34, RED, '#ffffff', 0.13)] } : {}),
  };
}
export const marbleShutters = (): LandmarkModel => marble('shutters');
export const marbleGlass = (): LandmarkModel => marble('glass');

/** White building with long bands of windows over a dark shop front. */
export function ribbonOffices(): LandmarkModel {
  const w = 11.8;
  const band: WindowStyle = { frame: 0xb9bdba, pane: 0x46565c, grid: [8, 2], border: 0.06 };
  return {
    parts: [
      plate(rect(0, SUNK, 12, w), 0, 0.04, WHITE), plate(rect(-1, SUNK, 3.9, 8.8), 0.04, 0.12, CHARCOAL), ...shutter(-2.9, 2.6, 4, 0x4a4d50), ...glass(1.6, 2.6, 3.6, 2),
      box(-1, 0.2, 2.95, 4.35, 8.9, 0.3, CHARCOAL, { under: true }), ...windowPane(4.5, 0.05, 3.1, 1.3, 0.04, { frame: 0xc9ccc8, pane: 0x5a6a6e, grid: [2, 4], border: 0.08 }), sign(4.6, 3.35, 4.2, 1.8, BLACK), plate(rect(4.6, 3.75, 3.92, 1.1), 0.32, 0.33, 0xe05a4a), plate(rect(4.6, 3.55, 3.62, 1.3), 0.32, 0.33, 0xb9bdba),
      ...[5.2, 7.6, 10].flatMap((y) => windowPane(-0.4, y, y + 1.4, 10.2, 0.04, band)), box(5.3, 0.12, SUNK, 12, 0.16, 0.16, STEEL), box(0, 0.1, 11.8, 12, w, 0.3, 0xd4d0c4, { under: true }),
    ],
    texts: [lettering('EDIFÍCIO', -1, 3.65, 4.4, 0.75, CHARCOAL, '#ffffff', 0.36)],
  };
}

/** Black palisade between two buildings. */
export const blackFence = (): LandmarkModel => ({
  parts: [
    barrier(-2.5, 2.5, 2.3), ...series(21, -2.4, 2.4).map((x) => box(x, 0, SUNK, 2.35, 0.08, 0.05, BLACK)), ...[0.3, 1.9].map((y) => box(0, 0, y, y + 0.08, 5, 0.07, BLACK, { under: true })),
  ],
});

/** Tall block of flats, white in the middle, with yellow balconies on both sides. */
export function yellowTower(): LandmarkModel {
  const w = 15.8, floors = series(11, 0, 10).map((i) => 4.6 + i * 2.85);
  const window: WindowStyle = { frame: 0xd8d4c8, pane: 0x4a5558, border: 0.06 };
  const balcony = 0xe8b545;
  return {
    parts: [
      plate(rect(0, SUNK, 36, w), 0, 0.05, 0xeeebe2), plate(rect(0, 0, 4, 10.6), 0.05, 0.07, 0x6a6660), plate(rect(-5.9, SUNK, 36, 0.3), 0.05, 0.12, 0xd6d1c4), plate(rect(5.9, SUNK, 36, 0.3), 0.05, 0.12, 0xd6d1c4),
      // Entrance under the building: gate, number, garage and the floor in black and white.
      box(-4.5, 0.15, SUNK, 3, 3, 0.1, 0xe4e2da, { solid: 'post' }), ...series(9, -5.8, -3.2).map((x) => plate(rect(x, 0.15, 2.9, 0.08), 0.2, 0.21, 0x7a766c)), box(-2.4, 0.3, SUNK, 2.9, 1.1, 0.6, 0xe6e4dc, { solid: 'wall' }), plate(rect(-2.4, 1.1, 1.7, 0.24), 0.6, 0.62, CHARCOAL),
      ...[-0.1, 2.5].flatMap((x) => [plate(rect(x, 0, 2, 2.1), 0.07, 0.09, 0x2c2e30), ...series(8, x - 0.95, x + 0.95).map((p) => plate(rect(p, 0, 2, 0.05), 0.09, 0.12, 0xd0cec6))]), box(1.2, 0.2, 2.05, 3, 5, 0.3, 0xe9e6dd, { under: true }),
      box(0, 0.12, 4, 4.3, w, 0.3, 0xd6d1c4, { under: true }),
      ...floors.flatMap((y) => [
        ...[-6.9, 6.9].flatMap((x) => [plate(rect(x, y, y + 2.1, 1.3), 0.05, 0.07, 0x59605f), box(x, 0.55, y - 0.2, y + 0.75, 1.8, 1.1, balcony, { under: true })]),
        ...[-3.9, -1.3, 1.3, 3.9].flatMap((x) => windowPane(x, y + 0.7, y + 1.95, 1.4, 0.05, window)),
      ]),
    ],
  };
}

/** Side of the tower, seen from the south of the square: yellow, with a white strip of windows. The street is on the left. */
export function towerSide(): LandmarkModel {
  const w = 17;
  const window: WindowStyle = { frame: 0xe2ded2, pane: 0x4a5558, border: 0.05 };
  return {
    parts: [
      plate(rect(0, SUNK, 36, w), 0, 0.04, 0xe0b04a), plate(rect(1.2, SUNK, 36, 7.6), 0.04, 0.06, 0xe9e7df), ...[-1.35, 3.75].map((x) => plate(rect(x, SUNK, 36, 0.25), 0.06, 0.12, 0xcfcbbf)),
      ...series(11, 0, 10).flatMap((i) => [-0.2, 2.5].flatMap((x) => windowPane(x, 5.3 + i * 2.85, 6.5 + i * 2.85, 1.2, 0.06, window))),
      ...[[-6, 24, 1.2, 3], [-4, 13, 0.8, 2.4], [6.8, 28, 1, 2.6]].map(([x, y, rx, ry]) => plate(ellipse(x!, y!, rx!, ry!, 8), 0.04, 0.05, 0xd2a24a)), ...tag(-7.4, 9, 6, 0.8, 0x6a5a3a, 0.05),
    ],
  };
}

/** Narrow house with a green and an orange door under a balcony of bricks. */
export function brickBalcony(): LandmarkModel {
  const brick = 0xb0644a, green = 0x9ab07a, orange = 0xcf8468;
  const door = (x: number, color: number): Part[] => [
    plate(rect(x, 0, 2.9, 1.55), 0.04, 0.12, color), plate(rect(x, 0, 2.6, 1.1), 0.12, 0.13, 0xdeddd4), plate(rect(x + 0.2, 0.15, 2.4, 0.5), 0.13, 0.15, 0x5a6a6e), ...[0.7, 1.25, 1.8].map((y) => plate(rect(x + 0.2, y, y + 0.05, 0.5), 0.15, 0.16, WHITE)),
  ];
  return {
    parts: [
      plate(rect(0, SUNK, 6.5, 4.8), 0, 0.04, WHITE), ...door(-1.1, green), ...door(1.2, orange), box(0, 0.5, 3.3, 3.5, 4.4, 1, WHITE, { under: true }),
      ...onLine([-2.2, 0.9], [2.2, 0.9], (x, z, l) => [plate(rect(x + l / 2, 3.5, 4.3, l), z, z + 0.12, brick, { back: true }), ...[3.7, 3.9, 4.1].map((y) => plate(rect(x + l / 2, y, y + 0.02, l), z + 0.12, z + 0.125, 0xd09a80))]),
      ...[-2.2, 2.2].map((x) => box(x, 0.5, 3.5, 4.3, 0.12, 1, brick)), ...windowPane(-0.9, 3.7, 5.6, 1.1, 0.04, { frame: 0xb8bcb8, pane: 0x465256, grid: [2, 3] }), ...windowPane(1.2, 4.2, 5.6, 1.2, 0.04, { frame: 0xb8bcb8, pane: 0x465256, grid: [2, 2] }),
      box(0, 0.08, 6.4, 6.6, 4.9, 0.25, 0xc9c4b6, { under: true }),
    ],
  };
}

/** Yard behind a high fence, with a large dish, a generator and a pole. */
export function dishYard(): LandmarkModel {
  const w = 17, blue = 0x3f74b8, x0 = 3.6, z0 = -3.4;
  const rim = (i: number): P3 => {
    const a = (i / 14) * Math.PI * 2;
    // The dish looks up, to the north.
    return [x0 + Math.cos(a) * 2.5, 3.7 + Math.sin(a) * 1.7, z0 + Math.sin(a) * -1.7];
  };
  const hub: P3 = [x0, 3.1, z0 - 0.6];
  return {
    parts: [
      box(0, 0, SUNK, 0.2, w, 0.16, 0x9aa0a0), barrier(-w / 2, w / 2, 2.6), ...series(49, -w / 2, w / 2).map((x) => box(x, 0, 0.2, 2.5, 0.045, 0.045, STEEL)), ...[1.3, 2.45].map((y) => box(0, 0, y, y + 0.05, w, 0.05, STEEL, { under: true })),
      ...series(24, 0, 23).flatMap((i): Part[] => { const a = -w / 2 + i * 0.708; return [beam([a, 2.5], [a + 0.36, 3.05], 0.03, -0.02, 0.02, STEEL), beam([a + 0.36, 3.05], [a + 0.708, 2.5], 0.03, -0.02, 0.02, STEEL)]; }),
      ...[-7.9, -6].map((x) => box(x, 0, SUNK, 2, 0.5, 0.45, 0x5c5a56, { solid: 'wall' })),
      // Water tank, generator and the pole.
      box(-4, -3, SUNK, 2, 2.6, 1.6, blue, { solid: 'wall' }), box(2, -6.2, SUNK, 0.35, 5.2, 2, CHARCOAL), box(2, -6.2, 0.35, 2.5, 5, 1.9, blue, { solid: 'wall' }), ...series(7, 0.2, 1.4).map((x) => plate(rect(x, 0.9, 1.7, 0.08), -5.25, -5.24, 0x24407a)), plate(rect(3.4, 0.6, 2.2, 1.2), -5.25, -5.24, 0x35649f),
      round(-0.8, -2.4, SUNK, 9, 0.2, 0.14, 0xb5aea3, 8, { solid: 'post' }),
      // Dish on its foot.
      box(x0, z0 - 0.5, SUNK, 1, 1.6, 1.3, 0xb4b0a6, { solid: 'wall' }), round(x0, z0 - 0.6, 1, 3.2, 0.16, 0.14, STEEL, 7),
      ...series(14, 0, 13).map((i) => sheet([hub, rim(i), rim(i + 1)], i % 2 ? 0xd2cdc0 : 0xdcd8cc)), ...[1, 5, 10].map((i): Part => { const [rx, ry, rz] = rim(i); const f: P3 = [x0, 4.7, z0 + 0.9]; return sheet([[rx, ry, rz], f, [f[0], f[1] - 0.06, f[2]], [rx, ry - 0.06, rz]], STEEL); }),
    ],
  };
}

const HOUSE_BLUE = 0x5b6577, TRIM = 0xe6cd86;
/** Arched window with a thick yellow frame and drops on both sides. */
const archedWindow = (x: number, width = 1.35): Part[] => [
  plate(arch(x, 3.5, 6.25, width + 0.7), 0.04, 0.14, TRIM), plate(arch(x, 3.75, 6, width), 0.14, 0.16, 0x23292e), ...[-0.22, 0.22].map((d) => plate(rect(x + d * width, 3.75, 5.6, 0.05), 0.16, 0.18, 0x4a5055)), ...[4.5, 5.25].map((y) => plate(rect(x, y, y + 0.05, width), 0.16, 0.18, 0x4a5055)),
  ...[-1, 1].flatMap((s) => [plate(ellipse(x + s * (width / 2 + 0.42), 5.35, 0.2, 0.2, 9), 0.14, 0.2, TRIM), ...[5, 4.8, 4.64].map((y, i) => plate(ellipse(x + s * (width / 2 + 0.42), y, 0.11 - i * 0.02, 0.11, 7), 0.14, 0.18, TRIM))]),
];
const balusters = (x: number, width: number): Part[] => [
  plate(rect(x, 1.95, 2.85, width), 0.04, 0.07, 0x3f4756), ...series(Math.round(width / 0.3), x - width / 2 + 0.15, x + width / 2 - 0.15).map((p) => plate(ellipse(p, 2.4, 0.11, 0.42, 8), 0.07, 0.16, TRIM)),
];
function blueHouse(width: number, bays: number[], open: number[], extra: Part[]): LandmarkModel {
  return {
    parts: [
      plate(rect(0, SUNK, 8.4, width), 0, 0.04, HOUSE_BLUE), plate(rect(0, SUNK, 0.7, width), 0.04, 0.12, TRIM), ...series(5, 3.2, 6.6).map((y) => plate(rect(0, y, y + 0.03, width), 0.04, 0.045, 0x474f5e)),
      ...[[1.7, 1.9, 0.2], [2.95, 3.25, 0.16], [6.7, 6.95, 0.14]].map(([a, b, d]) => box(0, d! / 2, a!, b!, width, d!, TRIM, { under: true })),
      ...bays.flatMap((x) => archedWindow(x)), ...open.flatMap((x) => balusters(x, 2.2)),
      // Cornice on brackets, and the parapet with its round ornaments.
      box(0, 0.3, 7.45, 7.75, width + 0.4, 0.7, 0x434b59, { under: true }), ...series(Math.round(width / 1.1), -width / 2 + 0.4, width / 2 - 0.4).map((x) => box(x, 0.3, 7.2, 7.45, 0.18, 0.5, TRIM, { under: true })),
      ...series(Math.round(width / 3), -width / 2 + 1.2, width / 2 - 1.2).flatMap((x) => [plate(arch(x, 7.75, 8.9, 1.1), -0.1, 0.1, HOUSE_BLUE, { back: true }), plate(ellipse(x, 8.4, 0.3, 0.3, 10), 0.1, 0.14, TRIM)]),
      ...extra,
    ],
  };
}

/** Old blue and yellow house at the corner of Rua Doutor Arthur Martins. */
export const blueHouseFront = (): LandmarkModel => {
  const grille = (x: number): Part[] => [plate(rect(x, 0.75, 1.65, 2.5), 0.04, 0.06, 0x23262a), ...series(8, x - 1.2, x + 0.9).map((p) => beam([p, 0.75], [p + 0.3, 1.65], 0.03, 0.06, 0.08, STEEL))];
  return blueHouse(17.2, [-4.9, -0.9, 1.2, 3.3, 7], [-4.9, 7], [
    ...grille(-1.4), ...grille(2.8), plate(rect(-7.4, 0, 2.9, 1.7), 0.04, 0.13, 0x15171a), ...[-8.35, -6.45].map((x) => box(x, 0.1, SUNK, 3, 0.2, 0.2, TRIM)), ...balusters(-7.4, 1.9).map((p): Part => (p.shape === 'plate' ? { ...p, ring: p.ring.map(([x, y]): P2 => [x, y + 1.6]) } : p)),
    // Round hanging sign with a cup.
    box(-6, 0.55, 3.2, 3.25, 0.05, 1, BLACK, { under: true }), plate(ellipse(-6, 2.75, 0.42, 0.42, 14), 0.5, 0.56, 0x2a2c30, { back: true }), plate(rect(-6.03, 2.6, 2.85, 0.3), 0.56, 0.57, 0xe0a070), plate(ellipse(-5.83, 2.74, 0.08, 0.08, 7), 0.56, 0.57, 0xe0a070),
  ]);
};
export const blueHouseSide = (): LandmarkModel => blueHouse(10.8, [-3.6, 0, 3.6], [-3.6, 0, 3.6], []);

/** Low shops under a dark, curved roof, on the inner side of the bend of the street. Origin and axes as in the map: X east, Z south. */
export function greenCorner(): LandmarkModel {
  const ring: P2[] = [[-23.9, -19.1], [-17.2, -11.7], [-8.5, -3.8], [-2.5, -0.5], [3, 0.4], [7.9, 0.6], [15.7, -5.6], [6, -17.8], [-13, -28.8]];
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const grown = (k: number): P2[] => ring.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
  const lime = 0x86c926, tile = 0xe3ab3c, slab = 0x3b3d40;
  const prism = (r: P2[], y0: number, y1: number, color: number, solid = false): Part => ({ shape: 'prism', ring: r, y0, y1, top: [1, 1], under: true, tiles: false, color, ...(solid ? { solid: 'wall' as const } : {}) });
  const shops = [[0x6a3a8a, 'CELULARES'], [BLUE, 'CHAVEIRO'], [lime, 'ESTACIONAMENTO'], [tile, ''], [tile, 'LANCHES'], [lime, '']] as const;
  const model: LandmarkModel = {
    parts: [
      prism(ring, SUNK, 3.2, 0xc9c2b2, true), prism(grown(1.05), 3.2, 4.4, slab, true), prism(grown(1.055), 3.2, 3.45, lime), prism(grown(0.94), 4.4, 5.6, 0x1c1d1f), prism(grown(1.07), 5.6, 7.9, 0x4a4d50, true),
      ...shops.flatMap(([color], i) => onLine(ring[i]!, ring[i + 1]!, (x, z, l) => {
        const m = x + l / 2;
        const front: Part[] = [plate(rect(m, SUNK, 3.2, l), z, z + 0.05, color)];
        if (color === tile) {
          // Yellow tiles with diagonal rows of red ones.
          for (let s = 0.3; s < l - 0.3; s += 0.24) front.push(plate(rect(x + s, 0.3 + (s % 2.6), 0.5 + (s % 2.6), 0.2), z + 0.05, z + 0.055, 0xc4422e));
        }
        front.push(plate(rect(m, 0.05, 2.4, l * 0.45), z + 0.055, z + 0.08, 0x23262a), plate(rect(m, 2.45, 3.1, l * 0.8), z + 0.055, z + 0.09, i === 4 ? 0xd85a2a : color));
        if (i === 4) front.push(sheet([[m - l * 0.4, 2.6, z + 0.1], [m + l * 0.4, 2.6, z + 0.1], [m + l * 0.4, 2.2, z + 1.2], [m - l * 0.4, 2.2, z + 1.2]], 0x4a3a32));
        return front;
      })),
      // Ribs of the metal roof and the openings of the parapet.
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => onLine(grown(1.07)[i]!, grown(1.07)[i + 1]!, (x, z, l) => series(Math.round(l / 0.55), 0.1, l - 0.1).map((s) => plate(rect(x + s, 5.6, 7.9, 0.12), z, z + 0.05, 0x33363a)))),
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => onLine(grown(1.05)[i]!, grown(1.05)[i + 1]!, (x, z, l) => series(Math.max(1, Math.round(l / 2)), 0.8, l - 0.8).map((s) => plate(rect(x + s, 3.8, 4.05, 0.9), z, z + 0.02, 0x141517)))),
      ...[0, 2, 5].map((i) => box(...grown(1.03)[i]!, SUNK, 5.6, 0.7, 0.7, i === 5 ? lime : slab, { solid: 'wall' })),
    ],
    texts: shops.flatMap(([color, text], i) => {
      if (!text) return [];
      const [ax, az] = ring[i]!, [bx, bz] = ring[i + 1]!, l = Math.hypot(bx - ax, bz - az);
      const label = lettering(text, ax + l / 2, 2.78, l * 0.66, 0.42, i === 4 ? 0xd85a2a : color, '#ffffff', az + 0.1);
      return [{ ...label, turn: { x: ax, z: az, angle: Math.atan2(az - bz, bx - ax) } }];
    }),
  };
  return model;
}
