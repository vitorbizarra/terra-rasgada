import { randomUUID } from 'node:crypto';
import { MAX_NICK, cleanChat, cleanLook, cleanNick } from '../shared/look.ts';
import { Matches, isMatchKind, isVariant, readAction } from '../shared/matches.ts';
import type { MatchAction, MatchKind } from '../shared/matches.ts';
import { GRACE, MAX_PLAYERS, PROTOCOL, RIDE_REACH, STATE, isKey, isState } from '../shared/protocol.ts';
import type { ClientMessage, NetState, PlayerInfo, Ride, ServerMessage } from '../shared/protocol.ts';
import { passengerSeats } from '../shared/seats.ts';
import { isStrum } from '../shared/things.ts';

/** Other end of a connection. */
export interface Peer {
  send(text: string): void;
  /** Too far behind to receive more positions. */
  readonly busy?: boolean;
}

/** Something that refills with time: a burst, and then this many per second. */
class Allowance {
  private left: number;
  private last: number;
  private readonly burst: number;
  private readonly perSecond: number;

  constructor(burst: number, perSecond: number, now: number) {
    this.left = this.burst = burst;
    this.perSecond = perSecond;
    this.last = now;
  }

  take(now: number): boolean {
    this.left = Math.min(this.burst, this.left + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.left < 1) return false;
    this.left--;
    return true;
  }
}

interface Member extends PlayerInfo {
  key: string;
  slot: number;
  changed: boolean;
  chat: Allowance;
  music: Allowance;
  /** Null while the connection is broken, until `until`. */
  peer: Peer | null;
  until: number;
}

/** Everybody who is playing. Knows nothing about sockets, and trusts nothing that it receives. */
export class Room {
  /** Tells apart this room from the one of another server. */
  readonly name = randomUUID();
  private readonly members = new Map<number, Member>();
  private nextId = 1;
  private readonly clock: () => number;
  private readonly matches = new Matches({
    where: (id) => {
      const m = this.members.get(id);
      return m?.state && !m.ride && m.state[STATE.driving] !== 1 ? { x: m.state[STATE.x]!, z: m.state[STATE.z]! } : null;
    },
    nick: (id) => this.members.get(id)?.nick ?? '',
    tell: (id, message) => {
      const peer = this.members.get(id)?.peer;
      if (peer) send(peer, message);
    },
    all: (message) => this.broadcast(message),
  });

  /** `clock` is the one that everybody shares, for the matches. */
  constructor(clock: () => number = Date.now) {
    this.clock = clock;
  }

  get size(): number {
    return this.members.size;
  }

  connect(peer: Peer, now: number): Session {
    return new Session(this, peer, now);
  }

