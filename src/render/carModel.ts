import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { choiceOf, colorOf, hasRoof, hasSpoiler } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { CAR } from '../config/tuning.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { faceTo, tube } from './loft.ts';
import { addBeam, litAtNight, nightness } from './nightLight.ts';

const GLASS = { clear: new Color(0x6d8590), dark: new Color(0x14181b), blue: new Color(0x3f7fb5) };
const TRIM = new Color(0x2c2928);
const CHROME = new Color(0xc9ccca);
const LAMP = new Color(0xfff0c4);
const TAIL = new Color(0x9c211a);
const AMBER = new Color(0xe08a2a);
const PLATE = new Color(0xe9ebec);
const PLATE_TOP = new Color(0x2a4fa0);
const TYRE = new Color(0x2a2728);
const FLOOR = new Color(0x24201f);
const CREAM = new Color(0xf2e6cf);
const BLACK = new Color(0x2b2c30);

const W = CAR.halfWidth;
const L = CAR.halfLength;
/** Heights of the bottom, the belt line and the roof. */
const LOW = -0.36, BELT = 0.31, ROOF = 0.8;

export type CarBody = ReturnType<typeof bodyOf>;
const bodyOf = (look: Look) => choiceOf(look, 'carBody');

/** Lengthwise positions, from the front (-Z) to the back. */
interface Shape {
  /** Lower and upper end of the windscreen. */
  screen: [number, number];
  /** Upper and lower end of the rear window. */
  rear: [number, number];
  /** Height of the body behind the cabin. */
  deck: number;
  middle: number;
  roof: boolean;
  bed?: boolean;
  /** Height of the roof, when it is not the usual one. */
  top?: number;
  /** Height of the bonnet at the nose, when it is not the usual one. */
  nose?: number;
  /** Round lamps and wide wings over the wheels. */
  old?: boolean;
  /** Open at the sides, with a bar behind the seats and the spare wheel at the back. */
  open?: boolean;
}
/** Small cars of no real brand. All have the size of the collider. */
const SHAPES: Record<CarBody, Shape> = {
  hatch: { screen: [-0.98, -0.34], rear: [1.18, 1.72], deck: 0.3, middle: 0.46, roof: true },
  sedan: { screen: [-0.95, -0.36], rear: [0.78, 1.3], deck: 0.31, middle: 0.34, roof: true },
  pickup: { screen: [-0.98, -0.4], rear: [0.5, 0.58], deck: 0.27, middle: 0.44, roof: true, bed: true },
  convertible: { screen: [-0.86, -0.36], rear: [0.95, 0.95], deck: 0.3, middle: 0.5, roof: false },
  suv: { screen: [-0.96, -0.5], rear: [1.6, 1.8], deck: 0.31, middle: 0.44, roof: true, top: 0.92, nose: 0.22 },
  wagon: { screen: [-0.96, -0.36], rear: [1.46, 1.8], deck: 0.31, middle: 0.36, roof: true },
  coupe: { screen: [-0.92, -0.14], rear: [0.6, 1.62], deck: 0.31, middle: 0.56, roof: true, top: 0.76, nose: 0.06 },
  classic: { screen: [-0.72, -0.42], rear: [0.74, 1.4], deck: 0.2, middle: 0.44, roof: true, top: 0.84, nose: 0.06, old: true },
  jeep: { screen: [-0.72, -0.6], rear: [1.78, 1.78], deck: 0.31, middle: 0.5, roof: false, top: 0.78, nose: 0.24, open: true },
};

type Section = { z: number; points: [x: number, y: number][] };

/** Joins sections from front to back, on both sides. */
function hull(g: GeometryBuilder, sections: Section[], paint: (level: number) => Color): void {
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1]!, b = sections[i]!;
    for (let k = 1; k < a.points.length; k++) {
      const [ax, ay] = a.points[k - 1]!, [bx, by] = a.points[k]!, [cx, cy] = b.points[k]!, [dx, dy] = b.points[k - 1]!;
      for (const s of [-1, 1]) {
        faceTo(g, [[ax * s, ay, a.z], [bx * s, by, a.z], [cx * s, cy, b.z], [dx * s, dy, b.z]], paint(k - 1), ((ax + bx) / 2) * s, k === 1 ? 0 : (ay + by) * 0.6, 0);
      }
    }
  }
}

/** Bar between two points, for pillars. */
function beam(g: GeometryBuilder, a: Point, b: Point, wide: number, deep: number, color: Color): void {
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const shift = (p: Point, s: number): Point => [p[0] + dx * wide + (dz ? s * wide : 0), p[1], p[2] + dz * deep + (dx ? s * deep : 0)];
    faceTo(g, [shift(a, -1), shift(a, 1), shift(b, 1), shift(b, -1)], color, dx, 0, dz);
  }
}

interface Parts { shell: GeometryBuilder; glass: GeometryBuilder; lamps: GeometryBuilder }

