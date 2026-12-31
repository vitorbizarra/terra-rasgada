import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOK, shuffleLook, LOOK_KEYS } from '../shared/look.ts';
import { canPlay, deal, endsFor, mustPass, pass, botPlay, put } from '../shared/domino.ts';
import { MATCH_LIMITS, Matches, TIMES, readAction } from '../shared/matches.ts';
import type { Match, MatchMessage } from '../shared/matches.ts';
import { POCKETS, TABLE, botShot, isMoving, leftOf, newGame, play, rack, strike, Roll } from '../shared/pool.ts';
import { PRICED, instrumentLock, lookLock, stylesAreFree } from '../shared/prices.ts';
import { PROTOCOL, STATE, STATE_LENGTH } from '../shared/protocol.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { Room } from '../server/room.ts';
import { random } from './harness.ts';

describe('pool', () => {
  it('starts with fifteen balls that do not touch the cushions or each other', () => {
    const balls = rack();
    expect(balls.length).toBe(16);
    for (const [i, a] of balls.entries()) {
      expect(Math.abs(a.x)).toBeLessThan(TABLE.halfX);
      for (const b of balls.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2 * TABLE.ball * 0.99);
    }
  });

  it('stops every ball on the table, the same in any number of steps', () => {
    const a = rack(), b = rack();
    strike(a, { dx: 1, dz: 0.01, power: 1 });
    strike(b, { dx: 1, dz: 0.01, power: 1 });
    const seconds = new Roll(a).finish();
    expect(seconds).toBeLessThan(20);
    const roll = new Roll(b);
    for (let i = 0; i < 3000 && roll.update(1 / 47); i++);
    expect(isMoving(a) || isMoving(b)).toBe(false);
    expect(b.map((p) => [p.x, p.z, p.in])).toEqual(a.map((p) => [p.x, p.z, p.in]));
    for (const p of a) if (p.in) expect(Math.abs(p.x) <= TABLE.halfX && Math.abs(p.z) <= TABLE.halfZ).toBe(true);
  });

  it('sinks a straight ball, which gives the group and the turn', () => {
    const s = newGame(), p = POCKETS[5]!;
    s.balls.forEach((b, i) => (b.in = i === 0 || i === 3 || i === 8 || i === 9));
    Object.assign(s.balls[3]!, { x: p.x - 0.2, z: p.z - 0.2 });
    Object.assign(s.balls[0]!, { x: p.x - 0.4, z: p.z - 0.4 });
    Object.assign(s.balls[8]!, { x: -0.9, z: 0.3 });
    Object.assign(s.balls[9]!, { x: -0.9, z: -0.3 });
    play(s, { dx: 1, dz: 1, power: 0.25 });
    expect(s.balls[3]!.in).toBe(false);
    expect([s.groups, s.turn]).toEqual([['low', 'high'], 0]);
  });

  it('gives the turn away with a foul, and the game with the 8', () => {
    const s = newGame();
    play(s, { dx: -1, dz: 0, power: 0.05 });
    expect([s.turn, s.say]).toEqual([1, 'Não acertou nenhuma: falta']);
    const p = POCKETS[5]!;
    s.balls.forEach((b, i) => (b.in = i === 0 || i === 8 || i === 1));
    Object.assign(s.balls[8]!, { x: p.x - 0.2, z: p.z - 0.2 });
    Object.assign(s.balls[0]!, { x: p.x - 0.4, z: p.z - 0.4 });
    play(s, { dx: 1, dz: 1, power: 0.25 });
    expect(s.winner).toBe(0);
  });

  it('comes to an end between two bots', () => {
    for (const seed of [1, 2, 3]) {
      const s = newGame(), r = random(seed);
      let shots = 0;
      while (s.winner === null && shots++ < 300) play(s, botShot(s, r));
      expect(s.winner).not.toBeNull();
      expect(shots).toBeGreaterThan(4);
      expect(leftOf(s, 'low') + leftOf(s, 'high')).toBeLessThan(14);
    }
  });
});

