export const FIXED_STEP = 1 / 60;
const MAX_FRAME = 0.1;

export interface LoopCallbacks {
  /** Called zero or more times per frame, always with FIXED_STEP seconds. */
  step(dt: number): void;
  /** Called once per frame. Alpha is the position between the last two steps, from 0 to 1. */
  render(frameTime: number, alpha: number): void;
}

export function startLoop(callbacks: LoopCallbacks): void {
  let last = performance.now();
  let accumulator = 0;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    // A long pause, such as a hidden tab, must not trigger a burst of steps.
    const elapsed = Math.min(Math.max(0, (now - last) / 1000), MAX_FRAME);
    last = now;
    accumulator += elapsed;
    while (accumulator >= FIXED_STEP) {
      callbacks.step(FIXED_STEP);
      accumulator -= FIXED_STEP;
    }
    callbacks.render(elapsed, accumulator / FIXED_STEP);
  };
  requestAnimationFrame(frame);
}
