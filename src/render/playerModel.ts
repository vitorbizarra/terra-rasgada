import { Bone, Group, MathUtils, Mesh, MeshLambertMaterial, Quaternion, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { choiceOf } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import type { Seat } from '../../shared/seats.ts';
import { hasChords, isInstrument, isTall } from '../../shared/samba.ts';
import type { Instrument } from '../../shared/samba.ts';
import { STILL } from '../../shared/things.ts';
import type { Gesture } from '../../shared/things.ts';
import { HEIGHT, JOINTS, buildCharacter } from './characterGeometry.ts';
import type { Joint } from './characterGeometry.ts';
import { PLACED, TALL, heldGeometry } from './heldItems.ts';
import type { Held } from './heldItems.ts';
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

const DOWN = new Vector3(0, -1, 0);
const UPPER = 0.27, LOWER = 0.27;
/** Where the hand holds things, in the forearm. */
const GRIP = [0.005, -0.275, -0.02] as const;
const turnA = new Quaternion(), turnB = new Quaternion(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();
type Hand = readonly [x: number, y: number, z: number];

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
  private look: Look;
  /** The body without the guitar on its back, made when somebody plays it. */
  private bare: BufferGeometry | null = null;
  private worn: BufferGeometry;
  private readonly held = new Mesh(undefined, material);
  private holding: Held | null = null;
  private readonly instrument = new Mesh(undefined, material);
  private playing: Instrument | null = null;
  /** From 0 to 1, how much the arms follow the gesture instead of the walk. */
  private left = 0;
  private right = 0;
  private resting = 0;
  /** This phone is the camera, so it cannot be in its own picture. */
  filming = false;
  /** Seconds since the last chord, which moves the hand. */
  private strummed = 1;
  /** How many there were, for the drums of both hands. */
  private strokes = 0;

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
    this.look = look;
    this.size = HEIGHT[choiceOf(look, 'height')];
    this.worn = buildCharacter(look);
    this.mesh = new SkinnedMesh(this.worn, material);
    this.mesh.add(bones[0]!);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new Skeleton(bones));
    this.mesh.castShadow = true;
    // Large enough for every pose, so it never has to be computed again.
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.5);
    this.root.add(this.mesh);
    this.held.visible = false;
    this.held.castShadow = true;
    this.bones.forearmR.add(this.held);
    this.instrument.rotation.order = 'ZXY';
    this.instrument.visible = false;
    this.instrument.castShadow = true;
    this.bones.spine.add(this.instrument);
  }

  setLook(look: Look): void {
    this.worn.dispose();
    this.bare?.dispose();
    this.bare = null;
    this.look = look;
    this.mesh.geometry = this.worn = buildCharacter(look);
    this.size = HEIGHT[choiceOf(look, 'height')];
  }

  dispose(): void {
    this.worn.dispose();
    this.bare?.dispose();
    this.mesh.skeleton.dispose();
  }

  /** Moves the hand over the strings, or beats the drum. */
  strum(): void {
    this.strummed = 0;
    this.strokes++;
  }

  /** What is in the hands. */
  private hold(item: Held | null, playing: Instrument | null): void {
    if (this.playing !== playing) {
      this.playing = playing;
      this.instrument.visible = playing !== null;
      if (playing) {
        const { at, turn, scale } = PLACED[playing];
        this.instrument.geometry = heldGeometry(playing);
        this.instrument.position.set(...at);
        this.instrument.rotation.set(...turn);
        this.instrument.scale.setScalar(scale);
      }
      const guitar = playing === 'guitar';
      if (guitar && choiceOf(this.look, 'backpack') === 'guitar') this.bare ??= buildCharacter({ ...this.look, backpack: 0 });
      this.mesh.geometry = guitar && this.bare ? this.bare : this.worn;
    }
    if (this.holding === item) return;
    this.holding = item;
    this.held.visible = item !== null;
    if (item) this.held.geometry = heldGeometry(item);
    (item === 'parcel' ? this.bones.spine : this.bones.forearmR).add(this.held);
  }

  /** Takes a hand to a place in front of the body. `amount` mixes it with the pose of before. */
  private reach(side: -1 | 1, hand: Hand, amount: number, out = 0.5): void {
    const [arm, forearm] = side < 0 ? [this.bones.armL, this.bones.forearmL] : [this.bones.armR, this.bones.forearmR];
    const to = v1.set(hand[0], hand[1], hand[2]).sub(arm.position);
    const far = Math.min(to.length(), UPPER + LOWER - 0.005);
    to.normalize();
    // The elbow goes down, and a little to the side.
    const bend = v2.set(side * out, -1, 0.25);
    bend.addScaledVector(to, -bend.dot(to)).normalize();
    const angle = Math.acos(MathUtils.clamp((UPPER ** 2 + far ** 2 - LOWER ** 2) / (2 * UPPER * far), -1, 1));
    const elbow = v3.copy(to).multiplyScalar(Math.cos(angle) * UPPER).addScaledVector(bend, Math.sin(angle) * UPPER);
    const rest = to.multiplyScalar(far).sub(elbow).normalize();
    turnA.setFromUnitVectors(DOWN, elbow.normalize());
    turnB.setFromUnitVectors(DOWN, rest).premultiply(turnA.clone().invert());
    arm.quaternion.slerp(turnA, amount);
    forearm.quaternion.slerp(turnB, amount);
  }

  /** Keeps what is in the hand upright. A positive `tilt` turns its top to the face. */
  private level(tilt: number, turn = 0): void {
    const { armR, forearmR } = this.bones;
    this.held.position.set(...GRIP);
    this.held.quaternion.copy(armR.quaternion).multiply(forearmR.quaternion).invert();
    this.held.quaternion.multiply(turnA.setFromAxisAngle(v1.set(0, 1, 0), turn)).multiply(turnB.setFromAxisAngle(v1.set(1, 0, 0), tilt));
  }

  /** Puts the gesture over the walk. */
  private act({ posture, act, item }: Gesture, dt: number): void {
    const b = this.bones, t = this.time;
    this.strummed += dt;
    const phone = act === 'phone' || act === 'selfie';
    const parcel = item === 'parcel' && act === 'none';
    const playing = act === 'play' && isInstrument(item) ? item : null;
    const tool = playing === 'surdo' ? 'mallet' : playing === 'tamborim' || playing === 'agogo' ? 'stick' : null;
    this.hold(act === 'play' ? tool : act === 'clap' || isInstrument(item) ? null : phone ? 'phone' : item === 'none' ? null : item === 'parcel' && !parcel ? null : item, playing);

    const sitting = posture !== 'stand';
    // A chair is far enough for the change to be seen as a jump, so the body does not take long.
    this.resting = MathUtils.damp(this.resting, sitting ? 1 : 0, 12, dt);
    if (sitting) {
      const k = this.resting, floor = posture === 'floor';
      b.hips.position.y = mix(b.hips.position.y, floor ? 0.13 : 0.56, k);
      b.spine.rotation.x = mix(b.spine.rotation.x, floor ? -0.12 : 0.04, k);
      for (const [side, leg, shin] of [[-1, b.legL, b.shinL], [1, b.legR, b.shinR]] as const) {
        // The big drums go between the knees.
        leg.rotation.set(mix(leg.rotation.x, floor ? 1.78 : 1.52, k), 0, side * (playing === 'surdo' || (playing && isTall(playing)) ? 0.5 : floor ? 0.14 : 0.06) * k);
        shin.rotation.set(mix(shin.rotation.x, floor ? -0.62 : -1.5, k), 0, 0);
      }
    }

    const both = playing !== null || act === 'clap' || act === 'dance' || parcel;
    const rests = sitting && !both;
    this.left = MathUtils.damp(this.left, both || rests ? 1 : 0, 12, dt);
    this.right = MathUtils.damp(this.right, both || rests || act !== 'none' || this.holding !== null ? 1 : 0, 12, dt);
    let l: Hand = posture === 'floor' ? [-0.26, 0.1, -0.24] : [-0.13, 0.14, -0.33];
    let r: Hand = posture === 'floor' ? [0.26, 0.1, -0.24] : [0.13, 0.14, -0.33];
    let tilt = 0, turn = 0, out = 0.5;
    const { at } = PLACED[playing ?? 'guitar'];
    const s = Math.min(1, this.strummed / 0.22), stroke = Math.sin(s * Math.PI);
    if (playing && hasChords(playing)) {
      // The left hand goes along the neck, and the right one across the strings.
      const { turn: [, , lean], scale } = PLACED[playing];
      const along = (0.36 + 0.03 * Math.sin(t * 0.9)) * scale;
      l = [at[0] - Math.sin(lean) * along, at[1] + Math.cos(lean) * along - 0.02, at[2] - 0.015];
      r = [at[0] + 0.02, at[1] + 0.055 - stroke * 0.11 * scale, at[2] - 0.075];
      out = 0.9;
      b.head.rotation.x = -0.22;
      b.head.rotation.y = 0.18 + 0.08 * Math.sin(t * 0.8);
      b.spine.rotation.z = 0.02 * Math.sin(t * 1.7);
    } else if (playing) {
      const sway = Math.sin(t * 3.3);
      // Sitting, the surdo stands on the ground.
      if (playing === 'surdo') this.instrument.position.y = posture === 'floor' ? 0.1 : sitting ? -0.24 : at[1];
      const y = this.instrument.position.y;
      out = 0.8;
      if (playing === 'pandeiro') {
        l = [at[0] - 0.1, y - 0.04, at[2] + 0.03];
        r = [at[0] + 0.07, y + 0.11 - stroke * 0.07, at[2] + 0.04];
        this.instrument.rotation.z = PLACED.pandeiro.turn[2] + stroke * 0.12;
      } else if (playing === 'surdo') {
        l = [-0.1, y + 0.24, at[2] + 0.06];
        r = [0.17, y + 0.38 - stroke * 0.12, at[2] + 0.14];
        [tilt, turn] = [-1.15 - stroke * 0.45, 0.45];
      } else if (isTall(playing)) {
        const half = TALL[playing], { rotation, position } = this.instrument;
        // On a bench it stands on the ground. On the ground it lies, with the skin close to the player.
        rotation.x = posture === 'floor' ? 1 : sitting ? 0 : PLACED[playing].turn[0];
        if (posture === 'floor') position.set(0, 0.2 - half * Math.cos(1), -0.24 - half * Math.sin(1));
        else position.set(at[0], sitting ? half - 0.64 : at[1], at[2]);
        const top = position.y + half * Math.cos(rotation.x) + 0.05, z = position.z + half * Math.sin(rotation.x);
        // One hand after the other.
        const rest = 0.09, hit = rest * (1 - stroke), left = this.strokes % 2 === 0;
        l = [-0.08, top + (left ? hit : rest), z + 0.04];
        r = [0.08, top + (left ? rest : hit), z + 0.04];
      } else if (playing === 'cuica') {
        l = [at[0] - 0.13, y + 0.02, at[2] - 0.05];
        r = [at[0] + 0.17 - stroke * 0.07, y - 0.01, at[2] + 0.02];
      } else {
        l = [at[0] - 0.03, y - 0.06, at[2] + 0.02];
        r = [0.12, y + 0.06 - stroke * 0.03, at[2] + 0.06];
        [tilt, turn] = [-1 - stroke * 0.5, 1.15];
      }
      b.head.rotation.x = -0.14 - 0.05 * stroke;
      b.head.rotation.y = 0.14 * sway;
      b.spine.rotation.z = 0.035 * sway;
    } else if (act === 'clap') {
      const open = 0.03 + 0.13 * Math.abs(Math.sin(t * 9));
      l = [-open, 0.36, -0.33];
      r = [open, 0.38, -0.33];
    } else if (act === 'dance') {
      const beat = t * 7.2, swing = Math.sin(beat);
      l = [-0.24 - 0.05 * swing, 0.3 + 0.16 * swing, -0.24];
      r = [0.24 - 0.05 * swing, 0.3 - 0.16 * swing, -0.24];
      if (!sitting) {
        b.hips.position.y -= 0.05 * Math.abs(Math.cos(beat));
        b.hips.position.x = 0.05 * swing;
        b.hips.rotation.y = 0.25 * swing;
        for (const [side, leg, shin] of [[-1, b.legL, b.shinL], [1, b.legR, b.shinR]] as const) {
          const lift = Math.max(0, side * swing);
          leg.rotation.x += 0.22 + 0.35 * lift;
          shin.rotation.x -= 0.42 + 0.6 * lift;
        }
      }
      b.spine.rotation.z = -0.1 * swing;
      b.head.rotation.x = -0.1 * Math.abs(Math.cos(beat));
    } else if (parcel) {
      l = [-0.2, 0.12, -0.3];
      r = [0.2, 0.12, -0.3];
      this.held.position.set(0, 0.06, -0.33);
      this.held.quaternion.identity();
    } else if (act === 'wave') {
      r = [0.4 + 0.11 * Math.sin(t * 10), 0.82, -0.12];
      out = 1.6;
    } else if (act === 'selfie') {
      r = [0.2, 0.6, -0.5];
      turn = Math.PI;
      tilt = 0.1;
    } else if (phone) {
      r = [0.08, 0.3, -0.33];
      tilt = 0.55;
      b.head.rotation.x = -0.34;
      b.head.rotation.y = 0;
    } else if (act === 'use') {
      r = [0.03, 0.545, item === 'flower' ? -0.24 : -0.2];
      tilt = item === 'snack' || item === 'icecream' || item === 'pastel' || item === 'apple' ? 0.25 : item === 'flower' ? 0.1 : 0.95;
      out = 1.1;
      b.head.rotation.x = 0.1;
    } else if (this.holding) r = [0.2, 0.16, -0.3];
    // The spine is where the hands are measured from.
    this.reach(-1, l, this.left, out);
    this.reach(1, r, this.right, out);
    if (this.holding && !parcel) this.level(tilt, turn);
    this.held.visible = this.holding !== null && !(this.filming && act === 'selfie');
  }

  walk(state: WalkState, dt: number, gesture: Gesture = STILL): void {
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
      leg.rotation.set(swing * reach + running * 0.14 * onGround + flying * (side < 0 ? 0.75 : -0.15), 0, 0);
      shin.rotation.set(-(0.05 + lift * mix(0.75, 1.65, running) * onGround + running * 0.2 * onGround + flying * (side < 0 ? 1.1 : 0.65)), 0, 0);
      lowest = Math.max(lowest, Math.abs(swing * reach));
      arm.rotation.set(-swing * mix(0.42, 0.75, running) * onGround + flying * 0.35, 0, side * (0.07 + running * 0.07 * moving + flying * 0.75));
      forearm.rotation.set(0.14 + mix(0.12, 1.35, running) * onGround + flying * 0.45, 0, 0);
    }
    const swing = Math.sin(this.phase);
    const breath = Math.sin(this.time * 1.7);
    b.hips.position.set(HIPS[0], HIPS[1] - (1 - Math.cos(lowest)) * 0.8 + running * onGround * 0.05 * Math.abs(swing), HIPS[2]);
    b.hips.rotation.set(0, swing * 0.1 * onGround, 0);
    b.spine.rotation.set(-(0.03 * moving + 0.17 * running * onGround) + breath * 0.012, -swing * mix(0.14, 0.24, running) * onGround, 0);
    b.head.rotation.set(0.12 * running * onGround - breath * 0.008, swing * 0.06 * onGround + Math.sin(this.time * 0.43) * 0.22 * (1 - moving), 0);
    this.act(gesture, dt);
  }

  /** At the wheel. `root` has to be inside the group of the car. */
  sit(steer: number): void {
    const b = this.bones;
    this.hold(null, null);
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
      leg.rotation.set(1.64, 0, 0);
      shin.rotation.set(-0.27, 0, 0);
      arm.rotation.set(0.95 + side * steer * 0.35, 0, -side * 0.1);
      forearm.rotation.set(0.5, 0, 0);
    }
    this.moving = this.running = this.flying = this.left = this.right = this.resting = 0;
  }

  /** In one of the other seats. `root` has to be inside the group of the car. */
  ride(seat: Seat, dt: number): void {
    const b = this.bones;
    this.hold(null, null);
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
      leg.rotation.set(thigh, 0, 0);
      shin.rotation.set(knee, 0, 0);
      arm.rotation.set(0.35, 0, side * 0.05);
      forearm.rotation.set(0.75, 0, 0);
    }
    this.moving = this.running = this.flying = this.left = this.right = this.resting = 0;
  }
}