describe('dominoes', () => {
  it('deals every tile once, and starts with the double six', () => {
    const s = deal(random(4));
    expect(new Set(s.hands.flat().map(String)).size).toBe(28);
    expect(s.hands[s.turn]!.map(String)).toContain('6,6');
    expect(mustPass(s)).toBe(false);
    expect(s.hands[s.turn]!.filter((t) => canPlay(s, t, 'right'))).toEqual([[6, 6]]);
  });

  it('always ends, with tiles that match', () => {
    for (let seed = 0; seed < 40; seed++) {
      const r = random(seed), s = deal(r);
      for (let i = 0; s.winner === null; i++) {
        expect(i).toBeLessThan(200);
        const move = mustPass(s) ? null : botPlay(s, r);
        if (move) expect(put(s, move.index, move.end)).toBe(true);
        else pass(s);
      }
      s.line.slice(1).forEach(([a], i) => expect(a).toBe(s.line[i]![1]));
      expect(s.hands[s.winner]!.length === 0 || s.blocked).toBe(true);
    }
    expect(endsFor([1, 2], [[2, 6], [6, 1]])).toEqual(['left', 'right']);
  });
});

function setup(places: Record<number, { x: number; z: number }> = {}) {
  const known = new Map<number, Match>(), hands = new Map<number, number>();
  const hear = (m: MatchMessage): void => {
    if (m.t === 'match') known.set(m.m.id, m.m);
    if (m.t === 'unmatch') known.delete(m.id);
  };
  const matches = new Matches({ where: (id) => places[id] ?? null, nick: (id) => `P${id}`, all: hear, tell: (id, m) => (m.t === 'hand' ? hands.set(id, m.tiles.length) : null) }, random(7));
  return { matches, known, hands, only: () => [...known.values()][0]! };
}

