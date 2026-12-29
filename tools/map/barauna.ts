import { hash01 } from './attributes.ts';
import { circle, cm, distance, headingTo, landmark, onWall, strip } from './placing.ts';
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

const PLAZA_RADIUS = 10;
const AVENUE = 7.5;
const CROSSING = 5;
const TRAIL = 3;
const avenue: [XZ, XZ][] = [[at(0, -PLAZA_RADIUS), at(0, -41)], [at(0, PLAZA_RADIUS), at(0, 47.6)]];
const crossings: [XZ, XZ][] = [[at(-PLAZA_RADIUS, 0), west(-6, 5.6)], [at(PLAZA_RADIUS, 0), east(5, 5.8)]];
/** Narrow paths to the corners. */
const corners: [XZ, XZ][] = ([[17.7, -27.2], [-28.2, -38.1], [-49, 41.5], [42.5, 44.3]] as const).map(([u, v]) => {
  const t = PLAZA_RADIUS / Math.hypot(u, v);
  return [at(u * t, v * t), at(u, v)];
});
const forecourt: Ring = [at(7.5, -41.1), at(27, -41.1), at(27.6, -27), at(7.5, -27)];
const garden: Ring = [west(-40, 5.8), east(-40, 6), east(47, 6), west(47, 5.8)];

/** Continues each path under the plaza and the sidewalk, so that no grass shows in between. */
const longer = ([a, b]: [XZ, XZ], width: number): Ring => {
  const l = distance(a, b);
  const step = (p: XZ, s: number): XZ => [p[0] + ((b[0] - a[0]) / l) * s, p[1] + ((b[1] - a[1]) / l) * s];
  return strip(step(a, -1.5), step(b, 1), width);
};

const mosaic = (kind: 'promenade' | 'mosaicWalk', [a, b]: readonly [XZ, XZ], width: number): PlacedPaving => ({
  ring: strip(a, b, width), color: 'stone', mosaic: { kind, x: a[0], z: a[1], heading: headingTo(a, b), half: width / 2 },
});
const kerbs = ([a, b]: readonly [XZ, XZ], width: number): PlacedPaving[] =>
  [-1, 1].map((side) => ({ ring: strip(a, b, 0.26, side * (width / 2 + 0.13)), color: 'white' }));

const prop = (kind: PlacedProp['kind'], [x, z]: XZ, scale = 1, heading = 0): PlacedProp => ({ kind, x, z, scale, heading });

/** Garden beds in the middle of the paths, which leave room to walk on both sides. */
const beds: PlacedLandmark[] = [
  ...[-19, 19, 29, 39].map((v) => landmark('gardenBed', at(0, v), TO_FORUM)),
  landmark('gardenBed', at(-26, -4), facing(-26, -6)),
];

const furniture: PlacedLandmark[] = [
  landmark('newsstand', at(12.8, -29.5), TO_MOTA),
  landmark('hedgeBushes', at(11.5, -24.4), TO_MOTA),
  landmark('busShelter', at(10, -38), TO_MOTA),
  landmark('totem', at(16.4, -38.4), TO_MOTA),
  landmark('hydrant', at(20.4, -39.4), TO_MOTA),
  landmark('taxiStand', at(24, -30.5), FROM_EAST + Math.PI),
  landmark('bikeRack', at(-13, -41.1), TO_MOTA),
  landmark('motorbike', at(-22.5, -40.2), facing(1, 0.3)),
  landmark('motorbike', at(-24, -39.8), facing(1, 0.2)),
  landmark('floodLamp', at(-12.5, -6.5), facing(12.5, 6.5)),
  landmark('flagpoles', at(13.5, -6.5), facing(-1, 0)),
  landmark('parkingSign', west(-16, 4), facing(-0.3, -1)),
  landmark('parkingSign', west(22, 4), facing(-0.3, -1)),
  landmark('parkingSign', east(-12, 4), facing(0.2, 1)),
  landmark('parkingSign', east(20, 4), facing(0.2, 1)),
  landmark('hedgeBushes', at(-20, 44), TO_FORUM),
  landmark('hedgeBushes', at(12, 44.4), TO_FORUM),
  landmark('hedgeBushes', at(20, 45), TO_FORUM),
];

const greatTrees: PlacedLandmark[] = [
  // Tunnel over Rua Frei Baraúna, open at the entrance of the garden.
  ...[-35, -24, -13, 4, 14.5, 25, 35.5].map((v, i) => landmark('rainTree', west(v, 7), i * 1.7)),
  landmark('rainTree', at(25, 16), 2.2),
  landmark('figTree', at(21, 36), 0.4),
  landmark('figTree', at(-20, 35), 2),
];

