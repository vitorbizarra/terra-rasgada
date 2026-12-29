import { MAX_NICK, cleanNick } from '../../shared/look.ts';
import type { Look, LookGroup } from '../../shared/look.ts';
import type { Settings } from '../core/settings.ts';
import type { Profile } from '../net/connection.ts';
import type { OtherPlayer } from '../net/remotePlayers.ts';
import { Chat } from './chat.ts';
import { colorOfPerson } from './cityMap.ts';
import { Customizer } from './customizer.ts';

export interface UiEvents {
  onStart(): void;
  onProfile(profile: Profile): void;
  onSettings(settings: Settings): void;
  onSay(text: string): void;
  onClick(): void;
}

export type ControlList = [group: string, controls: [keys: string, action: string][]][];
export type Hint = [key: string, action: string];

/** Speed at the end of the dial, in km/h. */
const FULL_DIAL = 100;
const DIAL = 'M 20 88 A 46 46 0 1 1 100 88';

/** All of the HTML interface: start and pause panel, chat, map, speed and hints. */
export class Ui {
  readonly chat: Chat;
  readonly smallMap: HTMLCanvasElement;
  readonly largeMap: HTMLCanvasElement;
  /** What is being customized, to be shown by the camera. */
  preview: LookGroup | null = null;
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly status: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly street: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly speedValue: HTMLElement;
  private readonly needle: SVGPathElement;
  private readonly unit: HTMLElement;
  private readonly hints: HTMLElement;
  private readonly notice: HTMLElement;
  private readonly people: HTMLElement;
  private readonly muted: HTMLElement;
  private readonly nick: HTMLInputElement;
  private readonly online: HTMLElement;
  private readonly players: HTMLElement;
  private readonly customizer: Customizer;
  private readonly atlas: HTMLElement;
  private readonly events: UiEvents;
  /** What is on screen, so that the page only changes when it has to. */
  private readonly last = new Map<string, string>();
  private profile: Profile;
  private settings: Settings;

