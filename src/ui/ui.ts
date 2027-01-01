import { MAX_NICK, cleanNick } from '../../shared/look.ts';
import type { Look, LookGroup } from '../../shared/look.ts';
import type { Lock } from '../../shared/prices.ts';
import type { Tile as Domino } from '../../shared/domino.ts';
import { gearAt } from '../audio/sound.ts';
import type { Portrait } from '../controls/portraitCamera.ts';
import { clockText, periodOf } from '../core/dayCycle.ts';
import type { Period } from '../core/dayCycle.ts';
import { PRESETS, qualityOf } from '../core/settings.ts';
import type { Graphics, Quality, Settings } from '../core/settings.ts';
import type { Progress } from '../core/recovery.ts';
import type { Profile } from '../net/connection.ts';
import type { OtherPlayer } from '../net/remotePlayers.ts';
import type { Sheet } from '../core/activities.ts';
import { Chat } from './chat.ts';
import { colorOfPerson } from './cityMap.ts';
import { Customizer } from './customizer.ts';
import { icon } from './icons.ts';
import type { Icon } from './icons.ts';
import type { Share } from './photo.ts';

export interface UiEvents {
  onStart(): void;
  onProfile(profile: Profile): void;
  onSettings(settings: Settings): void;
  onSay(text: string): void;
  /** Just before `onStart`, which goes on with the game. */
  onRespawn(): void;
  onClick(): void;
  onLandscape(): void;
  shop: Shop;
  /** The text that takes the progress to another browser. */
  progress: { code(): Promise<string>; read(text: string): Promise<Progress | null>; restore(next: Progress): void };
}
/** Where the wardrobe and the garage are paid. */
export interface Shop { money(): number; owns(id: string): boolean; buy(lock: Lock): void }
/** A note on its way: `at` is 0 when it has to be played, and 1 where it appears. */
export interface LaneNote { key: number; at: number; digit: number; label: string; result: string | null }
export interface DominoTable { line: readonly Domino[]; hand: readonly Domino[]; players: { name: string; tiles: number; turn: boolean }[] }

export type ControlList = [group: string, controls: [keys: string, action: string][]][];
/** One key of the bar. `off` when it does nothing at this moment. */
export interface Action { key: string; icon: Icon; name: string; held: boolean; off?: boolean }
/** Point of the picture, from -1 to 1, right and up. */
type Spot = { x: number; y: number };

/** Speed at the end of the dial, in km/h. */
const FULL_DIAL = 100;
const DIAL = 'M 20 88 A 46 46 0 1 1 100 88';
/** Seconds that the name of a place stays on screen. */
const PLACE_TIME = 4;
/** What the bar stops showing after this many milliseconds of use. */
const BASICS: ReadonlySet<string> = new Set(['Andar', 'Correr', 'Pular', 'Dirigir', 'Pedalar', 'Mais rápido']);
const PRACTICE = 2000;
/** Seconds that a postcard stays on screen. */
const CARD_TIME = { look: 4, share: 9 };
const RADIANS_PER_PIXEL = 0.008;

const PERIODS: Record<Period, { icon: Icon; when: string }> = {
  Manhã: { icon: 'sunrise', when: 'de manhã' },
  Tarde: { icon: 'sun', when: 'à tarde' },
  Noite: { icon: 'moon', when: 'à noite' },
};

const QUALITIES: Record<Quality, string> = { low: 'Baixa', medium: 'Média', high: 'Alta', ultra: 'Ultra' };
const GRAPHIC_CHOICES: { [K in keyof Graphics]: { name: string; options: Record<Graphics[K], string> } } = {
  resolution: { name: 'Resolução', options: { low: 'Baixa', medium: 'Média', high: 'Alta', ultra: 'Máxima' } },
  shadows: { name: 'Sombras', options: { off: 'Desligadas', low: 'Simples', high: 'Nítidas', ultra: 'Muito nítidas' } },
  detail: { name: 'Detalhes ao longe', options: { low: 'Poucos', high: 'Normais', ultra: 'Muitos' } },
};
const GRAPHIC_KEYS = Object.keys(GRAPHIC_CHOICES) as (keyof Graphics)[];

type MenuPage = 'home' | 'controls' | 'settings' | 'progress' | 'about';

