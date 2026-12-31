import RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import { CAMERA as T } from '../config/tuning.ts';
import type { Simulation } from '../core/simulation.ts';
import { GROUPS } from '../physics/physicsWorld.ts';
import type { Input } from './input.ts';

const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };
const TURN = Math.PI * 2;

const angleBetween = (from: number, to: number): number =>
  MathUtils.euclideanModulo(to - from + Math.PI, TURN) - Math.PI;

/** Third person camera for the player and the car, which never goes through buildings. */
export class FollowCamera {
  yaw = 0;
  /** Further away, for something longer than a car. */
  extra = { distance: 0, height: 0 };
  private pitch: number = T.walk.pitch;
  private distance: number = T.walk.distance;
  private idleTime = 0;
  private driving = false;
  private readonly target = new Vector3();
  private readonly back = new Vector3();
  private readonly ball = new RAPIER.Ball(T.collisionRadius);
  private readonly sim: Simulation;

  constructor(sim: Simulation) {
    this.sim = sim;
    this.yaw = sim.player.heading;
    this.target.copy(sim.player.pose.position);
  }

  update(dt: number, input: Input, camera: PerspectiveCamera): void {
    const { sim } = this;
    const driving = sim.mode !== 'walk';
    const { ride } = sim;
    const settings = driving ? T.car : T.walk;
    if (driving !== this.driving) {
      this.driving = driving;
      this.idleTime = T.recentreDelay;
    }

    const moved = input.mouseX !== 0 || input.mouseY !== 0;
    this.idleTime = moved ? 0 : this.idleTime + dt;
    this.yaw -= input.mouseX * T.mouseSensitivity;
    this.pitch = MathUtils.clamp(this.pitch - input.mouseY * T.mouseSensitivity, T.minPitch, T.maxPitch);
    if (driving && this.idleTime >= T.recentreDelay) {
      // In reverse the camera stays where it is, or it would spin around at every manoeuvre.
      const strength = MathUtils.clamp(ride.speed / 4, 0, 1);
      const ease = 1 - Math.exp(-T.car.followResponse * strength * dt);
      this.yaw += angleBetween(this.yaw, ride.heading) * ease;
      this.pitch += (T.car.pitch - this.pitch) * ease;
    }

    const body = driving ? ride.position : sim.player.pose.position;
    // The height of the car shakes with the suspension; the position does not need smoothing.
    this.target.x = body.x;
    this.target.z = body.z;
    this.target.y = MathUtils.damp(this.target.y, body.y + settings.height + this.extra.height - (sim.mode === 'walk' && sim.perch ? T.sitting : 0), settings === T.car ? T.car.positionResponse : 20, dt);

    const cos = Math.cos(this.pitch);
    this.back.set(Math.sin(this.yaw) * cos, -Math.sin(this.pitch), Math.cos(this.yaw) * cos);
    const free = this.freeDistance(settings.distance + this.extra.distance);
    // Closer at once, so that walls never cover the view; further away slowly.
    this.distance = free < this.distance ? free : MathUtils.damp(this.distance, free, T.releaseResponse, dt);

    camera.position.copy(this.target).addScaledVector(this.back, this.distance);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private freeDistance(wanted: number): number {
    const hit = this.sim.physics.world.castShape(
      this.target,
      NO_ROTATION,
      this.back,
      this.ball,
      0,
      wanted,
      true,
      undefined,
      GROUPS.camera,
      undefined,
      this.sim.mode === 'walk' ? this.sim.player.body : this.sim.car.body,
    );
    return hit ? Math.max(0.05, hit.time_of_impact) : wanted;
  }
}
