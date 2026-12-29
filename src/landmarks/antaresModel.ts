/** Edifício Antares: floors that step back as they rise, in two tiers, beside a blind tower with antennas. */
import { glass, post, shutter } from './blockModels.ts';
import { SUNK, box, plate, rect, round, series, sheet, windowPane } from './parts.ts';
import type { LandmarkModel, Part } from './parts.ts';

const CONCRETE = 0xb5ac9d;
const STAIN = 0x968d80;
const PLAIN = 0xd3c6af;
const STONES = [0x9b7f68, 0x86705e, 0xae9480, 0x77665a];
const PLASTER = 0x7d5a4e;
const RAIL = 0x25282b;
const WIDTH = 25, DEPTH = 20, FLOOR = 3.15, FLOORS = 15, LOWER = 7;
/** Bottom of the first band. */
const BASE = 3.7;
const levelOf = (i: number): number => BASE + i * FLOOR;
/** Blind tower with the stairs, on the west side. */
const TOWER = { x0: 8.3, x1: 12.6, back: -15.5, front: -6.2, top: levelOf(FLOORS) + 2.6 };

interface Slab { x0: number; x1: number; back: number; front: number }
/** Outline of a floor. Each one is smaller than the one below, on the street and on the east side. */
function slab(i: number): Slab {
  if (i < LOWER) return { x0: -12.9 + 0.5 * i, x1: 12.5, back: -DEPTH, front: 3.1 - 0.45 * i };
  const k = i - LOWER;
  return { x0: -8.8 + 0.85 * k, x1: 8.4, back: -17, front: -1.6 - 0.5 * k };
}
const block = ({ x0, x1, back, front }: Slab, y0: number, y1: number, color: number, under = true): Part =>
  box((x0 + x1) / 2, (back + front) / 2, y0, y1, x1 - x0, front - back, color, { under });

/** Low wall of irregular stones along X. */
const stoneWall = (x: number, z: number, width: number, height: number): Part[] => [
  box(x, z, SUNK, height, width, 0.35, STONES[1]!, { solid: 'wall' }),
  ...series(Math.round(width / 0.45), x - width / 2 + 0.25, x + width / 2 - 0.25).flatMap((s, i) =>
    series(Math.max(1, Math.round(height / 0.3)), 0.16, height - 0.14).map((y, k) => plate(rect(s + (k % 2) * 0.08, y - 0.11, y + 0.11, 0.34), z + 0.175, z + 0.2, STONES[(i * 3 + k) % 4]!))),
];
const railing = (x: number, z: number, width: number, y0: number): Part[] => [
  ...[0.5, 1].map((h) => box(x, z, y0 + h, y0 + h + 0.05, width, 0.05, RAIL, { under: true })),
  ...series(Math.max(2, Math.round(width / 1.2)), x - width / 2, x + width / 2).map((p) => post(p, z, y0 - 0.1, y0 + 1, 0.05, 0.05, RAIL)),
];

