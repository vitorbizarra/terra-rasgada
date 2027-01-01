import RAPIER from '@dimforge/rapier3d-compat';
import type { Manifest, SpawnPoint } from '../../shared/mapFormat.ts';
import { Euler } from 'three';
import type { Quaternion, Vector3 } from 'three';
import { BIKE, CAR, PLAYER } from '../config/tuning.ts';
import { Car, PARKED } from '../physics/car.ts';
import type { DriveIntent } from '../physics/car.ts';
import { GROUPS } from '../physics/physicsWorld.ts';
import type { PhysicsWorld } from '../physics/physicsWorld.ts';
import { Player } from '../physics/player.ts';
import type { WalkIntent } from '../physics/player.ts';
import type { Perch } from '../world/spots.ts';
import { createRoadHit } from '../world/roadIndex.ts';
import type { RoadIndex } from '../world/roadIndex.ts';

export type Mode = 'walk' | 'drive' | 'ride';
/** Car of another player, as it is drawn. This game does not simulate it. */
export interface Host { readonly position: Vector3; readonly rotation: Quaternion; readonly speed: number }
/** Where a bicycle stands. */
export interface Parked { x: number; y: number; z: number; heading: number }
export type ExitResult = 'ok' | 'too-fast' | 'blocked';

export interface Intent extends WalkIntent, DriveIntent {}

const SIDE = CAR.halfWidth + PLAYER.radius + 0.2;
const END = CAR.halfLength + PLAYER.radius + 0.25;
/** Places to get out, relative to the car: driver side first, then the other side, then the ends. */
const EXITS: [x: number, z: number][] = [
  [-SIDE, -0.2], [-SIDE, 1.1], [-SIDE, -1.3],
  [SIDE, -0.2], [SIDE, 1.1], [SIDE, -1.3],
  [0, END], [0, -END],
];
const EDGE_MARGIN = 3;
/** Length of a parked car with room to leave. */
const CAR_PLACE = 5.2;
const CLEAR_VIEW = 5.5;
/** The shape of the car is tested level, so on a slope its ends would touch the ground. */
const SLOPE_CLEARANCE = 0.3;
/** Tops of chairs are at this height, so somebody at a higher one has the feet in the air. */
export const SEAT_HEIGHT = 0.46;
/** Closer than this, the car that was called would cover the player. */
const CALL_CLEARANCE = 4;
const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };

/** Game rules and physics, with no dependency on the screen. Always advances in fixed steps. */
export class Simulation {
  mode: Mode = 'walk';
  /** The car that carries the player, in the mode 'ride'. */
  host: Host | null = null;
  /** Where the player sits, in the mode 'walk'. */
  perch: Perch | null = null;
  /** Where the player stood before sitting. */
  private readonly before = { x: 0, y: 0, z: 0, heading: 0 };
  /** The keys that were down while sitting do not count as wanting to stand. */
  private settled = false;
  /** On a bicycle, in the mode 'walk'. */
  cycling = false;
  /** The bicycle that this player left somewhere. */
  bike: Parked | null = null;
  /** How wet the ground is, from 0 to 1. */
  wet = 0;
  private readonly euler = new Euler();
  readonly player: Player;
  readonly car: Car;
  readonly physics: PhysicsWorld;
  private readonly roads: RoadIndex;
  private readonly hit = createRoadHit();
  /** Reused, so that the checks of every step do not allocate. */
  private readonly a = { x: 0, y: 0, z: 0 };
  private readonly b = { x: 0, y: 0, z: 0 };

  constructor(physics: PhysicsWorld, roads: RoadIndex, spawn: Manifest['spawn']) {
    this.physics = physics;
    this.roads = roads;
    this.player = new Player(physics);
    this.car = new Car(physics);
    const place = (who: Player | Car, s: SpawnPoint): void => who.place(...s.position, s.heading);
    place(this.player, spawn.player);
    place(this.car, spawn.car);
    // Queries only see colliders after the first step.
    physics.world.step();
  }

  /**
   * Players that start together would be inside each other, so each slot has its own place
   * around the start, and its car the next free place along the street.
   */
  spread(slot: number): void {
    if (slot <= 0 || this.mode !== 'walk') return;
    const p = this.player.body.translation(), { heading } = this.player;
    const angle = slot * 2.4, away = 0.9 * Math.sqrt(slot);
    const x = p.x + Math.cos(angle) * away, z = p.z + Math.sin(angle) * away;
    if (this.canStand(x, this.groundAt(x, z), z)) this.player.place(x, this.groundAt(x, z), z, heading);

    const c = this.car.body.translation(), way = this.car.heading;
    const kerb = this.roads.nearest(c.x, c.z, this.hit, (r) => r.use === 'vehicle') ? this.hit.distance : Infinity;
    for (let k = 1, left = slot; k <= 24; k++) {
      const s = CAR_PLACE * (k % 2 ? -(k + 1) / 2 : k / 2);
      const cx = c.x - Math.sin(way) * s, cz = c.z - Math.cos(way) * s;
      // Only while the street goes straight.
      if (!this.roads.nearest(cx, cz, this.hit, (r) => r.use === 'vehicle') || Math.abs(this.hit.distance - kerb) > 0.8) continue;
      // Not behind the players either, where it would cover their view.
      if (Math.hypot(cx - p.x, cz - p.z) < CLEAR_VIEW) continue;
      if (!this.physics.isInside(cx, cz, EDGE_MARGIN) || !this.carFits(cx, cz, way) || --left > 0) continue;
      this.car.place(cx, this.groundAt(cx, cz), cz, way);
      return;
    }
  }

