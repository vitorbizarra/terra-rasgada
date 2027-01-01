import { Vector3 } from 'three';
import type { Group, Scene, Sprite } from 'three';
import { choiceOf } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import { STATE } from '../../shared/protocol.ts';
import type { PlayerInfo, Ride, ServerMessage } from '../../shared/protocol.ts';
import { passengerSeats } from '../../shared/seats.ts';
import { isInstrument } from '../../shared/samba.ts';
import type { Instrument } from '../../shared/samba.ts';
import { readGesture } from '../../shared/things.ts';
import type { Musician } from '../audio/band.ts';
import type { AudibleCar } from '../audio/sound.ts';
import { CAR, PLAYER } from '../config/tuning.ts';
import { BikeModel } from '../render/bikeModel.ts';
import { CarModel, createCarState } from '../render/carModel.ts';
import type { CarState } from '../render/carModel.ts';
import { createName, disposeLabel } from '../render/labels.ts';
import { PlayerModel } from '../render/playerModel.ts';
import type { WalkState } from '../render/playerModel.ts';
import { Speech } from '../render/speech.ts';
import { DELAY, SnapshotBuffer } from './snapshotBuffer.ts';

const VISIBLE = 260;
const NAME_VISIBLE = 70;
/** Height of the name above the feet on foot, and above the centre of the car. */
const NAME_HEIGHT = { walk: 2.2, car: 1.35 };

const SITTING_DROP = { stand: 0, sit: 0.36, floor: 0.8, bike: 0 } as const;

export interface OtherPlayer { id: number; nick: string; distance: number; x: number; z: number; heading: number; inCar: boolean }
/** A car of somebody else with room for one more. */
export interface Offer { ride: Ride; nick: string; seatName: string; distance: number }
/** The car of this player, where others may be sitting. */
export interface OwnCar { root: Group; vehicle: CarState; look: Look }

/** The other people in the city. They are only drawn: nobody can block or push anybody. */
export class RemotePlayers {
  self = 0;
  /** People whose names would tell where they hide. */
  hidden: ReadonlySet<number> = new Set();
  /** In a selfie the names would be over the faces. */
  nameless = false;
  private readonly others = new Map<number, Remote>();
  private room = '';
  /** Clock of the server minus the local one. */
  private offset = 0;
  private readonly scene: Scene;
  private readonly spot = new Vector3();

  constructor(scene: Scene) {
    this.scene = scene;
  }

  get count(): number {
    return this.others.size;
  }

  nickOf(id: number): string | undefined {
    return this.others.get(id)?.nick;
  }

  receive(message: ServerMessage, now: number): void {
    switch (message.t) {
      case 'welcome': {
        // In another room, the same numbers are other people.
        if (message.room !== this.room) this.clear();
        this.room = message.room;
        this.self = message.id;
        this.offset = message.time - now;
        const present = new Set(message.players.map((p) => p.id));
        for (const id of [...this.others.keys()]) if (!present.has(id)) this.drop(id);
        for (const p of message.players) this.put(p, now);
        break;
      }
      case 'player':
        if (message.p.id !== this.self) this.put(message.p, now);
        break;
      case 'leave':
        this.drop(message.id);
        break;
      case 'ride': {
        const other = this.others.get(message.id);
        if (other) other.ride = message.to;
        break;
      }
      case 'chat':
        this.others.get(message.id)?.speech.say(message.text);
        break;
      case 'states':
        // The fastest message is the best measure. The slow return follows clocks that drift.
        this.offset = Math.max(this.offset - 0.05, message.time - now);
        for (const [id, state] of message.s) this.others.get(id)?.moves.push(message.time, state);
        break;
    }
  }

  private drop(id: number): void {
    this.others.get(id)?.dispose();
    this.others.delete(id);
  }

  private put(info: PlayerInfo, now: number): void {
    const known = this.others.get(info.id);
    if (known) {
      known.change(info);
      return;
    }
    const other = new Remote(info, this.scene);
    if (info.state) other.moves.push(now + this.offset - 1000, info.state);
    this.others.set(info.id, other);
  }

