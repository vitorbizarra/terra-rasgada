import { BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PointLight, SphereGeometry } from 'three';
import type { Scene } from 'three';
import type { Match } from '../../shared/matches.ts';
import { Roll, TABLE, rack, strike } from '../../shared/pool.ts';
import type { Ball } from '../../shared/pool.ts';
import type { Gate } from '../play/adventures.ts';
import { FAIR, FLOCKS, STALL } from '../world/events.ts';
import type { Stall } from '../world/events.ts';
import type { PoolTable } from '../world/spots.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import { faceTo, loft } from './loft.ts';
import { litAtNight } from './nightLight.ts';

const c = (hex: number): Color => new Color(hex);
const model = litAtNight(new MeshLambertMaterial({ vertexColors: true }), 'model');
const many = litAtNight(new MeshLambertMaterial(), 'plain');
const PAPER = c(0xf4efe4), WOOD = c(0x9a6a3c), DARK = c(0x3a2a20);
const hidden = new Object3D();
hidden.scale.setScalar(0);
hidden.updateMatrix();

// --- Pool

const BALL_COLORS = [0xf4f0e4, 0xe8b92a, 0x2c55a8, 0xc8312b, 0x6a3a8c, 0xe07a2c, 0x2f7a3e, 0x7a2430, 0x17181b];
const colorOfBall = (i: number): number => BALL_COLORS[i > 8 ? i - 8 : i]!;
const BALLS = 16;

