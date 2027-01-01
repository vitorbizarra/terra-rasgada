import { DataTexture, DataUtils, DoubleSide, HalfFloatType, LinearFilter, MeshLambertMaterial, RGFormat, RepeatWrapping } from 'three';
import type { IUniform } from 'three';
import { WET_GROUND, WET_PARS, wetness } from './rain.ts';
import { BULB_GLOW, litAtNight } from './nightLight.ts';

type Patch = (shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, IUniform> }) => void;

/** Side of the noise, in cells. It has to match the shader, and the jump between layers too. */
const NOISE_SIZE = 256;
const LAYER = [37, 17] as const;

/**
 * Random values that the shaders read instead of calculating them, which costs twice as much
 * per frame. The second channel is the first one some cells away: the next layer in space.
 */
function createNoise(): DataTexture {
  let seed = 1234567;
  const values = Float32Array.from({ length: NOISE_SIZE ** 2 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const data = new Uint16Array(NOISE_SIZE ** 2 * 2);
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const i = y * NOISE_SIZE + x;
      const next = ((y + LAYER[1]) % NOISE_SIZE) * NOISE_SIZE + ((x + LAYER[0]) % NOISE_SIZE);
      data[i * 2] = DataUtils.toHalfFloat(values[i]!);
      data[i * 2 + 1] = DataUtils.toHalfFloat(values[next]!);
    }
  }
  const texture = new DataTexture(data, NOISE_SIZE, NOISE_SIZE, RGFormat, HalfFloatType, undefined, RepeatWrapping, RepeatWrapping, LinearFilter, LinearFilter);
  texture.needsUpdate = true;
  return texture;
}
const noiseMap = { value: createNoise() };

