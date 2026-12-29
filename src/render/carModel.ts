import { Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { choiceOf, colorOf } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { CAR } from '../config/tuning.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { faceTo } from './loft.ts';

const GLASS = new Color(0x26333d);
const CLEAR_GLASS = new Color(0x6d8590);
const TRIM = new Color(0x2c2928);
const CHROME = new Color(0xc9ccca);
const LAMP = new Color(0xfff0c4);
const TAIL = new Color(0x9c211a);
const AMBER = new Color(0xe08a2a);
const PLATE = new Color(0xe9ebec);
const PLATE_TOP = new Color(0x2a4fa0);
const TYRE = new Color(0x2a2728);
const HUB = new Color(0xc6c5c0);
const SEATS = new Color(0x6a4a38);
const FLOOR = new Color(0x24201f);
const CREAM = new Color(0xf2e6cf);
const BLACK = new Color(0x2b2c30);

const PARKED_HEIGHT = 0.68;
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
}
/** Small cars of no real brand. All have the size of the collider. */
const SHAPES: Record<CarBody, Shape> = {
  hatch: { screen: [-0.98, -0.34], rear: [1.18, 1.72], deck: 0.3, middle: 0.46, roof: true },
  sedan: { screen: [-0.95, -0.36], rear: [0.78, 1.3], deck: 0.31, middle: 0.34, roof: true },
  pickup: { screen: [-0.98, -0.4], rear: [0.5, 0.58], deck: 0.27, middle: 0.44, roof: true, bed: true },
  convertible: { screen: [-0.86, -0.36], rear: [0.95, 0.95], deck: 0.3, middle: 0.5, roof: false },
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

interface Parts { shell: GeometryBuilder; glass: GeometryBuilder }

/** Y is relative to the centre of the body. `full` adds the inside and the small parts. */
function addBody({ shell: g, glass }: Parts, body: CarBody, paint: Color, roof: Color, full: boolean): void {
  const s = SHAPES[body];
  const [s0, s1] = s.screen, [r1, r0] = s.rear;
  const dark = paint.clone().multiplyScalar(0.8);
  const section = (z: number, half: number, low: number, top: number, middle = top + 0.035): Section => ({
    z, points: [[half - 0.09, low], [half - 0.01, low + 0.1], [half, 0.02], [half - 0.025, top - 0.07], [half - 0.1, top], [0, middle]],
  });
  const front = [section(-L, W - 0.12, LOW + 0.06, 0.12, 0.13), section(-L + 0.1, W - 0.03, LOW, 0.2, 0.23), section(-L + 0.45, W, LOW, 0.255), section(s0, W, LOW, BELT)];
  const end = s.bed ? W - 0.02 : W - 0.1;
  const back = [section(r0, W, LOW, s.bed ? s.deck : BELT), section(L - 0.4, W, LOW, s.deck), section(L - 0.06, W - 0.03, LOW, s.deck - 0.03), section(L, end, LOW + 0.06, s.deck - 0.09)];
  const colors = (k: number): Color => (k === 0 ? TRIM : k === 1 ? dark : paint);
  const sides = (all: Section[], count: number): Section[] => all.map((x) => ({ z: x.z, points: x.points.slice(0, count) }));
  if (!full) {
    // Fewer sections: nobody looks closely at a parked car.
    front.splice(2, 1);
    back.splice(2, 1);
  }
  hull(g, front, colors);
  // Along the cabin and the bed the body is open at the top.
  hull(g, sides([front.at(-1)!, section(s.middle, W, LOW, BELT), back[0]!], full || s.bed ? 5 : 6), colors);
  hull(g, s.bed ? sides(back, 5) : back, colors);
  for (const [c, dz] of [[front[0]!, -1], [back.at(-1)!, 1]] as const) {
    const right = c.points.map(([x, y]): Point => [x, y, c.z]);
    faceTo(g, [...right, ...right.slice(0, -1).reverse().map((p): Point => [-p[0], p[1], p[2]])], dz < 0 ? paint : dark, 0, 0, dz);
  }

  // Cabin: glass between pillars, under a roof of its own colour.
  const low = W - 0.1, high = s.roof ? W - 0.25 : W - 0.2, top = s.roof ? ROOF : 0.7;
  const at = (side: number, z: number, up: boolean): Point => [side * (up ? high : low), up ? top : BELT, z];
  const pane = full ? CLEAR_GLASS : GLASS;
  faceTo(glass, [at(-1, s0, false), at(1, s0, false), at(1, s1, true), at(-1, s1, true)], pane, 0, 0.5, -1);
  if (s.roof) {
    faceTo(glass, [at(-1, r0, false), at(1, r0, false), at(1, r1, true), at(-1, r1, true)], pane, 0, 0.5, 1);
    for (const k of [-1, 1]) {
      const m0 = at(k, s.middle, false), m1 = at(k, Math.min(s.middle, r1), true);
      faceTo(glass, [at(k, s0, false), m0, m1, at(k, s1, true)], pane, k, 0.2, 0);
      if (r1 - s.middle > 0.1) faceTo(glass, [m0, at(k, r0, false), at(k, r1, true), m1], pane, k, 0.2, 0);
      beam(g, at(k, r0 - 0.03, false), at(k, r1, true), 0.028, body === 'hatch' ? 0.09 : 0.06, paint);
      if (full) beam(g, m0, m1, 0.02, 0.035, TRIM);
    }
    addFrustum(g, { y: ROOF - 0.02, x: high + 0.025, front: s1 - 0.03, back: r1 + 0.05 }, { y: ROOF + 0.06, x: high - 0.07, front: s1 + 0.12, back: r1 - 0.06 }, roof);
  } else {
    beam(g, at(-1, s1, true), at(1, s1, true), 0.02, 0.025, TRIM);
    addBox(g, [0, top, s1], [high * 2, 0.04, 0.04], TRIM);
    // The folded top lies behind the seats.
    addFrustum(g, { y: BELT, x: low - 0.04, front: r0 - 0.16, back: r0 + 0.3 }, { y: BELT + 0.12, x: low - 0.12, front: r0 - 0.12, back: r0 + 0.2 }, roof);
  }
  for (const k of [-1, 1]) beam(g, at(k, s0 + 0.01, false), at(k, s1, true), 0.024, 0.03, full ? paint : TRIM);

  if (s.bed) {
    const floor = -0.02, x = W - 0.12;
    faceTo(g, [[-x, floor, r0 + 0.06], [x, floor, r0 + 0.06], [x, floor, L - 0.09], [-x, floor, L - 0.09]], TRIM, 0, 1, 0);
    for (const k of [-1, 1]) faceTo(g, [[k * x, floor, r0], [k * x, floor, L - 0.06], [k * x, s.deck, L - 0.06], [k * x, s.deck, r0]], dark, -k, 0, 0);
    faceTo(g, [[-x, floor, L - 0.09], [x, floor, L - 0.09], [x, s.deck - 0.05, L - 0.06], [-x, s.deck - 0.05, L - 0.06]], dark, 0, 0, -1);
    addBox(g, [0, (BELT + floor) / 2, r0 + 0.02], [W * 2 - 0.2, BELT - floor, 0.05], paint);
  }

  for (const k of [-1, 1]) {
    addFrustum(g, { y: 0, x: 0.17, front: -L - 0.005, back: -L + 0.2 }, { y: 0.14, x: 0.15, front: -L + 0.02, back: -L + 0.25 }, LAMP, k * 0.56);
    addBox(g, [k * 0.63, 0.06, L - 0.01], [0.2, 0.17, 0.05], TAIL);
    for (const z of [CAR.frontAxle, CAR.rearAxle]) addArch(g, k, z, dark, full);
  }
  addBox(g, [0, -0.235, -L + 0.03], [1.42, 0.13, 0.12], TRIM);
  addBox(g, [0, -0.235, L - 0.03], [1.42, 0.13, 0.12], TRIM);
  if (full) addDetails(g, s, paint);
}

/** Dark opening behind the wheel, with a lip around it. */
function addArch(g: GeometryBuilder, side: number, z: number, lip: Color, full: boolean): void {
  const n = full ? 9 : 5;
  const around = (r: number, x: number): Point[] => Array.from({ length: n + 1 }, (_, i): Point => {
    const a = (i / n) * Math.PI;
    return [side * x, -0.19 + Math.sin(a) * r, z + Math.cos(a) * r];
  });
  const inner = around(0.41, W + 0.004);
  faceTo(g, [[side * (W + 0.004), LOW + 0.03, z + 0.41], ...inner, [side * (W + 0.004), LOW + 0.03, z - 0.41]], FLOOR, side, 0, 0);
  if (!full) return;
  const near = around(0.41, W + 0.018), far = around(0.46, W + 0.002);
  for (let i = 0; i < n; i++) faceTo(g, [near[i]!, near[i + 1]!, far[i + 1]!, far[i]!], lip, side, 0, 0);
}

function addDetails(g: GeometryBuilder, s: Shape, paint: Color): void {
  // Grille, lamps and blank plates.
  addBox(g, [0, -0.02, -L], [0.7, 0.1, 0.03], TRIM);
  for (const y of [-0.045, 0.005]) addBox(g, [0, y, -L - 0.012], [0.66, 0.012, 0.02], CHROME);
  for (const [z, d] of [[-L - 0.035, -1], [L + 0.035, 1]] as const) {
    addBox(g, [0, -0.2, z], [0.4, 0.13, 0.015], PLATE);
    addBox(g, [0, -0.15, z + d * 0.004], [0.4, 0.028, 0.015], PLATE_TOP);
  }
  for (const k of [-1, 1]) {
    addBox(g, [k * 0.76, 0.06, -L + 0.07], [0.07, 0.1, 0.14], AMBER);
    addBox(g, [k * (W + 0.07), BELT + 0.07, s.screen[0] + 0.32], [0.13, 0.1, 0.07], paint);
    addBox(g, [k * (W + 0.07), BELT + 0.07, s.screen[0] + 0.357], [0.1, 0.075, 0.006], CHROME);
    // Door: its joints and the handle.
    const doors = s.bed || !s.roof ? [s.screen[0] + 0.24, s.middle] : [s.screen[0] + 0.24, s.middle, Math.min(1, s.rear[0] + 0.05)];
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
  const seat = (cx: number, z: number, half: number): void => {
    addFrustum(g, { y: -0.3, x: half, front: z - 0.42, back: z + 0.14 }, { y: -0.2, x: half, front: z - 0.44, back: z + 0.12 }, SEATS, cx);
    addFrustum(g, { y: -0.2, x: half, front: z + 0.08, back: z + 0.2 }, { y: 0.36, x: half - 0.03, front: z + 0.2, back: z + 0.29 }, SEATS, cx);
    addBox(g, [cx, 0.44, z + 0.27], [0.2, 0.12, 0.07], SEATS);
  };
  seat(-0.34, 0.32, 0.23);
  seat(0.34, 0.32, 0.23);
  if (s.roof && !s.bed) addFrustum(g, { y: -0.2, x: 0.6, front: 0.98, back: 1.08 }, { y: 0.28, x: 0.58, front: 1.1, back: 1.18 }, SEATS);
  const rim = 10, r = 0.17;
  const point = (i: number, k: number): Point => {
    const a = (i / rim) * Math.PI * 2;
    return [-0.34 + Math.cos(a) * r * k, 0.24 + Math.sin(a) * r * k * 0.86, -0.32 - Math.sin(a) * r * k * 0.5];
  };
  for (let i = 0; i < rim; i++) for (const d of [-1, 1]) faceTo(g, [point(i, 0.84), point(i + 1, 0.84), point(i + 1, 1), point(i, 1)], BLACK, 0, d * 0.5, d);
  beam(g, [-0.34, 0.14, -0.46], [-0.34, 0.24, -0.32], 0.02, 0.02, BLACK);
  addBox(g, [-0.34, 0.24, -0.325], [0.28, 0.04, 0.03], BLACK);
}

function addWheel(g: GeometryBuilder): void {
  const sides = 14;
  const r = CAR.wheelRadius;
  const half = 0.11;
  const at = (i: number, radius: number, x: number): Point => {
    const a = (i / sides) * Math.PI * 2;
    return [x, Math.sin(a) * radius, Math.cos(a) * radius];
  };
  for (let i = 0; i < sides; i++) {
    const up = Math.sin(((i + 0.5) / sides) * Math.PI * 2), ahead = Math.cos(((i + 0.5) / sides) * Math.PI * 2);
    faceTo(g, [at(i, r, -half), at(i, r, half), at(i + 1, r, half), at(i + 1, r, -half)], TYRE, 0, up, ahead);
    for (const s of [-1, 1]) {
      faceTo(g, [at(i, r, s * half), at(i + 1, r, s * half), at(i + 1, r * 0.66, s * half), at(i, r * 0.66, s * half)], TYRE, s, 0, 0);
      // Seven spokes: they make the rotation visible.
      faceTo(g, [at(i, r * 0.66, s * half), at(i + 1, r * 0.66, s * half), [s * (half + (i % 2 ? 0.012 : -0.03)), 0, 0]], i % 2 ? HUB : TRIM, s, 0, 0);
    }
  }
}

const WHITE = new Color(1, 1, 1);

/** Wheel of a car that never moves, seen only from outside. */
function addStillWheel(g: GeometryBuilder, x: number, y: number, z: number): void {
  const sides = 8;
  const side = Math.sign(x);
  const disc = (radius: number, offset: number): Point[] => Array.from({ length: sides }, (_, i): Point => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    return [x + side * offset, y + Math.sin(a) * radius, z + Math.cos(a) * radius];
  });
  faceTo(g, disc(CAR.wheelRadius, 0.11), TYRE, side, 0, 0);
  faceTo(g, disc(CAR.wheelRadius * 0.6, 0.12), HUB, side, 0, 0);
}

/** Bodies of the cars parked on the streets. */
export const PARKED_BODIES = ['hatch', 'sedan', 'pickup'] as const satisfies CarBody[];

/** Standing on the ground at the origin. White takes the colour of the instance. */
export function createParkedCar(body: CarBody = 'hatch'): BufferGeometry {
  const g = new GeometryBuilder();
  addBody({ shell: g, glass: g }, body, WHITE, WHITE, false);
  for (const x of [-CAR.wheelTrack, CAR.wheelTrack]) {
    for (const z of [CAR.frontAxle, CAR.rearAxle]) addStillWheel(g, x, CAR.wheelRadius - PARKED_HEIGHT, z);
  }
  return g.build().translate(0, PARKED_HEIGHT, 0);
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
  /** Height of each wheel relative to the body: front left, front right, rear left, rear right. */
  wheels: number[];
}
/** Height of the wheels with the suspension at rest. */
const WHEEL_REST = -0.33;
export const createCarState = (): CarState => ({ position: new Vector3(), rotation: new Quaternion(), speed: 0, steer: 0, braking: false, wheels: [WHEEL_REST, WHEEL_REST, WHEEL_REST, WHEEL_REST] });

const material = new MeshLambertMaterial({ vertexColors: true });
const glassMaterial = new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false });
const brakeMaterial = new MeshBasicMaterial({ color: 0xff3a22 });
let wheelGeometry: BufferGeometry | null = null;
let brakeGeometry: BufferGeometry | null = null;