/** The balls of every table of the bar, and the cue of whoever aims. */
export class PoolView {
  private readonly round: InstancedMesh;
  private readonly bands: InstancedMesh;
  private readonly cue = new Mesh(new BoxGeometry(1.3, 0.016, 0.016), new MeshLambertMaterial({ color: 0xd9b073 }));
  private readonly line = new Mesh(new BoxGeometry(1, 0.003, 0.004), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }));
  private readonly dummy = new Object3D();
  private readonly shows: { n: number; match: number; roll: Roll | null; hit: boolean; sunk: number }[];
  private readonly tables: readonly PoolTable[];
  private readonly idle = rack();
  /** Always in the scene, because a new light would make every material again. */
  private readonly lamp = new PointLight(0xffe2b0, 0, 7, 1.2);

  constructor(scene: Scene, tables: readonly PoolTable[]) {
    this.tables = tables;
    this.shows = tables.map(() => ({ n: 0, match: 0, roll: null, hit: false, sunk: 0 }));
    const r = TABLE.ball, count = Math.max(1, tables.length * BALLS);
    this.round = new InstancedMesh(new SphereGeometry(r, 14, 10), many, count);
    this.bands = new InstancedMesh(new SphereGeometry(r * 1.015, 14, 4, 0, Math.PI * 2, 1.05, 1.04), many, count);
    tables.forEach((_, t) => {
      for (let i = 0; i < BALLS; i++) {
        this.round.setColorAt(t * BALLS + i, c(i > 8 ? BALL_COLORS[0]! : colorOfBall(i)));
        this.bands.setColorAt(t * BALLS + i, c(colorOfBall(i)));
      }
    });
    for (const m of [this.round, this.bands]) m.frustumCulled = false;
    this.cue.visible = this.line.visible = false;
    scene.add(this.round, this.bands, this.cue, this.line, this.lamp);
  }

  /** At night, over the table of the match or the closest one. */
  light(wanted: number | null, me: { x: number; z: number }, night: number): void {
    const far = (t: PoolTable): number => Math.hypot(t.x - me.x, t.z - me.z);
    const table = wanted === null ? [...this.tables].sort((a, b) => far(a) - far(b))[0] : this.tables[wanted];
    this.lamp.intensity = table && far(table) < 30 ? night * 6 : 0;
    if (table) this.lamp.position.set(table.x, table.y + 1.5, table.z);
  }

  /** From the coordinates of a table to those of the world. */
  static place(t: PoolTable, x: number, z: number): { x: number; y: number; z: number } {
    const cos = Math.cos(t.heading), sin = Math.sin(t.heading);
    return { x: t.x + cos * x + sin * z, y: t.y + TABLE.ball, z: t.z - sin * x + cos * z };
  }

  /** `near` leaves out what is too far to be seen. `aim` is null when nobody here is about to play. */
  update(dt: number, clock: number, matches: Iterable<Match>, near: boolean, aim: { table: number; angle: number; power: number } | null, onSound: (kind: 'hit' | 'sunk') => void): void {
    this.round.visible = this.bands.visible = near;
    this.cue.visible = this.line.visible = near && aim !== null;
    if (!near) return;
    const playing = new Map<number, Match>();
    for (const m of matches) if (m.kind === 'pool' && m.pool) playing.set(m.variant, m);
    this.tables.forEach((table, t) => {
      const match = playing.get(t), show = this.shows[t]!;
      this.draw(table, t, match ? this.ballsOf(match, show, dt, clock, onSound) : this.idle);
    });
    this.round.instanceMatrix.needsUpdate = this.bands.instanceMatrix.needsUpdate = true;
    if (aim) this.drawCue(this.tables[aim.table]!, playing.get(aim.table), aim);
  }

  private ballsOf(m: Match, show: PoolView['shows'][number], dt: number, clock: number, onSound: (kind: 'hit' | 'sunk') => void): readonly Pick<Ball, 'x' | 'z' | 'in'>[] {
    const { shot, balls, ready } = m.pool!;
    const read = (list: typeof balls): Ball[] => list.map((b) => ({ x: b?.[0] ?? 0, z: b?.[1] ?? 0, vx: 0, vz: 0, in: b !== null }));
    if (show.match !== m.id) Object.assign(show, { match: m.id, n: 0, roll: null });
    if (shot && shot.n !== show.n) {
      show.n = shot.n;
      // Somebody who comes later sees how it ended.
      show.roll = clock < ready ? new Roll(read(shot.before)) : null;
      show.hit = false;
      show.sunk = 0;
      if (show.roll) strike(show.roll.balls, shot);
    }
    const { roll } = show;
    if (!roll) return read(balls);
    const moving = roll.update(Math.min(0.1, dt));
    if (!show.hit && roll.out.hit) onSound('hit');
    if (show.sunk < roll.out.sunk.length) onSound('sunk');
    show.hit = roll.out.hit > 0;
    show.sunk = roll.out.sunk.length;
    if (!moving && clock >= ready) show.roll = null;
    return roll.balls;
  }

  private draw(table: PoolTable, t: number, balls: readonly Pick<Ball, 'x' | 'z' | 'in'>[]): void {
    const { dummy } = this;
    balls.forEach((b, i) => {
      const { x, y, z } = PoolView.place(table, b.x, b.z);
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      const at = t * BALLS + i;
      this.round.setMatrixAt(at, b.in ? dummy.matrix : hidden.matrix);
      this.bands.setMatrixAt(at, b.in && i > 8 ? dummy.matrix : hidden.matrix);
    });
  }

  private drawCue(table: PoolTable, m: Match | undefined, { angle, power }: { angle: number; power: number }): void {
    const ball = m?.pool?.balls[0] ?? [-0.55, 0], dx = Math.cos(angle), dz = Math.sin(angle);
    const back = 0.72 + power * 0.28, at = PoolView.place(table, ball[0] - dx * back, ball[1] - dz * back);
    this.cue.position.set(at.x, at.y + 0.05, at.z);
    this.cue.rotation.set(0, table.heading - angle, -0.06);
    // Up to the first ball or the cushion.
    let far = Math.min(dx ? ((Math.sign(dx) * TABLE.halfX - ball[0]) / dx) : Infinity, dz ? ((Math.sign(dz) * TABLE.halfZ - ball[1]) / dz) : Infinity);
    m?.pool?.balls.forEach((b, i) => {
      if (!b || !i) return;
      const along = (b[0] - ball[0]) * dx + (b[1] - ball[1]) * dz, side = Math.abs((b[0] - ball[0]) * dz - (b[1] - ball[1]) * dx);
      if (along > 0 && side < 2 * TABLE.ball) far = Math.min(far, along - Math.sqrt(4 * TABLE.ball ** 2 - side ** 2));
    });
    const middle = PoolView.place(table, ball[0] + (dx * far) / 2, ball[1] + (dz * far) / 2);
    this.line.position.set(middle.x, middle.y, middle.z);
    this.line.rotation.y = table.heading - angle;
    this.line.scale.x = Math.max(0.01, far);
  }
}