  update(now: number, dt: number, x: number, z: number, own: OwnCar): void {
    const time = now + this.offset - DELAY;
    for (const other of this.others.values()) other.move(time);
    for (const other of this.others.values()) {
      const { ride } = other;
      const host = !ride ? null : ride.car === this.self ? own : (this.others.get(ride.car) ?? null);
      other.draw(dt, x, z, host, this.nameless || this.hidden.has(other.id));
    }
  }

  /** The car of somebody, or null when they left or nothing is known about it yet. */
  carOf(id: number): OwnCar | null {
    const other = this.others.get(id);
    return other && !other.moves.empty ? other : null;
  }

  /** Where somebody is, or null when nobody knows. */
  whereIs(id: number): { x: number; z: number } | null {
    const other = this.others.get(id);
    return other && !other.moves.empty ? { x: other.x, z: other.z } : null;
  }

  /** Those who play a song on foot: others may go behind them. */
  leaders(): { id: number; x: number; z: number; speed: number }[] {
    return this.musicians().flatMap(({ id }) => {
      const at = this.whereIs(id), other = this.others.get(id)!;
      return at && !other.isSitting && !other.vehicle.driven ? [{ id, ...at, speed: other.walkSpeed }] : [];
    });
  }

  /** What somebody has in the hands to play, or null. */
  instrumentOf(id: number): Instrument | null {
    return this.others.get(id)?.instrument ?? null;
  }

  /** Moves the hands of somebody who plays. */
  strum(id: number): void {
    this.others.get(id)?.strum();
  }

  /** Who plays a song by itself, closest first. */
  musicians(): (Musician & { distance: number })[] {
    return [...this.others.values()].flatMap(({ id, song, instrument, distance }) => (instrument && song ? [{ id, song, instrument, distance }] : [])).sort((a, b) => a.distance - b.distance);
  }

  /** Whether somebody sits at this point. */
  isSeated(x: number, z: number): boolean {
    return [...this.others.values()].some((o) => o.isSitting && Math.hypot(o.x - x, o.z - z) < 0.3);
  }

  private taken(car: number): Set<number> {
    return new Set([...this.others.values()].filter((o) => o.ride?.car === car).map((o) => o.ride!.seat));
  }

  /** Free seat closest to a point, in the closest car within reach. */
  offerNear(x: number, y: number, z: number): Offer | null {
    let best: Remote | null = null;
    let closest = PLAYER.enterRange;
    for (const other of this.others.values()) {
      const { position: p, speed } = other.vehicle;
      if (other.moves.empty || Math.abs(speed) > CAR.maxExitSpeed) continue;
      const d = Math.hypot(p.x - x, p.y - y, p.z - z);
      if (d >= closest || this.taken(other.id).size >= passengerSeats(other.look).length) continue;
      best = other;
      closest = d;
    }
    if (!best) return null;
    const taken = this.taken(best.id);
    const { position, rotation } = best.vehicle;
    const free = passengerSeats(best.look).map((s, i) => {
      this.spot.set(s.x, s.y, s.z).applyQuaternion(rotation).add(position);
      return { name: s.name, seat: i + 1, d: Math.hypot(this.spot.x - x, this.spot.z - z) };
    }).filter(({ seat }) => !taken.has(seat)).sort((a, b) => a.d - b.d)[0]!;
    return { ride: { car: best.id, seat: free.seat }, nick: best.nick, seatName: free.name, distance: closest };
  }

  /** Another free seat of the same car, or null. */
  nextSeat({ car, seat }: Ride): Ride | null {
    const other = this.others.get(car);
    if (!other) return null;
    const count = passengerSeats(other.look).length, taken = this.taken(car);
    for (let k = 1; k < count; k++) {
      const next = ((seat - 1 + k) % count) + 1;
      if (!taken.has(next)) return { car, seat: next };
    }
    return null;
  }

  /** How many people sit in a car besides its driver. */
  passengers(car: number): number {
    return this.taken(car).size;
  }

