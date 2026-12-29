import { hash01 } from './attributes.ts';
import { circle, cm, distance, headingTo, landmark, lying, mid, onWall, strip, walls } from './placing.ts';
import type { PlacedLandmark, PlacedPaving, Places, Ring, XZ } from './placing.ts';
import type { PlacedProp } from './props.ts';

/*
 * Praça Frei Baraúna, where the game starts. Everything is measured from the
 * obelisk: `u` runs along Rua Cesário Mota, towards the bar, and `v` from that
 * street to the Fórum. The layout follows aerial and street level photos.
 */
const OBELISK: XZ = [-338, 283];
const U: XZ = [0.8192, -0.5736];
const V: XZ = [0.5736, 0.8192];
const at = (u: number, v: number): XZ => [cm(OBELISK[0] + U[0] * u + V[0] * v), cm(OBELISK[1] + U[1] * u + V[1] * v)];
/** Heading of an object that faces a direction of the square. */
const facing = (u: number, v: number): number => headingTo([0, 0], [U[0] * u + V[0] * v, U[1] * u + V[1] * v]);

const TO_FORUM = facing(0, 1);
const TO_MOTA = facing(0, -1);

/** Points beside the two streets at the sides, `off` metres from their centre towards the garden. */
const west = (v: number, off: number): XZ => at(-33.4 - 0.282 * (v + 42.2) + off * 1.039, v);
const east = (v: number, off: number): XZ => at(35.2 + 0.206 * (v + 15.6) - off * 1.021, v);
/** Direction from the street at the bar to the garden. */
const FROM_EAST = facing(-1, 0.206);

const PLAZA_RADIUS = 8;
const AVENUE = 10;
const WEST_PATH = 7;
const EAST_PATH = 7;
/** Distance from the obelisk at which a path of this width meets the edge of the plaza. */
const meets = (width: number): number => Math.sqrt(PLAZA_RADIUS ** 2 - (width / 2) ** 2);
type Path = readonly [from: XZ, to: XZ, width: number];
/** One promenade from street to street, crossed by the way in from Rua Frei Baraúna. */
const paths: Path[] = [
  [at(0, -meets(AVENUE)), at(0, -40.1), AVENUE],
  [at(0, meets(AVENUE)), at(0, 47.6), AVENUE],
  [at(-meets(WEST_PATH), 0), west(-3, 5.6), WEST_PATH],
  [at(meets(EAST_PATH), 0), east(3, 5.8), EAST_PATH],
];
const forecourt: Ring = [at(7.5, -40), at(21.8, -39.8), at(24.4, -39.1), at(26.3, -37.4), at(27.2, -35), at(27.6, -27), at(7.5, -27)];
const garden: Ring = [west(-40, 5.8), east(-40, 6), east(47, 6), west(47, 5.8)];

/** Continues each path under the plaza and the sidewalk, so that no grass shows in between. */
const longer = ([a, b, width]: Path): Ring => {
  const l = distance(a, b);
  const step = (p: XZ, s: number): XZ => [p[0] + ((b[0] - a[0]) / l) * s, p[1] + ((b[1] - a[1]) / l) * s];
  return strip(step(a, -1.5), step(b, 1), width + 0.5);
};

export const mosaic = (kind: 'promenade' | 'loops' | 'mosaicWalk', [a, b, width]: Path): PlacedPaving => ({
  ring: strip(a, b, width), color: 'stone', mosaic: { kind, x: a[0], z: a[1], heading: headingTo(a, b), half: width / 2 },
});
const kerbs = ([a, b, width]: Path): PlacedPaving[] =>
  [-1, 1].map((side) => ({ ring: strip(a, b, 0.26, side * (width / 2 + 0.13)), color: 'white', garden: true }));

const prop = (kind: PlacedProp['kind'], [x, z]: XZ, scale = 1, heading = 0): PlacedProp => ({ kind, x, z, scale, heading });

/** Garden beds in the middle of the paths, which leave room to walk on both sides. */
const beds: PlacedLandmark[] = [
  lying(landmark('gardenBed', at(0, -23.6), TO_FORUM), 1.3, 11.1),
  lying(landmark('gardenBed', at(0, 23.6), TO_MOTA), 1.3, 11.1),
  lying(landmark('grassIsland', at(-20.5, -1.3), facing(-31, -3)), 0.95, 7.45),
  lying(landmark('pathBed', at(22.5, 1.8), facing(-1, -0.115)), 0.85, 4.85),
];

