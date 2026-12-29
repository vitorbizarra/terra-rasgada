import { parseRecords } from '../../shared/facade.ts';
import type { FacadeRecord, FacadeRecords } from '../../shared/facade.ts';
import type { Manifest, Tile } from '../../shared/mapFormat.ts';
import { area, readBlocks } from './blocks.ts';
import type { Block, Ring } from './blocks.ts';
import { el, recordFields } from './form.ts';
import { MapView } from './mapView.ts';

/* Page to fill in what is known about each building. It only works on the development server. */
const panel = document.querySelector<HTMLElement>('#panel')!;
const status = document.querySelector<HTMLElement>('#status')!;
const view = new MapView(document.querySelector<SVGSVGElement>('#map')!);
const REMEMBER = 'fichas/atual';
const MIN_AREA = 4;

let blocks: Block[] = [];
let tiles: Tile[] = [];
let records: FacadeRecords = {};
/** Changes since the map was last built. */
let pending = 0;

const say = (text: string, bad = false): void => {
  status.textContent = text;
  status.className = bad ? 'bad' : '';
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || body === null) throw new Error((body as { error?: string } | null)?.error ?? 'O servidor não respondeu. Abra esta página pelo "npm run dev".');
  return body as T;
}

const store = (all: FacadeRecords): Promise<unknown> => request('/api/fichas/records', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parseRecords(all)) });

const street = el('select');
const progress = el('p', { className: 'hint' });
const card = el('div');
const rebuild = el('button', { type: 'button' }, 'Atualizar o jogo');
const draw = el('button', { type: 'button' }, 'Desenhar construção que falta');

const queue = (): Block[] => blocks.filter((b) => b.street === street.value && b.state !== 'fixed').sort((a, b) => a.number - b.number);

function showProgress(): void {
  const all = blocks.filter((b) => b.street && b.state !== 'fixed');
  const count = (list: Block[]): number => list.filter((b) => records[b.id]).length;
  const here = queue();
  progress.textContent = `${count(here)} de ${here.length} nesta rua; ${count(all)} de ${all.length} no mapa.`;
  rebuild.disabled = pending === 0;
  view.paint(blocks, records);
}

function fillStreets(): void {
  const chosen = street.value;
  const names = [...new Set(blocks.filter((b) => b.state !== 'fixed').map((b) => b.street).filter((s) => s !== null))].sort((a, b) => a.localeCompare(b, 'pt'));
  street.replaceChildren(...names.map((name) => el('option', { value: name }, name)));
  street.value = names.includes(chosen) ? chosen : names.includes('Rua Cesário Mota') ? 'Rua Cesário Mota' : (names[0] ?? '');
}

function open(block: Block, centre = false): void {
  view.setDrawing(false);
  view.choose(block.id);
  sessionStorage.setItem(REMEMBER, block.id);
  if (block.street && [...street.options].some((o) => o.value === block.street)) street.value = block.street;
  if (centre) view.lookAt(block.centre);
  showProgress();
  const title = el('h2', {}, block.street && block.number ? `${block.street}, número ${block.number} no mapa` : 'Construção no fundo do lote');
  if (block.state === 'fixed') {
    card.replaceChildren(title, el('p', {}, 'Este lugar foi modelado à mão, a partir de fotos, e não usa ficha.'));
    return;
  }
  const saved = records[block.id];
  const draft: Partial<FacadeRecord> = structuredClone(saved) ?? { source: 'memory' };
  const about = block.state === 'invented' ? 'Hoje o jogo inventa esta construção.' : 'O contorno é real; a fachada do jogo é inventada.';
  const list = queue();
  const go = (by: number): void => {
    const next = list[(list.findIndex((b) => b.id === block.id) + by + list.length) % list.length];
    if (next) open(next, true);
  };
  const save = el('button', { type: 'button', className: 'main' }, 'Salvar e ir para a próxima');
  save.addEventListener('click', () => void (async () => {
    if (!draft.kind) return say('Escolha o que é a construção.', true);
    const record = { ...draft, source: draft.source ?? 'memory', ring: saved?.ring ?? block.ring } as FacadeRecord;
    if (await change({ ...records, [block.id]: record }, 'Ficha salva.')) go(1);
  })());
  const previous = el('button', { type: 'button' }, 'Anterior'), next = el('button', { type: 'button' }, 'Pular');
  previous.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));
  const buttons = [save, previous, next];
  if (saved) {
    const drawn = block.id.startsWith('m');
    const remove = el('button', { type: 'button' }, drawn ? 'Apagar construção' : 'Apagar ficha');
    remove.addEventListener('click', () => void (async () => {
      const { [block.id]: _gone, ...rest } = records;
      if (!(await change(rest, 'Ficha apagada.'))) return;
      if (drawn) {
        blocks = blocks.filter((b) => b.id !== block.id);
        view.showBlocks(blocks, records, tiles);
        card.replaceChildren();
        showProgress();
      } else open(block);
    })());
    buttons.push(remove);
  }
  card.replaceChildren(title, el('p', { className: 'hint' }, about), recordFields(draft), el('div', { className: 'row' }, ...buttons));
}

