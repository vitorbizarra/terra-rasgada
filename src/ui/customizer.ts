import { LOOK, LOOK_KEYS, STYLES, TABS, groupOf, matters, optionsOf, shuffleLook } from '../../shared/look.ts';
import type { Look, LookGroup, LookKey, LookTab } from '../../shared/look.ts';
import { lookLock } from '../../shared/prices.ts';
import type { Shop } from './ui.ts';
import { icon } from './icons.ts';
import type { Icon } from './icons.ts';
import { Thumbnails } from './thumbnails.ts';

const GROUPS: [LookGroup, string, Icon][] = [['character', 'Personagem', 'person'], ['car', 'Garagem', 'car']];
/** The ready styles are a page of their own in each group. */
type Page = LookTab | 'character-styles' | 'car-styles';
const PAGES: { id: Page; group: LookGroup; label: string; icon: Icon }[] = [
  { id: 'character-styles', group: 'character', label: 'Estilos', icon: 'styles' },
  { id: 'body', ...TABS.body, icon: 'person' },
  { id: 'face', ...TABS.face, icon: 'face' },
  { id: 'hair', ...TABS.hair, icon: 'hair' },
  { id: 'clothes', ...TABS.clothes, icon: 'clothes' },
  { id: 'extras', ...TABS.extras, icon: 'extras' },
  { id: 'car-styles', group: 'car', label: 'Estilos', icon: 'styles' },
  { id: 'model', ...TABS.model, icon: 'car' },
  { id: 'paint', ...TABS.paint, icon: 'paint' },
  { id: 'parts', ...TABS.parts, icon: 'parts' },
];
/** Nothing to see in a picture. */
const UNSEEN: LookKey[] = ['carHorn'];
const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

export interface CustomizerEvents {
  onChange(look: Look): void;
  /** What the camera should show, and whether from close to the face. */
  onView(group: LookGroup, close: boolean): void;
  onDone(): void;
}

/** Wardrobe and garage: every option of the look, made from the lists that the models use. */
export class Customizer {
  readonly root: HTMLElement;
  private look: Look;
  private page: Page = 'character-styles';
  private readonly thumbnails = new Thumbnails();
  private readonly events: CustomizerEvents;
  private readonly shop: Shop;
  /** What somebody asked for and has not paid. */
  private wanted: { key: LookKey; option: number } | null = null;

