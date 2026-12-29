import { CAR_PARKS } from './carParks.ts';
import { ANTARES } from './antares.ts';
import { BAR_BLOCK } from './barBlock.ts';
import { BARAUNA } from './barauna.ts';
import { CARLOS } from './carlos.ts';
import { FORUM, FORUM_BACK } from './forum.ts';
import { LARGO } from './largo.ts';
export { CROSSING_AXIS, REGISTRY_YARD } from './barauna.ts';
export { pavement as FORUM_PAVEMENT } from './forum.ts';
export { CAR_PARK_WALLS } from './carlos.ts';
export { SCHOOL_YARD } from './barBlock.ts';
import { cm, headingTo, landmark, mid, onWall, row, strip } from './placing.ts';
import type { Places, Ring, XZ } from './placing.ts';

/*
 * Largo de São Bento, where the city began in 1654. The square is missing in
 * OpenStreetMap; its limits here are approximate.
 */
const BENTO = {
  // Corners of the front, from the church to the monastery.
  west: [-215.65, 185.14] as XZ,
  gap: [-208.5, 195.65] as XZ,
  east: [-189.45, 223.85] as XZ,
  inside: [-205, 212] as XZ,
  statue: [-199, 195.5] as XZ,
};
const bentoFront = headingTo([0, 0], [0.827, -0.562]);
const bentoSquare: Ring = [
  [-250, 170.5], [-238, 161], [-226, 159], [-204, 176], [-176, 187], [-168, 197], [-180, 212], [-181, 232], [-176, 242], [-180, 243.5],
  [-183.1, 235.6], [-189.4, 223.8], [-215.6, 185.1], [-218.2, 186.9], [-221.8, 181.6], [-226.3, 175], [-237, 172],
];

const CATHEDRAL = { north: [-60.1, -14.67] as XZ, south: [-46.77, 2.66] as XZ, inside: [-77, 12] as XZ };
const PERGOLA: XZ = [13, 12];

/*
 * Corner of Praça Frei Baraúna and Rua Cesário Mota: bar, flower stand and the
 * garage with pool tables, up to the register office. Distances run along the
 * square from the corner, and back from the line of the façades.
 */
const BAR_CORNER: XZ = [-330.81, 229.37];
const alongSquare: XZ = [0.7275, 0.6866];
const alongMota: XZ = [0.8197, -0.5722];
const lot = (along: number, back: number): XZ => [
  cm(BAR_CORNER[0] + alongSquare[0] * along + alongSquare[1] * back),
  cm(BAR_CORNER[1] + alongSquare[1] * along - alongSquare[0] * back),
];
/** Sidewalk of Rua Cesário Mota: the bar starts after it. */
const BAR_SETBACK = 2.5;
/** Same, but counted from the bar and following its slanted side. */
const barSide = (along: number, back: number): XZ => {
  const p = lot(BAR_SETBACK + along, 0);
  return [cm(p[0] + alongMota[0] * back), cm(p[1] + alongMota[1] * back)];
};
const BAR = { front: 12.5, room: 7.5, depth: 21 };
const barHeading = headingTo([0, 0], [-alongSquare[1], alongSquare[0]]);
/** Clear of the pots and crates of the flower stand. */
const barTables: XZ[] = [[16.8, 1.5], [16.9, 4.5], [32.3, 1.5], [34.4, 4.8]];
const umbrellaTables: XZ[] = [[19.1, 3], [19.6, 6.2], [30.6, 4.6], [35.1, 1.6]];
/** Garage: from the garden to the register office, and back into the block. */
const GARAGE = { from: 37, to: 53.2, depth: 30 };
const barGarden: Ring = [lot(BAR_SETBACK + BAR.front, -0.2), lot(GARAGE.from, -0.2), lot(GARAGE.from, 21), barSide(BAR.front, BAR.depth)];

