import type { AreaRing } from '../../shared/area.ts';
import type { Bounds, Polygon, Road, Tile, Vec3 } from '../../shared/mapFormat.ts';

import { RACKS } from '../world/bikes.ts';

/** Pixels per metre of the picture that both maps share. */
const SCALE = 2;
const COLORS = {
  outside: '#8d6a4c', land: '#e6cfa8', road: '#fff8ea', path: '#f3e4c8', green: '#a9b873', water: '#8fb4ba', building: '#c79a78', edge: '#a87553', ink: '#33190f', paper: '#fbf1e0', earth: '#a8482a',
};
/** Known places: their names on the large map, and how close somebody has to be to have arrived. */
const PLACES: [name: string, x: number, z: number, reach: number][] = [
  ['Praça Frei Baraúna', -338, 283, 34], ['Fórum Velho', -302, 341, 34], ['Largo de São Bento', -190, 200, 32], ['Praça Carlos de Campos', -275, 158, 24],
  ['Catedral', -58, -8, 28], ['Praça Cel. Fernando Prestes', -14, 22, 36], ['Edifício Antares', -75, 262, 26],
];
export const PLACE_NAMES: readonly string[] = PLACES.map(([name]) => name);
/** The place where a point is, or an empty name. */
export function placeAt(x: number, z: number): string {
  let name = '', closest = 1;
  for (const [place, px, pz, reach] of PLACES) {
    const d = Math.hypot(x - px, z - pz) / reach;
    if (d < closest) [name, closest] = [place, d];
  }
  return name;
}

export interface MapPoint { x: number; z: number; heading: number }
export interface MapScene {
  player: MapPoint;
  /** Direction of the camera. */
  yaw: number;
  /** Null while the player is in it. */
  car: MapPoint | null;
  /** The bicycle that the player left. */
  bike: { x: number; z: number } | null;
  /** Where a delivery goes. */
  goal: { x: number; z: number } | null;
  others: readonly { id: number; nick: string; x: number; z: number; heading: number }[];
}

/** Colour of a person, always the same: in the chat and on the map. */
const PEOPLE = ['#e2583e', '#2f8f9b', '#c88a1a', '#7d57b8', '#4f8f3a', '#d0588f', '#3f6fcf', '#a5633a'];
export const colorOfPerson = (id: number): string => PEOPLE[id % PEOPLE.length]!;

/** The city seen from above, drawn once and shown in the corner and on the large map. */
export class CityMap {
  readonly small: HTMLCanvasElement;
  readonly large: HTMLCanvasElement;
  private readonly picture = document.createElement('canvas');
  private readonly bounds: Bounds;
  private readonly names: { name: string; x: number; z: number; angle: number; length: number }[];

  constructor(small: HTMLCanvasElement, large: HTMLCanvasElement, tiles: Tile[], bounds: Bounds, area: AreaRing) {
    this.small = small;
    this.large = large;
    this.bounds = cropTo(area, bounds);
    this.names = streetNames(tiles.flatMap((t) => t.roads));
    this.paint(tiles, area);
  }

  private paint(tiles: Tile[], area: AreaRing): void {
    const { minX, minZ, maxX, maxZ } = this.bounds;
    this.picture.width = (maxX - minX) * SCALE;
    this.picture.height = (maxZ - minZ) * SCALE;
    // Painted only once, so kept off the GPU: phones throw away what is there, and the map would be left empty.
    const g = this.picture.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = COLORS.outside;
    g.fillRect(0, 0, this.picture.width, this.picture.height);
    g.setTransform(SCALE, 0, 0, SCALE, -minX * SCALE, -minZ * SCALE);
    g.beginPath();
    area.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.closePath();
    g.clip();
    g.fillStyle = COLORS.land;
    g.fillRect(minX, minZ, maxX - minX, maxZ - minZ);
    const fill = (polygons: Polygon[], color: string): void => {
      g.fillStyle = color;
      g.beginPath();
      for (const p of polygons) for (const ring of [p.outer, ...p.holes]) trace(g, ring);
      g.fill('evenodd');
    };
    for (const { surfaces: s } of tiles) {
      fill(s.plaza, COLORS.path);
      fill(s.green, COLORS.green);
      fill(s.earth, COLORS.green);
      fill([...s.water, ...s.river], COLORS.water);
      fill(s.road, COLORS.road);
    }
    for (const t of tiles) {
      g.fillStyle = COLORS.path;
      g.beginPath();
      for (const p of t.paving) if (!p.onRoad) trace(g, p.ring);
      g.fill();
    }
    g.lineWidth = 0.6;
    g.strokeStyle = COLORS.edge;
    for (const t of tiles) {
      for (const b of t.buildings) {
        if (b.base > 0) continue;
        g.fillStyle = COLORS.building;
        g.beginPath();
        for (const ring of [b.outer, ...b.holes]) trace(g, ring);
        g.fill('evenodd');
        g.stroke();
      }
    }
  }

