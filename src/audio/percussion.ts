import type { Instrument } from '../../shared/samba.ts';
import { Recordings } from './recordings.ts';

export const RATE = 32_000;
type Drum = Exclude<Instrument, 'guitar' | 'cavaco'>;

/** One sound, written sample by sample: `t` is in seconds, and `noise` goes from -1 to 1. */
function write(length: number, wave: (t: number, noise: number) => number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(RATE * length));
  // Always the same noise, so a beat always sounds the same.
  let seed = 7919;
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 16807) % 2147483647;
    const left = (out.length - i) / (RATE * 0.02);
    out[i] = wave(i / RATE, seed / 1073741823 - 1) * Math.min(1, left);
  }
  return out;
}
const TAU = Math.PI * 2;
const fall = (t: number, seconds: number): number => Math.exp(-t / seconds);
/** A skin: it starts higher, and settles on its note. */
const skin = (t: number, f: number, rise: number): number => Math.sin(TAU * (f * t + f * rise * 0.02 * (1 - fall(t, 0.02))));

/** The small cymbals of the pandeiro. */
function jingles(t: number, noise: number): number {
  let sum = 0;
  for (const f of [5230, 6410, 7350, 8890, 10_370]) sum += Math.sin(TAU * f * t + 2 * noise);
  return sum * 0.12;
}
const bell = (f: number, seconds: number): Float32Array<ArrayBuffer> =>
  write(0.7, (t) => (Math.sin(TAU * f * t) * fall(t, seconds) + 0.55 * Math.sin(TAU * f * 1.51 * t) * fall(t, seconds * 0.6) + 0.35 * Math.sin(TAU * f * 2.67 * t) * fall(t, seconds * 0.3)) * 0.34);

/** The rubbed stick of the cuíca: a voice that slides from one note to another. */
function rubbed(from: number, to: number, length: number): Float32Array<ArrayBuffer> {
  let phase = 0;
  return write(length, (t, noise) => {
    const f = from * (to / from) ** Math.min(1, (t / length) * 1.3) * (1 + 0.012 * Math.sin(TAU * 27 * t));
    phase += f / RATE;
    const voice = Math.sin(TAU * phase) + 0.45 * Math.sin(TAU * 2 * phase) + 0.22 * Math.sin(TAU * 3 * phase);
    return Math.min(1, t / 0.015) * Math.min(1, (length - t) / 0.05) * (voice * 0.36 + noise * 0.03);
  });
}

/** Sounds for when there is no recording. */
const SOUNDS: Record<Drum, (() => Float32Array<ArrayBuffer>)[]> = {
  surdo: [
    () => write(1, (t, n) => 0.95 * skin(t, 62, 1.2) * fall(t, 0.26) + 0.3 * skin(t, 124, 1) * fall(t, 0.06) + 0.16 * n * fall(t, 0.006)),
    () => write(0.25, (t, n) => 0.7 * skin(t, 70, 1.2) * fall(t, 0.045) + 0.2 * n * fall(t, 0.008)),
    () => write(0.8, (t, n) => 0.85 * skin(t, 84, 1.2) * fall(t, 0.18) + 0.28 * skin(t, 168, 1) * fall(t, 0.05) + 0.16 * n * fall(t, 0.006)),
  ],
  pandeiro: [
    () => write(0.4, (t, n) => 0.75 * skin(t, 108, 1.5) * fall(t, 0.09) + 0.3 * jingles(t, n) * fall(t, 0.05)),
    () => write(0.2, (t, n) => 0.62 * jingles(t, n) * fall(t, 0.035) + 0.06 * n * fall(t, 0.01)),
    () => write(0.3, (t, n) => 0.75 * n * fall(t, 0.012) + 0.5 * skin(t, 330, 1) * fall(t, 0.03) + 0.6 * jingles(t, n) * fall(t, 0.06)),
    () => write(0.6, (t, n) => (0.75 * jingles(t, n) + 0.05 * n) * (0.55 + 0.45 * Math.sin(TAU * 26 * t)) * Math.min(1, t / 0.05) * Math.min(1, (0.6 - t) / 0.2)),
  ],
  tamborim: [
    () => write(0.18, (t, n) => 0.6 * skin(t, 760, 0.6) * fall(t, 0.035) + 0.3 * Math.sin(TAU * 1390 * t) * fall(t, 0.015) + 0.45 * n * fall(t, 0.004)),
    () => write(0.1, (t, n) => 0.45 * skin(t, 930, 0.4) * fall(t, 0.012) + 0.3 * n * fall(t, 0.004)),
    () => write(0.32, (t, n) => {
      const u = t % 0.075;
      return (0.6 * skin(u, 760, 0.6) * fall(u, 0.025) + 0.4 * n * fall(u, 0.004)) * (0.6 + 0.4 * Math.min(1, t / 0.2));
    }),
  ],
  cuica: [() => rubbed(610, 640, 0.17), () => rubbed(400, 385, 0.2), () => rubbed(390, 700, 0.34), () => rubbed(680, 360, 0.36)],
  agogo: [() => bell(1180, 0.16), () => bell(790, 0.2)],
  timbal: [
    () => write(0.6, (t, n) => 0.8 * skin(t, 116, 1) * fall(t, 0.12) + 0.12 * n * fall(t, 0.005)),
    () => write(0.3, (t, n) => 0.6 * skin(t, 427, 0.6) * fall(t, 0.05) + 0.2 * n * fall(t, 0.005)),
    () => write(0.3, (t, n) => 0.5 * n * fall(t, 0.02) + 0.45 * skin(t, 860, 0.5) * fall(t, 0.03)),
  ],
  atabaque: [
    () => write(0.7, (t, n) => 0.85 * skin(t, 81, 1) * fall(t, 0.13) + 0.1 * n * fall(t, 0.006)),
    () => write(0.6, (t, n) => 0.7 * skin(t, 164, 0.8) * fall(t, 0.12) + 0.12 * n * fall(t, 0.005)),
    () => write(0.6, (t, n) => 0.7 * skin(t, 215, 0.8) * fall(t, 0.11) + 0.14 * n * fall(t, 0.005)),
  ],
};

