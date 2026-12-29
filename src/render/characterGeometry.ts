import { BufferAttribute, Color, IcosahedronGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { choiceOf, colorOf, coversHair, isDress } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { FRONT_SIDES, faceTo, loft, tube } from './loft.ts';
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

const LASH = new Color(0x1e1512);
const TEETH = new Color(0xf7f3ec);
const GOLD = new Color(0xd9a941);
const SOLE = new Color(0xece6da);
const FRAME = new Color(0x2a2728);
const LENS = new Color(0xb9d3dc);
const DARK_LENS = new Color(0x1d2226);
const WHITE = new Color(0xf6f5f1);
const shade = (c: Color, k: number): Color => c.clone().multiplyScalar(k);

const BUILD = { slim: 0.89, medium: 1, broad: 1.15 } as const;
export const HEIGHT = { short: 0.94, medium: 1, tall: 1.06 } as const;

/** What tells one figure from the other, as parts of the usual sizes. */
interface Figure { arm: number; leg: number; neck: number; /** How far the arms move in. */ narrow: number; torso: Ring[]; bust: Ring[]; head: Ring[] }
const TORSO: Ring[] = [
  { y: 0.95, x: 0.166, z: 0.115 }, { y: 1.02, x: 0.158, z: 0.109 }, { y: 1.09, x: 0.161, z: 0.11 }, { y: 1.16, x: 0.172, z: 0.114 },
  { y: 1.23, x: 0.185, z: 0.119 }, { y: 1.3, x: 0.195, z: 0.121 }, { y: 1.37, x: 0.19, z: 0.112 }, { y: 1.42, x: 0.15, z: 0.092 }, { y: 1.455, x: 0.085, z: 0.07 },
];
const HEAD: Ring[] = [
  { y: 1.5, x: 0.062, z: 0.082, cz: -0.012 }, { y: 1.535, x: 0.088, z: 0.108, cz: -0.004 }, { y: 1.6, x: 0.104, z: 0.122 },
  { y: 1.68, x: 0.109, z: 0.126 }, { y: 1.74, x: 0.094, z: 0.108, cz: 0.004 }, { y: 1.775, x: 0.052, z: 0.062, cz: 0.006 },
];
const reshape = (rings: Ring[], x: number[], z: number[]): Ring[] => rings.map((ring, i) => ({ ...ring, x: x[i]!, z: z[i]! }));
const FIGURES: Record<'masculine' | 'feminine', Figure> = {
  masculine: { arm: 1, leg: 1, neck: 1, narrow: 0, torso: TORSO, bust: [], head: HEAD },
  feminine: {
    arm: 0.84, leg: 0.95, neck: 0.84, narrow: 0.02,
    torso: reshape(TORSO, [0.174, 0.152, 0.137, 0.143, 0.157, 0.166, 0.163, 0.13, 0.075], [0.12, 0.104, 0.095, 0.099, 0.107, 0.11, 0.103, 0.086, 0.066]),
    bust: [{ y: 1.17, x: 0.11, z: 0.03, cz: -0.075 }, { y: 1.225, x: 0.134, z: 0.056, cz: -0.093 }, { y: 1.285, x: 0.132, z: 0.05, cz: -0.09 }, { y: 1.36, x: 0.1, z: 0.025, cz: -0.08 }],
    head: reshape(HEAD, [0.046, 0.078, 0.101, 0.108, 0.094, 0.052], [0.078, 0.105, 0.121, 0.126, 0.108, 0.062]),
  },
};

/** Value between two rings, at one height. */
function sectionAt(rings: Ring[], y: number): Ring {
  const i = Math.min(rings.length - 1, Math.max(1, rings.findIndex((r) => r.y >= y)));
  const a = rings[i - 1]!, b = rings[i]!, t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
  const mix = (p = 0, q = 0): number => p + (q - p) * t;
  return { y, x: mix(a.x, b.x), z: mix(a.z, b.z), cz: mix(a.cz, b.cz) };
}
/** Rings from one height to another, exactly. */
const between = (rings: Ring[], from: number, to: number): Ring[] => [sectionAt(rings, from), ...rings.filter((r) => r.y > from + 0.004 && r.y < to - 0.004), sectionAt(rings, to)];

/** Vertices of a skirt, which goes with both legs. */
const SKIRT = -1;

/** One mesh for the whole body. Each part follows a single joint. */
export function buildCharacter(look: Look): BufferGeometry {
  const g = new GeometryBuilder();
  const owners: number[] = [];
  const on: On = (joint, draw: () => void): void => {
    draw();
    while (owners.length < g.vertexCount) owners.push(joint === 'skirt' ? SKIRT : jointIndex(joint));
  };
  const skin = new Color(colorOf(look, 'skin'));
  const hair = new Color(colorOf(look, 'hairColor'));
  const w = BUILD[choiceOf(look, 'build')];
  const figure = FIGURES[choiceOf(look, 'figure')];

  addLegs(g, on, look, skin, w, figure);
  addTorso(g, on, look, skin, w, figure);
  addArms(g, on, look, skin, w, figure);
  on('head', () => {
    addHead(g, look, skin, hair, figure);
    addHair(g, look, hair, figure.head);
    addHat(g, look, figure.head);
    addEarrings(g, look);
  });

  const geometry = g.build();
  const index = new Uint8Array(owners.length * 4);
  const weight = new Uint8Array(owners.length * 4);
  const at = geometry.getAttribute('position');
  owners.forEach((joint, i) => {
    if (joint === SKIRT) {
      // The lower, the more it follows the leg of its side.
      const loose = Math.min(1, Math.max(0, (0.95 - at.getY(i)) / 0.4)) * 0.84;
      const right = Math.min(1, Math.max(0, 0.5 + at.getX(i) / 0.3));
      const parts = [Math.round(255 * loose * (1 - right)), Math.round(255 * loose * right)] as const;
      index.set([0, jointIndex('legL'), jointIndex('legR'), 0], i * 4);
      weight.set([255 - parts[0] - parts[1], ...parts, 0], i * 4);
      return;
    }
    index[i * 4] = joint;
    weight[i * 4] = 255;
  });
  geometry.setAttribute('skinIndex', new BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4, true));
  return geometry;
}

type On = (joint: Joint | 'skirt', draw: () => void) => void;

/** Garments for the legs: how far they reach, and how wide they are at the thigh, the knee and the ankle. */
const LEGWEAR = {
  trousers: { from: 0.07, thigh: 1, knee: 1, ankle: 1 },
  leggings: { from: 0.1, thigh: 0.93, knee: 0.86, ankle: 0.72 },
  flared: { from: 0.05, thigh: 0.97, knee: 0.98, ankle: 1.75 },
  cargo: { from: 0.08, thigh: 1.12, knee: 1.2, ankle: 1.08 },
  ripped: { from: 0.09, thigh: 0.97, knee: 0.95, ankle: 0.86 },
  shorts: { from: 0.54, thigh: 1.12, knee: 1, ankle: 1 },
  hotpants: { from: 0.76, thigh: 1.08, knee: 1, ankle: 1 },
} as const;
/** Skirts: height and half sizes of the hem. */
const SKIRTS = { skirt: [0.6, 0.27, 0.28], miniskirt: [0.7, 0.225, 0.2], longskirt: [0.2, 0.3, 0.32], dress: [0.52, 0.27, 0.28], longdress: [0.13, 0.31, 0.33] } as const;