/** Y is relative to the centre of the body. */
function addBody({ shell: g, glass, lamps }: Parts, look: Look, paint: Color, roof: Color): void {
  const body = bodyOf(look), s = SHAPES[body];
  const pane = GLASS[choiceOf(look, 'carGlass')];
  const decal = new Color(colorOf(look, 'carDecalColor')), twoTone = choiceOf(look, 'carDecal') === 'twotone';
  const [s0, s1] = s.screen, [r1, r0] = s.rear;
  const dark = paint.clone().multiplyScalar(0.8);
  const section = (z: number, half: number, low: number, top: number, middle = top + 0.035): Section => ({
    z, points: [[half - 0.09, low], [half - 0.01, low + 0.1], [half, 0.02], [half - 0.025, top - 0.07], [half - 0.1, top], [0, middle]],
  });
  const nose = s.nose ?? 0.12;
  // The bonnet of the old ones is narrow and round between the wings.
  const front = [section(-L, W - 0.12, LOW + 0.06, nose, nose + 0.01), section(-L + 0.1, W - 0.03, LOW, nose + 0.08 * (nose > 0.2 ? 0.5 : 1), nose + 0.11), section(-L + 0.45, W, LOW, 0.255 - (0.12 - Math.min(0.12, nose)) * 0.3), section(s0, W, LOW, BELT)];
  const end = s.bed ? W - 0.02 : W - 0.1;
  const back = [section(r0, W, LOW, s.bed ? s.deck : BELT), section(L - 0.4, W, LOW, s.deck), section(L - 0.06, W - 0.03, LOW, s.deck - 0.03), section(L, end, LOW + 0.06, s.deck - 0.09)];
  const colors = (k: number): Color => (k === 0 ? TRIM : twoTone && k < 3 ? decal : k === 1 ? dark : paint);
  const sides = (all: Section[], count: number): Section[] => all.map((x) => ({ z: x.z, points: x.points.slice(0, count) }));
  hull(g, front, colors);
  // Along the cabin and the bed the body is open at the top.
  hull(g, sides([front.at(-1)!, section(s.middle, W, LOW, BELT), back[0]!], 5), colors);
  hull(g, s.bed ? sides(back, 5) : back, colors);
  for (const [c, dz] of [[front[0]!, -1], [back.at(-1)!, 1]] as const) {
    const right = c.points.map(([x, y]): Point => [x, y, c.z]);
    faceTo(g, [...right, ...right.slice(0, -1).reverse().map((p): Point => [-p[0], p[1], p[2]])], dz < 0 ? paint : dark, 0, 0, dz);
  }

  // Cabin: glass between pillars, under a roof of its own colour.
  const low = W - 0.1, high = s.roof ? W - 0.25 : W - 0.2, top = s.top ?? (s.roof ? ROOF : 0.7);
  const at = (side: number, z: number, up: boolean): Point => [side * (up ? high : low), up ? top : BELT, z];
  const windscreen = [at(-1, s0, false), at(1, s0, false), at(1, s1, true), at(-1, s1, true)];
  faceTo(glass, windscreen, pane, 0, 0.5, -1);
  // Without a roof it is seen from behind too.
  if (!s.roof) faceTo(glass, windscreen, pane, 0, -0.5, 1);
  if (s.roof) {
    faceTo(glass, [at(-1, r0, false), at(1, r0, false), at(1, r1, true), at(-1, r1, true)], pane, 0, 0.5, 1);
    for (const k of [-1, 1]) {
      const m0 = at(k, s.middle, false), m1 = at(k, Math.min(s.middle, r1), true);
      faceTo(glass, [at(k, s0, false), m0, m1, at(k, s1, true)], pane, k, 0.2, 0);
      // Where the roof ends near this pillar, the pane is almost a triangle.
      faceTo(glass, [m0, at(k, r0, false), at(k, r1, true), m1], pane, k, 0.2, 0);
      beam(g, at(k, r0 - 0.03, false), at(k, r1, true), 0.028, body === 'hatch' || body === 'suv' ? 0.09 : 0.06, paint);
      // Long cabins have one more pillar.
      if (r1 - s.middle > 0.9) beam(g, at(k, s.middle + 0.82, false), at(k, s.middle + 0.78, true), 0.021, 0.05, body === 'suv' ? paint : TRIM);
      beam(g, m0, m1, 0.02, 0.035, TRIM);
    }
    addFrustum(g, { y: top - 0.02, x: high + 0.025, front: s1 - 0.03, back: r1 + 0.05 }, { y: top + 0.06, x: high - 0.07, front: s1 + 0.12, back: r1 - 0.06 }, roof);
  } else {
    beam(g, at(-1, s1, true), at(1, s1, true), 0.02, 0.025, TRIM);
    addBox(g, [0, top, s1], [high * 2, 0.04, 0.04], TRIM);
    if (s.open) {
      // Bar behind the front seats, and the spare wheel.
      tube(g, [[-low, BELT, 0.62], [-high, top + 0.04, 0.62], [high, top + 0.04, 0.62], [low, BELT, 0.62]], 0.035, BLACK);
      const turned: Point[] = Array.from({ length: 14 }, (_, i): Point => [Math.cos((i / 14) * Math.PI * 2) * 0.27, 0.1 + Math.sin((i / 14) * Math.PI * 2) * 0.27, L + 0.05]);
      faceTo(g, turned, TYRE, 0, 0, 1);
      turned.forEach((p, i) => {
        const q = turned[(i + 1) % turned.length]!;
        faceTo(g, [p, q, [q[0], q[1], L - 0.05], [p[0], p[1], L - 0.05]], TYRE, p[0], p[1] - 0.1, 0);
      });
      faceTo(g, turned.map(([x, y]): Point => [x * 0.6, 0.1 + (y - 0.1) * 0.6, L + 0.056]), new Color(colorOf(look, 'carWheelColor')), 0, 0, 1);
    } else {
      // The folded top lies behind the seats.
      addFrustum(g, { y: BELT, x: low - 0.04, front: r0 - 0.16, back: r0 + 0.3 }, { y: BELT + 0.12, x: low - 0.12, front: r0 - 0.12, back: r0 + 0.2 }, roof);
    }
  }
  for (const k of [-1, 1]) beam(g, at(k, s0 + 0.01, false), at(k, s1, true), 0.024, 0.03, paint);

  if (s.bed) {
    const floor = -0.02, x = W - 0.12;
    faceTo(g, [[-x, floor, r0 + 0.06], [x, floor, r0 + 0.06], [x, floor, L - 0.09], [-x, floor, L - 0.09]], TRIM, 0, 1, 0);
    for (const k of [-1, 1]) faceTo(g, [[k * x, floor, r0], [k * x, floor, L - 0.06], [k * x, s.deck, L - 0.06], [k * x, s.deck, r0]], dark, -k, 0, 0);
    faceTo(g, [[-x, floor, L - 0.09], [x, floor, L - 0.09], [x, s.deck - 0.05, L - 0.06], [-x, s.deck - 0.05, L - 0.06]], dark, 0, 0, -1);
    addBox(g, [0, (BELT + floor) / 2, r0 + 0.02], [W * 2 - 0.2, BELT - floor, 0.05], paint);
  }

  for (const k of [-1, 1]) {
    const lampY = nose < 0.1 ? nose - 0.05 : 0.055;
    if (s.old || s.open) {
      const round = (r: number, z: number): Point[] => Array.from({ length: 10 }, (_, i): Point => [k * 0.56 + Math.cos((i / 10) * Math.PI * 2) * r, 0.08 + Math.sin((i / 10) * Math.PI * 2) * r, z]);
      const rim = round(0.125, -L - 0.045);
      faceTo(g, rim, CHROME, 0, 0, -1);
      faceTo(g, round(0.1, -L - 0.052), LAMP, 0, 0, -1);
      faceTo(lamps, round(0.1, -L - 0.056), BRIGHT, 0, 0, -1);
      rim.forEach((p, i) => {
        const q = rim[(i + 1) % rim.length]!;
        faceTo(g, [p, q, [q[0], q[1], -L + 0.12], [p[0], p[1], -L + 0.12]], paint, p[0] - k * 0.56, p[1] - 0.08, 0);
      });
    } else {
      const high = body === 'coupe' ? 0.07 : 0.115;
      addBox(g, [k * 0.5, lampY, -L + 0.03], [0.32, high, 0.1], LAMP);
      addBox(lamps, [k * 0.5, lampY, -L + 0.026], [0.325, high + 0.005, 0.1], BRIGHT);
    }
    if (s.old) {
      // Wings that stand out from the body.
      for (const z of [CAR.frontAxle, CAR.rearAxle]) addFrustum(g, { y: 0.05, x: 0.11, front: z - 0.5, back: z + 0.5 }, { y: 0.3, x: 0.07, front: z - 0.26, back: z + 0.26 }, paint, k * (W - 0.05));
    }
    addBox(g, [k * 0.63, 0.06, L - 0.01], [0.2, 0.17, 0.05], TAIL);
    addBox(lamps, [k * 0.63, 0.06, L - 0.004], [0.205, 0.175, 0.05], TAIL_ON);
    for (const z of [CAR.frontAxle, CAR.rearAxle]) addArch(g, k, z, choiceOf(look, 'carWheels') === 'offroad' ? TRIM : dark, s.old ? 0.02 : 0);
  }
  addBox(g, [0, -0.235, -L + 0.03], [1.42, 0.13, 0.12], TRIM);
  addBox(g, [0, -0.235, L - 0.03], [1.42, 0.13, 0.12], TRIM);
  addDetails(g, s, paint, look);
  addDecal(g, look, s, front, back, decal);
  if (hasRoof(look)) addExtra(g, look, top + 0.06, s1 + 0.12, r1 - 0.06, high - 0.07);
  if (hasSpoiler(look)) addSpoiler(g, look, s, paint, top);
}

