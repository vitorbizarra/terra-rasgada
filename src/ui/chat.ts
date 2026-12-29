import { MAX_CHAT, cleanChat } from '../../shared/look.ts';

const INVITE = 'Para conversar, aperte / ou Enter';

/** Seconds without news until the window fades. */
const FADE = 12;
const MOST = 80;

/** Window of the chat, in the corner. It opens with "/" or Enter, without letting go of the mouse. */
export class Chat {
  readonly root = document.createElement('section');
  private readonly list: HTMLElement;
  private readonly input: HTMLInputElement;
  private quiet = 0;
  private enabled = true;
  private available = false;
  private readonly isPlaying: () => boolean;

  constructor(isPlaying: () => boolean, onSay: (text: string) => void) {
    this.isPlaying = isPlaying;
    this.root.className = 'chat idle';
    this.root.setAttribute('aria-label', 'Conversa');
    this.root.hidden = true;
    this.root.innerHTML = `
      <ol aria-live="polite"></ol>
      <input name="chat" maxlength="${MAX_CHAT}" autocomplete="off" enterkeyhint="send" aria-label="Mensagem para todos" placeholder="${INVITE}" />`;
    this.list = this.root.querySelector('ol')!;
    this.input = this.root.querySelector('input')!;
    addEventListener('keydown', (e) => {
      if (!this.shown || !this.isPlaying() || e.target instanceof HTMLInputElement) return;
      if (e.key !== '/' && e.key !== 'Enter') return;
      // Or the first letter of the message would be the "/".
      e.preventDefault();
      this.input.focus();
    });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') e.preventDefault();
      if (e.key !== 'Enter' || e.isComposing) return;
      const text = cleanChat(this.input.value);
      if (text) onSay(text);
      this.input.value = '';
      this.input.blur();
    });
    this.input.addEventListener('focus', () => {
      this.input.placeholder = 'Enter envia';
      this.wake();
    });
    this.input.addEventListener('blur', () => (this.input.placeholder = INVITE));
    // With the mouse captured the wheel reaches the picture, never the list.
    addEventListener('wheel', (e) => {
      if (document.activeElement === this.input) this.list.scrollTop += e.deltaY;
    }, { passive: true });
  }

  private get shown(): boolean {
    return this.enabled && this.available;
  }

  /** `available` when there is a server, `enabled` when the player wants it. */
  set(state: { available?: boolean; enabled?: boolean }): void {
    this.available = state.available ?? this.available;
    this.enabled = state.enabled ?? this.enabled;
    this.root.hidden = !this.shown;
  }

  open(): void {
    if (this.shown) this.input.focus();
  }

  close(): void {
    this.input.blur();
  }

  /** What somebody said. As text: it comes from other people. */
  add(nick: string, color: string, text: string): void {
    const name = document.createElement('b');
    name.textContent = `${nick}: `;
    name.style.color = color;
    this.append([name, text]);
  }

  /** News from the game itself. */
  tell(text: string): void {
    this.append([text]).className = 'news';
  }

  private append(parts: (Node | string)[]): HTMLElement {
    const atEnd = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 30;
    const line = document.createElement('li');
    line.append(...parts);
    this.list.append(line);
    while (this.list.childElementCount > MOST) this.list.firstElementChild!.remove();
    if (atEnd) this.list.scrollTop = this.list.scrollHeight;
    this.wake();
    return line;
  }

  private wake(): void {
    this.quiet = 0;
    this.root.classList.remove('idle');
  }

  update(dt: number): void {
    if (document.activeElement === this.input) return;
    this.quiet += dt;
    if (this.quiet > FADE) this.root.classList.add('idle');
  }
}
