import { hash01 } from './attributes.ts';

/** Repeatable random numbers that depend only on the key. */
export function createRandom(key: string): () => number {
  let n = 0;
  return () => hash01(`${key}:${n++}`);
}

export function pick<T>(items: readonly T[], r: number): T {
  return items[Math.min(items.length - 1, Math.floor(r * items.length))]!;
}
