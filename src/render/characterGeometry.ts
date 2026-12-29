import { BufferAttribute, Color, IcosahedronGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { choiceOf, colorOf } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { FRONT_SIDES, loft } from './loft.ts';
import type { Ring } from './loft.ts';

/** Joints, standing with the feet at the origin and facing -Z. The right side is +X. */
export const JOINTS = [
  { name: 'hips', parent: -1, at: [0, 0.92, 0] },
  { name: 'spine', parent: 0, at: [0, 1, 0] },
  { name: 'head', parent: 1, at: [0, 1.48, 0] },
  { name: 'armL', parent: 1, at: [-0.215, 1.39, 0] },
  { name: 'armR', parent: 1, at: [0.215, 1.39, 0] },
  { name: 'forearmL', parent: 3, at: [-0.24, 1.12, 0] },
  { name: 'forearmR', parent: 4, at: [0.24, 1.12, 0] },
  { name: 'legL', parent: 0, at: [-0.092, 0.9, 0] },
  { name: 'legR', parent: 0, at: [0.092, 0.9, 0] },
  { name: 'shinL', parent: 7, at: [-0.097, 0.49, 0] },
  { name: 'shinR', parent: 8, at: [0.097, 0.49, 0] },
] as const satisfies readonly { name: string; parent: number; at: Point }[];
export type Joint = (typeof JOINTS)[number]['name'];
const jointIndex = (name: Joint): number => JOINTS.findIndex((j) => j.name === name);

const EYE = new Color(0x241a17);
const SOLE = new Color(0xece6da);
const FRAME = new Color(0x2a2728);
const LENS = new Color(0xb9d3dc);
const DARK_LENS = new Color(0x1d2226);
const WHITE = new Color(0xf6f5f1);
const shade = (c: Color, k: number): Color => c.clone().multiplyScalar(k);

const BUILD = { slim: 0.89, medium: 1, broad: 1.15 } as const;

/** One mesh for the whole body. Each part follows a single joint. */
export function buildCharacter(look: Look): BufferGeometry {
  const g = new GeometryBuilder();
  const owners: number[] = [];
  const on = (joint: Joint, draw: () => void): void => {
    draw();
    while (owners.length < g.vertexCount) owners.push(jointIndex(joint));
  };
  const skin = new Color(colorOf(look, 'skin'));
  const hair = new Color(colorOf(look, 'hairColor'));
  const w = BUILD[choiceOf(look, 'build')];

  addLegs(g, on, look, skin, w);
  addTorso(g, on, look, skin, w);
  addArms(g, on, look, skin, w);
  on('head', () => {
    addHead(g, look, skin, hair);
    addHair(g, look, hair);
    addHat(g, look);
  });

  const geometry = g.build();
  const index = new Uint8Array(owners.length * 4);
  const weight = new Uint8Array(owners.length * 4);
  owners.forEach((joint, i) => {
    index[i * 4] = joint;
    weight[i * 4] = 255;
  });
  geometry.setAttribute('skinIndex', new BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4, true));
  return geometry;
}

type On = (joint: Joint, draw: () => void) => void;