function addLegs(g: GeometryBuilder, on: On, look: Look, skin: Color, w: number, figure: Figure): void {
  const dress = isDress(look);
  const kind = dress ? (choiceOf(look, 'top') as 'dress' | 'longdress') : choiceOf(look, 'bottom');
  const cloth = new Color(colorOf(look, dress ? 'topColor' : 'bottomColor'));
  const wear = kind in LEGWEAR ? LEGWEAR[kind as keyof typeof LEGWEAR] : null;
  const long = wear !== null && wear.from < 0.3;
  const l = w * figure.leg;
  for (const s of [-1, 1]) {
    const [leg, shin] = s < 0 ? (['legL', 'shinL'] as const) : (['legR', 'shinR'] as const);
    const ring = (y: number, x: number, z: number, cx = 0.095): Ring => ({ y, x: x * l, z: z * l, cx: s * cx * w });
    on(leg, () => {
      if (!long) loft(g, [ring(0.44, 0.054, 0.06), ring(0.52, 0.06, 0.066), ring(0.74, 0.076, 0.088), ring(0.92, 0.078, 0.096, 0.082)], skin);
      if (!wear) return;
      const { thigh: t, knee: k } = wear;
      if (long) loft(g, [ring(0.44, 0.058 * k, 0.064 * k), ring(0.52, 0.064 * k, 0.07 * k), ring(0.74, 0.078 * t, 0.09 * t), ring(0.94, 0.08, 0.098, 0.082)], cloth);
      else loft(g, [ring(wear.from, 0.08 * t, 0.088 * t), ring(0.8, 0.079 * t, 0.092 * t), ring(0.94, 0.08, 0.098, 0.082)], cloth);
      if (kind === 'cargo') addBox(g, [s * 0.183 * w, 0.62, 0], [0.03, 0.15, 0.12], shade(cloth, 0.85));
      if (kind === 'ripped') for (const y of [0.55, 0.7]) addBox(g, [s * 0.095 * w, y, -0.083 * l], [0.07, 0.022, 0.02], skin);
    });
    on(shin, () => {
      if (long) {
        const { from, knee: k, ankle: a } = wear;
        loft(g, [ring(from, 0.058 * a, 0.066 * a), ring(0.36, 0.057 * k, 0.066 * k), ring(0.53, 0.055 * k, 0.06 * k)], cloth);
        if (from > 0.08) loft(g, [ring(0.07, 0.036, 0.042), ring(from + 0.02, 0.04, 0.046)], skin);
        if (kind === 'ripped') addBox(g, [s * 0.095 * w, 0.46, -0.066 * l], [0.066, 0.06, 0.02], skin);
      } else loft(g, [ring(0.07, 0.036, 0.042), ring(0.36, 0.055, 0.066), ring(0.53, 0.053, 0.058)], skin);
      addShoe(g, look, skin, s * 0.1 * w, long, (y, x, z) => ring(y, x, z, 0.098));
    });
  }
  on('hips', () => {
    const wide = sectionAt(figure.torso, 0.95).x + 0.002;
    loft(g, [{ y: 0.85, x: 0.13 * w, z: 0.095 * w }, { y: 0.93, x: (wide - 0.003) * w, z: 0.111 * w }, { y: 1.02, x: sectionAt(figure.torso, 1.02).x * w * 0.98, z: 0.1 * w }], cloth);
    if (kind === 'cargo' || kind === 'trousers' || kind === 'ripped') loft(g, [{ y: 0.965, x: wide * w * 1.02, z: 0.121 * w }, { y: 0.995, x: wide * w, z: 0.119 * w }], shade(cloth, 0.7));
  });
  if (!(kind in SKIRTS)) return;
  const [hem, x, z] = SKIRTS[kind as keyof typeof SKIRTS];
  const wide = sectionAt(figure.torso, 0.95).x;
  const mix = (y: number): Ring => {
    // It opens fast at the hips and then falls.
    const t = Math.pow((0.98 - y) / (0.98 - hem), 0.7);
    return { y, x: (wide + 0.004 + (x - wide) * t) * w, z: (0.12 + (z - 0.12) * t) * w };
  };
  const steps = Math.max(2, Math.round((0.98 - hem) / 0.16));
  on('skirt', () => loft(g, Array.from({ length: steps + 1 }, (_, i) => mix(hem + ((0.98 - hem) * i) / steps)), (side) => (side % 2 ? cloth : shade(cloth, 0.9))));
}

/** Everything below the ankle. The foot points to -Z. */
function addShoe(g: GeometryBuilder, look: Look, skin: Color, x: number, covered: boolean, ankle: (y: number, x: number, z: number) => Ring): void {
  const kind = choiceOf(look, 'shoes');
  const shoe = new Color(colorOf(look, 'shoeColor'));
  const at = new GeometryBuilder();
  const slab = (y: number, half: number, front: number, back: number): { y: number; x: number; front: number; back: number } => ({ y, x: half, front, back });
  const dark = shade(shoe, 0.7);
  if (kind === 'sneakers') {
    if (!covered) loft(g, [ankle(0.09, 0.044, 0.05), ankle(0.17, 0.045, 0.051)], WHITE);
    addFrustum(at, slab(0, 0.05, -0.185, 0.085), slab(0.035, 0.054, -0.19, 0.088), SOLE);
    addFrustum(at, slab(0.035, 0.052, -0.18, 0.082), slab(0.085, 0.047, -0.13, 0.076), shoe);
    addFrustum(at, slab(0.085, 0.047, -0.1, 0.076), slab(0.125, 0.044, -0.05, 0.068), shade(shoe, 0.85));
    addBox(at, [0, 0.09, -0.088], [0.05, 0.018, 0.075], SOLE);
  } else if (kind === 'boots') {
    addFrustum(at, slab(0, 0.052, -0.185, 0.088), slab(0.035, 0.054, -0.188, 0.09), dark);
    addFrustum(at, slab(0.035, 0.052, -0.18, 0.084), slab(0.1, 0.048, -0.11, 0.078), shoe);
    // The shaft goes over tight trousers and bare legs.
    loft(g, [ankle(0.09, 0.064, 0.073), ankle(0.27, 0.069, 0.08)], shoe);
    loft(g, [ankle(0.255, 0.072, 0.083), ankle(0.28, 0.072, 0.083)], dark);
  } else if (kind === 'loafers') {
    if (!covered) loft(g, [ankle(0.08, 0.043, 0.049), ankle(0.15, 0.044, 0.05)], dark);
    addFrustum(at, slab(0, 0.047, -0.19, 0.082), slab(0.018, 0.049, -0.192, 0.084), LASH);
    addBox(at, [0, 0.016, 0.055], [0.09, 0.032, 0.055], LASH);
    addFrustum(at, slab(0.018, 0.047, -0.188, 0.08), slab(0.085, 0.04, -0.09, 0.074), shoe);
    addBox(at, [0, 0.068, -0.098], [0.062, 0.022, 0.02], dark);
  } else {
    // Bare feet on something.
    const high = kind === 'heels' ? 0.062 : 0;
    const foot = (y: number, front: number, half: number, color: Color, thick: number): void => {
      // Flat under the toes, and up to the heel when there is one.
      const top = (z: number): number => y + high * Math.min(1, Math.max(0, (z + 0.09) / 0.12));
      for (const [a, b] of [[front, -0.09], [-0.09, 0.03], [0.03, 0.082]] as const) {
        const box = (z: number, k: number): Point[] => [[-half, top(z) + k, z], [half, top(z) + k, z]];
        const [a0, a1] = box(a, 0) as [Point, Point], [b0, b1] = box(b, 0) as [Point, Point], [c0, c1] = box(a, thick) as [Point, Point], [d0, d1] = box(b, thick) as [Point, Point];
        faceTo(at, [a0, a1, b1, b0], color, 0, -1, 0);
        faceTo(at, [c0, c1, d1, d0], color, 0, 1, 0);
        faceTo(at, [a0, b0, d0, c0], color, -1, 0, 0);
        faceTo(at, [a1, b1, d1, c1], color, 1, 0, 0);
        if (a === front) faceTo(at, [a0, a1, c1, c0], color, 0, 0, -1);
        if (b === 0.082) faceTo(at, [b0, b1, d1, d0], color, 0, 0, 1);
      }
    };
    const strap = (z: number, y: number, k: number): void => addBox(at, [0, y, z], [0.088, 0.03, k], shoe);
    foot(kind === 'heels' ? 0.004 : 0, -0.175, 0.046, kind === 'flipflops' ? dark : shoe, 0.022);
    foot(0.024, -0.165, 0.038, skin, 0.03);
    addFrustum(at, slab(0.05 + high * 0.6, 0.036, -0.08, 0.072), slab(0.11, 0.034, -0.03, 0.05), skin);
    if (kind === 'heels') {
      addFrustum(at, slab(0, 0.012, 0.05, 0.076), slab(0.066, 0.034, 0.03, 0.082), dark);
      strap(-0.125, 0.042, 0.05);
      addFrustum(at, slab(0.09, 0.042, 0.045, 0.09), slab(0.13, 0.038, 0.05, 0.086), shoe);
    } else if (kind === 'sandals') {
      strap(-0.12, 0.045, 0.028);
      strap(-0.05, 0.062, 0.026);
      loft(g, [ankle(0.1, 0.042, 0.049), ankle(0.122, 0.042, 0.049)], shoe);
    } else for (const s of [-1, 1]) tube(at, [[s * 0.041, 0.03, -0.03], [s * 0.022, 0.062, -0.085], [0, 0.058, -0.13]], 0.007, shoe);
  }
  g.append(at, x, 0, 0);
}

