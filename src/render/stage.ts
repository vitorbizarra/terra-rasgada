import {
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { LineBasicMaterial, Object3D, ShaderMaterial } from 'three';
import type { Manifest, Tile } from '../../shared/mapFormat.ts';
import { Terrain } from '../../shared/terrain.ts';
import { LIGHT_VIEW, VIEW } from '../config/tuning.ts';
import { FIXED_HOUR } from '../core/dayCycle.ts';
import { buildBuildings } from './buildingGeometry.ts';
import { createDaylight, daylightAt } from './daylight.ts';
import { buildGround } from './groundGeometry.ts';
import { buildMarkings } from './markings.ts';
import { buildingMaterial, groundMaterial, markingMaterial } from './materials.ts';
import { createHalos, lampsOf, paintLamps, updateNight } from './nightLight.ts';
import { Props, createWires } from './props.ts';
import { PHONE_MIN, ResolutionScaler } from './resolutionScaler.ts';
import { SignPainter } from './signs.ts';
import { createSky } from './sky.ts';
import { createBarrier, createHorizon, createSkyline } from './surroundings.ts';

/** The light changes in steps of one minute of the city, or the shadows would never rest. */
const HOUR_STEP = 1 / 60;
const UP = new Vector3(0, 1, 0);
const SUN_DISTANCE = 300;

/** Renderer, lights and everything in the scene that does not move by itself. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
  private readonly view: Pick<typeof VIEW, 'maxPixels' | 'maxPixelRatio' | 'shadowMapSize' | 'shadowRadius'>;
  private readonly light = createDaylight();
  /** The sun or the moon. */
  private readonly sun = new DirectionalLight();
  private readonly ambient = new HemisphereLight();
  private readonly fog = new Fog(0, 150, 1150);
  private readonly sky: Mesh;
  private readonly halos: Mesh[] = [];
  private wires: LineBasicMaterial | null = null;
  private hour = -1;
  private props: Props | null = null;
  private readonly scaler: ResolutionScaler;
  private oddFrame = false;
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();

  /** `light` is for phones: fewer pixels and smaller shadows. */
  constructor(canvas: HTMLCanvasElement, light = false) {
    this.scaler = new ResolutionScaler(light ? PHONE_MIN : undefined);
    this.view = light ? { ...VIEW, ...LIGHT_VIEW } : VIEW;
    this.renderer = new WebGLRenderer({ canvas, antialias: !light, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.scene.fog = this.fog;
    this.scene.add(this.ambient);

    const s = this.sun.shadow;
    s.mapSize.set(this.view.shadowMapSize, this.view.shadowMapSize);
    const r = this.view.shadowRadius;
    Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: SUN_DISTANCE * 2 });
    s.bias = -0.0006;
    s.normalBias = 0.12;
    this.sun.castShadow = true;
    this.scene.add(this.sun, this.sun.target);

    this.sky = createSky(this.light);
    this.scene.add(this.sky);
    this.setHour(FIXED_HOUR.afternoon);

    this.resize();
    addEventListener('resize', () => this.resize());
  }

  addMap(manifest: Manifest, tiles: Tile[]): void {
    const terrain = new Terrain(manifest.terrain);
    const junctions = tiles.flatMap((t) => t.junctions);
    const crosswalks = tiles.flatMap((t) => t.crosswalks);
    const signs = new SignPainter(tiles);
    for (const tile of tiles) {
      const ground = new Mesh(buildGround(tile, terrain), groundMaterial);
      ground.receiveShadow = true;
      this.addStatic(ground);
      const { geometries, labels } = buildBuildings(tile);
      for (const geometry of geometries) {
        const buildings = new Mesh(geometry, buildingMaterial);
        buildings.castShadow = true;
        buildings.receiveShadow = true;
        this.addStatic(buildings);
      }
      const markings = buildMarkings(tile, junctions, crosswalks, terrain);
      if (markings) {
        const mesh = new Mesh(markings, markingMaterial);
        mesh.receiveShadow = true;
        this.addStatic(mesh);
      }
      const signMesh = signs.build(tile, labels);
      if (signMesh) this.addStatic(signMesh);
    }
    this.props = new Props(tiles);
    this.addStatic(this.props.mesh);
    const wires = createWires(tiles);
    this.wires = wires.material as LineBasicMaterial;
    this.addStatic(wires);
    const lamps = lampsOf(tiles);
    paintLamps(lamps, manifest.bounds);
    this.halos.push(createHalos(lamps));
    this.addStatic(this.halos[0]!);
    this.addStatic(createHorizon(manifest));
    this.addStatic(createSkyline(manifest));
    this.addStatic(createBarrier(manifest.area, terrain));
  }

  private addStatic(object: Object3D): void {
    object.matrixAutoUpdate = false;
    this.scene.add(object);
  }

  /** From 0 to 1. */
  get night(): number {
    return this.light.night;
  }

  /** Hour of the city, from 0 to 24. */
  setHour(exact: number): void {
    const hour = Math.round(exact / HOUR_STEP) * HOUR_STEP;
    if (hour === this.hour) return;
    this.hour = hour;
    const { light, sun, ambient } = this;
    daylightAt(hour, light);
    sun.color.copy(light.light);
    sun.intensity = light.strength;
    ambient.color.copy(light.above);
    ambient.groundColor.copy(light.below);
    ambient.intensity = light.ambient;
    this.fog.color.copy(light.horizon);
    this.right.crossVectors(UP, light.source).normalize();
    this.up.crossVectors(light.source, this.right);
    (this.sky.material as ShaderMaterial).uniforms['stars']!.value = light.stars;
    this.wires?.color.set(0x2c2a2b).multiplyScalar(1 - 0.75 * light.night);
    for (const h of this.halos) h.visible = light.night > 0;
  }

  /** Centre of the area with shadows. */
  setFocus(x: number, y: number, z: number): void {
    // Move in whole shadow texels, or the edges of the shadows shimmer.
    const texel = (this.view.shadowRadius * 2) / this.view.shadowMapSize;
    const f = this.focus.set(x, y, z);
    const dr = f.dot(this.right);
    const du = f.dot(this.up);
    f.addScaledVector(this.right, Math.round(dr / texel) * texel - dr);
    f.addScaledVector(this.up, Math.round(du / texel) * texel - du);
    this.sun.target.position.copy(f);
    this.sun.position.copy(f).addScaledVector(this.light.source, SUN_DISTANCE);
  }

  render(frameTime: number): void {
    if (this.scaler.update(frameTime)) this.resize();
    // Shadows are a third of the work, and nobody notices them being one frame late.
    this.oddFrame = !this.oddFrame;
    this.renderer.shadowMap.needsUpdate = this.oddFrame;
    this.sky.position.copy(this.camera.position);
    updateNight(this.light.night, this.camera.position);
    this.props?.update(this.camera.position.x, this.camera.position.z);
    this.renderer.render(this.scene, this.camera);
  }

  /** Sizes the drawing buffer to the window, within the pixel budget. */
  resize(width = innerWidth, height = innerHeight): void {
    const budget = Math.sqrt(this.view.maxPixels / Math.max(1, width * height));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.view.maxPixelRatio, budget) * this.scaler.scale);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }
}