function addLegs(g: GeometryBuilder, on: On, look: Look, skin: Color, w: number): void {
  const kind = choiceOf(look, 'bottom');
  const cloth = new Color(colorOf(look, 'bottomColor'));
  const shoe = new Color(colorOf(look, 'shoeColor'));
  for (const s of [-1, 1]) {
    const [leg, shin] = s < 0 ? (['legL', 'shinL'] as const) : (['legR', 'shinR'] as const);
    const ring = (y: number, x: number, z: number, cx = 0.095): Ring => ({ y, x: x * w, z: z * w, cx: s * cx * w });
    const thigh = kind === 'skirt' ? skin : cloth;
    on(leg, () => {
      if (kind === 'shorts') {
        loft(g, [ring(0.45, 0.056, 0.062), ring(0.6, 0.064, 0.07)], skin);
        loft(g, [ring(0.54, 0.09, 0.098), ring(0.74, 0.088, 0.1), ring(0.94, 0.08, 0.098, 0.082)], cloth);
      } else {
        loft(g, [ring(0.44, 0.058, 0.064), ring(0.52, 0.064, 0.07), ring(0.74, 0.078, 0.09), ring(0.94, 0.08, 0.098, 0.082)], thigh);
      }
    });
    on(shin, () => {
      const covered = kind === 'trousers';
      loft(g, [ring(covered ? 0.07 : 0.09, covered ? 0.058 : 0.04, covered ? 0.066 : 0.046), ring(0.36, 0.057, covered ? 0.066 : 0.068), ring(0.53, 0.055, 0.06)], covered ? cloth : skin);
      if (!covered) loft(g, [ring(0.09, 0.046, 0.052), ring(0.17, 0.047, 0.053)], WHITE);
      // Sneaker: sole, upper and toe cap.
      const x = s * 0.1 * w;
      const foot = (y: number, half: number, front: number, back: number): { y: number; x: number; front: number; back: number } => ({ y, x: half, front, back });
      const at = new GeometryBuilder();
      addFrustum(at, foot(0, 0.05, -0.185, 0.085), foot(0.035, 0.054, -0.19, 0.088), SOLE);
      addFrustum(at, foot(0.035, 0.052, -0.18, 0.082), foot(0.085, 0.047, -0.13, 0.076), shoe);
      addFrustum(at, foot(0.085, 0.047, -0.1, 0.076), foot(0.125, 0.044, -0.05, 0.068), shade(shoe, 0.85));
      addBox(at, [0, 0.09, -0.088], [0.05, 0.018, 0.075], SOLE);
      g.append(at, x, 0, 0);
    });
  }
  on('hips', () => {
    loft(g, [{ y: 0.85, x: 0.13 * w, z: 0.095 * w }, { y: 0.93, x: 0.163 * w, z: 0.11 * w }, { y: 1.02, x: 0.155 * w, z: 0.103 * w }], cloth);
    if (kind === 'skirt') loft(g, [{ y: 0.6, x: 0.27 * w, z: 0.28 * w }, { y: 0.8, x: 0.215 * w, z: 0.19 * w }, { y: 0.98, x: 0.162 * w, z: 0.11 * w }], (side) => (side % 2 ? cloth : shade(cloth, 0.9)));
  });
}

function addTorso(g: GeometryBuilder, on: On, look: Look, skin: Color, w: number): void {
  const kind = choiceOf(look, 'top');
  const cloth = new Color(colorOf(look, 'topColor'));
  const dark = shade(cloth, 0.72);
  const loose = kind === 'hoodie' || kind === 'jacket' ? 1.09 : 1;
  const ring = (y: number, x: number, z: number, k = loose): Ring => ({ y, x: x * w * k, z: z * w * k });
  const light = cloth.r + cloth.g + cloth.b > 1.6;
  const second = light ? new Color(0xb8502c) : WHITE;
  const paint = (side: number, level: number): Color => {
    if (kind === 'striped') return level % 2 ? second : cloth;
    if (kind === 'plaid') return (side + level) % 2 ? cloth : (side % 2 ? dark : shade(cloth, 0.86));
    return cloth;
  };
  on('spine', () => {
    const body = [ring(0.95, 0.166, 0.115), ring(1.02, 0.158, 0.109), ring(1.09, 0.161, 0.11), ring(1.16, 0.172, 0.114), ring(1.23, 0.185, 0.119), ring(1.3, 0.195, 0.121), ring(1.37, 0.19, 0.112)];
    loft(g, body, paint);
    loft(g, [ring(1.37, 0.19, 0.112), ring(1.42, 0.15, 0.092), ring(1.455, 0.085, 0.07)], kind === 'tank' ? skin : paint(1, 0));
    loft(g, [{ y: 1.42, x: 0.056, z: 0.058, cz: 0.012 }, { y: 1.55, x: 0.052, z: 0.055, cz: 0.012 }], skin);
    const front = -0.121 * w * loose;
    if (kind === 'tank') for (const s of [-1, 1]) addBox(g, [s * 0.095 * w, 1.4, 0], [0.045, 0.075, 0.2 * w], cloth);
    if (kind === 'plaid' || kind === 'jacket') {
      const wide = kind === 'jacket' ? 0.075 : 0.022;
      addBox(g, [0, 1.17, front], [wide, 0.42, 0.012], kind === 'jacket' ? WHITE : dark);
      for (const s of [-1, 1]) addBox(g, [s * 0.05, 1.445, -0.055], [0.065, 0.045, 0.05], dark);
      if (kind === 'jacket') for (const s of [-1, 1]) addBox(g, [s * 0.1 * w, 1.07, front * 0.96], [0.075, 0.012, 0.03], dark);
    }
    if (kind === 'hoodie') {
      addFrustum(g, { y: 1.02, x: 0.115 * w, front: front - 0.008, back: 0 }, { y: 1.14, x: 0.08 * w, front: front - 0.008, back: 0 }, dark);
      loft(g, [{ y: 1.36, x: 0.1, z: 0.05, cz: 0.105 }, { y: 1.44, x: 0.125, z: 0.07, cz: 0.09 }, { y: 1.51, x: 0.1, z: 0.05, cz: 0.095 }], dark);
      for (const s of [-1, 1]) addBox(g, [s * 0.03, 1.35, front], [0.01, 0.12, 0.012], WHITE);
    }
    if (choiceOf(look, 'backpack') === 'worn') {
      const pack = new Color(0xb8502c), strap = new Color(0x4a2c20);
      const z = 0.118 * w * loose;
      addFrustum(g, { y: 1, x: 0.135, front: z, back: z + 0.15 }, { y: 1.32, x: 0.13, front: z - 0.01, back: z + 0.13 }, pack);
      addFrustum(g, { y: 1.32, x: 0.13, front: z - 0.01, back: z + 0.13 }, { y: 1.39, x: 0.09, front: z - 0.02, back: z + 0.07 }, shade(pack, 0.85));
      addBox(g, [0, 1.1, z + 0.155], [0.18, 0.13, 0.04], shade(pack, 0.85));
      for (const s of [-1, 1]) addBox(g, [s * 0.11 * w, 1.27, front * 0.98], [0.035, 0.24, 0.016], strap);
    }
  });
}

