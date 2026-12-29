import { TERRACE_ANCHOR, largoPoint, terraceLift } from '../../shared/largoTerrace.ts';
import { chain, headingTo, landmark, mid, onWall, strip } from './placing.ts';
import type { PlacedLandmark, PlacedPaving, Places, Ring, XZ } from './placing.ts';
import type { PlacedProp } from './props.ts';

/*
 * Largo de São Bento, east side: the raised garden, the pavement around it and
 * the fronts across the street, up to Rua Doutor Arthur Martins. It follows
 * street level and aerial photos of 2025; the measures are approximate.
 */

const P = largoPoint;
/** Across the street: `t` along it and `d` behind the line of the fronts. */
const E = (t: number, d = 0): XZ => P(t, -5.95 - d);
const TO_STREET = headingTo([0, 0], [0.7965, -0.6047]);
const FROM_EAST = headingTo([0, 0], [-0.7965, 0.6047]);
const ALONG = headingTo([0, 0], [0.6047, 0.7965]);
/** Limits of the buildings, from Rua de São Bento to the south. */
const T = { corner: -3.7, marble: 9.45, offices: 22.7, fence: 34.5, tower: 39.7, balcony: 55.5, yard: 60.3, house: 77.5, end: 94.6 };
/** Side of the blue house, along Rua Doutor Arthur Martins. */
const onMartins = (s: number): XZ => { const [x, z] = E(T.end); return [x + 0.878 * s, z - 0.478 * s]; };
const front = (kind: PlacedLandmark['kind'], t0: number, t1: number): PlacedLandmark => landmark(kind, mid(E(t0), E(t1)), FROM_EAST);
const rect = (t0: number, t1: number, d0: number, d1: number): Ring => [E(t0, d0), E(t1, d0), E(t1, d1), E(t0, d1)];

const dishYard = rect(T.yard, T.house, -0.5, 8.6);
const passage = rect(T.fence, T.tower, -0.5, 5.6);
/** Under the walls, so that no earth shows between them and the sidewalks. */
const wallFeet: Ring[] = [rect(T.corner - 0.4, T.end + 0.3, -0.5, 0.5), rect(T.corner - 0.5, T.corner + 0.3, -0.5, 13.5), strip(E(T.end), onMartins(11), 1)];
/** Under the shops with the green stripe, on the inner side of the bend. */
const greenCorner: Ring = [[-217.9, 153.5], [-209.8, 162.5], [-197.3, 174.7], [-190.2, 177], [-179.9, 175.1], [-171.3, 168.2], [-183, 153], [-203, 141]];
const south: Ring = [P(60, 5.5), P(93, 5.5), P(88, 39.8), P(60, 39.3)];
const east: Ring = [P(4, 5.5), P(60, 5.5), P(60, 9), P(20, 16)];
const middle: Ring = [P(17, 26), P(69, 26), P(69, 39.3), P(31, 38.6), P(18, 36)];
const north: Ring = [[-216, 186], [-189, 224], [-172, 208], [-166, 196], [-172, 189.5], [-210, 184.5]];

const tiles = (ring: Ring): PlacedPaving => ({ ring, color: 'beige', mosaic: { kind: 'squareTiles', x: P(0, 0)[0], z: P(0, 0)[1], heading: ALONG, half: 1 } });
const on = (kind: PlacedProp['kind'], t: number, o: number, scale = 1, heading = t): PlacedProp => {
  const [x, z] = P(t, o);
  return { kind, x, z, scale, heading, lift: terraceLift(t, o) };
};

