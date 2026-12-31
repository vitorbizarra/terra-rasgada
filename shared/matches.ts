import { PLAYERS, botPlay, deal, mustPass, pass, put } from './domino.ts';
import type { DominoState, End, Tile } from './domino.ts';
import { botShot, newGame, play } from './pool.ts';
import type { Group, PoolState, Shot } from './pool.ts';

/*
 * The games that people play together. The server runs them, and whoever plays without a
 * connection runs the same code alone. Only the positions come from the players.
 * All the times are in milliseconds, in the clock of the server.
 */
export const MATCH_KINDS = ['race', 'tag', 'hide', 'pool', 'domino'] as const;
export type MatchKind = (typeof MATCH_KINDS)[number];
/** People in a match, and how many places or courses each kind has. */
export const MATCH_LIMITS: Record<MatchKind, { least: number; most: number; variants: number }> = {
  race: { least: 1, most: 8, variants: 6 }, tag: { least: 2, most: 12, variants: 1 }, hide: { least: 2, most: 12, variants: 1 }, pool: { least: 1, most: 2, variants: 5 }, domino: { least: 1, most: PLAYERS, variants: 32 },
};
export const TIMES = {
  /** From the start of a match to its first movement. */
  countdown: 5000, race: 240_000, lastLap: 45_000, tag: 120_000, hiding: 25_000, seeking: 120_000,
  /** After a new catcher, nobody can be caught for a while. */
  immune: 3000,
  shot: 45_000, tile: 25_000, think: 1600, over: 9000, waiting: 180_000,
} as const;
/** How far an arm reaches, with room for the delay of the network. */
export const TOUCH = 3.2;
const SHORTEST_RACE = 8000;

/** Somebody in a match. A bot has a negative number. */
export interface Person { id: number; name: string }
export type Balls = ([x: number, z: number] | null)[];
/** What everybody knows about a match. */
export interface Match {
  id: number;
  kind: MatchKind;
  variant: number;
  phase: 'open' | 'on' | 'over';
  people: Person[];
  start: number;
  end: number;
  /** race: when each one arrived, from the start. tag: how long each one was the catcher. */
  times?: Record<number, number>;
  /** tag and hide: who catches, and since when. */
  it?: number;
  since?: number;
  /** hide: those that were found. */
  found?: number[];
  pool?: { balls: Balls; turn: 0 | 1; groups: [Group | null, Group | null]; say: string; ready: number; shot: (Shot & { n: number; at: number; before: Balls }) | null };
  domino?: { line: Tile[]; counts: number[]; turn: number; until: number; blocked: boolean; /** Only at the end. */ hands: Tile[][] | null };
  /** Numbers of the winners, at the end. */
  winners?: number[];
}
export type MatchAction = { k: 'touch'; id: number } | { k: 'done' } | ({ k: 'shot' } & Shot) | { k: 'tile'; index: number; end: End };
export type MatchMessage = { t: 'match'; m: Match } | { t: 'unmatch'; id: number } | { t: 'hand'; match: number; tiles: Tile[] };

export interface MatchHost {
  /** On foot, or null. */
  where(id: number): { x: number; z: number } | null;
  nick(id: number): string;
  tell(id: number, message: MatchMessage): void;
  all(message: MatchMessage): void;
}

const BOTS = ['Seu Zé', 'Dona Cida', 'Tonhão'];
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const whole = (v: unknown): v is number => Number.isSafeInteger(v);
export const isMatchKind = (v: unknown): v is MatchKind => MATCH_KINDS.includes(v as MatchKind);
export const isVariant = (kind: MatchKind, v: unknown): v is number => whole(v) && v >= 0 && v < MATCH_LIMITS[kind].variants;