/** The records only change here if the server kept them. */
async function change(next: FacadeRecords, message: string): Promise<boolean> {
  try {
    await store(next);
  } catch (error) {
    say(`Não salvou: ${(error as Error).message}`, true);
    return false;
  }
  records = next;
  pending++;
  say(message);
  showProgress();
  return true;
}

function startDrawing(): void {
  const points: Ring = [];
  view.choose(null);
  view.setDrawing(true);
  const finish = el('button', { type: 'button', className: 'main', disabled: true }, 'Fechar contorno');
  const undo = el('button', { type: 'button' }, 'Desfazer ponto'), cancel = el('button', { type: 'button' }, 'Cancelar');
  const update = (): void => {
    view.setDrawing(true, points);
    finish.disabled = points.length < 3 || area(points) < MIN_AREA;
  };
  view.onPoint = (p) => {
    points.push(p);
    update();
  };
  undo.addEventListener('click', () => {
    points.pop();
    update();
  });
  cancel.addEventListener('click', () => {
    view.setDrawing(false);
    card.replaceChildren();
  });
  finish.addEventListener('click', () => {
    const block: Block = {
      id: `m${Date.now().toString(36)}`, ring: [...points], state: 'real', street: null, number: 0, building: null,
      centre: [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length],
    };
    blocks.push(block);
    view.showBlocks(blocks, records, tiles);
    open(block);
  });
  card.replaceChildren(
    el('h2', {}, 'Construção que falta'),
    el('p', {}, 'Clique em cada canto da construção, em volta dela, e feche o contorno. Arrastar e aproximar o mapa continuam funcionando.'),
    el('div', { className: 'row' }, finish, undo, cancel),
  );
}

async function loadMap(): Promise<void> {
  const get = <T>(file: string): Promise<T> => request<T>(`/map/${file}`, { cache: 'no-store' });
  const manifest = await get<Manifest>('manifest.json');
  [records, tiles] = await Promise.all([request<unknown>('/api/fichas/records').then(parseRecords), Promise.all(manifest.tiles.map((t) => get<Tile>(t.file)))]);
  blocks = readBlocks(tiles, records);
}

rebuild.addEventListener('click', () => void (async () => {
  rebuild.disabled = true;
  say('Gerando o mapa. Leva alguns segundos.');
  try {
    await request('/api/fichas/build', { method: 'POST' });
    pending = 0;
    await loadMap();
    view.showBlocks(blocks, records, tiles);
    fillStreets();
    const current = blocks.find((b) => b.id === sessionStorage.getItem(REMEMBER));
    if (current) open(current);
    say('Pronto. Recarregue o jogo para ver.');
  } catch (error) {
    say(`O mapa não foi gerado: ${(error as Error).message}`, true);
  }
  showProgress();
})());
draw.addEventListener('click', startDrawing);
street.addEventListener('change', () => {
  const first = queue().find((b) => !records[b.id]) ?? queue()[0];
  if (first) open(first, true);
});
view.onPick = (id) => {
  const block = blocks.find((b) => b.id === id);
  if (block) open(block);
};

try {
  await loadMap();
  const legend = ([['invented', 'Inventada pelo jogo'], ['real', 'Contorno real, fachada inventada'], ['done', 'Com ficha'], ['fixed', 'Modelada à mão']] as const).flatMap(([state, text]) => {
    const color = el('i');
    color.style.background = { invented: '#e8776a', real: '#f0b04f', done: '#6fae6b', fixed: '#b79ad0' }[state];
    return [color, el('span', {}, text)];
  });
  panel.append(el('label', {}, el('span', {}, 'Rua'), street), progress, el('div', { className: 'row' }, rebuild, draw), el('hr'), card, el('hr'), el('div', { className: 'legend' }, ...legend));
  view.showGround(tiles);
  view.showBlocks(blocks, records, tiles);
  fillStreets();
  const last = blocks.find((b) => b.id === sessionStorage.getItem(REMEMBER));
  const first = last ?? queue().find((b) => !records[b.id]) ?? queue()[0];
  if (first) open(first, true);
  // The map may be older than the records, if the page was closed before building it.
  pending = Object.keys(records).length;
  showProgress();
  say('Preencha o que souber. Campo vazio deixa o jogo escolher.');
} catch (error) {
  say((error as Error).message, true);
}