function addArms(g: GeometryBuilder, on: On, look: Look, skin: Color, w: number): void {
  const kind = choiceOf(look, 'top');
  const cloth = new Color(colorOf(look, 'topColor'));
  const long = kind === 'hoodie' || kind === 'jacket' || kind === 'plaid';
  const loose = kind === 'hoodie' || kind === 'jacket' ? 1.12 : 1;
  for (const s of [-1, 1]) {
    const [arm, forearm] = s < 0 ? (['armL', 'forearmL'] as const) : (['armR', 'forearmR'] as const);
    // Broad bodies carry the arms further out. The joints stay where they are.
    const out = (w - 1) * 0.16;
    const ring = (y: number, r: number, cx: number): Ring => ({ y, x: r * w, z: r * 1.1 * w, cx: s * (cx + out) });
    on(arm, () => {
      loft(g, [ring(1.09, 0.042, 0.241), ring(1.24, 0.046, 0.232), ring(1.38, 0.054, 0.214), ring(1.43, 0.032, 0.198)], long ? cloth : skin);
      if (!long && kind !== 'tank') loft(g, [ring(1.21, 0.06, 0.236), ring(1.38, 0.064, 0.212), ring(1.44, 0.036, 0.192)], cloth);
    });
    on(forearm, () => {
      loft(g, [ring(0.885, 0.03, 0.247), ring(1.03, 0.04, 0.245), ring(1.14, 0.042, 0.24)], skin);
      if (long) loft(g, [ring(0.89, 0.044 * loose, 0.247), ring(1.15, 0.048 * loose, 0.24)], cloth);
      if (long) loft(g, [ring(0.875, 0.041 * loose, 0.247), ring(0.91, 0.042 * loose, 0.247)], shade(cloth, 0.72));
      // Hand and thumb.
      loft(g, [{ y: 0.785, x: 0.018, z: 0.032, cx: s * (0.243 + out) }, { y: 0.83, x: 0.024, z: 0.044, cx: s * (0.245 + out) }, { y: 0.895, x: 0.022, z: 0.034, cx: s * (0.247 + out) }], skin);
      addBox(g, [s * (0.236 + out), 0.85, -0.046], [0.022, 0.055, 0.024], skin);
    });
  }
}

const HEAD: Ring[] = [
  { y: 1.5, x: 0.062, z: 0.082, cz: -0.012 }, { y: 1.535, x: 0.088, z: 0.108, cz: -0.004 }, { y: 1.6, x: 0.104, z: 0.122 },
  { y: 1.68, x: 0.109, z: 0.126 }, { y: 1.74, x: 0.094, z: 0.108, cz: 0.004 }, { y: 1.775, x: 0.052, z: 0.062, cz: 0.006 },
];
/** Depth of the face at the height of the eyes. */
const FACE = -0.1245;
/** The head, a little larger, between two heights. */
const shell = (from: number, to: number, k: number): Ring[] => {
  const at = (y: number): Ring => {
    const i = Math.max(1, HEAD.findIndex((r) => r.y >= y));
    const a = HEAD[i - 1]!, b = HEAD[i]!;
    const t = (y - a.y) / (b.y - a.y);
    const mix = (p = 0, q = 0): number => p + (q - p) * t;
    return { y, x: mix(a.x, b.x) * k, z: mix(a.z, b.z) * k, cz: mix(a.cz, b.cz) };
  };
  return [at(from), ...HEAD.filter((r) => r.y > from + 0.005 && r.y < to - 0.005).map((r) => at(r.y)), at(to)];
};
const BACK_SIDES = [1, 2, 3, 4, 5];