function addTorso(g: GeometryBuilder, on: On, look: Look, skin: Color, w: number, figure: Figure): void {
  const kind = choiceOf(look, 'top');
  const cloth = new Color(colorOf(look, 'topColor'));
  const detail = new Color(colorOf(look, 'detailColor'));
  const dark = shade(cloth, 0.72);
  const outer = kind === 'hoodie' || kind === 'jacket' || kind === 'blazer';
  const loose = kind === 'hoodie' ? 1.1 : outer ? 1.07 : 1;
  const size = (rings: Ring[], k = loose): Ring[] => rings.map((r) => ({ ...r, x: r.x * w * k, z: r.z * w * k, cz: (r.cz ?? 0) * w * k }));
  const body = size(figure.torso), bust = size(figure.bust);
  /** Where the front of the chest is, at one height and at a distance from the middle. */
  const front: Front = (y, x = 0) => {
    const depth = (ring: Ring): number => {
      const t = Math.abs(x) / ring.x;
      return t > 1 ? 0 : (ring.cz ?? 0) - ring.z * (1 - 0.5 * Math.max(0, (t - 0.55) / 0.45));
    };
    return Math.min(depth(sectionAt(body, y)), bust.length && y > bust[0]!.y && y < bust.at(-1)!.y ? depth(sectionAt(bust, y)) : 0);
  };
  const paint = (side: number, level: number): Color => {
    if (kind === 'striped') return level % 2 ? detail : cloth;
    if (kind === 'plaid') return (side + level) % 2 ? cloth : side % 2 ? dark : shade(cloth, 0.86);
    if (kind === 'jersey') return side === 1 || side === 5 || level === 4 ? detail : cloth;
    return cloth;
  };
  /** The same drawing over the bust, where the rings are others. */
  const overBust = (side: number, level: number): Color => {
    if (kind === 'striped') return level % 2 ? cloth : detail;
    if (kind === 'jersey') return level === 1 ? detail : cloth;
    return kind === 'plaid' ? paint(side, level + 1) : cloth;
  };
  /** Band drawn on the chest, from row to row. It follows every curve. */
  const patch = (rows: [y: number, left: number, right: number][], color: Color, out = 0.006): void => {
    for (let i = 1; i < rows.length; i++) {
      const [y0, a0, b0] = rows[i - 1]!, [y1, a1, b1] = rows[i]!, n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 0.025));
      const row = (t: number): [Point, Point] => {
        const y = y0 + (y1 - y0) * t;
        return [a0 + (a1 - a0) * t, b0 + (b1 - b0) * t].map((x): Point => [x * w, y, front(y, x * w) - out]) as [Point, Point];
      };
      for (let k = 0; k < n; k++) {
        const [a, b] = row(k / n), [c, d] = row((k + 1) / n);
        faceTo(g, [a, b, d, c], color, 0, 0, -1);
      }
    }
  };
  on('spine', () => {
    // Shoulders with no cloth, and a belly that shows.
    const bareTop = kind === 'tank' ? 1.37 : kind === 'strappy' || isDress(look) ? 1.33 : 1.46;
    // Shirts go inside the belt, and coats over it.
    const bareBelly = kind === 'crop' ? 1.12 : outer ? 0.95 : 0.985;
    if (kind === 'crop') loft(g, between(body, 1, 1.15), skin);
    loft(g, between(body, bareBelly, Math.min(bareTop, 1.37)).map((r) => (kind === 'crop' ? { ...r, x: r.x * 1.03, z: r.z * 1.03 } : r)), paint);
    if (bareTop < 1.4) loft(g, between(body, bareTop, 1.455), skin);
    else loft(g, between(body, 1.37, 1.455), paint(3, 0));
    if (bust.length) {
      const top = Math.min(bareTop, 1.36);
      loft(g, between(bust, 1.17, top), overBust);
      if (top < 1.36) loft(g, between(bust, top, 1.36), skin);
    }
    const n = figure.neck;
    loft(g, [{ y: 1.42, x: 0.056 * n, z: 0.058 * n, cz: 0.012 }, { y: 1.55, x: 0.052 * n, z: 0.055 * n, cz: 0.012 }], skin);

    if (bareTop < 1.4) {
      const [wide, out] = kind === 'tank' ? [0.045, 0.095] : [0.018, 0.085];
      for (const s of [-1, 1]) {
        tube(g, overShoulder(s * out * w, bareTop - 0.01, front, body), wide / 2, cloth);
      }
    }
    if (kind === 'plaid' || kind === 'polo') {
      const low = kind === 'polo' ? 1.28 : 0.96;
      patch([[low, -0.011, 0.011], [1.42, -0.011, 0.011]], kind === 'polo' ? detail : dark);
    }
    if (outer && kind !== 'hoodie') {
      // The shirt under it, and the lapels.
      const half = kind === 'blazer' ? 0.05 : 0.036;
      patch(kind === 'blazer' ? [[1.42, -half, half], [1.26, -half, half], [1.1, 0, 0.001]] : [[1.42, -half, half], [0.96, -half, half]], detail);
      for (const s of [-1, 1]) {
        if (kind === 'blazer') patch([[1.42, s * half, s * (half + 0.028)], [1.27, s * half, s * (half + 0.042)], [1.1, 0, s * 0.012]], dark, 0.01);
        else patch([[1.42, s * half, s * (half + 0.034)], [1.3, s * half, s * (half + 0.03)], [1.24, s * half, s * (half + 0.004)]], dark, 0.01);
        addBox(g, [s * 0.1 * w, 1.07, front(1.07) * 0.98], [0.075, 0.012, 0.03], dark);
      }
      if (kind === 'blazer') for (const y of [1.0, 1.07]) addBox(g, [0.012, y, front(y) - 0.004], [0.014, 0.014, 0.01], dark);
    }
    if (kind === 'plaid' || kind === 'polo' || kind === 'jacket' || kind === 'blazer') for (const s of [-1, 1]) addBox(g, [s * 0.048 * w, 1.448, -0.055 * w], [0.062, 0.042, 0.05], kind === 'polo' ? detail : kind === 'blazer' ? detail : dark);
    if (kind === 'jersey') loft(g, [{ y: 1.43, x: 0.08, z: 0.076, cz: 0.004 }, { y: 1.462, x: 0.07, z: 0.07, cz: 0.008 }], detail);
    if (kind === 'hoodie') {
      const f = front(1.05);
      addFrustum(g, { y: 1.0, x: 0.115 * w, front: f - 0.012, back: 0 }, { y: 1.13, x: 0.08 * w, front: f - 0.01, back: 0 }, dark);
      loft(g, [{ y: 1.36, x: 0.1, z: 0.05, cz: 0.105 }, { y: 1.44, x: 0.125, z: 0.07, cz: 0.09 }, { y: 1.51, x: 0.1, z: 0.05, cz: 0.095 }], dark);
      for (const s of [-1, 1]) tube(g, [[s * 0.03, 1.43, front(1.42) - 0.012], [s * 0.032, 1.36, front(1.36) - 0.01], [s * 0.032, 1.27, front(1.27) - 0.01]], 0.006, detail);
    }
    if (isDress(look)) loft(g, between(body, 0.985, 1.025).map((r) => ({ ...r, x: r.x * 1.03, z: r.z * 1.04 })), detail);
    if (kind === 'overalls') {
      const denim = new Color(colorOf(look, 'bottomColor'));
      loft(g, between(body, 0.95, 1.08).map((r) => ({ ...r, x: r.x * 1.03, z: r.z * 1.04 })), denim);
      patch([[1.06, -0.094, 0.094], [1.3, -0.08, 0.08]], denim, 0.012);
      patch([[1.19, -0.04, 0.04], [1.26, -0.04, 0.04]], shade(denim, 0.82), 0.016);
      for (const s of [-1, 1]) {
        tube(g, overShoulder(s * 0.075 * w, 1.29, front, body, 1.07), 0.015, denim);
        addBox(g, [s * 0.07 * w, 1.285, front(1.285) - 0.02], [0.026, 0.026, 0.012], GOLD);
      }
    }
    addNeckwear(g, look, w, front);
    addBag(g, look, w, front, body);
  });
}

