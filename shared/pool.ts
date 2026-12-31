/*
 * The pool table of the bar: balls, cushions and pockets, and the rules of bola 8.
 * Nothing here knows about the screen. Metres and seconds, with the centre of the
 * table at 0, 0 and its long side along X.
 */
export const TABLE = { halfX: 1.1, halfZ: 0.55, ball: 0.027, pocket: 0.068 } as const;
const R = TABLE.ball;
export const POCKETS = [-1, 0, 1].flatMap((x) => [-1, 1].map((z) => ({ x: x * (TABLE.halfX - 0.01), z: z * (TABLE.halfZ + (x ? -0.01 : 0.012)) })));
/** Speed of the strongest shot. */
export const FASTEST = 4.6;
const ROLL = 0.55;
const DRAG = 0.35;
const CUSHION = 0.78;
const BOUNCE = 0.95;
const STEP = 1 / 240;
/** The cue ball stands here at the start, and after it falls. */
const SPOT = { x: -0.55, z: 0 };

/** The first one is the cue ball. */
export interface Ball { x: number; z: number; vx: number; vz: number; in: boolean }
export interface Shot { dx: number; dz: number; power: number }

export function rack(): Ball[] {
  const balls: Ball[] = [{ ...SPOT, vx: 0, vz: 0, in: true }];
  // The 8 goes in the middle, and the back corners have one of each group.
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 6, 13, 7, 14, 15];
  let at = 0;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) balls[order[at++]!] = { x: 0.5 + row * R * 1.76, z: (i - row / 2) * R * 2.04, vx: 0, vz: 0, in: true };
  }
  return balls;
}

export const isMoving = (balls: readonly Ball[]): boolean => balls.some((b) => b.in && (b.vx !== 0 || b.vz !== 0));

/** What happened in a shot. `hit` is the first ball that the cue ball touched, or 0. */
export interface Outcome { sunk: number[]; hit: number }

/** One small step. */
function advance(balls: Ball[], out: Outcome): void {
  for (const b of balls) {
    if (!b.in) continue;
    const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    if (v === 0) continue;
    const slower = Math.max(0, v - (ROLL + DRAG * v) * STEP) / v;
    b.vx = v < 0.012 ? 0 : b.vx * slower;
    b.vz = v < 0.012 ? 0 : b.vz * slower;
    b.x += b.vx * STEP;
    b.z += b.vz * STEP;
  }
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]!;
    if (!a.in) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]!;
      if (!b.in) continue;
      const dx = b.x - a.x, dz = b.z - a.z, dd = dx * dx + dz * dz;
      if (dd >= 4 * R * R || dd === 0) continue;
      const d = Math.sqrt(dd), nx = dx / d, nz = dz / d, apart = (2 * R - d) / 2;
      a.x -= nx * apart;
      a.z -= nz * apart;
      b.x += nx * apart;
      b.z += nz * apart;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing <= 0) continue;
      const push = (closing * (1 + BOUNCE)) / 2;
      a.vx -= push * nx;
      a.vz -= push * nz;
      b.vx += push * nx;
      b.vz += push * nz;
      if (i === 0 && !out.hit) out.hit = j;
    }
  }
  balls.forEach((b, i) => {
    if (!b.in) return;
    if (POCKETS.some((p) => (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < TABLE.pocket ** 2)) {
      Object.assign(b, { vx: 0, vz: 0, in: false });
      out.sunk.push(i);
      return;
    }
    const mx = TABLE.halfX - R, mz = TABLE.halfZ - R;
    if (Math.abs(b.x) > mx) {
      b.x = Math.sign(b.x) * mx;
      b.vx *= -CUSHION;
    }
    if (Math.abs(b.z) > mz) {
      b.z = Math.sign(b.z) * mz;
      b.vz *= -CUSHION;
    }
  });
}

export function strike(balls: Ball[], { dx, dz, power }: Shot): void {
  const l = Math.sqrt(dx * dx + dz * dz) || 1, v = FASTEST * Math.min(1, Math.max(0.04, power));
  balls[0]!.vx = (dx / l) * v;
  balls[0]!.vz = (dz / l) * v;
}

/** Moves the balls for a while. Whole small steps, so the result does not depend on the frames. */
export class Roll {
  readonly out: Outcome = { sunk: [], hit: 0 };
  private left = 0;
  readonly balls: Ball[];
  constructor(balls: Ball[]) {
    this.balls = balls;
  }

  update(dt: number): boolean {
    this.left += dt;
    while (this.left >= STEP && isMoving(this.balls)) {
      this.left -= STEP;
      advance(this.balls, this.out);
    }
    return isMoving(this.balls);
  }

  /** Until everything stops. Returns the seconds that it took. */
  finish(): number {
    let steps = 0;
    while (isMoving(this.balls) && steps++ < 60 / STEP) advance(this.balls, this.out);
    for (const b of this.balls) b.vx = b.vz = 0;
    return steps * STEP;
  }
}