describe('matches', () => {
  it('races against the clock of the server', () => {
    const { matches, only, known } = setup();
    matches.join(1, 'race', 2, 0);
    matches.join(2, 'race', 2, 0);
    expect(only().people.map((p) => p.id)).toEqual([1, 2]);
    matches.begin(1, 1000);
    expect(only().start).toBe(1000 + TIMES.countdown);
    matches.act(1, { k: 'done' }, 7000);
    expect(only().times).toEqual({});
    matches.act(2, { k: 'done' }, 36_000);
    matches.act(1, { k: 'done' }, 40_000);
    expect(only()).toMatchObject({ phase: 'over', winners: [2], times: { 1: 34_000, 2: 30_000 } });
    matches.tick(40_000 + TIMES.over);
    expect(known.size).toBe(0);
  });

  it('plays tag only with those within reach', () => {
    const places = { 1: { x: 0, z: 0 }, 2: { x: 9, z: 0 } };
    const { matches, only } = setup(places);
    matches.join(1, 'tag', 0, 0);
    matches.begin(1, 0);
    expect(only().phase).toBe('open');
    matches.join(2, 'tag', 0, 0);
    matches.begin(1, 0);
    const it = only().it!, other = 3 - it;
    matches.act(it, { k: 'touch', id: other }, 10_000);
    expect(only().it).toBe(it);
    places[2].x = 2;
    matches.act(it, { k: 'touch', id: other }, 10_000);
    expect(only().it).toBe(other);
    // Not back at once.
    matches.act(other, { k: 'touch', id: it }, 11_000);
    expect(only().it).toBe(other);
    matches.tick(only().end);
    expect(only()).toMatchObject({ phase: 'over', winners: [it] });
  });

  it('looks for those who hide, and ends when somebody essential leaves', () => {
    const { matches, only, known } = setup({ 1: { x: 0, z: 0 }, 2: { x: 1, z: 0 }, 3: { x: 1, z: 1 } });
    for (const id of [1, 2, 3]) matches.join(id, 'hide', 0, 0);
    matches.begin(2, 0);
    const it = only().it!, [a, b] = [1, 2, 3].filter((n) => n !== it) as [number, number];
    matches.act(it, { k: 'touch', id: a }, 100);
    expect(only().found).toEqual([]);
    matches.act(it, { k: 'touch', id: a }, only().start);
    expect(only().found).toEqual([a]);
    matches.act(it, { k: 'touch', id: b }, only().start);
    expect(only()).toMatchObject({ phase: 'over', winners: [it] });
    for (const id of [1, 2, 3]) matches.leave(id, 0);
    expect(known.size).toBe(0);
  });

  it('plays pool alone against a bot, and never waits for ever', () => {
    const { matches, only } = setup();
    matches.join(1, 'pool', 0, 0);
    matches.begin(1, 0);
    expect(only().people.map((p) => p.id)).toEqual([1, -1]);
    matches.act(1, { k: 'shot', dx: 1, dz: 0, power: 1 }, 10);
    const { shot, ready } = only().pool!;
    expect(shot).toMatchObject({ n: 1, at: 10 });
    expect(ready).toBeGreaterThan(1000);
    // The balls still roll.
    matches.act(1, { k: 'shot', dx: 1, dz: 0, power: 1 }, 20);
    expect(only().pool!.shot!.n).toBe(1);
    let now = 0;
    for (let i = 0; i < 400 && only().phase === 'on'; i++) matches.tick((now = only().end));
    expect(only().phase).toBe('over');
    expect(only().winners!.length).toBe(1);
    expect(now).toBeGreaterThan(0);
  });

  it('plays dominoes without telling the hands of the others', () => {
    const { matches, only, hands } = setup();
    matches.join(1, 'domino', 3, 0);
    matches.join(2, 'domino', 3, 0);
    matches.begin(1, 0);
    expect(only().people.length).toBe(MATCH_LIMITS.domino.most);
    expect(only().domino!.hands).toBeNull();
    expect([hands.get(1), hands.get(2)]).toEqual([7, 7]);
    // Somebody else sits down when a player leaves.
    matches.leave(2, 10);
    expect(only().people.filter((p) => p.id < 0).length).toBe(3);
    for (let i = 0; i < 300 && only().phase === 'on'; i++) matches.tick(only().end);
    expect(only().phase).toBe('over');
    expect(only().domino!.hands!.length).toBe(4);
  });

  it('refuses what makes no sense', () => {
    for (const bad of [null, 1, {}, { k: 'x' }, { k: 'touch' }, { k: 'shot', dx: NaN, dz: 0, power: 1 }, { k: 'shot', dx: 0, dz: 0, power: 1 }, { k: 'tile', index: -1, end: 'left' }, { k: 'tile', index: 0, end: 'up' }]) expect(readAction(bad)).toBeNull();
    expect(readAction({ k: 'shot', dx: 1, dz: 0, power: 9, extra: 1 })).toEqual({ k: 'shot', dx: 1, dz: 0, power: 1 });
  });

  it('goes through the server', () => {
    let now = 0;
    const room = new Room(() => now);
    const enter = (key: string) => {
      const got: ServerMessage[] = [];
      const session = room.connect({ send: (t) => got.push(JSON.parse(t) as ServerMessage) }, 0);
      const say = (m: object): boolean => session.receive(JSON.stringify(m), now);
      say({ t: 'join', v: PROTOCOL, key: key.repeat(16), nick: key, look: {} });
      const state = Array<number>(STATE_LENGTH).fill(0);
      state[STATE.qw] = 1;
      say({ t: 'state', s: state });
      const match = (): Match => (got.filter((m) => m.t === 'match').at(-1) as { m: Match }).m;
      return { got, say, match, session };
    };
    const a = enter('a'), b = enter('b');
    a.say({ t: 'join-match', kind: 'tag', variant: 0 });
    b.say({ t: 'join-match', kind: 'tag', variant: 0 });
    b.say({ t: 'begin-match' });
    now = 9000;
    const { it: catcher } = b.match();
    (catcher === 1 ? a : b).say({ t: 'act', a: { k: 'touch', id: 3 - catcher! } });
    expect(a.match().it).toBe(3 - catcher!);
    // Whoever arrives later knows about it.
    expect(enter('c').match().kind).toBe('tag');
    a.session.close(true, now);
    expect(b.match().phase).toBe('over');
    expect(b.say({ t: 'join-match', kind: 'chess', variant: 0 })).toBe(false);
    expect(b.say({ t: 'join-match', kind: 'pool', variant: 99 })).toBe(false);
  });
});

describe('prices', () => {
  it('are for options that exist, and never for the ready styles', () => {
    for (const { key, id } of PRICED) {
      const field = LOOK[key];
      expect('choices' in field && field.choices.some(([c]) => c === id), `${key} ${id}`).toBe(true);
    }
    expect(stylesAreFree()).toBe(true);
    for (const key of LOOK_KEYS) expect(lookLock(key, DEFAULT_LOOK[key])).toBeNull();
    expect(instrumentLock('guitar')).toBeNull();
    expect(instrumentLock('atabaque')!.price).toBeGreaterThan(0);
  });

  it('do not come out of a shuffle', () => {
    const r = random(3);
    for (let i = 0; i < 60; i++) {
      const look = shuffleLook(DEFAULT_LOOK, i % 2 ? 'car' : 'character', r, (k, o) => lookLock(k, o) === null);
      for (const key of LOOK_KEYS) expect(lookLock(key, look[key])).toBeNull();
    }
  });
});
