import { Color, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial, Object3D } from 'three';
import type { Tree } from '../world/trees.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import { FOLIAGE, TRUNK } from './palette.ts';

const material = new MeshLambertMaterial({ vertexColors: true });
material.onBeforeCompile = (shader) => {
  // The colour of the instance is only for the crown, which is white in the geometry.
  shader.vertexShader = shader.vertexShader.replace(
    '#include <color_vertex>',
    '#include <color_vertex>\nif (color.r < 0.99) vColor.rgb = color.rgb;',
  );
};

/** Trunk and crown in one geometry. The crown is white and takes the colour of the instance. */
function createTreeGeometry() {
  const g = new GeometryBuilder();
  const sides = 5;
  for (let i = 0; i < sides; i++) {
    const a = (-i / sides) * Math.PI * 2;
    const b = (-(i + 1) / sides) * Math.PI * 2;
    const r = 0.2;
    g.face(
      [
        [Math.cos(a) * r, 0, Math.sin(a) * r],
        [Math.cos(b) * r, 0, Math.sin(b) * r],
        [Math.cos(b) * r, 2.6, Math.sin(b) * r],
        [Math.cos(a) * r, 2.6, Math.sin(a) * r],
      ],
      TRUNK,
    );
  }
  const white = new Color(1, 1, 1);
  const crown = (radius: number, x: number, y: number, z: number): void => {
    const p = new IcosahedronGeometry(radius, 0).getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const at = (k: number): [number, number, number] => [p.getX(k) + x, p.getY(k) * 0.85 + y, p.getZ(k) + z];
      g.face([at(i), at(i + 1), at(i + 2)], white);
    }
  };
  crown(1.9, 0, 4, 0);
  crown(1.3, 1.1, 3.4, 0.7);
  return g.build();
}

const geometry = createTreeGeometry();

export function createTrees(trees: Tree[]): InstancedMesh | null {
  if (!trees.length) return null;
  const mesh = new InstancedMesh(geometry, material, trees.length);
  const dummy = new Object3D();
  trees.forEach((t, i) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.y = t.variation * Math.PI * 2;
    dummy.scale.set(t.scale, t.scale * (0.9 + t.variation * 0.3), t.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, FOLIAGE[Math.floor(t.variation * FOLIAGE.length)]!);
  });
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}