function sharedWheel(): BufferGeometry {
  if (!wheelGeometry) {
    const g = new GeometryBuilder();
    addWheel(g);
    wheelGeometry = g.build();
  }
  return wheelGeometry;
}

function sharedBrakeLamps(): BufferGeometry {
  if (!brakeGeometry) {
    const g = new GeometryBuilder();
    for (const k of [-1, 1]) addBox(g, [k * 0.63, 0.06, L + 0.003], [0.21, 0.18, 0.05], TAIL);
    brakeGeometry = g.build();
  }
  return brakeGeometry;
}

function buildCar(look: Look): [shell: BufferGeometry, glass: BufferGeometry] {
  const parts = { shell: new GeometryBuilder(), glass: new GeometryBuilder() };
  const paint = new Color(colorOf(look, 'carPaint'));
  const roof = { cream: CREAM, paint, black: BLACK }[choiceOf(look, 'carRoof')];
  addBody(parts, bodyOf(look), paint, roof, true);
  return [parts.shell.build(), parts.glass.build()];
}

export class CarModel {
  readonly root = new Group();
  private readonly shell: Mesh;
  private readonly glass: Mesh;
  private readonly brakes: Mesh;
  private readonly wheels: Mesh[] = [];
  private spin = 0;

  constructor(look: Look) {
    const [shell, glass] = buildCar(look);
    this.shell = new Mesh(shell, material);
    this.shell.castShadow = true;
    this.glass = new Mesh(glass, glassMaterial);
    this.brakes = new Mesh(sharedBrakeLamps(), brakeMaterial);
    this.brakes.visible = false;
    this.root.add(this.shell, this.glass, this.brakes);
    for (let i = 0; i < 4; i++) {
      const wheel = new Mesh(sharedWheel(), material);
      wheel.castShadow = true;
      wheel.rotation.order = 'YXZ';
      wheel.position.set(i % 2 ? CAR.wheelTrack : -CAR.wheelTrack, WHEEL_REST, i < 2 ? CAR.frontAxle : CAR.rearAxle);
      this.wheels.push(wheel);
      this.root.add(wheel);
    }
  }

  setLook(look: Look): void {
    this.dispose();
    [this.shell.geometry, this.glass.geometry] = buildCar(look);
  }

  /** The wheels and the lamps are shared by every car. */
  dispose(): void {
    this.shell.geometry.dispose();
    this.glass.geometry.dispose();
  }

  update(state: CarState, dt: number): void {
    this.root.position.copy(state.position);
    this.root.quaternion.copy(state.rotation);
    this.brakes.visible = state.braking;
    this.spin = (this.spin - (state.speed / CAR.wheelRadius) * dt) % (Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      const wheel = this.wheels[i]!;
      wheel.position.y = state.wheels[i]!;
      wheel.rotation.set(this.spin, i < 2 ? -state.steer : 0, 0);
    }
  }
}