const furniture: PlacedLandmark[] = [
  landmark('newsstand', at(12.8, -29.5), TO_MOTA),
  landmark('hedgeBushes', at(11.5, -24.4), TO_MOTA),
  landmark('busShelter', at(10, -38), TO_MOTA),
  landmark('totem', at(16.4, -38.4), TO_MOTA),
  landmark('totem', at(-20.8, -38.2), TO_MOTA),
  landmark('meterPole', at(13.4, -37.8), TO_MOTA),
  landmark('hedgeBushes', at(17.6, -25.4), TO_MOTA),
  landmark('hedgeBushes', at(23.2, -25.8), TO_MOTA),
  landmark('hydrant', at(20.4, -39.4), TO_MOTA),
  landmark('taxiStand', at(24, -30.5), FROM_EAST + Math.PI),
  ...([[-17, 5.2], [17, 20], [-17, 27], [18, -16], [-15, -21]] as const).map(([u, v]) => landmark('floodLamp', at(u, v), TO_MOTA)),
  landmark('flagpoles', at(10.6, -12.5), facing(-1, 0)),
  landmark('parkingSign', west(-16, 4), facing(-0.3, -1)),
  landmark('parkingSign', west(22, 4), facing(-0.3, -1)),
  landmark('parkingSign', east(-12, 4), facing(0.2, 1)),
  landmark('parkingSign', east(20, 4), facing(0.2, 1)),
  landmark('hedgeBushes', at(-20, 44), TO_FORUM),
  landmark('hedgeBushes', at(12, 44.4), TO_FORUM),
  landmark('hedgeBushes', at(20, 45), TO_FORUM),
];

/** The two trees at the corner of the bar, which grow out of the pavement. */
const cornerTrees: XZ[] = [at(24.6, -36.8), at(21.2, -33.6)];

const greatTrees: PlacedLandmark[] = [
  ...cornerTrees.flatMap((p, i) => [landmark('rainTree', p, 1.1 + i * 2.3), lying(landmark('treePit', p, i), 2, 2)]),
  // Tunnel over Rua Frei Baraúna, open at the entrance of the garden.
  ...[-35, -24, -13, 4, 14.5, 25, 35.5].map((v, i) => landmark('rainTree', west(v, 7), i * 1.7)),
  landmark('rainTree', at(25, 16), 2.2),
  landmark('rainTree', at(18, -7.5), 0.8),
  landmark('figTree', at(21, 36), 0.4),
  landmark('figTree', at(-20, 35), 2),
];

const palms: PlacedProp[] = [
  ...[-37, -29, -21.5, -14, 12, 19, 27, 35, 43].flatMap((v, i) =>
    [-6.7, 6.7].map((u, side) => prop('palm', at(u, v + side * 1.5), 1.45 + ((i * 3 + side) % 4) * 0.1, i + side * 2))),
  prop('palm', at(-19, -38.4), 1.6), prop('palm', at(-8.2, -38.6), 1.7),
  // Fan palms next to the way in from Rua Frei Baraúna.
  ...([[-10.5, 6.4], [-13.4, 8.6], [-10.8, 11], [-15.6, 12]] as const).map(([u, v], i) => prop('palm', at(u, v), 0.75 + (i % 3) * 0.1, i)),
];

const seats: PlacedProp[] = [
  ...[-33, -18, 17, 29, 41].flatMap((v) => [prop('bench', at(4.7, v), 1, facing(-1, 0)), prop('bench', at(-4.7, v + 3), 1, facing(1, 0))]),
  prop('bench', at(-22, 3.2), 1, TO_MOTA), prop('bench', at(20, -1.4), 1, TO_FORUM),
  prop('bin', at(5.6, -9.4)), prop('bin', at(-5.6, 9.4)), prop('bin', at(8.4, -32)), prop('bin', at(26.4, -31.6)),
];

/** Distance from a point to a segment. */
function away(p: XZ, a: XZ, b: XZ): number {
  const l = distance(a, b);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l)));
  return distance(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}

