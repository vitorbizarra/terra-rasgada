import { cleanLook, cleanNick, MAX_NICK } from '../shared/look.ts';
import { MAX_PLAYERS, PROTOCOL, isState } from '../shared/protocol.ts';
import type { ClientMessage, NetState, PlayerInfo, ServerMessage } from '../shared/protocol.ts';

/** Other end of a connection. */
export interface Peer {
  send(text: string): void;
  /** Too far behind to receive more positions. */
  readonly busy?: boolean;
}

/** Messages that a game may send: a burst, and then this many per second. */
const BURST = 60;
const PER_SECOND = 30;

interface Member extends PlayerInfo { slot: number; changed: boolean; peer: Peer }

/** Everybody who is playing. Knows nothing about sockets, and trusts nothing that it receives. */
export class Room {
  private readonly members = new Map<number, Member>();
  private nextId = 1;

  get size(): number {
    return this.members.size;
  }

  connect(peer: Peer, now: number): Session {
    return new Session(this, peer, now);
  }

  add(peer: Peer, nick: unknown, look: unknown, now: number): number | null {
    if (this.members.size >= MAX_PLAYERS) return null;
    const used = new Set([...this.members.values()].map((m) => m.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const id = this.nextId++;
    const member: Member = { id, slot, nick: this.freeNick(nick, id), look: cleanLook(look), state: null, changed: false, peer };
    const players = [...this.members.values()].map(publicInfo);
    this.members.set(id, member);
    send(peer, { t: 'welcome', id, slot, time: Math.round(now), nick: member.nick, players });
    this.broadcast({ t: 'player', p: publicInfo(member) }, id);
    return id;
  }

  change(id: number, nick: unknown, look: unknown): void {
    const member = this.members.get(id)!;
    member.nick = this.freeNick(nick, id);
    member.look = cleanLook(look);
    // Everybody hears about it, the player included: the nick may have been taken.
    this.broadcast({ t: 'player', p: publicInfo(member) });
  }

  move(id: number, state: NetState): void {
    const member = this.members.get(id)!;
    member.state = state;
    member.changed = true;
  }

  remove(id: number): void {
    if (this.members.delete(id)) this.broadcast({ t: 'leave', id });
  }

  /** Sends the positions that changed. */
  tick(now: number): void {
    const s: [number, NetState][] = [];
    for (const m of this.members.values()) {
      if (m.changed) s.push([m.id, m.state!]);
      m.changed = false;
    }
    if (!s.length) return;
    const text = JSON.stringify({ t: 'states', time: Math.round(now), s } satisfies ServerMessage);
    for (const m of this.members.values()) if (!m.peer.busy) m.peer.send(text);
  }

  private broadcast(message: ServerMessage, except?: number): void {
    const text = JSON.stringify(message);
    for (const m of this.members.values()) if (m.id !== except) m.peer.send(text);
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

const publicInfo = ({ id, nick, look, state }: Member): PlayerInfo => ({ id, nick, look, state });
const send = (peer: Peer, message: ServerMessage): void => peer.send(JSON.stringify(message));

/** One connection, before and after joining the room. */
export class Session {
  private id: number | null = null;
  private allowance = BURST;
  private last: number;
  private readonly room: Room;
  private readonly peer: Peer;

  constructor(room: Room, peer: Peer, now: number) {
    this.room = room;
    this.peer = peer;
    this.last = now;
  }

  get joined(): boolean {
    return this.id !== null;
  }

  /** False when the connection has to be closed. `now` is in milliseconds. */
  receive(text: string, now: number): boolean {
    this.allowance = Math.min(BURST, this.allowance + ((now - this.last) / 1000) * PER_SECOND) - 1;
    this.last = now;
    if (this.allowance < 0) return false;
    let message: Partial<ClientMessage> | null;
    try {
      message = JSON.parse(text) as Partial<ClientMessage> | null;
    } catch {
      return false;
    }
    if (typeof message !== 'object' || message === null) return false;
    if (this.id === null) {
      if (message.t !== 'join') return false;
      if (message.v !== PROTOCOL) return this.refuse('version');
      this.id = this.room.add(this.peer, message.nick, message.look, now);
      return this.id === null ? this.refuse('full') : true;
    }
    if (message.t === 'state' && isState(message.s)) {
      this.room.move(this.id, message.s);
      return true;
    }
    if (message.t !== 'look') return false;
    this.room.change(this.id, message.nick, message.look);
    return true;
  }

  close(): void {
    if (this.id !== null) this.room.remove(this.id);
    this.id = null;
  }

  private refuse(why: 'full' | 'version'): false {
    send(this.peer, { t: 'refused', why });
    return false;
  }
}