type Front = (y: number, x?: number) => number;
/** Line from the chest over the shoulder and down the back, on the cloth. */
function overShoulder(x: number, low: number, front: Front, body: Ring[], lowBehind = low): Point[] {
  const steps = [0, 0.25, 0.5, 0.75, 1], top = 1.425;
  return [
    ...steps.map((t): Point => [x, low + (top - low) * t, front(low + (top - low) * t, x) - 0.003]),
    ...[...steps].reverse().map((t): Point => [x, lowBehind + (top - lowBehind) * t, sectionAt(body, lowBehind + (top - lowBehind) * t).z + 0.003]),
  ];
}
/** Line across the chest and the back, from one shoulder to the other side of the waist. */
function acrossBody(from: number, to: number, low: number, front: Front, body: Ring[]): Point[] {
  const at = (t: number, behind: boolean): Point => {
    const x = from + (to - from) * t, y = 1.425 + (low - 1.425) * t;
    return [x, y, behind ? -front(y, x) * (1 - 0.25 * t) + 0.004 : front(y, x) - 0.006];
  };
  const steps = Array.from({ length: 11 }, (_, i) => i / 10);
  const back = steps.map((t): Point => { const p = at(t, true); return [p[0], p[1], Math.min(p[2], sectionAt(body, p[1]).z + 0.006)]; });
  return [...steps.map((t) => at(t, false)).reverse(), ...back];
}

function addNeckwear(g: GeometryBuilder, look: Look, w: number, front: Front): void {
  const kind = choiceOf(look, 'neck');
  if (kind === 'none') return;
  const color = new Color(colorOf(look, 'neckColor'));
  if (kind === 'scarf') {
    loft(g, [{ y: 1.425, x: 0.1, z: 0.1, cz: 0.005 }, { y: 1.46, x: 0.112, z: 0.112, cz: 0.002 }, { y: 1.505, x: 0.088, z: 0.092, cz: 0.004 }], (side) => (side % 2 ? color : shade(color, 0.86)));
    const f = Math.min(front(1.2), front(1.3)) - 0.012;
    addFrustum(g, { y: 1.12, x: 0.034, front: f - 0.018, back: f + 0.02 }, { y: 1.44, x: 0.03, front: -0.125, back: -0.07 }, color, 0.045);
    addFrustum(g, { y: 1.1, x: 0.036, front: f - 0.02, back: f + 0.01 }, { y: 1.13, x: 0.036, front: f - 0.02, back: f + 0.01 }, shade(color, 0.75), 0.045);
  } else if (kind === 'tie') {
    const row = (y: number, half: number): [Point, Point] => [[-half, y, front(y) - 0.012], [half, y, front(y) - 0.012]];
    addFrustum(g, { y: 1.395, x: 0.013, front: front(1.4) - 0.022, back: front(1.4) }, { y: 1.432, x: 0.021, front: front(1.42) - 0.026, back: front(1.42) }, shade(color, 0.85));
    const rows = [[1.03, 0.004], [1.07, 0.03], [1.16, 0.027], [1.22, 0.025], [1.29, 0.022], [1.4, 0.013]].map(([y, half]) => row(y!, half!));
    for (let i = 1; i < rows.length; i++) faceTo(g, [...rows[i - 1]!, ...[...rows[i]!].reverse()], color, 0, 0, -1);
  } else {
    // It hangs from the sides of the neck and lies on the chest.
    const drop = kind === 'chain' ? 0.11 : 0.07;
    const points = Array.from({ length: 11 }, (_, i): Point => {
      const a = (i / 10) * Math.PI, down = Math.sin(a);
      const y = 1.455 - down * drop;
      return [Math.cos(a) * 0.072 * w, y, down < 0.05 ? -0.01 : front(y, Math.cos(a) * 0.072 * w) * Math.min(1, 0.5 + down) - 0.008];
    });
    if (kind === 'chain') {
      tube(g, points, 0.0045, color);
      addBox(g, [0, 1.335, front(1.335) - 0.012], [0.022, 0.028, 0.008], color);
    } else for (const [x, y, z] of points) blob(g, color, 0.013, x, y, z, 0);
  }
}

