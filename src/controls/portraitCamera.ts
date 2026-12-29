import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import type { LookGroup } from '../../shared/look.ts';
import type { Simulation } from '../core/simulation.ts';
import { GROUPS } from '../physics/physicsWorld.ts';

const VIEWS = {
  character: { distance: 2.7, height: 0.12, pitch: 0.06 },
  car: { distance: 5.2, height: 0.25, pitch: 0.24 },
} as const;
/** Angles from the front, in order of preference. */
const ANGLES = [0.45, -0.45, 1.1, -1.1, 1.9, -1.9, 2.6, -2.6];
const SWAY = 0.3;

/** Shows the character or the car from the front while its look is being chosen. */
export class PortraitCamera {
  private group: LookGroup | null = null;
  private angle = 0;
  private time = 0;
  private distance = 0;
  private readonly target = new Vector3();
  private readonly back = new Vector3();
  private readonly sim: Simulation;

  constructor(sim: Simulation) {
    this.sim = sim;
  }

  /** `covered` is the width of the interface on the left, in pixels. */
  update(dt: number, group: LookGroup | null, camera: PerspectiveCamera, covered: number): void {
    if (!group) {
      if (this.group) camera.clearViewOffset();
      this.group = null;
      return;
    }
    const { sim, target, back } = this;
    // The driver is seen through the windscreen, from further away.
    const onFoot = group === 'character' && sim.mode === 'walk';
    const view = onFoot ? VIEWS.character : VIEWS.car;
    // Somebody who rides is in the car of another player.
    const place = group === 'character' ? sim.ride : { position: sim.car.pose.position, heading: sim.car.heading };
    target.copy(onFoot ? sim.player.pose.position : (place.position as Vector3));
    target.y += view.height;
    const heading = onFoot ? sim.player.heading : place.heading;
    if (group !== this.group) {
      this.group = group;
      this.time = 0;
      this.chooseAngle(heading, view);
    }
    this.time += dt;
    const yaw = heading + this.angle + Math.sin(this.time * 0.5) * SWAY;
    this.direction(yaw, view.pitch);
    camera.position.copy(target).addScaledVector(back, this.distance);
    camera.lookAt(target);
    const shift = Math.min(covered, innerWidth * 0.5) / 2;
    camera.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight);
  }

  private direction(yaw: number, pitch: number): void {
    this.back.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  /** The first side without a wall, or the one with most room. */
  private chooseAngle(heading: number, view: { distance: number; pitch: number }): void {
    this.distance = 0;
    for (const angle of ANGLES) {
      const free = Math.min(...[-SWAY, 0, SWAY].map((s) => this.room(heading + angle + s, view)));
      if (free > this.distance + 0.01) {
        this.distance = free;
        this.angle = angle;
      }
      if (free >= view.distance) return;
    }
    this.distance = Math.max(0.8, this.distance);
  }

  private room(yaw: number, view: { distance: number; pitch: number }): number {
    this.direction(yaw, view.pitch);
    const { world } = this.sim.physics;
    const { player, car } = this.sim;
    const ray = new RAPIER.Ray(this.target, this.back);
    const hit = world.castRay(ray, view.distance + 0.3, true, undefined, GROUPS.camera, undefined, undefined, (c) => c.parent()?.handle !== player.body.handle && c.parent()?.handle !== car.body.handle);
    return hit ? hit.timeOfImpact - 0.3 : view.distance;
  }
}