  step(dt: number, intent: Intent): void {
    this.car.wet = this.wet;
    if (this.mode === 'walk') {
      if (this.cycling) this.player.cycle(dt, intent, this.wet);
      else if (this.perch) this.rest(intent);
      else this.player.step(dt, intent);
      this.car.step(dt, PARKED);
    } else if (this.mode === 'ride') {
      this.car.step(dt, PARKED);
    } else {
      this.car.step(dt, intent);
    }
    this.physics.world.step();
    if (this.mode === 'walk') this.player.pose.capture(this.player.body);
    this.car.pose.capture(this.car.body);
    if (this.hasFallen()) this.recover();
  }

  private rest(intent: Intent): void {
    const moves = intent.right !== 0 || intent.forward !== 0 || intent.jump;
    if (moves && this.settled) this.stand();
    else if (!moves) this.settled = true;
  }

  /** On a chair, or on the ground. */
  sit(perch: Perch): boolean {
    if (this.mode !== 'walk' || this.perch || this.cycling) return false;
    const { player, before } = this;
    const p = player.body.translation();
    Object.assign(before, { x: p.x, y: p.y + Player.feet, z: p.z, heading: player.heading });
    this.perch = perch;
    this.settled = false;
    player.setEnabled(false);
    player.place(perch.x, perch.floor ? perch.y : perch.y - SEAT_HEIGHT, perch.z, perch.heading);
    return true;
  }

  /** The bicycle that was left is close enough. */
  get canMount(): boolean {
    const { bike } = this;
    if (!bike || this.mode !== 'walk' || this.perch || this.cycling) return false;
    const p = this.player.body.translation(this.a);
    return Math.hypot(p.x - bike.x, p.z - bike.z) < BIKE.enterRange && Math.abs(p.y - bike.y) < 2;
  }

  /** On the bicycle that was left, or on another one. That one goes back to the city. */
  mount(heading = this.bike?.heading ?? this.player.heading): boolean {
    if (this.mode !== 'walk' || this.perch || this.cycling) return false;
    this.cycling = true;
    this.bike = null;
    this.player.heading = heading;
    return true;
  }

  /** Leaves the bicycle standing. `force` is for when something else begins. */
  dismount(force = false): ExitResult {
    if (!this.cycling) return 'blocked';
    const { player } = this;
    if (!force && player.speed > BIKE.maxExitSpeed) return 'too-fast';
    const { x, y, z } = player.body.translation(), { heading } = player;
    this.cycling = false;
    this.bike = { x, y: y + Player.feet, z, heading };
    // To the left, as everybody does, or to the other side.
    for (const side of [-0.75, 0.75]) {
      const px = x + Math.cos(heading) * side, pz = z - Math.sin(heading) * side, ground = this.groundBelow(px, y + 0.3, pz);
      if (ground === null || Math.abs(ground - this.bike.y) > 0.4 || !this.canStand(px, ground, pz, { x, y, z })) continue;
      player.place(px, ground, pz, heading);
      break;
    }
    return 'ok';
  }

  /** Back to where the player stood, which is free. */
  stand(): void {
    if (!this.perch) return;
    const { x, y, z } = this.before;
    this.player.setEnabled(true);
    this.player.place(x, y, z, this.perch.heading);
    this.perch = null;
  }

  /** Brings the car to the closest street with room for it, but not over the player. */
  callCar(): boolean {
    if (this.mode === 'drive') return false;
    const p = this.player.body.translation();
    const found = this.roads.nearestClear(p.x, p.z, this.hit, (r) => r.use === 'vehicle', (h) =>
      Math.hypot(h.x - p.x, h.z - p.z) > CALL_CLEARANCE && this.physics.isInside(h.x, h.z, EDGE_MARGIN) && this.carFits(h.x, h.z, h.heading));
    if (!found) return false;
    const { x, z, heading } = this.hit;
    this.car.place(x, this.groundAt(x, z), z, heading);
    return true;
  }

  private hasFallen(): boolean {
    if (this.mode === 'ride' || (this.mode === 'walk' && this.perch)) return false;
    const p = this.active.translation(this.a);
    return p.y < this.groundAt(p.x, p.z) - 3;
  }

  private groundAt(x: number, z: number): number {
    return this.physics.terrain.heightAt(x, z);
  }

  private get active(): RAPIER.RigidBody {
    return this.mode === 'walk' ? this.player.body : this.car.body;
  }