/** What came from the network, or null when it makes no sense. */
export function readAction(value: unknown): MatchAction | null {
  const a = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  switch (a['k']) {
    case 'done': return { k: 'done' };
    case 'touch': return whole(a['id']) ? { k: 'touch', id: a['id'] } : null;
    case 'shot': {
      const { dx, dz, power } = a;
      return finite(dx) && finite(dz) && finite(power) && Math.abs(dx) <= 2 && Math.abs(dz) <= 2 && dx * dx + dz * dz > 0.01 ? { k: 'shot', dx, dz, power: Math.min(1, Math.max(0, power)) } : null;
    }
    case 'tile': return whole(a['index']) && a['index'] >= 0 && (a['end'] === 'left' || a['end'] === 'right') ? { k: 'tile', index: a['index'], end: a['end'] } : null;
    default: return null;
  }
}

interface Running extends Match { opened: number; table?: PoolState; tiles?: DominoState; next: number; shots: number }

const round = (n: number): number => Math.round(n * 1e4) / 1e4;
const readBalls = (s: PoolState): Balls => s.balls.map((b) => (b.in ? [round(b.x), round(b.z)] : null));

export class Matches {
  private readonly all = new Map<number, Running>();
  private nextId = 1;
  private readonly host: MatchHost;
  private readonly random: () => number;

  constructor(host: MatchHost, random: () => number = Math.random) {
    this.host = host;
    this.random = random;
  }

  /** For somebody who has just arrived, or came back. */
  introduce(id: number): void {
    for (const m of this.all.values()) {
      this.host.tell(id, { t: 'match', m: publicMatch(m) });
      this.showHand(m, id);
    }
  }

  private of(id: number): Running | undefined {
    return [...this.all.values()].find((m) => m.people.some((p) => p.id === id));
  }

  private tell(m: Running): void {
    this.host.all({ t: 'match', m: publicMatch(m) });
  }

  private showHand(m: Running, id: number): void {
    const at = m.people.findIndex((p) => p.id === id);
    if (m.tiles && at >= 0) this.host.tell(id, { t: 'hand', match: m.id, tiles: m.tiles.hands[at]! });
  }

  /** Joins a match of this kind that waits for people, or starts to wait for others. */
  join(id: number, kind: MatchKind, variant: number, now: number): void {
    const busy = this.of(id);
    if (busy && busy.phase !== 'over') return;
    if (busy) this.leave(id, now);
    const person = { id, name: this.host.nick(id) };
    const same = [...this.all.values()].filter((m) => m.kind === kind && m.variant === variant);
    const open = same.find((m) => m.phase === 'open' && m.people.length < MATCH_LIMITS[kind].most);
    if (open) {
      open.people.push(person);
      if ((kind === 'pool' || kind === 'domino') && open.people.length === MATCH_LIMITS[kind].most) this.start(open, now);
      else this.tell(open);
      return;
    }
    // One game at each table.
    if ((kind === 'pool' || kind === 'domino') && same.some((m) => m.phase === 'on')) return;
    const m: Running = { id: this.nextId++, kind, variant, phase: 'open', people: [person], start: 0, end: 0, opened: now, next: 0, shots: 0 };
    this.all.set(m.id, m);
    this.tell(m);
  }

  begin(id: number, now: number): void {
    const m = this.of(id);
    if (m?.phase === 'open' && m.people.length >= MATCH_LIMITS[m.kind].least) this.start(m, now);
  }

  private start(m: Running, now: number): void {
    m.phase = 'on';
    m.start = now;
    if (m.kind === 'race') {
      m.start = now + TIMES.countdown;
      m.end = m.start + TIMES.race;
      m.times = {};
    } else if (m.kind === 'tag') {
      m.start = now + TIMES.countdown;
      m.end = m.start + TIMES.tag;
      m.times = Object.fromEntries(m.people.map((p) => [p.id, 0]));
      m.it = this.anyone(m);
      m.since = m.start;
    } else if (m.kind === 'hide') {
      m.start = now + TIMES.hiding;
      m.end = m.start + TIMES.seeking;
      m.it = this.anyone(m);
      m.found = [];
    } else {
      for (let i = 0; m.people.length < MATCH_LIMITS[m.kind].most; i++) m.people.push({ id: -1 - i, name: BOTS[i]! });
      if (m.kind === 'pool') m.table = newGame();
      else m.tiles = deal(this.random);
      m.next = now;
      this.wait(m, now);
    }
    this.tell(m);
    for (const p of m.people) if (p.id > 0) this.showHand(m, p.id);
  }

