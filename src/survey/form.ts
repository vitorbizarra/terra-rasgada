import { MAX_FLOORS } from '../../shared/facade.ts';
import type { Entrance, FacadeRecord, RecordKind, RoofKind } from '../../shared/facade.ts';
import { TRADE_NAMES } from '../../tools/map/uses.ts';

type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(name: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(name), props);
  node.append(...children);
  return node;
}

const KINDS: [RecordKind, string][] = [
  ['house', 'Casa'], ['shop', 'Loja'], ['apartments', 'Apartamentos'], ['office', 'Escritórios'], ['public', 'Público, escola'], ['warehouse', 'Galpão'],
  ['wall', 'Só muro'], ['empty', 'Não existe nada aqui'],
];
const ROOF_NAMES: [RoofKind, string][] = [['tile', 'Telha de barro'], ['flat', 'Laje'], ['metal', 'Telha metálica']];
const SHOP_DOORS: [Entrance, string][] = [['glass', 'Vitrine'], ['shutter', 'Porta de enrolar'], ['mixed', 'As duas']];
const HOUSE_DOORS: [Entrance, string][] = [['door', 'Porta comum'], ['gate', 'Portão de garagem']];
const SOURCES: [FacadeRecord['source'], string][] = [['memory', 'Memória'], ['visit', 'Fui ver'], ['photo', 'Foto ou captura'], ['commons', 'Wikimedia Commons']];
const WALL_COLORS = ['#f3efe4', '#f0e2c8', '#e8cfa6', '#e6b95a', '#e3b48c', '#d98f6c', '#b0452f', '#b9c79a', '#9cbcc6', '#4f7fa8', '#b9bbb8', '#6c6f73'];
const ACCENTS = ['#c0392b', '#2f6f9f', '#2e8b57', '#e08a1e', '#f2c832', '#7a4a8c', '#ffffff', '#222222'];

let names = 0;
function choices<T extends string>(title: string, options: [T, string][], value: T | undefined, set: (v: T | undefined) => void): HTMLElement {
  const name = `c${names++}`;
  const inputs = options.map(([v, text]) => {
    const input = el('input', { type: 'radio', name, checked: v === value });
    input.addEventListener('change', () => set(v));
    // A second click takes the answer back.
    input.addEventListener('click', () => {
      if (value === v) {
        input.checked = false;
        value = undefined;
        set(undefined);
      } else value = v;
    });
    return el('label', { className: 'choice' }, input, el('span', {}, text));
  });
  const group = el('div', { className: 'field' }, el('span', {}, title), el('div', { className: 'row' }, ...inputs));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', title);
  return group;
}

function colors(title: string, list: string[], value: string | undefined, set: (v: string | undefined) => void): HTMLElement {
  const other = el('input', { type: 'color', value: value ?? '#dddddd', title: 'Outra cor' });
  other.setAttribute('aria-label', `${title}: outra cor`);
  const buttons = list.map((color) => {
    const button = el('button', { type: 'button', className: 'swatch', title: color });
    button.style.background = color;
    button.setAttribute('aria-label', `${title}: ${color}`);
    button.addEventListener('click', () => show(value === color ? undefined : color));
    return button;
  });
  const show = (color: string | undefined, first = false): void => {
    value = color;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i] === color)));
    text.textContent = `${title}${color ? '' : ' (não informada)'}`;
    if (color) other.value = color;
    if (!first) set(color);
  };
  const text = el('span');
  other.addEventListener('input', () => show(other.value));
  show(value, true);
  return el('div', { className: 'field' }, text, el('div', { className: 'row' }, ...buttons, other));
}

/** Fields of one record. They change `draft` directly; only the ones that matter for its kind are shown. */
export function recordFields(draft: Partial<FacadeRecord>): HTMLElement {
  const root = el('div');
  const put = <K extends keyof FacadeRecord>(key: K) => (value: FacadeRecord[K] | undefined): void => {
    if (value === undefined) delete draft[key];
    else draft[key] = value;
  };
  const render = (): void => {
    const { kind } = draft;
    const parts: HTMLElement[] = [choices('O que é', KINDS, kind, (v) => {
      put('kind')(v);
      // Answers about another kind of building would stay hidden in the record.
      delete draft.entrance;
      if (v !== 'shop') for (const key of ['trade', 'awning', 'accent'] as const) delete draft[key];
      render();
    })];
    if (kind && kind !== 'empty') {
      if (kind !== 'wall') {
        const floors = el('input', { type: 'number', min: '1', max: String(MAX_FLOORS), value: draft.floors ? String(draft.floors) : '' });
        floors.addEventListener('input', () => put('floors')(floors.value ? Number(floors.value) : undefined));
        parts.push(el('label', {}, el('span', {}, 'Andares, contando o térreo'), floors));
      }
      parts.push(colors('Cor da parede', WALL_COLORS, draft.wall, put('wall')));
      if (kind === 'shop') {
        const trades = el('datalist', { id: 'trades' }, ...TRADE_NAMES.map((value) => el('option', { value })));
        const trade = el('input', { type: 'text', maxLength: 24, value: draft.trade ?? '', placeholder: 'Ex.: PADARIA. Não use a marca.' });
        trade.setAttribute('list', 'trades');
        trade.addEventListener('input', () => put('trade')(trade.value.trim().toUpperCase() || undefined));
        const awning = el('input', { type: 'checkbox', checked: draft.awning === true });
        awning.addEventListener('change', () => put('awning')(awning.checked));
        // Not ticked means that there is none, and not that nobody knows.
        draft.awning ??= false;
        parts.push(el('label', {}, el('span', {}, 'Ramo, para o letreiro'), trade), trades, colors('Cor do letreiro e do toldo', ACCENTS, draft.accent, put('accent')), el('label', {}, awning, ' Tem toldo'));
      }
      if (kind === 'shop' || kind === 'house') parts.push(choices('Térreo', kind === 'shop' ? SHOP_DOORS : HOUSE_DOORS, draft.entrance, put('entrance')));
      if (kind !== 'wall') parts.push(choices('Telhado', ROOF_NAMES, draft.roof, put('roof')));
    }
    if (kind) {
      const note = el('textarea', { maxLength: 500, value: draft.note ?? '' });
      note.addEventListener('input', () => put('note')(note.value.trim() || undefined));
      parts.push(choices('De onde vem a informação', SOURCES, draft.source, put('source')), el('label', {}, el('span', {}, 'Observação'), note));
    }
    root.replaceChildren(...parts);
  };
  render();
  return root;
}