const palms: PlacedProp[] = [
  ...[-36, -28, -20, -12.5, 14, 22, 30, 38, 46].flatMap((v, i) =>
    [-5.1, 5.1].map((u, side) => prop('palm', at(u, v), 1.45 + ((i * 3 + side) % 4) * 0.08, i + side * 2))),
  ...[-17, -31].flatMap((u) => [-1, 1].map((side) => prop('palm', at(u, u * 0.15 + side * 4.2), 1.4, u))),
  ...[17, 26].flatMap((u) => [-1, 1].map((side) => prop('palm', at(u, u * 0.15 + side * 4.2), 1.4, u))),
  prop('palm', at(-19, -38.4), 1.6),
];

const seats: PlacedProp[] = [
  ...[-33, -15, 14, 24, 34, 43].flatMap((v, i) => [
    prop('bench', at(3.2, v), 1, facing(-1, 0)), prop('bench', at(-3.2, v + 1.5), 1, facing(1, 0)),
    prop('lamp', at(i % 2 ? 4.3 : -4.3, v + 3.6), 1.1),
  ]),
  ...[-14, 14].map((u) => prop('lamp', at(u, 3.6), 1.1)),
  ...[[-20, -5.2], [20, 0.9]].map(([u, v]) => prop('bench', at(u!, v!), 1, TO_FORUM)),
  // Around the obelisk, facing it.
  ...[25, 65, 115, 205, 245, 295, 335].map((a) => {
    const u = Math.cos((a * Math.PI) / 180), v = Math.sin((a * Math.PI) / 180);
    return prop('bench', at(u * 8.8, v * 8.8), 1, facing(-u, -v));
  }),
  prop('bin', at(4.4, -10.5)), prop('bin', at(-4.4, 11)), prop('bin', at(8.4, -32)),
];

/** Distance from a point to a segment. */
function away(p: XZ, a: XZ, b: XZ): number {
  const l = distance(a, b);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l)));
  return distance(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
}

/** Trees of the garden, in the gaps between the paths. The lawns next to the obelisk stay open. */
const grove: PlacedProp[] = [];
for (let row = -5; row <= 6; row++) {
  for (let col = -8; col <= 7; col++) {
    const r = (key: string): number => hash01(`barauna/${row}/${col}/${key}`);
    const u = (col + (row % 2 ? 0.5 : 0)) * 7 + (r('u') - 0.5) * 3;
    const v = row * 7 + (r('v') - 0.5) * 3;
    const p = at(u, v);
    const left = -33.4 - 0.282 * (v + 42.2) + 9, right = 35.2 + 0.206 * (v + 15.6) - 7.5;
    if (u < left || u > right || Math.abs(v) > 41 || Math.hypot(u, v) < 17) continue;
    if (u > 5 && u < 29 && v < -22) continue;
    const wide = [...avenue.map((l) => [l, AVENUE] as const), ...crossings.map((l) => [l, CROSSING] as const), ...corners.map((l) => [l, TRAIL] as const)];
    if (wide.some(([[a, b], width]) => away(p, a, b) < width / 2 + 1.8)) continue;
    if ([...greatTrees, ...furniture].some((l) => distance(p, [l.x, l.z]) < (l.kind === 'figTree' ? 7 : 4.5))) continue;
    if (palms.some((q) => distance(p, [q.x, q.z]) < 3)) continue;
    const kind = r('k');
    if (kind < 0.24) grove.push(prop('palm', p, 0.5 + r('s') * 0.3, r('h') * 6));
    else grove.push(prop(kind > 0.94 ? 'ipeYellow' : 'tree', p, 1.05 + r('s') * 0.7, r('h') * 6));
  }
}

/* Lots around the square. */
const MOTA_FRONT = -49.2;
const motaLot = (from: number, to: number, depth: number): Ring =>
  [at(from, MOTA_FRONT), at(to, MOTA_FRONT), at(to, MOTA_FRONT - depth), at(from, MOTA_FRONT - depth)];
const store: Ring = [at(-11.4, -61), at(1.2, -61), at(1.2, -69), at(-11.4, -69)];
const bazaar: XZ[] = [[-396.6, 257.8], [-399.55, 248.4], [-411.4, 252.1], [-408.45, 261.5]];
const greenHouse: XZ[] = [[-369.41, 342.69], [-366.77, 350.23], [-373.94, 352.74], [-376.58, 345.2]];
/** Corner of the register office where its parking lot starts. */
const registry = { north: [-291.2, 265.82] as XZ, south: [-282.25, 274.29] as XZ, inside: [-276, 262] as XZ };
const beside = (along: number, back: number): XZ =>
  [cm(registry.south[0] + 0.7263 * along + 0.6873 * back), cm(registry.south[1] + 0.6873 * along - 0.7263 * back)];
const registryYard: Ring = [beside(0, -1), beside(17.6, -1), beside(17.6, 19), beside(0, 19)];
const storeYard: Ring = [at(-15, -50), at(1.2, -49), at(1.2, -61), at(-11.8, -61)];
const officeYard: Ring = [at(30.6, -49), at(38.6, -49), at(38.6, -58), at(30.6, -58)];

