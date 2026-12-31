import { Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { firstLook } from '../../shared/look.ts';
import type { Seat } from '../../shared/seats.ts';
import { BUS } from '../world/busLine.ts';
import { addBox } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import { faceTo } from './loft.ts';
import { litAtNight } from './nightLight.ts';
import { PlayerModel } from './playerModel.ts';

const material = litAtNight(new MeshLambertMaterial({ vertexColors: true }), 'model');
const c = (hex: number): Color => new Color(hex);
const PAINT = c(0xf1efe9), BAND = c(0x2d6fb0), DARK = c(0x26282c), GREY = c(0x8b8f94), SEAT = c(0x2f7d86), LAMP = c(0xfff3cf), RED = c(0xc8312b);

/** Height of the floor over the street, and of the middle of the body over it. */
const FLOOR = 0.55;
/** The origin of the model is this high over the street, as that of the cars. */
export const BUS_HEIGHT = 0.62;
/** Rows of seats, from the front. The first one on the right is for the player. */
const ROWS = [-1.9, -0.95, 0, 0.95, 1.9, 2.85];
const seat = (x: number, z: number): Seat => ({ x, y: FLOOR - BUS_HEIGHT + 0.56, z, heading: 0, name: 'ônibus' });
export const BUS_SEAT = seat(0.72, ROWS[1]!);
/** Where the others sit: how many depends on the stretch of the line. */
const TAKEN = [seat(-0.72, ROWS[0]!), seat(-0.72, ROWS[2]!), seat(0.72, ROWS[3]!), seat(-0.72, ROWS[4]!), seat(0.72, ROWS[5]!)];
const ABOARD = [2, 4, 5, 3, 1];

function build(): GeometryBuilder {
  const g = new GeometryBuilder(), { halfWidth: w, halfLength: l } = BUS, y = -BUS_HEIGHT, top = 2.95 + y, sill = 1.45 + y, head = 2.45 + y;
  addBox(g, [0, FLOOR + y - 0.06, 0], [2 * w, 0.12, 2 * l], DARK);
  // Panels under the windows, with the door open on the right, in the front.
  for (const side of [-1, 1]) {
    const x = side * (w - 0.03), from = side > 0 ? BUS.door.z + 0.6 : -l;
    addBox(g, [x, (0.35 + y + sill) / 2, (from + l) / 2], [0.06, sill - 0.35 - y, l - from], PAINT);
    addBox(g, [x + side * 0.005, sill - 0.28, (from + l) / 2], [0.07, 0.24, l - from], BAND);
    for (const z of [-l + 0.1, BUS.door.z + 0.6, -1.45, 0.4, 2.2, 4, l - 0.05]) addBox(g, [x, (sill + head) / 2, z], [0.07, head - sill, 0.1], DARK);
    // Wheels, inside dark arches.
    for (const z of [-3 + 0.35, 3]) {
      addBox(g, [side * (w - 0.05), 0.55 + y, z], [0.12, 0.6, 1.2], DARK);
      const rim = (r: number, out: number, color: Color): void => faceTo(g, Array.from({ length: 12 }, (_, i): [number, number, number] => [side * (w + out), 0.46 + y + Math.sin((i / 12) * 6.2832) * r, z + Math.cos((i / 12) * 6.2832) * r]), color, side, 0, 0);
      rim(0.46, 0.02, c(0x141517));
      rim(0.24, 0.03, GREY);
    }
  }
  addBox(g, [0, (head + top) / 2, 0], [2 * w, top - head, 2 * l], PAINT);
  addBox(g, [0, top + 0.06, 0.6], [1.3, 0.14, 2.2], GREY);
  for (const [z, out] of [[-l, -1], [l, 1]] as const) {
    addBox(g, [0, (0.35 + y + sill) / 2, z - out * 0.03], [2 * w, sill - 0.35 - y, 0.06], z < 0 ? PAINT : BAND);
    for (const x of [-0.85, 0.85]) addBox(g, [x, 0.75 + y, z + out * 0.02], [0.36, 0.2, 0.05], z < 0 ? LAMP : RED);
    addBox(g, [0, 0.42 + y, z + out * 0.03], [2 * w - 0.1, 0.2, 0.08], DARK);
    for (const x of [-w + 0.06, w - 0.06]) addBox(g, [x, (sill + head) / 2, z - out * 0.05], [0.1, head - sill, 0.08], DARK);
  }
  // The sign over the windscreen.
  addBox(g, [0, head + 0.25, -l - 0.01], [1.5, 0.28, 0.04], DARK);
  addBox(g, [0, head + 0.25, -l - 0.035], [1.1, 0.09, 0.02], c(0xf0a33c));
  for (const z of ROWS) {
    for (const x of [-0.72, 0.72]) {
      addBox(g, [x, FLOOR + y + 0.42, z - 0.02], [0.75, 0.1, 0.46], SEAT);
      addBox(g, [x, FLOOR + y + 0.75, z + 0.24], [0.75, 0.62, 0.07], SEAT);
    }
  }
  addBox(g, [-0.6, FLOOR + y + 0.4, -4.05], [0.6, 0.1, 0.5], SEAT);
  addBox(g, [-0.6, FLOOR + y + 0.75, -4.6], [0.9, 0.5, 0.2], DARK);
  return g;
}

/** The bus, with whoever is inside. Faces -Z. */
export class BusModel {
  readonly root = new Group();
  private readonly people: PlayerModel[] = [];
  private readonly body: Mesh;
  private readonly lamps: Mesh;

  constructor() {
    this.body = new Mesh(build().build(), material);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    const light = new GeometryBuilder();
    for (const x of [-0.85, 0.85]) addBox(light, [x, 0.75 - BUS_HEIGHT, -BUS.halfLength - 0.05], [0.34, 0.18, 0.02], LAMP);
    addBox(light, [0, 2.42 - BUS_HEIGHT, 0], [0.2, 0.03, 8], LAMP);
    this.lamps = new Mesh(light.build(), new MeshBasicMaterial({ vertexColors: true }));
    this.root.add(this.body, this.lamps);
    this.root.visible = false;
  }

  /** The people are only made when somebody can see them. `leg` is the stretch of the line. */
  update(dt: number, leg: number, near: boolean, night: number): void {
    this.lamps.visible = night > 0.3;
    if (near && this.people.length <= TAKEN.length) {
      const driver = this.people.length === 0, model = new PlayerModel(firstLook());
      this.people.push(model);
      this.root.add(model.root);
      if (driver) model.root.visible = true;
    }
    this.people.forEach((p, i) => {
      p.root.visible = near && (i === 0 || i <= ABOARD[Math.min(leg, ABOARD.length - 1)]!);
      if (p.root.visible) p.ride(i === 0 ? { ...seat(-0.6, -4.05), y: FLOOR - BUS_HEIGHT + 0.54 } : TAKEN[i - 1]!, dt);
    });
  }
}
