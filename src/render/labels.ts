import { CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial } from 'three';

const FAMILY = '"Barlow Semi Condensed", "Segoe UI", system-ui, sans-serif';
const PAPER = '#fbf1e0';
const INK = '#33190f';

function toSprite(canvas: HTMLCanvasElement, metresPerPixel: number): Sprite {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  sprite.scale.set(canvas.width * metresPerPixel, canvas.height * metresPerPixel, 1);
  return sprite;
}

/** Name over the head of somebody. */
export function createName(nick: string): Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = `bold 44px ${FAMILY}`;
  g.font = font;
  canvas.width = Math.ceil(g.measureText(nick).width) + 40;
  canvas.height = 64;
  g.font = font;
  g.fillStyle = 'rgb(51 25 15 / 0.72)';
  g.beginPath();
  g.roundRect(0, 0, canvas.width, canvas.height, 12);
  g.fill();
  g.fillStyle = PAPER;
  g.textBaseline = 'middle';
  g.fillText(nick, 20, 34);
  return toSprite(canvas, 0.26 / 64);
}

/** Lines no wider than `widest`. Words that do not fit alone are cut. */
export function wrapText(text: string, widest: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && measure(`${line} ${word}`) <= widest) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const letter of word) {
      if (line && measure(line + letter) > widest) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** What somebody said, in a balloon whose tip is at the position of the sprite. */
export function createBubble(text: string): Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = `36px ${FAMILY}`;
  g.font = font;
  const lines = wrapText(text, 460, (t) => g.measureText(t).width);
  const width = Math.max(90, ...lines.map((l) => g.measureText(l).width)) + 48;
  const body = lines.length * 44 + 30;
  canvas.width = Math.ceil(width);
  canvas.height = body + 22;
  g.font = font;
  g.fillStyle = PAPER;
  g.beginPath();
  g.roundRect(0, 0, canvas.width, body, 24);
  g.moveTo(canvas.width / 2 - 18, body - 1);
  g.lineTo(canvas.width / 2, body + 22);
  g.lineTo(canvas.width / 2 + 18, body - 1);
  g.fill();
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, canvas.width / 2, 15 + 44 * (i + 0.5)));
  const sprite = toSprite(canvas, 0.0046);
  sprite.center.set(0.5, 0);
  return sprite;
}

export function disposeLabel(label: Sprite): void {
  label.removeFromParent();
  label.material.map?.dispose();
  label.material.dispose();
}
