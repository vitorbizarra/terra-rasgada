import type { Look } from './look.ts';

/*
 * Messages between the game and the multiplayer server, in JSON. The server
 * only relays: each game simulates its own player and car.
 */

/** Change it with any change to the messages or to the lists of looks. */
export const PROTOCOL = 1;
export const MULTIPLAYER_PATH = '/multiplayer';
/** Updates per second, in both directions. */
export const SEND_RATE = 15;
export const MAX_PLAYERS = 32;

/**
 * [driving, x, y, z, heading, in the air, car x, y, z, qx, qy, qz, qw, steer, braking].
 * The first position is that of the feet. Heights are those that are drawn.
 */
export type NetState = number[];
export const STATE = { driving: 0, x: 1, y: 2, z: 3, heading: 4, air: 5, carX: 6, carY: 7, carZ: 8, qx: 9, qy: 10, qz: 11, qw: 12, steer: 13, braking: 14 } as const;
export const STATE_LENGTH = 15;
/** Nothing on the map is further than this from the origin. */
const FARTHEST = 5000;

export function isState(value: unknown): value is NetState {
  if (!Array.isArray(value) || value.length !== STATE_LENGTH) return false;
  if (!value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= FARTHEST)) return false;
  const q = Math.hypot(value[STATE.qx], value[STATE.qy], value[STATE.qz], value[STATE.qw]);
  return q > 0.9 && q < 1.1;
}

export interface PlayerInfo {
  id: number;
  nick: string;
  look: Look;
  state: NetState | null;
}

export type ClientMessage =
  | { t: 'join'; v: number; nick: string; look: Look }
  | { t: 'look'; nick: string; look: Look }
  | { t: 'state'; s: NetState };

export type ServerMessage =
  /**
   * `slot` is the lowest number that no other player has, used to spread the players at the start.
   * `time` is the clock of the server in milliseconds.
   */
  | { t: 'welcome'; id: number; slot: number; time: number; nick: string; players: PlayerInfo[] }
  /** Somebody arrived, or changed the nick or the look. */
  | { t: 'player'; p: PlayerInfo }
  | { t: 'leave'; id: number }
  /** States that changed since the last one. */
  | { t: 'states'; time: number; s: [id: number, state: NetState][] }
  | { t: 'refused'; why: 'full' | 'version' };
