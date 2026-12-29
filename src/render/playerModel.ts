import { Bone, Group, MathUtils, MeshLambertMaterial, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import { choiceOf } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import type { Seat } from '../../shared/seats.ts';
import { HEIGHT, JOINTS, buildCharacter } from './characterGeometry.ts';
import type { Joint } from './characterGeometry.ts';
import { litAtNight } from './nightLight.ts';

/** What the model needs to know about somebody on foot. The position is that of the feet. */
export interface WalkState {
  x: number;
  y: number;
  z: number;
  /** 0 faces -Z. */
  heading: number;
  speed: number;
  grounded: boolean;
}

const material = litAtNight(new MeshLambertMaterial({ vertexColors: true }), 'model');
const HIPS = JOINTS[0].at;
/** Speeds at which the walk starts to become a run, and is one. */
const RUN = { from: 3.6, to: 6.8 };
/** Where the hips go in the car, relative to the centre of its body. The driver sits on the left. */
export const SEAT = { x: -0.34, y: -0.13, z: 0.3 };

const mix = MathUtils.lerp;

/** Character with joints. Faces -Z, with the feet at the origin of `root`. */
export class PlayerModel {
  readonly root = new Group();
  private readonly mesh: SkinnedMesh;
  private readonly bones: Record<Joint, Bone>;
  private phase = 0;
  private time = Math.random() * 10;
  /** From 0 to 1, how much of each movement shows. They change smoothly. */
  private moving = 0;
  private running = 0;
  private flying = 0;
  private size: number;

  constructor(look: Look) {
    const bones = JOINTS.map(({ at, parent }) => {
      const bone = new Bone();
      const from: readonly number[] = parent < 0 ? [0, 0, 0] : JOINTS[parent as number]!.at;
      bone.position.set(at[0] - from[0]!, at[1] - from[1]!, at[2] - from[2]!);
      return bone;
    });
    JOINTS.forEach(({ parent }, i) => {
      if (parent >= 0) bones[parent]!.add(bones[i]!);
    });
    this.bones = Object.fromEntries(JOINTS.map((j, i) => [j.name, bones[i]!])) as Record<Joint, Bone>;
    this.size = HEIGHT[choiceOf(look, 'height')];
    this.mesh = new SkinnedMesh(buildCharacter(look), material);
    this.mesh.add(bones[0]!);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new Skeleton(bones));
    this.mesh.castShadow = true;
    // Large enough for every pose, so it never has to be computed again.
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.5);
    this.root.add(this.mesh);
  }

  setLook(look: Look): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = buildCharacter(look);
    this.size = HEIGHT[choiceOf(look, 'height')];
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }

  walk(state: WalkState, dt: number): void {
    const b = this.bones;
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.set(0, state.heading, 0);
    this.mesh.scale.setScalar(this.size);
    this.time += dt;
    const { speed } = state;
    this.moving = MathUtils.damp(this.moving, Math.min(1, speed / 1.8), 11, dt);
    this.running = MathUtils.damp(this.running, MathUtils.smoothstep(speed, RUN.from, RUN.to), 8, dt);
    this.flying = MathUtils.damp(this.flying, state.grounded ? 0 : 1, state.grounded ? 14 : 9, dt);
    const { moving, running, flying } = this;
    // Longer steps when running, so the feet slide little at any speed.
    this.phase = (this.phase + speed * dt * mix(3.3, 2.15, running) * (1 - flying * 0.8)) % (Math.PI * 2);
    const onGround = moving * (1 - flying);
    const reach = mix(0.52, 0.88, running) * onGround;

    let lowest = 0;
    for (const [side, leg, shin, arm, forearm] of [
      [-1, b.legL, b.shinL, b.armL, b.forearmL],
      [1, b.legR, b.shinR, b.armR, b.forearmR],
    ] as const) {
      const phase = side < 0 ? this.phase : this.phase + Math.PI;
      const swing = Math.sin(phase);
      // The knee bends while the leg goes forward.
      const lift = Math.max(0, Math.cos(phase + 0.35));
      leg.rotation.x = swing * reach + running * 0.14 * onGround + flying * (side < 0 ? 0.75 : -0.15);
      shin.rotation.x = -(0.05 + lift * mix(0.75, 1.65, running) * onGround + running * 0.2 * onGround + flying * (side < 0 ? 1.1 : 0.65));
      lowest = Math.max(lowest, Math.abs(swing * reach));
      arm.rotation.x = -swing * mix(0.42, 0.75, running) * onGround + flying * 0.35;
      arm.rotation.z = side * (0.07 + running * 0.07 * moving + flying * 0.75);
      forearm.rotation.x = 0.14 + mix(0.12, 1.35, running) * onGround + flying * 0.45;
    }
    const swing = Math.sin(this.phase);
    const breath = Math.sin(this.time * 1.7);
    b.hips.position.set(HIPS[0], HIPS[1] - (1 - Math.cos(lowest)) * 0.8 + running * onGround * 0.05 * Math.abs(swing), HIPS[2]);
    b.hips.rotation.set(0, swing * 0.1 * onGround, 0);
    b.spine.rotation.set(-(0.03 * moving + 0.17 * running * onGround) + breath * 0.012, -swing * mix(0.14, 0.24, running) * onGround, 0);
    b.head.rotation.set(0.12 * running * onGround - breath * 0.008, swing * 0.06 * onGround + Math.sin(this.time * 0.43) * 0.22 * (1 - moving), 0);
  }

  /** At the wheel. `root` has to be inside the group of the car. */
  sit(steer: number): void {
    const b = this.bones;
    this.root.position.set(SEAT.x, SEAT.y - HIPS[1], SEAT.z);
    this.root.rotation.set(0, 0, 0);
    // Every seat fits the same size.
    this.mesh.scale.setScalar(1);
    b.hips.position.set(...HIPS);
    b.hips.rotation.set(0, 0, 0);
    b.spine.rotation.set(0.2, 0, 0);
    b.head.rotation.set(-0.14, -steer * 0.5, 0);
    for (const [side, leg, shin, arm, forearm] of [
      [-1, b.legL, b.shinL, b.armL, b.forearmL],
      [1, b.legR, b.shinR, b.armR, b.forearmR],
    ] as const) {
      leg.rotation.x = 1.64;
      shin.rotation.x = -0.27;
      arm.rotation.set(0.95 + side * steer * 0.35, 0, -side * 0.1);
      forearm.rotation.x = 0.5;
    }
    this.moving = this.running = this.flying = 0;
  }

  /** In one of the other seats. `root` has to be inside the group of the car. */
  ride(seat: Seat, dt: number): void {
    const b = this.bones;
    this.time += dt;
    this.root.position.set(seat.x, seat.y - HIPS[1], seat.z);
    this.root.rotation.set(0, seat.heading, 0);
    // Every seat fits the same size.
    this.mesh.scale.setScalar(1);
    b.hips.position.set(...HIPS);
    b.hips.rotation.set(0, 0, 0);
    b.spine.rotation.set(seat.floor ? 0.1 : 0.2, 0, 0);
    // Looks around, as passengers do.
    b.head.rotation.set(-0.12, Math.sin(this.time * 0.5) * 0.45, 0);
    // There is less room for the legs behind.
    const [thigh, knee] = seat.floor ? [1.5, -0.12] : seat.z > 0.6 ? [2.05, -1.6] : [1.64, -0.27];
    for (const [side, leg, shin, arm, forearm] of [
      [-1, b.legL, b.shinL, b.armL, b.forearmL],
      [1, b.legR, b.shinR, b.armR, b.forearmR],
    ] as const) {
      leg.rotation.x = thigh;
      shin.rotation.x = knee;
      arm.rotation.set(0.35, 0, side * 0.05);
      forearm.rotation.x = 0.75;
    }
    this.moving = this.running = this.flying = 0;
  }
}