/** Passes a vec4 attribute to the fragment shader and runs code after the vertex colour. */
const paintWith = (attribute: string, helpers: string, code: string): Patch => (shader) => {
  shader.uniforms['noiseMap'] = noiseMap;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec4 ${attribute};\nvarying vec4 vExtra;\nvarying vec3 vPlace;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvExtra = ${attribute};\nvPlace = position;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec4 vExtra;\nvarying vec3 vPlace;\n${NOISE}\n${helpers}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${code}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`);
};

/** Turns `relief`, a height in metres that the code of each surface sets, into light and shade. */
const RELIEF = `
  {
    vec3 across = dFdx(vViewPosition), along = dFdy(vViewPosition);
    vec3 r1 = cross(along, normal), r2 = cross(normal, across);
    float det = dot(across, r1);
    vec3 slope = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
    // The view position points to the camera, so the slope is already the other way round.
    normal = normalize(abs(det) * normal + clamp(slope, -abs(det) * 0.9, abs(det) * 0.9));
  }`;

const NOISE = `
  float hash2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  uniform sampler2D noiseMap;
  vec2 noisePair(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    // Between the centres of the cells the texture is blended by the graphics card.
    return textureLod(noiseMap, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).rg;
  }
  float valueNoise(vec2 p) {
    return noisePair(p).r;
  }
  /** The same in space, for surfaces that face any side. */
  float spaceNoise(vec3 p) {
    float layer = floor(p.y), f = p.y - layer;
    vec2 pair = noisePair(p.xz + layer * vec2(37.0, 17.0));
    return mix(pair.r, pair.g, f * f * (3.0 - 2.0 * f));
  }
  /** Height of the surface, in metres. */
  float relief = 0.0;
  /** How much of a detail can be seen, given its size in metres: none when it is smaller than a pixel. */
  float visible(vec3 place, float size) {
    return 1.0 - smoothstep(0.25, 0.8, length(fwidth(place)) / size);
  }
  /** Leaves, bark and plain paint, for whatever has no pattern of its own. */
  vec3 weathered(vec3 color, vec3 place) {
    bool leafy = color.g > color.r * 1.25 && color.g > color.b * 2.2;
    float seen = visible(place, leafy ? 0.22 : 0.09);
    vec3 result = color;
    if (leafy) {
      float leaves = spaceNoise(place * 5.0) * 0.6 + spaceNoise(place * 11.0 + 4.0) * 0.4;
      relief = leaves * 0.16 * seen;
      result *= mix(1.0, 0.5 + leaves, 0.35 + 0.65 * seen) * mix(vec3(1.0), vec3(1.16, 1.04, 0.8), spaceNoise(place * 0.9));
    } else {
      float grain = seen > 0.0 ? spaceNoise(place * 21.0) : 0.5;
      relief = grain * 0.004 * seen;
      result *= 0.93 + 0.1 * spaceNoise(place * vec3(1.3, 0.5, 1.3)) + 0.09 * (grain - 0.5) * seen;
    }
    return result;
  }`;

/**
 * First component of the attribute of the ground: which pattern to draw. The
 * mosaics also use the others: position along and across, and half of the width.
 */
export const GROUND_PATTERN = { road: 1, sidewalk: 2, plaza: 3, water: 4, green: 5, earth: 6, promenade: 7, mosaicWalk: 8, rosette: 9, squareTiles: 10, loops: 11, river: 12 } as const;

const paintGround = paintWith(
  'ground',
  `
  ${WET_PARS}
  float lines(vec2 p, float width) {
    vec2 aa = fwidth(p);
    vec2 d = abs(fract(p - 0.5) - 0.5);
    vec2 l = 1.0 - smoothstep(vec2(width), vec2(width) + aa, d);
    return max(l.x, l.y) * (1.0 - smoothstep(0.25, 0.6, max(aa.x, aa.y)));
  }
  /** 1 between two values, with soft edges. */
  float between(float v, float low, float high) {
    float aa = fwidth(v) + 1e-4;
    return smoothstep(low - aa, low + aa, v) * (1.0 - smoothstep(high - aa, high + aa, v));
  }
  /** Diamond with four rounded points, a light ring and a dark centre. */
  float motif(vec2 c) {
    vec2 s = c / vec2(0.66, 0.84);
    float l = length(s) + 1e-4;
    float four = (s.x * s.x - s.y * s.y) / (l * l);
    float r = l * (1.12 - 0.24 * four * four);
    return max(between(r, 0.6, 0.9), between(r, -1.0, 0.36));
  }`,
  `{
    float kind = floor(vExtra.x + 0.5);
    vec2 p = vPlace.xz;
    float wide = valueNoise(p * 0.11);
    float shade = 1.0;
    if (kind == 1.0) {
      float seen = visible(vPlace, 0.05);
      float grain = seen > 0.0 ? hash2(floor(p * 34.0)) : 0.5;
      shade = 0.88 + 0.16 * wide + 0.08 * valueNoise(p * 1.7) + 0.3 * (grain - 0.5) * seen;
      relief = valueNoise(p * 30.0) * 0.006 * seen;
      // Repairs, in darker rectangles, and cracks where the surface is old.
      vec2 slab = p / vec2(4.6, 3.1) + 0.35 * floor(p.yx / vec2(9.0, 13.0));
      float patched = step(0.9, hash2(floor(slab))) * step(0.12, fract(slab.x)) * step(0.2, fract(slab.y));
      shade *= 1.0 - 0.17 * patched;
      float crack = abs(valueNoise(p * 0.8 + 0.5 * valueNoise(p * 3.7)) - 0.5);
      float thin = fwidth(crack) + 0.004;
      // They come and go, or they would close in rings.
      shade *= 1.0 - 0.3 * smoothstep(0.35, 0.6, valueNoise(p * 0.9 + 21.0)) * (1.0 - smoothstep(0.004, 0.004 + thin, crack)) * smoothstep(0.45, 0.7, valueNoise(p * 0.09 + 5.0)) * visible(vPlace, 0.14);
    } else if (kind == 2.0) {
      float seen = visible(vPlace, 0.06);
      float joint = lines(p / 0.9, 0.018);
      shade = 0.94 + 0.1 * hash2(floor(p / 0.9)) - 0.2 * joint + 0.16 * (hash2(floor(p * 40.0)) - 0.5) * seen;
      shade -= 0.13 * smoothstep(0.55, 0.85, valueNoise(p * 0.7 + 2.0)) * (0.6 + 0.4 * valueNoise(p * 4.0));
      relief = (valueNoise(p * 26.0) * 0.003 - joint * 0.006) * seen;
    } else if (kind == 3.0) {
      // Waves in two tones, as in Portuguese pavement.
      float wave = sin(p.x * 2.6 + sin(p.y * 2.1) * 1.5);
      float aa = fwidth(wave) + 0.02;
      float fade = 1.0 - smoothstep(0.4, 1.2, aa);
      shade = 1.0 - 0.13 * mix(0.5, smoothstep(-aa, aa, wave), fade) + 0.05 * wide;
    } else if (kind == 4.0) {
      shade = 0.9 + 0.2 * valueNoise(p * 0.8);
    } else if (kind == 12.0) {
      // Long ripples, and some light from the sky.
      shade = 0.84 + 0.2 * valueNoise(p * vec2(0.35, 0.12)) + 0.14 * valueNoise(p * 1.1);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.55, 0.46), smoothstep(0.55, 0.85, valueNoise(p * vec2(0.5, 0.16) + 9.0)) * 0.35);
    } else if (kind == 5.0) {
      float seen = visible(vPlace, 0.07);
      // Blades: short strokes that lean a different way in each tuft.
      float lean = valueNoise(p * 1.3) * 6.28318;
      vec2 blade = vec2(p.x * cos(lean) + p.y * sin(lean), p.y * cos(lean) - p.x * sin(lean));
      float grass = seen > 0.0 ? valueNoise(p * 21.0) * 0.5 + valueNoise(vec2(p.x + p.y, p.y - p.x) * vec2(30.0, 9.0)) * 0.5 : 0.5;
      shade = 0.8 + 0.25 * valueNoise(p * 0.35) + 0.12 * valueNoise(p * 2.3) + 0.06 * sin(blade.x * 3.0) * seen + 0.75 * (grass - 0.5) * seen;
      relief = grass * 0.045 * seen;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.25, 1.08, 0.75), smoothstep(0.4, 0.8, valueNoise(p * 0.5 + 11.0)) * 0.6);
      // The red earth barely shows where the grass is thin.
      float bare = valueNoise(p * 0.13 + 3.0) * 0.75 + valueNoise(p * 0.7) * 0.25;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.14, 0.06), smoothstep(0.55, 0.68, bare) * 0.12);
    } else if (kind == 6.0) {
      float seen = visible(vPlace, 0.08);
      shade = 0.86 + 0.2 * wide + 0.08 * valueNoise(p * 1.3) + 0.22 * (valueNoise(p * 24.0) - 0.5) * seen;
      relief = valueNoise(p * 14.0) * 0.012 * seen;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.24, 0.07), smoothstep(0.55, 0.8, valueNoise(p * 0.16 + 7.0)) * 0.55);
      // Dry leaves on the ground, one at most in each cell.
      vec2 cell = floor(p / 0.19);
      float chance = hash2(cell + 3.0);
      if (seen > 0.0 && chance > 0.45) {
        float turn = chance * 40.0;
        vec2 c = fract(p / 0.19) - 0.5 - 0.3 * (vec2(hash2(cell), hash2(cell + 7.0)) - 0.5);
        c = vec2(c.x * cos(turn) + c.y * sin(turn), c.y * cos(turn) - c.x * sin(turn)) / vec2(0.3, 0.14);
        float leaf = (1.0 - smoothstep(0.75, 1.0, length(c))) * seen;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.33, 0.17, 0.06), vec3(0.62, 0.42, 0.18), hash2(cell + 13.0)), leaf * 0.85);
        relief += leaf * 0.008;
      }
    } else if (kind == 10.0) {
      shade = 0.95 + 0.09 * hash2(floor(vExtra.yz / 0.42)) + 0.05 * wide - 0.17 * lines(vExtra.yz / 0.42, 0.03);
    } else if (kind > 6.5) {
      vec2 q = vExtra.yz;
      float edge = vExtra.w - abs(q.y);
      float dark = 0.0;
      float average = 0.25;
      float scale = 1.0;
      if (kind == 7.0) {
        // Dark diamonds in rows that alternate, counted from the edge.
        float outer = motif(vec2((fract(q.x / 2.6) - 0.5) * 2.6, edge - 0.95));
        float inner = vExtra.w > 4.0 ? motif(vec2((fract(q.x / 2.6 + 0.5) - 0.5) * 2.6, edge - 2.7)) : 0.0;
        dark = max(between(edge, 0.05, 0.17), max(outer, inner));
        average = 0.16;
        scale = 0.5;
      } else if (kind == 11.0) {
        // Dark rings with four lobes between two bands.
        float row = vExtra.w > 2.0 ? 1.4 : vExtra.w;
        vec2 c = vec2((fract(q.x / 2.3) - 0.5) * 2.3, (edge - row) * 1.25);
        float ring = between(length(c) + 0.08 * cos(4.0 * atan(c.y, c.x)), 0.5, 0.72);
        dark = max(between(edge, 0.06, 0.24), ring);
        average = 0.2;
        scale = 0.5;
      } else if (kind == 8.0) {
        // Light ovals on dark squares, and the other way round.
        vec2 cell = floor(q / 0.48);
        vec2 c = fract(q / 0.48) - 0.5;
        float odd = mod(cell.x + cell.y, 2.0);
        c = vec2(c.x + c.y * (odd * 2.0 - 1.0), c.x * (1.0 - odd * 2.0) + c.y) * 0.7071;
        float oval = between(length(c / vec2(0.56, 0.27)), -1.0, 1.0);
        dark = odd > 0.5 ? 1.0 - oval : oval * 0.55;
        average = 0.42;
      } else {
        float r = length(q);
        float turn = (fract(atan(q.y, q.x) / 6.28318 * 12.0) - 0.5) * 6.28318 / 12.0 * r;
        dark = max(between(r, vExtra.w - 0.3, vExtra.w - 0.16), motif(vec2(turn, r - vExtra.w + 1.6)));
        average = 0.12;
        scale = 0.5;
      }
      float blur = smoothstep(0.35, 1.1, max(fwidth(q.x), fwidth(q.y)) / 0.48 * scale);
      vec3 basalt = vec3(0.075, 0.07, 0.07);
      float worn = 0.8 - 0.25 * wide;
      diffuseColor.rgb = mix(diffuseColor.rgb, basalt, mix(dark, average, blur) * worn);
      // The small stones, only from near.
      float stone = max(fwidth(p.x), fwidth(p.y)) * 13.0;
      float seen = 1.0 - smoothstep(0.3, 1.0, stone);
      vec2 gap = abs(fract(p * 13.0) - 0.5);
      float joint = smoothstep(0.36, 0.5, max(gap.x, gap.y)) * seen;
      shade = 0.95 + 0.1 * wide + 0.24 * (hash2(floor(p * 13.0)) - 0.5) * seen - 0.22 * joint;
      relief = -joint * 0.006;
    }
    diffuseColor.rgb *= shade;
    ${WET_GROUND}
  }`,
);

/**
 * Third component of the attribute of the buildings: what is drawn on the face.
 * The first two count bays and floors, or metres on the roof; the fourth is a seed.
 */
export const FACADE = { plain: 0, house: 1, shop: 2, apartments: 3, office: 4, church: 5, tiles: 6, side: 7, floor: 8 } as const;

/** Doors and windows are drawn in the shader, so that they cost no geometry. */
export const buildingMaterial = new MeshLambertMaterial({ vertexColors: true });
buildingMaterial.onBeforeCompile = paintWith(
  'facade',
  `
  float area(vec2 f, vec2 low, vec2 high, vec2 aa) {
    vec2 a = smoothstep(low - aa, low + aa, f);
    vec2 b = 1.0 - smoothstep(high - aa, high + aa, f);
    return a.x * a.y * b.x * b.y;
  }`,
  `{
    float style = floor(vExtra.z + 0.5);
    vec2 p = vExtra.xy;
    // Hundreds: 1 roller doors, 2 shop windows, 3 garage gates. 0 leaves it to chance.
    float entrance = floor(vExtra.w / 100.0 + 0.001);
    float seed = vExtra.w - entrance * 100.0;
    vec2 aa = fwidth(p) * 0.75 + 1e-4;
    float near = 1.0 - smoothstep(0.3, 0.75, max(aa.x, aa.y));
    if (style == 0.0) diffuseColor.rgb = weathered(diffuseColor.rgb, vPlace);
    else if (style != 6.0 && style != 8.0) {
      // Plaster with a rough skin, stains and the marks of the rain.
      float seen = visible(vPlace, 0.1);
      float rough = seen > 0.0 ? spaceNoise(vPlace * 19.0) : 0.5;
      relief = rough * 0.005 * seen;
      float rain = spaceNoise(vPlace * vec3(2.6, 0.13, 2.6));
      diffuseColor.rgb *= 0.9 + 0.12 * spaceNoise(vPlace * 0.45) + 0.1 * (rough - 0.5) * seen;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.68, 0.62), smoothstep(0.6, 0.86, rain) * 0.5);
    }
    vec3 wall = diffuseColor.rgb;
    if (style == 8.0) {
      // Follows Largo de São Bento, the only place with a raised floor so far.
      vec2 q = vec2(vPlace.x * 0.6047 + vPlace.z * 0.7965, vPlace.z * 0.6047 - vPlace.x * 0.7965) / 0.42;
      vec2 w = fwidth(q);
      vec2 d = 1.0 - smoothstep(vec2(0.03), vec2(0.03) + w, abs(fract(q - 0.5) - 0.5));
      diffuseColor.rgb *= 0.97 + 0.09 * hash2(floor(q)) - 0.17 * max(d.x, d.y) * (1.0 - smoothstep(0.25, 0.6, max(w.x, w.y)));
    } else if (style == 6.0) {
      float row = abs(fract(p.y * 2.6) - 0.5) * 2.0;
      float column = abs(fract(p.x * 3.2) - 0.5) * 2.0;
      float detail = 1.0 - smoothstep(0.1, 0.35, max(aa.x, aa.y));
      // Rounded tiles in rows, each one with its own firing, and moss where the roof is old.
      diffuseColor.rgb *= 1.0 - detail * (0.34 * smoothstep(0.7, 1.0, row) + 0.2 * column) + 0.3 * (hash2(floor(p * vec2(3.2, 2.6))) - 0.45) * detail;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.08, 0.06), smoothstep(0.52, 0.85, valueNoise(p * 0.55) * 0.7 + valueNoise(p * 2.7) * 0.3) * 0.5);
      relief = (1.0 - column * column) * 0.045 * detail;
    } else if (style > 0.0 && p.y >= 0.0) {
      vec2 cell = floor(p);
      vec2 f = fract(p);
      float h = hash2(cell + seed);
      float h2 = hash2(cell * 1.7 + seed + 9.0);
      vec3 glass = mix(vec3(0.05, 0.075, 0.1), vec3(0.2, 0.27, 0.33), f.y * 0.8 + 0.2 * h);
      // Curtains behind some of the windows.
      glass = mix(glass, vec3(0.42, 0.39, 0.34), step(0.72, h2) * step(0.5, fract(h2 * 31.0 + step(0.5, f.x) * 0.5)) * 0.55);
      float warm = 0.0;
      // More windows light up as it gets dark. From far away they are only a glimmer.
      float lit = mix(0.87, 0.52, night);
      vec3 color = wall * (0.97 + 0.05 * valueNoise(p * 3.0));
      vec3 average = wall;
      bool ground = cell.y < 0.5;
      if (style == 1.0 || style == 7.0) {
        bool open = style == 1.0 || h > 0.62;
        if (style == 1.0 && ground && entrance == 3.0 && h >= 0.3) {
          float gate = area(f, vec2(0.04, 0.0), vec2(0.96, 0.74), aa);
          float bar = abs(fract(f.x * 16.0) - 0.5) * 2.0;
          color = mix(color, vec3(0.3, 0.31, 0.32) * (0.7 + 0.45 * mix(0.5, bar, near)), gate);
          average = mix(wall, vec3(0.3), 0.5);
        } else if (style == 1.0 && ground && h < 0.34) {
          float door = area(f, vec2(0.33, 0.0), vec2(0.67, 0.72), aa);
          color = mix(color, mix(vec3(0.16, 0.07, 0.035), vec3(0.3, 0.32, 0.33), step(0.5, h2)), door);
          color *= 1.0 - 0.35 * area(f, vec2(0.49, 0.04), vec2(0.51, 0.7), aa);
        } else if (open) {
          color = mix(color, vec3(0.75, 0.72, 0.65), area(f, vec2(0.24, 0.31), vec2(0.76, 0.77), aa));
          color = mix(color, glass, area(f, vec2(0.28, 0.35), vec2(0.72, 0.73), aa));
          color = mix(color, vec3(0.75, 0.72, 0.65), area(f, vec2(0.485, 0.35), vec2(0.515, 0.73), aa));
          // Shadow of the wall on the glass, and the sill with its stain.
          color *= 1.0 - 0.5 * area(f, vec2(0.28, 0.68), vec2(0.72, 0.73), aa) - 0.3 * area(f, vec2(0.22, 0.27), vec2(0.78, 0.31), aa);
          color *= 1.0 - 0.12 * area(f, vec2(0.25, 0.05), vec2(0.75, 0.27), vec2(0.05, 0.12)) * valueNoise(p * vec2(30.0, 1.0));
          warm = h2 > lit ? area(f, vec2(0.28, 0.35), vec2(0.72, 0.73), aa) : 0.0;
          average = mix(wall, vec3(0.2), 0.16);
        }
      } else if (style == 2.0) {
        if (ground) {
          float opening = area(f, vec2(0.05, 0.0), vec2(0.95, 0.7), aa);
          if (entrance == 1.0 || (entrance != 2.0 && h < 0.3)) {
            // Closed roller door.
            float slat = abs(fract(f.y * 26.0) - 0.5) * 2.0;
            color = mix(color, vec3(0.42, 0.43, 0.44) * (0.75 + 0.25 * slat * near + 0.12 * (1.0 - near)), opening);
          } else {
            vec3 inside = mix(vec3(0.05, 0.04, 0.035), vec3(0.3, 0.2, 0.1), f.y * 0.9 + 0.3 * h2);
            // Shelves with goods in the lower part, only a suggestion.
            vec2 item = floor(vec2(f.x * 14.0, f.y * 13.0));
            float pick = hash2(item + cell * 13.0 + seed);
            vec3 goods = (0.5 + 0.5 * cos(6.283 * (pick + vec3(0.0, 0.33, 0.67)))) * vec3(0.5, 0.4, 0.3);
            float shelf = step(0.25, fract(f.y * 13.0)) * step(0.3, pick) * step(f.y, 0.42);
            inside = mix(inside, goods * 0.7, shelf * 0.4);
            color = mix(color, inside, opening);
            color = mix(color, vec3(0.6), area(f, vec2(0.485, 0.0), vec2(0.515, 0.7), aa));
            warm = opening * mix(0.2, h2 > 0.35 ? 0.85 : 0.0, night);
          }
          average = mix(wall, vec3(0.18, 0.15, 0.12), 0.6);
        } else {
          color = mix(color, vec3(0.72, 0.7, 0.64), area(f, vec2(0.14, 0.27), vec2(0.86, 0.79), aa));
          color = mix(color, glass, area(f, vec2(0.17, 0.31), vec2(0.83, 0.75), aa));
          color = mix(color, vec3(0.72, 0.7, 0.64), area(f, vec2(0.49, 0.31), vec2(0.51, 0.75), aa));
          color *= 1.0 - 0.5 * area(f, vec2(0.17, 0.7), vec2(0.83, 0.75), aa) - 0.28 * area(f, vec2(0.13, 0.23), vec2(0.87, 0.27), aa);
          average = mix(wall, vec3(0.2), 0.28);
          warm = night * (h2 > lit ? area(f, vec2(0.17, 0.31), vec2(0.83, 0.75), aa) : 0.0);
        }
      } else if (style == 3.0) {
        color = mix(color, wall * 0.78, area(f, vec2(0.0, 0.0), vec2(1.0, 0.05), aa));
        float window = area(f, vec2(0.2, 0.3), vec2(0.8, 0.78), aa);
        color = mix(color, vec3(0.7, 0.68, 0.63), area(f, vec2(0.17, 0.27), vec2(0.83, 0.81), aa));
        color = mix(color, h > 0.7 ? vec3(0.62, 0.6, 0.55) * (0.6 + 0.4 * f.y) : glass, window);
        color *= 1.0 - 0.45 * area(f, vec2(0.2, 0.73), vec2(0.8, 0.78), aa) - 0.25 * area(f, vec2(0.16, 0.23), vec2(0.84, 0.27), aa);
        warm = h2 > lit ? window : 0.0;
        average = mix(wall, vec3(0.18), 0.27);
      } else if (style == 4.0) {
        float band = area(f, vec2(0.0, 0.26), vec2(1.0, 0.86), aa);
        vec3 tint = mix(vec3(0.06, 0.11, 0.15), vec3(0.32, 0.42, 0.48), 0.25 + 0.5 * f.y + 0.25 * h);
        color = mix(color, tint, band);
        color = mix(color, wall * 0.7, area(f, vec2(0.0, 0.26), vec2(0.05, 0.86), aa));
        average = mix(wall, vec3(0.16, 0.22, 0.26), 0.55);
        warm = night * band * step(0.72, h2) * 0.7;
      } else if (style == 5.0) {
        vec2 q = vec2((f.x - 0.5) * 1.0, f.y);
        float body = area(f, vec2(0.36, 0.22), vec2(0.64, 0.62), aa);
        float arch = 1.0 - smoothstep(0.135, 0.145 + aa.x, length((q - vec2(0.0, 0.62)) * vec2(1.0, 0.7)));
        color = mix(color, vec3(0.08, 0.1, 0.16), max(body, arch));
        average = mix(wall, vec3(0.1), 0.15);
        warm = night * max(body, arch) * 0.55;
      }
      diffuseColor.rgb = mix(average, color, near);
      totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * (warm * near * mix(0.32, 0.8, night) + night * (1.0 - near) * 0.05);
    }
  }`,
);

litAtNight(buildingMaterial, 'building', BULB_GLOW);

/** Painted lines and mosaics lie on the ground, slightly above it. */
export const markingMaterial = new MeshLambertMaterial({
  vertexColors: true,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -4,
});

export const groundMaterial = new MeshLambertMaterial({ vertexColors: true });
for (const material of [groundMaterial, markingMaterial]) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wetness);
    paintGround(shader);
  };
  litAtNight(material, 'ground');
}

/** Colours of the geometry, with leaves, bark and wear. */
const weather: Patch = (shader) => {
  shader.uniforms['noiseMap'] = noiseMap;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vPlace;\n${NOISE}`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = weathered(diffuseColor.rgb, vPlace);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`);
};

export const plainMaterial = new MeshLambertMaterial({ vertexColors: true });
plainMaterial.onBeforeCompile = weather;
litAtNight(plainMaterial, 'plain');

/** For repeated objects. White parts of the geometry take the colour of the instance. */
export const instanceMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
instanceMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <color_vertex>',
    '#include <color_vertex>\nif (color.r < 0.99) vColor.rgb = color.rgb;',
  );
  weather(shader);
};
litAtNight(instanceMaterial, 'instance', BULB_GLOW);
