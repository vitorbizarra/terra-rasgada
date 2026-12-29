import { Color } from 'three';
import type { Landmark } from '../../shared/mapFormat.ts';
import { landmarkModel } from '../landmarks/models.ts';
import type { P3, Part } from '../landmarks/parts.ts';
import { corners, placer } from '../landmarks/placement.ts';
import type { Extra, GeometryBuilder, Point } from './geometryBuilder.ts';
import { FACADE } from './materials.ts';
import { engravedKey } from './signs.ts';
import type { Label } from './signs.ts';

const PLAIN: Extra = [0, -1, FACADE.plain, 0];
const FLOOR: Extra = [0, -1, FACADE.floor, 0];
const colors = new Map<number, Color>();

function colorOf(hex: number): Color {
  let c = colors.get(hex);
  if (!c) colors.set(hex, (c = new Color(hex)));
  return c;
}

/** Adds a landmark to the buildings of its tile. */
export function addLandmark(g: GeometryBuilder, l: Landmark, labels: Label[]): void {
  const model = landmarkModel(l.kind);
  for (const part of model.parts) addPart(g, l, part);
  for (const t of model.texts ?? []) {
    const place = placer(l, t.turn);
    const [x, y, z] = place([t.x, t.y, t.z]);
    const ahead = place([t.x, t.y, t.z + 1]);
    labels.push({ text: t.text, engraved: engravedKey(t), x, y, z, nx: ahead[0] - x, nz: ahead[2] - z, width: t.width, height: t.height });
  }
}

function addPart(g: GeometryBuilder, l: Landmark, part: Part): void {
  if (part.shape === 'ramp') return;
  const place = placer(l, part.turn);
  const color = colorOf(part.color);
  const extra = part.shape === 'sheet' && part.floor ? FLOOR : PLAIN;
  const face = (points: readonly P3[]): void => {
    g.face(points.map((p): Point => place(p)), color, points.map(() => extra));
  };
  if (part.shape === 'sheet') {
    face(part.points);
    face([...part.points].reverse());
    return;
  }
  // Each point of the ring gives two corners: low and high, or back and front.
  const all = corners(part);
  const n = part.ring.length;
  const first = (i: number): P3 => all[(i % n) * 2]!;
  const second = (i: number): P3 => all[(i % n) * 2 + 1]!;
  const each = (at: (i: number) => P3): P3[] => part.ring.map((_, i) => at(i));
  const area = part.ring.reduce((sum, p, i) => {
    const q = part.ring[(i + 1) % n]!;
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  if (part.shape === 'prism') {
    // Rings on the ground may go either way round.
    const flip = area < 0;
    for (let i = 0; i < n; i++) {
      const side = [first(i + 1), first(i), second(i), second(i + 1)];
      face(flip ? side.reverse() : side);
    }
    if (part.top[0] * part.top[1] > 0.01) face(flip ? each(second) : each(second).reverse());
    if (part.under) face(flip ? each(first).reverse() : each(first));
    return;
  }
  for (let i = 0; i < n; i++) face([first(i), first(i + 1), second(i + 1), second(i)]);
  face(each(second));
  if (part.back) face(each(first).reverse());
}