// --- Courses, tiles and the hat

function hatGeometry(): GeometryBuilder {
  const g = new GeometryBuilder(), straw = c(0xd9b46a);
  // Upside down, with some coins.
  loft(g, [{ y: 0, x: 0.09, z: 0.1 }, { y: 0.11, x: 0.11, z: 0.12 }, { y: 0.115, x: 0.22, z: 0.24 }, { y: 0.13, x: 0.23, z: 0.25 }], (_, i) => (i === 0 ? DARK : straw));
  for (const [x, z] of [[-0.03, 0.02], [0.04, -0.03], [0.02, 0.05]] as const) addBox(g, [x, 0.137, z], [0.035, 0.008, 0.035], c(0xe8c25a));
  return g;
}

function azulejoGeometry(): GeometryBuilder {
  const g = new GeometryBuilder(), blue = c(0x2d55a8);
  addBox(g, [0, 0, 0], [0.42, 0.42, 0.04], PAPER);
  for (const z of [-0.022, 0.022]) {
    const flat = (points: [number, number][]): void => faceTo(g, points.map(([x, y]): [number, number, number] => [x, y, z]), blue, 0, 0, z);
    flat([[0, 0.13], [0.13, 0], [0, -0.13], [-0.13, 0]]);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) flat([[sx * 0.2, sy * 0.2], [sx * 0.09, sy * 0.2], [sx * 0.2, sy * 0.09]]);
  }
  return g;
}

/** Things that only this player sees: the next points of a course, the tiles still to be found, and the hat. */
export class Marks {
  private readonly gates: Mesh[];
  private readonly tiles = new Map<string, Mesh>();
  readonly hat = new Mesh(hatGeometry().build(), model);
  private time = 0;
  private readonly tile = azulejoGeometry().build();
  private readonly ground: (x: number, z: number) => number;
  private readonly scene: Scene;

  constructor(scene: Scene, ground: (x: number, z: number) => number) {
    this.scene = scene;
    this.ground = ground;
    const tube = new CylinderGeometry(1, 1, 1, 28, 1, true);
    this.gates = [0.42, 0.16].map((opacity) => new Mesh(tube, new MeshBasicMaterial({ color: 0xf0902c, transparent: true, opacity, side: DoubleSide, depthWrite: false })));
    for (const gate of this.gates) gate.visible = false;
    this.hat.visible = false;
    scene.add(...this.gates, this.hat);
  }

  update(dt: number, gates: readonly Gate[], tiles: readonly { id: string; x: number; z: number }[], me: { x: number; z: number }): void {
    this.time += dt;
    this.gates.forEach((mesh, i) => {
      const gate = gates[i];
      mesh.visible = gate !== undefined;
      if (!gate) return;
      mesh.position.set(gate.x, this.ground(gate.x, gate.z) + 1.1, gate.z);
      mesh.scale.set(gate.r, 2.4 + 0.2 * Math.sin(this.time * 4), gate.r);
    });
    for (const [id, mesh] of this.tiles) {
      if (tiles.some((t) => t.id === id)) continue;
      mesh.removeFromParent();
      this.tiles.delete(id);
    }
    for (const { id, x, z } of tiles) {
      let mesh = this.tiles.get(id);
      const near = Math.hypot(x - me.x, z - me.z) < 60;
      if (!mesh && near) {
        this.tiles.set(id, (mesh = new Mesh(this.tile, model)));
        mesh.castShadow = true;
        this.scene.add(mesh);
      }
      if (!mesh) continue;
      mesh.visible = near;
      mesh.position.set(x, this.ground(x, z) + 1 + 0.07 * Math.sin(this.time * 2), z);
      mesh.rotation.y = this.time * 1.1;
    }
  }
}

