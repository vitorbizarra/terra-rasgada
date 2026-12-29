import { CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial } from 'three';
import type { Scene } from 'three';
import { STATE } from '../../shared/protocol.ts';
import type { PlayerInfo, ServerMessage } from '../../shared/protocol.ts';
import { CarModel, createCarState } from '../render/carModel.ts';
import { PlayerModel } from '../render/playerModel.ts';
import type { WalkState } from '../render/playerModel.ts';
import { DELAY, SnapshotBuffer } from './snapshotBuffer.ts';

const VISIBLE = 260;
const NAME_VISIBLE = 70;
/** Height of the name above the feet, on foot and in the car. */
const NAME_HEIGHT = { walk: 2.2, car: 1.75 };

export interface OtherPlayer { nick: string; distance: number }

/** The other people in the city. They are only drawn: nobody can block or push anybody. */
export class RemotePlayers {
  private readonly others = new Map<number, Remote>();
  private self = 0;
  /** Clock of the server minus the local one. */
  private offset = 0;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  get count(): number {
    return this.others.size;
  }

  receive(message: ServerMessage, now: number): void {
    if (message.t === 'welcome') {
      this.clear();
      this.self = message.id;
      this.offset = message.time - now;
      for (const p of message.players) this.put(p, now);
    } else if (message.t === 'player') {
      if (message.p.id !== this.self) this.put(message.p, now);
    } else if (message.t === 'leave') {
      this.others.get(message.id)?.dispose();
      this.others.delete(message.id);
    } else if (message.t === 'states') {
      const offset = message.time - now;
      // The fastest message is the best measure. The slow return follows clocks that drift.
      this.offset = Math.max(this.offset - 0.05, offset);
      for (const [id, state] of message.s) this.others.get(id)?.moves.push(message.time, state);
    }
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

  update(now: number, dt: number, x: number, z: number): void {
    for (const other of this.others.values()) other.update(now + this.offset - DELAY, dt, x, z);
  }

  /** Closest first. */
  list(): OtherPlayer[] {
    return [...this.others.values()].map(({ nick, distance }) => ({ nick, distance })).sort((a, b) => a.distance - b.distance);
  }

  clear(): void {
    for (const other of this.others.values()) other.dispose();
    this.others.clear();
  }
}

class Remote {
  nick: string;
  distance = Infinity;
  readonly moves = new SnapshotBuffer();
  private readonly player: PlayerModel;
  private readonly car: CarModel;
  private name: Sprite;
  private readonly walker: WalkState = { x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true };
  private readonly vehicle = createCarState();
  private readonly scene: Scene;

  constructor(info: PlayerInfo, scene: Scene) {
    this.scene = scene;
    this.nick = info.nick;
    this.player = new PlayerModel(info.look);
    this.car = new CarModel(info.look);
    this.name = createName(info.nick);
    // Nobody knows where they are before the first position arrives.
    this.show(false, false, false);
    scene.add(this.car.root, this.player.root, this.name);
  }

  change(info: PlayerInfo): void {
    this.player.setLook(info.look);
    this.car.setLook(info.look);
    if (info.nick === this.nick) return;
    this.nick = info.nick;
    disposeName(this.name);
    this.name = createName(info.nick);
    this.scene.add(this.name);
  }

  private show(player: boolean, car: boolean, name: boolean): void {
    this.player.root.visible = player;
    this.car.root.visible = car;
    this.name.visible = name;
  }

  update(time: number, dt: number, x: number, z: number): void {
    const { moves, walker, vehicle } = this;
    if (moves.empty) return;
    moves.sample(time);
    const s = moves.state;
    const driving = s[STATE.driving] === 1;
    vehicle.position.set(s[STATE.carX]!, s[STATE.carY]!, s[STATE.carZ]!);
    vehicle.rotation.set(s[STATE.qx]!, s[STATE.qy]!, s[STATE.qz]!, s[STATE.qw]!);
    vehicle.speed = moves.carSpeed;
    vehicle.steer = s[STATE.steer]!;
    vehicle.braking = s[STATE.braking] === 1;

    const px = driving ? vehicle.position.x : s[STATE.x]!, pz = driving ? vehicle.position.z : s[STATE.z]!;
    this.distance = Math.hypot(px - x, pz - z);
    this.show(this.distance < VISIBLE, Math.hypot(vehicle.position.x - x, vehicle.position.z - z) < VISIBLE, this.distance < NAME_VISIBLE);
    if (this.car.root.visible) this.car.update(vehicle, dt);
    const parent = driving ? this.car.root : this.scene;
    if (this.player.root.parent !== parent) parent.add(this.player.root);
    if (driving) {
      this.player.sit(vehicle.steer);
      this.name.position.set(px, vehicle.position.y + NAME_HEIGHT.car - 0.4, pz);
      return;
    }
    walker.x = px;
    walker.y = s[STATE.y]!;
    walker.z = pz;
    walker.heading = s[STATE.heading]!;
    walker.speed = moves.walkSpeed;
    walker.grounded = s[STATE.air] !== 1;
    if (this.player.root.visible) this.player.walk(walker, dt);
    this.name.position.set(px, walker.y + NAME_HEIGHT.walk, pz);
  }

  dispose(): void {
    this.player.root.removeFromParent();
    this.car.root.removeFromParent();
    this.player.dispose();
    this.car.dispose();
    disposeName(this.name);
  }
}

const FONT = 'bold 44px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';

function createName(nick: string): Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  g.font = FONT;
  canvas.width = Math.ceil(g.measureText(nick).width) + 40;
  canvas.height = 64;
  g.font = FONT;
  g.fillStyle = 'rgb(51 25 15 / 0.72)';
  g.beginPath();
  g.roundRect(0, 0, canvas.width, canvas.height, 12);
  g.fill();
  g.fillStyle = '#fbf1e0';
  g.textBaseline = 'middle';
  g.fillText(nick, 20, 34);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  const height = 0.26;
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  return sprite;
}

function disposeName(name: Sprite): void {
  name.removeFromParent();
  name.material.map?.dispose();
  name.material.dispose();
}