/** Trees of the garden, which close over everything but the promenade. */
const grove: PlacedProp[] = [];
for (let row = -5; row <= 6; row++) {
  for (let col = -8; col <= 7; col++) {
    const r = (key: string): number => hash01(`barauna/${row}/${col}/${key}`);
    const u = (col + (row % 2 ? 0.5 : 0)) * 7 + (r('u') - 0.5) * 3;
    const v = row * 7 + (r('v') - 0.5) * 3;
    const p = at(u, v);
    const left = -33.4 - 0.282 * (v + 42.2) + 9, right = 35.2 + 0.206 * (v + 15.6) - 7.5;
    if (u < left || u > right || Math.abs(v) > 41 || Math.hypot(u, v) < 13) continue;
    if (u > 5 && u < 29 && v < -22) continue;
    if (paths.some(([a, b, width]) => away(p, a, b) < width / 2 + 1.8)) continue;
    if ([...greatTrees, ...furniture].some((l) => distance(p, [l.x, l.z]) < (l.kind === 'figTree' ? 7 : 4.5))) continue;
    if (palms.some((q) => distance(p, [q.x, q.z]) < 3)) continue;
    const kind = r('k');
    if (kind < 0.24) grove.push(prop('palm', p, 0.5 + r('s') * 0.3, r('h') * 6));
    else grove.push(prop(kind > 0.94 ? 'ipeYellow' : 'tree', p, 1.05 + r('s') * 0.7, r('h') * 6));
  }
}

/* Lots around the square. */
const MOTA_FRONT = -51.4;
const motaLot = (from: number, to: number, depth: number): Ring =>
  [at(from, MOTA_FRONT), at(to, MOTA_FRONT), at(to, MOTA_FRONT - depth), at(from, MOTA_FRONT - depth)];
/** Convenience store at the corner: `x` runs along its short front, and `z` from it to the parking lot. */
const inStore = (x: number, z: number): XZ => [cm(-377.55 + 0.955 * x + 0.297 * z), cm(242.7 - 0.297 * x + 0.955 * z)];
const store: Ring = [inStore(-5.1, 0), inStore(5.1, 0), inStore(5.1, -24.5), inStore(-5.1, -24.5)];
const bazaar: XZ[] = [[-396.6, 257.8], [-399.55, 248.4], [-411.4, 252.1], [-408.45, 261.5]];
const greenHouse: XZ[] = [[-369.41, 342.69], [-366.77, 350.23], [-373.94, 352.74], [-376.58, 345.2]];
/** Corner of the register office where its parking lot starts. */
const registry = { north: [-291.2, 265.82] as XZ, south: [-282.25, 274.29] as XZ, inside: [-276, 262] as XZ };
const beside = (along: number, back: number): XZ =>
  [cm(registry.south[0] + 0.7263 * along + 0.6873 * back), cm(registry.south[1] + 0.6873 * along - 0.7263 * back)];
/** Walls of its yard, at the back and on the side of the garden. */
const REGISTRY_WALL: XZ[] = [beside(0, 19), beside(17.6, 19), beside(17.6, 0)];
const registryYard: Ring = [beside(0, -1), beside(17.6, -1), beside(17.6, 19), beside(0, 19)];
const storeYard: Ring = [inStore(-5.1, 0), inStore(5.1, 0), inStore(5, -2.6), inStore(7.5, 1.9), at(-2.4, -50.2), at(-15.6, -50.4), inStore(-5.7, 2.4)];
/** Reaches under the sidewalks and the neighbours, so that no earth shows. */
const storeGround: Ring = [inStore(-7.6, -24.5), inStore(5.5, -24.5), at(3.6, -58), at(3.6, -49.8), at(-17, -49.6), inStore(-7.6, 5)];
const officeYard: Ring = [at(30.6, -50), at(38.6, -50), at(38.6, -58), at(30.6, -58)];