/** All of the HTML interface: menu, wardrobe, chat, map, speed and keys. */
export class Ui {
  readonly chat: Chat;
  readonly smallMap: HTMLCanvasElement;
  readonly largeMap: HTMLCanvasElement;
  /** What the camera shows behind the menu, or null for the game as it is. */
  portrait: Portrait | null = null;
  /** On a touch screen, the keys of the interface are buttons. */
  private readonly touch: boolean;
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly status: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly speed: HTMLElement;
  private readonly speedValue: HTMLElement;
  private readonly needle: SVGPathElement;
  private readonly gear: HTMLElement;
  private readonly brake: HTMLElement;
  private readonly street: HTMLElement;
  private readonly place: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly notice: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly carMark: HTMLElement;
  private readonly goalMark: HTMLElement;
  private readonly sheet: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly cover: HTMLElement;
  private readonly gauge: HTMLElement;
  private readonly lane: HTMLElement;
  private readonly dominoes: HTMLElement;
  private readonly purse: HTMLElement;
  private readonly viewfinder: HTMLElement;
  private readonly people: HTMLElement;
  private readonly soundKey: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly nick: HTMLInputElement;
  private readonly online: HTMLElement;
  private readonly players: HTMLElement;
  private readonly customizer: Customizer;
  private readonly atlas: HTMLElement;
  private readonly turntable: HTMLElement;
  private readonly events: UiEvents;
  /** What is on screen, so that the page only changes when it has to. */
  private readonly last = new Map<string, string>();
  private profile: Profile;
  private settings: Settings;
  private placeTime = 0;
  private readonly card: HTMLElement;
  private cardTime = 0;
  /** What a code would bring, waiting for a yes. */
  private found: Progress | null = null;
  private readonly fps: HTMLElement;
  private frames = 0;
  private framesTime = 0;
  private readonly practice = new Map<string, { time: number; since: number | null }>();
  private hour = 12;
  /** Before the first game, the menu shows the character. */
  private atTitle = true;

