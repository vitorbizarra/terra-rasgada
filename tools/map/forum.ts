import { hash01 } from './attributes.ts';
import { circle, distance, headingTo, landmark, onWall, strip } from './placing.ts';
import type { PlacedLandmark, PlacedPaving, Places, Ring, XZ } from './placing.ts';
import type { PlacedProp } from './props.ts';

/*
 * Garden around the Fórum Velho: bare earth under great trees, and three ways in, from the
 * corner of Praça Frei Baraúna, from Rua Doutor Arthur Martins and from Rua Voluntários de
 * Sorocaba. It follows street photos of 2025; the measures are approximate.
 */

/** Ends of the front. The outline of the building includes the portico, which here is open. */
export const FORUM = { west: [-317.07, 341.66] as XZ, north: [-293.09, 324.84] as XZ, inside: [-300, 340] as XZ };

/** `a` runs along the front from the west end, and `b` from the front to the back. */
const F = (a: number, b: number): XZ => [Math.round((-317.07 + 0.8187 * a + 0.5742 * b) * 100) / 100, Math.round((341.66 - 0.5742 * a + 0.8187 * b) * 100) / 100];
const rect = (a0: number, a1: number, b0: number, b1: number): Ring => [F(a0, b0), F(a1, b0), F(a1, b1), F(a0, b1)];
const TO_BUILDING = headingTo(F(0, 1), F(0, 0));
const AWAY = TO_BUILDING + Math.PI;

type Path = readonly [from: XZ, to: XZ, width: number];
/** The way in from the corner of the square bends before it reaches the building. */
const BEND: XZ = [-263, 339.4];
const east: Path[] = [[[-231, 336.4], BEND, 3.6], [BEND, F(32, 9), 3.6]];
const south: Path = [[-282.6, 373.6], F(4, 19.5), 3];
/** Opens towards the building, from Rua Voluntários de Sorocaba. */
const mouth: Ring = [F(-9, 16.5), F(2, 21), [-309.7, 377.6], [-314.6, 377.6]];
const pavement: Ring[] = [
  rect(-9, 33.6, -4.93, 0), rect(-9, 0.5, 0, 17), rect(29, 33.6, 0, 21), rect(-9, 33.6, 14, 21), mouth, circle(BEND, 2.6),
  ...[...east, south].map(([a, b, width]) => strip(a, b, width)),
];

const KERB = 0.2;
const kerb = (a: XZ, b: XZ, side = 0): PlacedPaving => ({ ring: strip(a, b, KERB, side), color: 'white' });
const kerbs: PlacedPaving[] = [
  // The left side goes around the bend on the outside.
  kerb([-235.5, 336.86], [-261.6, 339.26], -1.9), kerb([-237, 337], [-261.8, 339.28], 1.9),
  kerb([-265.4, 338.4], F(33.8, 8.4), -1.9), kerb([-265.4, 338.4], F(33.8, 9.6), 1.9),
  kerb([-285.2, 371.2], F(4.4, 21.2), 1.6), kerb([-285.2, 371.2], F(4.4, 21.2), -1.6),
  kerb(F(-9.1, -4.9), F(-9.1, 16.5)), kerb(F(-9.1, 16.5), [-314.7, 376]), kerb(F(2.1, 21.1), [-309.6, 376]),
  kerb(F(6.2, 21.1), F(33.7, 21.1)), kerb(F(33.7, 21), F(33.7, 13.2)), kerb(F(33.7, 4.8), F(33.7, -4.9)),
  // Gutter beside the building.
  kerb(F(-1.4, -1), F(-1.4, 17)),
];

const greatTrees: XZ[] = [
  // At the corner of the square, and along Praça Frei Baraúna.
  [-239.8, 334], [-241.5, 342.4], [-249.5, 323.5], [-257.5, 316.5], [-266, 309],
  // Rua Doutor Arthur Martins, and Rua Voluntários de Sorocaba.
  [-257, 349.5], [-272, 358.8], [-279.6, 364.6], [-289.5, 370], [-303, 369.5], [-317.4, 369.5], [-326.5, 372.4], [-338, 371.5],
];
const FIG: XZ = [-326.7, 353.8];
const tufts: XZ[] = [
  [-266.8, 343.2], [-268.2, 344.6], [-277, 362.2], [-275, 360.6], [-269, 356.4], [-266, 354.2], [-331, 347.6], [-332.6, 349.6], [-284, 346.5],
  F(12, 23), F(17, 23), F(23, 23), F(36, -2), F(36, 17),
];
const lift = (l: PlacedLandmark, by: number): PlacedLandmark => ({ ...l, lift: by });
/** Outline of the walls. The floor is level, and the ground is not. */
const W = { back: [-308.34, 352.96] as XZ, stairsWest: [-299.13, 346.61] as XZ, stairsEast: [-294.57, 343.73] as XZ, east: [-283.57, 336.78] as XZ };