  /** Round map in the corner. Up is where the camera looks. */
  drawSmall(scene: MapScene, metres: number): void {
    const { small: canvas, picture } = this;
    const size = fit(canvas);
    if (!size) return;
    const g = canvas.getContext('2d')!;
    const half = size / 2, k = half / metres;
    const { player, yaw } = scene;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = COLORS.outside;
    g.fillRect(0, 0, size, size);
    g.translate(half, half);
    g.rotate(yaw);
    g.scale(k, k);
    g.translate(-player.x, -player.z);
    g.drawImage(picture, this.bounds.minX, this.bounds.minZ, picture.width / SCALE, picture.height / SCALE);
    g.setTransform(1, 0, 0, 1, half, half);
    const unit = size / 200;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    /** On the map, or on its edge when it is further away. */
    const place = (p: { x: number; z: number }, keep: boolean): [number, number] | null => {
      const dx = (p.x - player.x) * k, dz = (p.z - player.z) * k;
      const x = dx * cos - dz * sin, y = dx * sin + dz * cos;
      const d = Math.hypot(x, y), limit = half - 13 * unit;
      if (d <= limit) return [x, y];
      return keep ? [(x / d) * limit, (y / d) * limit] : null;
    };
    for (const rack of RACKS) {
      const at = place(rack, false);
      if (at) drawBike(g, at[0], at[1], unit * 0.9, COLORS.water);
    }
    if (scene.bike) drawBike(g, ...place(scene.bike, true)!, unit, '#f0902c');
    if (scene.car) {
      const at = place(scene.car, true)!;
      drawCar(g, at[0], at[1], unit);
    }
    for (const other of scene.others) {
      const at = place(other, false);
      if (at) drawPerson(g, at[0], at[1], other.heading, yaw, unit * 0.85, colorOfPerson(other.id));
    }
    if (scene.goal) drawGoal(g, ...place(scene.goal, true)!, unit);
    drawPerson(g, 0, 0, player.heading, yaw, unit * 1.15, COLORS.earth);
    // North.
    const nx = -sin * -1 * (half - 11 * unit), ny = -cos * (half - 11 * unit);
    g.fillStyle = COLORS.ink;
    g.beginPath();
    g.arc(nx, ny, 9 * unit, 0, 7);
    g.fill();
    g.fillStyle = COLORS.paper;
    g.font = `bold ${12 * unit}px "Barlow Semi Condensed", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', nx, ny + unit);
  }

  /** The whole area of the game, with names. Up is north. */
  drawLarge(scene: MapScene): void {
    const { large: canvas, picture, bounds: b } = this;
    const width = b.maxX - b.minX, height = b.maxZ - b.minZ;
    const ratio = Math.min(devicePixelRatio, 2);
    const k = Math.min((innerWidth * 0.86) / width, (innerHeight * 0.8) / height);
    canvas.style.width = `${width * k}px`;
    canvas.style.height = `${height * k}px`;
    canvas.width = width * k * ratio;
    canvas.height = height * k * ratio;
    const g = canvas.getContext('2d')!;
    g.scale(ratio, ratio);
    g.drawImage(picture, 0, 0, width * k, height * k);
    const at = (x: number, z: number): [number, number] => [(x - b.minX) * k, (z - b.minZ) * k];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const write = (text: string, color: string): void => {
      // Names close to the edge move inside.
      const { a, b, c, d, e, f } = g.getTransform();
      if (b === 0 && c === 0) {
        const half = (g.measureText(text).width / 2 + 6) * a;
        g.setTransform(a, b, c, d, Math.min(g.canvas.width - half, Math.max(half, e)), f);
      }
      g.lineWidth = 3.5;
      g.strokeStyle = COLORS.road;
      g.strokeText(text, 0, 0);
      g.fillStyle = color;
      g.fillText(text, 0, 0);
    };
    g.font = '500 13px "Barlow Semi Condensed", sans-serif';
    for (const { name, x, z, angle, length } of this.names) {
      if (g.measureText(name).width > length * k) continue;
      g.save();
      g.translate(...at(x, z));
      g.rotate(angle);
      write(name, COLORS.ink);
      g.restore();
    }
    g.font = 'bold 16px "Barlow Semi Condensed", sans-serif';
    for (const [name, x, z] of PLACES) {
      g.save();
      g.translate(...at(x, z));
      write(name, COLORS.earth);
      g.restore();
    }
    for (const rack of RACKS) drawBike(g, ...at(rack.x, rack.z), 1, COLORS.water);
    if (scene.bike) drawBike(g, ...at(scene.bike.x, scene.bike.z), 1, '#f0902c');
    if (scene.car) drawCar(g, ...at(scene.car.x, scene.car.z), 1);
    g.font = 'bold 15px "Barlow Semi Condensed", sans-serif';
    for (const other of scene.others) {
      const [x, y] = at(other.x, other.z);
      drawPerson(g, x, y, other.heading, 0, 1, colorOfPerson(other.id));
      g.save();
      g.translate(x, y - 17);
      write(other.nick, colorOfPerson(other.id));
      g.restore();
    }
    if (scene.goal) drawGoal(g, ...at(scene.goal.x, scene.goal.z), 1.2);
    drawPerson(g, ...at(scene.player.x, scene.player.z), scene.player.heading, 0, 1.35, COLORS.earth);
  }
}

function trace(g: CanvasRenderingContext2D, ring: readonly Vec3[]): void {
  ring.forEach(([x, , z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  g.closePath();
}

function cropTo(area: AreaRing, bounds: Bounds): Bounds {
  const xs = area.map((p) => p[0]), zs = area.map((p) => p[1]), margin = 12;
  return {
    minX: Math.max(bounds.minX, Math.min(...xs) - margin), maxX: Math.min(bounds.maxX, Math.max(...xs) + margin),
    minZ: Math.max(bounds.minZ, Math.min(...zs) - margin), maxZ: Math.min(bounds.maxZ, Math.max(...zs) + margin),
  };
}

/** Matches the canvas to its size on the page. Returns the side in pixels, or 0 while it is hidden. */
function fit(canvas: HTMLCanvasElement): number {
  const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
  if (size && canvas.width !== size) canvas.width = canvas.height = size;
  return size;
}

function drawPerson(g: CanvasRenderingContext2D, x: number, y: number, heading: number, yaw: number, unit: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(yaw - heading);
  g.scale(unit, unit);
  g.beginPath();
  g.moveTo(0, -10);
  g.lineTo(7.5, 8);
  g.lineTo(0, 4.5);
  g.lineTo(-7.5, 8);
  g.closePath();
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.strokeStyle = COLORS.paper;
  g.stroke();
  g.fillStyle = color;
  g.fill();
  g.restore();
}

function drawGoal(g: CanvasRenderingContext2D, x: number, y: number, unit: number): void {
  g.save();
  g.translate(x, y);
  g.scale(unit, unit);
  g.beginPath();
  g.arc(0, 0, 9, 0, 7);
  g.fillStyle = '#f0902c';
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = COLORS.paper;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 3, 0, 7);
  g.fillStyle = COLORS.paper;
  g.fill();
  g.restore();
}

function drawBike(g: CanvasRenderingContext2D, x: number, y: number, unit: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.scale(unit, unit);
  g.fillStyle = COLORS.ink;
  g.beginPath();
  g.arc(0, 0, 9.5, 0, 7);
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.beginPath();
  for (const k of [-3.8, 3.8]) {
    g.moveTo(k + 2.5, 1.8);
    g.arc(k, 1.8, 2.5, 0, 7);
  }
  g.moveTo(-3.8, 1.8);
  g.lineTo(-1.4, -2.6);
  g.lineTo(2.4, -2.6);
  g.lineTo(3.8, 1.8);
  g.moveTo(-1.4, -2.6);
  g.lineTo(0.6, 1.8);
  g.lineTo(2.4, -2.6);
  g.stroke();
  g.restore();
}

function drawCar(g: CanvasRenderingContext2D, x: number, y: number, unit: number): void {
  g.save();
  g.translate(x, y);
  g.scale(unit, unit);
  g.fillStyle = COLORS.ink;
  g.beginPath();
  g.arc(0, 0, 11, 0, 7);
  g.fill();
  g.fillStyle = COLORS.paper;
  g.beginPath();
  g.roundRect(-6.5, -1.5, 13, 5, 1.5);
  g.moveTo(-4.5, -1);
  g.lineTo(-3, -5);
  g.lineTo(3, -5);
  g.lineTo(4.5, -1);
  g.fill();
  for (const k of [-3.6, 3.6]) {
    g.beginPath();
    g.arc(k, 4, 1.8, 0, 7);
    g.fill();
  }
  g.restore();
}

/** One place for the name of each street: the middle of its longest straight stretch. */
export function streetNames(roads: Road[]): { name: string; x: number; z: number; angle: number; length: number }[] {
  const best = new Map<string, { name: string; x: number; z: number; angle: number; length: number }>();
  for (const { name, line } of roads) {
    if (!name || PLACES.some(([place]) => place === name)) continue;
    let from = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[from]!, b = line[i]!, c = line[i + 1];
      const way = Math.atan2(b[2] - a[2], b[0] - a[0]);
      const bend = c ? Math.abs(Math.sin(Math.atan2(c[2] - b[2], c[0] - b[0]) - way)) : 1;
      if (bend < 0.12) continue;
      from = i;
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (length <= (best.get(name)?.length ?? 0)) continue;
      // Never upside down.
      const angle = way > Math.PI / 2 ? way - Math.PI : way <= -Math.PI / 2 ? way + Math.PI : way;
      best.set(name, { name, x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, angle, length });
    }
  }
  return [...best.values()];
}
