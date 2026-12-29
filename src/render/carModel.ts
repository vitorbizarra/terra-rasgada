import { Color, Group, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { CAR } from '../config/tuning.ts';
import type { Car } from '../physics/car.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';

const PAINT = new Color(0x2f7d86);
const ROOF = new Color(0xf2e6cf);
const GLASS = new Color(0x26333d);
const TRIM = new Color(0x34302f);
const LAMP = new Color(0xfff0c4);
const TAIL = new Color(0xb22a20);
const TYRE = new Color(0x2a2728);
const HUB = new Color(0xd8cfc0);

const PARKED_HEIGHT = 0.68;

const material = new MeshLambertMaterial({ vertexColors: true });

/** Small two-tone hatchback of no real brand. Y is relative to the centre of the body. */
function addBody(g: GeometryBuilder, paint: Color, roof: Color): void {
  const w = CAR.halfWidth;
  const l = CAR.halfLength;
  addFrustum(g, { y: -0.36, x: w - 0.1, front: -l + 0.12, back: l - 0.12 }, { y: -0.14, x: w, front: -l, back: l }, TRIM);
  addFrustum(g, { y: -0.14, x: w, front: -l, back: l }, { y: 0.2, x: w - 0.03, front: -l + 0.1, back: l - 0.04 }, paint);
  addFrustum(g, { y: 0.2, x: w - 0.03, front: -l + 0.1, back: l - 0.04 }, { y: 0.32, x: w - 0.1, front: -l + 0.4, back: l - 0.14 }, paint);
  addFrustum(g, { y: 0.32, x: w - 0.12, front: -0.95, back: l - 0.18 }, { y: 0.78, x: w - 0.24, front: -0.3, back: l - 0.55 }, GLASS);
  addFrustum(g, { y: 0.78, x: w - 0.22, front: -0.34, back: l - 0.5 }, { y: 0.86, x: w - 0.3, front: -0.22, back: l - 0.6 }, roof);
  for (const s of [-1, 1]) {
    addBox(g, [s * 0.58, 0.06, -l + 0.02], [0.32, 0.16, 0.08], LAMP);
    addBox(g, [s * 0.66, 0.06, l - 0.01], [0.2, 0.18, 0.06], TAIL);
    addBox(g, [s * (w + 0.06), 0.4, -0.72], [0.16, 0.12, 0.1], paint);
    for (const z of [CAR.frontAxle, CAR.rearAxle]) addBox(g, [s * (w - 0.08), -0.13, z], [0.17, 0.32, 0.84], TRIM);
  }
}

function addWheel(g: GeometryBuilder, cx = 0, cy = 0, cz = 0): void {
  const sides = 12;
  const r = CAR.wheelRadius;
  const half = 0.11;
  const at = (i: number, radius: number, x: number): [number, number, number] => {
    const a = (i / sides) * Math.PI * 2;
    return [cx + x, cy + Math.sin(a) * radius, cz + Math.cos(a) * radius];
  };
  for (let i = 0; i < sides; i++) {
    g.face([at(i, r, -half), at(i, r, half), at(i + 1, r, half), at(i + 1, r, -half)].reverse() as [number, number, number][], TYRE);
    for (const s of [-1, 1]) {
      const rim = [at(i, r, s * half), at(i + 1, r, s * half), at(i + 1, r * 0.6, s * half), at(i, r * 0.6, s * half)];
      // Alternating shades make the rotation visible.
      const hub = [at(i, r * 0.6, s * half), at(i + 1, r * 0.6, s * half), [cx + s * half, cy, cz] as [number, number, number]];
      if (s > 0) {
        rim.reverse();
        hub.reverse();
      }
      g.face(rim, TYRE);
      g.face(hub, i % 3 === 0 ? TRIM : HUB);
    }
  }
}

const WHITE = new Color(1, 1, 1);

/** Wheel of a car that never moves, seen only from outside. */
function addStillWheel(g: GeometryBuilder, x: number, y: number, z: number): void {
  const sides = 8;
  const side = Math.sign(x);
  const disc = (radius: number, offset: number): [number, number, number][] => {
    const ring = Array.from({ length: sides }, (_, i): [number, number, number] => {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      return [x + side * offset, y + Math.sin(a) * radius, z + Math.cos(a) * radius];
    });
    return side > 0 ? ring.reverse() : ring;
  };
  const outer = disc(CAR.wheelRadius, 0.11);
  const inner = disc(CAR.wheelRadius, -0.11);
  g.face(outer, TYRE);
  g.face(disc(CAR.wheelRadius * 0.6, 0.12), HUB);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    g.face([inner[i]!, inner[j]!, outer[j]!, outer[i]!], TYRE);
  }
}

/** Standing on the ground at the origin. White takes the colour of the instance. */
export function createParkedCar(): BufferGeometry {
  const g = new GeometryBuilder();
  addBody(g, WHITE, WHITE);
  for (const x of [-CAR.wheelTrack, CAR.wheelTrack]) {
    for (const z of [CAR.frontAxle, CAR.rearAxle]) addStillWheel(g, x, CAR.wheelRadius - PARKED_HEIGHT, z);
  }
  return g.build().translate(0, PARKED_HEIGHT, 0);
}

export class CarModel {
  readonly root = new Group();
  private readonly wheels: Mesh[] = [];
  private readonly wheelPosition = new Vector3();
  private spin = 0;

  constructor(car: Car) {
    const shell = new GeometryBuilder();
    addBody(shell, PAINT, ROOF);
    const body = new Mesh(shell.build(), material);
    body.castShadow = true;
    this.root.add(body);
    const tyre = new GeometryBuilder();
    addWheel(tyre);
    const geometry = tyre.build();
    for (let i = 0; i < car.wheelCount; i++) {
      const wheel = new Mesh(geometry, material);
      wheel.castShadow = true;
      wheel.rotation.order = 'YXZ';
      this.wheels.push(wheel);
      this.root.add(wheel);
    }
  }

  /** `drop` lowers the model to the level of the road that is drawn. */
  update(car: Car, dt: number, drop: number): void {
    this.root.position.copy(car.pose.position);
    this.root.position.y -= drop;
    this.root.quaternion.copy(car.pose.rotation);
    this.spin = (this.spin - (car.speed / CAR.wheelRadius) * dt) % (Math.PI * 2);
    for (let i = 0; i < this.wheels.length; i++) {
      const wheel = this.wheels[i]!;
      wheel.position.copy(car.wheelPosition(i, this.wheelPosition));
      wheel.rotation.y = car.wheelSteer(i);
      wheel.rotation.x = this.spin;
    }
  }
}