const fronts: PlacedLandmark[] = [
  // Rua Cesário Mota.
  onWall('convenienceStore', store[0]!, store[1]!, inStore(0, -5)),
  landmark('paintedGate', at(0.2, MOTA_FRONT), TO_FORUM),
  landmark('blueFlats', at(10.9, MOTA_FRONT), TO_FORUM),
  landmark('greyShop', at(21.5, MOTA_FRONT), TO_FORUM),
  landmark('slattedOffice', at(27.4, MOTA_FRONT), TO_FORUM),
  landmark('slattedFence', at(34.6, MOTA_FRONT), TO_FORUM),
  onWall('cornerBazaar', bazaar[0]!, bazaar[1]!, bazaar[2]!),
  // Rua Frei Baraúna.
  onWall('ivyHouse', [-388.82, 289.64], [-393.89, 276.01], [-397, 285]),
  onWall('yellowBalcony', [-383.55, 305.32], [-386.31, 297.96], [-395, 304]),
  onWall('beigeDepot', [-380.62, 316.12], [-384.36, 308.07], [-395, 317]),
  onWall('tealGarage', [-374.72, 334.63], [-379.92, 320.34], [-390, 332]),
  onWall('creamHouse', [-369.79, 342.27], [-372.8, 336.27], [-380, 340]),
  onWall('greenHouse', greenHouse[0]!, greenHouse[1]!, greenHouse[2]!),
  // Register office.
  onWall('registryFront', registry.north, registry.south, registry.inside),
  landmark('registryGate', beside(9.1, 0), headingTo([0, 0], [-0.6873, 0.7263])),
];

const baySpots = (side: typeof west, from: number, to: number): XZ[] => {
  const spots: XZ[] = [];
  for (let v = from; v <= to; v += 5.4) spots.push(side(v, 0));
  return spots;
};
/** Marks between the parking spaces: a line across, closed by a short one along the street. */
const bays = (side: typeof west, sign: number, from: number, to: number): PlacedPaving[] =>
  baySpots(side, from, to).flatMap((_, i) => {
    const v = from + i * 5.4;
    return [
      { ring: strip(side(v, sign * 1.35), side(v, sign * 3.35), 0.1), color: 'white' as const, onRoad: true as const },
      { ring: strip(side(v - 0.5, sign * 1.35), side(v + 0.5, sign * 1.35), 0.1), color: 'white' as const, onRoad: true as const },
    ];
  });

/** On the edge of the sidewalk of Rua Cesário Mota, which is slightly turned. */
const onKerb = (u: number, off = 0): XZ => at(u, -40.07 + 0.0135 * u - off);

const paving: PlacedPaving[] = [
  { ring: circle(OBELISK, PLAZA_RADIUS, 36), color: 'stone', mosaic: { kind: 'rosette', x: OBELISK[0], z: OBELISK[1], heading: TO_FORUM, half: PLAZA_RADIUS } },
  // The way in from the bar has the drawing of the sidewalks.
  ...paths.flatMap((p, i) => [mosaic(i === 3 ? 'loops' : 'promenade', p), ...kerbs(p)]),
  // Kerb of the plaza, open where the paths arrive.
  ...Array.from({ length: 48 }, (_, i): XZ[] => [i, i + 1].map((k) => {
    const a = (k / 48) * Math.PI * 2, r = PLAZA_RADIUS + 0.13;
    return at(Math.cos(a) * r, Math.sin(a) * r);
  })).filter(([a, b]) => paths.every(([from, to, width]) => away(mid(a!, b!), from, to) > width / 2))
    .map(([a, b]): PlacedPaving => ({ ring: strip(a!, b!, 0.26), color: 'white' })),
  { ring: forecourt, color: 'grey' },
  { ring: storeYard, color: 'asphalt' },
  { ring: [inStore(-5.7, 2.4), at(-15.6, -50.4), at(-17, -49.6), inStore(-7.6, 5), inStore(-7.6, 0), inStore(-6.7, 0)], color: 'beige' },
  // Parking spaces of the store, and the sidewalk beside its long side.
  ...[-3.9, -1, 1.9, 4.8].map((x): PlacedPaving => ({ ring: strip(inStore(x, 1.7), inStore(x + 0.9, 5.6), 0.1), color: 'yellow' })),
  mosaic('mosaicWalk', [[-390.55, 229], [-385.5, 245.4], 2.3]),
  { ring: registryYard, color: 'grey' },
  mosaic('mosaicWalk', [west(-37, 4.7), west(46, 4.7), 1.9]),
  mosaic('loops', [east(-14, 4.75), east(46, 4.75), 1.9]),
  // On the other side of the streets it goes up to the façades.
  mosaic('mosaicWalk', [west(-29, -6.2), west(40, -6.2), 4.8]),
  mosaic('mosaicWalk', [east(13, -5.6), east(43, -5.6), 3.2]),
  { ring: [at(1.2, -50), at(30.6, -49.6), at(30.6, -51.5), at(1.2, -51.5)], color: 'grey' },
  // Kerb of Rua Cesário Mota, painted in black and white.
  ...Array.from({ length: 26 }, (_, i): PlacedPaving => ({ ring: strip(onKerb(-24 + i * 1.8), onKerb(-23.1 + i * 1.8), 0.24), color: 'white' })),
  { ring: strip(onKerb(-22, 0.4), onKerb(18, 0.4), 0.14), color: 'yellow', onRoad: true },
  ...bays(west, 1, -32, 40), ...bays(west, -1, -20, 40), ...bays(east, 1, -8, 40),
];

