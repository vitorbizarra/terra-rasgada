import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { groupOf } from '../../shared/look.ts';
import type { Look, LookGroup, LookKey } from '../../shared/look.ts';
import { CAR } from '../config/tuning.ts';
import { CarModel, createCarState } from '../render/carModel.ts';
import { inDaylight } from '../render/nightLight.ts';
import { PlayerModel } from '../render/playerModel.ts';

type Point = readonly [number, number, number];
interface Shot { from: Point; at: Point; fov: number }
const SHOTS = {
  person: { from: [-1.3, 1.25, -3.9], at: [0, 0.94, 0], fov: 28 },
  head: { from: [-0.6, 1.72, -1.25], at: [0, 1.6, 0], fov: 31 },
  face: { from: [-0.35, 1.64, -1.35], at: [0, 1.6, 0], fov: 16 },
  bust: { from: [-0.6, 1.5, -1.8], at: [0, 1.38, 0], fov: 23 },
  torso: { from: [-0.9, 1.35, -2.4], at: [0, 1, 0], fov: 32 },
  legs: { from: [-1, 0.9, -2.2], at: [0, 0.52, 0], fov: 30 },
  feet: { from: [-0.6, 0.5, -0.95], at: [0, 0.09, -0.04], fov: 27 },
  behind: { from: [1.3, 1.4, 2.3], at: [0, 1.12, 0.05], fov: 32 },
  car: { from: [-4.2, 1.9, -6.2], at: [0, 0.12, 0], fov: 25 },
  roof: { from: [-3.6, 2.2, -5.4], at: [0, 0.4, 0.1], fov: 25 },
  tail: { from: [3.2, 1.7, 5], at: [0, 0.35, 1], fov: 26 },
  wheel: { from: [-2.6, 0.05, CAR.frontAxle - 1.1], at: [-0.8, -0.3, CAR.frontAxle], fov: 27 },
} as const satisfies Record<string, Shot>;

/** Where to look at to see each choice. The others show everything. */
const SHOT_OF: Partial<Record<LookKey, keyof typeof SHOTS>> = {
  hair: 'head', hat: 'head', beard: 'face', glasses: 'face', expression: 'face', marks: 'face', makeup: 'face', earrings: 'face', neck: 'bust',
  top: 'torso', bottom: 'legs', shoes: 'feet', backpack: 'behind', carExtra: 'roof', carSpoiler: 'tail', carWheels: 'wheel',
};
/** At most this long in each frame, in milliseconds. */
const BUDGET = 5;
const RATIO = 1.5;
/** The same as the cards of the page. */
const CARD = new Color(0xd8bd97);

/** Draws each option of the customizer on its card, with the models of the game. */
export class Thumbnails {
  private readonly queue: { canvas: HTMLCanvasElement; look: Look; shot: Shot; group: LookGroup }[] = [];
  private studio: { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; person: PlayerModel; car: CarModel } | null = null;

  /** `key` is the field whose options are on the cards, or null for whole styles. */
  add(canvas: HTMLCanvasElement, look: Look, key: LookKey | null, group: LookGroup = key ? groupOf(key) : 'character'): void {
    const shot = SHOTS[(key && SHOT_OF[key]) ?? (group === 'car' ? 'car' : 'person')];
    this.queue.push({ canvas, look, shot, group });
  }

  clear(): void {
    this.queue.length = 0;
  }

  update(): void {
    const end = performance.now() + BUDGET;
    // At least one, however slow the computer is.
    while (this.queue.length) {
      this.draw(this.queue.shift()!);
      if (performance.now() > end) return;
    }
  }

  private draw({ canvas, look, shot, group }: Thumbnails['queue'][number]): void {
    const { renderer, scene, camera, person, car } = (this.studio ??= open(look));
    const width = Math.round(canvas.clientWidth * RATIO), height = Math.round(canvas.clientHeight * RATIO);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    renderer.setSize(width, height, false);
    camera.fov = shot.fov;
    camera.aspect = width / height;
    camera.position.set(...shot.from);
    camera.lookAt(...shot.at);
    camera.updateProjectionMatrix();
    person.root.visible = group === 'character';
    car.root.visible = group === 'car';
    if (group === 'car') car.setLook(look);
    else {
      person.setLook(look);
      person.walk({ x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true }, 0);
    }
    inDaylight(() => renderer.render(scene, camera));
    const g = canvas.getContext('2d')!;
    g.drawImage(renderer.domElement, 0, 0);
  }
}

function open(look: Look): NonNullable<Thumbnails['studio']> {
  const renderer = new WebGLRenderer({ antialias: true });
  const scene = new Scene();
  scene.background = CARD;
  const sun = new DirectionalLight(0xffe6c4, 2.4);
  sun.position.set(-2, 3, -3);
  scene.add(new HemisphereLight(0xf2eee8, 0xb08a70, 2.4), sun);
  const person = new PlayerModel(look), car = new CarModel(look);
  car.update(createCarState(), 0);
  scene.add(person.root, car.root);
  return { renderer, scene, camera: new PerspectiveCamera(30, 1, 0.05, 40), person, car };
}
