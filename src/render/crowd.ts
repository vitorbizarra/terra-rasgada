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
/** Whoever plays and walks takes them along, in pairs, for some time and not too far from them. */
const FOLLOW = { most: 10, first: 2.2, row: 1.25, side: 0.65, time: 240, lost: 30, speed: 6, back: 1.7 };
/** Metres between the points that are kept of a way, and how many are kept of the one of a leader. */
const TRAIL = { step: 0.5, points: 40 };

/** Somebody who plays on foot, here or in another computer. */
export interface Leader { id: number; x: number; z: number; speed: number }
type Point = { x: number; z: number };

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
  /** While out of the usual way: who is followed, or null on the way back. */
  away: { leader: number | null; row: number; time: number; at: Point; crumbs: Point[] } | null;
}

/** Draws the people of src/world/cast.ts. */
export class Crowd {
  private readonly actors: Actor[];
  private readonly scene: Scene;
  /** Height of the ground as it is drawn. */
  private readonly level: (x: number, z: number) => number;
  private readonly trails = new Map<number, Point[]>();

  constructor(scene: Scene, roles: readonly Role[], level: (x: number, z: number) => number) {
    this.scene = scene;
    this.level = level;
    this.actors = roles.map((role) => ({
      role, model: null, speech: null, present: false, distance: Infinity, lag: 0, talk: 0, listened: 0, answer: 'wave' as const, answering: 0, away: null, said: Math.floor(Math.random() * 5),
      pace: { x: 0, y: 0, z: 0, heading: 0, speed: 0 }, walk: { x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true },
    }));
  }

  /** `time` is the clock of the server in seconds. `music` when the player plays. `rained` is how much it has rained so far. */
  update(dt: number, time: number, period: Period, me: { x: number; z: number }, music: boolean, isTaken: (at: { x: number; z: number }) => boolean, rain = 0, rained = 0, leaders: readonly Leader[] = []): void {
    let made = false;
    this.leave(leaders);
    for (const a of this.actors) {
      const { role, pace, walk } = a;
      const listening = role.walks === true && music && a.present && !a.away && a.distance < LISTEN && a.listened < LONGEST_STOP;
      a.listened = music ? a.listened + (listening ? dt : 0) : 0;
      a.talk = Math.max(0, a.talk - dt);
      a.answering = Math.max(0, a.answering - dt);
      const runs = role.walks === true && !role.umbrella, stopped = role.walks === true && !a.away && (listening || a.talk > 0 || a.answering > 0);
      // Late people walk a little faster, until they are where everybody else sees them.
      a.lag = stopped || a.away ? a.lag + dt : Math.max(0, a.lag - dt * 0.4);
      a.present = role.at(time - a.lag + (runs ? rained * RUSH : 0), period, pace);
      // Whoever has the chair keeps it.
      if (a.present && role.perch && !a.model && isTaken(role.perch)) a.present = false;
      if (role.walks && a.model) this.follow(a, dt, leaders);
      const here = a.away?.at ?? pace;
      a.distance = Math.hypot(here.x - me.x, here.z - me.z);
      const wanted = (a.present || a.away !== null) && a.distance < (a.model ? RANGE.far : RANGE.near);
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
      if (a.away) {
        this.move(a, dt);
        a.model.walk(walk, dt, this.gestureOf(a, false, time, rain));
        a.speech!.update(dt, walk.x, walk.y + 2.1, walk.z, true);
        continue;
      }
      walk.x = pace.x;
      walk.y = role.street ? this.level(pace.x, pace.z) : pace.y;
      walk.z = pace.z;
      const facing = stopped || ((a.talk > 0 || a.answering > 0) && !role.perch && pace.speed === 0), to = facing ? Math.atan2(-(me.x - pace.x), -(me.z - pace.z)) : pace.heading;
      walk.heading += Math.atan2(Math.sin(to - walk.heading), Math.cos(to - walk.heading)) * Math.min(1, dt * 8);
      if (role.perch) walk.heading = pace.heading;
      walk.speed = stopped ? 0 : pace.speed * ((a.lag > 0 ? 1.4 : 1) + (runs ? rain * RUSH : 0));
      a.model.walk(walk, dt, this.gestureOf(a, listening, time, rain));
      a.speech!.update(dt, pace.x, walk.y + (role.perch ? 1.9 : 2.1), pace.z, true);
    }
  }

  /** Keeps where each leader has been. */
  private leave(leaders: readonly Leader[]): void {
    for (const id of this.trails.keys()) if (!leaders.some((l) => l.id === id)) this.trails.delete(id);
    for (const { id, x, z } of leaders) {
      const trail = this.trails.get(id), last = trail?.[0];
      if (!trail || !last || Math.hypot(last.x - x, last.z - z) > 8) this.trails.set(id, [{ x, z }]);
      else if (Math.hypot(last.x - x, last.z - z) > TRAIL.step) {
        trail.unshift({ x, z });
        trail.length = Math.min(trail.length, TRAIL.points);
      }
    }
  }

