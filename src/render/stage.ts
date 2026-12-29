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
import type { Object3D } from 'three';
import type { Manifest, Tile } from '../../shared/mapFormat.ts';
import { Terrain } from '../../shared/terrain.ts';
import { VIEW } from '../config/tuning.ts';
import { buildBuildings } from './buildingGeometry.ts';
import { buildGround } from './groundGeometry.ts';
import { buildMarkings } from './markings.ts';
import { buildingMaterial, groundMaterial, markingMaterial } from './materials.ts';
import { SKY } from './palette.ts';
import { Props, createWires } from './props.ts';
import { ResolutionScaler } from './resolutionScaler.ts';
import { SignPainter } from './signs.ts';
import { createSky } from './sky.ts';
import { createBarrier, createHorizon, createSkyline } from './surroundings.ts';

/** Low sun in the west, as in the late afternoon. X is east and Z is south. */
const SUN_DIRECTION = new Vector3(-0.78, 0.5, 0.34).normalize();
const SUN_DISTANCE = 300;

/** Renderer, lights and everything in the scene that does not move by itself. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
  private readonly sun = new DirectionalLight(0xffd9a8, 3);
  private readonly sky: Mesh;
  private props: Props | null = null;
  private readonly scaler = new ResolutionScaler();
  private oddFrame = false;
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.scene.fog = new Fog(SKY.horizon, 150, 1150);
    this.scene.add(new HemisphereLight(0xd3d6e6, 0xcf9a7c, 2.3));

    const s = this.sun.shadow;
    s.mapSize.set(VIEW.shadowMapSize, VIEW.shadowMapSize);
    const r = VIEW.shadowRadius;
    Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: SUN_DISTANCE * 2 });
    s.bias = -0.0006;
    s.normalBias = 0.12;
    this.sun.castShadow = true;
    this.scene.add(this.sun, this.sun.target);
    this.right.crossVectors(new Vector3(0, 1, 0), SUN_DIRECTION).normalize();
    this.up.crossVectors(SUN_DIRECTION, this.right);

    this.sky = createSky(SUN_DIRECTION);
    this.scene.add(this.sky);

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
    this.addStatic(createWires(tiles));
    this.addStatic(createHorizon(manifest));
    this.addStatic(createSkyline(manifest));
    this.addStatic(createBarrier(manifest.area, terrain));
  }

  private addStatic(object: Object3D): void {
    object.matrixAutoUpdate = false;
    this.scene.add(object);
  }

  /** Centre of the area with shadows. */
  setFocus(x: number, y: number, z: number): void {
    // Move in whole shadow texels, or the edges of the shadows shimmer.
    const texel = (VIEW.shadowRadius * 2) / VIEW.shadowMapSize;
    const f = this.focus.set(x, y, z);
    const dr = f.dot(this.right);
    const du = f.dot(this.up);
    f.addScaledVector(this.right, Math.round(dr / texel) * texel - dr);
    f.addScaledVector(this.up, Math.round(du / texel) * texel - du);
    this.sun.target.position.copy(f);
    this.sun.position.copy(f).addScaledVector(SUN_DIRECTION, SUN_DISTANCE);
  }

  render(frameTime: number): void {
    if (this.scaler.update(frameTime)) this.resize();
    // Shadows are a third of the work, and nobody notices them being one frame late.
    this.oddFrame = !this.oddFrame;
    this.renderer.shadowMap.needsUpdate = this.oddFrame;
    this.sky.position.copy(this.camera.position);
    this.props?.update(this.camera.position.x, this.camera.position.z);
    this.renderer.render(this.scene, this.camera);
  }

  /** Sizes the drawing buffer to the window, within the pixel budget. */
  resize(width = innerWidth, height = innerHeight): void {
    const budget = Math.sqrt(VIEW.maxPixels / Math.max(1, width * height));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, VIEW.maxPixelRatio, budget) * this.scaler.scale);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }
}
