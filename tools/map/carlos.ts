import { headingTo, landmark, mid, onWall, strip } from './placing.ts';
import type { PlacedLandmark, PlacedPaving, Places, Ring, XZ } from './placing.ts';
import type { PlacedProp } from './props.ts';

/*
 * Praça Carlos de Campos: the triangle between Rua Miranda Azevedo and Rua Cesário Mota,
 * with parking spaces along the lane on its east side. It follows street level images of
 * 2024 and 2025; the measures and the position of each tree are approximate.
 */

/** Distances from the bend of the lane: `s` along it to the south, `d` to its east side. */
const C = (s: number, d: number): XZ => [
  Math.round((-262.6 + 0.638 * s + 0.77 * d) * 100) / 100,
  Math.round((105.7 + 0.77 * s - 0.638 * d) * 100) / 100,
];
const TO_LANE = headingTo([0, 0], [0.77, -0.638]);
const FROM_EAST = headingTo([0, 0], [-0.77, 0.638]);
const ALONG = headingTo([0, 0], [0.638, 0.77]);
const rect = (s0: number, s1: number, d0: number, d1: number): Ring => [C(s0, d0), C(s1, d0), C(s1, d1), C(s0, d1)];

/** Line of the fronts, and where each building starts along it. */
const FRONT = 5;
const S = { green: -1.5, lab: 14, cars: 20, glass: 33, gate: 43, blue: 50, end: 60 };
const front = (kind: PlacedLandmark['kind'], s0: number, s1: number): PlacedLandmark => landmark(kind, mid(C(s0, FRONT), C(s1, FRONT)), FROM_EAST);

const KIOSK = { s: 7.4, d: -10.8, along: 3, across: 2.7 };
const BRICK: Ring = [[-269.6, 99], [-262, 100.6], [-260.4, 92.8], [-268, 91.2]];
/** House at the corner of Rua Miranda Azevedo. */
const CORNER: Ring = [[-284.1, 104.2], [-289.2, 95.6], [-277.9, 88.8], [-272.8, 97.4]];

const square: Ring = [[-288, 109], [-264, 104], [-226, 149], [-229, 155], [-250, 167]];
/** Pavement on the other side of the lane, up to the walls. */
const walk: Ring = rect(-4, 66, 1.5, FRONT + 0.6);
const north: Ring = [[-286, 105.5], [-284, 104], [-272.6, 97.2], [-269.8, 98.6], [-261.8, 100.2], [-259, 103.2], [-262, 105], [-268, 104.6]];
const lot: Ring = rect(S.end, 65.5, FRONT, 18);
/**
 * Car park at the corner of Rua Cesário Mota. One wall goes on from the front of the old house, along the
 * lane, and the other from the white hall, along the street.
 */
const PARK = { house: [-274.75, 149.26] as XZ, corner: [-262.7, 167.26] as XZ, hall: [-280, 179.36] as XZ, inside: [-275, 163] as XZ };
export const CAR_PARK_WALLS = [[PARK.house, PARK.corner], [PARK.corner, PARK.hall]] as const;
const carPark: Ring = [PARK.house, PARK.corner, PARK.hall, [-290.6, 161]];
/** The sidewalk of the lane is wide there, up to the walls and the front of the house. */
const carParkWalk: Ring = [[-279, 142.3], PARK.house, PARK.corner, PARK.hall, [-276, 178], [-259.4, 166.5], [-259.4, 164], [-269.4, 149.1], [-274.2, 142]];
/** Reaches under the sidewalk, the walls and the neighbours, so that no earth shows. */
const carParkFloor: Ring = [PARK.house, PARK.corner, [-280, 180], [-292.2, 160]];

const BAYS = { from: 11.5, to: 43, d0: -2.4, d1: -7.6, width: 2.55 };
const spaces = Math.floor((BAYS.to - BAYS.from) / BAYS.width);

const tiles = (ring: Ring): PlacedPaving => ({ ring, color: 'beige', mosaic: { kind: 'squareTiles', x: C(0, 0)[0], z: C(0, 0)[1], heading: ALONG, half: 1 } });

