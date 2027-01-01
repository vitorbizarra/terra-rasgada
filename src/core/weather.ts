/*
 * Rain comes from the clock of the server, as the hour does, so everybody gets wet at the same
 * time and nothing has to be sent. Each stretch of time may have one shower.
 */
const STRETCH = 8 * 60;
/** How many stretches have rain. */
const CHANCE = 0.36;
/** Seconds for the rain to get as strong as it will be, and to stop. */
const EASE = 40;
/** Seconds for the ground to dry. */
const DRYING = 150;

/** Random and always the same for a number, from 0 to 1. */
function chance(n: number): number {
  let t = Math.imul((n | 0) ^ 0x5bd1e995, 0x27d4eb2d);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return ((t ^ (t >>> 13)) >>> 0) / 2 ** 32;
}

interface Shower { from: number; to: number; strength: number }
/** The shower of a stretch, in seconds from its start, or null. */
function showerOf(stretch: number): Shower | null {
  if (chance(stretch * 3) >= CHANCE) return null;
  const length = 150 + chance(stretch * 3 + 1) * 200, from = 10 + chance(stretch * 3 + 2) * (STRETCH - length - 20);
  return { from, to: from + length, strength: 0.55 + 0.45 * chance(stretch * 7 + 5) };
}

const level = ({ from, to, strength }: Shower, t: number): number => strength * Math.max(0, Math.min(1, (t - from) / EASE, (to - t) / EASE));

/** How much it rains at a time in seconds, from 0 to 1. */
export function rainAt(time: number): number {
  const stretch = Math.floor(time / STRETCH), shower = showerOf(stretch);
  return shower ? level(shower, time - stretch * STRETCH) : 0;
}

/** How wet the ground is, from 0 to 1. It takes some time to dry. */
export function wetAt(time: number): number {
  let wet = 0;
  for (let back = 0; back <= DRYING; back += 10) wet = Math.max(wet, rainAt(time - back) * (1 - back / DRYING));
  return Math.min(1, wet * 1.4);
}

/** Water under a level that goes up, stays and goes down, until `t`. */
function poured(s: Shower, t: number): number {
  const at = Math.max(0, Math.min(s.to - s.from, t - s.from)), flat = s.to - s.from - EASE;
  const up = Math.min(at, EASE) ** 2 / (2 * EASE), middle = Math.max(0, Math.min(at, flat) - EASE), down = Math.max(0, at - flat);
  return s.strength * (up + middle + down - down ** 2 / (2 * EASE));
}

const known = new Map<number, number>();
/** Stretches that are added together. The count starts again once in some weeks. */
const COUNTED = 4096;
/**
 * Seconds of rain so far, each one as strong as it was. Whoever runs from the rain is this much
 * further along, and the sum never goes back, so they never jump.
 */
export function rainedUntil(time: number): number {
  const stretch = Math.floor(time / STRETCH), first = stretch - (((stretch % COUNTED) + COUNTED) % COUNTED);
  let sum = known.get(stretch);
  if (sum === undefined) {
    sum = 0;
    for (let s = first; s < stretch; s++) {
      const shower = showerOf(s);
      if (shower) sum += poured(shower, STRETCH);
    }
    known.clear();
    known.set(stretch, sum);
  }
  const now = showerOf(stretch);
  return sum + (now ? poured(now, time - stretch * STRETCH) : 0);
}
