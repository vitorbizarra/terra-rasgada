import { Color, IcosahedronGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { PropKind } from '../../shared/mapFormat.ts';
import { createParkedCar } from './carModel.ts';
import { addBox, addFrustum } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { CONCRETE, METAL, PALM_LEAF, PALM_TRUNK, TRUNK } from './palette.ts';

const WHITE = new Color(1, 1, 1);
const WOOD = new Color(0x8a5a38);
const DARK = new Color(0x26282b);
const LAMP = new Color(0xf6e3b0);
const BARK = new Color(0x6a5a4a);
const BLOSSOM = new Color(0xe0a52c);
const BLOSSOM_DARK = new Color(0xc98a28);
const BOARD = new Color(0xe9e7e0);
const SIGN_RED = new Color(0xc4261d);
const BOOTH = new Color(0xe07a28);
const IRON = new Color(0x4a474a);

function column(g: GeometryBuilder, x: number, y0: number, z: number, r0: number, x1: number, y1: number, z1: number, r1: number, color: Color, sides = 5): void {
  const at = (i: number, top: boolean): Point => {
    const a = (-i / sides) * Math.PI * 2;
    return top ? [x1 + Math.cos(a) * r1, y1, z1 + Math.sin(a) * r1] : [x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0];
  };
  for (let i = 0; i < sides; i++) g.face([at(i, false), at(i + 1, false), at(i + 1, true), at(i, true)], color);
}

function blob(g: GeometryBuilder, radius: number, x: number, y: number, z: number, flat = 0.75, detail = 1, color = WHITE): void {
  const p = new IcosahedronGeometry(radius, detail).getAttribute('position');
  const at = (k: number): Point => {
    // A bump that depends on the direction, so that neighbouring faces still meet.
    const px = p.getX(k), py = p.getY(k), pz = p.getZ(k);
    const bump = 1 + 0.13 * Math.sin(px * 3.1 + x) * Math.cos(pz * 2.7 + z) + 0.08 * Math.sin(py * 4.3 + y);
    return [px * bump + x, py * bump * flat + y, pz * bump + z];
  };
  for (let i = 0; i < p.count; i += 3) g.face([at(i), at(i + 1), at(i + 2)], color);
}

function tree(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.26, 0.1, 2.6, 0, 0.16, TRUNK);
  column(g, 0.1, 2.3, 0, 0.12, 1.1, 3.7, 0.5, 0.07, TRUNK, 4);
  column(g, 0.1, 2.3, 0, 0.12, -0.9, 3.8, -0.5, 0.07, TRUNK, 4);
  blob(g, 1.9, 0.1, 4.7, 0);
  blob(g, 1.4, 1.5, 4.1, 0.7);
  blob(g, 1.45, -1.3, 4.2, -0.7);
  return g.build();
}

/** Ipê in flower: a thin trunk and a light, layered crown. */
function ipe(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.2, 0.15, 2.8, 0.1, 0.12, TRUNK);
  for (const [x, z, y] of [[1.2, 0.3, 4], [-1, 0.7, 4.2], [-0.1, -1.2, 4.1]] as const) column(g, 0.15, 2.7, 0.1, 0.09, x, y, z, 0.04, TRUNK, 4);
  blob(g, 1.35, 1.2, 4.4, 0.3, 0.6);
  blob(g, 1.3, -1, 4.6, 0.8, 0.6);
  blob(g, 1.25, -0.1, 4.5, -1.2, 0.6);
  blob(g, 1.2, 0.1, 5.3, 0, 0.6);
  return g.build();
}

function palm(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.24, 0.12, 4, 0.05, 0.16, PALM_TRUNK, 6);
  column(g, 0.12, 4, 0.05, 0.16, 0.3, 7.4, 0, 0.13, PALM_TRUNK, 6);
  const leaves = 9;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2;
    const cos = Math.cos(a), sin = Math.sin(a);
    const at = (r: number, y: number, side: number): Point => [0.3 + cos * r - sin * side, 7.4 + y, sin * r + cos * side];
    g.face([at(0.05, 0, -0.08), at(0.05, 0, 0.08), at(1.3, 0.55, 0.38), at(1.3, 0.55, -0.38)], PALM_LEAF);
    g.face([at(1.3, 0.55, -0.38), at(1.3, 0.55, 0.38), at(2.7, -0.4, 0.05), at(2.7, -0.4, -0.05)], PALM_LEAF);
  }
  return g.build();
}