  /** Joins a leader, or lets go of one. */
  private follow(a: Actor, dt: number, leaders: readonly Leader[]): void {
    const { away, pace } = a;
    if (away) {
      away.time += dt;
      const leader = leaders.find((l) => l.id === away.leader);
      if (!leader || away.time > FOLLOW.time || Math.hypot(leader.x - away.at.x, leader.z - away.at.z) > FOLLOW.lost) away.leader = null;
      return;
    }
    if (!a.present || a.talk > 0) return;
    for (const { id, x, z, speed } of leaders) {
      if (speed < 0.6 || Math.hypot(x - pace.x, z - pace.z) > LISTEN) continue;
      const taken = this.actors.filter((o) => o.away?.leader === id).map((o) => o.away!.row);
      if (taken.length >= FOLLOW.most) continue;
      let row = 0;
      while (taken.includes(row)) row++;
      a.away = { leader: id, row, time: 0, at: { x: a.walk.x, z: a.walk.z }, crumbs: [{ x: a.walk.x, z: a.walk.z }] };
      return;
    }
  }

  /** Behind the leader, or back by the same way, which is known to be free. */
  private move(a: Actor, dt: number): void {
    const { walk, pace } = a, away = a.away!, { at, crumbs } = away, trail = away.leader === null ? undefined : this.trails.get(away.leader);
    let to: Point, most: number = FOLLOW.back;
    if (trail) {
      const pair = Math.floor(away.row / 2), behind = (FOLLOW.first + pair * FOLLOW.row) / TRAIL.step, i = Math.min(trail.length - 1, Math.round(behind));
      const p = trail[i]!, q = trail[Math.max(0, i - 2)]!, far = Math.hypot(q.x - p.x, q.z - p.z), side = (away.row % 2 ? 1 : -1) * FOLLOW.side;
      to = far > 0.1 ? { x: p.x - ((q.z - p.z) / far) * side, z: p.z + ((q.x - p.x) / far) * side } : p;
      most = FOLLOW.speed;
    } else {
      while (crumbs.length && Math.hypot(crumbs.at(-1)!.x - at.x, crumbs.at(-1)!.z - at.z) < 0.4) crumbs.pop();
      to = crumbs.at(-1) ?? pace;
    }
    const dx = to.x - at.x, dz = to.z - at.z, far = Math.hypot(dx, dz);
    if (!trail && !crumbs.length && far < 0.3) {
      a.away = null;
      return;
    }
    // Slower when close, so that nobody trembles behind somebody who stops.
    const speed = far < 0.12 ? 0 : Math.min(most, trail ? far * 2.2 : most), step = Math.min(far, speed * dt);
    if (far > 0) {
      at.x += (dx / far) * step;
      at.z += (dz / far) * step;
    }
    const last = crumbs.at(-1);
    if (trail && (!last || Math.hypot(last.x - at.x, last.z - at.z) > 1)) crumbs.push({ ...at });
    if (speed > 0.3) {
      const heading = Math.atan2(-dx, -dz);
      walk.heading += Math.atan2(Math.sin(heading - walk.heading), Math.cos(heading - walk.heading)) * Math.min(1, dt * 7);
    }
    Object.assign(walk, { x: at.x, y: this.level(at.x, at.z), z: at.z, speed });
  }

  /** How many go behind somebody. */
  followers(id: number): number {
    return this.actors.filter((a) => a.away?.leader === id).length;
  }

  /** Somebody who sells calls out loud. */
  shout(line: string): void {
    this.seen.find((a) => a.role.lines[0] === line)?.speech!.say(line);
  }

  private gestureOf({ role, talk, answer, answering, away }: Actor, listening: boolean, time: number, rain: number): Gesture {
    if (rain > 0.12 && role.umbrella) return { ...role.gesture, item: role.umbrella };
    if (away?.leader != null) return { ...role.gesture, act: role.id % 3 === 0 ? 'dance' : role.id % 3 === 1 ? 'clap' : 'samba' };
    if (answering > 0 && !role.music) return { ...role.gesture, act: answer };
    if (listening) return { ...role.gesture, act: role.id % 3 === 0 ? 'dance' : 'clap' };
    if (role.perch && role.gesture.item !== 'none' && Math.sin(time * 0.5 + role.id * 1.7) > 0.93) return { ...role.gesture, act: 'use' };
    return talk > 5 && !role.music ? { ...role.gesture, act: 'wave' } : role.gesture;
  }

  private remove(a: Actor): void {
    if (a.away) {
      a.away = null;
      a.lag = 0;
    }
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
    return this.seen.filter((a) => a.distance < reach && a.talk <= 0).sort((a, b) => a.distance - b.distance).map(({ role, walk }) => ({ id: role.id, x: walk.x, y: walk.y, z: walk.z }));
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
