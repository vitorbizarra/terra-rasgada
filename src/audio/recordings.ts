interface Recording { buffer: AudioBuffer; from: number; level: number }

/** Where a recording starts, after the silence that the format adds, and what brings it to the level of the others. */
export function measure(wave: Float32Array, rate: number): { from: number; level: number } {
  let peak = 0, i = 0;
  for (const v of wave) peak = Math.max(peak, Math.abs(v));
  while (i < wave.length && Math.abs(wave[i]!) < peak * 0.03) i++;
  return { from: Math.max(0, i / rate - 0.002), level: peak > 0 ? 0.6 / peak : 0 };
}

/** Files of public/sounds/. They arrive after the game starts, and whoever plays has another sound until then. */
export class Recordings {
  private readonly ready = new Map<string, Recording>();
  private readonly ctx: AudioContext;

  constructor(ctx: AudioContext, paths: readonly string[]) {
    this.ctx = ctx;
    for (const path of paths) void this.load(path);
  }

  get(path: string): Recording | undefined {
    return this.ready.get(path);
  }

  private async load(path: string): Promise<void> {
    try {
      const response = await fetch(path);
      if (!response.ok) return;
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
      this.ready.set(path, { buffer, ...measure(buffer.getChannelData(0), buffer.sampleRate) });
    } catch {
      // This one goes on with the sound made by the browser.
    }
  }
}
