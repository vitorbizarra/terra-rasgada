import type { Look } from './look.ts';
import type { MatchAction, MatchKind, MatchMessage } from './matches.ts';

/*
 * Messages between the game and the multiplayer server, in JSON. The server
 * only relays: each game simulates its own player and car. The exceptions are who sits
 * where, or two people could take the same seat, and the games of shared/matches.ts.
 */

/** Change it with any change to the messages or to the lists of looks. */
export const PROTOCOL = 10;
export const MULTIPLAYER_PATH = '/multiplayer';
/** Updates per second, in both directions. */
export const SEND_RATE = 15;
export const MAX_PLAYERS = 32;

/**
 * [driving, x, y, z, heading, in the air, car x, y, z, qx, qy, qz, qw, steer, braking, horn,
 * posture, act, item, song, bike, its x, y, z and heading]. Posture, act and item are positions in the lists of shared/things.ts,
 * and song is one of shared/samba.ts, from 1, when the instrument plays by itself.
 * `bike` is 1 when one is parked somewhere. On one, the posture says so, and it goes with the person.
 * The first position is that of the feet. Heights are those that are drawn.
 */
export type NetState = number[];
export const STATE = { driving: 0, x: 1, y: 2, z: 3, heading: 4, air: 5, carX: 6, carY: 7, carZ: 8, qx: 9, qy: 10, qz: 11, qw: 12, steer: 13, braking: 14, horn: 15, posture: 16, act: 17, item: 18, song: 19, bike: 20, bikeX: 21, bikeY: 22, bikeZ: 23, bikeHeading: 24 } as const;
export const STATE_LENGTH = 25;
/** How far from the centre of a car somebody can be to get in, with room for the delay of the network. */
export const RIDE_REACH = 9;
/** Somebody whose connection broke keeps the place for this long, in milliseconds. */
export const GRACE = 8000;
/** Nothing on the map is further than this from the origin. */
const FARTHEST = 5000;

export function isState(value: unknown): value is NetState {
  if (!Array.isArray(value) || value.length !== STATE_LENGTH) return false;
  if (!value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= FARTHEST)) return false;
  const q = Math.hypot(value[STATE.qx], value[STATE.qy], value[STATE.qz], value[STATE.qw]);
  return q > 0.9 && q < 1.1;
}

/** `car` is the id of its owner, and `seat` a position in the list of shared/seats.ts, from 1. */
export interface Ride { car: number; seat: number }

export interface PlayerInfo {
  id: number;
  nick: string;
  look: Look;
  state: NetState | null;
  ride: Ride | null;
}

/** A secret of each visit: with it, a new connection continues as the same person. */
export const isKey = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{16,64}$/.test(value);

export type ClientMessage =
  /** Before joining: asks which room this is, to look for the others when the host runs several servers. */
  | { t: 'peek' }
  | { t: 'join'; v: number; key: string; nick: string; look: Look }
  | { t: 'look'; nick: string; look: Look }
  | { t: 'state'; s: NetState }
  /** Asks for a seat in somebody's car, or gets out. The answer goes to everybody. */
  | { t: 'ride'; to: Ride | null }
  /** A chord, or a beat of a drum: see strumCode. */
  | { t: 'strum'; c: number }
  /** Joins a match that waits for people, or opens one. The variant is the course or the table. */
  | { t: 'join-match'; kind: MatchKind; variant: number }
  | { t: 'begin-match' }
  | { t: 'leave-match' }
  | { t: 'act'; a: MatchAction }
  | { t: 'chat'; text: string };

export type ServerMessage =
  | MatchMessage
  /**
   * `slot` is the lowest number that no other player has, used to spread the players at the start.
   * `time` is the clock of the server in milliseconds. `room` changes when it is another server,
   * where the same numbers are other people.
   */
  | { t: 'welcome'; room: string; id: number; slot: number; time: number; clock: number; nick: string; ride: Ride | null; players: PlayerInfo[] }
  | { t: 'room'; room: string; size: number }
  /** Somebody arrived, or changed the nick or the look. */
  | { t: 'player'; p: PlayerInfo }
  | { t: 'leave'; id: number }
  /** States that changed since the last one. */
  | { t: 'states'; time: number; s: [id: number, state: NetState][] }
  | { t: 'ride'; id: number; to: Ride | null }
  | { t: 'strum'; id: number; c: number }
  | { t: 'chat'; id: number; text: string }
  /** The last message was not sent, because there were too many. */
  | { t: 'slow' }
  | { t: 'refused'; why: 'full' | 'version' };
