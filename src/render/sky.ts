import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { wetness } from './rain.ts';
import type { Daylight } from './daylight.ts';

/** It follows the light, which changes with the hour. */
export function createSky(light: Daylight): Mesh {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: light.top },
      horizon: { value: light.horizon },
      sun: { value: light.glow },
      cloud: { value: light.cloud },
      direction: { value: light.sun },
      moon: { value: light.moon },
      stars: { value: 0 },
      rain: wetness.rain,
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // At the far plane, so that it is only drawn where nothing covers it.
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 sun;
      uniform vec3 cloud;
      uniform vec3 direction;
      uniform vec3 moon;
      uniform float stars;
      uniform float rain;
      varying vec3 vDirection;
      float hash2(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDirection);
        vec3 color = mix(horizon, top, smoothstep(0.02, 0.5, d.y));
        if (stars > 0.0 && d.y > 0.0) {
          // One at most in each cell of three projections, which hides where they meet.
          vec3 a = abs(d);
          vec2 q = (a.y > max(a.x, a.z) ? d.xz / a.y : a.x > a.z ? d.zy / a.x + 7.0 : d.xy / a.z + 13.0) * 46.0;
          float chance = hash2(floor(q));
          vec2 place = 0.25 + 0.5 * vec2(fract(chance * 57.0), fract(chance * 131.0));
          float size = 0.05 + 0.07 * fract(chance * 311.0);
          color += vec3(0.8, 0.86, 1.0) * step(0.86, chance) * (1.0 - smoothstep(size * 0.4, size, length(fract(q) - place))) * smoothstep(0.02, 0.3, d.y) * stars;
          float disc = dot(d, normalize(moon));
          vec3 spots = vec3(0.86, 0.9, 1.0) * (0.82 + 0.18 * noise(d.xy * 90.0));
          color = mix(color, spots, smoothstep(0.99955, 0.99965, disc) * stars);
          color += vec3(0.3, 0.36, 0.55) * pow(max(0.0, disc), 220.0) * 0.5 * stars;
        }
        float glow = max(0.0, dot(d, direction));
        color += sun * (pow(glow, 8.0) * 0.16 + smoothstep(0.9985, 0.9992, glow)) * (1.0 - min(1.0, rain * 1.6));
        if (d.y > 0.02) {
          vec2 p = d.xz / (d.y + 0.12) * vec2(1.3, 2.1);
          float n = noise(p) * 0.55 + noise(p * 2.3 + 4.0) * 0.28 + noise(p * 5.1 + 9.0) * 0.17;
          float cover = smoothstep(mix(0.52, 0.1, min(1.0, rain * 1.4)), mix(0.78, 0.5, min(1.0, rain * 1.4)), n) * smoothstep(0.02, 0.16, d.y);
          color = mix(color, cloud * (0.86 + 0.2 * n) + sun * 0.12 * glow, cover * mix(0.8, 0.94, rain));
        }
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new Mesh(new SphereGeometry(100, 24, 16), material);
  sky.frustumCulled = false;
  // After everything opaque.
  sky.renderOrder = 10;
  return sky;
}