const landmarks: PlacedLandmark[] = [
  onWall('forumRoof', FORUM.west, FORUM.north, FORUM.inside),
  lift(onWall('forumSide', W.back, FORUM.west, FORUM.inside), 0.3), lift(onWall('forumSide', W.east, FORUM.north, FORUM.inside), 0.17),
  lift(onWall('forumBack', W.back, W.stairsWest, FORUM.inside), 0.43), lift(onWall('forumBack', W.stairsEast, W.east, FORUM.inside), 0.38),
  ...greatTrees.map((p, i) => landmark('rainTree', p, i * 1.9)),
  landmark('grassBed', greatTrees[0]!, 0),
  landmark('figTree', FIG, 1.1),
  ...tufts.map((p, i) => landmark('grassTuft', p, i * 1.3)),
  landmark('skirtPalm', [-267.6, 343.8], 0.6), landmark('skirtPalm', [-285.6, 348.6], 2), landmark('skirtPalm', [-281, 345.6], 3.4),
  landmark('brickBox', [-291.5, 374.4], 0.07),
  landmark('floodLamp', [-271.4, 340.6], AWAY), landmark('floodLamp', F(20, 22.5), AWAY),
  landmark('parkingSign', [-238.6, 329.4], headingTo([0, 0], [1, 0.3])), landmark('parkingSign', [-238.4, 341.6], headingTo([0, 0], [1, 0])),
  landmark('parkingSign', [-275.4, 365.6], headingTo([0, 0], [0.5, 0.85])), landmark('parkingSign', [-320.5, 376.6], headingTo([0, 0], [0.1, 1])),
  // The sign at the corner of Rua Rosália Speers.
  landmark('turnSign', [-283.6, 300.6], headingTo([-283.6, 300.6], [-276.9, 293.8])),
];

/** Distance from a point to a segment. */
function away(p: XZ, [a, b]: Path): number {
  const l = distance(a, b);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l)));
  return distance(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}

/** Slender trees and shrubs between the great ones. */
const grove: PlacedProp[] = [];
for (let row = 0; row < 11; row++) {
  for (let col = 0; col < 18; col++) {
    const r = (key: string): number => hash01(`forum/${row}/${col}/${key}`);
    const p: XZ = [-346 + col * 6.6 + (r('x') - 0.5) * 4, 303 + row * 6.6 + (r('z') - 0.5) * 4];
    const [x, z] = p;
    // Inside the sidewalks of the four streets.
    if (z > 373 || z > 350.2 + (-253 - x) * 0.623 || z < 317.4 + (x + 253.8) * 0.88 || z < 306 - (x + 270) * 0.67) continue;
    const a = (x + 317.07) * 0.8187 - (z - 341.66) * 0.5742, b = (x + 317.07) * 0.5742 + (z - 341.66) * 0.8187;
    if ((a > -11 && a < 35.6 && b > -7 && b < 23) || (x > -317 && x < -303 && z > 355)) continue;
    if ([...east, south].some((path) => away(p, path) < path[2] / 2 + 1.4)) continue;
    if (landmarks.some((l) => distance(p, [l.x, l.z]) < (l.kind === 'figTree' ? 6 : l.kind === 'rainTree' ? 3.6 : 1.8))) continue;
    const kind = r('k');
    if (kind < 0.72) grove.push({ kind: kind < 0.12 ? 'palm' : kind < 0.16 ? 'ipePink' : 'tree', x, z, scale: 0.55 + r('s') * 0.6, heading: r('h') * 6 });
  }
}

