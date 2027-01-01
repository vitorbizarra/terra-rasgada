import { Color } from 'three';
import type { BufferGeometry } from 'three';
import type { Instrument } from '../../shared/samba.ts';
import type { Item } from '../../shared/things.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { faceTo, loft, tube } from './loft.ts';

/** Things for the hands. */
export type Held = Exclude<Item, 'none'> | 'phone' | 'stick' | 'mallet';

/** Where each instrument is, from the spine of whoever plays it, and how it turns. Strings lean to the left. */
export const PLACED: Record<Instrument, { at: Point; turn: Point; scale: number }> = {
  guitar: { at: [0.07, 0.17, -0.24], turn: [-0.12, 0, 1.22], scale: 1 },
  cavaco: { at: [0.06, 0.24, -0.2], turn: [-0.12, 0, 1.15], scale: 0.66 },
  pandeiro: { at: [-0.03, 0.27, -0.37], turn: [0.5, 0, -0.15], scale: 1 },
  surdo: { at: [0, -0.02, -0.4], turn: [0, 0, 0], scale: 1 },
  tamborim: { at: [-0.1, 0.32, -0.36], turn: [0.55, 0, -0.35], scale: 1 },
  cuica: { at: [-0.06, 0.16, -0.27], turn: [0, 0.25, 1.45], scale: 1 },
  agogo: { at: [-0.1, 0.3, -0.36], turn: [0.35, 0, 0.1], scale: 1 },
  timbal: { at: [0, -0.33, -0.36], turn: [0.12, 0, 0], scale: 1 },
  atabaque: { at: [0, -0.58, -0.38], turn: [0, 0, 0], scale: 1 },
};

/** Half the height of the drums that stand on the ground. */
export const TALL = { timbal: 0.35, atabaque: 0.42 } as const;

const c = (hex: number): Color => new Color(hex);
const PAPER = c(0xf4efe4), CARD = c(0xb98a58), WOOD = c(0xc98a45), DARK_WOOD = c(0x5a3018), STEEL = c(0xd8dcdc), SKIN = c(0xf6f1e2), BLACK = c(0x1b1c20);

/** Round thing, from the bottom to the top: height and radius of each level. */
function turned(g: GeometryBuilder, levels: [y: number, r: number][], colors: Color[], x = 0, z = 0): void {
  loft(g, levels.map(([y, r]) => ({ y, x: r, z: r, cx: x, cz: z })), (_, level) => colors[Math.min(level, colors.length - 1)]!);
}

/** A drum around the axis Y, with its skin on top. `y` is the middle. */
function drum(g: GeometryBuilder, r: number, height: number, shell: Color, hoop: Color, y = 0): void {
  const top = y + height / 2, low = y - height / 2, lip = Math.min(0.016, height * 0.2);
  turned(g, [[low, r], [low + lip, r * 1.03], [top - lip, r * 1.03], [top, r]], [hoop, shell, hoop]);
  const disc = Array.from({ length: 16 }, (_, i): Point => [Math.cos((i / 16) * 6.2832) * r * 0.94, top + 0.002, Math.sin((i / 16) * 6.2832) * r * 0.94]);
  faceTo(g, disc, SKIN, 0, 1, 0);
}
/** Open, with the hand on the crook. The canopy is over the head, and not over the hand. */
const umbrella = (cloth: number) => (g: GeometryBuilder): void => {
  const x = -0.14, z = 0.14, n = 8, top = 0.86, rim = 0.62, r = 0.58;
  tube(g, [[0, -0.07, 0], [0, 0, 0], [x, top + 0.05, z]], 0.008, STEEL);
  tube(g, [[0, 0.03, 0], [0, -0.07, 0], [0.03, -0.1, 0]], 0.013, DARK_WOOD);
  const at = (i: number, out: number, y: number): Point => [x + Math.cos((i / n) * 6.2832) * out, y, z + Math.sin((i / n) * 6.2832) * out];
  for (let i = 0; i < n; i++) {
    const color = new Color(cloth).multiplyScalar(i % 2 ? 0.86 : 1);
    const inner: Point[] = [[x, top, z], at(i, r * 0.55, top - 0.07), at(i + 1, r * 0.55, top - 0.07)], outer: Point[] = [at(i, r * 0.55, top - 0.07), at(i, r, rim), at(i + 1, r, rim), at(i + 1, r * 0.55, top - 0.07)];
    for (const face of [inner, outer]) {
      faceTo(g, face, color, 0, 1, 0);
      faceTo(g, face, color.clone().multiplyScalar(0.6), 0, -1, 0);
    }
  }
};
const drawGuitar = (g: GeometryBuilder): void => DRAWINGS.guitar(g);