/** Null when the instrument has no such beat, because the number comes from the network. */
export const beat = (drum: Drum, hit: number): Float32Array<ArrayBuffer> | null => SOUNDS[drum][hit]?.() ?? null;
/** The recordings of the beats, in the same order. The beats of one instrument already have the right level beside each other. */
export const beatPath = (drum: Drum, hit: number): string => `sounds/percussion/${drum}${hit}.mp3`;
export const BEAT_PATHS = (Object.keys(SOUNDS) as Drum[]).flatMap((drum) => SOUNDS[drum].map((_, hit) => beatPath(drum, hit)));
/** How loud each one is beside the others. */
export const LOUDNESS: Record<Drum, number> = { surdo: 1.1, pandeiro: 0.62, tamborim: 0.4, cuica: 0.36, agogo: 0.36, timbal: 0.8, atabaque: 0.9 };
const RECORDED: Record<Drum, number> = { surdo: 1.8, pandeiro: 0.66, tamborim: 0.68, cuica: 0.68, agogo: 0.75, timbal: 0.8, atabaque: 1 };

/** Everything that is beaten or rubbed, from recordings. Until they arrive, each sound is made the first time that it is heard. */
export class Percussion {
  private readonly made = new Map<string, AudioBuffer | null>();
  private readonly recordings: Recordings;
  private readonly ctx: AudioContext;
  private readonly to: AudioNode;

  constructor(ctx: AudioContext, to: AudioNode) {
    this.ctx = ctx;
    this.to = to;
    this.recordings = new Recordings(ctx, BEAT_PATHS);
  }

  play(drum: Drum, hit: number, volume: number, pan: number, when: number): void {
    const { ctx, made } = this, key = drum + hit;
    const recording = this.recordings.get(beatPath(drum, hit));
    let buffer = recording?.buffer ?? made.get(key);
    if (buffer === undefined) {
      const wave = beat(drum, hit);
      buffer = wave && ctx.createBuffer(1, wave.length, RATE);
      if (wave) buffer!.copyToChannel(wave, 0);
      made.set(key, buffer);
    }
    if (!buffer) return;
    const source = new AudioBufferSourceNode(ctx, { buffer });
    source.connect(new GainNode(ctx, { gain: volume * (recording ? RECORDED : LOUDNESS)[drum] * (0.85 + Math.random() * 0.25) })).connect(new StereoPannerNode(ctx, { pan })).connect(this.to);
    source.start(when, recording?.from ?? 0);
  }
}