function addBag(g: GeometryBuilder, look: Look, w: number, front: Front, body: Ring[]): void {
  const kind = choiceOf(look, 'backpack');
  if (kind === 'none') return;
  const bag = new Color(colorOf(look, 'bagColor')), strap = new Color(0x4a2c20), dark = shade(bag, 0.82);
  const back = (y: number): number => sectionAt(body, y).z;
  if (kind === 'worn') {
    const z = back(1.2);
    addFrustum(g, { y: 1, x: 0.135, front: z, back: z + 0.15 }, { y: 1.32, x: 0.13, front: z - 0.01, back: z + 0.13 }, bag);
    addFrustum(g, { y: 1.32, x: 0.13, front: z - 0.01, back: z + 0.13 }, { y: 1.39, x: 0.09, front: z - 0.02, back: z + 0.07 }, dark);
    addBox(g, [0, 1.1, z + 0.155], [0.18, 0.13, 0.04], dark);
    for (const s of [-1, 1]) tube(g, overShoulder(s * 0.1 * w, 1.08, front, body, 1.3), 0.016, strap);
  } else if (kind === 'fanny') {
    loft(g, between(body, 0.985, 1.02).map((r) => ({ ...r, x: r.x * 1.05, z: r.z * 1.06 })), strap);
    addFrustum(g, { y: 0.95, x: 0.075, front: front(1) - 0.07, back: front(1) }, { y: 1.05, x: 0.085, front: front(1) - 0.05, back: front(1) }, bag);
    addBox(g, [0, 1.02, front(1) - 0.062], [0.11, 0.008, 0.02], dark);
  } else if (kind === 'sling') {
    const x = sectionAt(body, 0.97).x;
    tube(g, acrossBody(-0.095 * w, x * 0.98, 0.98, front, body), 0.011, dark);
    addFrustum(g, { y: 0.77, x: 0.035, front: -0.115, back: 0.115 }, { y: 0.96, x: 0.03, front: -0.1, back: 0.1 }, bag, x + 0.045);
    addFrustum(g, { y: 0.86, x: 0.039, front: -0.107, back: 0.107 }, { y: 0.965, x: 0.034, front: -0.103, back: 0.103 }, dark, x + 0.045);
  } else {
    // Guitar in its case, with the neck up.
    const z = back(1.2) + 0.05;
    const at = (x: number, y: number): Point => [x * 0.94 - y * 0.34, 1.1 + y * 0.94 + x * 0.34, z];
    const shape = ([[-0.13, -0.16], [0.13, -0.16], [0.16, -0.06], [0.1, 0.05], [0.12, 0.14], [0.05, 0.21], [0.035, 0.52], [-0.035, 0.52], [-0.05, 0.21], [-0.12, 0.14], [-0.1, 0.05], [-0.16, -0.06]] as const).map(([x, y]) => at(x, y));
    const deep = (p: Point, d: number): Point => [p[0], p[1], p[2] + d];
    const centre = at(0, 0.1);
    shape.forEach((p, i) => {
      const q = shape[(i + 1) % shape.length]!;
      const [dx, dy] = [(p[0] + q[0]) / 2 - centre[0], (p[1] + q[1]) / 2 - centre[1]];
      faceTo(g, [p, q, deep(q, 0.09), deep(p, 0.09)], dark, dx, dy, 0);
      faceTo(g, [deep(centre, 0.09), deep(p, 0.09), deep(q, 0.09)], bag, 0, 0, 1);
    });
    tube(g, acrossBody(-0.095 * w, 0.14 * w, 1.03, front, body), 0.013, strap);
  }
}

const LONG_SLEEVES = ['hoodie', 'jacket', 'plaid', 'longsleeve', 'blazer'];
const NO_SLEEVES = ['tank', 'strappy', 'dress', 'longdress'];

function addArms(g: GeometryBuilder, on: On, look: Look, skin: Color, w: number, figure: Figure): void {
  const kind = choiceOf(look, 'top');
  const cloth = new Color(colorOf(look, 'topColor'));
  const cuff = kind === 'jersey' || kind === 'polo' ? new Color(colorOf(look, 'detailColor')) : null;
  const long = LONG_SLEEVES.includes(kind);
  const loose = kind === 'hoodie' || kind === 'jacket' || kind === 'blazer' ? 1.12 : 1;
  const k = w * figure.arm;
  for (const s of [-1, 1]) {
    const [arm, forearm] = s < 0 ? (['armL', 'forearmL'] as const) : (['armR', 'forearmR'] as const);
    // Broad bodies carry the arms further out. The joints stay where they are.
    const out = (w - 1) * 0.16 - figure.narrow;
    const ring = (y: number, r: number, cx: number): Ring => ({ y, x: r * k, z: r * 1.1 * k, cx: s * (cx + out) });
    on(arm, () => {
      loft(g, [ring(1.09, 0.042, 0.241), ring(1.24, 0.046, 0.232), ring(1.38, 0.054, 0.214), ring(1.43, 0.032, 0.198)], long ? cloth : skin);
      if (!long && !NO_SLEEVES.includes(kind)) loft(g, [ring(1.21, 0.06, 0.236), ring(1.38, 0.064, 0.212), ring(1.44, 0.036, 0.192)], cloth);
      if (cuff) loft(g, [ring(1.2, 0.0615, 0.236), ring(1.225, 0.0615, 0.235)], cuff);
    });
    on(forearm, () => {
      loft(g, [ring(0.885, 0.03, 0.247), ring(1.03, 0.04, 0.245), ring(1.14, 0.042, 0.24)], skin);
      if (long) loft(g, [ring(0.89, 0.044 * loose, 0.247), ring(1.15, 0.048 * loose, 0.24)], cloth);
      if (long) loft(g, [ring(0.875, 0.041 * loose, 0.247), ring(0.91, 0.042 * loose, 0.247)], shade(cloth, 0.72));
      // Hand and thumb.
      loft(g, [{ y: 0.785, x: 0.018 * figure.arm, z: 0.032 * figure.arm, cx: s * (0.243 + out) }, { y: 0.83, x: 0.024 * figure.arm, z: 0.044 * figure.arm, cx: s * (0.245 + out) }, { y: 0.895, x: 0.022 * figure.arm, z: 0.034 * figure.arm, cx: s * (0.247 + out) }], skin);
      addBox(g, [s * (0.236 + out), 0.85, -0.046 * figure.arm], [0.022, 0.055, 0.024], skin);
    });
  }
}

/** Depth of the face at the height of the eyes. */
const FACE = -0.1245;
/** The head, a little larger, between two heights. */
const shell = (head: Ring[], from: number, to: number, k: number): Ring[] => between(head, from, to).map((r) => ({ ...r, x: r.x * k, z: r.z * k }));
const BACK_SIDES = [1, 2, 3, 4, 5];

