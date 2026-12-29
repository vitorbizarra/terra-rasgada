import { Color, Group, MathUtils, Mesh, MeshLambertMaterial } from 'three';
import { Player } from '../physics/player.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';

const SKIN = new Color(0xa9714b);
const SHIRT = new Color(0xf4ead6);
const TROUSERS = new Color(0x3c4f66);
const SHOES = new Color(0x4a2c20);
const HAT = new Color(0xb8502c);

const material = new MeshLambertMaterial({ vertexColors: true });
const HIP = 0.82;
const SHOULDER = 1.36;

function part(build: (g: GeometryBuilder) => void, x: number, y: number): Mesh {
  const g = new GeometryBuilder();
  build(g);
  const mesh = new Mesh(g.build(), material);
  mesh.castShadow = true;
  mesh.position.set(x, y, 0);
  return mesh;
}

/** Faces -Z, with the feet at the origin. */
export class PlayerModel {
  readonly root = new Group();
  private readonly legs: Mesh[];
  private readonly arms: Mesh[];
  private phase = 0;
  private stride = 0;

  constructor() {
    const torso = part((g) => {
      addFrustum(g, { y: HIP - 0.04, x: 0.17, front: -0.11, back: 0.11 }, { y: 1.42, x: 0.23, front: -0.13, back: 0.13 }, SHIRT);
      addBox(g, [0, 1.46, 0], [0.13, 0.1, 0.13], SKIN);
      addFrustum(g, { y: 1.5, x: 0.11, front: -0.12, back: 0.11 }, { y: 1.72, x: 0.13, front: -0.14, back: 0.13 }, SKIN);
      // Straw hat shape, in the colour of the earth.
      addFrustum(g, { y: 1.69, x: 0.27, front: -0.29, back: 0.27 }, { y: 1.72, x: 0.25, front: -0.27, back: 0.25 }, HAT);
      addFrustum(g, { y: 1.72, x: 0.15, front: -0.16, back: 0.15 }, { y: 1.84, x: 0.1, front: -0.11, back: 0.1 }, HAT);
    }, 0, 0);
    const leg = (x: number): Mesh =>
      part((g) => {
        addBox(g, [0, -0.36, 0], [0.15, 0.74, 0.17], TROUSERS);
        addBox(g, [0, -HIP + 0.05, -0.04], [0.15, 0.1, 0.27], SHOES);
      }, x, HIP);
    const arm = (x: number): Mesh =>
      part((g) => {
        addBox(g, [0, -0.12, 0], [0.11, 0.28, 0.13], SHIRT);
        addBox(g, [0, -0.4, 0], [0.09, 0.3, 0.1], SKIN);
      }, x, SHOULDER);
    this.legs = [leg(-0.09), leg(0.09)];
    this.arms = [arm(-0.28), arm(0.28)];
    this.root.add(torso, ...this.legs, ...this.arms);
  }

  update(player: Player, dt: number, drop: number): void {
    const { position } = player.pose;
    this.root.position.set(position.x, position.y + Player.feet - drop, position.z);
    this.root.rotation.y = player.heading;
    const speed = player.speed;
    this.phase += speed * dt * (speed > 4.5 ? 1.75 : 2.3);
    const target = player.grounded ? Math.min(0.85, speed * 0.16) : 0.5;
    this.stride = MathUtils.damp(this.stride, target, 10, dt);
    const swing = player.grounded ? Math.sin(this.phase) : 1;
    const angle = swing * this.stride;
    this.legs[0]!.rotation.x = angle;
    this.legs[1]!.rotation.x = -angle;
    this.arms[0]!.rotation.x = -angle * 0.8;
    this.arms[1]!.rotation.x = angle * 0.8;
    if (player.grounded) this.root.position.y += Math.abs(Math.cos(this.phase)) * this.stride * 0.06;
  }
}
