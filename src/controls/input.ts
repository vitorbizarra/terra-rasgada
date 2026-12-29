/** Keyboard and mouse state. Uses physical key codes, so any layout works. */
export class Input {
  /** Mouse movement since the last call to endFrame. */
  mouseX = 0;
  mouseY = 0;
  /** Chosen by the player. 1 is the usual. */
  sensitivity = 1;
  /** The thumb on a touch screen, from -1 to 1, right and up. */
  readonly stick = { x: 0, y: 0 };
  /** Called when the game starts to receive the controls, or stops. */
  onLock = (_playing: boolean): void => {};
  /** On a touch screen there is no mouse to capture, so this remembers whether the game is on. */
  private playing = false;
  readonly touch: boolean;
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();

  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, touch = false) {
    this.canvas = canvas;
    this.touch = touch;
    addEventListener('keydown', (e) => {
      // What is typed in the chat does not move anybody.
      if (!this.locked || e.target instanceof HTMLInputElement) return;
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('focusin', (e) => {
      if (e.target instanceof HTMLInputElement) this.clear();
    });
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => {
      if (this.locked && !this.touch) this.look(e.movementX, e.movementY);
    });
    addEventListener('mousedown', (e) => {
      if (this.locked && !this.touch && e.button === 0) this.pressed.add('Click');
    });
    document.addEventListener('pointerlockchange', () => {
      this.clear();
      this.onLock(this.locked);
    });
    // Somebody left for another application, or left the full screen.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.unlock();
    });
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement) this.unlock();
    });
  }

  get locked(): boolean {
    return this.touch ? this.playing : document.pointerLockElement === this.canvas;
  }

  look(x: number, y: number): void {
    this.mouseX += x * this.sensitivity;
    this.mouseY += y * this.sensitivity;
  }

  press(code: string): void {
    this.pressed.add(code);
    this.held.add(code);
  }

  release(code: string): void {
    this.held.delete(code);
  }

  /** Keeps a key down until the next time. */
  toggle(code: string): void {
    if (!this.held.delete(code)) this.held.add(code);
  }

  /** Stops a game on a touch screen. With a mouse, the browser does it with Esc. */
  unlock(): void {
    if (!this.playing) return;
    this.playing = false;
    this.clear();
    this.onLock(false);
  }

  async lock(): Promise<boolean> {
    if (this.touch) {
      this.playing = true;
      this.onLock(true);
      return true;
    }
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

  /** The number from 1 to 9 that was pressed, in either part of the keyboard, or 0. */
  consumeDigit(): number {
    for (let n = 1; n <= 9; n++) if (this.consume(`Digit${n}`) || this.consume(`Numpad${n}`)) return n;
    return 0;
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
    this.stick.x = this.stick.y = 0;
    this.pressed.clear();
    this.endFrame();
  }
}
