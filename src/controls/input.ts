/** Keyboard and mouse state. Uses physical key codes, so any layout works. */
export class Input {
  /** Mouse movement since the last call to endFrame. */
  mouseX = 0;
  mouseY = 0;
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();

  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    addEventListener('keydown', (e) => {
      if (!this.locked) return;
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => this.clear());
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  async lock(): Promise<boolean> {
    try {
      await this.canvas.requestPointerLock();
      return true;
    } catch {
      // Browsers refuse a new lock for about a second after Esc.
      return false;
    }
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** -1, 0 or 1 from a pair of keys. */
  axis(negative: string, positive: string): number {
    return Number(this.held.has(positive)) - Number(this.held.has(negative));
  }

  /** True once per key press. */
  consume(code: string): boolean {
    return this.pressed.delete(code);
  }

  /** Drops key presses that nobody used, so that they do not act later. */
  endStep(): void {
    this.pressed.clear();
  }

  endFrame(): void {
    this.mouseX = 0;
    this.mouseY = 0;
  }

  private clear(): void {
    this.held.clear();
    this.pressed.clear();
    this.endFrame();
  }
}
