import { MathUtils, Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import type { SpawnPoint } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { CAMERA, FREE_CAMERA as T } from '../config/tuning.ts';
import type { Input } from './input.ts';

const MAX_PITCH = Math.PI / 2 - 0.02;

/** Flies over the city, for inspecting the map. */
export class FreeCamera {
  yaw: number;
  pitch = T.startPitch;
  readonly position = new Vector3();
  private readonly terrain: Terrain;
  private readonly velocity = new Vector3();
  private readonly target = new Vector3();

  constructor(spawn: SpawnPoint, terrain: Terrain) {
    this.terrain = terrain;
    const [x, y, z] = spawn.position;
    this.yaw = spawn.heading;
    this.position.set(x + Math.sin(this.yaw) * 60, y + T.startHeight, z + Math.cos(this.yaw) * 60);
  }

  update(dt: number, input: Input, camera: PerspectiveCamera): void {
    this.yaw -= input.mouseX * CAMERA.mouseSensitivity;
    this.pitch = MathUtils.clamp(this.pitch - input.mouseY * CAMERA.mouseSensitivity, -MAX_PITCH, MAX_PITCH);
    const forward = input.axis('KeyS', 'KeyW');
    const side = input.axis('KeyA', 'KeyD');
    const lift = input.axis('KeyQ', 'KeyE');
    const fast = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const cos = Math.cos(this.pitch);
    this.target.set(
      -Math.sin(this.yaw) * cos * forward + Math.cos(this.yaw) * side,
      Math.sin(this.pitch) * forward + lift,
      -Math.cos(this.yaw) * cos * forward - Math.sin(this.yaw) * side,
    );
    if (this.target.lengthSq() > 1) this.target.normalize();
    this.target.multiplyScalar(T.speed * (fast ? T.fastMultiplier : 1));
    this.velocity.lerp(this.target, 1 - Math.exp(-T.response * dt));
    this.position.addScaledVector(this.velocity, dt);
    const ground = this.terrain.heightAt(this.position.x, this.position.z);
    this.position.y = MathUtils.clamp(this.position.y, ground + T.minHeight, ground + T.maxHeight);
    camera.position.copy(this.position);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
