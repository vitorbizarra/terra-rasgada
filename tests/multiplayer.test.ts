import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { attachMultiplayer } from '../server/multiplayer.ts';
import { addTag } from '../server/page.ts';
import { Room } from '../server/room.ts';
import { DEFAULT_LOOK, LOOK_KEYS, MAX_NICK, cleanLook, cleanNick, optionsOf, shuffleLook } from '../shared/look.ts';
import { MAX_PLAYERS, MULTIPLAYER_PATH, PROTOCOL, STATE, STATE_LENGTH, isState } from '../shared/protocol.ts';
import type { NetState, ServerMessage } from '../shared/protocol.ts';
import { SnapshotBuffer } from '../src/net/snapshotBuffer.ts';
import { insideBuilding, createHarness, manifest } from './harness.ts';

const at = (change: Partial<Record<keyof typeof STATE, number>> = {}): NetState => {
  const s = Array<number>(STATE_LENGTH).fill(0);
  s[STATE.qw] = 1;
  for (const [k, v] of Object.entries(change)) s[STATE[k as keyof typeof STATE]] = v;
  return s;
};

describe('looks and nicks', () => {
  it('replace what is not valid', () => {
    expect(cleanLook({ skin: 3, hair: -1, hat: 999, top: 1.5, bottom: '2', __proto__: { beard: 1 }, other: 1 })).toEqual({ ...DEFAULT_LOOK, skin: 3 });
    for (const bad of [null, 5, 'x', []]) expect(cleanLook(bad)).toEqual(DEFAULT_LOOK);
  });

  it('are shuffled only within the group', () => {
    const look = shuffleLook(DEFAULT_LOOK, 'car', () => 0.99);
    expect(look.skin).toBe(DEFAULT_LOOK.skin);
    expect(look.carPaint).toBe(optionsOf('carPaint').length - 1);
    expect(Object.keys(look)).toEqual(LOOK_KEYS);
  });

  it('keep accents and lose invisible characters', () => {
    expect(cleanNick('  José\u200b \n da\u202e  Silva ')).toBe('José da Silva');
    expect([...cleanNick('😀'.repeat(40))]).toHaveLength(MAX_NICK);
    for (const empty of ['', '   ', '\u200b', 7, undefined]) expect(cleanNick(empty)).toBe('');
  });
});

describe('room', () => {
  const visitor = (room: Room, nick = 'Ana') => {
    const got: ServerMessage[] = [];
    const session = room.connect({ send: (t) => got.push(JSON.parse(t) as ServerMessage) }, 0);
    const say = (message: unknown, now = 0): boolean => session.receive(typeof message === 'string' ? message : JSON.stringify(message), now);
    const joined = say({ t: 'join', v: PROTOCOL, nick, look: {} });
    return { got, session, say, joined };
  };

  it('introduces everybody to everybody', () => {
    const room = new Room();
    const a = visitor(room), b = visitor(room, 'Bia');
    expect(a.got).toMatchObject([{ t: 'welcome', slot: 0, players: [] }, { t: 'player', p: { nick: 'Bia', state: null } }]);
    expect(b.got).toMatchObject([{ t: 'welcome', slot: 1, players: [{ nick: 'Ana' }] }]);
    a.session.close();
    expect(b.got.at(-1)).toEqual({ t: 'leave', id: 1 });
    expect(visitor(room, 'Caio').got[0]).toMatchObject({ slot: 0 });
  });

  it('sends only the positions that changed', () => {
    const room = new Room();
    const a = visitor(room), b = visitor(room);
    room.tick(10);
    expect(b.got).toHaveLength(1);
    a.say({ t: 'state', s: at({ x: 5 }) });
    room.tick(20);
    room.tick(30);
    expect(b.got.slice(1)).toEqual([{ t: 'states', time: 20, s: [[1, at({ x: 5 })]] }]);
  });

  it('numbers repeated nicks, within the limit', () => {
    const room = new Room();
    const nicks = ['Ana', 'ana', 'A'.repeat(MAX_NICK), 'a'.repeat(MAX_NICK), ''].map((n) => (visitor(room, n).got[0] as { nick: string }).nick);
    expect(nicks).toEqual(['Ana', 'ana 2', 'A'.repeat(MAX_NICK), `${'a'.repeat(MAX_NICK - 2)} 2`, 'Visitante']);
  });

  it('closes whoever sends something invalid', () => {
    const broken = [...at()];
    broken[STATE.x] = 1e9;
    for (const bad of ['{', 'null', '5', { t: 'what' }, { t: 'state', s: [1, 2] }, { t: 'state', s: broken }, { t: 'state', s: Array(STATE_LENGTH).fill(0) }]) {
      expect(visitor(new Room()).say(bad)).toBe(false);
    }
    const early = new Room().connect({ send() {} }, 0);
    expect(early.receive(JSON.stringify({ t: 'state', s: at() }), 0)).toBe(false);
    expect(isState(at())).toBe(true);
  });

  it('limits messages and people', () => {
    const room = new Room();
    const fast = visitor(room);
    let accepted = 0;
    while (fast.say({ t: 'state', s: at() }, 1) && accepted < 1000) accepted++;
    expect(accepted).toBeLessThan(80);
    const steady = visitor(room);
    for (let i = 1; i < 300; i++) expect(steady.say({ t: 'state', s: at() }, i * 60)).toBe(true);
    for (let i = room.size; i < MAX_PLAYERS; i++) expect(visitor(room).joined).toBe(true);
    const late = visitor(room);
    expect(late.joined).toBe(false);
    expect(late.got).toEqual([{ t: 'refused', why: 'full' }]);
  });

  it('refuses other versions of the game', () => {
    const got: string[] = [];
    expect(new Room().connect({ send: (t) => got.push(t) }, 0).receive(JSON.stringify({ t: 'join', v: PROTOCOL + 1 }), 0)).toBe(false);
    expect(JSON.parse(got[0]!)).toEqual({ t: 'refused', why: 'version' });
  });
});

