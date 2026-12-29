import { mosaic } from './barauna.ts';
import { chain, cm, distance, headingTo, landmark, mid, onWall, strip, walls } from './placing.ts';
import type { PlacedLandmark, PlacedPaving, Places, Ring, XZ } from './placing.ts';
import type { PlacedProp } from './props.ts';

/*
 * The block of the corner bar, side by side: Rua Cesário Mota, Largo de São
 * Bento, Rua Doutor Arthur Martins and what is left of Praça Frei Baraúna.
 * It follows aerial and street level photos; the measures are approximate.
 */

/** Rua Cesário Mota: `s` runs from the corner of the bar to the largo, and `d` into the block. */
const mota = (s: number, d: number): XZ => [cm(-328.99 + 0.8197 * s + 0.5722 * d), cm(231.09 - 0.5722 * s + 0.8197 * d)];
const TO_MOTA = headingTo([0, 0], [-0.5722, -0.8197]);
/** Where the bar ends, the buildings change, and the parking lot and the fabric shop end. */
const S = { bar: 7.5, grey: 21, pink: 39.6, parking: 61.2, fabric: 70.4 };
const PARKING_DEPTH = 33;

/** Point between two others, `t` metres from the first and `side` metres to the right. */
function along(a: XZ, b: XZ, t: number, side = 0): XZ {
  const l = distance(a, b);
  const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
  return [cm(a[0] + ux * t - uz * side), cm(a[1] + uz * t + ux * side)];
}

/** Sections of a wall, one after the other. */
function sections(kinds: PlacedLandmark['kind'][], a: XZ, b: XZ, inside: XZ): PlacedLandmark[] {
  return kinds.map((kind, i) => onWall(kind, a, b, inside, (i + 0.5) / kinds.length));
}

/* Old house beside the church. */
const HOUSE = { north: [-226.3, 175] as XZ, south: [-221.8, 181.6] as XZ, backSouth: [-240, 194] as XZ, backNorth: [-244.5, 187.4] as XZ };
const houseInside: XZ = [-233, 185];
/** Back of the empty lot, from the house to the fabric shop. */
const LOT = { a: [-244.9, 189] as XZ, b: [-260.2, 207.4] as XZ };
const emptyLot: Ring = [mota(S.fabric + 0.2, 0.6), [-250, 175.5], [-237, 172], [-228.5, 177.4], [-244.7, 188], LOT.b];
const parkingLot: Ring = [mota(S.pink, -0.7), mota(S.parking, -0.7), mota(S.parking, PARKING_DEPTH), mota(S.pink, PARKING_DEPTH)];
const shopsStrip: Ring = [mota(-1, -0.8), mota(S.fabric + 0.2, -0.8), mota(S.fabric + 0.2, 0.4), mota(-1, 0.4)];

/* Largo de São Bento, south of the monastery. */
const SCHOOL = { north: [-178.6, 242.4] as XZ, south: [-160.8, 266.2] as XZ, inside: [-185, 262] as XZ };
const YELLOW = { north: [-160.78, 266.19] as XZ, corner: [-149.28, 283.31] as XZ, west: [-166.72, 294.9] as XZ, inside: [-160, 281] as XZ };
/** From the corners of the long house beside the monastery to the yellow house, around the yard. */
const SCHOOL_WALL: XZ[] = [[-197.6, 253.4], [-200.5, 261], [-184.8, 284.4], [-169, 271.8]];
const schoolYard: Ring = [[-179.4, 241.4], [-161.4, 265.7], SCHOOL_WALL[2]!, SCHOOL_WALL[1]!, SCHOOL_WALL[0]!];
const court: XZ[] = [[-190.4, 256.9], [-183.2, 252.2], [-174, 266.3], [-181.2, 271]];
/** Paved walk along the old houses, down to Rua Doutor Arthur Martins. */
const walkway: Ring = [SCHOOL.north, YELLOW.corner, [-137.5, 275.8], [-169.7, 236]];
const cornerPlaza: Ring = [[-140, 278], [-116.5, 262.8], [-123.5, 253.6], [-128, 262.5], [-164, 246]];
const EAST_STREET = { a: [-171, 187.3] as XZ, b: [-123.4, 250] as XZ };