// --- The fair

/** A folding tent over a table with a cloth, as in the fairs of the square. */
function stallGeometry({ tent, kind }: Stall): GeometryBuilder {
  const g = new GeometryBuilder(), { halfX: w, halfZ: d, height: h, front, back, side } = STALL, cover = c(tent), shade = c(tent).multiplyScalar(0.8), metal = c(0xb9bfc4);
  // The cloth falls in front, and shows the legs at the sides.
  addBox(g, [0, h, 0], [2 * w, 0.05, 2 * d], PAPER);
  addBox(g, [0, h - 0.2, d - 0.01], [2 * w, 0.4, 0.025], PAPER);
  for (const x of [-w + 0.2, w - 0.2]) for (const z of [-d + 0.08, d - 0.08]) addBox(g, [x, h / 2, z], [0.05, h, 0.05], DARK);
  for (const x of [-side, side]) for (const z of [-back, front]) addBox(g, [x, 1.05, z], [0.045, 2.1, 0.045], metal);
  const low = STALL.roof, edge = 2.28, top = 2.95, x = side + 0.05, z0 = -back - 0.05, z1 = front + 0.05, peak: [number, number, number] = [0, top, (front - back) / 2];
  const corners: [number, number][] = [[-x, z0], [x, z0], [x, z1], [-x, z1]];
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % 4]!, nx = (ax + bx) / 2, nz = (az + bz) / 2 - peak[2];
    for (const s of [1, -1]) {
      faceTo(g, [[ax, edge, az], [bx, edge, bz], peak], s > 0 ? cover : shade, nx * s, s * 2, nz * s);
      faceTo(g, [[ax, low, az], [bx, low, bz], [bx, edge, bz], [ax, edge, az]], s > 0 ? cover : shade, nx * s, 0, nz * s);
    }
  });
  const y = h + 0.025, bright = [0xd6402b, 0xf0a33c, 0x3f8a6a, 0xd65a9a, 0x2d6fb0, 0xe8d24a, 0x7a4a9c];
  if (kind === 'fruit') {
    [0xc8312b, 0xe8a63a, 0x5f9a34, 0xe07a2c].forEach((color, i) => {
      const cx = -0.84 + i * 0.56;
      addBox(g, [cx, y + 0.05, 0], [0.5, 0.1, 0.66], WOOD);
      for (let k = 0; k < 9; k++) {
        const at = { cx: cx - 0.15 + (k % 3) * 0.15, cz: -0.2 + Math.floor(k / 3) * 0.2 };
        loft(g, [{ y: y + 0.1, x: 0.05, z: 0.05, ...at }, { y: y + 0.15, x: 0.07, z: 0.07, ...at }, { y: y + 0.2, x: 0.03, z: 0.03, ...at }], c(color));
      }
    });
  } else if (kind === 'pastel') {
    addFrustum(g, { y, x: 0.32, front: -0.28, back: 0.28 }, { y: y + 0.16, x: 0.38, front: -0.32, back: 0.32 }, c(0x9aa3a6), -0.65, c(0xd8a63a));
    for (let k = 0; k < 6; k++) addBox(g, [0.15 + (k % 3) * 0.3, y + 0.03, -0.15 + Math.floor(k / 3) * 0.3], [0.22, 0.05, 0.13], c(0xd9a04a));
  } else if (kind === 'cane') {
    addBox(g, [-0.5, y + 0.28, 0], [0.6, 0.56, 0.5], c(0xc6c5c0));
    for (let k = 0; k < 5; k++) addBox(g, [0.65, y + 0.03 + k * 0.045, -0.05 + (k % 2) * 0.08], [0.9, 0.045, 0.045], c(0x9ab04a));
    for (let k = 0; k < 4; k++) addBox(g, [0.05, y + 0.07, -0.25 + k * 0.16], [0.08, 0.13, 0.08], c(0xe4ecc0));
  } else {
    // Small things in rows, or bags, and strings of coloured pieces between the posts.
    const bags = kind === 'bags', across = bags ? 5 : 9, deep = bags ? 2 : 4;
    for (let i = 0; i < across; i++) {
      for (let k = 0; k < deep; k++) {
        const tall = bags ? 0.24 : 0.05 + ((i * 5 + k * 3) % 4) * 0.035, wide = bags ? 0.3 : 0.13;
        addBox(g, [-w + 0.2 + (i * (2 * w - 0.4)) / (across - 1), y + tall / 2, -d + 0.13 + (k * (2 * d - 0.26)) / (deep - 1)], [wide, tall, bags ? 0.13 : 0.11], c(bright[(i * 3 + k * 2) % bright.length]!));
      }
    }
    for (const x of [-side + 0.03, side - 0.03]) {
      for (let i = 0; i < 8; i++) {
        const long = 0.35 + (i % 3) * 0.18, z = -1.7 + i * 0.31;
        addBox(g, [x, 2 - long / 2, z], [0.01, long, 0.01], DARK);
        for (let k = 0; k < 3; k++) addBox(g, [x, 1.96 - (long * (k + 1)) / 3, z], [0.05, 0.08, 0.08], c(bright[(i + k * 2) % bright.length]!));
      }
    }
  }
  return g;
}

