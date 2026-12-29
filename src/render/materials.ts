import { DoubleSide, MeshLambertMaterial } from 'three';

type Patch = (shader: { vertexShader: string; fragmentShader: string }) => void;

/** Passes a vec4 attribute to the fragment shader and runs code after the vertex colour. */
const paintWith = (attribute: string, helpers: string, code: string): Patch => (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec4 ${attribute};\nvarying vec4 vExtra;\nvarying vec3 vPlace;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvExtra = ${attribute};\nvPlace = position;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec4 vExtra;\nvarying vec3 vPlace;\n${NOISE}\n${helpers}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${code}`);
};

const NOISE = `
  float hash2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
  }`;

/**
 * First component of the attribute of the ground: which pattern to draw. The
 * mosaics also use the others: position along and across, and half of the width.
 */
export const GROUND_PATTERN = { road: 1, sidewalk: 2, plaza: 3, water: 4, green: 5, earth: 6, promenade: 7, mosaicWalk: 8, rosette: 9, squareTiles: 10, loops: 11, river: 12 } as const;

const paintGround = paintWith(
  'ground',
  `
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
      shade = 0.9 + 0.14 * wide + 0.07 * valueNoise(p * 1.7);
    } else if (kind == 2.0) {
      shade = 0.95 + 0.08 * hash2(floor(p / 0.9)) - 0.16 * lines(p / 0.9, 0.018);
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
      shade = 0.82 + 0.25 * valueNoise(p * 0.35) + 0.12 * valueNoise(p * 2.3);
      // The red earth shows where the grass is worn.
      float bare = valueNoise(p * 0.13 + 3.0) * 0.75 + valueNoise(p * 0.7) * 0.25;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.14, 0.06), smoothstep(0.55, 0.68, bare) * 0.6);
    } else if (kind == 6.0) {
      shade = 0.86 + 0.2 * wide + 0.08 * valueNoise(p * 1.3);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.24, 0.07), smoothstep(0.55, 0.8, valueNoise(p * 0.16 + 7.0)) * 0.55);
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
      shade = 0.93 + 0.1 * wide + 0.2 * (hash2(floor(p * 13.0)) - 0.5) * (1.0 - smoothstep(0.3, 1.0, stone));
    }
    diffuseColor.rgb *= shade;
  }`,
);

/**
 * Third component of the attribute of the buildings: what is drawn on the face.
 * The first two count bays and floors, or metres on the roof; the fourth is a seed.
 */
export const FACADE = { plain: 0, house: 1, shop: 2, apartments: 3, office: 4, church: 5, tiles: 6, side: 7, floor: 8 } as const;

/** Doors and windows are drawn in the shader, so that they cost no geometry. */
export const buildingMaterial = new MeshLambertMaterial({ vertexColors: true });
buildingMaterial.customProgramCacheKey = () => 'building';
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
      diffuseColor.rgb *= 1.0 - detail * (0.2 * smoothstep(0.6, 1.0, row) + 0.12 * column) + 0.06 * hash2(floor(p * vec2(3.2, 2.6)));
    } else if (style > 0.0 && p.y >= 0.0) {
      vec2 cell = floor(p);
      vec2 f = fract(p);
      float h = hash2(cell + seed);
      float h2 = hash2(cell * 1.7 + seed + 9.0);
      vec3 glass = mix(vec3(0.05, 0.075, 0.1), vec3(0.2, 0.27, 0.33), f.y * 0.8 + 0.2 * h);
      float warm = 0.0;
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
          warm = h2 > 0.86 ? area(f, vec2(0.28, 0.35), vec2(0.72, 0.73), aa) : 0.0;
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
            warm = opening * 0.2;
          }
          average = mix(wall, vec3(0.18, 0.15, 0.12), 0.6);
        } else {
          color = mix(color, vec3(0.72, 0.7, 0.64), area(f, vec2(0.14, 0.27), vec2(0.86, 0.79), aa));
          color = mix(color, glass, area(f, vec2(0.17, 0.31), vec2(0.83, 0.75), aa));
          color = mix(color, vec3(0.72, 0.7, 0.64), area(f, vec2(0.49, 0.31), vec2(0.51, 0.75), aa));
          average = mix(wall, vec3(0.2), 0.28);
        }
      } else if (style == 3.0) {
        color = mix(color, wall * 0.78, area(f, vec2(0.0, 0.0), vec2(1.0, 0.05), aa));
        float window = area(f, vec2(0.2, 0.3), vec2(0.8, 0.78), aa);
        color = mix(color, vec3(0.7, 0.68, 0.63), area(f, vec2(0.17, 0.27), vec2(0.83, 0.81), aa));
        color = mix(color, h > 0.7 ? vec3(0.62, 0.6, 0.55) * (0.6 + 0.4 * f.y) : glass, window);
        warm = h2 > 0.88 ? window : 0.0;
        average = mix(wall, vec3(0.18), 0.27);
      } else if (style == 4.0) {
        float band = area(f, vec2(0.0, 0.26), vec2(1.0, 0.86), aa);
        vec3 tint = mix(vec3(0.06, 0.11, 0.15), vec3(0.32, 0.42, 0.48), 0.25 + 0.5 * f.y + 0.25 * h);
        color = mix(color, tint, band);
        color = mix(color, wall * 0.7, area(f, vec2(0.0, 0.26), vec2(0.05, 0.86), aa));
        average = mix(wall, vec3(0.16, 0.22, 0.26), 0.55);
      } else if (style == 5.0) {
        vec2 q = vec2((f.x - 0.5) * 1.0, f.y);
        float body = area(f, vec2(0.36, 0.22), vec2(0.64, 0.62), aa);
        float arch = 1.0 - smoothstep(0.135, 0.145 + aa.x, length((q - vec2(0.0, 0.62)) * vec2(1.0, 0.7)));
        color = mix(color, vec3(0.08, 0.1, 0.16), max(body, arch));
        average = mix(wall, vec3(0.1), 0.15);
      }
      diffuseColor.rgb = mix(average, color, near);
      totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * warm * near * 0.32;
    }
  }`,
);

/** Painted lines and mosaics lie on the ground, slightly above it. */
export const markingMaterial = new MeshLambertMaterial({
  vertexColors: true,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -4,
});

export const groundMaterial = new MeshLambertMaterial({ vertexColors: true });
for (const material of [groundMaterial, markingMaterial]) {
  // Three.js tells programs apart by the source of onBeforeCompile, which is the same for both patches.
  material.customProgramCacheKey = () => 'ground';
  material.onBeforeCompile = paintGround;
}

export const plainMaterial = new MeshLambertMaterial({ vertexColors: true });

/** For repeated objects. White parts of the geometry take the colour of the instance. */
export const instanceMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
instanceMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <color_vertex>',
    '#include <color_vertex>\nif (color.r < 0.99) vColor.rgb = color.rgb;',
  );
};
