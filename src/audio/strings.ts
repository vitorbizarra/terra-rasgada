import { CHORDS, readStrum } from '../../shared/things.ts';
import { Recordings } from './recordings.ts';

/** Open strings of the cavaquinho. */
const CAVACO = [62, 67, 71, 74];
/** On each string, the first note from the open one that belongs to the chord. The last string goes up to a note that is missing. */
export function cavacoNotes(chord: number): number[] {
  const wanted = new Set(CHORDS[chord]!.notes.map((n) => n % 12));
  const up = (note: number, to: ReadonlySet<number>): number => {
    while (!to.has(note % 12)) note++;
    return note;
  };
  const notes = CAVACO.map((open) => up(open, wanted));
  const missing = new Set([...wanted].filter((w) => !notes.some((n) => n % 12 === w)));
  if (missing.size) notes[3] = up(notes[3]!, missing);
  return notes;
}

/** Folder of the recordings of each one. The guitar has nylon strings, and the cavaquinho has steel ones. */
export type Recorded = 'nylon' | 'steel';
export const recordedNotes = (kind: Recorded): number[] =>
  [...new Set(CHORDS.flatMap((c, i) => (kind === 'nylon' ? [...c.notes] : cavacoNotes(i))))].sort((a, b) => a - b);
export const recordingPath = (kind: Recorded, note: number): string => `sounds/${kind}/${note}.mp3`;

const RATE = 22_050;
const LENGTH = 2.4;
/** Seconds between the strings. */
const GAP = { strum: 0.016, pick: 0.15 } as const;

/** One plucked string, for when there is no recording: a burst of noise that goes around and loses its brightness. */
export function pluck(note: number): Float32Array<ArrayBuffer> {
  const frequency = 440 * 2 ** ((note - 69) / 12);
  // The filter below delays the sound by half a sample.
  const period = RATE / frequency - 0.5, whole = Math.floor(period), part = period - whole;
  const out = new Float32Array(Math.round(RATE * LENGTH));
  // Always the same noise, so a note always sounds the same.
  let seed = note * 7919, soft = 0;
  for (let i = 0; i <= whole + 1; i++) {
    seed = (seed * 16807) % 2147483647;
    soft += ((seed / 1073741823 - 1) - soft) * 0.55;
    out[i] = soft;
  }
  const keep = 0.001 ** (1 / (frequency * (1.5 + 90 / frequency)));
  let before = 0;
  for (let i = whole + 2; i < out.length; i++) {
    const now = out[i - whole]! * (1 - part) + out[i - whole - 1]! * part;
    out[i] = keep * 0.5 * (now + before);
    before = now;
  }
  const fade = RATE * 0.2;
  for (let i = 0; i < fade; i++) out[out.length - 1 - i]! *= i / fade;
  return out;
}

/** How long each one rings, in seconds. The body of the cavaquinho is small and holds the sound for less time. */
const RING = { nylon: 1.1, steel: 0.45 } as const;
/** So that the strings do not cover the drums. */
const LOUDNESS = { nylon: 0.62, steel: 0.5 } as const;

/** The guitar and the cavaquinho, from recordings of each note. Until they arrive, the strings are made here. */
export class Strings {
  private readonly notes = new Map<number, AudioBuffer>();
  private readonly recordings: Recordings;
  private readonly outs: Record<Recorded, AudioNode>;
  private readonly body: BiquadFilterNode;
  private readonly ctx: AudioContext;

  constructor(ctx: AudioContext, to: AudioNode) {
    this.ctx = ctx;
    this.body = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 190, Q: 0.9, gain: 5 });
    this.body.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 4600 })).connect(to);
    // The small box of the cavaquinho has no low notes, and is brighter than a guitar.
    const small = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 260 });
    small.connect(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 750, Q: 0.8, gain: 3 }))
      .connect(new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 3000, gain: 4 })).connect(to);
    this.outs = { nylon: new GainNode(ctx), steel: small };
    this.outs.nylon.connect(to);
    this.recordings = new Recordings(ctx, (['nylon', 'steel'] as const).flatMap((kind) => recordedNotes(kind).map((note) => recordingPath(kind, note))));
  }

  play(code: number, volume: number, pan: number, when: number, small: boolean): void {
    const { ctx } = this;
    const { chord, touch } = readStrum(code);
    const kind: Recorded = small ? 'steel' : 'nylon';
    const made = new StereoPannerNode(ctx, { pan }), recorded = new StereoPannerNode(ctx, { pan });
    made.connect(this.body);
    recorded.connect(this.outs[kind]);
    (small ? cavacoNotes(chord) : CHORDS[chord]!.notes).forEach((note, i) => {
      const at = when + i * GAP[touch] * (small ? 0.6 : 1), loud = volume * (0.85 + Math.random() * 0.3);
      const recording = this.recordings.get(recordingPath(kind, note));
      if (recording) {
        const gain = new GainNode(ctx, { gain: loud * recording.level * LOUDNESS[kind] });
        gain.gain.setTargetAtTime(0, at + 0.05, RING[kind]);
        const source = new AudioBufferSourceNode(ctx, { buffer: recording.buffer });
        source.connect(gain).connect(recorded);
        source.start(at, recording.from);
        source.stop(at + RING[kind] * 6);
        return;
      }
      let buffer = this.notes.get(note);
      if (!buffer) {
        buffer = ctx.createBuffer(1, RATE * LENGTH, RATE);
        buffer.copyToChannel(pluck(note), 0);
        this.notes.set(note, buffer);
      }
      const source = new AudioBufferSourceNode(ctx, { buffer });
      source.connect(new GainNode(ctx, { gain: loud })).connect(made);
      source.start(at);
    });
  }
}