function addHead(g: GeometryBuilder, look: Look, skin: Color, hair: Color, figure: Figure): void {
  const { head } = figure;
  const soft = head !== HEAD;
  loft(g, head, skin);
  const expression = choiceOf(look, 'expression'), makeup = choiceOf(look, 'makeup');
  const color = new Color(colorOf(look, 'makeupColor')), eye = new Color(colorOf(look, 'eyeColor'));
  const brow = choiceOf(look, 'hair') === 'none' ? shade(skin, 0.6) : shade(hair, 0.9);
  const lift = { calm: 0, smile: 0.002, grin: 0.004, serious: -0.007, surprised: 0.012 }[expression];
  const open = expression === 'surprised' ? 0.029 : expression === 'grin' ? 0.02 : soft ? 0.027 : 0.024;
  for (const s of [-1, 1]) {
    addBox(g, [s * 0.112, 1.615, 0.012], [0.02, 0.052, 0.034], shade(skin, 0.93));
    addBox(g, [s * 0.04, 1.628, FACE], [soft ? 0.037 : 0.034, open, 0.006], WHITE);
    addBox(g, [s * 0.038, 1.628, FACE - 0.003], [soft ? 0.02 : 0.018, open, 0.006], eye);
    addBox(g, [s * 0.038, 1.628, FACE - 0.005], [0.009, 0.011, 0.005], LASH);
    if (makeup === 'eyes' || makeup === 'full') addBox(g, [s * 0.042, 1.628 + open / 2 + 0.007, FACE - 0.001], [0.044, 0.013, 0.008], color);
    if (soft) {
      addBox(g, [s * 0.042, 1.628 + open / 2 + 0.001, FACE - 0.004], [0.044, 0.005, 0.01], LASH);
      addBox(g, [s * 0.066, 1.628 + open / 2 + 0.005, FACE + 0.001], [0.009, 0.007, 0.01], LASH);
    }
    const y = 1.657 + lift, inner = expression === 'serious' ? -0.007 : 0.001;
    tube(g, [[s * 0.022, y + inner, FACE - 0.002], [s * 0.043, y + 0.003, FACE - 0.002], [s * 0.063, y - 0.003, FACE + 0.004]], soft ? 0.0042 : 0.006, brow);
  }
  const n = soft ? 0.8 : 1;
  addFrustum(g, { y: 1.584, x: 0.015 * n, front: FACE - 0.02 * n, back: FACE + 0.02 }, { y: 1.632, x: 0.008, front: FACE - 0.004, back: FACE + 0.02 }, shade(skin, 0.94));
  addMouth(g, expression, makeup === 'lips' || makeup === 'full' ? color : soft ? shade(skin, 0.72).lerp(new Color(0xb0525a), 0.35) : shade(skin, 0.62), soft);

  const marks = choiceOf(look, 'marks');
  if (marks === 'freckles') for (const [x, y] of [[0.05, 1.598], [0.064, 1.603], [0.058, 1.588], [0.074, 1.592], [0.036, 1.594]] as const) for (const s of [-1, 1]) addBox(g, [s * x, y, FACE + 0.0035 + Math.max(0, x - 0.055) * 0.8], [0.005, 0.005, 0.006], shade(skin, 0.68));
  if (marks === 'mole') addBox(g, [0.038, 1.566, FACE + 0.007], [0.007, 0.007, 0.008], shade(skin, 0.35));
  if (marks === 'blush') for (const s of [-1, 1]) addBox(g, [s * 0.058, 1.592, FACE + 0.006], [0.03, 0.014, 0.01], skin.clone().lerp(new Color(0xd8635f), 0.42));

  const beard = choiceOf(look, 'beard');
  if (beard !== 'none' && beard !== 'goatee') addBox(g, [0, 1.573, FACE + 0.003], [0.064, 0.014, 0.02], hair);
  if (beard === 'goatee') addFrustum(g, { y: 1.488, x: 0.018, front: -0.112, back: -0.06 }, { y: 1.545, x: 0.032, front: -0.122, back: -0.06 }, hair);
  if (beard === 'full') {
    loft(g, shell(head, 1.5, 1.545, 1.09), hair);
    loft(g, shell(head, 1.545, 1.63, 1.05), hair, [0, 1, 5, 6]);
  }

  const glasses = choiceOf(look, 'glasses');
  if (glasses !== 'none') {
    const z = FACE - 0.014;
    const lens = glasses === 'dark' ? DARK_LENS : glasses === 'heart' ? new Color(0xe07fae) : LENS;
    const frame = glasses === 'round' ? GOLD : glasses === 'heart' ? new Color(0xc23b6e) : FRAME;
    for (const s of [-1, 1]) {
      if (glasses === 'round') {
        const around = (r: number, d: number): Point[] => Array.from({ length: 8 }, (_, i): Point => [s * 0.043 + Math.cos((i + 0.5) * Math.PI / 4) * r, 1.627 + Math.sin((i + 0.5) * Math.PI / 4) * r, z - d]);
        faceTo(g, around(0.03, 0), frame, 0, 0, -1);
        faceTo(g, around(0.025, 0.003), lens, 0, 0, -1);
      } else {
        addBox(g, [s * 0.043, 1.627, z], [0.064, 0.044, 0.008], frame);
        addBox(g, [s * 0.043, 1.627, z - 0.004], [0.05, 0.031, 0.006], lens);
      }
      addBox(g, [s * 0.113, 1.636, -0.058], [0.007, 0.009, 0.14], frame);
    }
    addBox(g, [0, 1.634, z], [0.03, 0.009, 0.008], frame);
  }
}

function addMouth(g: GeometryBuilder, expression: string, lips: Color, soft: boolean): void {
  const y = 1.555, z = FACE + 0.006;
  const t = soft ? 0.006 : 0.0045;
  if (expression === 'surprised') {
    addBox(g, [0, y - 0.004, z], [0.026, 0.03, 0.012], lips);
    addBox(g, [0, y - 0.004, z - 0.003], [0.015, 0.018, 0.01], LASH);
  } else if (expression === 'grin') {
    faceTo(g, [[-0.034, y + 0.012, z + 0.001], [0.034, y + 0.012, z + 0.001], [0.02, y - 0.013, z + 0.002], [-0.02, y - 0.013, z + 0.002]], lips, 0, 0, -1);
    faceTo(g, [[-0.028, y + 0.009, z - 0.002], [0.028, y + 0.009, z - 0.002], [0.018, y - 0.006, z - 0.001], [-0.018, y - 0.006, z - 0.001]], TEETH, 0, 0, -1);
  } else {
    const up = expression === 'smile' ? 0.009 : expression === 'serious' ? -0.005 : 0;
    tube(g, [[-0.03, y + up, z + 0.004], [-0.014, y, z], [0.014, y, z], [0.03, y + up, z + 0.004]], t, lips);
  }
}

function addEarrings(g: GeometryBuilder, look: Look): void {
  const kind = choiceOf(look, 'earrings');
  if (kind === 'none') return;
  for (const s of [-1, 1]) {
    const x = s * 0.123;
    if (kind === 'studs') addBox(g, [x, 1.592, 0.008], [0.01, 0.014, 0.014], GOLD);
    if (kind === 'hoops') tube(g, Array.from({ length: 9 }, (_, i): Point => [x, 1.562 + Math.cos((i / 8) * Math.PI * 2) * 0.03, 0.008 + Math.sin((i / 8) * Math.PI * 2) * 0.026]), 0.004, GOLD);
    if (kind === 'drops') {
      tube(g, [[x, 1.592, 0.008], [x, 1.556, 0.008]], 0.0035, GOLD);
      blob(g, new Color(0x2f8f9b), 0.013, x, 1.545, 0.008, 0);
    }
  }
}

function blob(g: GeometryBuilder, color: Color, r: number, x: number, y: number, z: number, detail = 1): void {
  const p = new IcosahedronGeometry(r, detail).getAttribute('position');
  const at = (k: number): Point => [p.getX(k) + x, p.getY(k) + y, p.getZ(k) + z];
  for (let i = 0; i < p.count; i += 3) g.face([at(i), at(i + 1), at(i + 2)], color);
}

/** Lock of hair that turns around itself, thinner at both ends. `way` is 1 or -1. */
function curl(g: GeometryBuilder, color: Color, x: number, z: number, low: number, high: number, way: number, start: number): void {
  const n = Math.round((high - low) / 0.034);
  loft(g, Array.from({ length: n + 1 }, (_, i): Ring => {
    const t = i / n, a = start + i * 1.25;
    const r = 0.034 * Math.min(1, 0.35 + t * 3, 0.55 + (1 - t) * 2.5) * (i % 2 ? 1.08 : 0.9);
    // At the top it lies on the head.
    const near = 1 - 0.16 * Math.max(0, (t - 0.7) / 0.3);
    return { y: low + (high - low) * t, x: r, z: r, cx: x * near + way * Math.cos(a) * 0.012, cz: z * near + Math.sin(a) * 0.012 };
  }), (_, level) => (level % 2 ? color : shade(color, 0.9)));
}