  /** Closest first. */
  list(): OtherPlayer[] {
    return [...this.others.values()].map(({ id, nick, distance, x, z, heading, inCar }) => ({ id, nick, distance: this.hidden.has(id) ? Infinity : distance, x, z, heading, inCar })).sort((a, b) => a.distance - b.distance);
  }

  /** Bells of bicycles that somebody rang since the last time. */
  rings(): { x: number; z: number }[] {
    return [...this.others.values()].filter((o) => o.rang()).map(({ x, z }) => ({ x, z }));
  }

  sounds(except: number | null): AudibleCar[] {
    return [...this.others.values()].filter((o) => o.id !== except && !o.moves.empty).map((o) => o.audible);
  }

  soundOf(id: number): AudibleCar | null {
    return this.others.get(id)?.audible ?? null;
  }

  clear(): void {
    for (const other of this.others.values()) other.dispose();
    this.others.clear();
  }
}

class Remote implements OwnCar {
  readonly id: number;
  nick: string;
  look: Look;
  ride: Ride | null;
  distance = Infinity;
  x = 0;
  z = 0;
  heading = 0;
  inCar = false;
  readonly moves = new SnapshotBuffer();
  readonly vehicle = createCarState();
  readonly speech: Speech;
  private readonly player: PlayerModel;
  private readonly car: CarModel;
  private name: Sprite;
  /** The bicycle that was left somewhere. */
  private bike: BikeModel | null = null;
  private ringing = false;
  get walkSpeed(): number {
    return this.walker.speed;
  }

  private readonly walker: WalkState = { x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true };
  private readonly scene: Scene;

  constructor(info: PlayerInfo, scene: Scene) {
    this.scene = scene;
    this.id = info.id;
    this.nick = info.nick;
    this.look = info.look;
    this.ride = info.ride;
    this.player = new PlayerModel(info.look);
    this.car = new CarModel(info.look);
    this.name = createName(info.nick);
    this.speech = new Speech(scene);
    // Nobody knows where they are before the first position arrives.
    this.show(false, false, false);
    scene.add(this.car.root, this.player.root, this.name);
  }

  get root(): Group {
    return this.car.root;
  }

  get audible(): AudibleCar {
    const { vehicle, moves } = this;
    const driving = moves.state[STATE.driving] === 1;
    return { x: vehicle.position.x, z: vehicle.position.z, speed: vehicle.speed, throttle: vehicle.braking ? 0 : 0.5, horn: driving && moves.state[STATE.horn] === 1, voice: choiceOf(this.look, 'carHorn'), running: driving };
  }

  get isSitting(): boolean {
    return !this.inCar && (this.moves.state[STATE.posture] === 1 || this.moves.state[STATE.posture] === 2);
  }

  /** Once for each time that the bell rings. */
  rang(): boolean {
    const { moves: { empty, state: s } } = this, before = this.ringing;
    this.ringing = !empty && s[STATE.driving] !== 1 && s[STATE.horn] === 1;
    return this.ringing && !before;
  }

  get instrument(): Instrument | null {
    const { moves: { empty, state: s } } = this;
    if (empty || this.inCar) return null;
    const { act, item } = readGesture(s[STATE.posture]!, s[STATE.act]!, s[STATE.item]!);
    return act === 'play' && isInstrument(item) ? item : null;
  }

  get song(): number {
    return this.moves.state[STATE.song]!;
  }

  strum(): void {
    this.player.strum();
  }

  change(info: PlayerInfo): void {
    this.ride = info.ride;
    if (JSON.stringify(info.look) !== JSON.stringify(this.look)) {
      this.look = info.look;
      this.player.setLook(info.look);
      this.car.setLook(info.look);
    }
    if (info.nick === this.nick) return;
    this.nick = info.nick;
    disposeLabel(this.name);
    this.name = createName(info.nick);
    this.scene.add(this.name);
  }

