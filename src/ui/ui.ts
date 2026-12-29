import { MAX_NICK, cleanNick } from '../../shared/look.ts';
import type { Look, LookGroup } from '../../shared/look.ts';
import type { Profile } from '../net/connection.ts';
import type { OtherPlayer } from '../net/remotePlayers.ts';
import { Customizer } from './customizer.ts';

export interface UiEvents {
  onStart(): void;
  onProfile(profile: Profile): void;
}

export type ControlList = [keys: string, action: string][];

/** All of the HTML interface: start and pause panel, street name and credits. */
export class Ui {
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly status: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly street: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly speedValue: HTMLElement;
  private readonly hint: HTMLElement;
  private streetName = '';
  private lastSpeed: number | null = null;
  private lastHint = '';
  private readonly nick: HTMLInputElement;
  private readonly online: HTMLElement;
  private readonly players: HTMLElement;
  private readonly customizer: Customizer;
  private profile: Profile;
  /** What is being customized, to be shown by the camera. */
  preview: LookGroup | null = null;

  constructor(root: HTMLElement, controls: ControlList, profile: Profile, events: UiEvents) {
    this.root = root;
    this.profile = profile;
    root.innerHTML = `
      <div class="hud">
        <div class="speed" hidden><strong>0</strong> km/h</div>
        <div class="street" hidden></div>
      </div>
      <div class="hint" role="status" hidden></div>
      <div class="players" hidden><h2>Na cidade</h2><ol></ol></div>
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
        <h2>Controles</h2>
        <dl>${controls.map(([k, a]) => `<div><dt>${k}</dt><dd>${a}</dd></div>`).join('')}</dl>
        <p class="sources">Prédios: <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>, com Google Open Buildings e Microsoft. Alturas: <a href="https://human-settlement.emergency.copernicus.eu" target="_blank" rel="noopener">GHSL</a>, Comissão Europeia. Relevo: SRTM, NASA.</p>
      </section>
      <a class="credits" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© colaboradores do OpenStreetMap</a>`;
    this.panel = root.querySelector('.panel')!;
    this.status = root.querySelector('.status')!;
    this.button = root.querySelector('button')!;
    this.street = root.querySelector('.street')!;
    this.speed = root.querySelector('.speed')!;
    this.speedValue = this.speed.querySelector('strong')!;
    this.hint = root.querySelector('.hint')!;
    this.nick = root.querySelector('input')!;
    this.nick.value = profile.nick;
    this.online = root.querySelector('.online')!;
    this.players = root.querySelector('.players')!;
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
    root.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      this.nick.blur();
      if (!this.button.disabled) events.onStart();
    });
    this.customizer = new Customizer(profile.look, (look: Look) => change({ look }), (group) => (this.preview = group), () => this.customize(false));
    this.panel.after(this.customizer.root);
    root.querySelector('[data-customize]')!.addEventListener('click', () => this.customize(true));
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

  setOnline(text: string): void {
    this.online.textContent = text;
    this.online.hidden = !text;
  }

  /** List of the people in the city, or null to hide it. */
  setPlayers(self: string, others: OtherPlayer[] | null): void {
    this.players.hidden = others === null;
    if (!others) return;
    const line = (nick: string, detail: string): HTMLElement => {
      const item = document.createElement('li');
      const place = document.createElement('span');
      place.textContent = detail;
      // As text: the names come from other people.
      item.append(nick, place);
      return item;
    };
    this.players.querySelector('ol')!.replaceChildren(
      line(self, 'você'),
      ...others.map(({ nick, distance }) => line(nick, Number.isFinite(distance) ? `${Math.round(distance)} m` : 'chegando')),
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
    if (playing) {
      this.status.textContent = 'Pausado';
      this.button.textContent = 'Continuar';
    } else {
      this.button.focus();
    }
  }

  setStreet(name: string): void {
    if (name === this.streetName) return;
    this.streetName = name;
    this.street.textContent = name;
    this.street.hidden = !name;
  }

  /** Speed in km/h, or null on foot. */
  setSpeed(speed: number | null): void {
    if (speed === this.lastSpeed) return;
    this.lastSpeed = speed;
    this.speed.hidden = speed === null;
    if (speed !== null) this.speedValue.textContent = String(speed);
  }

  setHint(text: string): void {
    if (text === this.lastHint) return;
    this.lastHint = text;
    this.hint.textContent = text;
    this.hint.hidden = !text;
  }
}
