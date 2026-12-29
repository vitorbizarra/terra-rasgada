import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { attachMultiplayer } from '../server/multiplayer.ts';
import { addTag } from '../server/page.ts';
import { Room } from '../server/room.ts';
import { DEFAULT_LOOK, LOOK, LOOK_KEYS, MAX_CHAT, MAX_NICK, STYLES, cleanChat, cleanLook, cleanNick, firstLook, groupOf, matters, optionsOf, shuffleLook } from '../shared/look.ts';
import { GRACE, MAX_PLAYERS, MULTIPLAYER_PATH, PROTOCOL, STATE, STATE_LENGTH, isState } from '../shared/protocol.ts';
import type { NetState, ServerMessage } from '../shared/protocol.ts';
import { passengerSeats } from '../shared/seats.ts';
import { isBetterRoom } from '../src/net/connection.ts';
import { SnapshotBuffer } from '../src/net/snapshotBuffer.ts';
import { insideBuilding, createHarness, manifest } from './harness.ts';

const at = (change: Partial<Record<keyof typeof STATE, number>> = {}): NetState => {
  const s = Array<number>(STATE_LENGTH).fill(0);
  s[STATE.qw] = 1;
  for (const [k, v] of Object.entries(change)) s[STATE[k as keyof typeof STATE]] = v;
  return s;
};

