import type { BuildingLook, BuildingUse, LandmarkKind, PavingColor } from '../../shared/mapFormat.ts';
import type { PlacedProp } from './props.ts';

type XZ = readonly [x: number, z: number];
export type Ring = readonly XZ[];

export interface KnownBuilding {
  look?: BuildingLook;
  height?: number;
  /** Point that sets the height of the floor, usually the main door. */
  floorAt?: XZ;
  /** Replaces the outline, when one outline holds different buildings or a portico. */
  parts?: { ring: Ring; look?: BuildingLook; height?: number }[];
}

export interface PlacedLandmark {
  kind: LandmarkKind;
  x: number;
  z: number;
  heading: number;
}

export interface Places {
  /** By id of the element in OpenStreetMap. */
  buildings: Record<string, KnownBuilding>;
  extraBuildings: { id: string; floorAt?: XZ; ring: Ring; height: number; use: BuildingUse; look: BuildingLook }[];
  /** Squares that are gardens. The others are mainly paved. */
  greenSquares: string[];
  plazas: Ring[];
  greens: Ring[];
  /** Where the trees of the greens are large and close together. */
  woods: Ring[];
  /** Areas where the objects are placed one by one. */
  designed: Ring[];
  props: PlacedProp[];
  landmarks: PlacedLandmark[];
  paving: { ring: Ring; color: PavingColor }[];
}

const mid = (a: XZ, b: XZ, t = 0.5): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const distance = (a: XZ, b: XZ): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
const headingTo = (from: XZ, to: XZ): number => Math.atan2(from[0] - to[0], from[1] - to[1]);
const cm = (v: number): number => Math.round(v * 100) / 100;

const landmark = (kind: LandmarkKind, [x, z]: XZ, heading: number): PlacedLandmark => ({ kind, x: cm(x), z: cm(z), heading });

/** Model on the wall from a to b, facing away from `inside`. */
function onWall(kind: LandmarkKind, a: XZ, b: XZ, inside: XZ, t = 0.5): PlacedLandmark {
  const p = mid(a, b, t);
  let nx = b[1] - a[1];
  let nz = a[0] - b[0];
  if (nx * (inside[0] - p[0]) + nz * (inside[1] - p[1]) > 0) [nx, nz] = [-nx, -nz];
  return landmark(kind, p, Math.atan2(-nx, -nz));
}

/** Strip along a line, moved sideways to the right by `side`. */
function strip(a: XZ, b: XZ, width: number, side = 0): Ring {
  const l = distance(a, b);
  const rx = -(b[1] - a[1]) / l;
  const rz = (b[0] - a[0]) / l;
  const at = (p: XZ, s: number): XZ => [cm(p[0] + rx * s), cm(p[1] + rz * s)];
  return [at(a, side - width / 2), at(b, side - width / 2), at(b, side + width / 2), at(a, side + width / 2)];
}

const circle = ([x, z]: XZ, radius: number, sides = 20): Ring =>
  Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [cm(x + Math.cos(a) * radius), cm(z + Math.sin(a) * radius)];
  });

/** Objects at equal distances along a line, moved to the right by `side`. */
function row(kind: PlacedProp['kind'], a: XZ, b: XZ, spacing: number, side: number, scale = 1, start = 0): PlacedProp[] {
  const l = distance(a, b);
  const dx = (b[0] - a[0]) / l;
  const dz = (b[1] - a[1]) / l;
  const result: PlacedProp[] = [];
  for (let s = start; s <= l; s += spacing) {
    result.push({ kind, x: a[0] + dx * s - dz * side, z: a[1] + dz * s + dx * side, heading: Math.atan2(dz, -dx), scale });
  }
  return result;
}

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
  [-228, 166], [-204, 176], [-176, 187], [-168, 197], [-180, 212], [-181, 232], [-176, 242], [-180, 243.5],
  [-183.1, 235.6], [-189.4, 223.8], [-215.6, 185.1], [-232.4, 196.3], [-243, 189],
];
const bentoTerrace: Ring = [[-181, 243], [-174, 235], [-160, 243], [-157, 252], [-166, 260], [-172, 260]];
const bentoPaths: Ring[] = [strip([-152, 207], [-171, 239], 4), strip([-163, 248], [-122, 264], 4), strip([-160, 252], [-150, 280], 4)];

/* Praça Frei Baraúna, with the obelisk in the middle of the garden. */
const OBELISK: XZ = [-338, 283];
const baraunaPaths: [XZ, XZ][] = [
  [OBELISK, [-339.5, 236]],
  [OBELISK, [-383, 268]],
  [OBELISK, [-354.5, 346]],
  [OBELISK, [-277, 295]],
];