  constructor(root: HTMLElement, controls: ControlList, profile: Profile, settings: Settings, events: UiEvents, touch = false) {
    this.root = root;
    this.touch = touch;
    root.classList.toggle('touch', touch);
    this.profile = profile;
    this.settings = settings;
    this.events = events;
    const shortcut = (name: string, i: Icon, label: string, key: string): string => `<div class="shortcut ${name}" data-key="${key}">${icon(i)}<span>${label}</span><kbd>${key}</kbd></div>`;
    const page = (id: MenuPage, title: string, content: string): string => `
      <div class="page" data-menu="${id}" hidden><button type="button" class="back" data-open="home">${icon('left')}Voltar</button><h2>${title}</h2>${content}</div>`;
    root.innerHTML = `
      <div class="hud">
        <div class="cover" role="status" hidden></div>
        <div class="viewfinder" hidden><i></i><i></i><i></i><i></i></div>
        <div class="postcard" hidden></div>
        <div class="mark" hidden>${icon('car')}<span></span></div>
        <div class="mark goal" hidden>${icon('parcel')}<span></span></div>
        <div class="prompt" data-key="E" hidden><kbd>E</kbd><p><b></b><span></span></p></div>
        <div class="corner">
          <canvas class="minimap" aria-label="Mapa em volta de você"></canvas>
          <div class="street" hidden></div>
        </div>
        <div class="top">
          <div class="shortcut fps" hidden><b></b></div>
          <div class="shortcut clock"><i></i><span></span><time></time></div>
          <div class="shortcut money">${icon('coin')}<span>Carteira</span><b></b></div>
          ${touch ? shortcut('talk', 'chat', 'Conversar', '/') : ''}
          ${shortcut('people', 'people', '', 'Tab')}
          ${shortcut('large', 'map', 'Mapa', 'M')}
          ${shortcut('sound', 'sound', 'Som', 'N')}
          ${shortcut('pause', 'menu', 'Menu', 'Esc')}
        </div>
        <div class="place" role="status" hidden></div>
        <div class="banner" hidden></div>
        <div class="lane" hidden><b></b></div>
        <div class="gauge" hidden><i></i></div>
        <div class="dominoes" hidden></div>
        <div class="speed" hidden>
          <svg viewBox="0 0 120 100" aria-hidden="true">
            <path class="track" d="${DIAL}" pathLength="100" />
            <path class="fill" d="${DIAL}" pathLength="100" stroke-dasharray="0 200" />
          </svg>
          <strong>0</strong><span>km/h</span>
          <b class="gear" title="Marcha">1</b><b class="brake" title="Freio de mão">P</b>
        </div>
        <div class="centre">
          <div class="notice" role="status" hidden></div>
          <div class="hints" hidden></div>
        </div>
        <div class="sheet" role="status" hidden></div>
        <div class="players" data-key="Tab" hidden><h2>Na cidade</h2><ol></ol></div>
        <div class="atlas" data-key="M" hidden><canvas aria-label="Mapa do Centro"></canvas><p>${touch ? 'Toque para fechar' : '<kbd>M</kbd> fecha o mapa'}</p></div>
      </div>
      <div class="turntable" hidden><p>Arraste para girar</p></div>
      <section class="panel menu" aria-labelledby="title">
        <h1 id="title">Terra <br>Rasgada</h1>
        <div class="page" data-menu="home">
          <p class="status" role="status">Carregando o Centro de Sorocaba…</p>
          <form class="start">
            <button class="play" disabled>${icon('play')}<span>Jogar</span></button>
            <label>Seu nome <input name="nick" maxlength="${MAX_NICK}" autocomplete="off" spellcheck="false" /></label>
          </form>
          <nav aria-label="Menu">
            <button type="button" data-customize="character" disabled>${icon('person')}Personagem</button>
            <button type="button" data-customize="car" disabled>${icon('car')}Garagem</button>
            <button type="button" class="respawn" title="Volta à rua mais próxima" hidden>${icon('back')}Renascer</button>
            <button type="button" data-open="controls">${icon('keyboard')}Controles</button>
            <button type="button" data-open="settings">${icon('settings')}Ajustes</button>
            <button type="button" data-open="progress">${icon('save')}Guardar progresso</button>
            <button type="button" data-open="about">${icon('info')}Sobre o mapa</button>
          </nav>
          <p class="online" role="status" hidden></p>
        </div>
        ${page('controls', 'Controles', controls.map(([group, list]) => `<h3>${group}</h3><dl>${list.map(([k, a]) => `<div><dt>${keys(k)}</dt><dd>${a}</dd></div>`).join('')}</dl>`).join(''))}
        ${page('settings', 'Ajustes', `
          <form class="settings">
            <h3>Geral</h3>
            <label>Volume <input type="range" name="volume" min="0" max="1" step="0.05" /></label>
            <label>${touch ? 'Velocidade da câmera' : 'Velocidade do mouse'} <input type="range" name="sensitivity" min="0.3" max="2.5" step="0.1" /></label>
            <label class="check"${touch ? ' hidden' : ''}><input type="checkbox" name="keys" /> Mostrar as teclas durante o jogo</label>
            <label class="check"><input type="checkbox" name="chat" /> Mostrar a conversa</label>
            <h3>Gráficos</h3>
            <fieldset><legend>Qualidade <span class="mixed" hidden>personalizada</span></legend>${Object.entries(QUALITIES).map(([id, name]) => `<label class="choice"><input type="radio" name="quality" value="${id}" /><span>${name}</span></label>`).join('')}</fieldset>
            ${GRAPHIC_KEYS.map((k) => `<label>${GRAPHIC_CHOICES[k].name} <select name="${k}">${Object.entries(GRAPHIC_CHOICES[k].options).map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>`).join('')}
            <label class="check"><input type="checkbox" name="autoResolution" /> Baixar a resolução se o jogo ficar lento</label>
            <label class="check"><input type="checkbox" name="fps" /> Mostrar os quadros por segundo (FPS)</label>
          </form>`)}
        ${page('progress', 'Guardar progresso', `
          <div class="progress">
            <p>Seu dinheiro, suas compras e seus recordes ficam só neste navegador. Guarde este código para continuar em outro aparelho.</p>
            <label>Seu código <textarea class="code" rows="4" readonly spellcheck="false"></textarea></label>
            <button type="button" class="copy">Copiar código</button>
            <label>Recuperar com um código <textarea class="given" rows="4" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Cole aqui"></textarea></label>
            <button type="button" class="check-code">Conferir</button>
            <p class="answer" role="status" hidden></p>
            <button type="button" class="restore" hidden>Trocar pelo progresso do código</button>
            <p class="small">O código vale para o momento em que foi copiado: copie outro depois de jogar mais. As fotos do álbum não vão junto, só quais você já tirou. Não mostre o código a outras pessoas.</p>
          </div>`)}
        ${page('about', 'Sobre o mapa', `
          <p class="sources">Ruas: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>. Prédios: <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>, com Google Open Buildings e Microsoft. Alturas: <a href="https://human-settlement.emergency.copernicus.eu" target="_blank" rel="noopener">GHSL</a>, Comissão Europeia. Relevo: SRTM, NASA. Letras: Bungee e Barlow, licença OFL.</p>`)}
      </section>
      ${touch ? `<div class="rotate">${icon('rotate')}<p>Vire o celular de lado para jogar</p><button type="button">Abrir em tela cheia</button></div>` : ''}
      <a class="credits" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© colaboradores do OpenStreetMap</a>`;
    const find = <T extends Element>(selector: string): T => root.querySelector<T>(selector)!;
    this.panel = find('.menu');
    this.status = find('.status');
    this.button = find('.start button');
    this.speed = find('.speed');
    this.speedValue = find('.speed strong');
    this.needle = find('.speed .fill');
    this.gear = find('.gear');
    this.brake = find('.brake');
    this.street = find('.street');
    this.place = find('.place');
    this.bar = find('.hints');
    this.notice = find('.notice');
    this.prompt = find('.prompt');
    this.carMark = find('.mark');
    this.goalMark = find('.goal');
    this.sheet = find('.sheet');
    this.banner = find('.banner');
    this.cover = find('.cover');
    this.gauge = find('.gauge');
    this.lane = find('.lane');
    this.dominoes = find('.dominoes');
    this.purse = find('.money b');
    this.fps = find('.fps');
    this.viewfinder = find('.viewfinder');
    this.card = find('.postcard');
    this.people = find('.people');
    this.people.hidden = true;
    this.soundKey = find('.shortcut.sound');
    this.clock = find('.clock');
    this.nick = find('.start input');
    this.nick.value = profile.nick;
    this.online = find('.online');
    this.players = find('.players');
    this.smallMap = find('.minimap');
    this.atlas = find('.atlas');
    this.largeMap = find('.atlas canvas');
    this.turntable = find('.turntable');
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
    form.addEventListener('input', (e) => {
      const value = (name: string): HTMLInputElement => form.elements.namedItem(name) as HTMLInputElement;
      const from = e.target as HTMLInputElement | HTMLSelectElement;
      let { graphics } = this.settings;
      if (from.name === 'quality') graphics = PRESETS[from.value as Quality];
      else if (from instanceof HTMLSelectElement) graphics = { ...graphics, [from.name]: from.value };
      this.change({
        volume: value('volume').valueAsNumber, sensitivity: value('sensitivity').valueAsNumber, chat: value('chat').checked, keys: value('keys').checked,
        graphics, autoResolution: value('autoResolution').checked, fps: value('fps').checked,
      });
    });
    this.showSettings();
    this.customizer = new Customizer(profile.look, {
      onChange: (look: Look) => change({ look }),
      onView: (group, close) => this.show({ group, close, turn: this.portrait?.group === group ? this.portrait.turn : 0 }),
      onDone: () => this.customize(null),
    }, events.shop);
    this.panel.after(this.customizer.root);
    root.addEventListener('click', (e) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      if (e.target instanceof Element && e.target.closest('.talk')) this.chat.open();
      if (button?.parentElement?.className === 'rotate') events.onLandscape();
      if (button?.classList.contains('respawn')) {
        events.onRespawn();
        events.onStart();
      }
      if (button || (e.target instanceof HTMLInputElement && e.target.type === 'radio')) events.onClick();
      if (button?.classList.contains('copy')) void this.copyCode(button);
      if (button?.classList.contains('check-code')) void this.checkCode();
      if (button?.classList.contains('restore') && this.found) events.progress.restore(this.found);
      if (button?.dataset['open']) this.openMenu(button.dataset['open'] as MenuPage);
      if (button?.dataset['customize']) this.customize(button.dataset['customize'] as LookGroup);
    });
    this.turntable.addEventListener('pointerdown', (e) => this.turntable.setPointerCapture(e.pointerId));
    this.turntable.addEventListener('pointermove', (e) => {
      if (this.portrait && this.turntable.hasPointerCapture(e.pointerId)) this.portrait.turn -= e.movementX * RADIANS_PER_PIXEL;
    });
  }

  private async copyCode(button: HTMLButtonElement): Promise<void> {
    const field = this.root.querySelector<HTMLTextAreaElement>('.code')!;
    let copied = true;
    try {
      await navigator.clipboard.writeText(field.value);
    } catch {
      // Without permission, the text is at least selected.
      field.select();
      copied = false;
    }
    button.textContent = copied ? 'Copiado!' : 'Copie o texto selecionado';
    setTimeout(() => (button.textContent = 'Copiar código'), 2500);
  }

  private async checkCode(): Promise<void> {
    this.found = await this.events.progress.read(this.root.querySelector<HTMLTextAreaElement>('.given')!.value);
    const { found } = this, answer = this.root.querySelector<HTMLElement>('.answer')!, some = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
    answer.hidden = false;
    this.root.querySelector<HTMLElement>('.restore')!.hidden = !found;
    answer.textContent = found
      ? `${found.profile.nick}: R$ ${found.pocket.money}, ${some(found.pocket.owned.length, 'compra', 'compras')}, ${some(found.pocket.tiles.length, 'azulejo', 'azulejos')}, ${some(Object.keys(found.pocket.photos).length, 'foto', 'fotos')} e ${some(Object.keys(found.pocket.records).length, 'recorde', 'recordes')}. Isso substitui o que está neste navegador.`
      : 'Este código não está completo. Copie o texto inteiro, do começo ao fim.';
  }

  /** A code that was left there would bring back something old. */
  private showCode(): void {
    const find = (selector: string): HTMLElement => this.root.querySelector<HTMLElement>(selector)!;
    this.found = null;
    find('.answer').hidden = find('.restore').hidden = true;
    (find('.given') as HTMLTextAreaElement).value = '';
    void this.events.progress.code().then((code) => ((find('.code') as HTMLTextAreaElement).value = code));
  }

  /** The postcard that was just made. */
  showCard(picture: HTMLCanvasElement, share: Share | null): void {
    this.card.replaceChildren(picture);
    this.card.hidden = false;
    this.card.classList.toggle('shares', share !== null);
    this.card.onclick = share;
    this.cardTime = share ? CARD_TIME.share : CARD_TIME.look;
  }

  private change(settings: Settings): void {
    this.settings = settings;
    this.chat.set({ enabled: settings.chat });
    this.showSettings();
    this.events.onSettings(settings);
  }

  private showSettings(): void {
    const { volume, sensitivity, chat, keys, graphics, autoResolution, fps } = this.settings;
    const form = this.root.querySelector<HTMLFormElement>('.settings')!;
    (form.elements.namedItem('volume') as HTMLInputElement).value = String(volume);
    (form.elements.namedItem('sensitivity') as HTMLInputElement).value = String(sensitivity);
    (form.elements.namedItem('chat') as HTMLInputElement).checked = chat;
    (form.elements.namedItem('keys') as HTMLInputElement).checked = keys;
    (form.elements.namedItem('autoResolution') as HTMLInputElement).checked = autoResolution;
    (form.elements.namedItem('fps') as HTMLInputElement).checked = fps;
    for (const k of GRAPHIC_KEYS) (form.elements.namedItem(k) as HTMLSelectElement).value = graphics[k];
    const quality = qualityOf(graphics);
    for (const radio of form.querySelectorAll<HTMLInputElement>('[name=quality]')) radio.checked = radio.value === quality;
    form.querySelector<HTMLElement>('.mixed')!.hidden = quality !== null;
    this.fps.hidden = !fps;
    this.soundKey.classList.toggle('away', volume === 0);
    this.soundKey.querySelector('svg')!.outerHTML = icon(volume > 0 ? 'sound' : 'mute');
    this.soundKey.querySelector('span')!.textContent = volume > 0 ? 'Som' : 'Sem som';
    this.bar.hidden = !keys && !this.touch;
  }

  /** Silence, and back to the volume of before. */
  toggleSound(): void {
    const { volume } = this.settings;
    if (volume > 0) this.last.set('volume', String(volume));
    this.change({ ...this.settings, volume: volume > 0 ? 0 : Number(this.last.get('volume') ?? 0.7) });
  }

  toggleKeys(): void {
    // Whoever asks for the keys wants all of them.
    this.practice.clear();
    this.change({ ...this.settings, keys: !this.settings.keys });
  }

  private openMenu(page: MenuPage): void {
    for (const p of this.panel.querySelectorAll<HTMLElement>('[data-menu]')) p.hidden = p.dataset['menu'] !== page;
    this.panel.scrollTop = 0;
    if (page === 'progress') this.showCode();
    this.panel.querySelector<HTMLElement>(page === 'home' ? '.play' : `[data-menu="${page}"] .back`)!.focus();
  }

  /** Opens the wardrobe or the garage, or goes back to the menu. */
  private customize(group: LookGroup | null): void {
    this.panel.hidden = group !== null;
    this.customizer.root.hidden = group === null;
    if (group) this.customizer.show(group);
    else {
      this.customizer.hide();
      this.show(this.atTitle ? { group: 'character', close: false, turn: 0 } : null);
    }
    this.root.querySelector<HTMLElement>(group ? '.customizer [data-group][aria-pressed=true]' : '[data-customize]')!.focus();
  }

  private show(portrait: Portrait | null): void {
    this.portrait = portrait;
    this.turntable.hidden = portrait === null;
  }

  /** While somebody chooses clothes or a car, which needs the light of the day. */
  get customizing(): boolean {
    return !this.customizer.root.hidden;
  }

  /** Width of the panel over the picture. */
  get covered(): number {
    return this.customizer.root.offsetWidth || this.panel.offsetWidth;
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
    this.people.querySelector('span')!.textContent = count === null ? 'Sem conexão' : `${count} na cidade`;
    this.people.querySelector('kbd')!.hidden = count === null;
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
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-customize]')) button.disabled = false;
    this.status.textContent = `Centro de Sorocaba, ${PERIODS[periodOf(this.hour)].when}.`;
    this.button.disabled = false;
    this.button.focus();
    this.show({ group: 'character', close: false, turn: 0 });
  }

  showLockRefused(): void {
    this.status.textContent = 'O navegador não liberou o mouse. Espere um segundo e clique de novo.';
  }

  fail(message: string): void {
    this.status.textContent = message;
    this.status.classList.add('error');
  }

  setPlaying(playing: boolean): void {
    this.atTitle &&= !playing;
    this.show(null);
    this.customizer.root.hidden = true;
    this.customizer.hide();
    this.panel.hidden = playing;
    this.root.classList.toggle('playing', playing);
    this.atlas.hidden = true;
    if (playing) {
      this.status.textContent = 'Jogo pausado';
      this.button.querySelector('span')!.textContent = 'Continuar';
      this.root.querySelector<HTMLElement>('.respawn')!.hidden = false;
    } else {
      this.chat.close();
      this.openMenu('home');
    }
  }

  private isNew(what: string, value: string): boolean {
    if (this.last.get(what) === value) return false;
    this.last.set(what, value);
    return true;
  }

  /** Hour of the city, from 0 to 24. */
  setHour(hour: number, raining = false): void {
    this.hour = hour;
    const text = clockText(hour), period = periodOf(hour);
    if (!this.isNew('clock', `${text}${raining}`)) return;
    this.clock.querySelector('time')!.textContent = text;
    if (!this.isNew('period', `${period}${raining}`)) return;
    this.clock.querySelector('i')!.innerHTML = icon(raining ? 'rain' : PERIODS[period].icon);
    this.clock.querySelector('span')!.textContent = raining ? 'Chuva' : period;
  }

  setStreet(name: string): void {
    if (!this.isNew('street', name)) return;
    this.street.textContent = name;
    this.street.hidden = !name;
  }

  /** Announces a known place when the player arrives there. */
  setPlace(name: string): void {
    if (!this.isNew('place', name) || !name) return;
    this.place.textContent = name;
    this.place.hidden = false;
    // Starts the animation again.
    this.place.getAnimations().forEach((a) => a.play());
    this.placeTime = PLACE_TIME;
  }

  /** Speed in m/s, negative in reverse, or null on foot. */
  /** A bicycle is `simple`: it has no gears to show. */
  setSpeed(speed: number | null, handbrake: boolean, simple = false): void {
    const kmh = Math.round(Math.abs(speed ?? 0) * 3.6);
    const reverse = (speed ?? 0) < -0.6;
    const gear = reverse ? 'R' : String(gearAt(speed ?? 0).gear);
    if (!this.isNew('speed', `${speed === null}|${kmh}|${gear}|${handbrake}`)) return;
    this.speed.hidden = speed === null;
    this.speed.classList.toggle('simple', simple);
    this.speedValue.textContent = String(kmh);
    this.gear.textContent = gear;
    this.gear.classList.toggle('reverse', reverse);
    this.brake.classList.toggle('on', handbrake);
    this.needle.setAttribute('stroke-dasharray', `${Math.min(100, (kmh / FULL_DIAL) * 100)} 200`);
  }

  setNotice(text: string): void {
    if (!this.isNew('notice', text)) return;
    this.notice.textContent = text;
    this.notice.hidden = !text;
  }

  /** Walking and the like leave the bar after some use. */
  private knows({ name, held }: Action): boolean {
    if (!BASICS.has(name)) return false;
    const used = this.practice.get(name) ?? { time: 0, since: null };
    const now = performance.now();
    if (held) used.since ??= now;
    else if (used.since !== null) {
      // A jump is only a tap.
      used.time += Math.max(700, now - used.since);
      used.since = null;
    }
    this.practice.set(name, used);
    return used.time >= PRACTICE;
  }

  setActions(all: Action[]): void {
    // The thumbs already walk, run and steer. With keys, the bar has only what does something now, and not what the hands already know.
    const actions = this.touch ? all.filter((a) => a.key !== 'W A S D' && a.key !== 'A D' && a.key !== 'Shift') : all.filter((a) => !a.off && !this.knows(a));
    // The names come from the code.
    if (this.isNew('actions', actions.map((a) => a.key + a.name).join('|'))) {
      this.bar.innerHTML = actions.map((a) => `<div class="action" data-key="${a.key}">${icon(a.icon)}<span>${a.name}</span><kbd>${a.key}</kbd></div>`).join('');
      this.bar.classList.toggle('chords', actions[0]?.key === '1');
    }
    actions.forEach(({ held, off = false }, i) => {
      const { classList } = this.bar.children[i]!;
      classList.toggle('off', off);
      classList.toggle('held', held && !off);
    });
  }

  /** The key E over a car. An empty title hides it. */
  setPrompt(title: string, detail: string, at: Spot | null): void {
    this.prompt.hidden = !title;
    if (!title) return;
    if (this.isNew('prompt', `${title}|${detail}`)) {
      // As text: it may have the name of somebody.
      this.prompt.querySelector('b')!.textContent = title;
      this.prompt.querySelector('span')!.textContent = detail;
    }
    // Behind the camera, it stays where it can be read.
    place(this.prompt, at ? { x: clamp(at.x, 0.7), y: clamp(at.y, 0.55) } : { x: 0, y: -0.45 });
  }

  /** The phone, or the board of a shop. */
  setSheet(sheet: Sheet | null): void {
    this.sheet.hidden = !sheet;
    if (!sheet) {
      this.last.delete('sheet');
      this.last.delete('sheet-title');
      return;
    }
    const { kind, title, detail = '', options, close, pictures = [] } = sheet;
    const time = kind === 'phone' ? clockText(this.hour) : '';
    if (!this.isNew('sheet', JSON.stringify([kind, title, detail, time, options, close, pictures.length, this.purse.textContent]))) return;
    // Some of the names come from other people, and the pictures from the storage.
    this.sheet.className = `sheet ${kind}`;
    if (this.isNew('sheet-title', title)) this.sheet.scrollTop = 0;
    this.sheet.innerHTML = `${kind === 'phone' ? `<header><time>${time}</time><i></i><b>${this.purse.textContent}</b></header>` : ''}
      <h2>${safe(title)}</h2>${detail ? `<p>${safe(detail)}</p>` : ''}
      ${pictures.length ? `<div class="album">${pictures.map((p) => `<figure><img src="${safe(p.src)}" alt="" /><figcaption>${safe(p.name)}</figcaption></figure>`).join('')}</div>` : ''}
      <ol>${options.map(({ label, note = '', off }, i) => `<li class="${off ? 'off' : ''}" data-key="${i + 1}"><kbd>${i + 1}</kbd><span>${safe(label)}</span><small>${safe(note)}</small></li>`).join('')}</ol>
      <footer data-key="${close}">${this.touch ? 'Fechar' : `<kbd>${close}</kbd> fecha`}</footer>`;
  }

  /** What goes on in a game or in a challenge. */
  setBanner(text: string): void {
    if (!this.isNew('banner', text)) return;
    this.banner.textContent = text;
    this.banner.hidden = !text;
  }

  /** Hides the whole picture, with a text. */
  setCover(text: string): void {
    if (!this.isNew('cover', text)) return;
    this.cover.textContent = text;
    this.cover.hidden = !text;
  }

  /** From 0 to 1, or null to hide it. */
  setGauge(power: number | null): void {
    this.gauge.hidden = power === null;
    if (power !== null) this.gauge.style.setProperty('--power', String(power));
  }

  /** The notes of the challenge, which arrive from the right. */
  setLane(notes: LaneNote[] | null): void {
    this.lane.hidden = notes === null;
    if (!notes) return;
    if (this.isNew('lane', notes.map((n) => n.key + (n.result ?? '')).join('|'))) {
      this.lane.querySelectorAll('i').forEach((i) => i.remove());
      for (const { digit, label, result } of notes) {
        const note = document.createElement('i');
        if (result) note.className = result;
        note.innerHTML = `<b>${digit}</b>${label}`;
        this.lane.append(note);
      }
    }
    notes.forEach(({ at }, k) => (this.lane.querySelectorAll('i')[k]!.style.left = `${14 + at * 86}%`));
  }

  setDominoes(table: DominoTable | null): void {
    this.dominoes.hidden = table === null;
    if (!table) {
      this.last.delete('dominoes');
      return;
    }
    if (!this.isNew('dominoes', JSON.stringify(table))) return;
    this.dominoes.innerHTML = `
      <ul>${table.players.map((p) => `<li class="${p.turn ? 'turn' : ''}">${safe(p.name)} <b>${p.tiles}</b></li>`).join('')}</ul>
      <div class="line">${table.line.map((t) => domino(t, t[0] === t[1])).join('') || '<p>Quem tem o 6 e 6 começa</p>'}</div>
      <div class="hand">${table.hand.map((t, i) => `<div data-key="${i + 1}">${domino(t, true)}<kbd>${i + 1}</kbd></div>`).join('')}</div>`;
  }

  setMoney(money: number): void {
    if (this.isNew('money', String(money))) this.purse.textContent = `R$ ${money}`;
  }

  /** The frame of the camera, which hides the rest of the interface. */
  setPhoto(on: boolean): void {
    this.viewfinder.hidden = !on;
    this.root.classList.toggle('photo', on);
  }

  flash(): void {
    this.viewfinder.animate([{ background: '#fff' }, { background: 'transparent' }], 350);
  }

  /** Where the delivery is, always inside the screen. Null hides it. */
  setGoal(text: string | null, at: Spot | null): void {
    this.goalMark.hidden = text === null;
    if (text === null) return;
    if (this.isNew('goal', text)) this.goalMark.querySelector('span')!.textContent = text;
    // Behind the camera, it waits at the bottom of the picture.
    place(this.goalMark, at ? { x: clamp(at.x, 0.72), y: clamp(at.y, 0.5) } : { x: 0, y: -0.5 });
  }

  /** Where the own car is, with its distance in metres. Null hides it. */
  setCarMark(distance: number | null, at: Spot | null): void {
    this.carMark.hidden = distance === null || at === null || Math.abs(at.x) > 0.96 || Math.abs(at.y) > 0.9;
    if (this.carMark.hidden) return;
    const text = `${Math.round(distance!)} m`;
    if (this.isNew('mark', text)) this.carMark.querySelector('span')!.textContent = text;
    place(this.carMark, at!);
  }

  update(dt: number): void {
    this.chat.update(dt);
    this.customizer.update();
    this.frames++;
    if ((this.framesTime += dt) >= 0.5) {
      this.fps.firstElementChild!.textContent = `${Math.round(this.frames / this.framesTime)} FPS`;
      this.frames = this.framesTime = 0;
    }
    if (this.cardTime > 0 && (this.cardTime -= dt) <= 0) {
      this.card.hidden = true;
      this.card.replaceChildren();
    }
    if (this.placeTime > 0 && (this.placeTime -= dt) <= 0) this.place.hidden = true;
  }
}