describe('looks and nicks', () => {
  it('keeps what somebody saved before there were more options', () => {
    // The order of the first options is what the old looks mean.
    expect(LOOK.hair.choices.slice(0, 9).map(([id]) => id)).toEqual(['short', 'none', 'buzz', 'curly', 'afro', 'long', 'ponytail', 'bun', 'mohawk']);
    expect(LOOK.top.choices.slice(0, 6).map(([id]) => id)).toEqual(['tshirt', 'tank', 'striped', 'plaid', 'hoodie', 'jacket']);
    expect(LOOK.carBody.choices.slice(0, 4).map(([id]) => id)).toEqual(['hatch', 'sedan', 'pickup', 'convertible']);
    expect(cleanLook({ hair: 5, carBody: 3 })).toEqual({ ...DEFAULT_LOOK, hair: 5, carBody: 3 });
  });

  it('starts with a ready style, and with people of both figures', () => {
    const figures = new Set(Array.from({ length: 40 }, (_, i) => firstLook(() => i / 40).figure));
    expect(figures.size).toBe(2);
    for (const { look, group } of STYLES) for (const key of Object.keys(look)) expect(groupOf(key as never)).toBe(group);
  });

  it('only asks what changes something', () => {
    expect(matters({ ...DEFAULT_LOOK, hat: 1 }, 'hatColor')).toBe(false);
    expect(matters(DEFAULT_LOOK, 'hatColor')).toBe(true);
    const dress = { ...DEFAULT_LOOK, top: LOOK.top.choices.findIndex(([id]) => id === 'dress') };
    expect(matters(dress, 'bottom')).toBe(false);
  });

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

let visitors = 0;
const newKey = (): string => `visitor-${String(visitors++).padStart(12, '0')}`;
const body = (name: string): number => LOOK.carBody.choices.findIndex(([id]) => id === name);

describe('room', () => {
  const visitor = (room: Room, nick = 'Ana', look: object = {}, key = newKey()) => {
    const got: ServerMessage[] = [];
    const session = room.connect({ send: (t) => got.push(JSON.parse(t) as ServerMessage) }, 0);
    const say = (message: unknown, now = 0): boolean => session.receive(typeof message === 'string' ? message : JSON.stringify(message), now);
    const joined = say({ t: 'join', v: PROTOCOL, key, nick, look });
    const { id } = got[0] as { id: number };
    return { got, session, say, joined, id, key };
  };

  it('introduces everybody to everybody', () => {
    const room = new Room();
    const a = visitor(room), b = visitor(room, 'Bia');
    expect(a.got).toMatchObject([{ t: 'welcome', slot: 0, players: [] }, { t: 'player', p: { nick: 'Bia', state: null } }]);
    expect(b.got).toMatchObject([{ t: 'welcome', slot: 1, players: [{ nick: 'Ana' }] }]);
    a.session.close(true, 0);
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

  it('gives each seat to one person, only near the car', () => {
    const room = new Room();
    const owner = visitor(room, 'Ana', { carBody: body('hatch') }), b = visitor(room, 'Bia'), c = visitor(room, 'Caio');
    const ask = (who: typeof b, seat: number, car = owner.id): unknown => {
      who.say({ t: 'ride', to: { car, seat } });
      return who.got.at(-1);
    };
    owner.say({ t: 'state', s: at({ carX: 100 }) });
    b.say({ t: 'state', s: at({ x: 50 }) });
    c.say({ t: 'state', s: at({ x: 101 }) });
    expect(ask(b, 1)).toEqual({ t: 'ride', id: b.id, to: null });
    b.say({ t: 'state', s: at({ x: 98 }) });
    expect(ask(b, 1)).toEqual({ t: 'ride', id: b.id, to: { car: owner.id, seat: 1 } });
    expect(owner.got.at(-1)).toEqual({ t: 'ride', id: b.id, to: { car: owner.id, seat: 1 } });
    expect(ask(c, 1)).toEqual({ t: 'ride', id: c.id, to: null });
    expect(ask(c, 4)).toEqual({ t: 'ride', id: c.id, to: null });
    expect(ask(c, 3)).toMatchObject({ to: { seat: 3 } });
    expect(ask(owner, 2)).toEqual({ t: 'ride', id: owner.id, to: null });
    // Changing places does not depend on the distance, which the passenger no longer reports.
    b.say({ t: 'state', s: at({ x: 0 }) });
    expect(ask(b, 2)).toMatchObject({ to: { seat: 2 } });
    expect((visitor(room, 'Davi').got[0] as { players: unknown[] }).players).toMatchObject([{ ride: null }, { ride: { seat: 2 } }, { ride: { seat: 3 } }]);
    // A convertible has a single seat to offer.
    owner.say({ t: 'look', nick: 'Ana', look: { carBody: body('convertible') } });
    expect(b.got.slice(-2)).toEqual([{ t: 'ride', id: b.id, to: null }, { t: 'ride', id: c.id, to: null }]);
    ask(b, 1);
    c.say({ t: 'state', s: at() });
    b.say({ t: 'state', s: at({ x: 100 }) });
    expect(ask(b, 1)).toMatchObject({ to: { seat: 1 } });
    owner.session.close(true, 0);
    expect(b.got.slice(-2)).toEqual([{ t: 'ride', id: b.id, to: null }, { t: 'leave', id: owner.id }]);
    for (const to of [5, { car: 1 }, { car: 1, seat: 0 }, { car: 1.5, seat: 1 }, undefined]) expect(visitor(room).say({ t: 'ride', to })).toBe(false);
  });

  it('delivers the chat to everybody, and slows down whoever floods it', () => {
    const room = new Room();
    const a = visitor(room), b = visitor(room);
    a.say({ t: 'chat', text: '  oi,\n <b>gente</b>\u202e ' });
    for (const who of [a, b]) expect(who.got.at(-1)).toEqual({ t: 'chat', id: a.id, text: 'oi, <b>gente</b>' });
    expect([...cleanChat('x'.repeat(500))]).toHaveLength(MAX_CHAT);
    const before = b.got.length;
    expect(a.say({ t: 'chat', text: '\u200b' })).toBe(true);
    expect(b.got).toHaveLength(before);
    for (let i = 0; i < 12; i++) expect(a.say({ t: 'chat', text: 'oi' })).toBe(true);
    expect(b.got.length - before).toBe(4);
    expect(a.got.at(-1)).toEqual({ t: 'slow' });
    a.say({ t: 'chat', text: 'voltei' }, 5000);
    expect(b.got.at(-1)).toMatchObject({ text: 'voltei' });
  });

  it('keeps the place of a connection that broke, for a while', () => {
    const room = new Room();
    const a = visitor(room), b = visitor(room, 'Bia');
    b.say({ t: 'state', s: at() });
    a.say({ t: 'state', s: at() });
    b.say({ t: 'ride', to: { car: a.id, seat: 1 } });
    b.session.close(false, 1000);
    room.tick(1000 + GRACE - 1);
    expect(a.got.some((m) => m.t === 'leave')).toBe(false);
    const again = visitor(room, 'Bia', {}, b.key);
    expect(again.got[0]).toMatchObject({ t: 'welcome', id: b.id, nick: 'Bia', ride: { car: a.id, seat: 1 } });
    // The old connection closes later, and it changes nothing.
    b.session.close(true, 1100);
    room.tick(1e6);
    expect(room.size).toBe(2);
    again.session.close(false, 1e6);
    room.tick(1e6 + GRACE);
    expect(a.got.at(-1)).toEqual({ t: 'leave', id: b.id });
  });

  it('tells its size before anybody joins', () => {
    const room = new Room();
    visitor(room);
    const got: string[] = [];
    const looking = room.connect({ send: (t) => got.push(t) }, 0);
    expect(looking.receive('{"t":"peek"}', 0)).toBe(true);
    expect(JSON.parse(got[0]!)).toEqual({ t: 'room', room: room.name, size: 1 });
    expect(room.size).toBe(1);
  });

  it('brings everybody to the same room', () => {
    const rooms = new Map([['a', 1], ['b', 1], ['c', 3], ['d', 3], ['e', 2]]);
    const pick = [3, 1, 4, 1, 0, 2, 4, 3, 2, 0];
    for (let turn = 0; turn < 200; turn++) {
      const names = [...rooms.keys()];
      const own = names[pick[turn % 10]! % names.length]!, other = names[(pick[(turn * 7 + 3) % 10]! + turn) % names.length]!;
      if (own === other || !rooms.get(own)) continue;
      if (!isBetterRoom({ room: other, size: rooms.get(other)! }, { room: own, size: rooms.get(own)! })) continue;
      rooms.set(own, rooms.get(own)! - 1);
      rooms.set(other, rooms.get(other)! + 1);
    }
    expect([...rooms.values()].filter((n) => n > 0)).toEqual([10]);
  });

  it('has the same number of seats as the models of cars', () => {
    const count = (name: string): number => passengerSeats({ ...DEFAULT_LOOK, carBody: body(name) }).length;
    expect(['hatch', 'sedan', 'pickup', 'convertible'].map(count)).toEqual([3, 3, 3, 1]);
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
      ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, key: newKey(), nick, look: DEFAULT_LOOK }));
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

describe('riding with somebody', () => {
  it('follows the car, and gets out beside it', async () => {
    const { sim, run, playerAt, walkToCar } = await createHarness();
    walkToCar();
    const c = sim.car.pose.position;
    const host = { position: c.clone(), rotation: sim.car.pose.rotation.clone(), speed: 9 };
    sim.board(host);
    run(0.2, { forward: 1, throttle: 1 });
    expect(sim.mode).toBe('ride');
    expect(Math.abs(sim.car.speed)).toBeLessThan(0.5);
    expect(sim.exit()).toBe('too-fast');
    host.speed = 0;
    // Away from the own car, which would be in the way.
    host.position.x -= Math.sin(sim.car.heading) * 7;
    host.position.z -= Math.cos(sim.car.heading) * 7;
    expect(sim.exit()).toBe('ok');
    run(0.5, {});
    const p = playerAt();
    expect(Math.hypot(p.x - host.position.x, p.z - host.position.z)).toBeLessThan(4);
    expect(insideBuilding(p.x, p.z)).toBeUndefined();
  });

  it('leaves the player on a street when the car goes away', async () => {
    const { sim, run, playerAt } = await createHarness();
    sim.board({ position: sim.car.pose.position.clone(), rotation: sim.car.pose.rotation.clone(), speed: 20 });
    expect(sim.exit(true)).toBe('ok');
    run(0.3, {});
    expect(sim.mode).toBe('walk');
    expect(insideBuilding(playerAt().x, playerAt().z)).toBeUndefined();
  });
});