  /** Lets somebody in, or gives the place back to whoever has the same key. */
  add(peer: Peer, key: string, nick: unknown, look: unknown, now: number): number | null {
    const known = [...this.members.values()].find((m) => m.key === key);
    if (known) {
      known.peer = peer;
      this.welcome(known, now);
      this.change(known.id, nick, look);
      return known.id;
    }
    if (this.members.size >= MAX_PLAYERS) return null;
    const used = new Set([...this.members.values()].map((m) => m.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const id = this.nextId++;
    const member: Member = {
      id, key, slot, nick: this.freeNick(nick, id), look: cleanLook(look), state: null, ride: null, changed: false, chat: new Allowance(5, 0.7, now), music: new Allowance(12, 8, now), peer, until: 0,
    };
    this.members.set(id, member);
    this.welcome(member, now);
    this.broadcast({ t: 'player', p: publicInfo(member) }, id);
    return id;
  }

  private welcome({ peer, id, slot, nick, ride }: Member, now: number): void {
    const players = [...this.members.values()].filter((m) => m.id !== id).map(publicInfo);
    send(peer!, { t: 'welcome', room: this.name, id, slot, time: Math.round(now), clock: this.clock(), nick, ride, players });
    this.matches.introduce(id);
  }

  change(id: number, nick: unknown, look: unknown): void {
    const member = this.members.get(id)!;
    const before = JSON.stringify(publicInfo(member));
    member.nick = this.freeNick(nick, id);
    member.look = cleanLook(look);
    if (JSON.stringify(publicInfo(member)) === before) return;
    // Everybody hears about it, the player included: the nick may have been taken.
    this.broadcast({ t: 'player', p: publicInfo(member) });
    // Another model may have fewer seats.
    const seats = passengerSeats(member.look).length;
    for (const m of this.members.values()) if (m.ride?.car === id && m.ride.seat > seats) this.seat(m, null);
  }

  move(id: number, state: NetState): void {
    const member = this.members.get(id)!;
    member.state = state;
    member.changed = true;
  }

  /** The answer is what happened, which may be nothing. */
  ride(id: number, to: Ride | null): void {
    const member = this.members.get(id)!;
    if (to === null || this.isFree(member, to)) this.seat(member, to);
    else if (member.peer) send(member.peer, { t: 'ride', id, to: member.ride });
  }

  private isFree(member: Member, { car, seat }: Ride): boolean {
    const owner = this.members.get(car);
    if (!owner || owner === member || seat > passengerSeats(owner.look).length) return false;
    if ([...this.members.values()].some((m) => m !== member && m.ride?.car === car && m.ride.seat === seat)) return false;
    // Changing places inside the same car needs no walk.
    if (member.ride?.car === car) return true;
    const a = member.state, b = owner.state;
    return a !== null && b !== null && Math.hypot(a[STATE.x]! - b[STATE.carX]!, a[STATE.z]! - b[STATE.carZ]!) < RIDE_REACH;
  }

  private seat(member: Member, to: Ride | null): void {
    member.ride = to;
    this.broadcast({ t: 'ride', id: member.id, to });
  }

  say(id: number, text: string, now: number): void {
    const member = this.members.get(id)!;
    if (member.chat.take(now)) this.broadcast({ t: 'chat', id, text });
    else if (member.peer) send(member.peer, { t: 'slow' });
  }

  /** Those that come too fast are lost. Whoever plays has already heard them. */
  strum(id: number, c: number, now: number): void {
    if (this.members.get(id)!.music.take(now)) this.broadcast({ t: 'strum', id, c }, id);
  }

  joinMatch(id: number, kind: MatchKind, variant: number): void {
    this.matches.join(id, kind, variant, this.clock());
  }

  beginMatch(id: number): void {
    this.matches.begin(id, this.clock());
  }

  leaveMatch(id: number): void {
    this.matches.leave(id, this.clock());
  }

  act(id: number, action: MatchAction): void {
    this.matches.act(id, action, this.clock());
  }

  remove(id: number): void {
    if (!this.members.delete(id)) return;
    this.matches.leave(id, this.clock());
    for (const m of this.members.values()) if (m.ride?.car === id) this.seat(m, null);
    this.broadcast({ t: 'leave', id });
  }

  /** The connection is gone. `left` when it was on purpose; otherwise the place is kept for a while. */
  lose(id: number, peer: Peer, left: boolean, now: number): void {
    const member = this.members.get(id);
    // A newer connection of the same person may have taken over.
    if (!member || member.peer !== peer) return;
    member.peer = null;
    member.until = now + GRACE;
    if (left) this.remove(id);
  }

  /** Sends the positions that changed. */
  tick(now: number): void {
    this.matches.tick(this.clock());
    const s: [number, NetState][] = [];
    for (const m of [...this.members.values()]) {
      if (!m.peer && now >= m.until) this.remove(m.id);
      else if (m.changed) s.push([m.id, m.state!]);
      m.changed = false;
    }
    if (!s.length) return;
    const text = JSON.stringify({ t: 'states', time: Math.round(now), s } satisfies ServerMessage);
    for (const m of this.members.values()) if (m.peer && !m.peer.busy) m.peer.send(text);
  }

  private broadcast(message: ServerMessage, except?: number): void {
    const text = JSON.stringify(message);
    for (const m of this.members.values()) if (m.id !== except) m.peer?.send(text);
  }

  /** The wanted nick, with a number when somebody else has it. */
  private freeNick(wanted: unknown, id: number): string {
    const nick = cleanNick(wanted) || 'Visitante';
    const taken = new Set([...this.members.values()].filter((m) => m.id !== id).map((m) => m.nick.toLowerCase()));
    let result = nick;
    for (let n = 2; taken.has(result.toLowerCase()); n++) result = `${[...nick].slice(0, MAX_NICK - 1 - String(n).length).join('')} ${n}`;
    return result;
  }
}

const publicInfo = ({ id, nick, look, state, ride }: Member): PlayerInfo => ({ id, nick, look, state, ride });
const send = (peer: Peer, message: ServerMessage): void => peer.send(JSON.stringify(message));

/** What was asked, or undefined when it makes no sense. */
function readRide(value: unknown): Ride | null | undefined {
  if (value === null) return null;
  const { car, seat } = (typeof value === 'object' ? value : {}) as Partial<Ride>;
  return Number.isSafeInteger(car) && Number.isSafeInteger(seat) && seat! > 0 ? { car: car!, seat: seat! } : undefined;
}

/** One connection, before and after joining the room. */
export class Session {
  private id: number | null = null;
  private readonly allowance: Allowance;
  private readonly room: Room;
  private readonly peer: Peer;

  constructor(room: Room, peer: Peer, now: number) {
    this.room = room;
    this.peer = peer;
    this.allowance = new Allowance(60, 30, now);
  }

  get joined(): boolean {
    return this.id !== null;
  }

  /** False when the connection has to be closed. `now` is in milliseconds. */
  receive(text: string, now: number): boolean {
    if (!this.allowance.take(now)) return false;
    let message: Partial<ClientMessage> | null;
    try {
      message = JSON.parse(text) as Partial<ClientMessage> | null;
    } catch {
      return false;
    }
    if (typeof message !== 'object' || message === null) return false;
    if (this.id === null) {
      if (message.t === 'peek') {
        send(this.peer, { t: 'room', room: this.room.name, size: this.room.size });
        return true;
      }
      if (message.t !== 'join') return false;
      if (message.v !== PROTOCOL) return this.refuse('version');
      if (!isKey(message.key)) return false;
      this.id = this.room.add(this.peer, message.key, message.nick, message.look, now);
      return this.id === null ? this.refuse('full') : true;
    }
    switch (message.t) {
      case 'state':
        if (!isState(message.s)) return false;
        this.room.move(this.id, message.s);
        return true;
      case 'look':
        this.room.change(this.id, message.nick, message.look);
        return true;
      case 'ride': {
        const to = readRide(message.to);
        if (to === undefined) return false;
        this.room.ride(this.id, to);
        return true;
      }
      case 'strum':
        if (!isStrum(message.c)) return false;
        this.room.strum(this.id, message.c, now);
        return true;
      case 'join-match':
        if (!isMatchKind(message.kind) || !isVariant(message.kind, message.variant)) return false;
        this.room.joinMatch(this.id, message.kind, message.variant);
        return true;
      case 'begin-match':
        this.room.beginMatch(this.id);
        return true;
      case 'leave-match':
        this.room.leaveMatch(this.id);
        return true;
      case 'act': {
        const action = readAction(message.a);
        if (!action) return false;
        this.room.act(this.id, action);
        return true;
      }
      case 'chat': {
        const said = cleanChat(message.text);
        if (said) this.room.say(this.id, said, now);
        return true;
      }
      default:
        return false;
    }
  }

  /** `left` when the player closed the game, and not when the network failed. */
  close(left: boolean, now: number): void {
    if (this.id !== null) this.room.lose(this.id, this.peer, left, now);
    this.id = null;
  }

  private refuse(why: 'full' | 'version'): false {
    send(this.peer, { t: 'refused', why });
    return false;
  }
}