  private show(player: boolean, car: boolean, name: boolean): void {
    this.player.root.visible = player;
    this.car.root.visible = car;
    this.name.visible = name;
  }

  move(time: number): void {
    const { moves, vehicle } = this;
    if (moves.empty) return;
    moves.sample(time);
    const s = moves.state;
    vehicle.position.set(s[STATE.carX]!, s[STATE.carY]!, s[STATE.carZ]!);
    vehicle.rotation.set(s[STATE.qx]!, s[STATE.qy]!, s[STATE.qz]!, s[STATE.qw]!);
    vehicle.speed = moves.carSpeed;
    vehicle.steer = s[STATE.steer]!;
    vehicle.braking = s[STATE.braking] === 1;
    vehicle.driven = s[STATE.driving] === 1;
  }

  /** `host` is the car of somebody else where this one is sitting. */
  draw(dt: number, x: number, z: number, host: OwnCar | null, hidden = false): void {
    const { moves, walker, vehicle } = this;
    if (moves.empty) return;
    const s = moves.state;
    const driving = !host && s[STATE.driving] === 1;
    const carrier = host ? host.vehicle : driving ? vehicle : null;
    this.inCar = carrier !== null;
    this.x = carrier ? carrier.position.x : s[STATE.x]!;
    this.z = carrier ? carrier.position.z : s[STATE.z]!;
    this.heading = carrier ? Math.atan2(2 * (carrier.rotation.x * carrier.rotation.z + carrier.rotation.w * carrier.rotation.y), 1 - 2 * (carrier.rotation.x ** 2 + carrier.rotation.y ** 2)) : s[STATE.heading]!;
    this.distance = Math.hypot(this.x - x, this.z - z);
    this.show(this.distance < VISIBLE, Math.hypot(vehicle.position.x - x, vehicle.position.z - z) < VISIBLE, this.distance < NAME_VISIBLE && !hidden);
    if (this.car.root.visible) this.car.update(vehicle, dt);
    const bikeX = s[STATE.bikeX]!, bikeZ = s[STATE.bikeZ]!, parked = s[STATE.bike] === 1 && Math.hypot(bikeX - x, bikeZ - z) < VISIBLE;
    if (parked && !this.bike) this.scene.add((this.bike = new BikeModel()).root);
    if (this.bike) this.bike.root.visible = parked;
    if (parked) this.bike!.park(bikeX, s[STATE.bikeY]!, bikeZ, s[STATE.bikeHeading]!);

    const parent = host ? host.root : driving ? this.car.root : this.scene;
    if (this.player.root.parent !== parent) parent.add(this.player.root);
    let top: number;
    if (carrier) {
      const seats = host ? passengerSeats(host.look) : [];
      const seat = host ? seats[Math.min(this.ride!.seat, seats.length) - 1]! : null;
      if (seat) this.player.ride(seat, dt);
      else this.player.sit(vehicle.steer);
      // The names of those in the same car are stacked.
      top = carrier.position.y + NAME_HEIGHT.car + (host ? this.ride!.seat * 0.3 : 0);
    } else {
      walker.x = this.x;
      walker.y = s[STATE.y]!;
      walker.z = this.z;
      walker.heading = s[STATE.heading]!;
      walker.speed = moves.walkSpeed;
      walker.grounded = s[STATE.air] !== 1;
      const gesture = readGesture(s[STATE.posture]!, s[STATE.act]!, s[STATE.item]!);
      if (this.player.root.visible) this.player.walk(walker, dt, gesture);
      top = walker.y + NAME_HEIGHT.walk - SITTING_DROP[gesture.posture];
    }
    this.name.position.set(this.x, top, this.z);
    this.speech.update(dt, this.x, top + 0.2, this.z, this.name.visible, host ? this.ride!.seat : driving ? 0 : null);
  }

  dispose(): void {
    this.player.root.removeFromParent();
    this.car.root.removeFromParent();
    this.bike?.root.removeFromParent();
    this.player.dispose();
    this.car.dispose();
    this.speech.dispose();
    disposeLabel(this.name);
  }
}
