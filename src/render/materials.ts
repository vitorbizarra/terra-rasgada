import { MeshLambertMaterial } from 'three';

export const groundMaterial = new MeshLambertMaterial({ vertexColors: true });

/** Windows are drawn in the shader, so that they cost no geometry. */
export const buildingMaterial = new MeshLambertMaterial({ vertexColors: true });
buildingMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 window;\nvarying vec2 vWindow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWindow = window;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vWindow;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 cell = fract(vWindow);
        vec2 aa = fwidth(vWindow) + 1e-4;
        vec2 low = smoothstep(vec2(0.3, 0.34) - aa, vec2(0.3, 0.34) + aa, cell);
        vec2 high = 1.0 - smoothstep(vec2(0.7, 0.76) - aa, vec2(0.7, 0.76) + aa, cell);
        float glass = low.x * low.y * high.x * high.y;
        float near = 1.0 - smoothstep(0.35, 0.8, max(aa.x, aa.y));
        glass = mix(0.17, glass, near) * step(0.0, vWindow.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.15, 0.19), glass * 0.75);
      }`,
    );
};