const fronts: PlacedLandmark[] = [
  // Rua Cesário Mota.
  onWall('convenienceStore', store[0]!, store[1]!, at(-5, -65)),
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

const paving: PlacedPaving[] = [
  { ring: circle(OBELISK, PLAZA_RADIUS, 36), color: 'stone', mosaic: { kind: 'rosette', x: OBELISK[0], z: OBELISK[1], heading: TO_FORUM, half: PLAZA_RADIUS } },
  ...avenue.flatMap((l) => [mosaic('promenade', l, AVENUE), ...kerbs(l, AVENUE)]),
  ...crossings.flatMap((l) => [mosaic('promenade', l, CROSSING), ...kerbs(l, CROSSING)]),
  ...corners.flatMap((l) => kerbs(l, TRAIL)),
  { ring: forecourt, color: 'grey' },
  { ring: storeYard, color: 'grey' },
  mosaic('mosaicWalk', [west(-37, 4.7), west(46, 4.7)], 1.9),
  mosaic('mosaicWalk', [east(-14, 4.75), east(46, 4.75)], 1.9),
  // On the other side of the streets it goes up to the façades.
  mosaic('mosaicWalk', [west(-29, -6.2), west(40, -6.2)], 4.8),
  mosaic('mosaicWalk', [east(13, -5.6), east(43, -5.6)], 3.2),
  { ring: [at(1.2, -48.6), at(30.6, -48.6), at(30.6, -49.3), at(1.2, -49.3)], color: 'grey' },
  // Kerb of Rua Cesário Mota, painted in black and white.
  ...Array.from({ length: 27 }, (_, i): PlacedPaving => ({ ring: strip(at(-24 + i * 1.8, -42.72), at(-23.1 + i * 1.8, -42.72), 0.24), color: 'white' })),
  ...bays(west, 1, -32, 40), ...bays(west, -1, -20, 40), ...bays(east, 1, -8, 40),
];

export const BARAUNA = {
  spawn: {
    // On the promenade, with the obelisk ahead and the car at the kerb behind.
    player: { x: at(0, -38.6)[0], z: at(0, -38.6)[1], heading: TO_FORUM },
    car: { x: at(-3.5, -43.7)[0], z: at(-3.5, -43.7)[1], heading: facing(1, 0) },
  },

  buildings: {
    w1000295676: { look: 'ivory', height: 6.4 },
    w1000295681: { look: 'ochre', height: 7.2 },
    w1000295682: { look: 'depot', height: 6 },
    w1000295683: { look: 'ivory', height: 6.2 },
    w1000295695: { look: 'cream', height: 4 },
  } satisfies Places['buildings'],

  extraBuildings: [
    { id: 'x-store', ring: store, height: 5.2, use: 'public', look: 'store' },
    { id: 'x-blue-flats', ring: motaLot(3.4, 18.4, 14), height: 13.2, use: 'public', look: 'lilac' },
    { id: 'x-grey-shop', ring: motaLot(18.45, 24.55, 14), height: 10, use: 'public', look: 'slate' },
    { id: 'x-slatted-office', ring: motaLot(24.7, 30.1, 12), height: 4.6, use: 'public', look: 'ivory' },
    { id: 'x-bazaar', ring: bazaar, height: 13.6, use: 'public', look: 'cream' },
    { id: 'x-green-house', ring: greenHouse, height: 7.6, use: 'public', look: 'mint' },
  ] satisfies Places['extraBuildings'],

  plazas: [
    circle(OBELISK, PLAZA_RADIUS, 36),
    ...avenue.map((l) => longer(l, AVENUE + 0.5)),
    ...crossings.map((l) => longer(l, CROSSING + 0.5)),
    ...corners.map((l) => longer(l, TRAIL + 0.5)),
    forecourt, registryYard, storeYard, officeYard,
  ],

  designed: [garden, registryYard, storeYard, officeYard],

  landmarks: [landmark('obelisk', OBELISK, TO_MOTA), ...beds, ...furniture, ...greatTrees, ...fronts],

  props: [
    ...palms, ...seats, ...grove,
    // Parking lots of the register office and of the store.
    ...[[3, 9], [5.8, 9], [11.4, 9], [14.2, 9]].map(([s, d]) => prop('parkedCar', beside(s!, d!), 1, headingTo([0, 0], [-0.6873, 0.7263]))),
    ...[[2, 17], [9, 17.6], [16, 16]].map(([s, d], i) => prop('palm', beside(s!, d!), 1.1 + i * 0.1)),
    prop('parkedCar', at(-8, -56.5), 1, TO_FORUM), prop('parkedCar', at(-4.6, -56.8), 1, TO_MOTA), prop('palm', at(-13.6, -52), 1.05),
  ],

  paving,
};
