import { Color } from 'three';
import type { BufferGeometry } from 'three';
import type { Item } from '../../shared/things.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { faceTo, loft, tube } from './loft.ts';

/** Things for the hands. */
export type Held = Exclude<Item, 'none'> | 'phone' | 'guitar';

/** Middle of the guitar from the spine of whoever plays it, and how much its neck leans to the left. */
export const GUITAR = { x: 0.07, y: 0.17, z: -0.24, tilt: 1.22 } as const;

const c = (hex: number): Color => new Color(hex);
const PAPER = c(0xf4efe4), CARD = c(0xb98a58), WOOD = c(0xc98a45), DARK_WOOD = c(0x5a3018), STEEL = c(0xd8dcdc), BLACK = c(0x1b1c20);

/** Round thing, from the bottom to the top: height and radius of each level. */
function turned(g: GeometryBuilder, levels: [y: number, r: number][], colors: Color[], x = 0, z = 0): void {
  loft(g, levels.map(([y, r]) => ({ y, x: r, z: r, cx: x, cz: z })), (_, level) => colors[Math.min(level, colors.length - 1)]!);
}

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
  snack(g) {
    turned(g, [[-0.045, 0.034], [-0.015, 0.044], [0.02, 0.04], [0.06, 0.02], [0.085, 0.006]], [PAPER, c(0xc9812f), c(0xb8702a), c(0xa9631f)]);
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