/** Each one is held at the origin, with its top up. */
const DRAWINGS: Record<Held, (g: GeometryBuilder) => void> = {
  coffee(g) {
    turned(g, [[-0.05, 0.028], [-0.015, 0.032], [0.03, 0.036], [0.06, 0.039], [0.072, 0.036]], [PAPER, c(0x9c5a30), PAPER, c(0x4a2a18)]);
  },
  soda(g) {
    turned(g, [[-0.065, 0.026], [-0.055, 0.033], [-0.01, 0.033], [0.035, 0.033], [0.055, 0.033], [0.066, 0.026]], [STEEL, c(0x2f8a3e), c(0xd3322c), c(0x2f8a3e), STEEL]);
  },
  water(g) {
    turned(g, [[-0.09, 0.03], [-0.02, 0.032], [0.03, 0.032], [0.07, 0.03], [0.1, 0.013], [0.125, 0.013]], [c(0xbfe0ec), c(0x2f78b8), c(0xbfe0ec), c(0xbfe0ec), c(0x2f78b8)]);
  },
  cane(g) {
    turned(g, [[-0.07, 0.03], [0.055, 0.04], [0.075, 0.041]], [c(0xb9c45a), c(0xe4ecc0)]);
    tube(g, [[0.01, 0.05, 0], [0.03, 0.15, 0.01]], 0.005, c(0xe0453a));
  },
  beer(g) {
    const glass = c(0x6b3a16), label = c(0xf0c23a);
    turned(g, [[-0.1, 0.029], [-0.05, 0.031], [0.02, 0.031], [0.045, 0.03], [0.085, 0.013], [0.135, 0.012], [0.138, 0.015], [0.15, 0.015]], [glass, label, glass, glass, glass, label, label]);
  },
  copao(g) {
    // A tall clear cup, full to the ice, with a straw.
    turned(g, [[-0.09, 0.035], [-0.07, 0.037], [0.055, 0.048], [0.085, 0.05], [0.092, 0.052]], [c(0xd8892a), c(0xe8a63a), c(0xf2cf86), PAPER]);
    for (const [x, z, y] of [[-0.02, 0.014, 0.096], [0.02, -0.012, 0.1], [-0.008, -0.024, 0.092]] as const) addBox(g, [x, y, z], [0.026, 0.026, 0.026], c(0xe4f3f6));
    tube(g, [[0.015, 0.05, 0.015], [0.04, 0.19, 0.02]], 0.005, c(0x2a2a30));
  },
  caipirinha(g) {
    turned(g, [[-0.05, 0.034], [-0.035, 0.036], [0.03, 0.041], [0.045, 0.042]], [c(0xe8efe0), c(0xc4d98a), c(0xe8efe0)]);
    addBox(g, [-0.01, 0.048, 0.008], [0.026, 0.024, 0.026], c(0xe4f3f6));
    // A slice of lime on the rim.
    turned(g, [[0.04, 0.02], [0.048, 0.02]], [c(0x5f9a34)], 0.034);
    tube(g, [[0, 0.02, -0.01], [-0.02, 0.12, -0.014]], 0.004, c(0xe0453a));
  },
  cachaca(g) {
    turned(g, [[-0.035, 0.018], [-0.022, 0.019], [0.022, 0.024], [0.035, 0.025]], [c(0xdfe9ea), c(0xe9d9a0), c(0xdfe9ea)]);
  },
  snack(g) {
    turned(g, [[-0.045, 0.034], [-0.015, 0.044], [0.02, 0.04], [0.06, 0.02], [0.085, 0.006]], [PAPER, c(0xc9812f), c(0xb8702a), c(0xa9631f)]);
  },
  pastel(g) {
    // Half of it is still in the paper.
    addBox(g, [0, 0.03, 0], [0.085, 0.15, 0.022], c(0xd9a04a));
    for (const y of [-0.04, 0, 0.04, 0.08]) addBox(g, [0.045, y, 0], [0.012, 0.018, 0.016], c(0xb87a2c));
    addBox(g, [0, -0.03, 0], [0.095, 0.075, 0.03], PAPER);
  },
  apple(g) {
    turned(g, [[-0.036, 0.018], [-0.022, 0.036], [0.01, 0.042], [0.03, 0.034], [0.036, 0.014]], [c(0xa8242a), c(0xc8312b), c(0xd6483a)]);
    addBox(g, [0, 0.045, 0], [0.006, 0.026, 0.006], DARK_WOOD);
  },
  icecream(g) {
    addBox(g, [0, -0.02, 0], [0.018, 0.09, 0.008], c(0xd9b483));
    loft(g, [{ y: 0.02, x: 0.03, z: 0.014 }, { y: 0.1, x: 0.031, z: 0.015 }, { y: 0.128, x: 0.017, z: 0.01 }], c(0x7a3a92));
  },
  flower(g) {
    tube(g, [[0, -0.12, 0], [0.006, 0.05, 0], [0, 0.17, 0]], 0.007, c(0x4d8a3a));
    for (const s of [-1, 1]) faceTo(g, [[0, 0.02, 0], [s * 0.05, 0.05, -0.01], [s * 0.085, 0.09, 0], [s * 0.04, 0.075, 0.012]], c(0x5f9a44), 0, 0, -1);
    const petals = 12, at = (a: number, r: number, z: number): Point => [Math.cos(a) * r, 0.19 + Math.sin(a) * r, z];
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2, w = Math.PI / petals;
      const petal: Point[] = [at(a - w, 0.03, 0), at(a - w * 0.7, 0.065, -0.006), at(a, 0.088, 0.004), at(a + w * 0.7, 0.065, -0.006), at(a + w, 0.03, 0)];
      faceTo(g, petal, c(i % 2 ? 0xf5bd2a : 0xeaa61c), 0, 0, -1);
      faceTo(g, petal, c(0xd99a1c), 0, 0, 1);
    }
    const disc = Array.from({ length: 9 }, (_, i): Point => at((i / 9) * Math.PI * 2, 0.036, -0.012));
    faceTo(g, disc, c(0x5a3417), 0, 0, -1);
    faceTo(g, disc.map(([x, y]): Point => [x, y, 0.01]), c(0x5f9a44), 0, 0, 1);
  },
  empty(g) {
    // Crushed in the middle.
    turned(g, [[-0.045, 0.027], [-0.01, 0.022], [0.02, 0.031], [0.045, 0.036]], [PAPER, c(0xd8cfbe), c(0xc7bda9)]);
  },
  cavaco: drawGuitar,
  pandeiro(g) {
    drum(g, 0.135, 0.045, c(0xb5382c), STEEL);
    // Pairs of small cymbals, in the holes of the frame.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.2832 + 0.4, x = Math.cos(a) * 0.137, z = Math.sin(a) * 0.137;
      turned(g, [[-0.007, 0.021], [0.007, 0.021]], [c(0xe3c35a)], x, z);
    }
  },
  surdo(g) {
    drum(g, 0.21, 0.42, c(0x2f6f9f), STEEL);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832;
      addBox(g, [Math.cos(a) * 0.222, 0, Math.sin(a) * 0.222], [0.01, 0.38, 0.01], STEEL);
    }
  },
  tamborim: (g) => drum(g, 0.082, 0.045, c(0xe0a52c), STEEL),
  cuica(g) {
    drum(g, 0.095, 0.24, STEEL, c(0x9aa3a6));
    addBox(g, [0, -0.1, 0], [0.008, 0.16, 0.008], CARD);
  },
  agogo(g) {
    // Two bells on one bent rod.
    for (const [x, r, h] of [[-0.05, 0.03, 0.12], [0.06, 0.038, 0.15]] as const) turned(g, [[0.02, r * 0.45], [0.02 + h * 0.5, r * 0.8], [0.02 + h, r]], [c(0xd9a93a), c(0xe8c25a)], x);
    tube(g, [[-0.05, 0.03, 0], [-0.03, -0.05, 0], [0.04, -0.05, 0], [0.06, 0.03, 0]], 0.006, STEEL);
  },
  timbal(g) {
    // A cone, wide at the skin, with its rods.
    turned(g, [[-0.35, 0.1], [-0.33, 0.104], [0.3, 0.166], [0.32, 0.176], [0.35, 0.174]], [STEEL, c(0xe08a2a), c(0xf0b43a), STEEL]);
    faceTo(g, Array.from({ length: 16 }, (_, i): Point => [Math.cos((i / 16) * 6.2832) * 0.165, 0.352, Math.sin((i / 16) * 6.2832) * 0.165]), SKIN, 0, 1, 0);
    for (let i = 0; i < 8; i++) {
      const x = Math.cos((i / 8) * 6.2832), z = Math.sin((i / 8) * 6.2832);
      tube(g, [[x * 0.182, 0.32, z * 0.182], [x * 0.162, 0.1, z * 0.162]], 0.005, STEEL);
    }
  },
  atabaque(g) {
    // Staves with a belly, two iron hoops, the rope of the skin, and the iron stand.
    turned(g, [[-0.32, 0.105], [-0.1, 0.142], [-0.07, 0.146], [0.1, 0.166], [0.13, 0.165], [0.33, 0.148], [0.36, 0.158], [0.4, 0.158], [0.42, 0.146]], [c(0x7a3f1e), BLACK, c(0x8a4a24), BLACK, c(0x7a3f1e), c(0xe2cfa4), c(0xe2cfa4), c(0xe2cfa4)]);
    faceTo(g, Array.from({ length: 16 }, (_, i): Point => [Math.cos((i / 16) * 6.2832) * 0.142, 0.422, Math.sin((i / 16) * 6.2832) * 0.142]), SKIN, 0, 1, 0);
    for (let i = 0; i < 4; i++) {
      const x = Math.cos((i / 4) * 6.2832 + 0.785), z = Math.sin((i / 4) * 6.2832 + 0.785);
      tube(g, [[x * 0.145, -0.1, z * 0.145], [x * 0.17, -0.42, z * 0.17]], 0.008, BLACK);
    }
  },
  umbrella: umbrella(0x2b4a8a),
  redUmbrella: umbrella(0xc23a32),
  yellowUmbrella: umbrella(0xf0b429),
  banner(g) {
    // Cloth on both sides of a pole, higher than the heads, with a fringe and a sun.
    const top = 1.5, low = 0.62, half = 0.4, sides = [-1, 1] as const;
    tube(g, [[0, -0.55, 0], [0, top + 0.1, 0]], 0.014, WOOD);
    tube(g, [[-half - 0.05, top, -0.02], [half + 0.05, top, -0.02]], 0.011, WOOD);
    for (const s of sides) {
      const sheet = (points: [number, number][], color: number, out: number): void => faceTo(g, points.map(([x, y]): Point => [x, y, -0.02 + s * out]), c(color), 0, 0, s);
      sheet([[-half, top], [half, top], [half, low], [0, low - 0.2], [-half, low]], 0xb8502c, 0.004);
      sheet([[-half + 0.05, top - 0.05], [half - 0.05, top - 0.05], [half - 0.05, low + 0.03], [0, low - 0.13], [-half + 0.05, low + 0.03]], 0x2f7d86, 0.007);
      const sun = (i: number, r: number): [number, number] => [Math.cos((i / 24) * 6.2832) * r, 1.05 + Math.sin((i / 24) * 6.2832) * r];
      sheet(Array.from({ length: 12 }, (_, i) => sun(i * 2, 0.15)), 0xf0b43a, 0.01);
      for (let i = 0; i < 24; i += 3) sheet([sun(i - 0.8, 0.17), sun(i + 0.8, 0.17), sun(i, 0.26)], 0xf0b43a, 0.01);
      sheet([[-0.03, 0.84], [0.03, 0.84], [0.014, 1.2], [0, 1.25], [-0.014, 1.2]], 0xf4efe4, 0.013);
    }
    for (let i = 0; i < 9; i++) {
      const x = -half + (i / 8) * half * 2, y = low - 0.2 * (1 - Math.abs(x) / half);
      addBox(g, [x, y - 0.035, -0.02], [0.03, 0.07, 0.008], c(i % 2 ? 0xf0b43a : 0xf4efe4));
    }
  },
  stick: (g) => addBox(g, [0, 0.09, 0], [0.011, 0.26, 0.011], WOOD),
  mallet(g) {
    addBox(g, [0, 0.09, 0], [0.016, 0.26, 0.016], WOOD);
    turned(g, [[0.2, 0.02], [0.215, 0.036], [0.25, 0.036], [0.265, 0.018]], [PAPER]);
  },
  parcel(g) {
    addBox(g, [0, 0.14, 0], [0.36, 0.24, 0.26], CARD);
    addBox(g, [0, 0.14, 0], [0.05, 0.245, 0.265], c(0xe0c795));
    addBox(g, [-0.1, 0.17, -0.131], [0.09, 0.07, 0.004], PAPER);
  },
  phone(g) {
    addBox(g, [0, 0.03, 0], [0.074, 0.15, 0.01], BLACK);
    // The screen looks at whoever holds it, and the lens away.
    addBox(g, [0, 0.03, 0.0055], [0.066, 0.136, 0.002], c(0x8fd3e8));
    addBox(g, [-0.018, 0.082, -0.007], [0.024, 0.03, 0.005], c(0x3a3d46));
  },
  guitar(g) {
    // The neck goes up, and the strings look at -Z.
    const outline = [[-0.09, -0.2], [0.09, -0.2], [0.165, -0.13], [0.165, -0.05], [0.115, 0.03], [0.13, 0.12], [0.075, 0.185], [-0.075, 0.185], [-0.13, 0.12], [-0.115, 0.03], [-0.165, -0.05], [-0.165, -0.13]] as const;
    const half = 0.045;
    const front = outline.map(([x, y]): Point => [x, y, -half]), behind = outline.map(([x, y]): Point => [x, y, half]);
    front.forEach((p, i) => {
      const k = (i + 1) % front.length, q = front[k]!;
      faceTo(g, [p, q, behind[k]!, behind[i]!], DARK_WOOD, p[0] + q[0], p[1] + q[1], 0);
      faceTo(g, [[0, 0, -half], p, q], WOOD, 0, 0, -1);
      faceTo(g, [[0, 0, half], behind[i]!, behind[k]!], c(0x7a4522), 0, 0, 1);
    });
    const ring = (r: number, z: number, color: Color): void => faceTo(g, Array.from({ length: 12 }, (_, i): Point => [Math.cos((i / 12) * 6.2832) * r, 0.06 + Math.sin((i / 12) * 6.2832) * r, -half - z]), color, 0, 0, -1);
    ring(0.056, 0.002, c(0x8a4a22));
    ring(0.045, 0.004, c(0x1d100a));
    addBox(g, [0, -0.09, -half - 0.005], [0.11, 0.022, 0.01], DARK_WOOD);
    addBox(g, [0, 0.355, -half + 0.002], [0.048, 0.4, 0.03], DARK_WOOD);
    for (let i = 0; i < 6; i++) addBox(g, [0, 0.22 + i * 0.055, -half - 0.0145], [0.048, 0.004, 0.003], STEEL);
    addFrustum(g, { y: 0.55, x: 0.028, front: -half - 0.004, back: -half + 0.02 }, { y: 0.66, x: 0.036, front: -half + 0.004, back: -half + 0.026 }, DARK_WOOD);
    for (const s of [-1, 1]) for (const y of [0.575, 0.605, 0.635]) addBox(g, [s * 0.042, y, -half + 0.012], [0.022, 0.012, 0.012], STEEL);
    for (const x of [-0.013, 0, 0.013]) addBox(g, [x, 0.23, -half - 0.018], [0.0022, 0.64, 0.002], c(0xefe9d8));
  },
};

const made = new Map<Held, BufferGeometry>();
/** Shared by everybody, so it is never thrown away. */
export function heldGeometry(kind: Held): BufferGeometry {
  let geometry = made.get(kind);
  if (!geometry) {
    const g = new GeometryBuilder();
    DRAWINGS[kind](g);
    made.set(kind, (geometry = g.build()));
  }
  return geometry;
}
