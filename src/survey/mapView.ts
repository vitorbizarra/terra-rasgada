import type { FacadeRecords } from '../../shared/facade.ts';
import type { Tile, Vec3 } from '../../shared/mapFormat.ts';
import type { Block, Ring } from './blocks.ts';

const NS = 'http://www.w3.org/2000/svg';
const GROUND: Partial<Record<keyof Tile['surfaces'], string>> = { road: '#6b686b', sidewalk: '#cfc4b2', plaza: '#efe0b0', green: '#b9cf9b', water: '#8fb9c4' };

function make<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, String(v));
  return el;
}
const path = (ring: readonly (readonly [number, number])[]): string => `M${ring.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`;
const flat = (ring: Vec3[]): Ring => ring.map(([x, , z]) => [x, z]);

/** Map with zoom and drag. North is up. */
export class MapView {
  onPick: (id: string) => void = () => undefined;
  /** Called with each point while drawing. */
  onPoint: (p: [x: number, z: number]) => void = () => undefined;
  private readonly svg: SVGSVGElement;
  private readonly ground = make('g', {});
  private readonly blocks = make('g', {});
  private readonly texts = make('g', {});
  private readonly draft = make('path', { class: 'draft', d: '' });
  private readonly shapes = new Map<string, SVGPathElement>();
  private view = { x: 0, z: 0, scale: 1 };
  private chosen: string | null = null;
  private drawing = false;

  constructor(svg: SVGSVGElement) {
    this.svg = svg;
    svg.append(this.ground, this.blocks, this.texts, this.draft);
    this.listen();
  }

  showGround(tiles: Tile[]): void {
    for (const [kind, fill] of Object.entries(GROUND) as [keyof Tile['surfaces'], string][]) {
      const d = tiles.flatMap((t) => t.surfaces[kind]).map((p) => [p.outer, ...p.holes].map((r) => path(flat(r))).join('')).join('');
      this.ground.append(make('path', { d, fill, 'fill-rule': 'evenodd' }));
    }
  }

  showBlocks(blocks: Block[], records: FacadeRecords, tiles: Tile[]): void {
    this.blocks.replaceChildren();
    this.texts.replaceChildren();
    this.shapes.clear();
    for (const b of blocks) {
      const shape = make('path', { d: path(b.ring), 'data-id': b.id });
      this.shapes.set(b.id, shape);
      this.blocks.append(shape);
      if (b.number) {
        const text = make('text', { x: b.centre[0], y: b.centre[1], class: 'number' });
        text.textContent = String(b.number);
        this.texts.append(text);
      }
    }
    const longest = new Map<string, { length: number; x: number; z: number; angle: number }>();
    for (const r of tiles.flatMap((t) => t.roads)) {
      for (let i = 1; r.name && i < r.line.length; i++) {
        const [ax, , az] = r.line[i - 1]!, [bx, , bz] = r.line[i]!;
        const length = Math.hypot(bx - ax, bz - az);
        if (length <= (longest.get(r.name)?.length ?? 0)) continue;
        let angle = (Math.atan2(bz - az, bx - ax) * 180) / Math.PI;
        if (Math.abs(angle) > 90) angle -= 180 * Math.sign(angle);
        longest.set(r.name, { length, x: (ax + bx) / 2, z: (az + bz) / 2, angle });
      }
    }
    for (const [name, { x, z, angle }] of longest) {
      const text = make('text', { class: 'name', transform: `translate(${x} ${z}) rotate(${angle}) translate(0 2)` });
      text.textContent = name;
      this.texts.append(text);
    }
    this.paint(blocks, records);
  }

  paint(blocks: Block[], records: FacadeRecords): void {
    for (const b of blocks) {
      const state = records[b.id] && b.state !== 'fixed' ? (records[b.id]!.kind === 'empty' ? 'gone' : 'done') : b.state;
      this.shapes.get(b.id)?.setAttribute('class', `b ${state}${b.id === this.chosen ? ' chosen' : ''}`);
    }
  }

  choose(id: string | null): void {
    if (this.chosen) this.shapes.get(this.chosen)?.classList.remove('chosen');
    this.chosen = id;
    const shape = id ? this.shapes.get(id) : null;
    shape?.classList.add('chosen');
    shape?.parentNode?.append(shape);
  }

  lookAt([x, z]: readonly [number, number], width = 160): void {
    this.view = { x, z, scale: width / Math.max(1, this.svg.clientWidth) };
    this.apply();
  }

  setDrawing(on: boolean, points: Ring = []): void {
    this.drawing = on;
    this.svg.classList.toggle('drawing', on);
    this.draft.setAttribute('d', on && points.length ? (points.length > 1 ? path(points) : `M${points[0]![0] - 0.5} ${points[0]![1]}h1`) : '');
  }

  private apply(): void {
    const { x, z, scale } = this.view;
    const w = this.svg.clientWidth * scale, h = this.svg.clientHeight * scale;
    this.svg.setAttribute('viewBox', `${x - w / 2} ${z - h / 2} ${w} ${h}`);
  }

  private at(e: MouseEvent): [number, number] {
    const box = this.svg.getBoundingClientRect();
    const { x, z, scale } = this.view;
    return [x + (e.clientX - box.left - box.width / 2) * scale, z + (e.clientY - box.top - box.height / 2) * scale];
  }

  private listen(): void {
    const { svg } = this;
    let from: { x: number; y: number; moved: boolean } | null = null;
    svg.addEventListener('pointerdown', (e) => {
      from = { x: e.clientX, y: e.clientY, moved: false };
    });
    svg.addEventListener('pointermove', (e) => {
      if (!from || !e.buttons) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!from.moved && Math.hypot(dx, dy) < 5) return;
      // Only once it is a drag, or the click would no longer reach the building.
      if (!from.moved) svg.setPointerCapture(e.pointerId);
      from = { x: e.clientX, y: e.clientY, moved: true };
      this.view.x -= dx * this.view.scale;
      this.view.z -= dy * this.view.scale;
      this.apply();
    });
    svg.addEventListener('pointerup', (e) => {
      const click = from && !from.moved;
      from = null;
      if (!click) return;
      if (this.drawing) {
        const [x, z] = this.at(e);
        this.onPoint([Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
        return;
      }
      const id = (e.target as Element).getAttribute('data-id');
      if (id) this.onPick(id);
    });
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [x, z] = this.at(e);
      const scale = Math.min(1.5, Math.max(0.03, this.view.scale * Math.exp(e.deltaY * 0.0015)));
      const k = scale / this.view.scale;
      this.view = { x: x + (this.view.x - x) * k, z: z + (this.view.z - z) * k, scale };
      this.apply();
    }, { passive: false });
    addEventListener('resize', () => this.apply());
  }
}
