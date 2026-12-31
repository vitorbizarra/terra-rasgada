/* Block dominoes for four, everybody for themselves. Nothing here knows about the screen. */
export type Tile = readonly [number, number];
export const HAND = 7;
export const PLAYERS = 4;
export type End = 'left' | 'right';

export interface DominoState {
  /** One hand for each player. */
  hands: Tile[][];
  /** The table, from left to right. Each tile is already turned: its second number touches the next one. */
  line: Tile[];
  turn: number;
  /** How many passed in a row. */
  passed: number;
  winner: number | null;
  /** Nobody could play any more. */
  blocked: boolean;
}

export function deal(random: () => number): DominoState {
  const all: Tile[] = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) all.push([a, b]);
  for (let i = all.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [all[i], all[k]] = [all[k]!, all[i]!];
  }
  const hands = Array.from({ length: PLAYERS }, (_, p) => all.slice(p * HAND, (p + 1) * HAND));
  // Whoever has the double six starts.
  return { hands, line: [], turn: hands.findIndex((h) => h.some(([a, b]) => a === 6 && b === 6)), passed: 0, winner: null, blocked: false };
}

/** Where a tile fits. An empty table takes it on the right. */
export function endsFor([a, b]: Tile, line: readonly Tile[]): End[] {
  if (!line.length) return ['right'];
  const left = line[0]![0], right = line.at(-1)![1];
  const ends: End[] = [];
  if (a === left || b === left) ends.push('left');
  if (a === right || b === right) ends.push('right');
  return ends;
}
const isFirst = (s: DominoState): boolean => s.line.length === 0;
export const canPlay = (s: DominoState, tile: Tile, end: End): boolean => endsFor(tile, s.line).includes(end) && (!isFirst(s) || (tile[0] === 6 && tile[1] === 6));
export const pips = (hand: readonly Tile[]): number => hand.reduce((n, [a, b]) => n + a + b, 0);

/** Plays a tile of the hand whose turn it is. False when it does not fit. Whoever cannot play is skipped by `pass`. */
export function put(s: DominoState, index: number, end: End): boolean {
  const hand = s.hands[s.turn]!, tile = hand[index];
  if (s.winner !== null || !tile || !canPlay(s, tile, end)) return false;
  const [a, b] = tile;
  if (!s.line.length) s.line.push(tile);
  else if (end === 'left') s.line.unshift(b === s.line[0]![0] ? tile : [b, a]);
  else s.line.push(a === s.line.at(-1)![1] ? tile : [b, a]);
  hand.splice(index, 1);
  s.passed = 0;
  if (!hand.length) s.winner = s.turn;
  else s.turn = (s.turn + 1) % PLAYERS;
  return true;
}

export const mustPass = (s: DominoState): boolean => s.winner === null && !s.hands[s.turn]!.some((t) => endsFor(t, s.line).length > 0);

export function pass(s: DominoState): void {
  s.turn = (s.turn + 1) % PLAYERS;
  if (++s.passed < PLAYERS) return;
  // Blocked: the lightest hand wins.
  s.blocked = true;
  s.winner = s.hands.map((h, i) => ({ i, n: pips(h) })).sort((x, y) => x.n - y.n)[0]!.i;
}

/** The heaviest tile that fits, which is how most people play. */
export function botPlay(s: DominoState, random: () => number): { index: number; end: End } | null {
  const moves = s.hands[s.turn]!.flatMap((tile, index) => (['left', 'right'] as const).filter((end) => canPlay(s, tile, end)).map((end) => ({ index, end, weight: tile[0] + tile[1] + (tile[0] === tile[1] ? 3 : 0) + random() * 2 })));
  return moves.sort((a, b) => b.weight - a.weight)[0] ?? null;
}