function addHead(g: GeometryBuilder, look: Look, skin: Color, hair: Color): void {
  loft(g, HEAD, skin);
  const brow = choiceOf(look, 'hair') === 'none' ? shade(skin, 0.6) : shade(hair, 0.9);
  for (const s of [-1, 1]) {
    addBox(g, [s * 0.112, 1.615, 0.012], [0.02, 0.052, 0.034], shade(skin, 0.93));
    addBox(g, [s * 0.04, 1.628, FACE], [0.034, 0.024, 0.006], WHITE);
    addBox(g, [s * 0.038, 1.628, FACE - 0.003], [0.017, 0.024, 0.006], EYE);
    addBox(g, [s * 0.041, 1.655, FACE - 0.002], [0.042, 0.009, 0.01], brow);
  }
  addFrustum(g, { y: 1.584, x: 0.015, front: FACE - 0.02, back: FACE + 0.02 }, { y: 1.632, x: 0.008, front: FACE - 0.004, back: FACE + 0.02 }, shade(skin, 0.94));
  addBox(g, [0, 1.557, FACE + 0.008], [0.044, 0.008, 0.012], shade(skin, 0.62));

  const beard = choiceOf(look, 'beard');
  if (beard !== 'none' && beard !== 'goatee') addBox(g, [0, 1.573, FACE + 0.003], [0.064, 0.014, 0.02], hair);
  if (beard === 'goatee') addFrustum(g, { y: 1.488, x: 0.018, front: -0.112, back: -0.06 }, { y: 1.545, x: 0.032, front: -0.122, back: -0.06 }, hair);
  if (beard === 'full') {
    loft(g, shell(1.5, 1.545, 1.09), hair);
    loft(g, shell(1.545, 1.63, 1.05), hair, [0, 1, 5, 6]);
  }

  const glasses = choiceOf(look, 'glasses');
  if (glasses !== 'none') {
    const z = FACE - 0.014;
    for (const s of [-1, 1]) {
      addBox(g, [s * 0.043, 1.627, z], [0.064, 0.044, 0.008], FRAME);
      addBox(g, [s * 0.043, 1.627, z - 0.004], [0.05, 0.031, 0.006], glasses === 'dark' ? DARK_LENS : LENS);
      addBox(g, [s * 0.113, 1.636, -0.058], [0.007, 0.009, 0.14], FRAME);
    }
    addBox(g, [0, 1.634, z], [0.03, 0.009, 0.008], FRAME);
  }
}

function blob(g: GeometryBuilder, color: Color, r: number, x: number, y: number, z: number, detail = 1): void {
  const p = new IcosahedronGeometry(r, detail).getAttribute('position');
  const at = (k: number): Point => [p.getX(k) + x, p.getY(k) + y, p.getZ(k) + z];
  for (let i = 0; i < p.count; i += 3) g.face([at(i), at(i + 1), at(i + 2)], color);
}

