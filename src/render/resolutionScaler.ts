const SAMPLE = 40;
/** Seconds per frame. Between the two limits nothing changes. */
const TOO_SLOW = 1 / 54;
const FAST_ENOUGH = 1 / 58;
const STEP = 0.1;
const MIN = 0.7;
/** A phone has a dense screen, and shows fewer pixels well. */
export const PHONE_MIN = 0.4;
/** Pauses, such as a hidden tab, are not a sign of a slow computer. The loop reports them as 0.1. */
const LONGEST_FRAME = 0.09;
const FIRST_WAIT = 6;
const LONGEST_WAIT = 120;

/** Trades sharpness for speed: lowers the resolution while frames take too long. */
export class ResolutionScaler {
  scale = 1;
  private frames = 0;
  private time = 0;
  private good = 0;
  /** Seconds of good speed before trying more pixels. Grows with every failed attempt. */
  private wait = FIRST_WAIT;
  private raised = false;
  private readonly min: number;

  /** Off, every pixel stays. */
  private enabled = true;

  constructor(min = MIN) {
    this.min = min;
  }

  /** Starts again, because the work of each frame has changed. */
  reset(enabled: boolean): void {
    this.enabled = enabled;
    this.scale = 1;
    this.frames = this.time = this.good = 0;
    this.wait = FIRST_WAIT;
    this.raised = false;
  }

  /** Returns true when the scale has changed. */
  update(frameTime: number): boolean {
    if (!this.enabled || frameTime > LONGEST_FRAME) return false;
    this.time += frameTime;
    if (++this.frames < SAMPLE) return false;
    const mean = this.time / this.frames;
    const elapsed = this.time;
    this.frames = this.time = 0;
    if (mean > TOO_SLOW) {
      this.good = 0;
      if (this.raised) this.wait = Math.min(LONGEST_WAIT, this.wait * 2);
      this.raised = false;
      return this.set(this.scale - STEP);
    }
    if (mean > FAST_ENOUGH) return false;
    this.good += elapsed;
    if (this.good < this.wait) return false;
    this.good = 0;
    this.raised = this.scale < 1;
    return this.set(this.scale + STEP);
  }

  private set(scale: number): boolean {
    const next = Math.round(Math.min(1, Math.max(this.min, scale)) * 10) / 10;
    const changed = next !== this.scale;
    this.scale = next;
    return changed;
  }
}