function addHair(g: GeometryBuilder, look: Look, hair: Color, head: Ring[]): void {
  const wanted = choiceOf(look, 'hair');
  if (wanted === 'none') return;
  const covered = coversHair(look);
  // What does not fit under a hat is replaced by short hair.
  const kind = covered && (wanted === 'bun' || wanted === 'buns' || wanted === 'mohawk') ? 'short' : wanted;
  if (kind === 'buzz' || kind === 'mohawk') {
    // Over the top of the head, or the skin would show there.
    loft(g, shell(head, 1.69, 1.775, 1.03).map((r) => ({ ...r, y: r.y + (r.y > 1.7 ? 0.008 : 0) })), hair);
    loft(g, shell(head, 1.6, 1.69, 1.03), hair, BACK_SIDES);
    if (kind === 'mohawk') for (let i = 0; i < 6; i++) addFrustum(g, { y: 1.75 - Math.max(0, i - 3) * 0.055, x: 0.02, front: -0.1 + i * 0.043, back: -0.05 + i * 0.043 }, { y: 1.86 - Math.max(0, i - 3) * 0.05, x: 0.009, front: -0.085 + i * 0.045, back: -0.05 + i * 0.045 }, hair);
    return;
  }
  const down = kind === 'pixie' ? 1.6 : kind === 'long' || kind === 'fringe' || kind === 'wavy' ? 1.56 : 1.575;
  loft(g, shell(head, 1.685, 1.772, 1.11).map((r) => ({ ...r, y: r.y + (r.y > 1.7 ? 0.018 : 0) })), hair);
  loft(g, shell(head, down, 1.685, 1.11), hair, [2, 3, 4]);
  loft(g, shell(head, 1.62, 1.685, 1.09), hair, [1, 5]);
  if (kind === 'short' && !covered) addFrustum(g, { y: 1.695, x: 0.085, front: -0.146, back: -0.05 }, { y: 1.79, x: 0.07, front: -0.115, back: 0 }, hair);
  if (kind === 'long' || kind === 'fringe') {
    loft(g, [{ y: 1.33, x: 0.1, z: 0.035, cz: 0.135 }, { y: 1.45, x: 0.125, z: 0.05, cz: 0.105 }, { y: 1.6, x: 0.123, z: 0.07, cz: 0.07 }], hair);
    for (const s of [-1, 1]) loft(g, [{ y: 1.42, x: 0.016, z: 0.035, cx: s * 0.112, cz: 0.02 }, { y: 1.69, x: 0.018, z: 0.06, cx: s * 0.114, cz: 0.02 }], hair);
  }
  if (kind === 'ponytail') loft(g, [{ y: 1.32, x: 0.016, z: 0.016, cz: 0.2 }, { y: 1.45, x: 0.04, z: 0.036, cz: 0.195 }, { y: 1.6, x: 0.036, z: 0.034, cz: 0.17 }, { y: 1.68, x: 0.02, z: 0.03, cz: 0.13 }], hair);
  if (kind === 'bun') blob(g, hair, 0.066, 0, 1.8, 0.075);
  if ((kind === 'fringe' || kind === 'bob') && !covered) {
    // Straight across the forehead.
    loft(g, [{ y: 1.672, x: 0.112, z: 0.02, cz: -0.122 }, { y: 1.72, x: 0.108, z: 0.026, cz: -0.112 }, { y: 1.768, x: 0.08, z: 0.03, cz: -0.08 }], (side) => (side % 2 ? hair : shade(hair, 0.9)));
  }
  if (kind === 'bob') {
    loft(g, [{ y: 1.49, x: 0.122, z: 0.055, cz: 0.085 }, { y: 1.53, x: 0.134, z: 0.07, cz: 0.078 }, { y: 1.64, x: 0.126, z: 0.075, cz: 0.066 }], hair);
    for (const s of [-1, 1]) loft(g, [{ y: 1.485, x: 0.017, z: 0.06, cx: s * 0.113, cz: -0.005 }, { y: 1.54, x: 0.021, z: 0.07, cx: s * 0.121, cz: 0 }, { y: 1.7, x: 0.017, z: 0.072, cx: s * 0.111, cz: 0.005 }], hair);
  }
  if (kind === 'wavy') {
    loft(g, [{ y: 1.27, x: 0.085, z: 0.03, cz: 0.13 }, { y: 1.33, x: 0.13, z: 0.045, cz: 0.13 }, { y: 1.4, x: 0.118, z: 0.045, cz: 0.12 }, { y: 1.47, x: 0.143, z: 0.055, cz: 0.105 }, { y: 1.55, x: 0.125, z: 0.06, cz: 0.085 }, { y: 1.63, x: 0.133, z: 0.07, cz: 0.07 }], (side, level) => ((side + level) % 2 ? hair : shade(hair, 0.88)));
    for (const s of [-1, 1]) loft(g, [{ y: 1.33, x: 0.014, z: 0.02, cx: s * 0.125, cz: -0.055 }, { y: 1.4, x: 0.03, z: 0.036, cx: s * 0.128, cz: -0.045 }, { y: 1.47, x: 0.02, z: 0.032, cx: s * 0.124, cz: -0.03 }, { y: 1.54, x: 0.026, z: 0.045, cx: s * 0.128, cz: -0.012 }, { y: 1.62, x: 0.019, z: 0.05, cx: s * 0.119, cz: 0 }, { y: 1.7, x: 0.02, z: 0.06, cx: s * 0.11, cz: 0 }], hair);
  }
  if (kind === 'pixie' && !covered) {
    // Swept to one side.
    addFrustum(g, { y: 1.675, x: 0.056, front: -0.138, back: -0.06 }, { y: 1.785, x: 0.045, front: -0.085, back: 0.03 }, hair, 0.05);
    addFrustum(g, { y: 1.7, x: 0.05, front: -0.134, back: -0.05 }, { y: 1.79, x: 0.05, front: -0.08, back: 0.03 }, shade(hair, 0.92), -0.045);
  }
  if (kind === 'pigtails') {
    for (const s of [-1, 1]) {
      loft(g, [{ y: 1.36, x: 0.014, z: 0.014, cx: s * 0.176, cz: 0.035 }, { y: 1.46, x: 0.041, z: 0.04, cx: s * 0.18, cz: 0.04 }, { y: 1.58, x: 0.037, z: 0.037, cx: s * 0.165, cz: 0.045 }, { y: 1.65, x: 0.02, z: 0.02, cx: s * 0.13, cz: 0.045 }], hair);
      blob(g, new Color(0xc23b6e), 0.026, s * 0.133, 1.652, 0.045, 0);
    }
  }
  if (kind === 'braids') {
    for (const s of [-1, 1]) {
      const path: Point[] = [[0.122, 1.6, 0.01], [0.128, 1.55, -0.015], [0.127, 1.5, -0.05], [0.122, 1.45, -0.09], [0.116, 1.4, -0.125], [0.11, 1.35, -0.145], [0.105, 1.3, -0.158], [0.1, 1.25, -0.163], [0.097, 1.205, -0.16]];
      // The core closes the gaps between the turns.
      tube(g, path.map(([x, y, z]): Point => [s * x, y, z]), 0.02, shade(hair, 0.86));
      path.forEach(([x, y, z], i) => blob(g, i % 2 ? hair : shade(hair, 0.86), i === 8 ? 0.02 : 0.031, s * x, y, z, 0));
      blob(g, new Color(0xe0b04a), 0.018, s * 0.098, 1.222, -0.162, 0);
    }
  }
  if (kind === 'dreads') {
    for (let i = 0; i < 11; i++) {
      const a = -0.35 + (i / 10) * (Math.PI + 0.7), x = Math.cos(a), z = Math.sin(a), low = 1.36 + (i % 3) * 0.03;
      tube(g, [[x * 0.1, 1.72, 0.01 + z * 0.115], [x * 0.128, 1.6, 0.01 + z * 0.142], [x * 0.14, 1.48, 0.012 + z * 0.148], [x * 0.136, low, 0.014 + z * 0.15]], 0.021, i % 2 ? hair : shade(hair, 0.82));
    }
    if (!covered) for (const [x, z] of [[0.05, -0.05], [-0.05, -0.05], [0, 0.03], [0.06, 0.05], [-0.06, 0.05]] as const) blob(g, hair, 0.05, x, 1.775, z, 0);
  }
  if (kind === 'buns') for (const s of [-1, 1]) blob(g, hair, 0.052, s * 0.082, 1.805, 0.02);
  if (kind === 'longcurls') {
    if (!covered) loft(g, [{ y: 1.69, x: 0.129, z: 0.146, cz: 0.004 }, { y: 1.76, x: 0.124, z: 0.138, cz: 0.006 }, { y: 1.808, x: 0.086, z: 0.096, cz: 0.01 }, { y: 1.826, x: 0.04, z: 0.046, cz: 0.012 }], hair);
    // One mass behind the head and over the back, and locks that turn as they fall all around it.
    loft(g, [{ y: 1.37, x: 0.11, z: 0.03, cz: 0.125 }, { y: 1.47, x: 0.137, z: 0.05, cz: 0.108 }, { y: 1.58, x: 0.135, z: 0.068, cz: 0.085 }, { y: 1.71, x: 0.122, z: 0.078, cz: 0.062 }], shade(hair, 0.8));
    const locks = [[0.137, -0.03, 1.37], [0.147, 0.035, 1.33], [0.137, 0.1, 1.29], [0.09, 0.15, 1.25], [0.031, 0.167, 1.23]] as const;
    locks.forEach(([x, z, low], i) => {
      for (const s of [-1, 1]) curl(g, i % 2 ? hair : shade(hair, 0.88), s * x, z, low, 1.71, s, i * 1.3);
    });
  }
  if (kind === 'curly') {
    const top = covered ? [] : [[0, 1.79, -0.07], [0.065, 1.785, -0.03], [-0.065, 1.785, -0.03], [0.05, 1.8, 0.05], [-0.05, 1.8, 0.05]];
    for (const [x, y, z] of [...top, [0.105, 1.7, 0.03], [-0.105, 1.7, 0.03], [0.09, 1.62, 0.085], [-0.09, 1.62, 0.085], [0, 1.68, 0.125], [0, 1.59, 0.115]] as Point[]) blob(g, hair, 0.056, x, y, z, 0);
  }
  if (kind === 'afro') {
    if (!covered) blob(g, hair, 0.19, 0, 1.755, 0.045);
    else for (const [x, z] of [[0.115, 0.035], [-0.115, 0.035], [0.065, 0.11], [-0.065, 0.11]] as const) blob(g, hair, 0.072, x, 1.63, z);
  }
}