/** Dark opening behind the wheel, with a lip around it. */
function addArch(g: GeometryBuilder, side: number, z: number, lip: Color, out: number): void {
  const n = 9, wide = W + out;
  const around = (r: number, x: number): Point[] => Array.from({ length: n + 1 }, (_, i): Point => {
    const a = (i / n) * Math.PI;
    return [side * x, -0.19 + Math.sin(a) * r, z + Math.cos(a) * r];
  });
  const inner = around(0.41, wide + 0.004);
  faceTo(g, [[side * (wide + 0.004), LOW + 0.03, z + 0.41], ...inner, [side * (wide + 0.004), LOW + 0.03, z - 0.41]], FLOOR, side, 0, 0);
  const near = around(0.41, wide + 0.018), far = around(0.46, wide + 0.002);
  for (let i = 0; i < n; i++) faceTo(g, [near[i]!, near[i + 1]!, far[i + 1]!, far[i]!], lip, side, 0, 0);
}

function addDetails(g: GeometryBuilder, s: Shape, paint: Color, look: Look): void {
  const seats = new Color(colorOf(look, 'carSeats'));
  // Grille, lamps and blank plates.
  if (s.open) for (let i = 0; i < 7; i++) addBox(g, [(i - 3) * 0.085, 0.05, -L - 0.004], [0.035, 0.22, 0.02], TRIM);
  else if (!s.old) {
    const y = Math.min(-0.02, (s.nose ?? 0.12) - 0.13);
    addBox(g, [0, y, -L], [0.64, 0.1, 0.03], TRIM);
    for (const k of [-0.025, 0.025]) addBox(g, [0, y + k, -L - 0.012], [0.6, 0.012, 0.02], CHROME);
  } else addBox(g, [0, -0.17, -L - 0.03], [1.5, 0.05, 0.05], CHROME);
  for (const [z, d] of [[-L - 0.035, -1], [L + 0.035, 1]] as const) {
    addBox(g, [0, -0.2, z], [0.4, 0.13, 0.015], PLATE);
    addBox(g, [0, -0.15, z + d * 0.004], [0.4, 0.028, 0.015], PLATE_TOP);
  }
  for (const k of [-1, 1]) {
    if (!s.old && !s.open && (s.nose ?? 1) > 0.07) addBox(g, [k * 0.7, 0.055, -L + 0.03], [0.075, 0.115, 0.1], AMBER);
    addBox(g, [k * (W + 0.07), BELT + 0.07, s.screen[0] + 0.32], [0.13, 0.1, 0.07], paint);
    addBox(g, [k * (W + 0.07), BELT + 0.07, s.screen[0] + 0.357], [0.1, 0.075, 0.006], CHROME);
    // Door: its joints and the handle.
    const doors = s.bed || !s.roof || s.old || bodyOf(look) === 'coupe' ? [s.screen[0] + 0.24, s.middle] : [s.screen[0] + 0.24, s.middle, Math.min(1, s.rear[0] + 0.05)];
    for (const z of doors) addBox(g, [k * (W - 0.004), 0.02, z], [0.012, 0.42, 0.012], TRIM);
    for (const z of doors.slice(1)) addBox(g, [k * (W + 0.002), 0.13, z - 0.15], [0.03, 0.025, 0.14], CHROME);
    addBox(g, [k * (W - 0.02), -0.3, 0], [0.05, 0.05, 1.6], TRIM);
  }
  // Inside: floor, seats, dashboard and steering wheel.
  const back = s.bed || !s.roof ? s.rear[1] - 0.03 : s.rear[1];
  const x = W - 0.1;
  faceTo(g, [[-x, -0.3, s.screen[0]], [x, -0.3, s.screen[0]], [x, -0.3, back], [-x, -0.3, back]], FLOOR, 0, 1, 0);
  for (const k of [-1, 1]) faceTo(g, [[k * x, -0.3, s.screen[0]], [k * x, -0.3, back], [k * x, BELT, back], [k * x, BELT, s.screen[0]]], TRIM, -k, 0, 0);
  for (const [z, d] of [[s.screen[0], 1], [back, -1]] as const) faceTo(g, [[-x, -0.3, z], [x, -0.3, z], [x, BELT, z], [-x, BELT, z]], TRIM, 0, 0, d);
  addFrustum(g, { y: 0, x: x - 0.01, front: s.screen[0], back: -0.44 }, { y: BELT + 0.02, x: x - 0.02, front: s.screen[0], back: -0.52 }, TRIM);
  // Boxes over the rear wheels, which would show inside the cabin or the bed. The folded top hides them.
  if (s.roof || s.open) for (const k of [-1, 1]) addFrustum(g, { y: -0.3, x: 0.078, front: CAR.rearAxle - 0.42, back: CAR.rearAxle + 0.42 }, { y: 0.24, x: 0.078, front: CAR.rearAxle - 0.3, back: s.bed ? CAR.rearAxle + 0.3 : Math.min(CAR.rearAxle + 0.3, s.rear[1]) }, TRIM, k * 0.683);
  const seat = (cx: number, z: number, half: number): void => {
    addFrustum(g, { y: -0.3, x: half, front: z - 0.42, back: z + 0.14 }, { y: -0.2, x: half, front: z - 0.44, back: z + 0.12 }, seats, cx);
    addFrustum(g, { y: -0.2, x: half, front: z + 0.08, back: z + 0.2 }, { y: 0.36, x: half - 0.03, front: z + 0.2, back: z + 0.29 }, seats, cx);
    addBox(g, [cx, 0.44, z + 0.27], [0.2, 0.12, 0.07], seats);
  };
  seat(-0.34, 0.32, 0.23);
  seat(0.34, 0.32, 0.23);
  const bench = (s.roof && !s.bed && choiceOf(look, 'carBody') !== 'coupe') || s.open;
  if (bench) addFrustum(g, { y: -0.3, x: 0.6, front: 0.68, back: 1.06 }, { y: -0.18, x: 0.6, front: 0.66, back: 1.04 }, seats);
  if (bench) addFrustum(g, { y: -0.2, x: 0.6, front: 0.98, back: 1.08 }, { y: 0.28, x: 0.58, front: 1.1, back: 1.18 }, seats);
  const rim = 10, r = 0.17;
  const point = (i: number, k: number): Point => {
    const a = (i / rim) * Math.PI * 2;
    return [-0.34 + Math.cos(a) * r * k, 0.24 + Math.sin(a) * r * k * 0.86, -0.32 - Math.sin(a) * r * k * 0.5];
  };
  for (let i = 0; i < rim; i++) for (const d of [-1, 1]) faceTo(g, [point(i, 0.84), point(i + 1, 0.84), point(i + 1, 1), point(i, 1)], BLACK, 0, d * 0.5, d);
  beam(g, [-0.34, 0.14, -0.46], [-0.34, 0.24, -0.32], 0.02, 0.02, BLACK);
  addBox(g, [-0.34, 0.24, -0.325], [0.28, 0.04, 0.03], BLACK);
}