  private anyone(m: Match): number {
    return m.people[Math.floor(this.random() * m.people.length)]!.id;
  }

  /** Plans when the next one has to play. `next` is when the table is ready. */
  private wait(m: Running, ready: number): void {
    m.next = ready;
    const bot = m.people[(m.table ?? m.tiles)!.turn]!.id < 0;
    m.end = ready + (bot ? TIMES.think : m.table ? TIMES.shot : m.tiles && mustPass(m.tiles) ? TIMES.think : TIMES.tile);
  }

  private finish(m: Running, winners: number[], now: number): void {
    m.phase = 'over';
    m.winners = winners;
    m.end = Math.max(now, m.table ? m.next : 0) + TIMES.over;
    this.tell(m);
  }

  leave(id: number, now: number): void {
    const m = this.of(id);
    if (!m) return;
    const at = m.people.findIndex((p) => p.id === id);
    if (m.phase === 'on' && m.kind === 'domino') {
      // A regular of the bar takes the place.
      m.people[at] = { id: -10 - at, name: 'Seu Nelson' };
      if (m.tiles!.turn === at) this.wait(m, now);
      if (m.people.every((p) => p.id < 0)) this.drop(m);
      else this.tell(m);
      return;
    }
    if (m.phase === 'on' && m.kind === 'pool') {
      const other = m.people[1 - at]!;
      if (other.id < 0) this.drop(m);
      else {
        m.people[at] = { id: -1, name: m.people[at]!.name };
        this.finish(m, [other.id], now);
      }
      return;
    }
    m.people.splice(at, 1);
    if (!m.people.length) this.drop(m);
    else if (m.phase === 'on' && m.kind !== 'race' && (m.people.length < 2 || (m.kind === 'hide' && m.it === id))) this.finish(m, m.people.map((p) => p.id), now);
    else {
      if (m.phase === 'on' && m.it === id) this.pass(m, this.anyone(m), now);
      if (m.phase === 'on' && m.kind === 'race' && m.people.every((p) => m.times![p.id] !== undefined)) this.endRace(m, now);
      else if (m.phase === 'on' && m.kind === 'hide' && this.allFound(m)) this.finish(m, [m.it!], now);
      else this.tell(m);
    }
  }

  private drop(m: Running): void {
    this.all.delete(m.id);
    this.host.all({ t: 'unmatch', id: m.id });
  }

  private allFound(m: Match): boolean {
    return m.people.every((p) => p.id === m.it || m.found!.includes(p.id));
  }

  private pass(m: Running, to: number, now: number): void {
    if (m.it !== undefined && m.times![m.it] !== undefined) m.times![m.it]! += Math.max(0, now - m.since!);
    m.it = to;
    m.since = Math.max(now, m.start);
  }

  private endRace(m: Running, now: number): void {
    const first = Object.entries(m.times!).sort((a, b) => a[1] - b[1])[0];
    this.finish(m, first ? [Number(first[0])] : [], now);
  }