  constructor(root: HTMLElement, controls: ControlList, profile: Profile, settings: Settings, events: UiEvents) {
    this.root = root;
    this.profile = profile;
    this.settings = settings;
    this.events = events;
    root.innerHTML = `
      <div class="hud">
        <div class="corner">
          <canvas class="minimap" aria-label="Mapa em volta de você"></canvas>
          <div class="street" hidden></div>
        </div>
        <div class="top">
          <span class="badge people" hidden></span>
          <span class="badge muted" hidden>Sem som <kbd>N</kbd></span>
        </div>
        <div class="speed" hidden>
          <svg viewBox="0 0 120 100" aria-hidden="true">
            <path class="track" d="${DIAL}" pathLength="100" />
            <path class="fill" d="${DIAL}" pathLength="100" stroke-dasharray="0 200" />
          </svg>
          <strong>0</strong><span>km/h</span>
        </div>
        <div class="centre">
          <div class="notice" role="status" hidden></div>
          <div class="hints" hidden></div>
        </div>
        <div class="players" hidden><h2>Na cidade</h2><ol></ol></div>
        <div class="atlas" hidden><canvas aria-label="Mapa do Centro"></canvas><p><kbd>M</kbd> fecha o mapa</p></div>
      </div>
      <section class="panel" aria-labelledby="title">
        <h1 id="title">Terra Rasgada</h1>
        <p class="status" role="status">Carregando o Centro de Sorocaba…</p>
        <form class="start">
          <label>Seu nome <input name="nick" maxlength="${MAX_NICK}" autocomplete="off" spellcheck="false" /></label>
          <div class="actions">
            <button disabled>Explorar</button>
            <button type="button" class="second" data-customize disabled>Personalizar</button>
          </div>
        </form>
        <p class="online" role="status" hidden></p>
        <details open>
          <summary>Controles</summary>
          ${controls.map(([group, list]) => `<h3>${group}</h3><dl>${list.map(([k, a]) => `<div><dt>${keys(k)}</dt><dd>${a}</dd></div>`).join('')}</dl>`).join('')}
        </details>
        <details>
          <summary>Som e ajustes</summary>
          <form class="settings">
            <label>Volume <input type="range" name="volume" min="0" max="1" step="0.05" /></label>
            <label>Velocidade do mouse <input type="range" name="sensitivity" min="0.3" max="2.5" step="0.1" /></label>
            <label class="check"><input type="checkbox" name="chat" /> Mostrar a conversa</label>
          </form>
        </details>
        <details>
          <summary>Fontes do mapa</summary>
          <p class="sources">Ruas: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>. Prédios: <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>, com Google Open Buildings e Microsoft. Alturas: <a href="https://human-settlement.emergency.copernicus.eu" target="_blank" rel="noopener">GHSL</a>, Comissão Europeia. Relevo: SRTM, NASA.</p>
        </details>
      </section>
      <a class="credits" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© colaboradores do OpenStreetMap</a>`;
    const find = <T extends Element>(selector: string): T => root.querySelector<T>(selector)!;
    this.panel = find('.panel');
    this.status = find('.status');
    this.button = find('.start button');
    this.street = find('.street');
    this.speed = find('.speed');
    this.speedValue = find('.speed strong');
    this.needle = find('.speed .fill');
    this.unit = find('.speed span');
    this.hints = find('.hints');
    this.notice = find('.notice');
    this.people = find('.people');
    this.muted = find('.muted');
    this.nick = find('.start input');
    this.nick.value = profile.nick;
    this.online = find('.online');
    this.players = find('.players');
    this.smallMap = find('.minimap');
    this.atlas = find('.atlas');
    this.largeMap = find('.atlas canvas');
    this.chat = new Chat(() => root.classList.contains('playing'), (text) => events.onSay(text));
    this.chat.set({ enabled: settings.chat });
    find('.hud').append(this.chat.root);

    const change = (change: Partial<Profile>): void => {
      this.profile = { ...this.profile, ...change };
      events.onProfile(this.profile);
    };
    this.nick.addEventListener('change', () => {
      // Empty or invisible names give way to the last good one.
      const nick = cleanNick(this.nick.value) || this.profile.nick;
      this.nick.value = nick;
      if (nick !== this.profile.nick) change({ nick });
    });
    find('.start').addEventListener('submit', (e) => {
      e.preventDefault();
      this.nick.blur();
      if (!this.button.disabled) events.onStart();
    });
    const form = find<HTMLFormElement>('.settings');
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('input', () => {
      const value = (name: string): HTMLInputElement => form.elements.namedItem(name) as HTMLInputElement;
      this.change({ volume: value('volume').valueAsNumber, sensitivity: value('sensitivity').valueAsNumber, chat: value('chat').checked });
    });
    this.showSettings();
    root.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('button, summary, fieldset input')) events.onClick();
    });
    this.customizer = new Customizer(profile.look, (look: Look) => change({ look }), (group) => (this.preview = group), () => this.customize(false));
    this.panel.after(this.customizer.root);
    find('[data-customize]').addEventListener('click', () => this.customize(true));
  }

  private change(settings: Settings): void {
    this.settings = settings;
    this.chat.set({ enabled: settings.chat });
    this.showSettings();
    this.events.onSettings(settings);
  }

  private showSettings(): void {
    const { volume, sensitivity, chat } = this.settings;
    const form = this.root.querySelector<HTMLFormElement>('.settings')!;
    (form.elements.namedItem('volume') as HTMLInputElement).value = String(volume);
    (form.elements.namedItem('sensitivity') as HTMLInputElement).value = String(sensitivity);
    (form.elements.namedItem('chat') as HTMLInputElement).checked = chat;
    this.muted.hidden = volume > 0;
  }

  /** Silence, and back to the volume of before. */
  toggleSound(): void {
    const { volume } = this.settings;
    if (volume > 0) this.last.set('volume', String(volume));
    this.change({ ...this.settings, volume: volume > 0 ? 0 : Number(this.last.get('volume') ?? 0.7) });
  }

  private customize(open: boolean): void {
    this.panel.hidden = open;
    this.customizer.root.hidden = !open;
    if (open) this.customizer.show();
    else this.preview = null;
    this.root.querySelector<HTMLElement>(open ? '.customizer [aria-pressed=true]' : '[data-customize]')!.focus();
  }

  /** Width of the panel over the picture. */
  get covered(): number {
    return this.customizer.root.offsetWidth;
  }

  get atlasOpen(): boolean {
    return !this.atlas.hidden;
  }

  toggleAtlas(): void {
    this.atlas.hidden = !this.atlas.hidden;
  }

  /** `count` is the number of people in the city, or null while playing alone. */
  setOnline(text: string, count: number | null): void {
    this.online.textContent = text;
    this.online.hidden = !text;
    this.people.classList.toggle('away', count === null);
    this.people.replaceChildren(count === null ? 'Sem conexão' : `${count} na cidade `);
    if (count !== null) this.people.insertAdjacentHTML('beforeend', '<kbd>Tab</kbd>');
    this.people.hidden = !text;
  }

  /** List of the people in the city, or null to hide it. */
  setPlayers(self: { id: number; nick: string }, others: OtherPlayer[] | null): void {
    this.players.hidden = others === null;
    if (!others) return;
    const line = (id: number, nick: string, detail: string): HTMLElement => {
      const item = document.createElement('li');
      const name = document.createElement('b'), place = document.createElement('span');
      // As text: the names come from other people.
      name.textContent = nick;
      name.style.setProperty('--person', colorOfPerson(id));
      place.textContent = detail;
      item.append(name, place);
      return item;
    };
    this.players.querySelector('ol')!.replaceChildren(
      line(self.id, self.nick, 'você'),
      ...others.map(({ id, nick, distance, inCar }) => line(id, nick, Number.isFinite(distance) ? `${inCar ? 'de carro, ' : ''}${Math.round(distance)} m` : 'chegando')),
    );
  }

  ready(): void {
    this.root.querySelector<HTMLButtonElement>('[data-customize]')!.disabled = false;
    this.status.textContent = 'Centro de Sorocaba, fim de tarde.';
    this.button.disabled = false;
    this.button.focus();
  }

  showLockRefused(): void {
    this.status.textContent = 'O navegador não liberou o mouse. Espere um segundo e clique de novo.';
  }

  fail(message: string): void {
    this.status.textContent = message;
    this.status.classList.add('error');
  }

  setPlaying(playing: boolean): void {
    this.preview = null;
    this.customizer.root.hidden = true;
    this.panel.hidden = playing;
    this.root.classList.toggle('playing', playing);
    this.atlas.hidden = true;
    if (playing) {
      this.status.textContent = 'Pausado';
      this.button.textContent = 'Continuar';
    } else {
      this.chat.close();
      this.button.focus();
    }
  }

  private isNew(what: string, value: string): boolean {
    if (this.last.get(what) === value) return false;
    this.last.set(what, value);
    return true;
  }

  setStreet(name: string): void {
    if (!this.isNew('street', name)) return;
    this.street.textContent = name;
    this.street.hidden = !name;
  }

  /** Speed in km/h, or null on foot. */
  setSpeed(speed: number | null, reverse: boolean): void {
    const value = speed === null ? '' : String(Math.round(speed));
    if (!this.isNew('speed', value + (reverse ? 'r' : ''))) return;
    this.speed.hidden = speed === null;
    this.speedValue.textContent = value;
    this.unit.textContent = reverse ? 'km/h, ré' : 'km/h';
    this.needle.setAttribute('stroke-dasharray', `${Math.min(100, ((speed ?? 0) / FULL_DIAL) * 100)} 200`);
  }

  setNotice(text: string): void {
    if (!this.isNew('notice', text)) return;
    this.notice.textContent = text;
    this.notice.hidden = !text;
  }

  setHints(hints: Hint[]): void {
    if (!this.isNew('hints', hints.flat().join('|'))) return;
    this.hints.hidden = !hints.length;
    this.hints.replaceChildren(...hints.map(([key, action]) => {
      const hint = document.createElement('span');
      hint.innerHTML = keys(key);
      // As text: it may have the name of somebody.
      hint.append(` ${action}`);
      return hint;
    }));
  }
}

/** Keys written in the code, one cap for each. */
const keys = (text: string): string => text.split(' ').map((k) => (k === 'ou' ? 'ou' : `<kbd>${k}</kbd>`)).join(' ');
