import type { Input } from './input.ts';

/** Part of the screen, from the left, where the thumb walks. The rest looks around. */
const STICK_SIDE = 0.42;
/** Pixels from the centre of the stick to its edge. */
const STICK_REACH = 52;
/** A thumb moves less than a mouse. */
const LOOK_SPEED = 2.4;
/** A finger that moves more than this, in pixels, does not choose anything. */
const TAP = 10;

/** A phone or a tablet, without a mouse. */
export const isTouch = (): boolean => navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;

/** Fills the screen and turns it, where the browser allows. Only works after a touch. */
export async function goLandscape(): Promise<void> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock(to: string): Promise<void> }).lock('landscape');
  } catch {
    // The iPhone does neither. There, the page asks to turn the phone.
  }
}

/** Code of the key that a button of the interface stands for. */
export const codeOf = (key: string): string => (key === 'Espaço' ? 'Space' : /^\d$/.test(key) ? `Digit${key}` : /^[A-Z]$/.test(key) ? `Key${key}` : key);

/** Thumbs on the picture, and buttons over it. The buttons are the ones that have a `data-key`. */
export class TouchControls {
  private readonly input: Input;
  private readonly base = document.createElement('div');
  private stick: { id: number; x: number; y: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;
  private readonly held = new Map<number, string>();
  /** A finger on a sheet, which may choose an option or scroll the list. */
  private tap: { id: number; x: number; y: number; code: string } | null = null;

  constructor(input: Input, canvas: HTMLElement, root: HTMLElement) {
    this.input = input;
    this.base.className = 'stick';
    this.base.innerHTML = '<i></i>';
    root.querySelector('.hud')!.append(this.base);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => {
      this.endTap(e);
      this.up(e.pointerId);
    });
    // The browser cancels the finger when it starts to scroll.
    addEventListener('pointercancel', (e) => {
      if (this.tap?.id === e.pointerId) this.tap = null;
      this.up(e.pointerId);
    });
    root.addEventListener('pointerdown', (e) => {
      const key = this.keyAt(e);
      // These two need a complete tap: one opens the menu under the finger, and the other the keyboard.
      if (!key || key === 'Esc' || key === '/') return;
      const code = codeOf(key);
      if ((e.target as Element).closest('.sheet')) {
        this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, code };
        return;
      }
      e.preventDefault();
      if (code === 'Tab') input.toggle(code);
      else {
        this.held.set(e.pointerId, code);
        input.press(code);
      }
    });
    root.addEventListener('click', (e) => {
      if (this.keyAt(e) === 'Esc') input.unlock();
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private endTap(e: PointerEvent): void {
    const { tap, input } = this;
    if (tap?.id !== e.pointerId) return;
    this.tap = null;
    if (!input.locked || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TAP) return;
    input.press(tap.code);
    input.release(tap.code);
  }

  private keyAt(e: Event): string | undefined {
    if (!this.input.locked || !(e.target instanceof Element)) return undefined;
    return e.target.closest<HTMLElement>('[data-key]')?.dataset['key'];
  }

  private down(e: PointerEvent): void {
    if (!this.input.locked) return;
    e.preventDefault();
    const { pointerId: id, clientX: x, clientY: y } = e;
    if (!this.stick && x < innerWidth * STICK_SIDE) {
      this.stick = { id, x, y };
      this.base.style.left = `${x}px`;
      this.base.style.top = `${y}px`;
      this.base.classList.add('on');
    } else this.look ??= { id, x, y };
  }

  private move(e: PointerEvent): void {
    const { input, stick, look } = this;
    if (stick?.id === e.pointerId) {
      const { x, y } = stickAt(e.clientX - stick.x, e.clientY - stick.y);
      input.stick.x = x;
      input.stick.y = y;
      this.base.style.setProperty('--x', `${x * STICK_REACH}px`);
      this.base.style.setProperty('--y', `${-y * STICK_REACH}px`);
      this.base.classList.toggle('run', isFull(input.stick));
    } else if (look?.id === e.pointerId) {
      input.look((e.clientX - look.x) * LOOK_SPEED, (e.clientY - look.y) * LOOK_SPEED);
      look.x = e.clientX;
      look.y = e.clientY;
    }
  }

  private up(id: number): void {
    const code = this.held.get(id);
    if (code) this.input.release(code);
    this.held.delete(id);
    if (this.look?.id === id) this.look = null;
    if (this.stick?.id !== id) return;
    this.stick = null;
    this.input.stick.x = this.input.stick.y = 0;
    this.base.removeAttribute('style');
    this.base.classList.remove('on', 'run');
  }
}

/** From -1 to 1, right and up, with a still centre. */
export function stickAt(dx: number, dy: number): { x: number; y: number } {
  const d = Math.hypot(dx, dy), amount = Math.min(1, Math.max(0, d / STICK_REACH - 0.12) / 0.88);
  return amount === 0 ? { x: 0, y: 0 } : { x: (dx / d) * amount, y: (-dy / d) * amount };
}

/** Against the edge, the stick runs. */
export const isFull = ({ x, y }: { x: number; y: number }): boolean => Math.hypot(x, y) > 0.97;
