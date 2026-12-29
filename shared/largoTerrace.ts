/**
 * Raised garden of Largo de São Bento, held by a stone wall. The grid of the
 * terrain is too coarse for it, so the game builds it as a model, and the map
 * pipeline uses the same shape to put trees and benches on top.
 *
 * Coordinates: `t` metres along the street on the east side, from Rua de São
 * Bento to the south, and `o` metres from the middle of it into the square.
 */
export const largoPoint = (t: number, o: number): [x: number, z: number] => [
  Math.round((-171 + 0.6047 * t - 0.7965 * o) * 100) / 100,
  Math.round((187.3 + 0.7965 * t + 0.6047 * o) * 100) / 100,
];

/** Ground from the elevation data, in metres. A test compares it with the map. */
const GROUND = {
  t: [12, 19, 26, 33, 40, 47, 54, 61, 68, 75, 82],
  o: [5, 9, 13, 18, 24, 31],
  heights: [
    [8.95, 9.04, 9.13, 9.20, 9.26, 9.33],
    [8.90, 8.99, 9.08, 9.19, 9.27, 9.34],
    [8.83, 8.93, 9.02, 9.13, 9.27, 9.35],
    [8.74, 8.84, 8.93, 9.04, 9.18, 9.32],
    [8.65, 8.74, 8.83, 8.94, 9.07, 9.23],
    [8.49, 8.63, 8.72, 8.84, 8.97, 9.12],
    [8.30, 8.45, 8.59, 8.72, 8.85, 9.01],
    [8.12, 8.26, 8.40, 8.58, 8.73, 8.82],
    [7.95, 8.09, 8.23, 8.36, 8.51, 8.62],
    [7.78, 7.87, 7.97, 8.09, 8.24, 8.41],
    [7.53, 7.63, 7.72, 7.84, 7.98, 8.14],
  ],
};

/** Foot of the wall, from the north end, along the street, to the south end. */
export const TERRACE_FRONT: readonly (readonly [t: number, o: number])[] = [
  [15.6, 27], [16, 23], [18, 17], [22, 13.5], [28, 10.8], [36, 8.8], [41, 8.6], [46, 8.6], [49, 8.6], [52.8, 8.6], [55, 8.6], [58.5, 8.6], [62, 8.7],
  [66, 9.5], [70, 11.2], [73, 13.5], [76, 17], [78.5, 21], [80, 25], [80.4, 28],
];
/** On this side it meets the ground of the square. */
export const TERRACE_BACK = 31;
/** Paved part between the two gardens, in front of the stairs. */
export const TERRACE_FLOOR = { from: 41, to: 58.5 };
export const TERRACE_STAIRS = { from: 52.8, to: 55 };
/** The model stands here. */
export const TERRACE_ANCHOR = { t: 46, o: 8.6 };

const TOP: readonly (readonly [number, number])[] = [[15, 9.55], [50, 9.6], [56, 9.5], [62, 9.25], [70, 8.85], [77, 8.65], [81, 8.5]];
/** The top slopes down to the square from here on. */
const SLOPE_FROM = 20;
const ABOVE_GROUND = 0.06;

/** Position in a sorted list: index of the piece and the share of it. */
function locate(list: readonly number[], v: number): [i: number, share: number] {
  let i = 0;
  while (i < list.length - 2 && list[i + 1]! < v) i++;
  return [i, Math.min(1, Math.max(0, (v - list[i]!) / (list[i + 1]! - list[i]!)))];
}

const between = (line: readonly (readonly [number, number])[], v: number): number => {
  const [i, s] = locate(line.map((p) => p[0]), v);
  return line[i]![1] + (line[i + 1]![1] - line[i]![1]) * s;
};

export function terraceGround(t: number, o: number): number {
  const [i, s] = locate(GROUND.t, t);
  const [j, r] = locate(GROUND.o, o);
  const row = (k: number): number => GROUND.heights[k]![j]! + (GROUND.heights[k]![j + 1]! - GROUND.heights[k]![j]!) * r;
  return row(i) + (row(i + 1) - row(i)) * s;
}

export const terraceFront = (t: number): number => between(TERRACE_FRONT, t);

/** Height of the top. */
export function terraceLevel(t: number, o: number): number {
  const back = terraceGround(t, TERRACE_BACK) + ABOVE_GROUND;
  const s = Math.min(1, Math.max(0, (o - SLOPE_FROM) / (TERRACE_BACK - SLOPE_FROM)));
  const top = between(TOP, t);
  return Math.max(top + (back - top) * s, terraceGround(t, o) + ABOVE_GROUND);
}

/** How far the top is above the ground, for the things that stand on it. */
export function terraceLift(t: number, o: number): number {
  const inside = t >= TERRACE_FRONT[0]![0] && t <= TERRACE_FRONT.at(-1)![0] && o >= terraceFront(t) && o <= TERRACE_BACK;
  return inside ? Math.round((terraceLevel(t, o) - terraceGround(t, o)) * 100) / 100 : 0;
}