export class FairView {
  readonly root = new Group();
  constructor(scene: Scene, ground: (x: number, z: number) => number) {
    for (const stall of FAIR) {
      const mesh = new Mesh(stallGeometry(stall).build(), model);
      mesh.position.set(stall.x, ground(stall.x, stall.z), stall.z);
      mesh.rotation.y = stall.heading;
      mesh.castShadow = mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.root.visible = false;
    scene.add(this.root);
  }
}

// --- Pigeons

function pigeonGeometry(): GeometryBuilder {
  const g = new GeometryBuilder(), grey = c(0x8b929c), neck = c(0x4a6a68);
  loft(g, [{ y: 0.05, x: 0.03, z: 0.05 }, { y: 0.09, x: 0.055, z: 0.1, cz: 0.01 }, { y: 0.14, x: 0.045, z: 0.085, cz: 0.015 }, { y: 0.16, x: 0.02, z: 0.05, cz: 0.02 }], grey);
  loft(g, [{ y: 0.12, x: 0.03, z: 0.032, cz: -0.07 }, { y: 0.18, x: 0.02, z: 0.022, cz: -0.09 }], neck);
  addBox(g, [0, 0.2, -0.098], [0.036, 0.038, 0.045], c(0x6a727e));
  addBox(g, [0, 0.198, -0.13], [0.012, 0.012, 0.024], c(0x2a2a2e));
  addBox(g, [0, 0.11, 0.14], [0.05, 0.012, 0.09], c(0x5a6069));
  for (const x of [-0.02, 0.02]) addBox(g, [x, 0.025, 0], [0.008, 0.05, 0.008], c(0xc8553a));
  return g;
}
interface Bird { flock: number; x: number; z: number; tx: number; tz: number; heading: number; pause: number; air: number; vx: number; vz: number }
const EACH = 11;
/** Seconds in the air and away. */
const FLIGHT = 11;
const SPREAD = 4.5;

/** They walk about, peck, and fly away from whoever runs at them. */
export class Pigeons {
  private readonly mesh: InstancedMesh;
  private readonly birds: Bird[];
  private readonly dummy = new Object3D();
  private time = 0;
  private readonly ground: (x: number, z: number) => number;

