import type { Landmark, Tile } from '../../shared/mapFormat.ts';
import type { Item } from '../../shared/things.ts';
import { placer } from '../landmarks/placement.ts';

type XYZ = { x: number; y: number; z: number };

/** Somewhere to sit. `y` is the top of the seat. */
export interface Perch extends XYZ {
  /** Where the person looks. 0 faces -Z. */
  heading: number;
  /** On the ground, with the legs crossed. Then `y` is the ground. */
  floor?: true;
  /** Number of the table, for the seats around the ones where four people fit. */
  table?: number;
}
/** Where somebody plays pool. `heading` is the way of its long side: the X of shared/pool.ts. */
export interface PoolTable extends XYZ { heading: number }

export interface Good { item: Item; name: string; price: number }
export interface Shop extends XYZ { name: string; goods: Good[]; /** Somebody can order things from here. */ delivers: string | null }
/** Door where things are delivered. */
export interface Door extends XYZ { name: string }
export interface Spots { perches: Perch[]; shops: Shop[]; doors: Door[]; bins: XYZ[]; tables: PoolTable[]; /** The tables with four seats. */ boards: XYZ[] }

/** Seats of the places made by hand, in the coordinates of each model: x, top, z, and the angle, where 0 faces its back. */
type Seat = readonly [x: number, y: number, z: number, angle: number];
const BACKWARDS = Math.PI;
/** The four chairs around a plastic table, all of them turned to it. */
const around = (x: number, z: number, y = 0): Seat[] => ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const).map(([dx, dz]) => [x + dx * 0.72, y + 0.46, z + dz * 0.72, Math.atan2(dx, dz)]);
/** The two folding chairs of a wooden table. */
const facing = (x: number, z: number, y: number): Seat[] => [-1, 1].map((side) => [x + side * 0.95, y + 0.46, z, (side * Math.PI) / 2]);
const row = (xs: number[], y: number, z: number, angle: number): Seat[] => xs.map((x) => [x, y, z, angle]);

const BAR = 0.22, GARAGE = 0.1;
export const LANDMARK_SEATS: Partial<Record<string, readonly Seat[]>> = {
  barTables: around(0, 0),
  umbrellaTable: around(0, 0),
  cornerBar: [
    ...([[-4.5, -2.95], [-4.05, -5.3], [2.3, -5.4], [4.9, -5.6]] as const).flatMap(([x, z]) => around(x, z, BAR)),
    [-2.5, BAR + 0.8, -2.4, 0], [-1.5, BAR + 0.8, -2.4, 0], [-0.6, BAR + 0.8, -4, Math.PI / 2], [-0.6, BAR + 0.8, -4.8, Math.PI / 2],
  ],
  billiardGarage: [
    ...([[-5.8, -4.6], [-5.8, -16.8], [-6, -23.2], [5, -3.8], [4.8, -19.8], [4.9, -26.4]] as const).flatMap(([x, z]) => around(x, z, GARAGE)),
    ...([[-6, -10.4], [5.2, -13], [5.2, -23]] as const).flatMap(([x, z]) => facing(x, z, GARAGE)),
  ],
  busShelter: row([-1.2, -0.2, 0.8], 0.48, -0.26, BACKWARDS),
  taxiStand: [...row([-1, 0, 1], 0.49, 0.45, BACKWARDS), ...row([-1, 0, 1], 0.49, -0.45, 0)],
  taxiShelter: row([0.4, 1.3, 2.2], 0.5, 0.14, BACKWARDS),
};
/** Pool tables of the garage of the bar: x and z of their centres. The cloth is this high. */
const POOL_TABLES = [[-6, -7.2], [-6, -13.6], [-6, -20], [-6, -26.6], [5.2, -16.4]] as const;
const CLOTH = GARAGE + 0.83;
/** The same for the benches of the squares. */
const BENCH_SEATS = [-0.42, 0.42];
export const BENCH_TOP = 0.485;

const COFFEE: Good = { item: 'coffee', name: 'Café coado', price: 5 };
const SODA: Good = { item: 'soda', name: 'Guaraná em lata', price: 7 };
const WATER: Good = { item: 'water', name: 'Água', price: 4 };
const CANE: Good = { item: 'cane', name: 'Caldo de cana', price: 10 };
const BEER: Good = { item: 'beer', name: 'Cerveja long neck', price: 10 };
const COPAO: Good = { item: 'copao', name: 'Copão de uísque e energético', price: 20 };
const CAIPIRINHA: Good = { item: 'caipirinha', name: 'Caipirinha', price: 18 };
const CACHACA: Good = { item: 'cachaca', name: 'Dose de cachaça', price: 6 };
const SNACK: Good = { item: 'snack', name: 'Coxinha', price: 9 };
const ICE: Good = { item: 'icecream', name: 'Picolé de uva', price: 6 };
const FLOWER: Good = { item: 'flower', name: 'Girassol', price: 12 };