/* Rua Doutor Arthur Martins and Praça Frei Baraúna, which meet at `corner`. */
const GARDEN = { register: [-269.25, 286.6] as XZ, corner: [-221.55, 329.9] as XZ, house: YELLOW.west, inside: [-220, 300] as XZ };
/** `back` goes into the block; negative values are on the sidewalk. */
const onSquare = (t: number, back = 0): XZ => along(GARDEN.register, GARDEN.corner, t, -back);
const squareWall = (kind: PlacedLandmark['kind'], t: number): PlacedLandmark =>
  onWall(kind, GARDEN.register, GARDEN.corner, GARDEN.inside, t / distance(GARDEN.register, GARDEN.corner));

const prop = (kind: PlacedProp['kind'], [x, z]: XZ, scale = 1, heading = 0): PlacedProp => ({ kind, x, z, scale, heading });
const white = (ring: Ring): PlacedPaving => ({ ring, color: 'white' });

/**
 * Bed with a railing along the kerb of the largo, without gaps from one crosswalk
 * to the space for wheelchairs before the next one.
 */
const railing = chain('plantedRailing', [
  [-238.4, 164.35], [-235.7, 162.6], [-231.5, 160.6], [-228.9, 159.6], [-226.9, 159.7], [-225.2, 160.3], [-223.8, 161.3], [-208.8, 177.9], [-205.3, 180.8], [-202, 183.2], [-196.8, 185.7], [-194, 186.4],
], 2, 0.75, 1.2);

const palms: PlacedLandmark[] = ([
  // Leaning row along the wall of the parking lot, and the group in the empty lot.
  ...[3.2, 5.9, 8.4, 11.2, 13.8, 16.6, 20.5, 25].map((d, i) => mota(S.pink + 1.5 + (i % 2) * 0.5, d)),
  [-250.6, 184.4], [-248.4, 186], [-252.2, 187.2], [-249.6, 188.8], [-252.8, 190.4],
  [-222.6, 188], [-160.5, 249.5], [-145.6, 270.6],
] as XZ[]).map((p, i) => landmark('skirtPalm', p, i * 1.3));

/** The yard of the school, up to its walls. */
export const SCHOOL_YARD: readonly XZ[] = [[-179.3, 241.4], SCHOOL.south, ...[...SCHOOL_WALL].reverse()];

