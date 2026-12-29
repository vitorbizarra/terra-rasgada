import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RGFormat, ShaderMaterial, Vector3, Vector4,
} from 'three';
import type { MeshLambertMaterial, Quaternion } from 'three';
import type { Bounds, Tile } from '../../shared/mapFormat.ts';
import { CAR } from '../config/tuning.ts';
import { placer } from '../landmarks/placement.ts';
import { BULB } from './palette.ts';

interface Lamp { x: number; y: number; z: number; /** The ground below. */ ground: number; reach: number; size: number }

/** Where the bulbs of each model are, how far their light goes, and how large they look. */
const PROP_LAMPS = {
  pole: { at: [[-1.95, 6.6, 0]], reach: 15, size: 1.7 },
  transformerPole: { at: [[-1.95, 6.6, 0]], reach: 15, size: 1.7 },
  lamp: { at: [[0, 3.8, 0]], reach: 10, size: 1.3 },
  twinLamp: { at: [[-0.5, 5.05, 0], [0.5, 5.05, 0]], reach: 11, size: 1.3 },
} as const;
/** The same for the places made by hand. Those without a size have no halo, because their bulbs are long. */
const LANDMARK_LAMPS: Partial<Record<string, { at: [number, number, number][]; reach: number; size: number }>> = {
  floodLamp: { at: [[-1.15, 9.3, 0], [1.15, 9.3, 0]], reach: 19, size: 2 },
  convenienceStore: { at: [[-3, 3, 1.6], [3, 3, 1.6], [-6.4, 3, -5], [-6.4, 3, -13]], reach: 8, size: 0 },
  cornerBar: { at: [[-2.4, 2.75, -1.7], [-2.2, 2.75, -4.8], [3.4, 2.75, -1.9], [3.6, 2.75, -5.6]], reach: 7, size: 0 },
  flowerKiosk: { at: [[0, 2.6, 0.8]], reach: 6, size: 0 },
};

export function lampsOf(tiles: Tile[]): Lamp[] {
  const lamps: Lamp[] = [];
  for (const t of tiles) {
    for (const kind of ['pole', 'transformerPole', 'lamp', 'twinLamp'] as const) {
      const { at, reach, size } = PROP_LAMPS[kind];
      for (const [x, y, z, heading, scale] of t.props[kind]) for (const [side, up] of at) {
        lamps.push({ x: x + side * Math.cos(heading) * scale, y: y + up * scale, z: z - side * Math.sin(heading) * scale, ground: y, reach, size });
      }
    }
    for (const l of t.landmarks) {
      const { at = [], reach = 0, size = 0 } = LANDMARK_LAMPS[l.kind] ?? {};
      for (const p of at) {
        const [x, y, z] = placer(l)(p);
        lamps.push({ x, y, z, ground: l.position[1], reach, size });
      }
    }
  }
  return lamps;
}

/** Headlights at the same time, the nearest ones. */
const BEAMS = 4;
const uniforms = {
  night: { value: 0 },
  /** Seen from above: how much light of the lamps, and the height of the ground that it falls on. */
  lampMap: { value: null as DataTexture | null },
  /** First corner of the map, and one over its size. */
  lampArea: { value: new Vector4() },
  beamCount: { value: 0 },
  beamFrom: { value: Array.from({ length: BEAMS }, () => new Vector3()) },
  beamWay: { value: Array.from({ length: BEAMS }, () => new Vector3()) },
};

/** Metres between the points of the map of the lamps. */
const STEP = 1;

/**
 * A hundred lamps would be too many lights for the graphics card. Their light is written once in
 * a picture of the city from above, and every material reads it.
 */
export function paintLamps(lamps: Lamp[], { minX, minZ, maxX, maxZ }: Bounds): void {
  const cols = Math.ceil((maxX - minX) / STEP), rows = Math.ceil((maxZ - minZ) / STEP);
  const light = new Float32Array(cols * rows), height = new Float32Array(cols * rows);
  for (const { x, z, ground, reach } of lamps) {
    const i0 = Math.floor((x - minX) / STEP), j0 = Math.floor((z - minZ) / STEP), n = Math.ceil(reach / STEP) + 1;
    for (let j = Math.max(0, j0 - n); j <= Math.min(rows - 1, j0 + n); j++) {
      for (let i = Math.max(0, i0 - n); i <= Math.min(cols - 1, i0 + n); i++) {
        const d = Math.hypot(minX + (i + 0.5) * STEP - x, minZ + (j + 0.5) * STEP - z) / reach;
        // A trace of weight beyond the light, so that the height is right at its edge too.
        const w = d < 1 ? (1 - d * d) ** 2 : 0, k = j * cols + i;
        height[k] = (height[k]! * (light[k]! + 1e-4) + ground * (w + 1e-4)) / (light[k]! + w + 2e-4);
        light[k] = light[k]! + w;
      }
    }
  }
  const data = new Uint16Array(cols * rows * 2);
  light.forEach((v, k) => {
    data[k * 2] = DataUtils.toHalfFloat(Math.min(1.25, v));
    data[k * 2 + 1] = DataUtils.toHalfFloat(height[k]!);
  });
  const texture = new DataTexture(data, cols, rows, RGFormat, HalfFloatType, undefined, undefined, undefined, LinearFilter, LinearFilter);
  texture.needsUpdate = true;
  uniforms.lampMap.value = texture;
  uniforms.lampArea.value.set(minX, minZ, 1 / (cols * STEP), 1 / (rows * STEP));
}