/** Middle of the promenade, from the obelisk to the Fórum. */
export const CROSSING_AXIS: readonly [XZ, XZ] = [OBELISK, at(0, 47.6)];
export const REGISTRY_YARD: readonly XZ[] = [registry.south, ...REGISTRY_WALL];

const START = at(-3.9, -38.6);

export const BARAUNA = {
  // The square has its own signs and marks.
  // Rua Cesário Mota has a lane for the buses beside the square.
  streets: { w265346281: { bays: false }, w265346283: { bays: false }, w1087576038: { lanes: 3 }, w274710507: { lanes: 3 } } satisfies Places['streets'],

  spawn: {
    // On one side of the promenade, with the obelisk ahead. The car is at the kerb, out of the way of the camera.
    player: { x: START[0], z: START[1], heading: headingTo(START, OBELISK) },
    car: { x: at(1.8, -41.7)[0], z: at(1.8, -41.7)[1], heading: facing(1, 0) },
  },

  buildings: {
    w1000295676: { look: 'ivory', height: 6.4 },
    w1000295681: { look: 'ochre', height: 7.2 },
    w1000295682: { look: 'depot', height: 6 },
    w1000295683: { look: 'ivory', height: 6.2 },
    w1000295695: { look: 'cream', height: 4 },
  } satisfies Places['buildings'],

  extraBuildings: [
    { id: 'x-store', floorAt: inStore(0, 1), ring: store, height: 6.9, use: 'public', look: 'store' },
    { id: 'x-blue-flats', ring: motaLot(3.4, 18.4, 14), height: 13.2, use: 'public', look: 'lilac' },
    { id: 'x-grey-shop', ring: motaLot(18.45, 24.55, 14), height: 10, use: 'public', look: 'slate' },
    { id: 'x-slatted-office', ring: motaLot(24.7, 30.1, 12), height: 4.6, use: 'public', look: 'ivory' },
    { id: 'x-bazaar', ring: bazaar, height: 13.6, use: 'public', look: 'cream' },
    ...walls('x-slatted-end', [at(30, MOTA_FRONT - 0.15), at(30.75, MOTA_FRONT - 0.15)], 2.4, 'greyBlock'),
    ...walls('x-registry-wall', REGISTRY_WALL, 2.4, 'slate'),
    { id: 'x-green-house', ring: greenHouse, height: 7.6, use: 'public', look: 'mint' },
  ] satisfies Places['extraBuildings'],

  plazas: [
    circle(OBELISK, PLAZA_RADIUS, 36),
    ...paths.map(longer),
    forecourt, registryYard, storeGround, officeYard,
  ],

  designed: [garden, registryYard, storeGround, officeYard],

  landmarks: [landmark('obelisk', OBELISK, TO_MOTA), ...beds, ...furniture, ...greatTrees, ...fronts],

  props: [
    ...palms, ...seats, ...grove,
    // Parking lots of the register office and of the store.
    ...[[2, 17], [9, 17.6], [15.6, 16]].map(([s, d], i) => prop('palm', beside(s!, d!), 1.1 + i * 0.1)),
    prop('palm', inStore(-6, -5.4), 1), prop('sibipiruna', [-379.7, 250.4], 1.25),
  ],

  paving,
};