/** Tree of the streets of Sorocaba: a wide, flat crown with yellow flowers on top. */
function sibipiruna(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.42, 0.25, 2.2, 0.1, 0.27, BARK, 7);
  for (const [x, y, z] of [[2.2, 4.9, 0.6], [-1.6, 5.1, 1.4], [-0.6, 5, -2], [1, 5.4, -1.2]] as const) column(g, 0.25, 2, 0.1, 0.2, x, y, z, 0.08, BARK, 5);
  const crown = [[2.5, 5.6, 0.7, 2], [-1.9, 5.8, 1.7, 2.1], [-0.7, 5.7, -2.3, 2], [1.2, 6.2, -1.4, 1.8], [0.1, 6.7, 0.4, 2.1]] as const;
  for (const [x, y, z, r] of crown) blob(g, r, x, y, z, 0.5);
  // Flowers, on the side of the sky.
  for (const [x, y, z, r] of crown) for (let i = 0; i < 5; i++) {
    const a = i * 1.35 + x, d = r * (i ? 0.62 : 0);
    blob(g, 0.55, x + Math.cos(a) * d, y + r * (i ? 0.4 : 0.5), z + Math.sin(a) * d, 0.55, 0, i % 2 ? BLOSSOM : BLOSSOM_DARK);
  }
  return g.build();
}

/** Concrete pole with two cross-arms, insulators, coiled cables and a street light over the road, which is to its left. */
function poleParts(): GeometryBuilder {
  const g = new GeometryBuilder();
  column(g, 0, -0.4, 0, 0.18, 0, 8, 0, 0.12, CONCRETE, 6);
  for (const [y, z] of [[7.3, 0.1], [6.85, -0.1]] as const) addBox(g, [0, y, z], [1.9, 0.1, 0.09], WOOD);
  for (const x of [-0.8, 0, 0.8]) addBox(g, [x, 7.43, 0.1], [0.09, 0.18, 0.09], DARK);
  column(g, 0, 6, 0, 0.045, -1.7, 6.7, 0, 0.035, METAL, 4);
  addBox(g, [-1.95, 6.7, 0], [0.6, 0.1, 0.22], METAL);
  addBox(g, [-1.95, 6.63, 0], [0.42, 0.05, 0.16], LAMP);
  // Boxes and leftover cable hang where the telephone lines pass.
  addBox(g, [0.17, 5.6, 0.18], [0.16, 0.42, 0.2], DARK);
  const ring = (i: number, r: number): Point => [0.2, 5.15 + Math.sin((i / 8) * 6.283) * r, -0.3 + Math.cos((i / 8) * 6.283) * r];
  for (let i = 0; i < 8; i++) g.face([ring(i, 0.34), ring(i + 1, 0.34), ring(i + 1, 0.27), ring(i, 0.27)], DARK);
  return g;
}
const pole = (): BufferGeometry => poleParts().build();

function transformerPole(): BufferGeometry {
  const g = poleParts();
  column(g, 0.05, 5.7, 0.48, 0.27, 0.05, 6.5, 0.48, 0.27, METAL, 8);
  addBox(g, [0.05, 6.53, 0.48], [0.5, 0.06, 0.5], METAL);
  for (const x of [-0.12, 0.05, 0.22]) addBox(g, [x, 6.65, 0.48], [0.06, 0.2, 0.06], DARK);
  return g.build();
}

/** Tall post with two lanterns, as in Largo de São Bento. */
function twinLamp(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.17, 0, 0.9, 0, 0.12, METAL, 7);
  column(g, 0, 0.9, 0, 0.075, 0, 4.9, 0, 0.055, METAL, 6);
  addBox(g, [0, 4.85, 0], [1, 0.06, 0.06], DARK);
  for (const x of [-0.5, 0.5]) {
    addFrustum(g, { y: 4.88, x: 0.09, front: -0.09, back: 0.09 }, { y: 5.22, x: 0.19, front: -0.19, back: 0.19 }, LAMP, x);
    addFrustum(g, { y: 5.22, x: 0.25, front: -0.25, back: 0.25 }, { y: 5.38, x: 0.06, front: -0.06, back: 0.06 }, DARK, x);
  }
  return g.build();
}

/** Brazilian parking sign: an E in a red ring. It faces the drivers, on both sides. */
function signPost(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.035, 0, 2.75, 0, 0.035, METAL, 5);
  addBox(g, [0, 2.35, 0], [0.56, 0.86, 0.03], BOARD);
  for (const side of [1, -1]) {
    const disc = (r: number, d: number, color: Color): void => {
      const at = (i: number): Point => [side * Math.cos((i / 12) * 6.283) * r, 2.48 + Math.sin((i / 12) * 6.283) * r, side * d];
      g.face(Array.from({ length: 12 }, (_, i) => at(i)), color);
    };
    disc(0.25, 0.02, SIGN_RED);
    disc(0.19, 0.024, BOARD);
    for (const [x, y, w, h] of [[-0.06, 2.48, 0.05, 0.24], [0.01, 2.575, 0.14, 0.05], [0, 2.48, 0.12, 0.05], [0.01, 2.385, 0.14, 0.05]] as const) addBox(g, [side * x, y, side * 0.026], [w, h, 0.01], DARK);
    addBox(g, [0, 2.1, side * 0.02], [0.42, 0.07, 0.01], DARK);
  }
  return g.build();
}

