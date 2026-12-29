import { CanvasTexture, SRGBColorSpace } from 'three';

export interface AtlasStyle {
  background: string;
  color: string;
}

export interface AtlasCell {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const WIDTH = 2048;
const COLUMNS = 4;
const CELL_WIDTH = WIDTH / COLUMNS;
const CELL_HEIGHT = 64;

/** Draws many short texts into one texture, so that all signs share a material. */
export class TextAtlas {
  readonly texture: CanvasTexture;
  private readonly cells = new Map<string, AtlasCell>();

  constructor(entries: { key: string; text: string; style: AtlasStyle }[]) {
    const rows = Math.max(1, Math.ceil(entries.length / COLUMNS));
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = rows * CELL_HEIGHT;
    const ctx = canvas.getContext('2d')!;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    entries.forEach(({ key, text, style }, i) => {
      const x = (i % COLUMNS) * CELL_WIDTH;
      const y = Math.floor(i / COLUMNS) * CELL_HEIGHT;
      ctx.fillStyle = style.background;
      ctx.fillRect(x, y, CELL_WIDTH, CELL_HEIGHT);
      ctx.fillStyle = style.color;
      let size = 46;
      do ctx.font = `bold ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
      while (ctx.measureText(text).width > CELL_WIDTH - 36 && --size > 14);
      ctx.fillText(text, x + CELL_WIDTH / 2, y + CELL_HEIGHT / 2 + 2);
      // Half a pixel inside, so that neighbours do not bleed in.
      this.cells.set(key, {
        u0: (x + 1) / WIDTH,
        u1: (x + CELL_WIDTH - 1) / WIDTH,
        v0: 1 - (y + CELL_HEIGHT - 1) / canvas.height,
        v1: 1 - (y + 1) / canvas.height,
      });
    });
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  cell(key: string): AtlasCell {
    const cell = this.cells.get(key);
    if (!cell) throw new Error(`Missing text in the atlas: ${key}`);
    return cell;
  }
}