const UMBRELLA: Good = { item: 'umbrella', name: 'Guarda-chuva azul', price: 15 };
const RED_UMBRELLA: Good = { item: 'redUmbrella', name: 'Guarda-chuva vermelho', price: 15 };
const YELLOW_UMBRELLA: Good = { item: 'yellowUmbrella', name: 'Guarda-chuva amarelo', price: 15 };

/** Where the customer stands, in the coordinates of each model. */
const SHOPS: { kind: string; at: readonly [number, number, number]; name: string; goods: Good[]; delivers: string | null }[] = [
  { kind: 'cornerBar', at: [-3.35, BAR, -2.55], name: 'Bar da esquina', goods: [BEER, COPAO, CAIPIRINHA, CACHACA, COFFEE, SODA, WATER, SNACK, ICE], delivers: 'uma porção de coxinhas' },
  { kind: 'convenienceStore', at: [-2.1, 0, 0.75], name: 'Loja 24 horas', goods: [WATER, SODA, COFFEE, ICE, UMBRELLA, RED_UMBRELLA], delivers: 'uma sacola de compras' },
  { kind: 'lunchCounter', at: [1.5, 0, 1.1], name: 'Café e lanches', goods: [COFFEE, SNACK, CANE, WATER], delivers: 'um almoço' },
  { kind: 'flowerKiosk', at: [0, 0.12, 2.6], name: 'Floricultura', goods: [FLOWER], delivers: 'um buquê' },
  { kind: 'kiosk', at: [0, 0, 2.6], name: 'Quiosque da praça', goods: [CANE, SODA, WATER, SNACK, ICE, YELLOW_UMBRELLA], delivers: null },
];

const DOORS: { kind: string; at: readonly [number, number, number]; name: string }[] = [
  { kind: 'cathedralFront', at: [0, 0, 4], name: 'Catedral' },
  { kind: 'antares', at: [0, 0, 3], name: 'Edifício Antares' },
  { kind: 'monasteryFront', at: [0, 0, 3], name: 'Mosteiro de São Bento' },
  { kind: 'libraryFront', at: [0, 0, 2.5], name: 'Livraria' },
  { kind: 'opticianShop', at: [0, 0, 1.8], name: 'Ótica' },
  { kind: 'registryFront', at: [0, 0, 1.8], name: 'Cartório' },
  { kind: 'labFront', at: [0, 0, 1.8], name: 'Laboratório' },
  { kind: 'greenOffices', at: [0, 0, 1.8], name: 'Escritórios da praça' },
  { kind: 'blueHouseFront', at: [0, 0, 1.8], name: 'Casa azul' },
  { kind: 'ribbonOffices', at: [0, 0, 1.8], name: 'Prédio de escritórios' },
];

/** Everything on the map that somebody can use. */
export function findSpots(tiles: readonly Tile[]): Spots {
  const landmarks = tiles.flatMap((t) => t.landmarks);
  const at = (l: Landmark, p: readonly [number, number, number]): XYZ => {
    const [x, y, z] = placer(l)([p[0], p[1], p[2]]);
    return { x, y, z };
  };
  const placed = <T extends { kind: string; at: readonly [number, number, number] }>(list: T[]): (T & XYZ)[] =>
    list.flatMap((entry) => landmarks.filter((l) => l.kind === entry.kind).slice(0, 1).map((l) => ({ ...entry, ...at(l, entry.at) })));
  const perches: Perch[] = landmarks.flatMap((l) => (LANDMARK_SEATS[l.kind] ?? []).map(([x, y, z, angle]) => ({ ...at(l, [x, y, z]), heading: l.heading + Math.PI + angle })));
  for (const [x, y, z, heading, scale] of tiles.flatMap((t) => t.props.bench)) {
    for (const side of BENCH_SEATS) perches.push({ x: x + side * scale * Math.cos(heading), y: y + BENCH_TOP * scale, z: z - side * scale * Math.sin(heading), heading });
  }
  // Four chairs in a row of the list are the ones of the same table.
  const boards: XYZ[] = [];
  for (let i = 0; i + 3 < perches.length; i++) {
    const four = perches.slice(i, i + 4), x = four.reduce((s, p) => s + p.x / 4, 0), z = four.reduce((s, p) => s + p.z / 4, 0);
    if (!four.every((p) => Math.abs(Math.hypot(p.x - x, p.z - z) - 0.72) < 0.01)) continue;
    for (const p of four) p.table = boards.length;
    boards.push({ x, y: four[0]!.y + 0.27, z });
    i += 3;
  }
  const tables = landmarks.filter((l) => l.kind === 'billiardGarage').flatMap((l) => POOL_TABLES.map(([x, z]): PoolTable => {
    const a = at(l, [x, CLOTH, z]), b = at(l, [x, CLOTH, z - 1]);
    return { ...a, heading: Math.atan2(-(b.z - a.z), b.x - a.x) };
  }));
  const bins = tiles.flatMap((t) => t.props.bin).map(([x, y, z]) => ({ x, y, z }));
  return { perches, bins, tables, boards, shops: placed(SHOPS), doors: placed(DOORS) };
}
