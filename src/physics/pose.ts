import { Quaternion, Vector3 } from 'three';

interface BodyLike {
  translation(): { x: number; y: number; z: number };
  rotation(): { x: number; y: number; z: number; w: number };
}

/** Position of a body in the last two steps, so that drawing can happen between them. */
export class Pose {
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  private readonly lastPosition = new Vector3();
  private readonly nextPosition = new Vector3();
  private readonly lastRotation = new Quaternion();
  private readonly nextRotation = new Quaternion();

  /** Call after each step. */
  capture(body: BodyLike): void {
    this.lastPosition.copy(this.nextPosition);
    this.lastRotation.copy(this.nextRotation);
    this.nextPosition.copy(body.translation());
    this.nextRotation.copy(body.rotation());
  }

  /** Call after a teleport, which must not be interpolated. */
  reset(body: BodyLike): void {
    this.capture(body);
    this.capture(body);
    this.interpolate(1);
  }

  interpolate(alpha: number): void {
    this.position.lerpVectors(this.lastPosition, this.nextPosition, alpha);
    this.rotation.slerpQuaternions(this.lastRotation, this.nextRotation, alpha);
  }
}