/** Rua Rosália Speers, in front of the building. The way in the data has no width: it is measured on the photos. */
const SPEERS: { id: string; west: XZ; east: XZ; width: number } = { id: 'w265346282', west: [-358.51, 356.28], east: [-272.29, 298.43], width: 7 };
const along = (t: number): XZ => {
  const l = distance(SPEERS.west, SPEERS.east);
  return [SPEERS.west[0] + ((SPEERS.east[0] - SPEERS.west[0]) * t) / l, SPEERS.west[1] + ((SPEERS.east[1] - SPEERS.west[1]) * t) / l];
};
/** `t` runs from the west, and `side` is positive towards the building. */
const onStreet = (t0: number, t1: number, width: number, side: number, color: PlacedPaving['color']): PlacedPaving => ({ ring: strip(along(t0), along(t1), width, side), color, onRoad: true });
const PARKING = 1.4;
/** The raised crossing continues the promenade of Praça Frei Baraúna, up to the middle of the stairs. */
export const CROSSING = 58.8;
const street: PlacedPaving[] = [
  ...[-1, 1].flatMap((side) => [
    // Blue line of the paid parking, with white dashes beside it.
    onStreet(12, CROSSING - 4.5, 0.1, side * PARKING, 'blue'), onStreet(CROSSING + 4.5, 96, 0.1, side * PARKING, 'blue'),
    ...Array.from({ length: 17 }, (_, i) => 13 + i * 5).filter((t) => Math.abs(t + 1 - CROSSING) > 5.5).map((t) => onStreet(t, t + 1.8, 0.1, side * (PARKING - 0.22), 'white')),
  ]),
  onStreet(CROSSING - 2, CROSSING + 2, 6.8, 0, 'red'),
  ...[-2.7, -1.62, -0.54, 0.54, 1.62, 2.7].map((side) => onStreet(CROSSING - 1.7, CROSSING + 1.7, 0.5, side, 'white')),
  ...[-3, 3].map((t) => onStreet(CROSSING + t - 0.12, CROSSING + t + 0.12, 6.8, 0, 'white')),
];
/** Sidewalks of Portuguese pavement, with a kerb towards the gardens. */
const walk = (t0: number, t1: number, width: number, side: number): PlacedPaving => {
  const ring = strip(along(t0), along(t1), width, side), [from] = strip(along(t0), along(t1), 0, side) as [XZ, ...XZ[]];
  return { ring, color: 'stone', mosaic: { kind: 'loops', x: from[0], z: from[1], heading: headingTo(SPEERS.west, SPEERS.east), half: width / 2 } };
};
const EDGE = SPEERS.width / 2;
const sidewalks: PlacedPaving[] = [
  walk(8, 97, 2.2, -EDGE - 1.1), walk(8, 97, 2.4, EDGE + 1.2),
  { ring: strip(along(8), along(97), KERB, -EDGE - 2.3), color: 'white' },
  ...([[8, 33.4], [76.4, 97]] as const).map(([t0, t1]): PlacedPaving => ({ ring: strip(along(t0), along(t1), KERB, EDGE + 2.5), color: 'white' })),
];

const garden: Ring = [[-222, 337], [-281, 376], [-284, 384], [-358, 379], [-358, 356], [-270, 297]];
const stones = (ring: Ring): PlacedPaving => ({ ring, color: 'stone', mosaic: { kind: 'promenade', x: F(0, 0)[0], z: F(0, 0)[1], heading: TO_BUILDING, half: 200 } });
const sidewalk = (a: XZ, b: XZ, side: number): PlacedPaving =>
  ({ ring: strip(a, b, 1.9, side), color: 'stone', mosaic: { kind: 'loops', x: strip(a, b, 0, side)[0]![0], z: strip(a, b, 0, side)[0]![1], heading: headingTo(a, b), half: 0.95 } });

export const FORUM_BACK = {
  streets: { [SPEERS.id]: { width: SPEERS.width, lanes: 1, bays: false } },
  plazas: pavement,
  bare: [garden],
  designed: [garden],
  landmarks,
  props: [
    ...([[9, 20.2], [16, 20.2], [25, 20.2]] as const).map(([a, b]): PlacedProp => ({ kind: 'bench', x: F(a, b)[0], z: F(a, b)[1], heading: AWAY })),
    ...([[-2.2, -2], [-7.8, 14], [12.5, 20.2], [32.8, 18.5]] as const).map(([a, b]): PlacedProp => ({ kind: 'twinLamp', x: F(a, b)[0], z: F(a, b)[1], heading: TO_BUILDING })),
    { kind: 'bin', x: F(21, 20.3)[0], z: F(21, 20.3)[1] }, { kind: 'bin', x: -245, z: 340.6 },
    ...grove,
  ] satisfies PlacedProp[],
  paving: [
    ...pavement.map(stones), ...kerbs, ...sidewalks, ...street,
    sidewalk([-233, 343.93], [-268, 365.74], 4.7), sidewalk([-292, 383.47], [-348, 379.46], 4.7),
  ],
} satisfies Partial<Places>;