/**
 * Lies over the body: the height of the bonnet or the boot at a distance from the middle.
 * The top of each section is a line from the middle to the edge.
 */
function topOf(sections: Section[], x: number, z: number): number {
  const i = Math.min(sections.length - 1, Math.max(1, sections.findIndex((s) => s.z >= z)));
  const at = ({ points }: Section): number => {
    const [edge, top] = points[4]!, [, middle] = points[5]!;
    return middle + (top - middle) * Math.min(1, Math.abs(x) / edge);
  };
  const a = sections[i - 1]!, b = sections[i]!;
  return at(a) + ((at(b) - at(a)) * (z - a.z)) / (b.z - a.z || 1);
}

function addDecal(g: GeometryBuilder, look: Look, s: Shape, front: Section[], back: Section[], color: Color): void {
  const kind = choiceOf(look, 'carDecal');
  if (kind === 'none' || kind === 'twotone') return;
  const over = 0.007;
  if (kind === 'double' || kind === 'single') {
    const lines = kind === 'single' ? [[-0.2, 0], [0, 0.2]] : [[-0.21, -0.05], [0.05, 0.21]];
    for (const [x0, x1] of lines as [number, number][]) {
      for (const part of s.bed ? [front] : [front, back]) {
        for (let i = 1; i < part.length; i++) {
          const [z0, z1] = [part[i - 1]!.z, part[i]!.z];
          faceTo(g, [[x0, topOf(part, x0, z0) + over, z0], [x1, topOf(part, x1, z0) + over, z0], [x1, topOf(part, x1, z1) + over, z1], [x0, topOf(part, x0, z1) + over, z1]], color, 0, 1, 0);
        }
      }
      if (s.roof) {
        const y = (s.top ?? ROOF) + 0.06 + over, [z0, z1] = [s.screen[1] + 0.12, s.rear[0] - 0.06];
        faceTo(g, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], color, 0, 1, 0);
        faceTo(g, [[x0, y - 0.075, z0 - 0.155], [x1, y - 0.075, z0 - 0.155], [x1, y, z0], [x0, y, z0]], color, 0, 1, -0.5);
        faceTo(g, [[x0, y - 0.075, z1 + 0.115], [x1, y - 0.075, z1 + 0.115], [x1, y, z1], [x0, y, z1]], color, 0, 1, 0.5);
      }
    }
    return;
  }
  /** Patch on the side, between the wheels. The side leans in towards the top. */
  const onSide = (k: number, points: [z: number, y: number][], paint: Color): void =>
    faceTo(g, points.map(([z, y]): Point => [k * (W - Math.max(0, y - 0.02) * 0.12 - Math.max(0, 0.02 - y) * 0.045 + over), y, z]), paint, k, 0, 0);
  for (const k of [-1, 1]) {
    if (kind === 'side') {
      onSide(k, [[-0.76, -0.06], [0.76, -0.06], [0.76, 0.02], [-0.76, 0.02]], color);
      onSide(k, [[-0.76, 0.045], [0.76, 0.045], [0.76, 0.065], [-0.76, 0.065]], color);
    } else if (kind === 'checkers') {
      const n = 14, step = 1.5 / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) {
        const z = -0.75 + i * step, y = -0.075 + j * 0.075;
        onSide(k, [[z, y], [z + step, y], [z + step, y + 0.075], [z, y + 0.075]], color);
      }
    } else if (kind === 'flames') {
      for (const [y, long, half] of [[-0.18, 0.5, 0.05], [-0.08, 0.95, 0.055], [0.02, 0.62, 0.05], [0.11, 1.1, 0.045]] as const) onSide(k, [[-0.77, y - half], [-0.77, y + half], [-0.77 + long * 0.45, y + half * 0.75], [-0.77 + long, y + 0.02], [-0.77 + long * 0.45, y - half * 0.55]], color);
    } else for (const [z, y, r] of [[-0.45, -0.08, 0.12], [0.1, -0.02, 0.15], [0.56, -0.12, 0.1]] as const) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + z;
        const petal = (t: number, d: number): [number, number] => [z + Math.cos(a + t) * d, y + Math.sin(a + t) * d];
        onSide(k, [[z, y], petal(-0.5, r * 0.75), petal(-0.2, r), petal(0.2, r), petal(0.5, r * 0.75)], color);
      }
      const centre = Array.from({ length: 6 }, (_, i): [number, number] => [z + Math.cos((i / 6) * Math.PI * 2) * r * 0.3, y + Math.sin((i / 6) * Math.PI * 2) * r * 0.3]);
      faceTo(g, centre.map(([pz, py]): Point => [k * (W + 0.013), py, pz]), YOLK, k, 0, 0);
    }
  }
  if (kind !== 'flames' && kind !== 'flowers') return;
  // And on the bonnet.
  const z0 = -L + 0.1;
  if (kind === 'flames') {
    for (const [x, long, half] of [[-0.54, 0.6, 0.1], [-0.3, 0.42, 0.11], [0, 0.78, 0.14], [0.3, 0.42, 0.11], [0.54, 0.6, 0.1]] as const) {
      const p = (px: number, pz: number): Point => [px, topOf(front, px, pz) + over, pz];
      const mid = z0 + 0.35 * Math.min(1, long);
      faceTo(g, [p(x - half, z0), p(x + half, z0), p(x + half * 0.7, mid), p(x - half * 0.7, mid)], color, 0, 1, 0);
      faceTo(g, [p(x - half * 0.7, mid), p(x + half * 0.7, mid), p(x, z0 + long)], color, 0, 1, 0);
    }
  } else for (const [x, z, r] of [[-0.35, z0 + 0.45, 0.16], [0.28, z0 + 0.62, 0.13]] as const) {
    const p = (px: number, pz: number, d: number): Point => [px, topOf(front, px, pz) + d, pz];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + x;
      faceTo(g, [p(x, z, 0.012), ...[-0.5, -0.2, 0.2, 0.5].map((t) => p(x + Math.cos(a + t) * r * (Math.abs(t) > 0.3 ? 0.75 : 1), z + Math.sin(a + t) * r * (Math.abs(t) > 0.3 ? 0.75 : 1), 0.012))], color, 0, 1, 0);
    }
    faceTo(g, Array.from({ length: 6 }, (_, i) => p(x + Math.cos((i / 6) * Math.PI * 2) * r * 0.3, z + Math.sin((i / 6) * Math.PI * 2) * r * 0.3, 0.02)), YOLK, 0, 1, 0);
  }
}
const YOLK = new Color(0xe9b23c);