const PARS = `
  varying vec3 vWorld;
  uniform float night;
  uniform sampler2D lampMap;
  uniform vec4 lampArea;
  uniform int beamCount;
  uniform vec3 beamFrom[${BEAMS}];
  uniform vec3 beamWay[${BEAMS}];
  /** Light of the street lamps and of the cars. The normal is that of the view. */
  vec3 nightLight(vec3 normal) {
    vec2 lamps = textureLod(lampMap, (vWorld.xz - lampArea.xy) * lampArea.zw, 0.0).rg;
    float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    // Roofs and treetops are above the lamps.
    float below = 1.0 - smoothstep(3.5, 8.0, vWorld.y - lamps.g);
    vec3 sum = vec3(1.0, 0.72, 0.42) * lamps.r * below * (0.62 + 0.38 * up) * 1.1;
    for (int i = 0; i < ${BEAMS}; i++) {
      if (i >= beamCount) break;
      vec3 way = vWorld - beamFrom[i];
      float far = length(way);
      if (far > 42.0) continue;
      way /= far;
      float facing = -dot(normal, (viewMatrix * vec4(way, 0.0)).xyz);
      // Wide to the sides and flat, as the lamps of a car.
      float cone = smoothstep(0.8, 0.97, dot(way, beamWay[i]));
      sum += vec3(1.0, 0.93, 0.78) * cone * smoothstep(-0.12, 0.08, facing) * (0.4 + 0.6 * max(facing, 0.0)) * 2.4 / (1.0 + far * far * 0.006) * (1.0 - smoothstep(24.0, 42.0, far));
    }
    return sum * night;
  }`;

/** Makes a material receive the lights of the night. `name` has to be its own for each kind of shader. */
export function litAtNight<T extends MeshLambertMaterial>(material: T, name: string, glow = ''): T {
  const before = material.onBeforeCompile;
  material.customProgramCacheKey = () => `${name}/night`;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 placed = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        placed = batchingMatrix * placed;
      #endif
      #ifdef USE_INSTANCING
        placed = instanceMatrix * placed;
      #endif
      vWorld = (modelMatrix * placed).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (night > 0.001) {
        totalEmissiveRadiance += diffuseColor.rgb * nightLight(normal);
        ${glow}
      }`);
  };
  return material;
}

const bulb = new Color(BULB);
/** Shows the bulbs lit. For the materials whose models have some. */
export const BULB_GLOW = `if (distance(vColor.rgb, vec3(${[bulb.r, bulb.g, bulb.b].map((v) => v.toFixed(4)).join(', ')})) < 0.02) totalEmissiveRadiance += vec3(1.0, 0.82, 0.52) * night;`;

export const nightness = (): number => uniforms.night.value;

/** Draws something with the light of the day, whatever the hour. */
export function inDaylight(draw: () => void): void {
  const { value } = uniforms.night;
  uniforms.night.value = 0;
  draw();
  uniforms.night.value = value;
}

const pool = Array.from({ length: 40 }, () => ({ from: new Vector3(), way: new Vector3(), d: 0 }));
let used = 0;

/** A car with its lights on, in this frame. */
export function addBeam(position: Vector3, rotation: Quaternion): void {
  const beam = pool[used];
  if (!beam) return;
  used++;
  beam.from.set(0, 0.12, -CAR.halfLength - 0.1).applyQuaternion(rotation).add(position);
  beam.way.set(0, -0.1, -1).normalize().applyQuaternion(rotation);
}

/** Once per frame, before drawing. Keeps the cars closest to the camera. */
export function updateNight(night: number, eye: Vector3): void {
  uniforms.night.value = night;
  const lit = pool.slice(0, used);
  for (const b of lit) b.d = b.from.distanceToSquared(eye);
  lit.sort((a, b) => a.d - b.d).slice(0, BEAMS).forEach((b, i) => {
    uniforms.beamFrom.value[i]!.copy(b.from);
    uniforms.beamWay.value[i]!.copy(b.way);
  });
  uniforms.beamCount.value = Math.min(BEAMS, used);
  used = 0;
}

/** Soft light around each bulb. It always faces the camera. */
export function createHalos(lamps: Lamp[]): Mesh {
  const at: number[] = [], corner: number[] = [], index: number[] = [];
  lamps.filter((l) => l.size > 0).forEach(({ x, y, z, size }, i) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      at.push(x, y, z);
      corner.push(a, b, size);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array(corner), 3));
  geometry.setIndex(index);
  const halos = new Mesh(geometry, new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { night: uniforms.night },
    vertexShader: `
      attribute vec3 corner;
      varying vec2 vCorner;
      varying float vNear;
      void main() {
        vCorner = corner.xy;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vNear = 1.0 - smoothstep(120.0, 420.0, -p.z);
        // In front of its own bulb.
        p.xyz *= 1.0 - 0.5 / max(1.0, length(p.xyz));
        p.xy += corner.xy * corner.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float night;
      varying vec2 vCorner;
      varying float vNear;
      void main() {
        float d = max(0.0, 1.0 - length(vCorner));
        gl_FragColor = vec4(vec3(1.0, 0.7, 0.36) * (d * d * 0.38 + pow(d, 8.0) * 0.6) * night * vNear, 1.0);
      }`,
  }));
  // After the sky.
  halos.renderOrder = 11;
  return halos;
}