/** "Orelhão", the egg-shaped telephone booth. */
function phoneBooth(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0.2, 0.06, 0, 2, 0.2, 0.06, METAL, 6);
  const at = (i: number, k: number): Point => {
    const a = (i / 8) * Math.PI, b = (k / 4) * Math.PI * 0.72 - 0.35;
    return [Math.cos(a) * 0.56 * Math.cos(b), 1.62 + Math.sin(b) * 0.62, 0.1 + Math.sin(a) * 0.5 * Math.cos(b) - 0.25];
  };
  for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) {
    const ring = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
    g.face(ring, BOOTH);
    g.face([...ring].reverse(), BOOTH);
  }
  addBox(g, [0, 1.45, 0.08], [0.24, 0.4, 0.14], METAL);
  return g.build();
}

function manhole(): BufferGeometry {
  const g = new GeometryBuilder();
  const disc = (r: number, y: number, color: Color): void => g.face(Array.from({ length: 10 }, (_, i): Point => [Math.cos((-i / 10) * 6.283) * r, y, Math.sin((-i / 10) * 6.283) * r]), color);
  disc(0.42, 0.02, CONCRETE);
  disc(0.33, 0.026, IRON);
  return g.build();
}

function lamp(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.2, 0, 0.13, 0, 0.5, 0, 0.08, DARK, 6);
  column(g, 0, 0.5, 0, 0.055, 0, 3.6, 0, 0.045, DARK, 6);
  addFrustum(g, { y: 3.6, x: 0.12, front: -0.12, back: 0.12 }, { y: 4, x: 0.2, front: -0.2, back: 0.2 }, LAMP);
  addFrustum(g, { y: 4, x: 0.26, front: -0.26, back: 0.26 }, { y: 4.2, x: 0.05, front: -0.05, back: 0.05 }, DARK);
  return g.build();
}

/** Post on the right of the street, with an arm over it. The lights face the drivers. */
function trafficLight(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.2, 0, 0.09, 0, 5.2, 0, 0.07, DARK, 6);
  column(g, 0, 5, 0, 0.06, -3.2, 5.3, 0, 0.05, DARK, 4);
  for (const [x, y] of [[-3.1, 4.7], [0, 2.7]] as const) {
    addBox(g, [x, y, 0.1], [0.34, 1, 0.24], DARK);
    [0xc4261d, 0x6b5312, 0x15482a].forEach((color, i) => addBox(g, [x, y + 0.3 - i * 0.3, 0.24], [0.2, 0.2, 0.05], new Color(color)));
  }
  return g.build();
}

function bench(): BufferGeometry {
  const g = new GeometryBuilder();
  for (const x of [-0.6, 0.6]) addBox(g, [x, 0.2, 0], [0.12, 0.44, 0.45], CONCRETE);
  addBox(g, [0, 0.45, 0], [1.6, 0.07, 0.5], WOOD);
  addBox(g, [0, 0.78, 0.23], [1.6, 0.34, 0.06], WOOD);
  return g.build();
}

function bin(): BufferGeometry {
  const g = new GeometryBuilder();
  addFrustum(g, { y: -0.1, x: 0.2, front: -0.2, back: 0.2 }, { y: 0.85, x: 0.27, front: -0.27, back: 0.27 }, new Color(0x2f6b45), 0, DARK);
  return g.build();
}

/** Crowns for the distance: the same silhouette with far fewer triangles. */
function farTree(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.24, 0.1, 3.8, 0, 0.14, TRUNK, 3);
  blob(g, 2.5, 0.1, 4.6, 0, 0.72, 0);
  return g.build();
}

function farIpe(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.2, 0.1, 4, 0, 0.1, TRUNK, 3);
  blob(g, 2.3, 0, 4.7, 0, 0.55, 0);
  return g.build();
}

function farSibipiruna(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.3, 0, 0.4, 0.2, 4.8, 0, 0.2, BARK, 3);
  blob(g, 4, 0.2, 5.9, 0, 0.42, 0);
  blob(g, 1.6, 0.2, 7, 0, 0.4, 0, BLOSSOM_DARK);
  return g.build();
}

function farCar(): BufferGeometry {
  const g = new GeometryBuilder();
  addBox(g, [0, 0.62, 0], [1.66, 0.6, 3.9], WHITE);
  addFrustum(g, { y: 0.92, x: 0.76, front: -0.7, back: 1.5 }, { y: 1.4, x: 0.6, front: -0.2, back: 1.1 }, DARK, 0, WHITE);
  return g.build();
}

function farPole(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.4, 0, 0.17, 0, 8, 0, 0.11, CONCRETE, 3);
  addBox(g, [0, 7.3, 0], [1.8, 0.1, 0.1], WOOD);
  return g.build();
}

/** Simpler models for objects that are far away. Kinds without one disappear. */
export const FAR_MODELS: Partial<Record<PropKind, () => BufferGeometry>> = {
  tree: farTree, ipeYellow: farIpe, ipePink: farIpe, sibipiruna: farSibipiruna, palm, pole: farPole, transformerPole: farPole, trafficLight, parkedCar: farCar,
};

export const PROP_MODELS: Record<PropKind, () => BufferGeometry> = {
  tree, ipeYellow: ipe, ipePink: ipe, sibipiruna, palm, pole, transformerPole, lamp, twinLamp, trafficLight, signPost, phoneBooth, parkedCar: createParkedCar, bench, bin, manhole,
};
