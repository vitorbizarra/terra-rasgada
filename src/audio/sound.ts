import type { Instrument } from '../../shared/samba.ts';
import { Percussion } from './percussion.ts';
import { Strings } from './strings.ts';
import { CALL_KINDS, babble, call } from './voices.ts';

/*
 * The sounds of the game, made by the browser as it plays. Only the instruments
 * come from recordings: see recordings.ts.
 */

/** Notes of each horn, in hertz. The last kind plays them one after the other. */
const HORNS = {
  usual: [415, 523],
  deep: [233, 294],
  beep: [880, 1109],
  truck: [139, 175, 208],
  tune: [523, 659, 784, 1047, 784, 659],
} as const;
export type Horn = keyof typeof HORNS;
/** Seconds of each note of the tune. */
const BEAT = 0.13;

/** A car that can be heard. */
export interface AudibleCar { x: number; z: number; speed: number; throttle: number; horn: boolean; voice: Horn; running: boolean }

export interface Scene {
  /** Where the player is, and where the camera looks. */
  x: number;
  z: number;
  yaw: number;
  paused: boolean;
  /** Null inside a car. */
  walk: { speed: number; grounded: boolean; soft: boolean } | null;
  /** The car that the player is in. */
  car: AudibleCar | null;
  slip: number;
  impact: number;
  /** Trees nearby, from 0 to 1. */
  leaves: number;
  /** From 0 to 1. */
  night: number;
  /** From 0 to 1, and whether there is a roof over the player. */
  rain: number;
  covered: boolean;
  others: AudibleCar[];
  /** People who talk, at a place. */
  talk: readonly { x: number; z: number; level: number }[];
}

export type Effect = 'door' | 'click' | 'message' | 'arrive' | 'jump' | 'refused' | 'sip' | 'bite' | 'sniff' | 'coin' | 'shutter' | 'drop' | 'bell';

const HEARD = 70;
export const MUSIC_HEARD = 45;
/** The bell goes over the roofs, and a call along a street. */
const BELL_HEARD = 420;
const CALL_HEARD = 55;
/** Seconds between two strokes, and metres that a sound goes in one. */
const STROKE = 1.9;
const FAST = 340;
/** Enough for voices, and quicker to make. */
const VOICE_RATE = 22_050;
const VOICES = 3;
/** Speeds at which the gears change, in m/s. */
const GEARS = [0, 5, 10, 16, 22, 40];

