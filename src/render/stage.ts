import {
  BackSide,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Path,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Bounds, Tile } from '../../shared/mapFormat.ts';
import { VIEW } from '../config/tuning.ts';
import type { Tree } from '../world/trees.ts';
import { addBox } from './frustumBox.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import { buildingMaterial, groundMaterial } from './materials.ts';
import { EARTH, SKY } from './palette.ts';
import { buildBuildings, buildGround } from './tileGeometry.ts';
import { createTrees } from './trees.ts';

/** Low sun in the west, as in the late afternoon. X is east and Z is south. */
const SUN_DIRECTION = new Vector3(-0.78, 0.5, 0.34).normalize();
const SUN_DISTANCE = 300;
const BARRIER = { thickness: 0.8, height: 1.7, centre: 0.45 };

/** Renderer, lights and everything in the scene that does not move by itself. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
  private readonly sun = new DirectionalLight(0xffd9a8, 3);
  private readonly sky: Mesh;
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();

  constructor(canvas: HTMLCanvasElement, bounds: Bounds) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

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

    this.sky = createSky();
    this.scene.add(this.sky, createSurroundings(bounds), createBarrier(bounds));

    this.resize();
    addEventListener('resize', () => this.resize());
  }

  addTile(tile: Tile, trees: Tree[]): void {
    const ground = new Mesh(buildGround(tile), groundMaterial);
    ground.receiveShadow = true;
    this.addStatic(ground);
    const buildings = buildBuildings(tile);
    if (buildings) {
      const mesh = new Mesh(buildings, buildingMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.addStatic(mesh);
    }
    const treeMesh = createTrees(trees);
    if (treeMesh) this.addStatic(treeMesh);
  }

  private addStatic(mesh: Mesh): void {
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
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

  render(): void {
    this.sky.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  /** Sizes the drawing buffer to the window, within the pixel budget. */
  resize(width = innerWidth, height = innerHeight): void {
    const budget = Math.sqrt(VIEW.maxPixels / Math.max(1, width * height));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, VIEW.maxPixelRatio, budget));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }
}

/** Bare red earth from the edge of the map to the horizon, so that the city does not end in a void. */
function createSurroundings(b: Bounds): Mesh {
  const far = VIEW.far;
  const rect = (x0: number, z0: number, x1: number, z1: number): Vector2[] =>
    [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new Vector2(x, z));
  // The map is cut out. A plane below it would flicker through the streets in the distance.
  const shape = new Shape(rect(b.minX - far, b.minZ - far, b.maxX + far, b.maxZ + far));
  shape.holes.push(new Path(rect(b.minX, b.minZ, b.maxX, b.maxZ)));
  const geometry = new ShapeGeometry(shape).rotateX(Math.PI / 2);
  // The rotation that turns the plane into X and Z leaves the faces looking down.
  const index = geometry.index!;
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, first);
  }
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ color: EARTH }));
}

/** Low wall of rammed earth where the map ends. The collider is much taller. */
function createBarrier(b: Bounds): Mesh {
  const g = new GeometryBuilder();
  const color = EARTH.clone().multiplyScalar(0.8);
  const cx = (b.minX + b.maxX) / 2;
  const width = b.maxX - b.minX + 2 * BARRIER.thickness;
  const depth = b.maxZ - b.minZ;
  const t = BARRIER.thickness;
  for (const z of [b.minZ - t / 2, b.maxZ + t / 2]) addBox(g, [cx, BARRIER.centre, z], [width, BARRIER.height, t], color);
  for (const x of [b.minX - t / 2, b.maxX + t / 2]) {
    addBox(g, [x, BARRIER.centre, (b.minZ + b.maxZ) / 2], [t, BARRIER.height, depth], color);
  }
  const mesh = new Mesh(g.build(), groundMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createSky(): Mesh {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: SKY.top },
      horizon: { value: new Color(SKY.horizon) },
      sun: { value: SKY.sun },
      direction: { value: SUN_DIRECTION },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 sun;
      uniform vec3 direction;
      varying vec3 vDirection;
      void main() {
        vec3 d = normalize(vDirection);
        vec3 color = mix(horizon, top, smoothstep(0.02, 0.55, d.y));
        float glow = max(0.0, dot(d, direction));
        color += sun * (pow(glow, 8.0) * 0.18 + smoothstep(0.9985, 0.9992, glow));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new Mesh(new SphereGeometry(2000, 24, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
