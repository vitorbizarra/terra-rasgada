import { Color, DoubleSide, InstancedMesh, MeshLambertMaterial, Object3D, PlaneGeometry } from 'three';
import type { Scene } from 'three';

const COUNT = 170;
const SPACE = { x: 6, y: 4.5 };
const COLORS = [0xe8453c, 0xf5bd2a, 0x2f9fb0, 0x5fae45, 0xd9619a, 0xf6f1e2, 0x7a4fb0];

/** Paper in the air around the bloco. */
export class Confetti {
  private readonly mesh: InstancedMesh;
  private readonly seeds: readonly (readonly [number, number, number, number])[];
  private readonly one = new Object3D();

  constructor(scene: Scene) {
    this.mesh = new InstancedMesh(new PlaneGeometry(0.055, 0.04), new MeshLambertMaterial({ side: DoubleSide }), COUNT);
    this.seeds = Array.from({ length: COUNT }, () => [Math.random(), Math.random(), Math.random(), Math.random()] as const);
    const color = new Color();
    this.seeds.forEach((_, i) => this.mesh.setColorAt(i, color.setHex(COLORS[i % COLORS.length]!)));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** `time` is in seconds. Null when there is no bloco nearby. */
  update(time: number, at: { x: number; y: number; z: number } | null): void {
    this.mesh.visible = at !== null;
    if (!at) return;
    const { one } = this, t = time % 10_000;
    this.seeds.forEach(([a, b, c, d], i) => {
      const fall = (b + (t * (0.55 + 0.35 * d)) / SPACE.y) % 1, turn = t * (2 + 3 * c) + a * 6, r = Math.sqrt(c) * SPACE.x;
      one.position.set(at.x + Math.cos(a * 6.283) * r + 0.25 * Math.sin(turn * 0.6), at.y + SPACE.y * (1 - fall), at.z + Math.sin(a * 6.283) * r + 0.25 * Math.cos(turn * 0.5));
      one.rotation.set(turn, turn * 0.7, a * 6);
      one.updateMatrix();
      this.mesh.setMatrixAt(i, one.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