/** What goes over the roof, whose flat part is at `y`, between `z0` and `z1`. */
function addExtra(g: GeometryBuilder, look: Look, y: number, z0: number, z1: number, half: number): void {
  const kind = choiceOf(look, 'carExtra');
  if (kind === 'none') return;
  const middle = (z0 + z1) / 2, long = Math.max(0.5, Math.min(1.3, z1 - z0));
  if (kind === 'taxi') {
    addFrustum(g, { y, x: 0.24, front: middle - 0.09, back: middle + 0.09 }, { y: y + 0.17, x: 0.2, front: middle - 0.05, back: middle + 0.05 }, new Color(0xf6e27a));
    addBox(g, [0, y + 0.012, middle], [0.52, 0.024, 0.22], BLACK);
    for (const s of [-1, 1]) addBox(g, [0, y + 0.085, middle + s * 0.074], [0.26, 0.04, 0.012], BLACK);
    return;
  }
  // Two bars hold everything else.
  const bars = [middle - long * 0.32, middle + long * 0.32];
  for (const z of bars) {
    addBox(g, [0, y + 0.055, z], [half * 2 + 0.1, 0.025, 0.045], TRIM);
    for (const s of [-1, 1]) addBox(g, [s * half * 0.96, y + 0.02, z], [0.04, 0.07, 0.05], TRIM);
  }
  const top = y + 0.07;
  if (kind === 'rack' || kind === 'luggage') {
    const [a, b] = [middle - long / 2, middle + long / 2], x = half * 0.98;
    for (const h of [0.02, 0.1]) tube(g, [[-x, top + h, a], [x, top + h, a], [x, top + h, b], [-x, top + h, b], [-x, top + h, a]], 0.013, CHROME);
    for (const [px, pz] of [[-x, a], [x, a], [x, b], [-x, b], [-x, middle], [x, middle]] as const) addBox(g, [px, top + 0.06, pz], [0.02, 0.09, 0.02], CHROME);
    for (let i = 0; i < 6; i++) addBox(g, [0, top + 0.01, a + ((b - a) * (i + 0.5)) / 6], [x * 2, 0.012, 0.03], CHROME);
  }
  if (kind === 'luggage') {
    const box = (x: number, z: number, w: number, h: number, d: number, color: number, from = top + 0.02): void => {
      addBox(g, [x, from + h / 2, z], [w, h, d], new Color(color));
      for (const s of [-1, 1]) addBox(g, [x + s * w * 0.28, from + h / 2, z], [0.03, h + 0.012, d + 0.012], new Color(0x4a2c20));
    };
    box(-0.2, middle - long * 0.16, 0.56, 0.2, long * 0.5, 0x8a5a3e);
    box(0.32, middle - long * 0.1, 0.36, 0.26, long * 0.56, 0x2f7d86);
    box(0.06, middle + long * 0.32, 0.8, 0.16, long * 0.26, 0xb8502c);
    box(-0.16, middle - long * 0.14, 0.4, 0.13, long * 0.36, 0xe0b04a, top + 0.22);
  } else if (kind === 'surf') {
    const board = (cx: number, color: Color, stripe: Color, lift: number): void => {
      const n = 12, out = (t: number): number => 0.2 * Math.pow(Math.sin(Math.min(1, Math.max(0, t)) * Math.PI), 0.55);
      const spot = (t: number, k: number, up: number): Point => [cx + k * out(t), top + lift + up + Math.pow(Math.abs(t - 0.5) * 2, 4) * 0.06, middle - 1.05 + t * 2.1];
      for (let i = 0; i < n; i++) {
        const [a, b] = [i / n, (i + 1) / n];
        for (const [up, d] of [[0.045, 1], [0, -1]] as const) faceTo(g, [spot(a, -1, up), spot(a, 1, up), spot(b, 1, up), spot(b, -1, up)].filter((p, j, all) => all.findIndex((q) => q.every((v, m) => Math.abs(v - p[m]!) < 1e-6)) === j), color, 0, d, 0);
        for (const k of [-1, 1]) faceTo(g, [spot(a, k, 0), spot(b, k, 0), spot(b, k, 0.045), spot(a, k, 0.045)].filter((p, j, all) => all.findIndex((q) => q.every((v, m) => Math.abs(v - p[m]!) < 1e-6)) === j), color, k, 0, 0);
        if (i > 0 && i < n - 1) faceTo(g, [spot(a, -0.18, 0.049), spot(a, 0.18, 0.049), spot(b, 0.18, 0.049), spot(b, -0.18, 0.049)], stripe, 0, 1, 0);
      }
    };
    board(-0.24, new Color(0xf4ead6), new Color(0xb8502c), 0);
    board(0.24, new Color(0xe0b04a), new Color(0x2f7d86), 0);
  } else if (kind === 'ladder') {
    for (const s of [-1, 1]) addBox(g, [s * 0.2, top + 0.02, middle], [0.045, 0.05, 2.2], new Color(0xd8a24a));
    for (let i = 0; i < 9; i++) addBox(g, [0, top + 0.02, middle - 1 + i * 0.25], [0.4, 0.025, 0.035], new Color(0xb98234));
  } else if (kind === 'bike') {
    const color = new Color(0xc8312b), r = 0.29, base = top + r;
    for (const z of [middle - 0.48, middle + 0.48]) {
      const ring = Array.from({ length: 13 }, (_, i): Point => [0.1, base + Math.sin((i / 12) * Math.PI * 2) * r, z + Math.cos((i / 12) * Math.PI * 2) * r]);
      tube(g, ring, 0.018, BLACK);
      for (let i = 0; i < 6; i += 1) tube(g, [ring[i]!, ring[i + 6]!], 0.004, CHROME);
    }
    const p = (z: number, h: number): Point => [0.1, base + h, middle + z];
    for (const line of [[p(-0.36, 0.3), p(0.16, 0.28), p(0.02, -0.02), p(-0.36, 0.3)], [p(0.16, 0.28), p(0.48, 0), p(0.02, -0.02)], [p(-0.33, 0.38), p(-0.48, 0)], [p(0.17, 0.36), p(0.02, -0.02)]]) tube(g, line, 0.016, color);
    addBox(g, p(0.18, 0.39), [0.09, 0.035, 0.2], BLACK);
    tube(g, [[-0.12, base + 0.42, middle - 0.36], [0.1, base + 0.4, middle - 0.33], [0.32, base + 0.42, middle - 0.36]], 0.014, BLACK);
  }
}