/* Fórum Velho. The outline includes the portico, which here is open. */
const FORUM = { west: [-317.07, 341.66] as XZ, north: [-293.09, 324.84] as XZ, inside: [-300, 340] as XZ };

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
/** Same, but following the slanted side of the building. */
const barSide = (along: number, back: number): XZ => {
  const p = lot(along, 0);
  return [cm(p[0] + alongMota[0] * back), cm(p[1] + alongMota[1] * back)];
};
const BAR = { front: 12.5, room: 7.5, depth: 21 };
const barHeading = headingTo([0, 0], [-alongSquare[1], alongSquare[0]]);
const barTables: XZ[] = [[14.9, 1.6], [15.4, 4.2], [28.6, 1.6], [34.4, 4.8]];
const umbrellaTables: XZ[] = [[18.3, 1.6], [19.2, 5.4], [30.6, 4.6], [33.6, 1.4]];
/** Garage: from the garden to the register office, and back into the block. */
const GARAGE = { from: 37, to: 53.2, depth: 30 };
const barGarden: Ring = [lot(BAR.front, -0.2), lot(GARAGE.from, -0.2), lot(GARAGE.from, 21), barSide(BAR.front, BAR.depth)];

export const PLACES: Places = {
  buildings: {
    w482953907: {
      floorAt: [-202, 204],
      parts: [
        { ring: [BENTO.west, BENTO.gap, [-225.61, 206.09], [-232.46, 196.3]], look: 'church', height: 8 },
        { ring: [BENTO.gap, BENTO.east, [-196.9, 228.9], [-215.95, 200.7]], look: 'monastery', height: 8 },
      ],
    },
    w991352220: { look: 'oldHouse' },
    w740553675: { look: 'registry', height: 5.6 },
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

  extraBuildings: [
    {
      id: 'x-corner-bar',
      floorAt: lot(BAR.front / 2, 0),
      ring: [barSide(0, BAR.room), barSide(BAR.front, BAR.room), barSide(BAR.front, BAR.depth), barSide(0, BAR.depth)],
      height: 10.5,
      use: 'public',
      look: 'greyBlock',
    },
    // Long house beside the monastery, seen in photos but missing in OpenStreetMap.
    {
      id: 'x-sao-bento-house',
      ring: [[-182.9, 235.9], [-179.3, 241.3], [-194.1, 251.1], [-197.7, 245.7]],
      height: 4,
      use: 'public',
      look: 'oldHouse',
    },
  ],

  greenSquares: ['w1068690142', 'w1068690143'],

  plazas: [
    bentoSquare,
    bentoTerrace,
    ...bentoPaths,
    circle(OBELISK, 9.5),
    ...baraunaPaths.map(([a, b]) => strip(a, b, 5)),
    strip([-337, 291], [-311, 325], 4),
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
    // Garden of the largo.
    [[-168, 195], [-111, 269], [-149.5, 291], [-149.3, 283.3], [-160.8, 266.2], [-169, 271.7], [-182, 240], [-183, 212]],
    // Woods behind the monastery, up to the street.
    [
      [-258, 222], [-227, 207], [-215, 203], [-203, 222], [-208, 230], [-214, 243], [-204, 256], [-198, 272], [-210, 300],
      [-204, 312], [-222, 330], [-262, 292], [-250, 279], [-262, 262],
    ],
    // Woods between Rua Padre Luiz and the hospital.
    [
      [264, 51], [294, 55], [297, 98], [337, 121], [342, 168], [331, 198], [297, 205], [241, 205], [211, 191], [209, 161],
      [241, 131], [246, 98],
    ],
  ],

  woods: [
    [[-395, 225], [-262, 222], [-200, 200], [-198, 330], [-280, 392], [-360, 392]],
    [[200, 45], [350, 45], [350, 210], [200, 210]],
  ],

  designed: [
    barGarden,
    [lot(0, -0.2), lot(GARAGE.from, -0.2), lot(GARAGE.from, 17.5), lot(0, 17.5)],
    [lot(GARAGE.from - 1, -0.2), lot(GARAGE.to + 1, -0.2), lot(GARAGE.to + 1, GARAGE.depth + 1), lot(GARAGE.from - 1, GARAGE.depth + 1)],
    bentoSquare,
    ...bentoPaths,
    strip([-337, 291], [-311, 325], 7),
    bentoTerrace,
    circle(OBELISK, 11),
    ...baraunaPaths.map(([a, b]) => strip(a, b, 8)),
    strip([-321, 336.7], [-295, 318.6], 8),
    // Praça Coronel Fernando Prestes.
    [[7, -44], [-22, -58], [-71, -36], [-46, 3], [-9, 44], [44, 4]],
  ],

  landmarks: [
    landmark('cornerBar', lot(BAR.front / 2, 0), barHeading),
    onWall('muralWall', barSide(BAR.front, 0), barSide(BAR.front, BAR.depth), lot(6, 6)),
    landmark('flowerKiosk', lot(23.8, 4.8), barHeading),
    ...barTables.map(([s, d], i) => landmark('barTables', lot(s, d), barHeading + (i % 3) * 0.3)),
    ...umbrellaTables.map(([s, d], i) => landmark('umbrellaTable', lot(s, d), barHeading + i * 0.3)),
    onWall('graffitiWall', barSide(BAR.front, BAR.depth), lot(GARAGE.from, 21), lot(27, 30), 0.45),
    landmark('billiardGarage', lot((GARAGE.from + GARAGE.to) / 2, 0.2), barHeading),

    onWall('churchFront', BENTO.west, BENTO.gap, BENTO.inside),
    onWall('monasteryFront', BENTO.gap, BENTO.east, BENTO.inside),
    onWall('oldHouseFront', [-189.46, 226.13], [-183.14, 235.59], [-194, 236]),
    onWall('yellowHouseFront', [-160.78, 266.19], [-149.28, 283.31], [-162, 280]),
    onWall('yellowHouseFront', [-149.28, 283.31], [-166.72, 294.9], [-160, 285]),
    landmark('founderStatue', BENTO.statue, bentoFront),
    landmark('bust', [-177, 222], bentoFront),
    landmark('flagpoles', [-206, 180.5], bentoFront),
    ...([[-190, 205], [-184.5, 195], [-181, 219]] as XZ[]).map((p) => landmark('planter', p, 0)),

    landmark('obelisk', OBELISK, headingTo(OBELISK, [-311, 325])),
    onWall('forumFront', FORUM.west, FORUM.north, FORUM.inside),

    onWall('cathedralFront', CATHEDRAL.north, CATHEDRAL.south, CATHEDRAL.inside),
    landmark('pergola', PERGOLA, headingTo(PERGOLA, [-20, -5])),
    landmark('kiosk', [-8, 33], headingTo([-8, 33], [0, 20])),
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
    ...([['tree', 28.6, 11, 1.7], ['palm', 21.5, 13.5, 0.95], ['tree', 34.6, 13.4, 1.2], ['tree', 33.5, 18.5, 1.4], ['palm', 34.6, 9.4, 0.5], ['tree', 17, 12.5, 0.6],
      ['lamp', 19.6, 8.2, 1.1], ['lamp', 31.4, 8.2, 1.1]] as const).map(([kind, s, d, scale]) => {
      const [x, z] = lot(s, d);
      return { kind, x, z, scale };
    }),

    // Tall palms and shade in front of the monastery.
    ...([[-190, 205], [-184.5, 195], [-181, 219]] as XZ[]).map(([x, z]) => ({ kind: 'palm' as const, x, z, scale: 1.35 })),
    ...([[-228, 178], [-233, 184], [-223, 173]] as XZ[]).map(([x, z]) => ({ kind: 'palm' as const, x, z, scale: 1.5 })),
    ...([[-192, 187], [-179, 202], [-184, 226], [-171, 245], [-164, 253]] as XZ[]).map(([x, z]) => ({ kind: 'lamp' as const, x, z })),
    ...([[-186, 211], [-182.5, 229], [-167, 241], [-164, 256]] as XZ[]).map(([x, z]) => ({ kind: 'bench' as const, x, z, heading: bentoFront })),
    { kind: 'tree', x: -172, z: 251, scale: 1.3 },
    { kind: 'bin', x: -181, z: 206 },

    // Imperial palms along the paths to the obelisk.
    ...baraunaPaths.flatMap(([a, b]) => [
      ...row('palm', a, b, 9, 4.1, 1.55, 13),
      ...row('palm', a, b, 9, -4.1, 1.55, 13),
      ...row('bench', a, b, 18, 3, 1, 18),
      ...row('lamp', a, b, 18, -3, 1, 14),
    ]),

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
    // Square of tiles around the founder, with bands towards the church and the street.
    ...[4.2, 6.2].flatMap((r, k) => {
      const u: XZ = [0.562, 0.827];
      const n: XZ = [0.827, -0.562];
      const at = (s: number, d: number): XZ => [BENTO.statue[0] + u[0] * s + n[0] * d, BENTO.statue[1] + u[1] * s + n[1] * d];
      const color: PavingColor = k ? 'blue' : 'red';
      return ([[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]] as const).map(([s0, d0, s1, d1]) => ({
        ring: strip(at(s0, d0), at(s1, d1), 0.7), color,
      }));
    }),
    { ring: strip([-213, 180.5], [-183.5, 224], 0.7), color: 'red' },
    { ring: strip([-210.5, 179], [-187, 213.5], 0.5), color: 'blue' },

    // White kerbs of the garden paths.
    ...baraunaPaths.flatMap(([a, b]) => {
      const t = 9.6 / distance(a, b);
      return [2.5, -2.5].map((side) => ({ ring: strip(mid(a, b, t), b, 0.28, side), color: 'white' as const }));
    }),

    // Blue stripes of the main square.
    ...Array.from({ length: 7 }, (_, i) => {
      const s = i * 5.6 - 15;
      return { ring: strip([-22 + s * 0.62, -4 + s * 0.79], [4 + s * 0.62, -24 + s * 0.79], 0.9), color: i % 2 ? ('grey' as const) : ('blue' as const) };
    }),
    ...[-1, 0, 1].map((i) => ({ ring: strip([-24 + i * 8, -22 - i * 6.4], [2 + i * 8, 12 - i * 6.4], 0.5), color: 'blue' as const })),
  ],
};