export type Group = 'low' | 'high';
export const groupOfBall = (n: number): Group | null => (n >= 1 && n <= 7 ? 'low' : n >= 9 ? 'high' : null);
export interface PoolState { balls: Ball[]; turn: 0 | 1; groups: [Group | null, Group | null]; winner: 0 | 1 | null; say: string }

export const newGame = (): PoolState => ({ balls: rack(), turn: 0, groups: [null, null], winner: null, say: '' });
export const leftOf = (s: PoolState, group: Group): number => s.balls.filter((b, i) => b.in && groupOfBall(i) === group).length;

/** The cue ball back on the table, on its spot or beside it. */
function respot(balls: Ball[]): void {
  const cue = balls[0]!;
  for (let k = 0; k < 40; k++) {
    const z = SPOT.z + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * R;
    if (Math.abs(z) > TABLE.halfZ - R || balls.some((b, i) => i > 0 && b.in && (b.x - SPOT.x) ** 2 + (b.z - z) ** 2 < 4.2 * R * R)) continue;
    Object.assign(cue, { x: SPOT.x, z, vx: 0, vz: 0, in: true });
    return;
  }
  Object.assign(cue, { ...SPOT, vx: 0, vz: 0, in: true });
}

/** Plays a whole shot and applies the rules. Returns the seconds that the balls rolled. */
export function play(s: PoolState, shot: Shot): number {
  const me = s.turn, other = (1 - me) as 0 | 1, group = s.groups[me];
  const cleared = group !== null && leftOf(s, group) === 0;
  strike(s.balls, shot);
  const roll = new Roll(s.balls), time = roll.finish();
  const { sunk, hit } = roll.out;
  const lost = sunk.includes(0);
  const wrong = hit === 0 || (group === null ? hit === 8 : cleared ? hit !== 8 : groupOfBall(hit) !== group);
  const foul = lost || wrong;
  if (sunk.includes(8)) {
    s.winner = cleared && !foul ? me : other;
    s.say = s.winner === me ? 'Matou a 8 e ganhou' : 'A 8 caiu fora de hora';
    return time;
  }
  const good = sunk.filter((n) => n !== 0);
  if (!group && good.length && !foul) {
    const mine = groupOfBall(good[0]!)!;
    s.groups[me] = mine;
    s.groups[other] = mine === 'low' ? 'high' : 'low';
  }
  const again = !foul && good.some((n) => groupOfBall(n) === s.groups[me]);
  if (lost) respot(s.balls);
  s.say = lost ? 'A branca caiu: falta' : hit === 0 ? 'Não acertou nenhuma: falta' : wrong ? 'Acertou a bola errada: falta' : again ? 'Matou e continua' : '';
  if (!again) s.turn = other;
  return time;
}

/** A shot of somebody who plays at the bar every night, but not that well. */
export function botShot(s: PoolState, random: () => number): Shot {
  const cue = s.balls[0]!, group = s.groups[s.turn];
  const wanted = s.balls.flatMap((b, i) => (i > 0 && b.in && (group === null ? i !== 8 : leftOf(s, group) ? groupOfBall(i) === group : i === 8) ? [i] : []));
  const clear = (ax: number, az: number, bx: number, bz: number, except: number): boolean => s.balls.every((b, i) => {
    if (i === 0 || i === except || !b.in) return true;
    const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((b.x - ax) * dx + (b.z - az) * dz) / (dx * dx + dz * dz || 1)));
    return (ax + dx * t - b.x) ** 2 + (az + dz * t - b.z) ** 2 > 4 * R * R;
  });
  let best: Shot | null = null, most = 0.25;
  for (const i of wanted) {
    const b = s.balls[i]!;
    for (const p of POCKETS) {
      const bx = p.x - b.x, bz = p.z - b.z, bd = Math.sqrt(bx * bx + bz * bz) || 1;
      // Where the cue ball has to be when it touches this one.
      const gx = b.x - (bx / bd) * 2 * R, gz = b.z - (bz / bd) * 2 * R;
      const dx = gx - cue.x, dz = gz - cue.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
      const straight = (dx * bx + dz * bz) / (d * bd);
      const score = straight / (1 + 0.5 * (d + bd));
      if (score <= most || !clear(cue.x, cue.z, gx, gz, i) || !clear(b.x, b.z, p.x, p.z, i)) continue;
      most = score;
      best = { dx: dx / d, dz: dz / d, power: Math.min(0.9, 0.26 + 0.17 * (d + bd) / straight) };
    }
  }
  if (!best) {
    const b = s.balls[wanted[Math.floor(random() * wanted.length)] ?? 8]!, dx = b.x - cue.x, dz = b.z - cue.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
    best = { dx: dx / d, dz: dz / d, power: 0.35 + random() * 0.4 };
  }
  const off = (random() + random() - 1) * 0.022;
  return { dx: best.dx - best.dz * off, dz: best.dz + best.dx * off, power: best.power };
}