  constructor(scene: Scene, ground: (x: number, z: number) => number) {
    this.ground = ground;
    this.birds = FLOCKS.flatMap(([x, z], flock) => Array.from({ length: EACH }, (): Bird => {
      const at = Pigeons.around(x, z);
      return { flock, ...at, tx: at.x, tz: at.z, heading: Math.random() * 6, pause: Math.random() * 4, air: 0, vx: 0, vz: 0 };
    }));
    this.mesh = new InstancedMesh(pigeonGeometry().build(), model, this.birds.length);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  private static around(x: number, z: number): { x: number; z: number } {
    const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * SPREAD;
    return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
  }

  /** The middle of the closest flock that is on the ground, or null. */
  near(x: number, z: number): { x: number; z: number } | null {
    if (!this.mesh.visible) return null;
    const down = this.birds.filter((b) => b.air <= 0 && Math.hypot(b.x - x, b.z - z) < 14).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    return down.length > 3 ? down[2]! : null;
  }

  /** `threat` is how far the player scares them: more when running or in a car. Returns whether some flew away now. */
  update(dt: number, day: boolean, x: number, z: number, threat: number): boolean {
    const close = FLOCKS.some(([fx, fz]) => Math.hypot(fx - x, fz - z) < 90);
    this.mesh.visible = day && close;
    if (!this.mesh.visible) return false;
    this.time += dt;
    let scared = false;
    this.birds.forEach((b, i) => {
      if (b.air <= 0 && Math.hypot(b.x - x, b.z - z) < threat * (0.8 + (i % 5) * 0.1)) {
        const away = Math.atan2(b.z - z, b.x - x) + (Math.random() - 0.5);
        Object.assign(b, { air: FLIGHT + Math.random() * 4, vx: Math.cos(away) * 6, vz: Math.sin(away) * 6, heading: Math.atan2(-Math.cos(away), -Math.sin(away)) });
        scared = true;
      }
      this.move(b, i, dt);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    return scared;
  }

  private move(b: Bird, i: number, dt: number): void {
    const { dummy } = this;
    let up = 0, tilt = 0, roll = 0;
    if (b.air > 0) {
      const before = b.air;
      b.air -= dt;
      const landing = 1.6;
      if (b.air > landing) {
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        up = Math.min(30, (FLIGHT + 4 - b.air) * 3.2);
      } else {
        // Comes down from the sky over its own place.
        if (before > landing || b.vx) {
          const [fx, fz] = FLOCKS[b.flock]!, at = Pigeons.around(fx, fz);
          Object.assign(b, { ...at, tx: at.x, tz: at.z, vx: 0, vz: 0 });
        }
        up = Math.max(0, b.air) * 5;
      }
      roll = Math.sin(this.time * 38 + i) * 0.7;
      tilt = 0.3;
    } else {
      b.pause -= dt;
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz);
      if (b.pause < 0 && d > 0.05) {
        b.heading = Math.atan2(-dx, -dz);
        const step = Math.min(d, 0.5 * dt);
        b.x += (dx / d) * step;
        b.z += (dz / d) * step;
      } else if (b.pause < 0) {
        const [fx, fz] = FLOCKS[b.flock]!, at = Pigeons.around(fx, fz);
        Object.assign(b, { tx: b.x + (at.x - b.x) * 0.3, tz: b.z + (at.z - b.z) * 0.3, pause: 1 + Math.random() * 5 });
      } else tilt = Math.sin(this.time * 6 + i * 2) > 0.4 ? -0.7 : 0;
    }
    dummy.position.set(b.x, this.ground(b.x, b.z) + up, b.z);
    dummy.rotation.set(tilt, b.heading, roll, 'YXZ');
    dummy.updateMatrix();
    this.mesh.setMatrixAt(i, dummy.matrix);
  }
}
