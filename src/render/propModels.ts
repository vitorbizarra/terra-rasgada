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

function column(g: GeometryBuilder, x: number, y0: number, z: number, r0: number, x1: number, y1: number, z1: number, r1: number, color: Color, sides = 5): void {
  const at = (i: number, top: boolean): Point => {
    const a = (-i / sides) * Math.PI * 2;
    return top ? [x1 + Math.cos(a) * r1, y1, z1 + Math.sin(a) * r1] : [x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0];
  };
  for (let i = 0; i < sides; i++) g.face([at(i, false), at(i + 1, false), at(i + 1, true), at(i, true)], color);
}

function blob(g: GeometryBuilder, radius: number, x: number, y: number, z: number, flat = 0.75, detail = 1): void {
  const p = new IcosahedronGeometry(radius, detail).getAttribute('position');
  const at = (k: number): Point => {
    // A bump that depends on the direction, so that neighbouring faces still meet.
    const px = p.getX(k), py = p.getY(k), pz = p.getZ(k);
    const bump = 1 + 0.13 * Math.sin(px * 3.1 + x) * Math.cos(pz * 2.7 + z) + 0.08 * Math.sin(py * 4.3 + y);
    return [px * bump + x, py * bump * flat + y, pz * bump + z];
  };
  for (let i = 0; i < p.count; i += 3) g.face([at(i), at(i + 1), at(i + 2)], WHITE);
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

/** Concrete pole with a cross-arm and a street light over the road, which is to its left. */
function pole(): BufferGeometry {
  const g = new GeometryBuilder();
  column(g, 0, -0.4, 0, 0.17, 0, 8, 0, 0.11, CONCRETE, 6);
  addBox(g, [0, 7.3, 0], [1.8, 0.1, 0.1], WOOD);
  for (const x of [-0.8, 0, 0.8]) addBox(g, [x, 7.42, 0], [0.08, 0.16, 0.08], CONCRETE);
  column(g, 0, 6, 0, 0.045, -1.7, 6.7, 0, 0.035, METAL, 4);
  addBox(g, [-1.95, 6.7, 0], [0.6, 0.1, 0.22], METAL);
  addBox(g, [-1.95, 6.63, 0], [0.42, 0.05, 0.16], LAMP);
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
  tree: farTree, ipeYellow: farIpe, ipePink: farIpe, palm, pole: farPole, trafficLight, parkedCar: farCar,
};

export const PROP_MODELS: Record<PropKind, () => BufferGeometry> = {
  tree, ipeYellow: ipe, ipePink: ipe, palm, pole, lamp, trafficLight, parkedCar: createParkedCar, bench, bin,
};
