import { Color, Group, Mesh, MeshLambertMaterial } from 'three';
import type { BufferGeometry } from 'three';
import { RACK } from '../world/bikes.ts';
import { addBox } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { tube } from './loft.ts';
import { litAtNight } from './nightLight.ts';

const material = litAtNight(new MeshLambertMaterial({ vertexColors: true }), 'model');
const c = (hex: number): Color => new Color(hex);
const PAINT = c(0xd9582b), DARK = c(0x222326), STEEL = c(0xc3c8ca), LAMP = c(0xfff3cf), RED = c(0xc8312b), CREAM = c(0xf4efe4), BOX = c(0x2f7d86);

const WHEEL = 0.33;
const FRONT: Point = [0, WHEEL, -0.58], REAR: Point = [0, WHEEL, 0.48];
/** The axis of the pedals, and how long each of them is. */
export const CRANK = { y: 0.3, z: 0, length: 0.16, side: 0.11 };
/** Where the fork turns. */
const HEAD_Z = -0.42;
/** Where the hands go, with the fork straight. */
export const BARS = { x: 0.24, y: 1.05, z: -0.27 };
/** Metres for each turn of the pedals. */
const GEAR = 4.6;

const wheel = (g: GeometryBuilder): void => {
  const at = (i: number, n: number, r: number): Point => [0, Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r];
  tube(g, Array.from({ length: 17 }, (_, i) => at(i, 16, WHEEL - 0.022)), 0.022, DARK);
  tube(g, Array.from({ length: 17 }, (_, i) => at(i, 16, WHEEL - 0.052)), 0.008, STEEL);
  for (let i = 0; i < 8; i++) tube(g, [[0, 0, 0], at(i, 8, WHEEL - 0.05)], 0.0035, STEEL);
  tube(g, [[-0.045, 0, 0], [0.045, 0, 0]], 0.022, STEEL);
};
const frame = (g: GeometryBuilder): void => {
  const axis: Point = [0, CRANK.y, CRANK.z], seat: Point = [0, 0.74, 0.2], head: Point = [0, 0.72, HEAD_Z + 0.03];
  // A low frame, as those of the city: everybody can get on.
  tube(g, [head, [0, 0.46, -0.16], axis], 0.026, PAINT);
  tube(g, [axis, seat], 0.022, PAINT);
  tube(g, [[0, 0.62, 0.15], [0, 0.48, -0.17]], 0.018, PAINT);
  for (const x of [-0.055, 0.055]) {
    tube(g, [[x * 0.5, CRANK.y, 0.03], [x, WHEEL, REAR[2]]], 0.012, PAINT);
    tube(g, [[x * 0.4, 0.66, 0.18], [x, WHEEL, REAR[2]]], 0.011, PAINT);
    tube(g, [[x, WHEEL, REAR[2]], [x, 0.72, 0.56]], 0.007, STEEL);
  }
  tube(g, [seat, [0, 0.83, 0.235]], 0.014, STEEL);
  addBox(g, [0, 0.855, 0.27], [0.15, 0.05, 0.15], DARK);
  addBox(g, [0, 0.858, 0.16], [0.06, 0.04, 0.14], DARK);
  addBox(g, [0, 0.725, 0.52], [0.13, 0.018, 0.36], STEEL);
  addBox(g, [0, 0.62, 0.7], [0.06, 0.05, 0.02], RED);
  // The chain, inside its cover.
  addBox(g, [0.05, 0.315, 0.22], [0.012, 0.075, 0.5], CREAM);
};
/** Everything that turns with the handlebar, except the wheel. Its origin is at `HEAD_Z`. */
const fork = (g: GeometryBuilder): void => {
  const hub = FRONT[2] - HEAD_Z;
  for (const x of [-0.05, 0.05]) tube(g, [[x, WHEEL, hub], [x, 0.68, -0.02], [0, 0.7, 0]], 0.012, PAINT);
  tube(g, [[0, 0.68, 0], [0, 1.02, 0.07]], 0.016, STEEL);
  const { x, y, z } = BARS, bar = z - HEAD_Z;
  for (const s of [-1, 1]) {
    tube(g, [[0, 1.02, 0.07], [s * 0.14, 1.05, 0.05], [s * x, y, bar]], 0.011, STEEL);
    tube(g, [[s * (x - 0.02), y, bar - 0.02], [s * (x + 0.015), y - 0.005, bar + 0.1]], 0.017, DARK);
  }
  // The basket, open on top.
  for (const s of [-1, 1]) addBox(g, [s * 0.16, 0.86, -0.17], [0.012, 0.2, 0.24], DARK);
  for (const b of [-0.29, -0.05]) addBox(g, [0, 0.86, b], [0.33, 0.2, 0.012], DARK);
  addBox(g, [0, 0.765, -0.17], [0.33, 0.012, 0.24], DARK);
  addBox(g, [0, 0.72, -0.3], [0.07, 0.07, 0.05], LAMP);
};
const crank = (g: GeometryBuilder): void => {
  tube(g, [[-0.07, 0, 0], [0.07, 0, 0]], 0.02, STEEL);
  for (const s of [-1, 1]) {
    tube(g, [[s * 0.07, 0, 0], [s * 0.075, s * CRANK.length, 0]], 0.011, STEEL);
    addBox(g, [s * (CRANK.side + 0.01), s * CRANK.length, 0], [0.08, 0.024, 0.08], DARK);
  }
};
const box = (g: GeometryBuilder): void => {
  addBox(g, [0, 0.93, 0.54], [0.4, 0.38, 0.38], BOX);
  addBox(g, [0, 1.125, 0.54], [0.41, 0.02, 0.39], DARK);
  addBox(g, [0, 0.95, 0.735], [0.24, 0.1, 0.006], CREAM);
};
const build = (draw: (g: GeometryBuilder) => void): BufferGeometry => {
  const g = new GeometryBuilder();
  draw(g);
  return g.build();
};
let shared: Record<'wheel' | 'frame' | 'fork' | 'crank' | 'box', BufferGeometry> | null = null;
const parts = (): NonNullable<typeof shared> => (shared ??= { wheel: build(wheel), frame: build(frame), fork: build(fork), crank: build(crank), box: build(box) });