export function antares(): LandmarkModel {
  const parts: Part[] = [];
  for (let i = 0; i < FLOORS; i++) {
    const s = slab(i), y = levelOf(i), top = y + FLOOR;
    const inner = { x0: s.x0 + 0.6, x1: s.x1 - 0.05, back: s.back + 0.4, front: s.front - 0.6 };
    parts.push(block(s, y, y + 1.6, CONCRETE), block(inner, y + 1.6, top, i % 4 === 2 ? 0x5d7476 : 0x46555d, false));
    const count = Math.round((inner.x1 - inner.x0) / 1.9);
    parts.push(...series(count + 1, inner.x0 + 0.04, inner.x1 - 0.04).map((x) => plate(rect(x, y + 1.6, top, 0.07), inner.front, inner.front + 0.05, 0xa9adaa)));
    // Rain marks, and air conditioners set on the concrete.
    parts.push(...series(4, s.x0 + 1.5, s.x1 - 2).map((x, k) => plate(rect(x + ((i * 5 + k * 3) % 4) * 0.4, y + 0.05, y + 0.6 + ((i + k) % 3) * 0.35, 0.6), s.front, s.front + 0.01, STAIN)));
    if (i % 3 !== 2) {
      const x = s.x0 + 2 + ((i * 7) % 11) * 0.09 * (s.x1 - s.x0 - 3);
      parts.push(box(x, s.front + 0.12, y + 0.7, y + 1.3, 0.85, 0.3, 0xdcdad2, { under: true }), round(x, s.front + 0.2, y + 0.8, y + 1.2, 0.17, 0.17, 0x6a6c6c, 8));
    }
  }
  const { x0, x1, back, front, top } = TOWER;
  const shaft = (x0 + x1) / 2;
  parts.push(
    // Blind wall on the west side of the lower tier, and the tower above it.
    box(12.3, -DEPTH / 2 + 0.1, SUNK, levelOf(LOWER) + 0.9, 0.6, DEPTH + 0.2, PLAIN),
    box(shaft, (back + front) / 2, levelOf(LOWER), top, x1 - x0, front - back, PLAIN),
    ...series(FLOORS - LOWER, LOWER, FLOORS - 1).flatMap((i) => windowPane(shaft + 0.5, levelOf(i) + 1.5, levelOf(i) + 2.3, 0.65, front, { frame: 0xe9e6dc, pane: 0x3a444a, border: 0.1 })),
    // The two ends of the machine room, with a gap between them.
    box(5.6, -11.5, levelOf(FLOORS), top + 0.6, 3.6, 7, CONCRETE), box(7.9, -12, levelOf(FLOORS), top - 0.8, 1, 5, 0x2c3034),
    // Antennas.
    ...([[4, -9, 6.5], [6.6, -9.4, 5], [5.2, -13.5, 8], [8.8, -7, 5.5], [11.8, -7, 4], [10.4, -10.5, 9], [12, -14.6, 5], [8.8, -14.8, 6]] as const).flatMap(([x, z, h], i): Part[] => [
      round(x, z, top - 0.5, top + 0.6 + h, 0.07, 0.05, 0x8f979b, 5), box(x, z, top + h - 1.8, top + h - 0.2, 0.32, 0.2, 0xdcdcd8, { under: true }),
      ...(i % 2 ? [round(x + 0.3, z, top + 1.4, top + 2, 0.4, 0.4, 0xe9e9e4, 9, { under: true })] : series(3, 1.5, h - 2).map((y) => box(x, z, top + y, top + y + 0.06, 0.9, 0.06, 0x8f979b, { under: true }))),
    ]),
  );
  parts.push(
    // Ground floor: lobby on the left, garage in the middle and a shop on the right.
    plate(rect(0, SUNK, BASE, WIDTH), 0, 0.04, 0x5a534c), ...glass(-6.2, 3.3, 8, 6), plate(rect(1.6, 0, 3.2, 4.6), 0.04, 0.06, 0x17191a), ...shutter(6.4, 2.9, 3.2, 0x77827f), plate(rect(10.4, 0, BASE, 4), 0.04, 0.08, PLASTER),
    ...[-11.9, -1.3, 4.3, 11.9].map((x) => box(x, 1.6, SUNK, BASE, 0.7, 1, 0xa49b8d, { solid: 'wall' })),
    // Stone walls, the railed walk to the door, and the bed with a shrub.
    ...stoneWall(-9.8, 3.4, 4.4, 0.7), ...railing(-9.8, 3.4, 4.4, 0.7), ...stoneWall(-2.9, 3.4, 2.6, 0.6), ...stoneWall(10.6, 3.4, 3.6, 0.8),
    box(-2.9, 2.2, SUNK, 0.45, 2.4, 2.1, 0x5e7a3a), ...[-7.4, -4.4].flatMap((x) => [post(x, 3.4, SUNK, 1, 0.06, 0.06, RAIL), post(x, 0.6, SUNK, 1, 0.06, 0.06, RAIL), box(x, 2, 0.95, 1, 0.05, 2.8, RAIL, { under: true })]),
    ...series(14, 0, 13).map((i) => {
      const a = i * 2.4, r = 0.5 + (i % 3) * 0.2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      return sheet([[-2.9 - s * 0.2, 0.45, 2 + c * 0.2], [-2.9 + c, 1.5 + (i % 4) * 0.3, 2 + s], [-2.9 + s * 0.2, 0.45, 2 - c * 0.2]], [0x6f9a3a, 0x86ab48, 0x547c30][i % 3]!);
    }),
  );
  return { parts };
}