function addHair(g: GeometryBuilder, look: Look, hair: Color): void {
  const wanted = choiceOf(look, 'hair');
  if (wanted === 'none') return;
  const covered = choiceOf(look, 'hat') !== 'none';
  // What does not fit under a hat is replaced by short hair.
  const kind = covered && (wanted === 'bun' || wanted === 'mohawk') ? 'short' : wanted;
  if (kind === 'buzz' || kind === 'mohawk') {
    loft(g, shell(1.69, 1.77, 1.03), hair);
    loft(g, shell(1.6, 1.69, 1.03), hair, BACK_SIDES);
    if (kind === 'mohawk') for (let i = 0; i < 6; i++) addFrustum(g, { y: 1.75 - Math.max(0, i - 3) * 0.055, x: 0.02, front: -0.1 + i * 0.043, back: -0.05 + i * 0.043 }, { y: 1.86 - Math.max(0, i - 3) * 0.05, x: 0.009, front: -0.085 + i * 0.045, back: -0.05 + i * 0.045 }, hair);
    return;
  }
  const down = kind === 'long' ? 1.56 : 1.575;
  loft(g, shell(1.685, 1.772, 1.11).map((r) => ({ ...r, y: r.y + (r.y > 1.7 ? 0.018 : 0) })), hair);
  loft(g, shell(down, 1.685, 1.11), hair, [2, 3, 4]);
  loft(g, shell(1.62, 1.685, 1.09), hair, [1, 5]);
  if (kind === 'short' && !covered) addFrustum(g, { y: 1.695, x: 0.085, front: -0.146, back: -0.05 }, { y: 1.79, x: 0.07, front: -0.115, back: 0 }, hair);
  if (kind === 'long') {
    loft(g, [{ y: 1.33, x: 0.1, z: 0.035, cz: 0.135 }, { y: 1.45, x: 0.125, z: 0.05, cz: 0.105 }, { y: 1.6, x: 0.123, z: 0.07, cz: 0.07 }], hair);
    for (const s of [-1, 1]) loft(g, [{ y: 1.42, x: 0.016, z: 0.035, cx: s * 0.112, cz: 0.02 }, { y: 1.69, x: 0.018, z: 0.06, cx: s * 0.114, cz: 0.02 }], hair);
  }
  if (kind === 'ponytail') loft(g, [{ y: 1.32, x: 0.016, z: 0.016, cz: 0.2 }, { y: 1.45, x: 0.04, z: 0.036, cz: 0.195 }, { y: 1.6, x: 0.036, z: 0.034, cz: 0.17 }, { y: 1.68, x: 0.02, z: 0.03, cz: 0.13 }], hair);
  if (kind === 'bun') blob(g, hair, 0.066, 0, 1.8, 0.075);
  if (kind === 'curly') {
    const top = covered ? [] : [[0, 1.79, -0.07], [0.065, 1.785, -0.03], [-0.065, 1.785, -0.03], [0.05, 1.8, 0.05], [-0.05, 1.8, 0.05]];
    for (const [x, y, z] of [...top, [0.105, 1.7, 0.03], [-0.105, 1.7, 0.03], [0.09, 1.62, 0.085], [-0.09, 1.62, 0.085], [0, 1.68, 0.125], [0, 1.59, 0.115]] as Point[]) blob(g, hair, 0.056, x, y, z, 0);
  }
  if (kind === 'afro') {
    if (!covered) blob(g, hair, 0.19, 0, 1.755, 0.045);
    else for (const [x, z] of [[0.115, 0.035], [-0.115, 0.035], [0.065, 0.11], [-0.065, 0.11]] as const) blob(g, hair, 0.072, x, 1.63, z);
  }
}

function addHat(g: GeometryBuilder, look: Look): void {
  const kind = choiceOf(look, 'hat');
  if (kind === 'none') return;
  const color = new Color(colorOf(look, 'hatColor'));
  const band = shade(color, 0.62);
  const ring = (y: number, x: number, z: number, cz = 0): Ring => ({ y, x, z, cz });
  if (kind === 'straw') {
    loft(g, [ring(1.7, 0.25, 0.27), ring(1.692, 0.13, 0.15), ring(1.715, 0.13, 0.15)], color);
    loft(g, [ring(1.7, 0.25, 0.27), ring(1.715, 0.13, 0.15)], color, [0, 1, 2, 3, 4, 5, 6, 7]);
    loft(g, [ring(1.71, 0.128, 0.146), ring(1.745, 0.126, 0.143)], band);
    loft(g, [ring(1.745, 0.125, 0.142), ring(1.82, 0.112, 0.125), ring(1.84, 0.07, 0.08)], color);
  } else if (kind === 'bucket') {
    loft(g, [ring(1.655, 0.178, 0.196), ring(1.715, 0.128, 0.146)], (side) => (side % 2 ? color : shade(color, 0.93)));
    loft(g, [ring(1.715, 0.127, 0.145), ring(1.73, 0.126, 0.144)], band);
    loft(g, [ring(1.73, 0.126, 0.144), ring(1.825, 0.104, 0.118)], color);
  } else if (kind === 'beanie') {
    loft(g, [ring(1.665, 0.126, 0.144), ring(1.71, 0.128, 0.146)], band);
    loft(g, [ring(1.71, 0.123, 0.141), ring(1.79, 0.106, 0.122, 0.008), ring(1.835, 0.06, 0.07, 0.014)], color);
    blob(g, band, 0.034, 0, 1.85, 0.014, 0);
  } else {
    const way = kind === 'backwards' ? -1 : 1;
    loft(g, [ring(1.68, 0.122, 0.14), ring(1.74, 0.12, 0.138), ring(1.8, 0.09, 0.105), ring(1.818, 0.045, 0.052)], (side) => (FRONT_SIDES.includes(way > 0 ? side : (side + 4) % 8) ? color : shade(color, 0.88)));
    const peak = { front: way > 0 ? -0.25 : 0.1, back: way > 0 ? -0.1 : 0.25 };
    addFrustum(g, { y: 1.678, x: 0.078, ...peak }, { y: 1.696, x: 0.088, ...peak }, band);
    addBox(g, [0, 1.822, 0], [0.024, 0.012, 0.024], band);
  }
}
