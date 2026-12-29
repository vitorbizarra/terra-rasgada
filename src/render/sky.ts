import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import type { Vector3 } from 'three';
import { SKY } from './palette.ts';

export function createSky(sunDirection: Vector3): Mesh {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: SKY.top },
      horizon: { value: SKY.horizon },
      sun: { value: SKY.sun },
      cloud: { value: SKY.cloud },
      direction: { value: sunDirection },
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
        float glow = max(0.0, dot(d, direction));
        color += sun * (pow(glow, 8.0) * 0.16 + smoothstep(0.9985, 0.9992, glow));
        if (d.y > 0.02) {
          vec2 p = d.xz / (d.y + 0.12) * vec2(1.3, 2.1);
          float n = noise(p) * 0.55 + noise(p * 2.3 + 4.0) * 0.28 + noise(p * 5.1 + 9.0) * 0.17;
          float cover = smoothstep(0.52, 0.78, n) * smoothstep(0.02, 0.16, d.y);
          color = mix(color, cloud * (0.86 + 0.2 * n) + sun * 0.12 * glow, cover * 0.8);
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