  act(id: number, action: MatchAction, now: number): void {
    const m = this.of(id);
    if (!m || m.phase !== 'on' || now < m.start) return;
    if (action.k === 'done' && m.kind === 'race' && m.times![id] === undefined && now - m.start > SHORTEST_RACE) {
      if (!Object.keys(m.times!).length) m.end = Math.min(m.end, now + TIMES.lastLap);
      m.times![id] = now - m.start;
      if (m.people.every((p) => m.times![p.id] !== undefined)) this.endRace(m, now);
      else this.tell(m);
    } else if (action.k === 'touch' && m.it === id && action.id !== id && m.people.some((p) => p.id === action.id)) {
      const a = this.host.where(id), b = this.host.where(action.id);
      if (!a || !b || Math.hypot(a.x - b.x, a.z - b.z) > TOUCH) return;
      if (m.kind === 'tag') {
        if (now - m.since! < TIMES.immune && m.since !== m.start) return;
        this.pass(m, action.id, now);
        this.tell(m);
      } else if (!m.found!.includes(action.id)) {
        m.found!.push(action.id);
        if (this.allFound(m)) this.finish(m, [id], now);
        else this.tell(m);
      }
    } else if (action.k === 'shot' && m.table && now >= m.next && m.people[m.table.turn]!.id === id) this.shoot(m, action, now);
    else if (action.k === 'tile' && m.tiles && m.people[m.tiles.turn]!.id === id && put(m.tiles, action.index, action.end)) this.played(m, now);
  }

  private shoot(m: Running, { dx, dz, power }: Shot, now: number): void {
    const s = m.table!, before = readBalls(s);
    // From the numbers that everybody receives, so that all see the same.
    s.balls.forEach((b, i) => {
      if (before[i]) [b.x, b.z] = before[i];
    });
    const shot = { dx: round(dx), dz: round(dz), power: round(power) };
    const seconds = play(s, shot);
    m.pool = { ...m.pool!, shot: { ...shot, n: ++m.shots, at: now, before } };
    this.wait(m, now + seconds * 1000 + 500);
    if (s.winner !== null) this.finish(m, [m.people[s.winner]!.id], now);
    else this.tell(m);
  }

  private played(m: Running, now: number): void {
    this.wait(m, now);
    const s = m.tiles!;
    if (s.winner !== null) this.finish(m, [m.people[s.winner]!.id], now);
    else this.tell(m);
    for (const p of m.people) if (p.id > 0) this.showHand(m, p.id);
  }

  tick(now: number): void {
    for (const m of [...this.all.values()]) {
      if (m.phase === 'open') {
        if (now - m.opened > TIMES.waiting) this.drop(m);
        continue;
      }
      if (now < m.end) continue;
      if (m.phase === 'over') this.drop(m);
      else if (m.kind === 'race') this.endRace(m, now);
      else if (m.kind === 'tag') {
        this.pass(m, m.it!, now);
        const least = Math.min(...m.people.map((p) => m.times![p.id]!));
        this.finish(m, m.people.filter((p) => m.times![p.id] === least).map((p) => p.id), now);
      } else if (m.kind === 'hide') this.finish(m, m.people.filter((p) => p.id !== m.it && !m.found!.includes(p.id)).map((p) => p.id), now);
      else if (m.table) this.shoot(m, botShot(m.table, this.random), now);
      else if (m.tiles) {
        const s = m.tiles, move = mustPass(s) ? null : botPlay(s, this.random);
        if (move) put(s, move.index, move.end);
        else pass(s);
        this.played(m, now);
      }
    }
  }
}

function publicMatch(m: Running): Match {
  const { id, kind, variant, phase, people, start, end, times, it, since, found, winners, table, tiles } = m;
  const out: Match = { id, kind, variant, phase, people, start, end };
  if (times) out.times = times;
  if (it !== undefined) out.it = it;
  if (since !== undefined) out.since = since;
  if (found) out.found = found;
  if (winners) out.winners = winners;
  if (table) out.pool = m.pool = { balls: readBalls(table), turn: table.turn, groups: table.groups, say: table.say, ready: m.next, shot: m.pool?.shot ?? null };
  if (tiles) out.domino = { line: tiles.line, counts: tiles.hands.map((h) => h.length), turn: tiles.turn, until: end, blocked: tiles.blocked, hands: phase === 'over' ? tiles.hands : null };
  // A copy, because the match goes on changing.
  return structuredClone(out);
}
