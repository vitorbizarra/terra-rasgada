import type { RigidBody } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';

/** Position of a body in the last two steps, so that drawing can happen between them. */
export class Pose {
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  private readonly lastPosition = new Vector3();
  private readonly nextPosition = new Vector3();
  private readonly lastRotation = new Quaternion();
  private readonly nextRotation = new Quaternion();

  /** Call after each step. */
  capture(body: RigidBody): void {
    this.lastPosition.copy(this.nextPosition);
    this.lastRotation.copy(this.nextRotation);
    body.translation(this.nextPosition);
    body.rotation(this.nextRotation);
  }

  /** Call after a teleport, which must not be interpolated. */
  reset(body: RigidBody): void {
    this.capture(body);
    this.capture(body);
    this.interpolate(1);
  }

  interpolate(alpha: number): void {
    this.position.lerpVectors(this.lastPosition, this.nextPosition, alpha);
    this.rotation.slerpQuaternions(this.lastRotation, this.nextRotation, alpha);
  }
}