function addSpoiler(g: GeometryBuilder, look: Look, s: Shape, paint: Color, top: number): void {
  const kind = choiceOf(look, 'carSpoiler');
  if (kind === 'none') return;
  // Over the rear window of the cars with no boot, and over the boot of the others.
  const high = s.rear[1] > 1.45 && s.roof && s.rear[0] > 1;
  const [y, z, half] = high ? [top + 0.045, s.rear[0] + 0.05, 0.56] : [s.deck + 0.01, L - 0.16, 0.66];
  if (kind === 'lip') {
    addFrustum(g, { y: y - 0.02, x: half, front: z - 0.1, back: z + 0.08 }, { y: y + 0.05, x: half - 0.03, front: z + 0.05, back: z + 0.13 }, paint);
    return;
  }
  const up = high ? 0.12 : 0.24;
  for (const k of [-1, 1]) {
    addFrustum(g, { y: y - 0.02, x: 0.022, front: z - 0.08, back: z + 0.06 }, { y: y + up, x: 0.022, front: z - 0.02, back: z + 0.1 }, BLACK, k * half * 0.66);
    addBox(g, [k * half, y + up + 0.02, z + 0.04], [0.025, 0.13, 0.26], BLACK);
  }
  addFrustum(g, { y: y + up, x: half, front: z - 0.08, back: z + 0.14 }, { y: y + up + 0.03, x: half, front: z - 0.06, back: z + 0.15 }, paint);
}

