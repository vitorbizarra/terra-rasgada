import RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils } from 'three';
import { BIKE, PLAYER as T } from '../config/tuning.ts';
import { GROUPS } from './physicsWorld.ts';
import type { PhysicsWorld } from './physicsWorld.ts';
import { Pose } from './pose.ts';

const SKIN = 0.02;
/** Distance from the ground to the centre of the capsule. */
const CENTRE = T.halfHeight + T.radius + SKIN;

export interface WalkIntent {
  /** Right and forward, relative to the camera, from -1 to 1. */
  right: number;
  forward: number;
  cameraYaw: number;
  run: boolean;
  jump: boolean;
}

export interface CycleIntent extends WalkIntent { handbrake: boolean }

export class Player {
  readonly pose = new Pose();
  /** 0 faces -Z. */
  heading = 0;
  grounded = true;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly shape = new RAPIER.Capsule(T.halfHeight, T.radius);
  private readonly controller: RAPIER.KinematicCharacterController;
  /** Speed of the bicycle along its heading. */
  private pace = 0;
  private readonly velocity = { x: 0, y: 0, z: 0 };
  private readonly move = { x: 0, y: 0, z: 0 };
  private readonly done = { x: 0, y: 0, z: 0 };
  private readonly next = { x: 0, y: 0, z: 0 };

  constructor(physics: PhysicsWorld) {
    const { world } = physics;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(T.halfHeight, T.radius).setCollisionGroups(GROUPS.player),
      this.body,
    );
    this.controller = world.createCharacterController(SKIN);
    this.controller.enableSnapToGround(0.25);
    this.controller.enableAutostep(0.3, 0.2, false);
    this.controller.setMaxSlopeClimbAngle(MathUtils.degToRad(50));
  }

  get speed(): number {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  /** Height of the feet above the centre of the body. Negative. */
  static readonly feet = -CENTRE;

  place(x: number, groundY: number, z: number, heading: number): void {
    this.body.setTranslation({ x, y: groundY + CENTRE, z }, true);
    this.heading = heading;
    Object.assign(this.velocity, { x: 0, y: 0, z: 0 });
    this.pace = 0;
    this.pose.reset(this.body);
  }

  setEnabled(enabled: boolean): void {
    this.body.setEnabled(enabled);
  }

  step(dt: number, intent: WalkIntent): void {
    const v = this.velocity;
    this.pace = 0;
    const sin = Math.sin(intent.cameraYaw);
    const cos = Math.cos(intent.cameraYaw);
    let x = cos * intent.right - sin * intent.forward;
    let z = -sin * intent.right - cos * intent.forward;
    const length = Math.hypot(x, z);
    if (length > 0) {
      const target = Math.atan2(-x, -z);
      const turn = MathUtils.euclideanModulo(target - this.heading + Math.PI, Math.PI * 2) - Math.PI;
      this.heading += turn * (1 - Math.exp(-T.turnResponse * dt));
      const speed = (intent.run ? T.runSpeed : T.walkSpeed) / Math.max(1, length);
      x *= speed;
      z *= speed;
    }
    const response = 1 - Math.exp(-(this.grounded ? T.groundResponse : T.airResponse) * dt);
    v.x += (x - v.x) * response;
    v.z += (z - v.z) * response;
    this.advance(dt, intent.jump);
  }

  /** On a bicycle, which only goes where it points, and takes time to turn and to stop. */
  cycle(dt: number, { right, forward, cameraYaw, run, handbrake }: CycleIntent, wet: number): void {
    const length = Math.min(1, Math.hypot(right, forward)), grip = 1 - wet * (1 - BIKE.wet);
    let wanted = 0, turn = 0;
    if (length > 0) {
      const to = cameraYaw - Math.atan2(right, forward);
      turn = MathUtils.euclideanModulo(to - this.heading + Math.PI, Math.PI * 2) - Math.PI;
      // Sharp turns are slow ones.
      wanted = (run ? BIKE.sprint : BIKE.speed) * length * Math.max(0.22, Math.cos(turn * 0.8));
    }
    const change = handbrake || wanted < this.pace * 0.6 && length > 0 ? BIKE.brake * grip : wanted < this.pace ? BIKE.coast : BIKE.push;
    const target = handbrake ? 0 : wanted;
    this.pace += MathUtils.clamp(target - this.pace, -change * dt, change * dt);
    const limit = (BIKE.turn * grip * Math.min(1, this.pace / 1.2)) / (1 + this.pace / BIKE.turnSpeed);
    this.heading += MathUtils.clamp(turn * 6, -limit, limit) * dt;
    const v = this.velocity;
    v.x = -Math.sin(this.heading) * this.pace;
    v.z = -Math.cos(this.heading) * this.pace;
    this.advance(dt, false);
    // Against a wall it stops.
    this.pace = Math.min(this.pace, Math.max(0, -Math.sin(this.heading) * v.x - Math.cos(this.heading) * v.z));
  }

  private advance(dt: number, jump: boolean): void {
    const v = this.velocity;
    // Snapping keeps the feet on the ground. A push downwards would slide along slopes.
    if (this.grounded) v.y = jump ? T.jumpSpeed : 0;
    else v.y -= T.gravity * dt;

    this.move.x = v.x * dt;
    this.move.y = v.y * dt;
    this.move.z = v.z * dt;
    this.controller.computeColliderMovement(this.collider, this.move, undefined, GROUPS.player);
    const done = this.controller.computedMovement(this.done);
    this.grounded = v.y <= 0 && this.controller.computedGrounded();
    // Do not keep pushing against what stopped the movement.
    v.x = done.x / dt;
    v.z = done.z / dt;
    if (v.y > 0 && done.y < this.move.y * 0.5) v.y = 0;

    const p = this.body.translation(this.next);
    p.x += done.x;
    p.y += done.y;
    p.z += done.z;
    this.body.setNextKinematicTranslation(p);
  }
}