const safe = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Places of the pips, in a square of 3 by 3. */
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function domino([a, b]: Domino, upright: boolean): string {
  const half = (n: number, k: number): string => PIPS[n]!.map((p) => `<circle cx="${5 + (p % 3) * 5 + (upright ? 0 : k * 20)}" cy="${5 + Math.floor(p / 3) * 5 + (upright ? k * 20 : 0)}" r="1.9"/>`).join('');
  const [w, h] = upright ? [20, 40] : [40, 20];
  return `<svg class="domino" viewBox="0 0 ${w} ${h}" style="aspect-ratio:${w}/${h}" aria-label="${a} e ${b}"><path d="${upright ? 'M3 20h14' : 'M20 3v14'}"/>${half(a, 0)}${half(b, 1)}</svg>`;
}

const clamp = (value: number, most: number): number => Math.min(most, Math.max(-most, value));
function place(element: HTMLElement, { x, y }: Spot): void {
  element.style.translate = `calc(${((x + 1) * 50).toFixed(2)}vw - 50%) calc(${((1 - y) * 50).toFixed(2)}vh - 100%)`;
}

/** Keys written in the code, one cap for each. */
const keys = (text: string): string => text.split(' ').map((k) => (k === 'ou' || k === 'a' ? k : `<kbd>${k}</kbd>`)).join(' ');
