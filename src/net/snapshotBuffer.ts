import { STATE, STATE_LENGTH } from '../../shared/protocol.ts';
import type { NetState } from '../../shared/protocol.ts';

/** Others are drawn this far in the past, in milliseconds, so there is almost always a next position to move towards. */
export const DELAY = 150;
/** A longer jump than this is a teleport. */
const JUMP = 15;
/** Beyond this time without news, the last movement is not stretched until the next one. */
const LONGEST_GAP = 300;
const KEEP = 12;
const TURN = Math.PI * 2;

interface Snapshot { time: number; state: NetState }

/** Movement between the positions that arrive from the network. Has no clock of its own. */
export class SnapshotBuffer {
  /** Interpolated state. Reused. */
  readonly state: NetState = Array<number>(STATE_LENGTH).fill(0);
  /** Speeds in m/s: of the person, and of the car, negative in reverse. */
  walkSpeed = 0;
  carSpeed = 0;
  private readonly list: Snapshot[] = [];

  get empty(): boolean {
    return this.list.length === 0;
  }

  push(time: number, state: NetState): void {
    const last = this.list.at(-1);
    if (last && time <= last.time) return;
    // Nothing is sent while standing still. The movement starts now, not at the last message.
    if (last && time - last.time > LONGEST_GAP) this.list.push({ time: time - 1000 / 15, state: last.state });
    this.list.push({ time, state });
    if (this.list.length > KEEP) this.list.splice(0, this.list.length - KEEP);
  }

  /** `time` is in the clock of the server. */
  sample(time: number): void {
    const { list, state } = this;
    if (!list.length) return;
    let i = list.length - 1;
    while (i > 0 && list[i]!.time > time) i--;
    const a = list[i]!, b = list[i + 1];
    if (!b || time <= a.time) {
      copy(a.state, state);
      this.walkSpeed = this.carSpeed = 0;
      return;
    }
    const t = (time - a.time) / (b.time - a.time);
    const seconds = (b.time - a.time) / 1000;
    const p = a.state, q = b.state;
    copy(t < 0.5 ? p : q, state);

    const walked = Math.hypot(q[STATE.x]! - p[STATE.x]!, q[STATE.z]! - p[STATE.z]!);
    const onFoot = !p[STATE.driving] && !q[STATE.driving] && walked < JUMP;
    if (onFoot) {
      for (const k of [STATE.x, STATE.y, STATE.z]) state[k] = p[k]! + (q[k]! - p[k]!) * t;
      let turn = (q[STATE.heading]! - p[STATE.heading]!) % TURN;
      if (turn > Math.PI) turn -= TURN;
      if (turn < -Math.PI) turn += TURN;
      state[STATE.heading] = p[STATE.heading]! + turn * t;
    }
    this.walkSpeed = onFoot ? walked / seconds : 0;

    const dx = q[STATE.carX]! - p[STATE.carX]!, dz = q[STATE.carZ]! - p[STATE.carZ]!;
    const driven = Math.hypot(dx, dz);
    if (driven >= JUMP) {
      this.carSpeed = 0;
      return;
    }
    for (const k of [STATE.carX, STATE.carY, STATE.carZ, STATE.steer]) state[k] = p[k]! + (q[k]! - p[k]!) * t;
    const turns = [STATE.qx, STATE.qy, STATE.qz, STATE.qw] as const;
    // Of the two ways around, the short one.
    const sign = turns.reduce((sum, k) => sum + p[k]! * q[k]!, 0) < 0 ? -1 : 1;
    let length = 0;
    for (const k of turns) {
      state[k] = p[k]! + (q[k]! * sign - p[k]!) * t;
      length += state[k]! ** 2;
    }
    for (const k of turns) state[k] = state[k]! / Math.sqrt(length);
    // Forward is -Z of the car.
    const [x, y, z, w] = turns.map((k) => state[k]!) as [number, number, number, number];
    const ahead = -2 * (x * z + w * y) * dx - (1 - 2 * (x * x + y * y)) * dz;
    this.carSpeed = (driven / seconds) * (ahead < 0 ? -1 : 1);
  }
}

function copy(from: NetState, to: NetState): void {
  for (let i = 0; i < STATE_LENGTH; i++) to[i] = from[i]!;
}