/** Number of the gear and how far the engine is through it, from 0 to 1. */
export function gearAt(speed: number): { gear: number; turn: number } {
  const v = Math.abs(speed);
  let gear = 1;
  while (gear < GEARS.length - 1 && v >= GEARS[gear]!) gear++;
  const low = GEARS[gear - 1]!, high = GEARS[gear]!;
  return { gear, turn: Math.min(1, (v - low) / (high - low)) };
}

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private volume: number;
  private strings!: Strings;
  private percussion!: Percussion;
  private own!: Engine;
  private around: Engine[] = [];
  private skid!: GainNode;
  private wind!: GainNode;
  private street!: GainNode;
  private rustle!: GainNode;
  /** Drops close by, and the roar of all of them. */
  private drops!: GainNode;
  private shower!: GainNode;
  private talkers: { gain: GainNode; pan: StereoPannerNode }[] = [];
  private calls: AudioBuffer[] = [];
  private nextThunder = 20;
  private walked = 0;
  private wasGrounded = true;
  private nextBird = 2;
  private lastImpact = 0;

  constructor(volume: number) {
    this.volume = volume;
  }

  /** Browsers only allow sound after a click. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.master = ctx.createGain();
    this.master.gain.value = this.volume ** 2;
    const limit = ctx.createDynamicsCompressor();
    this.master.connect(limit).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.strings = new Strings(ctx, this.master);
    this.percussion = new Percussion(ctx, this.master);
    this.own = new Engine(ctx, this.master, this.noise);
    this.around = Array.from({ length: VOICES }, () => new Engine(ctx, this.master, this.noise));
    this.skid = this.loop('bandpass', 1500, 3);
    this.wind = this.loop('lowpass', 500, 0.4);
    this.street = this.loop('lowpass', 130, 0.5);
    this.rustle = this.loop('bandpass', 4200, 0.5);
    this.drops = this.loop('highpass', 3800, 0.3);
    this.shower = this.loop('lowpass', 900, 0.3);
    // Not in the click that starts the game.
    setTimeout(() => this.gather(ctx), 400);
  }

  private gather(ctx: AudioContext): void {
    const buffer = (wave: Float32Array): AudioBuffer => {
      const made = ctx.createBuffer(1, wave.length, VOICE_RATE);
      made.getChannelData(0).set(wave);
      return made;
    };
    const crowd = buffer(babble(VOICE_RATE, 9, 9, Math.random));
    this.calls = Array.from({ length: CALL_KINDS * 2 }, (_, i) => buffer(call(VOICE_RATE, i, i < CALL_KINDS ? 150 : 235, Math.random)));
    this.talkers = [0, 1].map((i) => {
      const source = new AudioBufferSourceNode(ctx, { buffer: crowd, loop: true, playbackRate: i ? 1.06 : 1 }), gain = new GainNode(ctx, { gain: 0 }), pan = new StereoPannerNode(ctx);
      source.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2600 })).connect(gain).connect(pan).connect(this.master);
      source.start(0, i * 4);
      return { gain, pan };
    });
  }

  /** The bell of the Catedral. */
  toll(strokes: number, at: { x: number; z: number }, scene: { x: number; z: number; yaw: number }): void {
    const d = Math.hypot(at.x - scene.x, at.z - scene.z);
    if (!this.ctx || d > BELL_HEARD) return;
    const volume = 0.2 / (1 + (d / 60) ** 1.25), pan = this.panTo(at, d, scene) * 0.7;
    // Hum, prime, tierce, quint and nominal. The high ones end first, and do not come so far.
    for (let i = 0; i < strokes; i++) for (const [ratio, level, length] of [[0.5, 0.55, 5], [1, 0.8, 3.6], [1.19, 0.6, 2.8], [1.5, 0.3, 2], [2, 0.7, 1.7], [2.67, 0.25 / (1 + d / 80), 0.9], [4.1, 0.18 / (1 + d / 50), 0.35]] as const) {
      this.tone('sine', 294 * ratio, 293 * ratio, volume * level, length, i * STROKE + d / FAST, pan);
    }
  }

  /** Somebody at the fair calls. */
  cry(kind: number, at: { x: number; z: number }, scene: { x: number; z: number; yaw: number }): void {
    const { ctx } = this, buffer = this.calls[kind % Math.max(1, this.calls.length)], d = Math.hypot(at.x - scene.x, at.z - scene.z);
    if (!ctx || !buffer || d > CALL_HEARD) return;
    const source = new AudioBufferSourceNode(ctx, { buffer });
    source.connect(new GainNode(ctx, { gain: 0.5 / (1 + (d / 9) ** 1.6) })).connect(new StereoPannerNode(ctx, { pan: this.panTo(at, d, scene) })).connect(this.master);
    source.start();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    // Ears are not linear.
    if (this.ctx) this.master.gain.setTargetAtTime(volume ** 2, this.ctx.currentTime, 0.03);
  }

  private loop(type: BiquadFilterType, frequency: number, q: number): GainNode {
    const ctx = this.ctx!;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const gain = new GainNode(ctx, { gain: 0 });
    source.connect(new BiquadFilterNode(ctx, { type, frequency, Q: q })).connect(gain).connect(this.master);
    source.start(0, Math.random());
    return gain;
  }

  /** Short noise through a filter: steps, doors, blows. */
  private burst(type: BiquadFilterType, frequency: number, q: number, volume: number, length: number, pan = 0): void {
    const ctx = this.ctx!, t = ctx.currentTime;
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noise });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(new BiquadFilterNode(ctx, { type, frequency, Q: q })).connect(gain).connect(new StereoPannerNode(ctx, { pan })).connect(this.master);
    source.start(t, Math.random() * 1.5, length);
  }

  private tone(type: OscillatorType, from: number, to: number, volume: number, length: number, delay = 0, pan = 0): void {
    const ctx = this.ctx!, t = ctx.currentTime + delay;
    const source = new OscillatorNode(ctx, { type, frequency: from });
    source.frequency.setValueAtTime(from, t);
    source.frequency.exponentialRampToValueAtTime(to, t + length);
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.012, length / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(gain).connect(new StereoPannerNode(ctx, { pan })).connect(this.master);
    source.start(t);
    source.stop(t + length);
  }

  play(effect: Effect): void {
    if (!this.ctx) return;
    if (effect === 'door') {
      this.burst('lowpass', 420, 1, 0.9, 0.16);
      this.burst('bandpass', 2300, 2, 0.25, 0.05);
      this.tone('sine', 95, 48, 0.5, 0.14);
    } else if (effect === 'click') this.tone('triangle', 660, 520, 0.12, 0.06);
    else if (effect === 'message') {
      this.tone('sine', 740, 740, 0.1, 0.09);
      this.tone('sine', 988, 988, 0.1, 0.14, 0.07);
    } else if (effect === 'arrive') {
      this.tone('sine', 523, 523, 0.09, 0.14);
      this.tone('sine', 784, 784, 0.09, 0.22, 0.11);
    } else if (effect === 'jump') this.burst('bandpass', 700, 0.8, 0.16, 0.12);
    else if (effect === 'sip') {
      this.burst('bandpass', 1900, 5, 0.12, 0.32);
      this.tone('sine', 210, 120, 0.12, 0.14, 0.45);
    } else if (effect === 'bite') {
      this.burst('highpass', 2600, 1, 0.22, 0.07);
      this.burst('bandpass', 1300, 2, 0.3, 0.12);
    } else if (effect === 'sniff') this.burst('bandpass', 3100, 1.5, 0.07, 0.4);
    else if (effect === 'coin') {
      this.tone('triangle', 1319, 1319, 0.12, 0.08);
      this.tone('triangle', 1976, 1976, 0.12, 0.3, 0.07);
    } else if (effect === 'shutter') {
      this.burst('highpass', 2200, 1, 0.3, 0.03);
      this.tone('square', 1400, 700, 0.05, 0.04, 0.07);
    } else if (effect === 'drop') this.burst('lowpass', 600, 1.2, 0.5, 0.12);
    else if (effect === 'bell') this.bell(0.13, 0);
    else this.tone('square', 170, 140, 0.07, 0.16);
  }

  private bell(volume: number, pan: number): void {
    for (const delay of [0, 0.13]) {
      this.tone('sine', 2350, 2330, volume, 0.55, delay, pan);
      this.tone('sine', 3950, 3920, volume * 0.5, 0.35, delay, pan);
    }
  }

  /** The bell of somebody else. */
  ring(at: { x: number; z: number }, scene: { x: number; z: number; yaw: number }): void {
    const d = Math.hypot(at.x - scene.x, at.z - scene.z);
    if (this.ctx && d < HEARD) this.bell(0.13 / (1 + (d / 8) ** 1.7), this.panTo(at, d, scene));
  }

  /** A chord or a beat of somebody, `at` some place, or of the player when there is none. `when` is in the clock of `time`. */
  music(kind: Instrument, code: number, at: { x: number; z: number } | null, scene: { x: number; z: number; yaw: number }, when = 0): void {
    if (!this.ctx) return;
    const d = at ? Math.hypot(at.x - scene.x, at.z - scene.z) : 0;
    if (d >= MUSIC_HEARD) return;
    const volume = 0.34 / (1 + (d / 8) ** 1.7), pan = at ? this.panTo(at, d, scene) : 0, start = Math.max(when, this.ctx.currentTime);
    if (kind === 'guitar' || kind === 'cavaco') this.strings.play(code, kind === 'cavaco' ? volume * 0.8 : volume, pan, start, kind === 'cavaco');
    else this.percussion.play(kind, code, volume * 1.5, pan, start);
  }

  /** Seconds in the clock of the sounds. 0 before the first click. */
  get time(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** Shows how a horn sounds, out of the car. */
  honk(kind: Horn): void {
    if (!this.ctx) return;
    HORNS[kind].forEach((f, i) => this.tone('sawtooth', f, f, 0.1, kind === 'tune' ? BEAT * 1.6 : 0.5, kind === 'tune' ? i * BEAT : 0));
  }

  update(dt: number, scene: Scene): void {
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime;
    const level = (gain: GainNode, value: number, ease = 0.12): void => {
      gain.gain.setTargetAtTime(scene.paused ? 0 : value, t, ease);
    };
    const { car, walk } = scene;
    level(this.street, (0.5 - 0.25 * scene.leaves) * (1 - 0.45 * scene.night), 0.8);
    level(this.rustle, 0.018 * scene.leaves * (1 + 0.5 * Math.sin(t * 0.37)), 0.8);
    level(this.wind, car ? Math.min(0.3, (Math.abs(car.speed) / 25) ** 2 * 0.35) : 0.012);
    const inside = scene.covered || car !== null;
    level(this.drops, scene.rain * (inside ? 0.016 : 0.055), 0.4);
    level(this.shower, scene.rain * (inside ? 0.3 : 0.2), 0.4);
    this.talkers.forEach(({ gain, pan }, i) => {
      const there = scene.talk[i], d = there ? Math.hypot(there.x - scene.x, there.z - scene.z) : Infinity;
      level(gain, there && d < HEARD ? (there.level * (car ? 0.4 : 1)) / (1 + (d / 9) ** 1.8) : 0, 0.3);
      if (there) pan.pan.setTargetAtTime(this.panTo(there, d, scene) * Math.min(1, d / 10), t, 0.1);
    });
    level(this.skid, car && scene.slip > 2.2 ? Math.min(0.3, (scene.slip - 2.2) * 0.07) : 0, 0.05);
    this.own.set(car?.running && !scene.paused ? car : null, 0.8, 0, t);

    const near = scene.others
      .map((other) => ({ other, d: Math.hypot(other.x - scene.x, other.z - scene.z) }))
      .filter(({ other, d }) => d < HEARD && (other.running || other.horn)).sort((a, b) => a.d - b.d);
    this.around.forEach((voice, i) => {
      const n = near[i];
      if (!n || scene.paused) voice.set(null, 0, 0, t);
      else voice.set(n.other, 0.75 / (1 + (n.d / 7) ** 1.6), this.panTo(n.other, n.d, scene), t);
    });
    if (scene.paused) return;

    this.lastImpact -= dt;
    if (car && scene.impact > 2.2 && this.lastImpact <= 0) {
      const force = Math.min(1, scene.impact / 12);
      this.burst('lowpass', 260 + 500 * force, 0.8, 0.5 + 0.9 * force, 0.22 + 0.25 * force);
      if (force > 0.35) this.burst('highpass', 3200, 0.7, 0.3 * force, 0.5);
      this.lastImpact = 0.35;
    }
    if (walk) this.steps(dt, walk);
    else this.wasGrounded = true;

    if (scene.rain > 0.45 && (this.nextThunder -= dt) < 0) {
      this.nextThunder = 25 + Math.random() * 50;
      const pan = Math.random() * 1.2 - 0.6, loud = 0.35 + Math.random() * 0.4;
      this.burst('lowpass', 150, 0.6, loud, 1.1, pan);
      this.burst('lowpass', 80, 0.8, loud * 1.6, 1.9, pan);
    }
    // Nobody sings in the rain.
    if (scene.rain > 0.2) return;
    this.nextBird -= dt;
    if (this.nextBird < 0) {
      if (scene.night > 0.6) {
        this.nextBird = 0.5 + Math.random() * 1.6 * (1.5 - scene.leaves);
        if (Math.random() < 0.15 + scene.leaves) this.cricket();
        return;
      }
      this.nextBird = 1.5 + Math.random() * 7 * (1.4 - scene.leaves);
      if (Math.random() < scene.leaves) this.bird();
    }
  }

  private panTo(p: { x: number; z: number }, distance: number, { x, z, yaw }: { x: number; z: number; yaw: number }): number {
    if (distance < 1) return 0;
    return Math.max(-0.85, Math.min(0.85, ((p.x - x) * Math.cos(yaw) - (p.z - z) * Math.sin(yaw)) / distance));
  }

  private steps(dt: number, { speed, grounded, soft }: NonNullable<Scene['walk']>): void {
    const landed = grounded && !this.wasGrounded;
    this.wasGrounded = grounded;
    this.walked = grounded && speed > 0.4 ? this.walked + speed * dt : landed ? this.walked : Math.min(this.walked, 0.5);
    const stride = speed > 4.5 ? 1.45 : 0.95;
    if (!landed && this.walked < stride) return;
    this.walked = 0;
    const loud = (landed ? 1.6 : speed > 4.5 ? 1.1 : 0.7) * (0.85 + Math.random() * 0.3);
    if (soft) this.burst('bandpass', 900 + Math.random() * 300, 0.6, 0.13 * loud, 0.13);
    else {
      this.burst('bandpass', 1700 + Math.random() * 500, 1.2, 0.12 * loud, 0.055);
      this.burst('lowpass', 210, 1, 0.32 * loud, 0.08);
    }
  }

  private cricket(): void {
    const pan = Math.random() * 1.6 - 0.8, note = 4100 + Math.random() * 500, volume = 0.006 + Math.random() * 0.008;
    for (let i = 0; i < 3; i++) this.tone('sine', note, note * 0.98, volume, 0.045, i * 0.06, pan);
  }

  private bird(): void {
    const pan = Math.random() * 1.6 - 0.8, base = 2300 + Math.random() * 1900, volume = 0.018 + Math.random() * 0.025;
    // The two notes of the bem-te-vi end in a long third one. The others only chirp.
    if (Math.random() < 0.3) {
      this.tone('sine', 2500, 3100, 0.04, 0.12, 0, pan);
      this.tone('sine', 2900, 2700, 0.035, 0.1, 0.19, pan);
      this.tone('sine', 3400, 2400, 0.045, 0.32, 0.36, pan);
      return;
    }
    const notes = 2 + Math.floor(Math.random() * 5);
    for (let i = 0; i < notes; i++) this.tone('sine', base * (1 + Math.random() * 0.25), base * (0.8 + Math.random() * 0.4), volume, 0.07 + Math.random() * 0.05, i * 0.11, pan);
  }
}

