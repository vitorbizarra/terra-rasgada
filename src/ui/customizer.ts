import { LOOK, LOOK_KEYS, groupOf, optionsOf, shuffleLook } from '../../shared/look.ts';
import type { Look, LookGroup, LookKey } from '../../shared/look.ts';

const GROUPS: [LookGroup, string][] = [['character', 'Personagem'], ['car', 'Carro']];
const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Form with every option of the look, made from the lists that the models use. */
export class Customizer {
  readonly root: HTMLElement;
  private look: Look;
  private group: LookGroup = 'character';
  private readonly onChange: (look: Look) => void;
  private readonly onGroup: (group: LookGroup) => void;

  constructor(look: Look, onChange: (look: Look) => void, onGroup: (group: LookGroup) => void, onDone: () => void) {
    this.look = { ...look };
    this.onChange = onChange;
    this.onGroup = onGroup;
    this.root = document.createElement('section');
    this.root.className = 'panel customizer';
    this.root.setAttribute('aria-label', 'Personalizar');
    this.root.hidden = true;
    // The text comes from the code, never from other players.
    this.root.innerHTML = `
      <div class="tabs" role="group" aria-label="O que personalizar">
        ${GROUPS.map(([id, name]) => `<button type="button" data-group="${id}">${name}</button>`).join('')}
      </div>
      ${GROUPS.map(([id]) => `<form data-fields="${id}">${LOOK_KEYS.filter((k) => groupOf(k) === id).map(field).join('')}</form>`).join('')}
      <div class="actions">
        <button type="button" class="second" data-shuffle>Sortear</button>
        <button type="button" data-done>Pronto</button>
      </div>`;
    this.root.addEventListener('change', (e) => {
      const { name, value } = e.target as HTMLInputElement;
      this.set({ ...this.look, [name as LookKey]: Number(value) });
    });
    this.root.addEventListener('submit', (e) => e.preventDefault());
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-group]')) {
      button.addEventListener('click', () => this.show(button.dataset['group'] as LookGroup));
    }
    this.root.querySelector('[data-shuffle]')!.addEventListener('click', () => this.set(shuffleLook(this.look, this.group)));
    this.root.querySelector('[data-done]')!.addEventListener('click', onDone);
    this.mark();
  }

  show(group = this.group): void {
    this.group = group;
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-group]')) button.setAttribute('aria-pressed', String(button.dataset['group'] === group));
    for (const form of this.root.querySelectorAll<HTMLElement>('[data-fields]')) form.hidden = form.dataset['fields'] !== group;
    this.onGroup(group);
  }

  private set(look: Look): void {
    this.look = look;
    this.mark();
    this.onChange(look);
  }

  private mark(): void {
    for (const key of LOOK_KEYS) {
      this.root.querySelector<HTMLInputElement>(`input[name="${key}"][value="${this.look[key]}"]`)!.checked = true;
    }
  }
}

function field(key: LookKey): string {
  const options = optionsOf(key).map(({ name, color }, i) => {
    const input = `<input type="radio" name="${key}" value="${i}"${color === null ? '' : ` aria-label="${name}"`} />`;
    return color === null
      ? `<label class="choice">${input}<span>${name}</span></label>`
      : `<label class="swatch" title="${name}">${input}<span style="background:${hex(color)}"></span></label>`;
  });
  return `<fieldset><legend>${LOOK[key].label}</legend>${options.join('')}</fieldset>`;
}
