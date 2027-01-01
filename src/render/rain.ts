import {
  BufferAttribute, BufferGeometry, Color, HalfFloatType, Mesh, NearestFilter, OrthographicCamera, Scene, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import type { WebGLRenderer } from 'three';
import type { Bounds } from '../../shared/mapFormat.ts';

/** Metres between the points of the map of the roofs. */
const STEP = 0.35;
const LARGEST = 2048;
/** Under this there is no roof at all. */
const NOTHING = -500;

/** What every material that gets wet reads. */
export const wetness = {
  wet: { value: 0 },
  rain: { value: 0 },
  rainTime: { value: 0 },
  /** What the puddles show. */
  rainSky: { value: new Color() },
  /** Seen from above: the height of the highest roof. */
  roofMap: { value: null as WebGLRenderTarget['texture'] | null },
  /** First corner of the map, and one over its size. */
  roofArea: { value: new Vector4(0, 0, 1, 1) },
};

/** Puddles and wet stone. Goes at the end of the colour of the ground; `kind` is its pattern. */
export const WET_PARS = `
  uniform float wet;
  uniform float rain;
  uniform float rainTime;
  uniform vec3 rainSky;
  uniform sampler2D roofMap;
  uniform vec4 roofArea;
  /** 1 in the open, and 0 under a roof, with a damp edge. */
  float openSky(vec3 place) {
    vec2 at = (place.xz - roofArea.xy) * roofArea.zw;
    vec2 d = roofArea.zw * 0.5;
    float y = place.y + 1.2;
    return 1.0 - 0.25 * (step(y, texture2D(roofMap, at + d).r) + step(y, texture2D(roofMap, at - d).r) + step(y, texture2D(roofMap, at + vec2(d.x, -d.y)).r) + step(y, texture2D(roofMap, at + vec2(-d.x, d.y)).r));
  }
  /** Rings of the drops: the slope of the water, from one cell with one drop after the other. */
  float ripples(vec2 p) {
    vec2 cell = floor(p);
    float seed = hash2(cell), age = fract(rainTime * (0.9 + seed * 0.5) + seed * 7.0);
    vec2 c = fract(p) - 0.5 - 0.3 * (vec2(hash2(cell + 3.0), hash2(cell + 9.0)) - 0.5);
    float away = length(c) - age * 0.42;
    return (1.0 - smoothstep(0.0, 0.05, abs(away))) * (1.0 - age);
  }`;
export const WET_GROUND = `
  if (wet > 0.01) {
    float open = openSky(vPlace) * wet;
    bool hard = kind != 5.0 && kind != 6.0 && kind != 4.0 && kind != 12.0;
    diffuseColor.rgb *= 1.0 - (hard ? 0.38 : 0.2) * open;
    if (hard && open > 0.01) {
      vec2 q = vPlace.xz;
      float low = valueNoise(q * 0.34 + 31.0) * 0.68 + valueNoise(q * 1.15 + 5.0) * 0.32;
      float puddle = smoothstep(0.72 - 0.22 * open, 0.77 - 0.22 * open, low) * min(1.0, open * 1.6);
      // The lower the eye, the more sky there is in the water.
      vec3 eye = normalize(vViewPosition);
      float flat_ = clamp(dot(eye, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.0, 1.0);
      float shine = 0.2 + 0.75 * pow(1.0 - flat_, 3.0);
      float rings = rain > 0.05 ? (ripples(q * 3.1) + ripples(q * 4.3 + 17.0)) * rain * visible(vPlace, 0.2) : 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62, puddle);
      // The sky shines by itself, whatever light falls on the ground.
      totalEmissiveRadiance += rainSky * (puddle * (shine + rings * 0.22) + 0.16 * open * (1.0 - puddle) * pow(1.0 - flat_, 4.0));
      diffuseColor.rgb *= 1.0 - puddle * shine * 0.8;
      relief *= 1.0 - puddle;
    }
  }`;

/** Looks at the city once from above, to know what is under a roof. */
export class RoofMap {
  private readonly target: WebGLRenderTarget;
  private readonly camera: OrthographicCamera;
  private readonly roofs: Scene;

  /** `solid` are the objects that stop the rain. They stay in their own scene. */
  constructor({ minX, minZ, maxX, maxZ }: Bounds, solid: readonly Mesh[]) {
    const width = maxX - minX, depth = maxZ - minZ, side = (metres: number): number => Math.min(LARGEST, Math.ceil(metres / STEP));
    this.target = new WebGLRenderTarget(side(width), side(depth), { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false });
    this.camera = new OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 1, 1200);
    this.camera.position.set((minX + maxX) / 2, 600, (minZ + maxZ) / 2);
    // North is at the top of the picture, as the third value of the area says.
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(this.camera.position.x, 0, this.camera.position.z);
    this.roofs = new Scene();
    const height = new ShaderMaterial({
      vertexShader: 'varying float vHeight; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vHeight = p.y; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: 'varying float vHeight; void main() { gl_FragColor = vec4(vHeight, 0.0, 0.0, 1.0); }',
    });
    for (const { geometry, matrixWorld } of solid) {
      const copy = new Mesh(geometry, height);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(matrixWorld);
      copy.frustumCulled = false;
      this.roofs.add(copy);
    }
    wetness.roofMap.value = this.target.texture;
    // The picture starts at the bottom, which is the south.
    wetness.roofArea.value.set(minX, maxZ, 1 / width, -1 / depth);
  }

  draw(renderer: WebGLRenderer): void {
    const before = renderer.getRenderTarget(), color = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(new Color().setRGB(NOTHING, 0, 0), 1);
    renderer.clear();
    renderer.render(this.roofs, this.camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(color, alpha);
  }
}

/** Half of the space around the camera where drops are drawn. */
const SPACE = new Vector3(13, 9, 13);
const FALL = new Vector3(1.3, -15, 0.5);

/** The drops around the camera. They only fall where there is no roof above. */
export class RainDrops {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(count: number) {
    const seed = new Float32Array(count * 12), corner = new Float32Array(count * 8), index: number[] = [];
    for (let i = 0; i < count; i++) {
      const at = [Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < 4; k++) {
        seed.set(at, (i * 4 + k) * 3);
        corner.set([k % 2 ? 1 : -1, k < 2 ? 0 : 1], (i * 4 + k) * 2);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(seed, 3));
    geometry.setAttribute('corner', new BufferAttribute(corner, 2));
    geometry.setIndex(index);
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...wetness, eye: { value: new Vector3() }, space: { value: SPACE }, fall: { value: FALL } },
      vertexShader: `
        attribute vec2 corner;
        uniform vec3 eye;
        uniform vec3 space;
        uniform vec3 fall;
        uniform float rain;
        uniform float rainTime;
        uniform sampler2D roofMap;
        uniform vec4 roofArea;
        varying float vAlpha;
        void main() {
          vec3 size = space * 2.0;
          // Each drop stays where it is in the city while the camera moves.
          vec3 p = mod(position * size + fall * rainTime * (0.85 + 0.3 * fract(position.x * 91.7)) - eye, size) - space;
          vec3 top = p - normalize(fall) * (0.45 + 0.35 * fract(position.z * 57.3));
          vec3 world = eye + p;
          float roof = texture2D(roofMap, (world.xz - roofArea.xy) * roofArea.zw).r;
          float far = length(p);
          bool there = fract(position.y * 313.7) < rain && world.y > roof;
          vAlpha = there ? smoothstep(0.4, 1.6, far) * (1.0 - smoothstep(9.0, 13.0, far)) : 0.0;
          vec3 along = (viewMatrix * vec4(mix(p, top, corner.y) + eye, 1.0)).xyz;
          // Wider when far, or it would be thinner than a pixel.
          along.x += corner.x * (0.004 + 0.0011 * far);
          gl_Position = there ? projectionMatrix * vec4(along, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 rainSky;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(rainSky * 1.15 + 0.14, vAlpha * 0.5);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.mesh.visible = false;
  }

  /** How many of them fall, up to the ones that were made. */
  setCount(count: number): void {
    this.mesh.geometry.setDrawRange(0, count * 6);
  }

  update(eye: Vector3): void {
    this.mesh.visible = wetness.rain.value > 0.02;
    (this.material.uniforms['eye']!.value as Vector3).copy(eye);
  }
}

