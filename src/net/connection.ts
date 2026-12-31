import type { Look } from '../../shared/look.ts';
import { PROTOCOL, SEND_RATE } from '../../shared/protocol.ts';
import type { ClientMessage, NetState, Ride, ServerMessage } from '../../shared/protocol.ts';

export interface Profile { nick: string; look: Look }
export type NetStatus = 'connecting' | 'online' | 'offline' | 'full' | 'version';

const FIRST_WAIT = 1000;
const LONGEST_WAIT = 30_000;
/** Some servers end every connection after five minutes, so a new one takes over before that. */
const RENEW = 240_000;
/** Between tries to renew, when they reach another server. */
const RENEW_AGAIN = 3000;
/**
 * A host may start several servers, each one with its own room. So each game looks at the
 * others now and then, more often at the beginning, and moves to the room with more people.
 */
const LOOK = { soon: 5000, later: 25_000, arriving: 60_000 };

export interface RoomSize { room: string; size: number }
/** Everybody ends up in the same room, because no two rooms are equal in this order. */
export const isBetterRoom = (other: RoomSize, own: RoomSize): boolean =>
  other.size > own.size || (other.size === own.size && other.room > own.room);
/** Without the page on screen for this long, the player leaves. */
const HIDDEN = 120_000;

/** Address of the server given by the page, or null to play alone. */
export function serverUrl(): string | null {
  const given = document.querySelector<HTMLMetaElement>('meta[name="multiplayer"]')?.content;
  if (!given) return null;
  const url = new URL(given, location.href);
  url.protocol = url.protocol.replace('http', 'ws');
  return url.href;
}

/** Talks to the server and reconnects by itself. The game never waits for it. */
export class Connection {
  /** The one in use. While it is renewed, a second one is on its way. */
  private socket: WebSocket | null = null;
  private profile: Profile | null = null;
  private wait = FIRST_WAIT;
  private lastSent = 0;
  private lastState = '';
  private timer = 0;
  private room = '';
  private joinedAt = 0;
  private arrivedAt = 0;
  private hiding = 0;
  /** Continues as the same person after a new connection. */
  private readonly key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
  private readonly url: string;
  /** People in the room, this one included. */
  private readonly people: () => number;
  /** In the middle of something that would end in another room, such as a ride. */
  private readonly isTied: () => boolean;
  private readonly onMessage: (message: ServerMessage) => void;
  private readonly onStatus: (status: NetStatus) => void;

  constructor(url: string, group: { people(): number; isTied(): boolean }, onMessage: (message: ServerMessage) => void, onStatus: (status: NetStatus) => void) {
    this.url = url;
    this.people = () => group.people();
    this.isTied = () => group.isTied();
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    document.addEventListener('visibilitychange', () => {
      clearTimeout(this.hiding);
      if (!this.profile) return;
      if (document.hidden) this.hiding = window.setTimeout(() => this.rest(), HIDDEN);
      else if (!this.socket) this.open();
    });
  }

  get online(): boolean {
    return this.socket !== null;
  }

  /** Joins the others, or tells them about a new nick or look. */
  setProfile(profile: Profile): void {
    const known = this.profile;
    this.profile = profile;
    if (!known) {
      this.onStatus('connecting');
      this.open();
    } else this.send({ t: 'look', ...profile });
  }

  /** What the matches have to say. */
  tell(message: ClientMessage): void {
    this.send(message);
  }

  ride(to: Ride | null): void {
    this.send({ t: 'ride', to });
  }

  strum(c: number): void {
    this.send({ t: 'strum', c });
  }

  /** False when there is nobody to hear it. */
  say(text: string): boolean {
    this.send({ t: 'chat', text });
    return this.online;
  }

  /** Call in every frame. Only sends what changed, a few times per second. `read` fills the state. */
  update(now: number, read: () => NetState): void {
    if (!this.socket || now - this.lastSent < 1000 / SEND_RATE) return;
    this.lastSent = now;
    const s = read().map((n) => Math.round(n * 1000) / 1000);
    const text = JSON.stringify({ t: 'state', s } satisfies ClientMessage);
    if (text === this.lastState) return;
    this.lastState = text;
    this.socket.send(text);
  }

  private later(milliseconds: number): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.open(), milliseconds);
  }

  private get renewing(): boolean {
    return performance.now() - this.joinedAt > RENEW;
  }

  /** Plans the next look at the rooms. */
  private next(): void {
    const arriving = performance.now() - this.arrivedAt < LOOK.arriving;
    // Not all at the same time, or they would only change places.
    const wait = this.renewing ? RENEW_AGAIN : (arriving ? LOOK.soon : LOOK.later) * (0.6 + 0.8 * Math.random());
    this.later(wait);
  }

  private rest(): void {
    clearTimeout(this.timer);
    const { socket } = this;
    this.socket = null;
    socket?.close(1000);
    this.onStatus('offline');
  }

  private open(): void {
    clearTimeout(this.timer);
    let refused = false;
    const socket = new WebSocket(this.url);
    const join = (): void => socket.send(JSON.stringify({ t: 'join', v: PROTOCOL, key: this.key, ...this.profile! } satisfies ClientMessage));
    socket.addEventListener('open', () => {
      if (this.socket) socket.send(JSON.stringify({ t: 'peek' } satisfies ClientMessage));
      else join();
    });
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage;
      if (message.t === 'refused') {
        refused = true;
        if (!this.socket) this.onStatus(message.why);
        return;
      }
      if (message.t === 'room') {
        const renewing = this.renewing;
        const own = message.room === this.room;
        if (!this.socket || (own ? renewing : !this.isTied() && isBetterRoom(message, { room: this.room, size: this.people() }))) join();
        else socket.close(1000);
        return;
      }
      if (message.t === 'welcome') {
        const old = this.socket;
        this.socket = socket;
        old?.close(1000);
        this.wait = FIRST_WAIT;
        this.lastState = '';
        this.joinedAt = performance.now();
        if (this.room !== message.room) this.arrivedAt = this.joinedAt;
        this.room = message.room;
        this.next();
        this.onStatus('online');
      }
      // What the old one still had to say is already known by the new one.
      if (this.socket === socket) this.onMessage(message);
    });
    socket.addEventListener('close', () => {
      if (this.socket === socket) {
        this.socket = null;
        // The place is kept for a few seconds, so the first try is at once and in silence.
        if (!document.hidden) this.later(100);
        return;
      }
      // An old one that was replaced, or somebody who left.
      if (this.socket) {
        this.next();
        return;
      }
      if (document.hidden) return;
      if (!refused) this.onStatus('offline');
      this.later(refused ? LONGEST_WAIT : this.wait);
      this.wait = Math.min(LONGEST_WAIT, this.wait * 2);
    });
  }

  private send(message: ClientMessage): void {
    this.socket?.send(JSON.stringify(message));
  }
}