export const LARGO = {
  streets: { w895518590: { parking: 'left', trees: false } } satisfies Places['streets'],

  extraBuildings: [
    { id: 'x-marble-shops', floorAt: E(9), ring: rect(T.corner, T.offices, 0, 13.3), height: 11, use: 'office', look: 'paleGreen' },
    { id: 'x-ribbon-offices', floorAt: E(28), ring: rect(T.offices, T.fence, 0, 16), height: 12, use: 'office', look: 'ivory' },
    { id: 'x-back-flats', floorAt: E(37, 6), ring: rect(T.fence + 0.05, T.tower - 0.05, 5.6, 17), height: 9, use: 'office', look: 'whiteHouse' },
    { id: 'x-yellow-tower', floorAt: E(47), ring: rect(T.tower, T.balcony, 0, 17), height: 36, use: 'office', look: 'yellowTower' },
    { id: 'x-brick-balcony', floorAt: E(58), ring: rect(T.balcony + 0.05, T.yard, 0, 14), height: 6.5, use: 'office', look: 'ivory' },
    { id: 'x-dish-office', floorAt: E(69, 9), ring: rect(T.yard + 0.05, T.house - 0.05, 8.6, 17), height: 6.2, use: 'public', look: 'whiteHouse' },
    { id: 'x-blue-house', floorAt: E(86), ring: [E(T.house), E(T.end), onMartins(11), E(T.house, 11)], height: 7.7, use: 'public', look: 'steelBlue' },
  ] satisfies Places['extraBuildings'],

  plazas: [
    [P(2, 6.8), P(93, 6.8), P(88, 40), P(69, 39.5), P(39.4, 39.2), P(18, 36)], dishYard, passage, greenCorner, ...wallFeet,
  ] satisfies Ring[],

  designed: [
    [P(2, 3.6), P(94, 3.6), P(88, 40), P(69, 39.5), P(39.4, 39.2), P(16, 38)], rect(T.corner, T.end, -2.4, 17), greenCorner,
  ] satisfies Ring[],

  landmarks: [
    landmark('largoTerrace', P(TERRACE_ANCHOR.t, TERRACE_ANCHOR.o), TO_STREET),
    landmark('taxiShelter', [-173, 203.7], headingTo([0, 0], [0.863, -0.505])),
    landmark('fencedBed', [-182, 199.7], 0),
    landmark('dumpster', P(47, 7.3), TO_STREET),
    ...([[63.5, 11.5], [66.5, 15], [69.5, 14], [71.5, 19], [74.5, 22], [62, 17]] as const).map(([t, o], i) => ({ ...landmark('skirtPalm', P(t, o), i * 1.7), lift: terraceLift(t, o) })),
    // Beds with a railing along the kerb, open at the way in to the garage.
    ...chain('plantedRailing', [[-186.4, 177.7], [-190.2, 177.7], [-193.8, 176.9], [-195.4, 176.2]], 2, 0.75, 1.2),
    ...chain('plantedRailing', [[-200.6, 172.75], [-202.2, 171.5], [-216.6, 155.45]], 2, 0.75, 1.2),

    front('marbleShutters', T.corner, T.marble), front('marbleGlass', T.marble, T.offices),
    onWall('marbleShutters', E(T.corner), E(T.corner, 13.3), E(5, 6)),
    front('ribbonOffices', T.offices, T.fence), front('blackFence', T.fence, T.tower), front('yellowTower', T.tower, T.balcony),
    onWall('towerSide', E(T.balcony), E(T.balcony, 17), E(47, 8)),
    front('brickBalcony', T.balcony, T.yard), front('dishYard', T.yard, T.house), front('blueHouseFront', T.house, T.end),
    onWall('blueHouseSide', E(T.end), onMartins(11), E(86, 6)),
    landmark('greenCorner', [-190, 171.8], Math.PI),
  ] satisfies PlacedLandmark[],

  props: [
    // Old trees on the sidewalk, over the street.
    on('sibipiruna', 33, 7.6, 1.5), on('sibipiruna', 41.6, 6.8, 1.6), on('sibipiruna', 49.6, 6.7, 1.7), on('sibipiruna', 25, 9, 1.35),
    // Dense garden on the north side.
    ...([[20, 20, 1.5], [24.5, 15.5, 1.7], [29, 21, 1.8], [32, 14, 1.6], [35.5, 26, 1.5], [38, 17, 1.7], [23.5, 26, 1.5], [29.5, 28, 1.3], [38.5, 22, 1.3]] as const).map(([t, o, s]) => on('tree', t, o, s)),
    on('palm', 27, 12.5, 1.2), on('palm', 36, 11.5, 1.3),
    // Lawn on the south side: palms, and a few trees behind them.
    ...([[61, 24, 1.6], [66.5, 27, 1.5], [60.5, 14, 1.4], [72, 27.5, 1.3]] as const).map(([t, o, s]) => on('tree', t, o, s)), on('ipeYellow', 77, 24, 1), on('palm', 66, 20, 1.4),
    // Paved part in front of the stairs.
    ...([[43.5, 20], [47, 21], [50.5, 20]] as const).map(([t, o]) => on('bench', t, o, 1, TO_STREET)), on('twinLamp', 44, 13), on('twinLamp', 55.8, 15), on('twinLamp', 50, 27), on('ipeYellow', 48.5, 27.5, 0.9), on('bin', 52, 13),
    // Around it.
    on('twinLamp', 84.5, 21), on('twinLamp', 88, 9.5), { kind: 'twinLamp', x: -177.1, z: 203.4, heading: 1 }, on('twinLamp', 13, 24),
    on('palm', 82, 33, 1.3), on('tree', 84, 14, 1.1), on('ipePink', 87, 27, 0.9), on('bench', 82.5, 24, 1, headingTo([0, 0], [0.6, 0.8])), on('bin', 89, 14),
  ] satisfies PlacedProp[],

  paving: [
    tiles(north), tiles(middle), tiles(south), tiles(east),
    { ring: dishYard, color: 'grey' }, { ring: passage, color: 'grey' }, tiles(greenCorner),
    // Bands of red tiles.
    { ring: strip(P(67, 7.4), P(91.5, 7.4), 0.55), color: 'red' }, { ring: strip(P(67, 7.4), P(67, 9.4), 0.55), color: 'red' }, { ring: strip(P(10, 9), P(10, 24), 0.55), color: 'red' }, { ring: strip(P(83, 9), P(83, 38), 0.55), color: 'red' },
    // Tactile strips on both sidewalks.
    { ring: strip(P(6, 4.9), P(91, 4.9), 0.36), color: 'yellow' }, { ring: strip(P(2, -4.7), P(91, -4.7), 0.36), color: 'yellow' },
  ] satisfies PlacedPaving[],
};
