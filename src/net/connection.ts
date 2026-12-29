import type { Look } from '../../shared/look.ts';
import { PROTOCOL, SEND_RATE } from '../../shared/protocol.ts';
import type { ClientMessage, NetState, ServerMessage } from '../../shared/protocol.ts';

export interface Profile { nick: string; look: Look }
export type NetStatus = 'connecting' | 'online' | 'offline' | 'full' | 'version';

const FIRST_WAIT = 1000;
const LONGEST_WAIT = 30_000;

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
  private socket: WebSocket | null = null;
  private profile: Profile | null = null;
  private wait = FIRST_WAIT;
  private online = false;
  private lastSent = 0;
  private lastState = '';
  private readonly url: string;
  private readonly onMessage: (message: ServerMessage) => void;
  private readonly onStatus: (status: NetStatus) => void;

  constructor(url: string, onMessage: (message: ServerMessage) => void, onStatus: (status: NetStatus) => void) {
    this.url = url;
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  /** Joins the others, or tells them about a new nick or look. */
  setProfile(profile: Profile): void {
    const known = this.profile;
    this.profile = profile;
    if (!known) this.open();
    else if (this.online) this.send({ t: 'look', ...profile });
  }

  /** Call in every frame. Only sends what changed, a few times per second. `read` fills the state. */
  update(now: number, read: () => NetState): void {
    if (!this.online || now - this.lastSent < 1000 / SEND_RATE) return;
    this.lastSent = now;
    const s = read().map((n) => Math.round(n * 1000) / 1000);
    const text = JSON.stringify({ t: 'state', s } satisfies ClientMessage);
    if (text === this.lastState) return;
    this.lastState = text;
    this.socket!.send(text);
  }

  private open(): void {
    this.onStatus('connecting');
    let refused = false;
    const socket = (this.socket = new WebSocket(this.url));
    socket.addEventListener('open', () => this.send({ t: 'join', v: PROTOCOL, ...this.profile! }));
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage;
      if (message.t === 'refused') {
        refused = true;
        this.onStatus(message.why);
        return;
      }
      if (message.t === 'welcome') {
        this.online = true;
        this.wait = FIRST_WAIT;
        this.lastState = '';
        this.onStatus('online');
      }
      this.onMessage(message);
    });
    socket.addEventListener('close', () => {
      this.online = false;
      if (!refused) this.onStatus('offline');
      setTimeout(() => this.open(), refused ? LONGEST_WAIT : this.wait);
      this.wait = Math.min(LONGEST_WAIT, this.wait * 2);
    });
  }

  private send(message: ClientMessage): void {
    this.socket!.send(JSON.stringify(message));
  }
}