  constructor(look: Look, events: CustomizerEvents, shop: Shop) {
    this.look = { ...look };
    this.shop = shop;
    this.events = events;
    this.root = document.createElement('section');
    this.root.className = 'panel customizer';
    this.root.setAttribute('aria-label', 'Personalizar');
    this.root.hidden = true;
    // The text comes from the code, never from other players.
    this.root.innerHTML = `
      <div class="groups" role="group" aria-label="O que personalizar">
        ${GROUPS.map(([id, name, i]) => `<button type="button" data-group="${id}">${icon(i)}${name}</button>`).join('')}
      </div>
      ${GROUPS.map(([id, name]) => `<div class="tabs" role="group" aria-label="${name}" data-tabs="${id}">${PAGES.filter((p) => p.group === id).map((p) => `<button type="button" data-page="${p.id}">${icon(p.icon)}<span>${p.label}</span></button>`).join('')}</div>`).join('')}
      <div class="pages">${PAGES.map((p) => `<form data-fields="${p.id}">${p.id.endsWith('-styles') ? styles(p.group) : LOOK_KEYS.filter((k) => LOOK[k].tab === p.id).map(field).join('')}</form>`).join('')}</div>
      <button type="button" class="buy" data-buy hidden></button>
      <div class="actions">
        <button type="button" class="second" data-shuffle>${icon('dice')}Sortear</button>
        <button type="button" data-done>${icon('check')}Pronto</button>
      </div>`;
    this.root.addEventListener('change', (e) => {
      const { name, value } = e.target as HTMLInputElement;
      const key = name as LookKey, option = Number(value);
      this.wanted = this.isLocked(key, option) ? { key, option } : null;
      if (this.wanted) this.mark();
      else this.set({ ...this.look, [key]: option });
    });
    this.root.addEventListener('submit', (e) => e.preventDefault());
    this.root.addEventListener('click', (e) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      if (!button) return;
      const { group, page, style } = button.dataset;
      if (!('buy' in button.dataset)) this.wanted = null;
      if ('buy' in button.dataset) this.buy();
      if (group) this.show(group as LookGroup);
      if (page) this.open(page as Page);
      if (style) this.set({ ...this.look, ...STYLES[Number(style)]!.look });
      if ('shuffle' in button.dataset) this.set(shuffleLook(this.look, this.group, Math.random, (key, option) => !this.isLocked(key, option)));
      if ('done' in button.dataset) events.onDone();
    });
  }

  private get group(): LookGroup {
    return PAGES.find((p) => p.id === this.page)!.group;
  }

  show(group: LookGroup): void {
    this.open(this.group === group ? this.page : PAGES.find((p) => p.group === group)!.id);
  }

  hide(): void {
    this.thumbnails.clear();
  }

  private open(page: Page): void {
    this.page = page;
    const press = (button: HTMLElement, on: boolean): void => button.setAttribute('aria-pressed', String(on));
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-group]')) press(button, button.dataset['group'] === this.group);
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-page]')) press(button, button.dataset['page'] === page);
    for (const tabs of this.root.querySelectorAll<HTMLElement>('[data-tabs]')) tabs.hidden = tabs.dataset['tabs'] !== this.group;
    for (const form of this.root.querySelectorAll<HTMLElement>('[data-fields]')) form.hidden = form.dataset['fields'] !== page;
    this.root.querySelector('.pages')!.scrollTop = 0;
    this.events.onView(this.group, page === 'face' || page === 'hair');
    this.mark();
  }

  private isLocked(key: LookKey, option: number): boolean {
    const lock = lookLock(key, option);
    return lock !== null && !this.shop.owns(lock.id);
  }

  private buy(): void {
    const { wanted } = this;
    if (!wanted) return;
    this.shop.buy(lookLock(wanted.key, wanted.option)!);
    if (this.isLocked(wanted.key, wanted.option)) return;
    this.wanted = null;
    this.set({ ...this.look, [wanted.key]: wanted.option });
  }

  /** The price on each option, and the button that pays. */
  private markPrices(form: HTMLElement): void {
    for (const input of form.querySelectorAll<HTMLInputElement>('input[type=radio]')) {
      const key = input.name as LookKey, option = Number(input.value), label = input.closest('label')!;
      if (this.isLocked(key, option)) label.dataset['price'] = `R$ ${lookLock(key, option)!.price}`;
      else delete label.dataset['price'];
      label.classList.toggle('wanted', this.wanted?.key === key && this.wanted.option === option);
    }
    const button = this.root.querySelector<HTMLButtonElement>('[data-buy]')!, { wanted } = this;
    button.hidden = !wanted;
    if (!wanted) return;
    const { price } = lookLock(wanted.key, wanted.option)!, money = this.shop.money(), { name } = optionsOf(wanted.key)[wanted.option]!;
    button.disabled = money < price;
    button.textContent = money < price ? `${name}: faltam R$ ${price - money}` : `Comprar ${name} por R$ ${price}`;
  }

  private set(look: Look): void {
    this.look = look;
    this.mark();
    this.events.onChange(look);
  }

  /** Shows the look on the open page: what is chosen, what makes sense now, and the pictures. */
  private mark(): void {
    const form = this.root.querySelector<HTMLElement>(`[data-fields="${this.page}"]`)!;
    for (const set of form.querySelectorAll<HTMLElement>('[data-key]')) {
      const key = set.dataset['key'] as LookKey;
      set.hidden = !matters(this.look, key);
      set.querySelector<HTMLInputElement>(`input[value="${this.look[key]}"]`)!.checked = true;
    }
    this.markPrices(form);
    this.thumbnails.clear();
    for (const canvas of form.querySelectorAll('canvas')) {
      const { option, of: key, ready } = canvas.dataset;
      if (ready) this.thumbnails.add(canvas, { ...this.look, ...STYLES[Number(ready)]!.look }, null, this.group);
      else if (matters(this.look, key as LookKey)) {
        const look = { ...this.look, [key as LookKey]: Number(option) };
        // Hats would hide the hair that is being chosen.
        if (key === 'hair') look.hat = LOOK.hat.choices.findIndex(([id]) => id === 'none');
        this.thumbnails.add(canvas, look, key as LookKey);
      }
    }
  }

  /** Draws the pictures that are missing, a few at a time. */
  update(): void {
    if (!this.root.hidden) this.thumbnails.update();
  }
}

const card = (picture: string, name: string): string => `<canvas aria-hidden="true" ${picture}></canvas><span>${name}</span>`;

function styles(group: LookGroup): string {
  const list = STYLES.map((s, i) => (s.group === group ? `<button type="button" class="card" data-style="${i}">${card(`data-ready="${i}"`, s.name)}</button>` : ''));
  return `<fieldset class="cards ${group}"><legend>Comece por um estilo e mude o que quiser</legend>${list.join('')}</fieldset>`;
}

function field(key: LookKey): string {
  const seen = !UNSEEN.includes(key);
  const colors = optionsOf(key)[0]!.color !== null;
  const options = optionsOf(key).map(({ name, color }, i) => {
    const input = `<input type="radio" name="${key}" value="${i}"${color === null ? '' : ` aria-label="${name}"`} />`;
    if (color !== null) return `<label class="swatch" title="${name}">${input}<span style="background:${hex(color)}"></span></label>`;
    return seen ? `<label class="card">${input}${card(`data-of="${key}" data-option="${i}"`, name)}</label>` : `<label class="choice">${input}<span>${name}</span></label>`;
  });
  return `<fieldset data-key="${key}" class="${colors ? 'swatches' : seen ? `cards ${groupOf(key)}` : ''}"><legend>${LOOK[key].label}</legend>${options.join('')}</fieldset>`;
}