function addWheel(g: GeometryBuilder, look: Look): void {
  const kind = choiceOf(look, 'carWheels'), rim = new Color(colorOf(look, 'carWheelColor'));
  const spokes = { spokes: 7, steel: 0, sport: 5, whitewall: 0, wire: 14, offroad: 6 }[kind];
  const sides = kind === 'sport' ? 20 : kind === 'offroad' ? 18 : 14;
  const r = CAR.wheelRadius;
  const half = kind === 'offroad' ? 0.14 : 0.11;
  const inner = { spokes: 0.66, steel: 0.62, sport: 0.76, whitewall: 0.6, wire: 0.68, offroad: 0.56 }[kind];
  const at = (i: number, radius: number, x: number): Point => {
    const a = (i / sides) * Math.PI * 2;
    return [x, Math.sin(a) * radius, Math.cos(a) * radius];
  };
  const dim = rim.clone().multiplyScalar(0.72);
  for (let i = 0; i < sides; i++) {
    const up = Math.sin(((i + 0.5) / sides) * Math.PI * 2), ahead = Math.cos(((i + 0.5) / sides) * Math.PI * 2);
    // Blocks of rubber on the rough ones.
    const tread = kind === 'offroad' && i % 2 ? r * 0.93 : r;
    faceTo(g, [at(i, tread, -half), at(i, tread, half), at(i + 1, tread, half), at(i + 1, tread, -half)], TYRE, 0, up, ahead);
    for (const s of [-1, 1]) {
      const x = s * half;
      if (kind === 'whitewall') {
        faceTo(g, [at(i, r, x), at(i + 1, r, x), at(i + 1, r * 0.87, x), at(i, r * 0.87, x)], TYRE, s, 0, 0);
        faceTo(g, [at(i, r * 0.87, x), at(i + 1, r * 0.87, x), at(i + 1, inner * r, x), at(i, inner * r, x)], CREAM, s, 0, 0);
      } else faceTo(g, [at(i, tread, x), at(i + 1, tread, x), at(i + 1, inner * r, x), at(i, inner * r, x)], TYRE, s, 0, 0);
      if (kind === 'steel' || kind === 'whitewall') {
        // Hubcap: a dome with slots, which make the rotation visible.
        faceTo(g, [at(i, inner * r, x), at(i + 1, inner * r, x), at(i + 1, inner * r * 0.72, x + s * 0.02), at(i, inner * r * 0.72, x + s * 0.02)], i % 2 ? rim : TRIM, s, 0, 0);
        faceTo(g, [at(i, inner * r * 0.72, x + s * 0.02), at(i + 1, inner * r * 0.72, x + s * 0.02), [x + s * 0.035, 0, 0]], i % 2 ? rim : dim, s, 0, 0);
      } else faceTo(g, [at(i, inner * r, x), at(i + 1, inner * r, x), [x - s * 0.05, 0, 0]], TRIM, s, 0, 0);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * half;
    const ring = (radius: number, wide: number, color: Color): void => {
      for (let i = 0; i < sides; i++) faceTo(g, [at(i, radius, x + s * 0.006), at(i + 1, radius, x + s * 0.006), at(i + 1, radius - wide, x + s * 0.006), at(i, radius - wide, x + s * 0.006)], color, s, 0, 0);
    };
    if (spokes) {
      ring(inner * r, kind === 'wire' ? 0.02 : 0.026, rim);
      for (let k = 0; k < spokes; k++) {
        const a = (k / spokes) * Math.PI * 2, wide = { spokes: 0.2, sport: 0.24, wire: 0.035, offroad: 0.22, steel: 0, whitewall: 0 }[kind];
        const p = (d: number, t: number, o: number): Point => [x + s * o, Math.sin(a + t) * d * r, Math.cos(a + t) * d * r];
        faceTo(g, [p(0.1, -1, 0.012), p(inner - 0.03, -wide, 0.002), p(inner - 0.03, wide, 0.002), p(0.1, 1, 0.012)], k % 2 && kind === 'wire' ? dim : rim, s, 0, 0);
      }
      faceTo(g, Array.from({ length: 8 }, (_, i): Point => [x + s * 0.02, Math.sin((i / 8) * Math.PI * 2) * 0.055, Math.cos((i / 8) * Math.PI * 2) * 0.055]), dim, s, 0, 0);
    }
  }
}

/** What the model needs to know about a car, from the physics or from the network. */
export interface CarState {
  position: Vector3;
  rotation: Quaternion;
  /** Forward speed in m/s. */
  speed: number;
  /** Angle of the front wheels. Positive turns right. */
  steer: number;
  braking: boolean;
  /** Somebody is driving it. */
  driven: boolean;
  /** Height of each wheel relative to the body: front left, front right, rear left, rear right. */
  wheels: number[];
}
/** Height of the wheels with the suspension at rest. */
const WHEEL_REST = -0.33;
/** Just above the street, with the car at rest. */
const GROUND = WHEEL_REST - CAR.wheelRadius + 0.05;
export const createCarState = (): CarState => ({ position: new Vector3(), rotation: new Quaternion(), speed: 0, steer: 0, braking: false, driven: false, wheels: [WHEEL_REST, WHEEL_REST, WHEEL_REST, WHEEL_REST] });

const material = litAtNight(new MeshLambertMaterial({ vertexColors: true }), 'model');
const glassMaterial = litAtNight(new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false }), 'model');
const darkGlassMaterial = litAtNight(new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.86, depthWrite: false }), 'model');
/** Lamps that are on. */
const lampMaterial = new MeshBasicMaterial({ vertexColors: true });
const BRIGHT = new Color(0xfff3d2), TAIL_ON = new Color(0xc23526);
/** From this much of the night on, drivers turn on the lights. */
const LIGHTS_ON = 0.35;
const GLOW = { none: 0, white: 0xf4f1e6, blue: 0x2f7fff, pink: 0xff4fa8, green: 0x3fe07a, orange: 0xff8a2a };
const glowMaterial = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false });
const brakeMaterial = new MeshBasicMaterial({ color: 0xff3a22 });
let brakeGeometry: BufferGeometry | null = null;

