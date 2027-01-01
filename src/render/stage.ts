import {
  Color,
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
import { GRAPHICS, VIEW } from '../config/tuning.ts';
import { AFTERNOON_HOUR } from '../core/dayCycle.ts';
import type { Settings } from '../core/settings.ts';
import { buildBuildings } from './buildingGeometry.ts';
import { createDaylight, daylightAt } from './daylight.ts';
import { buildGround } from './groundGeometry.ts';
import { buildMarkings } from './markings.ts';
import { buildingMaterial, groundMaterial, markingMaterial } from './materials.ts';
import { createHalos, lampsOf, paintLamps, updateNight } from './nightLight.ts';
import { Props, createWires } from './props.ts';
import { RainDrops, RoofMap, wetness } from './rain.ts';
import { PHONE_MIN, ResolutionScaler } from './resolutionScaler.ts';
import { SignPainter } from './signs.ts';
import { createSky } from './sky.ts';
import { createBarrier, createHorizon, createSkyline } from './surroundings.ts';

/** The light changes in steps of one minute of the city, or the shadows would never rest. */
const HOUR_STEP = 1 / 60;
const UP = new Vector3(0, 1, 0);
const SUN_DISTANCE = 300;
/** The light of a wet day, and of a wet night. */
const GREY = { day: new Color(0x8d98a3), night: new Color(0x1d2433) };
/** The share of the rain that a phone draws. */
const LIGHT_RAIN = 0.4;

/** Renderer, lights and everything in the scene that does not move by itself. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
  private readonly onPhone: boolean;
  private graphics: Settings['graphics'];
  private readonly light = createDaylight();
  /** The sun or the moon. */
  private readonly sun = new DirectionalLight();
  private readonly ambient = new HemisphereLight();
  private readonly fog = new Fog(0, 150, 1150);
  private readonly sky: Mesh;
  private readonly halos: Mesh[] = [];
  private wires: LineBasicMaterial | null = null;
  private hour = -1;
  /** In steps, as the hour. */
  private rain = 0;
  private readonly drops: RainDrops;
  private roofs: RoofMap | null = null;
  private roofsDrawn = false;
  private readonly grey = new Color();
  private props: Props | null = null;
  private readonly scaler: ResolutionScaler;
  private oddFrame = false;
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();

  /** `light` is for phones, which have no smooth edges and less rain. */
  constructor(canvas: HTMLCanvasElement, settings: Pick<Settings, 'graphics' | 'autoResolution'>, light = false) {
    this.scaler = new ResolutionScaler(light ? PHONE_MIN : undefined);
    this.onPhone = light;
    this.graphics = settings.graphics;
    this.renderer = new WebGLRenderer({ canvas, antialias: !light, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.scene.fog = this.fog;
    this.scene.add(this.ambient);

    const s = this.sun.shadow;
    Object.assign(s.camera, { near: 1, far: SUN_DISTANCE * 2 });
    s.bias = -0.0006;
    s.normalBias = 0.12;
    this.scene.add(this.sun, this.sun.target);

    this.sky = createSky(this.light);
    this.scene.add(this.sky);
    this.drops = new RainDrops(GRAPHICS.detail.ultra.drops);
    this.scene.add(this.drops.mesh);
    canvas.addEventListener('webglcontextrestored', () => (this.roofsDrawn = false));
    this.setHour(AFTERNOON_HOUR);

    this.setGraphics(settings);
    addEventListener('resize', () => this.resize());
  }

  /** At once, with the game open. */
  setGraphics({ graphics, autoResolution }: Pick<Settings, 'graphics' | 'autoResolution'>): void {
    this.graphics = graphics;
    const shadows = GRAPHICS.shadows[graphics.shadows], { distance, drops } = GRAPHICS.detail[graphics.detail], { shadow } = this.sun;
    this.sun.castShadow = shadows !== null;
    if (shadows && shadow.mapSize.x !== shadows.mapSize) {
      shadow.mapSize.set(shadows.mapSize, shadows.mapSize);
      // The next shadow makes another one, of the new size.
      shadow.map?.dispose();
      shadow.map = null;
    }
    if (shadows) {
      const r = shadows.radius;
      Object.assign(shadow.camera, { left: -r, right: r, top: r, bottom: -r });
      shadow.camera.updateProjectionMatrix();
    }
    this.renderer.shadowMap.needsUpdate = true;
    if (this.props) this.props.detail = distance;
    this.drops.setCount(Math.round(drops * (this.onPhone ? LIGHT_RAIN : 1)));
    this.scaler.reset(autoResolution);
    this.resize();
  }

  addMap(manifest: Manifest, tiles: Tile[]): void {
    const terrain = new Terrain(manifest.terrain);
    const junctions = tiles.flatMap((t) => t.junctions);
    const crosswalks = tiles.flatMap((t) => t.crosswalks);
    const signs = new SignPainter(tiles), roofs: Mesh[] = [];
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
        roofs.push(buildings);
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
    this.roofs = new RoofMap(manifest.bounds, roofs);
    this.props = new Props(tiles);
    this.props.detail = GRAPHICS.detail[this.graphics.detail].distance;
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

  /** Hour of the city, from 0 to 24. `rain` and `wet` go from 0 to 1. */
  setHour(exact: number, rain = 0, wet = 0): void {
    const hour = Math.round(exact / HOUR_STEP) * HOUR_STEP, strength = Math.round(rain * 50) / 50;
    wetness.wet.value = wet;
    if (hour === this.hour && strength === this.rain) return;
    this.hour = hour;
    this.rain = wetness.rain.value = strength;
    const { light, sun, ambient } = this;
    daylightAt(hour, light);
    if (strength) {
      // Clouds hide the sun, and the lamps of the streets come on earlier.
      const k = Math.min(1, strength * 1.25), grey = this.grey.copy(GREY.day).lerp(GREY.night, light.night);
      light.strength *= 1 - 0.78 * k;
      light.ambient *= 1 - 0.12 * k;
      for (const c of [light.top, light.horizon, light.cloud]) c.lerp(grey, 0.8 * k);
      light.above.lerp(grey, 0.35 * k);
      light.stars *= 1 - k;
      light.night = Math.max(light.night, 0.3 * k);
    }
    wetness.rainSky.value.copy(light.horizon).lerp(light.top, 0.4);
    this.fog.near = 150 - 110 * strength;
    this.fog.far = 1150 - 750 * strength;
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
    const { radius, mapSize } = GRAPHICS.shadows[this.graphics.shadows] ?? GRAPHICS.shadows.low;
    const texel = (radius * 2) / mapSize;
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
    wetness.rainTime.value = (wetness.rainTime.value + frameTime) % 1000;
    this.drops.update(this.camera.position);
    if (this.roofs && !this.roofsDrawn) {
      this.roofs.draw(this.renderer);
      this.roofsDrawn = true;
    }
    updateNight(this.light.night, this.camera.position);
    this.props?.update(this.camera.position.x, this.camera.position.z);
    this.renderer.render(this.scene, this.camera);
  }

  /** Sizes the drawing buffer to the window, within the pixel budget. */
  resize(width = innerWidth, height = innerHeight): void {
    const { maxPixels, maxPixelRatio } = GRAPHICS.resolution[this.graphics.resolution];
    const budget = Math.sqrt(maxPixels / Math.max(1, width * height));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, maxPixelRatio, budget) * this.scaler.scale);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }
}
