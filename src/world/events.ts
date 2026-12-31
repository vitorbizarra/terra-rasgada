import type { Good, Shop } from './spots.ts';
import type { Walkway } from './walkways.ts';

/** What each part of the day brings: the fair in the morning, the roda in the afternoon and the full bar at night. */

/** The square, as in tools/map/barauna.ts: `u` towards the bar and `v` towards the Fórum, from the obelisk. */
const square = (u: number, v: number): { x: number; z: number } => ({ x: -338 + 0.8192 * u + 0.5736 * v, z: 283 - 0.5736 * u + 0.8192 * v });
/** The avenue is 10 m wide. The tables are on the grass at its sides, and nothing is on the way. */
const EDGE = 6.05;

export type StallKind = 'pastel' | 'fruit' | 'cane' | 'crafts' | 'bags';
export interface Stall { x: number; z: number; /** Its customers are at its +Z, turned by this. */ heading: number; name: string; kind: StallKind; tent: number; goods: Good[]; line: string }

const stall = (side: -1 | 1, v: number, name: string, kind: StallKind, tent: number, line: string, goods: Good[]): Stall =>
  ({ ...square(side * EDGE, v), heading: Math.atan2(-side * 0.8192, side * 0.5736), name, kind, tent, line, goods });

const NAVY = 0x24365f, WHITE = 0xf1efe9, SKY = 0x3f86c4;
/** Between the palms, and not in front of the benches. As on the days of fair, along the way to the Fórum. */
export const FAIR: readonly Stall[] = [
  stall(-1, 15.5, 'Barraca de pastel', 'pastel', NAVY, 'Pastel quentinho, freguês!', [{ item: 'pastel', name: 'Pastel de carne', price: 8 }, { item: 'pastel', name: 'Pastel de queijo', price: 8 }, { item: 'pastel', name: 'Pastel de palmito', price: 9 }]),
  stall(-1, 23, 'Artesanato', 'crafts', WHITE, 'Tudo feito à mão, pode olhar!', [{ item: 'flower', name: 'Girassol de crochê', price: 14 }]),
  stall(-1, 39, 'Barraca de frutas', 'fruit', SKY, 'Pode escolher, está tudo fresquinho!', [{ item: 'apple', name: 'Maçã', price: 2 }, { item: 'flower', name: 'Girassol da roça', price: 9 }]),
  stall(1, 24.5, 'Caldo de cana da feira', 'cane', SKY, 'Caldo de cana moído na hora!', [{ item: 'cane', name: 'Caldo de cana com limão', price: 8 }, { item: 'coffee', name: 'Café coado', price: 3 }]),
  stall(1, 32.5, 'Bolsas e tecidos', 'bags', NAVY, 'As bolsas são de retalho, cada uma é única.', [{ item: 'flower', name: 'Girassol de tecido', price: 12 }]),
  stall(1, 38.7, 'Doces e café', 'crafts', WHITE, 'Café coado agora mesmo!', [{ item: 'coffee', name: 'Café coado', price: 3 }, { item: 'icecream', name: 'Sorvete de massa', price: 7 }]),
];
/** Half sizes of the table, and the tent: how far it goes over the customers, behind, and to each side. */
export const STALL = { halfX: 1.15, halfZ: 0.4, height: 0.8, roof: 2.05, front: 0.7, back: 1.9, side: 1.35 };

/** A point beside a stall: along its table, and towards its customers. */
export const beside = ({ x, z, heading }: Stall, along: number, out: number): { x: number; z: number } =>
  ({ x: x + Math.cos(heading) * along + Math.sin(heading) * out, z: z - Math.sin(heading) * along + Math.cos(heading) * out });

export const fairShops = (ground: (x: number, z: number) => number): Shop[] =>
  FAIR.map((s) => {
    const at = beside(s, 0, 1.15);
    return { x: at.x, y: ground(at.x, at.z), z: at.z, name: s.name, goods: s.goods, delivers: null };
  });

/** Both sides of the avenue, for those who came to the fair. */
export const fairWalks = (ground: (x: number, z: number) => number): Walkway[] =>
  [-2.9, 2.9].map((u) => {
    const points = Array.from({ length: 17 }, (_, i) => {
      const { x, z } = square(u, 11 + i * 2);
      return { x, y: ground(x, z), z };
    });
    return { points, length: (points.length - 1) * 2 };
  });

/** The roda in Largo de São Bento: its middle, and where each one plays. */
export const STAGE = { x: -180, z: 192, places: [[-182, 190.6], [-180.3, 189.7], [-178.5, 190.3], [-177.7, 192], [-182.4, 192.6]] } as const;

/** Middle of each flock of pigeons. */
export const FLOCKS = [[-349, 289], [-195, 192], [-42, 10]] as const;