/** Engine and horn of one car. */
class Engine {
  private readonly low: OscillatorNode;
  private readonly high: OscillatorNode;
  private readonly filter: BiquadFilterNode;
  private readonly body: GainNode;
  private readonly horn: GainNode;
  private readonly notes: OscillatorNode[];
  private voice: Horn | null = null;
  private honking = 0;
  private readonly out: GainNode;
  private readonly pan: StereoPannerNode;

  constructor(ctx: AudioContext, to: AudioNode, noise: AudioBuffer) {
    this.out = new GainNode(ctx, { gain: 0 });
    this.pan = new StereoPannerNode(ctx);
    this.out.connect(this.pan).connect(to);
    this.filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 300, Q: 1.5 });
    this.body = new GainNode(ctx, { gain: 0 });
    this.filter.connect(this.body).connect(this.out);
    this.low = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 30 });
    this.high = new OscillatorNode(ctx, { type: 'square', frequency: 60 });
    const air = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
    this.low.connect(this.filter);
    this.high.connect(new GainNode(ctx, { gain: 0.3 })).connect(this.filter);
    air.connect(new GainNode(ctx, { gain: 0.22 })).connect(this.filter);
    this.horn = new GainNode(ctx, { gain: 0 });
    this.notes = [0, 1, 2].map(() => new OscillatorNode(ctx, { type: 'sawtooth' }));
    for (const note of this.notes) {
      note.connect(this.horn);
      note.start();
    }
    this.horn.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2200 })).connect(this.out);
    for (const source of [this.low, this.high, air]) source.start();
  }

  set(car: AudibleCar | null, volume: number, pan: number, t: number): void {
    this.out.gain.setTargetAtTime(car ? volume : 0, t, 0.08);
    if (!car) {
      this.horn.gain.setTargetAtTime(0, t, 0.02);
      return;
    }
    const { gear, turn } = gearAt(car.speed);
    const load = Math.min(1, Math.abs(car.throttle));
    const pitch = 27 + (gear === 1 ? 46 : 34) * turn + (gear > 1 ? 17 : 0) + gear * 1.5 + load * 5;
    this.low.frequency.setTargetAtTime(pitch, t, 0.07);
    this.high.frequency.setTargetAtTime(pitch * 2.01, t, 0.07);
    this.filter.frequency.setTargetAtTime(190 + 420 * turn + 480 * load, t, 0.08);
    this.body.gain.setTargetAtTime(car.running ? 0.2 + 0.1 * turn + 0.14 * load : 0, t, 0.1);
    if (!car.horn) this.honking = t;
    const chord = HORNS[car.voice];
    if (car.voice === 'tune') {
      const note = chord[Math.floor((t - this.honking) / BEAT) % chord.length]!;
      for (const n of this.notes) n.frequency.setValueAtTime(note, t);
    } else if (car.voice !== this.voice) this.notes.forEach((n, i) => n.frequency.setValueAtTime(chord[i % chord.length]!, t));
    this.voice = car.voice;
    this.horn.gain.setTargetAtTime(car.horn ? 0.12 : 0, t, 0.012);
    this.pan.pan.setTargetAtTime(pan, t, 0.06);
  }
}
