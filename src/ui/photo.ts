import { clockText } from '../core/dayCycle.ts';

const MARGIN = 18;
const INK = '#33190f', PAPER = '#fbf1e0', EARTH = '#a8482a', TEAL = '#2f7d86';
const CREDITS = '© colaboradores do OpenStreetMap';

/** Name of the file: only plain letters, numbers and dashes. */
export const photoName = (place: string, hour: number, postcard = false): string =>
  `terra-rasgada-${postcard ? 'postal-' : ''}${place.normalize('NFD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_-]+/g, '-')}-${clockText(hour).replace(':', 'h')}.jpg`;

/** For the album: small enough for the storage of the browser. */
export function smallPhoto(canvas: HTMLCanvasElement): string {
  const copy = document.createElement('canvas'), ratio = Math.min(canvas.width / canvas.height, 16 / 9);
  copy.height = 108;
  copy.width = Math.round(108 * ratio);
  const width = canvas.height * ratio;
  copy.getContext('2d')!.drawImage(canvas, (canvas.width - width) / 2, 0, width, canvas.height, 0, 0, copy.width, copy.height);
  return copy.toDataURL('image/jpeg', 0.6);
}

/** For a picture of the album that stayed in another browser. */
export function missingPhoto(): string {
  const copy = document.createElement('canvas');
  [copy.width, copy.height] = [192, 108];
  const g = copy.getContext('2d')!;
  g.fillStyle = '#e6cfa8';
  g.fillRect(0, 0, 192, 108);
  g.fillStyle = INK;
  g.font = 'bold 15px "Barlow Semi Condensed", sans-serif';
  g.textAlign = 'center';
  g.fillText('Ficou no outro', 96, 50);
  g.fillText('navegador', 96, 70);
  return copy.toDataURL('image/jpeg', 0.6);
}

const jpeg = (canvas: HTMLCanvasElement): Promise<Blob | null> => new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));

function download(blob: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Downloads what is on the canvas, with the credits of the map. Call it right after drawing. */
export function savePhoto(canvas: HTMLCanvasElement, place: string, hour: number): void {
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const g = copy.getContext('2d')!;
  g.drawImage(canvas, 0, 0);
  const unit = copy.height / 720;
  g.shadowColor = 'rgb(0 0 0 / 0.7)';
  g.shadowBlur = 5 * unit;
  g.fillStyle = PAPER;
  g.textBaseline = 'bottom';
  g.font = `${22 * unit}px Bungee, sans-serif`;
  g.fillText('Terra Rasgada', MARGIN * unit, copy.height - (MARGIN + 20) * unit);
  g.font = `bold ${16 * unit}px "Barlow Semi Condensed", sans-serif`;
  g.fillText(`${place}, ${clockText(hour)} · ${CREDITS}`, MARGIN * unit, copy.height - MARGIN * unit);
  void jpeg(copy).then((blob) => blob && download(blob, photoName(place, hour)));
}

const CARD = { width: 1800, edge: 56, foot: 190 };

/** Opens the list of apps of a phone. Only works in answer to a whole tap. */
export type Share = () => void;

/** Downloads a postcard, or gives the way to share it where that is possible. */
export async function savePostcard(picture: HTMLCanvasElement, place: string, hour: number, touch: boolean): Promise<Share | null> {
  const name = photoName(place, hour, true), blob = await jpeg(picture);
  if (!blob) return null;
  const data = { files: [new File([blob], name, { type: 'image/jpeg' })] };
  if (!touch || !navigator.canShare?.(data)) {
    download(blob, name);
    return null;
  }
  // Whoever closes the list does not want the picture.
  return () => void navigator.share(data).catch((e: unknown) => (e as DOMException).name === 'AbortError' || download(blob, name));
}

/** The same picture as a postcard. Call it right after drawing. */
export function drawPostcard(canvas: HTMLCanvasElement, place: string, hour: number): HTMLCanvasElement {
  const { width, edge, foot } = CARD, w = width - edge * 2, ratio = Math.min(16 / 9, Math.max(4 / 3, canvas.width / canvas.height)), h = Math.round(w / ratio);
  const copy = document.createElement('canvas');
  copy.width = width;
  copy.height = h + edge + foot;
  const g = copy.getContext('2d')!;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, width, copy.height);
  const from = Math.min(canvas.width, canvas.height * ratio), tall = Math.min(canvas.height, canvas.width / ratio);
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, (canvas.width - from) / 2, (canvas.height - tall) / 2, from, tall, edge, edge, w, h);
  g.strokeStyle = EARTH;
  g.lineWidth = 5;
  g.strokeRect(edge - 9, edge - 9, w + 18, h + 18);
  const middle = edge + h + foot / 2 + 4;
  g.textBaseline = 'middle';
  g.fillStyle = EARTH;
  g.font = '66px Bungee, sans-serif';
  g.fillText('Lembrança de Sorocaba', edge, middle - 24);
  g.fillStyle = INK;
  g.font = 'bold 38px "Barlow Semi Condensed", sans-serif';
  g.fillText(`${place}, ${clockText(hour)}`, edge, middle + 38);
  g.textAlign = 'right';
  g.font = '30px Bungee, sans-serif';
  g.fillText('Terra Rasgada', width - edge, middle - 20);
  g.font = '24px "Barlow Semi Condensed", sans-serif';
  g.fillText(CREDITS, width - edge, middle + 36);
  stamp(g, width - edge - 236, edge + 34);
  return copy;
}

/** The obelisk in front of the sun, on paper with teeth. */
function stamp(g: CanvasRenderingContext2D, x: number, y: number): void {
  const w = 200, h = 244, tooth = 20;
  g.save();
  g.translate(x, y);
  g.shadowColor = 'rgb(0 0 0 / 0.35)';
  g.shadowBlur = 14;
  g.fillStyle = PAPER;
  g.beginPath();
  // Half circles cut from the four sides.
  const side = (x0: number, y0: number, dx: number, dy: number, length: number): void => {
    for (let s = tooth / 2; s < length; s += tooth) g.arc(x0 + dx * s, y0 + dy * s, 6, Math.atan2(-dy, -dx), Math.atan2(dy, dx), true);
  };
  side(0, 0, 1, 0, w);
  side(w, 0, 0, 1, h);
  side(w, h, -1, 0, w);
  side(0, h, 0, -1, h);
  g.closePath();
  g.fill();
  g.shadowColor = 'transparent';
  g.beginPath();
  g.rect(18, 18, w - 36, h - 36);
  g.clip();
  g.fillStyle = TEAL;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f0b43a';
  g.beginPath();
  g.arc(w / 2, 112, 52, 0, 7);
  g.fill();
  g.fillStyle = EARTH;
  g.fillRect(0, 178, w, h);
  g.fillStyle = PAPER;
  g.beginPath();
  for (const [px, py] of [[86, 182], [93, 62], [100, 48], [107, 62], [114, 182]] as const) g.lineTo(px, py);
  g.fill();
  g.fillRect(74, 178, 52, 12);
  g.font = '19px Bungee, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SOROCABA', w / 2, 210);
  g.restore();
}
