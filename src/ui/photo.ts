import { clockText } from '../core/dayCycle.ts';

const MARGIN = 18;

/** Name of the file: only plain letters, numbers and dashes. */
export const photoName = (place: string, hour: number): string =>
  `terra-rasgada-${place.normalize('NFD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/[\s_-]+/g, '-')}-${clockText(hour).replace(':', 'h')}.jpg`;

/** For the album: small enough for the storage of the browser. */
export function smallPhoto(canvas: HTMLCanvasElement): string {
  const copy = document.createElement('canvas'), ratio = Math.min(canvas.width / canvas.height, 16 / 9);
  copy.height = 108;
  copy.width = Math.round(108 * ratio);
  const width = canvas.height * ratio;
  copy.getContext('2d')!.drawImage(canvas, (canvas.width - width) / 2, 0, width, canvas.height, 0, 0, copy.width, copy.height);
  return copy.toDataURL('image/jpeg', 0.6);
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
  g.fillStyle = '#fbf1e0';
  g.textBaseline = 'bottom';
  g.font = `${22 * unit}px Bungee, sans-serif`;
  g.fillText('Terra Rasgada', MARGIN * unit, copy.height - (MARGIN + 20) * unit);
  g.font = `bold ${16 * unit}px "Barlow Semi Condensed", sans-serif`;
  g.fillText(`${place}, ${clockText(hour)} · © colaboradores do OpenStreetMap`, MARGIN * unit, copy.height - MARGIN * unit);
  copy.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = photoName(place, hour);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }, 'image/jpeg', 0.92);
}