export const BAR_BLOCK = {
  buildings: {
    w1381990567: { look: 'whiteHouse', height: 6 },
  } satisfies Places['buildings'],

  extraBuildings: [
    { id: 'x-pink-flats', floorAt: mota(30, 0), ring: [mota(S.grey + 0.15, 0), mota(S.pink, 0), mota(S.pink, 18), mota(25.3, 18)], height: 13, use: 'office', look: 'rose' },
    { id: 'x-fabric-shop', floorAt: mota(65.8, 0), ring: [mota(S.parking, 0), mota(S.fabric, 0), mota(S.fabric, 25), mota(S.parking, 25)], height: 9, use: 'office', look: 'concrete' },
    { id: 'x-largo-house', floorAt: mid(HOUSE.north, HOUSE.south), ring: [HOUSE.north, HOUSE.south, HOUSE.backSouth, HOUSE.backNorth], height: 4.1, use: 'public', look: 'oldHouse' },
    // The yard of the school is closed on all sides. The painted walls are on the largo.
    ...walls('x-school-wall', SCHOOL_WALL, 2.4, 'cream'),
    ...walls('x-school-corner', [[-179.4, 241.3], [-178.4, 242.67]], 2.3, 'whiteHouse'), ...walls('x-school-end', [[-161.2, 265.65], [-160.9, 266.05]], 2.3, 'cream'),
    // Ends of the walls around the parking lot and the empty lot.
    ...walls('x-parking-flats', [mota(S.pink, 17.9), mota(S.pink, 18.5)], 2.9, 'depot'), ...walls('x-parking-shop', [mota(S.parking, 24.9), mota(S.parking, 25.7)], 2.9, 'depot'),
    ...walls('x-parking-corner-a', [mota(S.pink, 32.7), mota(S.pink, PARKING_DEPTH)], 2.9, 'depot'), ...walls('x-parking-corner-b', [mota(S.parking, 32.7), mota(S.parking, PARKING_DEPTH)], 2.9, 'depot'),
    ...walls('x-lot-end', [LOT.a, HOUSE.backNorth], 2.3, 'concrete'),
    { id: 'x-lot-cottage', ring: [[-258.6, 213.4], [-247.4, 204.6], [-240.4, 212.4], [-251.4, 221.4]], height: 4.6, use: 'public', look: 'whiteHouse' },
  ] satisfies Places['extraBuildings'],

  plazas: [
    parkingLot, shopsStrip, schoolYard, walkway, cornerPlaza,
    strip(along(EAST_STREET.a, EAST_STREET.b, 4, 6.8), along(EAST_STREET.a, EAST_STREET.b, 66, 6.8), 3),
    // Sidewalks that reach the walls.
    strip(onSquare(0, -0.9), onSquare(64, -0.9), 2.2), strip(along(GARDEN.corner, GARDEN.house, -2, 0.8), along(GARDEN.corner, YELLOW.corner, 86, 0.8), 2),
  ] satisfies Ring[],

  greens: [
    emptyLot,
    // Yard between the old house and the church.
    [HOUSE.south, [-215.7, 185.2], [-232.4, 196.2], HOUSE.backSouth],
    // Trees between the school yard and the yellow house.
    [[-160.6, 265.8], [-184.8, 284.6], [-170.7, 288.9], [-168.5, 271.5]],
    // Everything behind the walls: woods, garden of the house and the field.
    [
      mota(S.pink - 0.3, PARKING_DEPTH + 0.3), mota(S.parking, PARKING_DEPTH + 0.3), [-246, 222.5], [-239.5, 214], [-227, 207], [-215, 203], [-203, 222], [-206, 232],
      [-214, 243], [-204, 256], [-200.8, 261], [-184.8, 284.6], [-170.9, 288.7], [-166.9, 294.7], [-221.5, 329.6], [-269, 286.5], [-256.3, 272.8], [-269, 260.4], [-271.4, 244.5],
    ],
  ] satisfies Ring[],

  designed: [
    parkingLot, emptyLot, schoolYard, walkway, cornerPlaza, shopsStrip,
    [mota(0, -1), mota(S.pink, -1), mota(S.pink, 18), mota(20, 18)],
    [mota(S.parking, -1), mota(S.fabric, -1), mota(S.fabric, 25), mota(S.parking, 25)],
    // Garden between the fence and the house, open to the view.
    [onSquare(1), onSquare(37), onSquare(37, 9), onSquare(1, 9)],
  ] satisfies Ring[],

  landmarks: [
    // Rua Cesário Mota.
    landmark('curtainShop', mota(S.bar + 3.4, 0), TO_MOTA),
    landmark('loanShops', mota(S.grey - 3.4, 0), TO_MOTA),
    landmark('lunchCounter', mota(S.grey + 5.2, 0), TO_MOTA),
    landmark('opticianShop', mota(S.pink - 4.2, 0), TO_MOTA),
    onWall('peelingWall', mota(S.pink, 0), mota(S.pink, 18), mota(30, 9)),
    landmark('fabricShop', mota((S.parking + S.fabric) / 2, 0), TO_MOTA),
    onWall('sewingMural', mota(S.parking, 0), mota(S.parking, 25), mota(66, 12)),
    onWall('fashionMural', mota(S.fabric, 0), mota(S.fabric, 25), mota(66, 12)),
    ...sections(['parkingWall', 'parkingWall'], mota(S.pink, 18.4), mota(S.pink, 32.8), mota(30, 25)),
    ...sections(['parkingWall', 'parkingWall', 'parkingWall'], mota(S.pink, PARKING_DEPTH), mota(S.parking, PARKING_DEPTH), mota(50, 40)),
    onWall('parkingWall', mota(S.parking, 25.6), mota(S.parking, 32.8), mota(66, 29)),
    landmark('lotSign', mota(S.parking - 1.2, 0.6), TO_MOTA),
    landmark('dumpster', mota(S.pink + 1.4, 0.9), TO_MOTA),
    ...sections(['lotGate', 'lotWall', 'lotWall'], LOT.a, LOT.b, [-246, 204]),
    ...palms,

    // Largo de São Bento.
    onWall('billboardWall', along(HOUSE.north, HOUSE.backNorth, 0, 0.13), along(HOUSE.north, HOUSE.backNorth, 22, 0.13), houseInside),
    onWall('sacristyFront', HOUSE.north, HOUSE.south, houseInside),
    onWall('churchyardWall', HOUSE.south, [-218.2, 186.9], houseInside),
    ...railing,
    ...sections(['wingWall', 'sunWall'], SCHOOL.north, SCHOOL.south, SCHOOL.inside),
    onWall('yellowHouseFront', YELLOW.north, YELLOW.corner, YELLOW.inside),
    onWall('yellowHouseFront', YELLOW.corner, YELLOW.west, YELLOW.inside),
    landmark('hoop', mid(court[0]!, court[1]!), headingTo(mid(court[0]!, court[1]!), mid(court[2]!, court[3]!))),
    landmark('hoop', mid(court[2]!, court[3]!), headingTo(mid(court[2]!, court[3]!), mid(court[0]!, court[1]!))),

    // Rua Doutor Arthur Martins, from Praça Frei Baraúna to the yellow house.
    ...sections(
      ['tanCornerWall', 'tanWall', 'tanWall', 'tanWall', 'greyWall', 'paintedGreyWall', 'greyWall', 'greyWallDoor'],
      GARDEN.corner, GARDEN.house, GARDEN.inside,
    ),

    // Praça Frei Baraúna, from the register office to the corner.
    squareWall('greenGates', 7.2), squareWall('rustyFence', 18.45), squareWall('rustyFence', 26.95), squareWall('scrollGate', 33.9),
    squareWall('daisyWall', 41.3), squareWall('rosyWall', 50.6), squareWall('rosyWall', 59.8),
  ] satisfies PlacedLandmark[],

  props: [
    // Cars with their noses to the walls of the parking lot.
    // Royal palms behind the green gates, and the garden of the house.
    ...([[3, 6.5], [6.2, 5], [9.4, 7.2], [12.4, 5.2], [10.8, 10.5]] as const).map(([t, d], i) => prop('palm', onSquare(t, d), 1.75 + (i % 3) * 0.12, i)),
    prop('tree', onSquare(17.5, 6), 1.5), prop('ipeYellow', onSquare(29.5, 5.5), 0.8), prop('tree', onSquare(40, 4.5), 1.55), prop('tree', onSquare(34, 14), 1.4),
    // Largo de São Bento.
    prop('palm', [-216.6, 180.2], 1.3), prop('palm', [-232.5, 164.6], 1.1),
    ...[9, 27, 45].flatMap((t) => [prop('palm', along(SCHOOL.north, YELLOW.corner, t, -7.2), 1.35, t), prop('twinLamp', along(SCHOOL.north, YELLOW.corner, t + 4, -6.8))]),
    ...[18, 36].map((t) => prop('bench', along(SCHOOL.north, YELLOW.corner, t, -7), 1, headingTo([0, 0], [-0.813, 0.582]))),
    prop('tree', [-196, 270], 1.2), prop('tree', [-187, 276], 1.1),
  ] satisfies PlacedProp[],

  paving: [
    { ring: [mota(S.pink + 0.2, -0.6), mota(S.parking - 0.2, -0.6), mota(S.parking - 0.2, PARKING_DEPTH - 0.2), mota(S.pink + 0.2, PARKING_DEPTH - 0.2)], color: 'asphalt' },
    ...[3.1, 5.9, 8.7, 11.5, 14.3, 17.1, 19.9, 22.7, 25.5, 28.3].flatMap((d) => [white(strip(mota(42.6, d), mota(47.8, d), 0.12)), white(strip(mota(55.2, d), mota(60.4, d), 0.12))]),
    // Hatched area beside the mural.
    ...[0, 1, 2, 3, 4].map((i) => white(strip(mota(55.8 + i * 0.9, 1), mota(56.6 + i * 0.9, 2.6), 0.28))),
    // Tactile strip in front of the shops.
    { ring: strip(mota(1, -1.2), mota(S.fabric + 4, -1.2), 0.34), color: 'yellow' },
    // School yard, with its court.
    { ring: schoolYard, color: 'beige' },
    { ring: court, color: 'blue' },
    ...court.map((p, i) => white(strip(mid(p, [-182.2, 261.6], 0.06), mid(court[(i + 1) % 4]!, [-182.2, 261.6], 0.06), 0.1))),
    white(strip(mid(court[1]!, court[2]!), mid(court[3]!, court[0]!), 0.1)),
    // Bands of red tiles on the largo.
    { ring: strip(along(SCHOOL.north, YELLOW.corner, 2, -5.8), along(SCHOOL.north, YELLOW.corner, 48, -5.8), 0.5), color: 'red' },
    { ring: strip([-146.5, 281], [-119, 263.4], 0.5), color: 'red' },
    mosaic('mosaicWalk', [onSquare(0.5, -1.2), onSquare(63, -1.2), 2.3]),
    mosaic('mosaicWalk', [along(GARDEN.corner, YELLOW.corner, 0, 1.1), along(GARDEN.corner, YELLOW.corner, 85, 1.1), 2]),
  ] satisfies PlacedPaving[],
};