export const CARLOS = {
  streets: { w1167674814: { bays: false, trees: false } } satisfies Places['streets'],

  extraBuildings: [
    { id: 'x-tile-kiosk', floorAt: C(KIOSK.s, KIOSK.d), ring: rect(KIOSK.s - KIOSK.along, KIOSK.s + KIOSK.along, KIOSK.d - KIOSK.across, KIOSK.d + KIOSK.across), height: 3.6, use: 'public', look: 'redTile' },
    { id: 'x-brick-flats', floorAt: mid(BRICK[0]!, BRICK[1]!), ring: BRICK, height: 12, use: 'public', look: 'brick' },
    { id: 'x-baluster-house', floorAt: mid(CORNER[0]!, CORNER[3]!), ring: CORNER, height: 7.6, use: 'public', look: 'steelBlue' },
    { id: 'x-green-offices', floorAt: C(6, FRONT), ring: rect(S.green, S.lab, FRONT, 20), height: 7.8, use: 'public', look: 'ivory' },
    { id: 'x-lab', floorAt: C(17, FRONT), ring: rect(S.lab + 0.05, S.cars, FRONT, 17), height: 6.4, use: 'public', look: 'paleGreen' },
    { id: 'x-car-shop', floorAt: C(26, FRONT), ring: rect(S.cars + 0.05, S.glass, FRONT, 21), height: 6, use: 'public', look: 'ivory' },
    { id: 'x-glass-shop', floorAt: C(38, FRONT), ring: rect(S.glass + 0.05, S.gate, FRONT, 21), height: 6.2, use: 'public', look: 'slate' },
    { id: 'x-gate-hall', floorAt: C(46, FRONT), ring: rect(S.gate + 0.05, S.blue, FRONT, 22), height: 7, use: 'public', look: 'ivory' },
    { id: 'x-blue-frame', floorAt: C(55, FRONT), ring: rect(S.blue + 0.05, S.end, FRONT, 18), height: 12, use: 'public', look: 'whiteHouse' },
    // The two white towers behind them.
    { id: 'x-white-tower', floorAt: C(24, 23), ring: rect(17, 31, 23, 35), height: 54, use: 'public', look: 'whiteTower' },
    { id: 'x-antenna-tower', floorAt: C(35, 23), ring: rect(31.1, 39, 23.5, 34), height: 48, use: 'public', look: 'whiteTower' },
  ] satisfies Places['extraBuildings'],

  plazas: [square, walk, north, lot, carParkFloor] satisfies Ring[],
  sidewalks: [carParkWalk] satisfies Ring[],
  designed: [square, walk, north, lot, carParkFloor, carParkWalk] satisfies Ring[],

  landmarks: [
    landmark('tileKiosk', C(KIOSK.s, KIOSK.d), TO_LANE),
    onWall('brickFlats', BRICK[0]!, BRICK[1]!, [-265, 95]),
    onWall('balusterHouse', CORNER[0]!, CORNER[3]!, [-281, 96]), onWall('balusterSide', CORNER[0]!, CORNER[1]!, [-281, 96]),
    front('greenOffices', S.green, S.lab), front('labFront', S.lab, S.cars), front('carShop', S.cars, S.glass), front('glassShop', S.glass, S.gate), front('gateHall', S.gate, S.blue), front('blueFrame', S.blue, S.end),
    { ...landmark('antennas', C(35, 28.7), TO_LANE), lift: 48 },
    { ...onWall('roundGable', [-274.75, 149.26], [-278.58, 143], [-285, 151]), lift: 7.2 },
    onWall('lotFence', PARK.house, PARK.corner, PARK.inside), onWall('lotEntrance', PARK.corner, PARK.hall, PARK.inside),
    onWall('monsterWall', [-280, 179.4], [-287.9, 184.3], [-288, 175]), onWall('clinicSide', [-274.75, 149.26], [-291.82, 159.76], [-285, 151]),
    landmark('carShed', [-281.4, 156.6], headingTo([0, 0], [0.524, 0.852])), landmark('carShed', [-282.4, 169.6], headingTo([0, 0], [0.862, -0.506])),
    ...([[-245.5, 152], [-237.2, 146]] as XZ[]).map((p, i) => landmark('railedBed', p, ALONG + (i ? 0 : 0.9))),
    ...[19.5, 28.6, 38].map((s) => landmark('planter', C(s, -11), ALONG)),
  ] satisfies PlacedLandmark[],

  props: [
    // Sibipirunas, in flower in the spring.
    { kind: 'sibipiruna', x: -271.8, z: 113.4, scale: 1.45 }, { kind: 'sibipiruna', x: -250.5, z: 136.4, scale: 1.5 },
    ...([[47, -9.5, 1.7], [38, -13.5, 1.3], [30, -17, 1.25]] as const).map(([s, d, scale]): PlacedProp => { const [x, z] = C(s, d); return { kind: 'sibipiruna', x, z, scale, heading: s }; }),
    ...([[49.5, -5.6, 1.1], [51.5, -8, 0.9]] as const).map(([s, d, scale]): PlacedProp => { const [x, z] = C(s, d); return { kind: 'palm', x, z, scale }; }),
    ...([[3, -12], [22, -12.5], [36, -16], [45, -16.5]] as const).map(([s, d]): PlacedProp => { const [x, z] = C(s, d); return { kind: 'twinLamp', x, z, heading: ALONG }; }),
    ...([[16, -11], [26, -11], [34, -11], [42.5, -12.5]] as const).map(([s, d]): PlacedProp => { const [x, z] = C(s, d); return { kind: 'bench', x, z, heading: TO_LANE + Math.PI }; }),
    { kind: 'bin', x: C(13, -11.2)[0], z: C(13, -11.2)[1] },
  ] satisfies PlacedProp[],

  paving: [
    // Brown tiles, asphalt on the parking spaces and the lines between them, in convex pieces, as the renderer needs.
    tiles([[-280, 110.9], [-268, 107.5], C(2.3, -8)]), tiles([[-280, 110.9], C(2.3, -8), C(43.2, -8), [-249.5, 157]]), tiles([C(43.2, -8), C(43.2, -4), C(51, -4), [-249.5, 157]]), tiles(rect(-2, 60, 2.8, FRONT)), tiles(north.slice(0, 3)), tiles([north[0]!, north[2]!, north[3]!, north[7]!]), tiles([north[3]!, north[4]!, north[6]!, north[7]!]), tiles(north.slice(4, 7)),
    { ring: rect(BAYS.from - 9, BAYS.to, BAYS.d0, BAYS.d1), color: 'asphalt' },
    ...Array.from({ length: spaces + 1 }, (_, i): PlacedPaving => ({ ring: strip(C(BAYS.from + i * BAYS.width, BAYS.d0), C(BAYS.from + i * BAYS.width, BAYS.d1), 0.11), color: 'white' })),
    { ring: carPark, color: 'asphalt' }, { ring: lot, color: 'grey' },
    // Tactile strip along the shops.
    { ring: strip(C(0, 4.1), C(60, 4.1), 0.36), color: 'yellow' },
  ] satisfies PlacedPaving[],
};
