import { SONGS, hitAt } from '../../shared/samba.ts';
import type { Instrument } from '../../shared/samba.ts';

/** Somebody who plays a song. */
export interface Musician { id: number; song: number; instrument: Instrument }
/** `delay` is in seconds from now. */
export interface Hit { id: number; instrument: Instrument; code: number; delay: number }

/** Seconds that are prepared ahead, so that a slow frame does not break the rhythm. */
export const AHEAD = 0.12;

/** Follows the songs. `clock` is the time of the server in seconds, the same for everybody. */
export class Band {
  private readonly next = new Map<number, { song: number; instrument: Instrument; step: number }>();

  play(clock: number, musicians: readonly Musician[]): Hit[] {
    const hits: Hit[] = [];
    for (const id of this.next.keys()) if (!musicians.some((m) => m.id === id)) this.next.delete(id);
    for (const { id, song, instrument } of musicians) {
      const length = SONGS[song - 1]?.step;
      if (!length) continue;
      const now = Math.ceil(clock / length), last = Math.floor((clock + AHEAD) / length);
      let at = this.next.get(id);
      // After a pause, or when the clock changes, it goes on from now.
      if (!at || at.song !== song || at.instrument !== instrument || at.step < now - 1 || at.step > last + 2) this.next.set(id, (at = { song, instrument, step: now }));
      for (; at.step <= last; at.step++) {
        const code = hitAt(song, instrument, at.step);
        if (code !== null) hits.push({ id, instrument, code, delay: Math.max(0, at.step * length - clock) });
      }
    }
    return hits;
  }
}
