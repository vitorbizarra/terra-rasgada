import type { Scene } from 'three';
import { isInstrument } from '../../shared/samba.ts';
import type { Instrument } from '../../shared/samba.ts';
import type { Emote, Gesture } from '../../shared/things.ts';
import type { Musician } from '../audio/band.ts';
import type { Period } from '../core/dayCycle.ts';
import { RUSH } from '../world/cast.ts';
import type { Role } from '../world/cast.ts';
import type { Pace } from '../world/walkways.ts';
import { PlayerModel } from './playerModel.ts';
import type { WalkState } from './playerModel.ts';
import { Speech } from './speech.ts';

/** Metres from the player where people appear and go away. The margin keeps them from flickering. */
const RANGE = { near: 70, far: 85 };
/** Whoever walks stops this close to somebody who plays. */
const LISTEN = 7;
const LONGEST_STOP = 25;

interface Actor {
  role: Role;
  model: PlayerModel | null;
  speech: Speech | null;
  readonly pace: Pace;
  readonly walk: WalkState;
  present: boolean;
  distance: number;
  /** Seconds behind the clock, after stopping. */
  lag: number;
  /** Seconds that are left of a talk. */
  talk: number;
  listened: number;
  said: number;
  /** What they answer to a gesture of the player, and for how long. */
  answer: 'wave' | 'clap';
  answering: number;
}

/** Draws the people of src/world/cast.ts. */
export class Crowd {
  private readonly actors: Actor[];
  private readonly scene: Scene;

  constructor(scene: Scene, roles: readonly Role[]) {
    this.scene = scene;
    this.actors = roles.map((role) => ({
      role, model: null, speech: null, present: false, distance: Infinity, lag: 0, talk: 0, listened: 0, answer: 'wave' as const, answering: 0, said: Math.floor(Math.random() * 5),
      pace: { x: 0, y: 0, z: 0, heading: 0, speed: 0 }, walk: { x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true },
    }));
  }

  /** `time` is the clock of the server in seconds. `music` when the player plays. `rained` is how much it has rained so far. */
  update(dt: number, time: number, period: Period, me: { x: number; z: number }, music: boolean, isTaken: (at: { x: number; z: number }) => boolean, rain = 0, rained = 0): void {
    let made = false;
    for (const a of this.actors) {
      const { role, pace, walk } = a;
      const listening = role.walks === true && music && a.present && a.distance < LISTEN && a.listened < LONGEST_STOP;
      a.listened = music ? a.listened + (listening ? dt : 0) : 0;
      a.talk = Math.max(0, a.talk - dt);
      a.answering = Math.max(0, a.answering - dt);
      const runs = role.walks === true && !role.umbrella, stopped = role.walks === true && (listening || a.talk > 0 || a.answering > 0);
      // Late people walk a little faster, until they are where everybody else sees them.
      a.lag = stopped ? a.lag + dt : Math.max(0, a.lag - dt * 0.4);
      a.present = role.at(time - a.lag + (runs ? rained * RUSH : 0), period, pace);
      // Whoever has the chair keeps it.
      if (a.present && role.perch && !a.model && isTaken(role.perch)) a.present = false;
      a.distance = Math.hypot(pace.x - me.x, pace.z - me.z);
      const wanted = a.present && a.distance < (a.model ? RANGE.far : RANGE.near);
      if (!wanted) {
        this.remove(a);
        continue;
      }
      // One in each frame, because each body takes some time to make.
      if (!a.model) {
        if (made) continue;
        made = true;
        a.model = new PlayerModel(role.look);
        a.speech = new Speech(this.scene);
        this.scene.add(a.model.root);
      }
      walk.x = pace.x;
      walk.y = pace.y;
      walk.z = pace.z;
      const facing = stopped || ((a.talk > 0 || a.answering > 0) && !role.perch), to = facing ? Math.atan2(-(me.x - pace.x), -(me.z - pace.z)) : pace.heading;
      walk.heading += Math.atan2(Math.sin(to - walk.heading), Math.cos(to - walk.heading)) * Math.min(1, dt * 8);
      if (role.perch) walk.heading = pace.heading;
      walk.speed = stopped ? 0 : pace.speed * ((a.lag > 0 ? 1.4 : 1) + (runs ? rain * RUSH : 0));
      a.model.walk(walk, dt, this.gestureOf(a, listening, time, rain));
      a.speech!.update(dt, pace.x, pace.y + (role.perch ? 1.9 : 2.1), pace.z, true);
    }
  }

  private gestureOf({ role, talk, answer, answering }: Actor, listening: boolean, time: number, rain: number): Gesture {
    if (rain > 0.12 && role.umbrella) return { ...role.gesture, item: role.umbrella };
    if (answering > 0 && !role.music) return { ...role.gesture, act: answer };
    if (listening) return { ...role.gesture, act: role.id % 3 === 0 ? 'dance' : 'clap' };
    if (role.perch && role.gesture.item !== 'none' && Math.sin(time * 0.5 + role.id * 1.7) > 0.93) return { ...role.gesture, act: 'use' };
    return talk > 5 && !role.music ? { ...role.gesture, act: 'wave' } : role.gesture;
  }

  private remove(a: Actor): void {
    if (!a.model) return;
    a.model.root.removeFromParent();
    a.model.dispose();
    a.speech!.dispose();
    a.model = a.speech = null;
  }

  private get seen(): Actor[] {
    return this.actors.filter((a) => a.model !== null);
  }

  /** Somebody to talk to, closest first. */
  near(reach: number): { id: number; x: number; y: number; z: number }[] {
    return this.seen.filter((a) => a.distance < reach && a.talk <= 0).sort((a, b) => a.distance - b.distance).map(({ role, pace }) => ({ id: role.id, x: pace.x, y: pace.y, z: pace.z }));
  }

  talkTo(id: number): void {
    const a = this.actors.find((o) => o.role.id === id);
    if (!a?.speech) return;
    a.talk = 6;
    a.speech.say(a.role.lines[a.said++ % a.role.lines.length]!);
  }

  /** People nearby answer a gesture: they wave back, or clap. */
  react(emote: Emote): void {
    const wave = emote === 'wave' || emote === 'kiss';
    if (!wave && emote !== 'samba' && emote !== 'dance' && emote !== 'cheer') return;
    const close = this.seen.filter((a) => a.distance < (wave ? 8 : 6) && !a.role.music).sort((a, b) => a.distance - b.distance);
    for (const a of close.slice(0, wave ? 2 : 4)) {
      a.answer = wave ? 'wave' : 'clap';
      a.answering = wave ? 2.4 : 4;
    }
  }

  /** How many are close enough to hear and to give something. */
  listeners(): number {
    return this.seen.filter((a) => a.distance < 12 && !a.role.music).length;
  }

  musicians(): (Musician & { distance: number })[] {
    return this.seen.flatMap(({ role, distance }) => (role.music ? [{ id: role.id, ...role.music, distance }] : []));
  }

  private find(id: number): Actor | undefined {
    return this.actors.find((a) => a.role.id === id && a.model);
  }

  whereIs(id: number): { x: number; z: number } | null {
    return this.find(id)?.pace ?? null;
  }

  instrumentOf(id: number): Instrument | null {
    const item = this.find(id)?.role.gesture.item;
    return item && isInstrument(item) ? item : null;
  }

  strum(id: number): void {
    this.find(id)?.model!.strum();
  }

  isSeated(x: number, z: number): boolean {
    return this.actors.some((a) => a.present && a.role.perch && Math.hypot(a.role.perch.x - x, a.role.perch.z - z) < 0.3);
  }
}