describe('movement of the others', () => {
  it('is smooth and turns by the short side', () => {
    const b = new SnapshotBuffer();
    b.push(1000, at({ x: 0, heading: 3, carX: 2 }));
    b.push(1100, at({ x: 1, heading: -3, carX: 2, carZ: -1 }));
    b.sample(1050);
    expect(b.state[STATE.x]).toBeCloseTo(0.5);
    expect(Math.abs(b.state[STATE.heading]!)).toBeCloseTo(Math.PI, 1);
    expect(b.walkSpeed).toBeCloseTo(10);
    expect(b.carSpeed).toBeCloseTo(10);
    b.push(1200, at({ x: 1, heading: -3, carX: 2, carZ: 0 }));
    b.sample(1150);
    expect(b.carSpeed).toBeCloseTo(-10);
  });

  it('stops at the last position and does not slide after a pause', () => {
    const b = new SnapshotBuffer();
    b.push(1000, at({ x: 1 }));
    b.sample(9000);
    expect([b.state[STATE.x], b.walkSpeed]).toEqual([1, 0]);
    b.push(9000, at({ x: 1.2 }));
    b.sample(8900);
    expect(b.state[STATE.x]).toBe(1);
  });

  it('jumps instead of crossing the city', () => {
    const b = new SnapshotBuffer();
    b.push(1000, at({ x: 0 }));
    b.push(1066, at({ x: 400 }));
    b.sample(1020);
    expect(b.state[STATE.x]).toBe(0);
    b.sample(1050);
    expect(b.state[STATE.x]).toBe(400);
  });
});

describe('server', () => {
  let stop = (): void => {};
  afterEach(() => stop());

  it('relays between two games over real sockets', async () => {
    const server = createServer();
    const detach = attachMultiplayer(server);
    stop = () => { detach(); server.close(); };
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}${MULTIPLAYER_PATH}`;
    const enter = async (nick: string) => {
      const ws = new WebSocket(url);
      const got: ServerMessage[] = [];
      ws.on('message', (d) => got.push(JSON.parse(String(d)) as ServerMessage));
      await new Promise((done) => ws.on('open', done));
      ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, nick, look: DEFAULT_LOOK }));
      return { ws, got, until: async (t: ServerMessage['t']) => { while (!got.some((m) => m.t === t)) await new Promise((r) => setTimeout(r, 5)); return got.find((m) => m.t === t)!; } };
    };
    const a = await enter('Ana');
    await a.until('welcome');
    const b = await enter('Bia');
    expect(await b.until('welcome')).toMatchObject({ players: [{ nick: 'Ana' }] });
    a.ws.send(JSON.stringify({ t: 'state', s: at({ x: 7 }) }));
    expect(await b.until('states')).toMatchObject({ s: [[1, at({ x: 7 })]] });
    const closed = new Promise<number>((done) => a.ws.on('close', done));
    a.ws.send('nonsense');
    expect(await closed).toBe(1008);
    expect(await b.until('leave')).toEqual({ t: 'leave', id: 1 });
  });

  it('writes its address in the page once', () => {
    const page = addTag('<head></head>', '/"><script>');
    expect(page).toContain('content="/&#34;&#62;&#60;script&#62;"');
    expect(addTag(page)).toBe(page);
  });
});

it('gives each player a free place at the start', async () => {
  const seen: { x: number; z: number }[] = [];
  for (const slot of [0, 1, 2, 5, 9]) {
    const { sim, run, playerAt, carAt } = await createHarness();
    sim.spread(slot);
    run(0.5, {});
    const p = playerAt(), c = carAt();
    expect(insideBuilding(p.x, p.z)).toBeUndefined();
    expect(insideBuilding(c.x, c.z)).toBeUndefined();
    expect(Math.hypot(p.x - manifest.spawn.player.position[0], p.z - manifest.spawn.player.position[2])).toBeLessThan(4);
    for (const other of seen) expect(Math.hypot(other.x - c.x, other.z - c.z)).toBeGreaterThan(3.9);
    expect(Math.hypot(c.x - manifest.spawn.player.position[0], c.z - manifest.spawn.player.position[2])).toBeGreaterThan(5);
    seen.push({ x: c.x, z: c.z });
  }
});
