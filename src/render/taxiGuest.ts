import type { Object3D, Scene } from 'three';
import { firstLook } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { passengerSeats } from '../../shared/seats.ts';
import type { Fare } from '../play/taxi.ts';
import { PlayerModel } from './playerModel.ts';

const VISIBLE = 90;

/** Whoever waits for the taxi, and then sits in it. */
export class TaxiGuest {
  private model: PlayerModel | null = null;
  private fare: Fare | null = null;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  update(dt: number, fare: Fare | null, car: Object3D, look: Look, me: { x: number; z: number }): void {
    if (fare !== this.fare) {
      this.fare = fare;
      this.model?.root.removeFromParent();
      this.model?.dispose();
      this.model = fare ? new PlayerModel(firstLook()) : null;
    }
    const { model } = this;
    if (!fare || !model) return;
    const parent = fare.aboard ? car : this.scene;
    if (model.root.parent !== parent) parent.add(model.root);
    const { from } = fare, near = Math.hypot(from.x - me.x, from.z - me.z) < VISIBLE;
    model.root.visible = fare.aboard || near;
    if (fare.aboard) model.ride(passengerSeats(look)[0]!, dt);
    else if (near) model.walk({ x: from.x, y: from.y, z: from.z, heading: Math.atan2(-(from.roadX - from.x), -(from.roadZ - from.z)), speed: 0, grounded: true }, dt, { posture: 'stand', act: 'wave', item: 'none' });
  }
}
