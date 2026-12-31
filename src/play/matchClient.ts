import { Matches } from '../../shared/matches.ts';
import type { Match, MatchAction, MatchKind, MatchMessage } from '../../shared/matches.ts';
import type { Tile } from '../../shared/domino.ts';
import type { ClientMessage } from '../../shared/protocol.ts';

/** This player, while there is no server. */
const ALONE = 1;

/** The matches of the city, from the server or, without one, from this same game. */
export class MatchClient {
  readonly all = new Map<number, Match>();
  hand: Tile[] = [];
  private self = ALONE;
  private online = false;
  private local: Matches;
  private readonly nick: () => string;
  private readonly send: (message: ClientMessage) => void;
  private readonly clock: () => number;

  constructor(send: (message: ClientMessage) => void, clock: () => number, nick: () => string) {
    this.send = send;
    this.clock = clock;
    this.nick = nick;
    this.local = this.alone();
  }

  private alone(): Matches {
    return new Matches({ where: () => null, nick: () => this.nick(), tell: (_, m) => this.hear(m), all: (m) => this.hear(m) });
  }

  get me(): number {
    return this.self;
  }

  /** The match that this player is in. */
  get mine(): Match | null {
    return [...this.all.values()].find((m) => m.people.some((p) => p.id === this.self)) ?? null;
  }

  /** In the middle of something with others, that a change of room would end. */
  get isTied(): boolean {
    return this.online && this.mine !== null;
  }

  connected(id: number): void {
    if (!this.online) this.local = this.alone();
    this.all.clear();
    this.online = true;
    this.self = id;
  }

  disconnected(): void {
    if (!this.online) return;
    this.online = false;
    this.self = ALONE;
    this.all.clear();
    this.local = this.alone();
  }

  hear(message: MatchMessage): void {
    if (message.t === 'match') this.all.set(message.m.id, message.m);
    else if (message.t === 'unmatch') this.all.delete(message.id);
    else this.hand = message.tiles;
  }

  join(kind: MatchKind, variant: number): void {
    if (this.online) this.send({ t: 'join-match', kind, variant });
    else this.local.join(ALONE, kind, variant, this.clock());
  }

  begin(): void {
    if (this.online) this.send({ t: 'begin-match' });
    else this.local.begin(ALONE, this.clock());
  }

  leave(): void {
    if (this.online) this.send({ t: 'leave-match' });
    else this.local.leave(ALONE, this.clock());
  }

  act(a: MatchAction): void {
    if (this.online) this.send({ t: 'act', a });
    else this.local.act(ALONE, a, this.clock());
  }

  update(): void {
    if (!this.online) this.local.tick(this.clock());
  }

  /** Those who wait for others to join. */
  waiting(kind: MatchKind, variant?: number): Match | undefined {
    return [...this.all.values()].find((m) => m.kind === kind && m.phase === 'open' && (variant === undefined || m.variant === variant));
  }
}
