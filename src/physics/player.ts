import RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils } from 'three';
import { PLAYER as T } from '../config/tuning.ts';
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

export class Player {
  readonly pose = new Pose();
  /** 0 faces -Z. */
  heading = 0;
  grounded = true;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly shape = new RAPIER.Capsule(T.halfHeight, T.radius);
  private readonly controller: RAPIER.KinematicCharacterController;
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
    this.pose.reset(this.body);
  }

  setEnabled(enabled: boolean): void {
    this.body.setEnabled(enabled);
  }

  step(dt: number, intent: WalkIntent): void {
    const v = this.velocity;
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
    // Snapping keeps the feet on the ground. A push downwards would slide along slopes.
    if (this.grounded) v.y = intent.jump ? T.jumpSpeed : 0;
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