export const PLACES: Places = {
  spawn: BARAUNA.spawn,

  buildings: {
    w482953907: {
      floorAt: [-202, 204],
      parts: [
        { ring: [BENTO.west, BENTO.gap, [-225.61, 206.09], [-232.46, 196.3]], look: 'church', height: 8 },
        { ring: [BENTO.gap, BENTO.east, [-196.9, 228.9], [-215.95, 200.7]], look: 'monastery', height: 8 },
      ],
    },
    w991352220: { look: 'oldHouse' },
    w740553675: { look: 'registry', height: 4.85 },
    ...BARAUNA.buildings,
    ...BAR_BLOCK.buildings,
    w991352532: { look: 'oldHouse' },
    w991350927: {
      parts: [
        { ring: [[-149.28, 283.31], [-166.72, 294.9], [-170.9, 288.67], [-153.5, 277.05]], look: 'yellowHouse' },
        { ring: [[-153.4, 277.2], [-161.77, 282.6], [-169.09, 271.71], [-160.78, 266.19]], look: 'yellowHouse' },
      ],
    },
    w265345638: {
      floorAt: mid(FORUM.west, FORUM.north),
      parts: [
        {
          ring: [
            [-283.57, 336.78], [-294.57, 343.73], [-292.97, 345.68], [-297.65, 348.54], [-299.13, 346.61], [-308.34, 352.96],
            FORUM.west, FORUM.north,
          ],
          look: 'forum',
          height: 9,
        },
      ],
    },
    w281345537: { look: 'cathedral', height: 14, floorAt: mid(CATHEDRAL.north, CATHEDRAL.south) },
    w991373045: { look: 'reading', height: 8 },
    w362464962: { look: 'market', height: 6, floorAt: [-254.3, -198.6] },
    w482953910: { look: 'library', height: 5, floorAt: [-282.9, 21.2] },
    w325402127: { look: 'palace', height: 10, floorAt: [299.2, -328] },
    w325402125: { look: 'beigeHouse', height: 6.5 },
    w482953888: { look: 'beigeHouse', height: 6.5 },
    w449202777: { look: 'station', height: 9, floorAt: [330.6, -438.7] },
    w482953883: { look: 'warehouse', height: 7 },
    w482953885: { look: 'warehouse', height: 7 },
  },

  streets: { ...BARAUNA.streets, ...LARGO.streets, ...CARLOS.streets, ...FORUM_BACK.streets, ...CAR_PARKS.streets, w314932003: { width: 4.2 } },

  extraBuildings: [
    ...LARGO.extraBuildings,
    ...CARLOS.extraBuildings,
    ...ANTARES.extraBuildings,
    ...BARAUNA.extraBuildings,
    ...BAR_BLOCK.extraBuildings,
    {
      id: 'x-corner-bar',
      floorAt: barSide(BAR.front / 2, 0),
      ring: [barSide(0, BAR.room), barSide(BAR.front, BAR.room), barSide(BAR.front, BAR.depth), barSide(0, BAR.depth)],
      height: 10.5,
      use: 'public',
      look: 'greyBlock',
    },
    // Long house beside the monastery, seen in photos but missing in OpenStreetMap.
    {
      id: 'x-sao-bento-house',
      ring: [[-182.9, 235.9], [-179.3, 241.3], [-197.7, 253.4], [-201.2, 248]],
      height: 4,
      use: 'public',
      look: 'oldHouse',
    },
  ],

  greenSquares: ['w1068690142', 'w1068690143'],

  sidewalks: CARLOS.sidewalks,
  plazas: [
    bentoSquare,
    ...LARGO.plazas,
    ...CARLOS.plazas,
    ...ANTARES.plazas,
    ...FORUM_BACK.plazas,
    ...BARAUNA.plazas,
    ...BAR_BLOCK.plazas,
    // In front of the stairs of the Fórum.
    strip([-321, 336.7], [-295, 318.6], 6),
    // Pavement around the flower stand, the floor of the bar and the yard of the garage.
    // They reach under the sidewalk, which wins, so that no earth shows in between.
    [lot(BAR.front, -1.6), lot(GARAGE.from, -1.6), lot(GARAGE.from, 7), barSide(BAR.front, 8)],
    strip(lot(26.5, 6), lot(33, 19), 2.4),
    [lot(-1.4, -1.6), lot(BAR.front, -1.6), barSide(BAR.front, BAR.room), barSide(-1.4, BAR.room)],
    [lot(GARAGE.from, -1.6), lot(GARAGE.to, -1.6), lot(GARAGE.to, GARAGE.depth), lot(GARAGE.from, GARAGE.depth)],
    // Small triangle beside the market.
    [[-212, -216], [-194, -222], [-180, -224], [-170, -214], [-160, -205], [-201, -199]],
    // Approaches of the cathedral.
    [CATHEDRAL.north, CATHEDRAL.south, [-36, -5], [-49, -23]],
  ],

  greens: [
    barGarden,
    ...BAR_BLOCK.greens,
    ...FORUM_BACK.greens,
    // Woods between Rua Padre Luiz and the hospital.
    [
      [264, 51], [294, 55], [297, 98], [337, 121], [342, 168], [331, 198], [297, 205], [241, 205], [211, 191], [209, 161],
      [241, 131], [246, 98],
    ],
  ],

  bare: [...CAR_PARKS.areas],

  woods: [
    [[-395, 225], [-282, 222], [-200, 200], [-202, 262], [-212, 284], [-232, 300], [-223, 330], [-280, 392], [-360, 392]],
    [[200, 45], [350, 45], [350, 210], [200, 210]],
  ],

  designed: [
    barGarden,
    [lot(0, -0.2), lot(GARAGE.from, -0.2), lot(GARAGE.from, 17.5), lot(0, 17.5)],
    [lot(GARAGE.from - 1, -0.2), lot(GARAGE.to + 1, -0.2), lot(GARAGE.to + 1, GARAGE.depth + 1), lot(GARAGE.from - 1, GARAGE.depth + 1)],
    bentoSquare,
    ...LARGO.designed,
    ...CARLOS.designed,
    ...ANTARES.designed,
    ...FORUM_BACK.designed,
    ...CAR_PARKS.areas,
    ...BARAUNA.designed,
    ...BAR_BLOCK.designed,
    strip([-321, 336.7], [-295, 318.6], 8),
    // Praça Coronel Fernando Prestes.
    [[7, -44], [-22, -58], [-71, -36], [-46, 3], [-9, 44], [44, 4]],
  ],

  landmarks: [
    landmark('cornerBar', barSide(BAR.front / 2, 0), barHeading),
    onWall('muralWall', barSide(BAR.front, 0), barSide(BAR.front, BAR.depth), lot(6, 6)),
    landmark('flowerKiosk', lot(23.8, 4.8), barHeading),
    ...barTables.map(([s, d], i) => landmark('barTables', lot(s, d), barHeading + (i % 3) * 0.3)),
    ...umbrellaTables.map(([s, d], i) => landmark('umbrellaTable', lot(s, d), barHeading + i * 0.3)),
    onWall('graffitiWall', barSide(BAR.front, BAR.depth), lot(GARAGE.from, 21), lot(27, 30), 0.386),
    { ...landmark('billiardGarage', lot((GARAGE.from + GARAGE.to) / 2, 0.2), barHeading), lift: 0.08 },

    onWall('churchFront', BENTO.west, BENTO.gap, BENTO.inside),
    onWall('monasteryFront', BENTO.gap, BENTO.east, BENTO.inside),
    onWall('oldHouseFront', [-189.46, 226.13], [-183.14, 235.59], [-194, 236]),
    landmark('founderStatue', BENTO.statue, bentoFront),
    landmark('bust', [-188, 190.5], bentoFront),
    landmark('flagpoles', [-207.8, 185.2], bentoFront),
    ...([[-190, 205], [-190.5, 194]] as XZ[]).map((p) => landmark('planter', p, 0)),

    ...BARAUNA.landmarks,
    ...BAR_BLOCK.landmarks,
    ...LARGO.landmarks,
    ...CARLOS.landmarks,
    ...ANTARES.landmarks,
    ...FORUM_BACK.landmarks,
    onWall('forumFront', FORUM.west, FORUM.north, FORUM.inside),

    onWall('cathedralFront', CATHEDRAL.north, CATHEDRAL.south, CATHEDRAL.inside),
    // On level bases, above the highest ground around them.
    { ...landmark('pergola', PERGOLA, headingTo(PERGOLA, [-20, -5])), lift: 0.38 },
    { ...landmark('kiosk', [-8, 33], headingTo([-8, 33], [0, 20])), lift: 0.28 },
    landmark('bust', [-22, 14], headingTo([-22, 14], [0, 0])),
    landmark('bust', [-28, -6], headingTo([-28, -6], [0, 0])),
    landmark('flagpoles', [-24, 4], headingTo([-24, 4], [0, 0])),

    onWall('marketFront', [-277.16, -185.7], [-230.48, -212.12], [-262, -212], 0.49),
    landmark('clockColumn', [-225, -204], headingTo([-225, -204], [-195, -195])),
    onWall('libraryFront', [-289.41, 24.86], [-276.29, 17.51], [-278, 32]),
    landmark('palaceCorner', [302.2, -326.3], headingTo([310, -318], [299.2, -328.3])),
    onWall('stationFront', [355.22, -432.96], [306.06, -444.47], [332, -446]),
  ],

  props: [
    // Garden behind the flower stand.
    ...([['tree', 28.6, 11, 1.7], ['palm', 21.5, 13.5, 0.95], ['tree', 34.6, 13.4, 1.2], ['tree', 33.5, 18.5, 1.4], ['palm', 34.6, 9.4, 0.5], ['tree', 20.2, 16.5, 0.6],
      ['lamp', 19.6, 8.2, 1.1], ['lamp', 31.4, 8.2, 1.1]] as const).map(([kind, s, d, scale]) => {
      const [x, z] = lot(s, d);
      return { kind, x, z, scale };
    }),

    // Tall palms and shade in front of the monastery.
    ...([[-190, 205], [-190.5, 194]] as XZ[]).map(([x, z]) => ({ kind: 'palm' as const, x, z, scale: 1.35 })),
    ...([[-191.6, 189], [-184, 226], [-171, 245]] as XZ[]).map(([x, z]) => ({ kind: 'twinLamp' as const, x, z })),
    ...([[-186, 211], [-182.5, 229], [-169, 243], [-164, 256]] as XZ[]).map(([x, z]) => ({ kind: 'bench' as const, x, z, heading: bentoFront })),
    { kind: 'tree', x: -168.4, z: 250.2, scale: 1.3 },
    { kind: 'bin', x: -181, z: 206 },

    ...BARAUNA.props,
    ...BAR_BLOCK.props,
    ...LARGO.props,
    ...CARLOS.props,
    ...FORUM_BACK.props,

    // Praça Coronel Fernando Prestes: palms, benches and lamps in rows.
    ...row('palm', [-38, -14], [-6, 28], 8.8, 0, 1.6),
    ...row('palm', [0, -36], [33, 6], 8.9, 0, 1.6),
    ...row('bench', [-29, -16], [-3, 18], 8.6, 0),
    ...row('bench', [-9, -32], [2, -17], 9, 0),
    ...row('lamp', [-33, -15], [-3, 24], 12.2, 0),
    ...row('lamp', [-4, -35], [27, 5], 12.6, 0),
    ...([[24, -8], [28, -13], [20, -18], [-32, 20], [-28, 25], [-13, -30], [12, -30], [-30, 8]] as XZ[]).map(([x, z], i) => ({
      kind: i % 4 === 1 ? ('ipeYellow' as const) : ('tree' as const), x, z, scale: 1.25,
    })),
  ],

  paving: [
    ...CAR_PARKS.paving,
    // Square of tiles around the founder, with bands towards the church and the street.
    ...LARGO.paving,
    ...CARLOS.paving,
    ...ANTARES.paving,
    ...FORUM_BACK.paving,
    ...[4.2, 6.2].flatMap((r) => {
      const u: XZ = [0.562, 0.827];
      const n: XZ = [0.827, -0.562];
      const at = (s: number, d: number): XZ => [BENTO.statue[0] + u[0] * s + n[0] * d, BENTO.statue[1] + u[1] * s + n[1] * d];
      return ([[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]] as const).map(([s0, d0, s1, d1]) => ({
        ring: strip(at(s0, d0), at(s1, d1), 0.7), color: 'red' as const,
      }));
    }),
    { ring: strip([-213, 180.5], [-183.5, 224], 0.7), color: 'red' },

    ...BARAUNA.paving,
    ...BAR_BLOCK.paving,

    // Blue stripes of the main square.
    ...Array.from({ length: 7 }, (_, i) => {
      const s = i * 5.6 - 15;
      return { ring: strip([-22 + s * 0.62, -4 + s * 0.79], [4 + s * 0.62, -24 + s * 0.79], 0.9), color: i % 2 ? ('grey' as const) : ('blue' as const) };
    }),
    ...[-1, 0, 1].map((i) => ({ ring: strip([-24 + i * 8, -22 - i * 6.4], [2 + i * 8, 12 - i * 6.4], 0.5), color: 'blue' as const })),
  ],
};
