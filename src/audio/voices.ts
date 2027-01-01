/*
 * Voices without words, made from a buzz through the shape of a mouth: the talk of many people
 * in a bar, and the calls of a fair. What is called is written over the head of who sells.
 */

/** The first resonances of each vowel, in hertz. */
const VOWELS = { a: [760, 1250, 2500], e: [500, 1850, 2500], i: [300, 2250, 3000], o: [480, 850, 2450], u: [330, 700, 2300] } as const;
type Vowel = keyof typeof VOWELS;
const KINDS = Object.keys(VOWELS) as Vowel[];
const WEIGHTS = [1, 0.5, 0.2];

interface Syllable { at: number; length: number; from: number; to: number; vowel: Vowel; level: number; breath?: number }

/** Adds a syllable. Past the end it goes on from the start, so that a loop has no seam. */
function utter(out: Float32Array, rate: number, { at, length, from, to, vowel, level, breath = 0.06 }: Syllable, random: () => number): void {
  const n = Math.floor(length * rate), start = Math.floor(at * rate), rise = Math.min(0.03, length / 4) * rate, fall = Math.min(0.07, length / 3) * rate;
  const mouths = VOWELS[vowel].map((f, i) => {
    const r = Math.exp((-Math.PI * (70 + i * 50)) / rate);
    return { a: 2 * r * Math.cos((2 * Math.PI * f) / rate), b: -r * r, gain: (1 - r) * WEIGHTS[i]! * 2, y1: 0, y2: 0 };
  });
  let phase = random();
  for (let i = 0; i < n; i++) {
    const k = i / n;
    phase += (from + (to - from) * k) * (1 + 0.012 * Math.sin((i / rate) * 34)) / rate;
    const buzz = 1 - 2 * (phase % 1) + (random() * 2 - 1) * breath;
    let sum = 0;
    for (const m of mouths) {
      const y = buzz * m.gain + m.a * m.y1 + m.b * m.y2;
      m.y2 = m.y1;
      m.y1 = y;
      sum += y;
    }
    const at = (start + i) % out.length;
    out[at] = out[at]! + sum * level * Math.min(1, i / rise, (n - i) / fall);
  }
}

function even(out: Float32Array): Float32Array {
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return peak ? out.map((v) => (v / peak) * 0.8) : out;
}

/** Many people talking at once, in a loop. */
export function babble(rate: number, seconds: number, people: number, random: () => number): Float32Array {
  const out = new Float32Array(Math.floor(rate * seconds));
  for (let p = 0; p < people; p++) {
    const voice = p % 2 ? 175 + random() * 60 : 95 + random() * 45, level = 0.4 + random() * 0.6;
    for (let t = random(); t < seconds; t += 0.5 + random() * 2.2) {
      const laughs = random() < 0.1, count = 4 + Math.floor(random() * 9);
      for (let i = 0; i < count && t < seconds; i++) {
        const length = laughs ? 0.11 : 0.1 + random() * 0.13, pitch = voice * (laughs ? 1.5 - i * 0.05 : 1.12 - (i / count) * 0.25 + random() * 0.14);
        utter(out, rate, { at: t, length: length * 0.9, from: pitch, to: pitch * (0.9 + random() * 0.15), vowel: laughs ? 'a' : KINDS[Math.floor(random() * KINDS.length)]!, level: level * (0.6 + random() * 0.4), breath: laughs ? 0.35 : 0.06 }, random);
        t += length + (laughs ? 0.05 : random() * 0.03);
      }
    }
  }
  return even(out);
}

/** Each call: semitones over the voice, seconds, and vowel. The last one is long. */
const CALLS: readonly (readonly [number, number, Vowel][])[] = [
  [[0, 0.16, 'a'], [5, 0.4, 'e'], [3, 0.16, 'e'], [5, 0.3, 'i'], [0, 0.7, 'o']],
  [[5, 0.3, 'o'], [5, 0.14, 'i'], [7, 0.5, 'a'], [4, 0.2, 'e'], [0, 0.6, 'a']],
  [[0, 0.2, 'e'], [4, 0.2, 'a'], [7, 0.75, 'o'], [5, 0.2, 'i'], [0, 0.5, 'a']],
];
export const CALL_KINDS = CALLS.length;
export function call(rate: number, kind: number, voice: number, random: () => number): Float32Array {
  const notes = CALLS[kind % CALLS.length]!, out = new Float32Array(Math.ceil(rate * (notes.reduce((n, [, s]) => n + s + 0.03, 0) + 0.05)));
  let at = 0, last = voice;
  for (const [step, length, vowel] of notes) {
    const pitch = voice * 2 ** (step / 12);
    utter(out, rate, { at, length, from: (last + pitch) / 2, to: pitch, vowel, level: 1 }, random);
    last = pitch;
    at += length + 0.03;
  }
  return even(out);
}