/** A bicycle of the city. Faces -Z, with the ground at the origin. */
export class BikeModel {
  readonly root = new Group();
  /** Of the pedals, in radians. At 0 the right one is up. */
  turn = 0;
  private readonly front = new Group();
  private readonly wheels: [Mesh, Mesh];
  private readonly crank: Mesh;
  private readonly box: Mesh;

  constructor() {
    const p = parts(), mesh = (geometry: BufferGeometry, [x, y, z]: Point = [0, 0, 0]): Mesh => {
      const m = new Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = true;
      return m;
    };
    this.wheels = [mesh(p.wheel, [0, WHEEL, FRONT[2] - HEAD_Z]), mesh(p.wheel, REAR)];
    this.front.position.z = HEAD_Z;
    this.front.add(mesh(p.fork), this.wheels[0]);
    this.crank = mesh(p.crank, [0, CRANK.y, CRANK.z]);
    this.box = mesh(p.box);
    this.box.visible = false;
    this.root.add(mesh(p.frame), this.front, this.wheels[1], this.crank, this.box);
  }

  /** `steer` is positive to the left. Without effort the pedals rest. */
  update(dt: number, speed: number, steer: number, pedals: boolean, loaded: boolean): void {
    for (const w of this.wheels) w.rotation.x -= (speed * dt) / WHEEL;
    if (pedals) this.turn = (this.turn - (speed * dt * Math.PI * 2) / GEAR) % (Math.PI * 2);
    this.crank.rotation.x = this.turn;
    this.front.rotation.y = steer;
    this.box.visible = loaded;
  }

  /** Stands at a place, on its own. */
  park(x: number, y: number, z: number, heading: number): void {
    this.root.position.set(x, y, z);
    // Leans on its stand.
    this.root.rotation.set(0, heading, 0.07);
    this.update(0, 0, 0.35, false, false);
  }
}

/** One of the places of src/world/bikes.ts, in a single piece. */
export function rackGeometry(): BufferGeometry {
  const g = new GeometryBuilder(), { bikes, gap } = RACK, width = bikes * gap;
  for (let i = 0; i < bikes; i++) {
    const x = (i - (bikes - 1) / 2) * gap, add = (draw: (g: GeometryBuilder) => void, px: number, y: number, z: number): void => {
      const piece = new GeometryBuilder();
      draw(piece);
      g.append(piece, x + px, y, z);
    };
    add(frame, 0, 0, 0);
    add(fork, 0, 0, HEAD_Z);
    add(wheel, ...FRONT);
    add(wheel, ...REAR);
    add(crank, 0, CRANK.y, CRANK.z);
    // What holds the front wheel.
    for (const s of [-0.06, 0.06]) tube(g, [[x + s, 0, -0.78], [x + s, 0.42, -0.7], [x + s, 0.42, -0.48], [x + s, 0, -0.42]], 0.014, STEEL);
  }
  for (const z of [-0.78, -0.42]) addBox(g, [0, 0.02, z], [width, 0.04, 0.05], STEEL);
  // A post with a drawing of two wheels.
  const px = width / 2 + 0.12;
  addBox(g, [px, 0.9, -0.6], [0.1, 1.8, 0.1], DARK);
  addBox(g, [px, 1.75, -0.6], [0.46, 0.46, 0.06], PAINT);
  for (const s of [-1, 1]) {
    const ring = Array.from({ length: 11 }, (_, i): Point => [px + s * 0.1 + Math.cos(i * 0.62832) * 0.075, 1.7 + Math.sin(i * 0.62832) * 0.075, -0.56]);
    tube(g, ring, 0.011, CREAM);
  }
  tube(g, [[px - 0.1, 1.7, -0.56], [px - 0.03, 1.82, -0.56], [px + 0.07, 1.82, -0.56], [px + 0.1, 1.7, -0.56]], 0.011, CREAM);
  return g.build();
}
export const rackMesh = (geometry: BufferGeometry): Mesh => {
  const m = new Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
};