  get canEnter(): boolean {
    if (this.mode !== 'walk' || this.perch || this.cycling) return false;
    const p = this.player.body.translation(this.a);
    const c = this.car.body.translation(this.b);
    return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < PLAYER.enterRange;
  }

  /** Height, place and movement of the car that the player is in. */
  get ride(): { position: { x: number; y: number; z: number }; heading: number; speed: number } {
    const { host, car } = this;
    if (this.mode !== 'ride' || !host) return { position: car.pose.position, heading: car.heading, speed: car.speed };
    return { position: host.position, heading: this.euler.setFromQuaternion(host.rotation, 'YXZ').y, speed: host.speed };
  }

  /** Takes a seat in the car of another player. */
  board(host: Host): void {
    if (this.mode === 'drive') return;
    this.dismount(true);
    this.stand();
    this.player.setEnabled(false);
    this.host = host;
    this.mode = 'ride';
  }

  enter(): boolean {
    if (!this.canEnter) return false;
    this.player.setEnabled(false);
    this.mode = 'drive';
    return true;
  }

  /** `force` is for a car that goes away: the player is left on the street, whatever its speed. */
  exit(force = false, exits: readonly [x: number, z: number][] = EXITS): ExitResult {
    if (this.mode === 'walk') return 'blocked';
    const { position, heading, speed } = this.ride;
    if (!force && Math.abs(speed) > CAR.maxExitSpeed) return 'too-fast';
    const c = this.mode === 'drive' ? this.car.body.translation() : { x: position.x, y: position.y, z: position.z };
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    for (const [x, z] of exits) {
      const px = c.x + cos * x + sin * z;
      const pz = c.z - sin * x + cos * z;
      const ground = this.groundBelow(px, c.y + 1, pz);
      if (ground === null || !this.canStand(px, ground, pz, c)) continue;
      this.player.setEnabled(true);
      this.player.place(px, ground, pz, heading);
      this.mode = 'walk';
      this.host = null;
      return 'ok';
    }
    if (!force) return 'blocked';
    this.player.setEnabled(true);
    this.player.place(c.x, this.groundAt(c.x, c.z), c.z, heading);
    this.mode = 'walk';
    this.host = null;
    this.recover();
    return 'ok';
  }

  /** Puts the player or the car back on the closest street with enough room. */
  recover(): boolean {
    if (this.mode === 'ride') return false;
    this.stand();
    const p = this.active.translation();
    const driving = this.mode === 'drive';
    const found = this.roads.nearestClear(
      p.x,
      p.z,
      this.hit,
      (r) => !driving || r.use === 'vehicle',
      (h) => this.physics.isInside(h.x, h.z, EDGE_MARGIN) && (driving ? this.carFits(h.x, h.z, h.heading) : this.canStand(h.x, this.groundAt(h.x, h.z), h.z)),
    );
    if (!found) return false;
    const { x, z } = this.hit;
    if (driving) {
      // Of the two directions of the street, keep the one closest to the current heading.
      const same = Math.cos(this.hit.heading - this.car.heading) >= 0;
      this.car.place(x, this.groundAt(x, z), z, this.hit.heading + (same ? 0 : Math.PI));
    } else {
      this.player.place(x, this.groundAt(x, z), z, this.player.heading);
    }
    return true;
  }

  /** Height of the ground where somebody can stand in the open, or null. */
  freeGround(x: number, z: number): number | null {
    const terrain = this.groundAt(x, z), ground = this.groundBelow(x, terrain + 1.5, z);
    return ground !== null && Math.abs(ground - terrain) < 0.6 && this.canStand(x, ground, z) ? ground : null;
  }

  private groundBelow(x: number, y: number, z: number): number | null {
    const ray = new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 });
    // Not solid: a ray that starts inside a building must not count as ground.
    const hit = this.physics.world.castRay(ray, 6, true, undefined, GROUPS.wheels);
    return hit && hit.timeOfImpact > 0 ? y - hit.timeOfImpact : null;
  }

  /** Room for the player to stand, and no wall between that place and the given point. */
  private canStand(x: number, ground: number, z: number, from?: { x: number; y: number; z: number }): boolean {
    if (!this.physics.isInside(x, z, PLAYER.radius + 0.1)) return false;
    const { world } = this.physics;
    const at = { x, y: ground - Player.feet + 0.03, z };
    const own = this.player.body;
    if (world.intersectionWithShape(at, NO_ROTATION, this.player.shape, undefined, GROUPS.player, undefined, own)) return false;
    if (!from) return true;
    const path = { x: at.x - from.x, y: at.y - from.y, z: at.z - from.z };
    const ray = new RAPIER.Ray(from, path);
    return !world.castRay(ray, 1, true, undefined, GROUPS.camera, undefined, this.car.body);
  }

  private carFits(x: number, z: number, heading: number): boolean {
    const rotation = { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) };
    const at = { x, y: this.groundAt(x, z) + Car.rideHeight + SLOPE_CLEARANCE, z };
    return !this.physics.world.intersectionWithShape(at, rotation, this.car.shape, undefined, GROUPS.car, undefined, this.car.body);
  }
}