/** Few people have the same body, but many have the same wheels. */
const wheelGeometries = new Map<string, BufferGeometry>();
function wheelsOf(look: Look): BufferGeometry {
  const key = `${look.carWheels}/${look.carWheelColor}`;
  let geometry = wheelGeometries.get(key);
  if (!geometry) {
    const g = new GeometryBuilder();
    addWheel(g, look);
    wheelGeometries.set(key, (geometry = g.build()));
  }
  return geometry;
}

/** Light on the ground, brightest under the body. */
const glowGeometries = new Map<number, BufferGeometry>();
function glowOf(color: number): BufferGeometry {
  let geometry = glowGeometries.get(color);
  if (!geometry) {
    const g = new GeometryBuilder(), n = 28;
    const bright = new Color(color).multiplyScalar(0.28), none = new Color(0);
    const edge = (i: number, k: number): Point => {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), t = Math.sin(a);
      const round = Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(t), 4), -0.25);
      return [c * round * (W * 0.9 + k * 0.6), GROUND, t * round * (L * 0.94 + k * 0.6)];
    };
    const middle = g.vertex(0, GROUND, 0, 0, 1, 0, bright);
    const rings = [0, 1].map((k) => Array.from({ length: n }, (_, i) => g.vertex(...edge(i, k), 0, 1, 0, k ? none : bright)));
    for (let i = 0; i < n; i++) {
      const [a, b] = [rings[0]![i]!, rings[0]![(i + 1) % n]!], [c, d] = [rings[1]![i]!, rings[1]![(i + 1) % n]!];
      g.triangle(middle, b, a);
      g.triangle(a, b, d);
      g.triangle(a, d, c);
    }
    glowGeometries.set(color, (geometry = g.build()));
  }
  return geometry;
}

function sharedBrakeLamps(): BufferGeometry {
  if (!brakeGeometry) {
    const g = new GeometryBuilder();
    for (const k of [-1, 1]) addBox(g, [k * 0.63, 0.06, L + 0.003], [0.21, 0.18, 0.05], TAIL);
    brakeGeometry = g.build();
  }
  return brakeGeometry;
}

function buildCar(look: Look): [shell: BufferGeometry, glass: BufferGeometry, lamps: BufferGeometry] {
  const parts = { shell: new GeometryBuilder(), glass: new GeometryBuilder(), lamps: new GeometryBuilder() };
  const paint = new Color(colorOf(look, 'carPaint'));
  const roof = { cream: CREAM, paint, black: BLACK }[choiceOf(look, 'carRoof')];
  addBody(parts, look, paint, roof);
  return [parts.shell.build(), parts.glass.build(), parts.lamps.build()];
}

export class CarModel {
  readonly root = new Group();
  private readonly shell: Mesh;
  private readonly glass: Mesh;
  private readonly brakes: Mesh;
  private readonly lamps: Mesh;
  private readonly wheels: Mesh[] = [];
  private readonly glow: Mesh;
  private spin = 0;

  constructor(look: Look) {
    const [shell, glass, lamps] = buildCar(look);
    this.shell = new Mesh(shell, material);
    this.shell.castShadow = true;
    this.glass = new Mesh(glass, glassMaterial);
    this.brakes = new Mesh(sharedBrakeLamps(), brakeMaterial);
    this.brakes.visible = false;
    this.lamps = new Mesh(lamps, lampMaterial);
    this.lamps.visible = false;
    this.glow = new Mesh(glowOf(GLOW.white), glowMaterial);
    this.root.add(this.shell, this.glass, this.brakes, this.lamps, this.glow);
    for (let i = 0; i < 4; i++) {
      const wheel = new Mesh(wheelsOf(look), material);
      wheel.castShadow = true;
      wheel.rotation.order = 'YXZ';
      wheel.position.set(i % 2 ? CAR.wheelTrack : -CAR.wheelTrack, WHEEL_REST, i < 2 ? CAR.frontAxle : CAR.rearAxle);
      this.wheels.push(wheel);
      this.root.add(wheel);
    }
    this.dress(look);
  }

  /** What is shared with other cars. */
  private dress(look: Look): void {
    this.glass.material = choiceOf(look, 'carGlass') === 'dark' ? darkGlassMaterial : glassMaterial;
    const light = GLOW[choiceOf(look, 'carGlow')];
    this.glow.visible = light > 0;
    if (light) this.glow.geometry = glowOf(light);
    for (const wheel of this.wheels) wheel.geometry = wheelsOf(look);
  }

  setLook(look: Look): void {
    this.dispose();
    [this.shell.geometry, this.glass.geometry, this.lamps.geometry] = buildCar(look);
    this.dress(look);
  }

  /** The wheels and the lights are shared by every car. */
  dispose(): void {
    this.shell.geometry.dispose();
    this.glass.geometry.dispose();
    this.lamps.geometry.dispose();
  }

  update(state: CarState, dt: number): void {
    this.root.position.copy(state.position);
    this.root.quaternion.copy(state.rotation);
    this.brakes.visible = state.braking;
    this.lamps.visible = state.driven && nightness() > LIGHTS_ON;
    if (this.lamps.visible) addBeam(state.position, state.rotation);
    this.spin = (this.spin - (state.speed / CAR.wheelRadius) * dt) % (Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      const wheel = this.wheels[i]!;
      wheel.position.y = state.wheels[i]!;
      wheel.rotation.set(this.spin, i < 2 ? -state.steer : 0, 0);
    }
  }
}