function addHat(g: GeometryBuilder, look: Look, head: Ring[]): void {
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
  } else if (kind === 'cowboy') {
    loft(g, [ring(1.7, 0.16, 0.27), ring(1.692, 0.13, 0.15), ring(1.715, 0.13, 0.15)], color);
    loft(g, [ring(1.7, 0.16, 0.27), ring(1.715, 0.13, 0.15)], color, [0, 1, 2, 3, 4, 5, 6, 7]);
    // The brim curls up at the sides.
    for (const s of [-1, 1]) {
      const edge: Point[] = [[s * 0.15, 1.702, -0.17], [s * 0.15, 1.702, 0.17], [s * 0.215, 1.765, 0.12], [s * 0.215, 1.765, -0.12]];
      faceTo(g, edge, color, 0, 1, 0);
      faceTo(g, edge, band, 0, -1, 0);
    }
    loft(g, [ring(1.71, 0.128, 0.146), ring(1.742, 0.126, 0.143)], band);
    loft(g, [ring(1.742, 0.125, 0.142), ring(1.85, 0.098, 0.13)], color);
    for (const s of [-1, 1]) addFrustum(g, { y: 1.845, x: 0.038, front: -0.12, back: 0.1 }, { y: 1.878, x: 0.02, front: -0.09, back: 0.08 }, color, s * 0.05);
  } else if (kind === 'beret') {
    loft(g, [ring(1.705, 0.124, 0.142), ring(1.73, 0.126, 0.144)], band);
    loft(g, [{ y: 1.73, x: 0.126, z: 0.144 }, { y: 1.765, x: 0.162, z: 0.168, cx: 0.022 }, { y: 1.805, x: 0.14, z: 0.146, cx: 0.036 }, { y: 1.825, x: 0.06, z: 0.06, cx: 0.036 }], color);
    addBox(g, [0.036, 1.835, 0], [0.014, 0.024, 0.014], band);
  } else if (kind === 'bandana') {
    loft(g, shell(head, 1.685, 1.772, 1.16).map((r) => ({ ...r, y: r.y + (r.y > 1.7 ? 0.022 : 0) })), (side, level) => ((side + level) % 2 ? color : shade(color, 0.9)));
    blob(g, band, 0.026, 0, 1.69, 0.155, 0);
    for (const s of [-1, 1]) addFrustum(g, { y: 1.59, x: 0.022, front: 0.15, back: 0.165 }, { y: 1.69, x: 0.01, front: 0.145, back: 0.16 }, color, s * 0.022);
  } else if (kind === 'headband') {
    tube(g, Array.from({ length: 11 }, (_, i): Point => [Math.cos((i / 10) * Math.PI) * 0.127, 1.655 + Math.sin((i / 10) * Math.PI) * 0.148, -0.035]), 0.013, color);
  } else if (kind === 'headphones') {
    tube(g, Array.from({ length: 11 }, (_, i): Point => [Math.cos((i / 10) * Math.PI) * 0.138, 1.65 + Math.sin((i / 10) * Math.PI) * 0.17, 0]), 0.012, band);
    for (const s of [-1, 1]) {
      addBox(g, [s * 0.14, 1.62, 0.006], [0.036, 0.086, 0.078], color);
      addBox(g, [s * 0.16, 1.62, 0.006], [0.01, 0.056, 0.05], band);
    }
  } else if (kind === 'bow') {
    for (const s of [-1, 1]) {
      const wing: Point[] = [[s * 0.01, 1.815, 0], [s * 0.095, 1.875, 0], [s * 0.1, 1.79, 0]];
      for (const d of [-0.022, 0.022]) faceTo(g, [[wing[0]![0], wing[0]![1], 0], [wing[1]![0], wing[1]![1], d], [wing[2]![0], wing[2]![1], d]], color, 0, 0, d);
      faceTo(g, [[wing[1]![0], wing[1]![1], -0.022], [wing[1]![0], wing[1]![1], 0.022], [wing[2]![0], wing[2]![1], 0.022], [wing[2]![0], wing[2]![1], -0.022]], band, s, 0, 0);
    }
    addBox(g, [0, 1.818, 0], [0.034, 0.04, 0.04], band);
  } else if (kind === 'flower') {
    const at: Point = [0.122, 1.7, -0.045];
    for (let i = 0; i < 5; i++) blob(g, i % 2 ? color : shade(color, 0.9), 0.024, at[0] + 0.006, at[1] + Math.sin((i / 5) * Math.PI * 2) * 0.03, at[2] + Math.cos((i / 5) * Math.PI * 2) * 0.03, 0);
    blob(g, new Color(0xe0b04a), 0.018, at[0] + 0.022, at[1], at[2], 0);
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
