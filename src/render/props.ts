import { BatchedMesh, BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments, Object3D } from 'three';
import { PROP_KINDS } from '../../shared/mapFormat.ts';
import type { PropKind, Tile } from '../../shared/mapFormat.ts';
import { VIEW } from '../config/tuning.ts';
import { instanceMaterial } from './materials.ts';
import { CAR_PAINTS, FOLIAGE, IPE_PINK, IPE_YELLOW, KERB } from './palette.ts';
import { PARKED_BODIES, createParkedCar } from './carModel.ts';
import { FAR_MODELS, PROP_MODELS } from './propModels.ts';
import { KERB_HEIGHT } from './groundGeometry.ts';

const COLORS: Partial<Record<PropKind, Color[]>> = {
  tree: FOLIAGE, sibipiruna: FOLIAGE, ipeYellow: IPE_YELLOW, ipePink: IPE_PINK, parkedCar: CAR_PAINTS,
};

/** Each frame looks at this share of the objects. */
const SLICES = 20;

/** Every repeated object of the map in a single batch: one draw call, with culling for each object. */
export class Props {
  readonly mesh: BatchedMesh;
  private readonly near: number[] = [];
  /** -1 hides the object. */
  private readonly far: number[] = [];
  private readonly x: Float32Array;
  private readonly z: Float32Array;
  private readonly isFar: Uint8Array;
  private slice = 0;

  constructor(tiles: Tile[]) {
    const near = PROP_KINDS.map((kind) => PROP_MODELS[kind]());
    const far = PROP_KINDS.map((kind) => FAR_MODELS[kind]?.() ?? null);
    const parked = PARKED_BODIES.map(createParkedCar);
    const models = [...near, ...parked, ...far.filter((m) => m !== null)];
    const count = tiles.reduce((n, t) => n + PROP_KINDS.reduce((m, k) => m + t.props[k].length, 0), 0);
    const vertices = models.reduce((n, m) => n + m.getAttribute('position').count, 0);
    const indices = models.reduce((n, m) => n + m.index!.count, 0);
    this.x = new Float32Array(count);
    this.z = new Float32Array(count);
    this.isFar = new Uint8Array(count);
    const mesh = (this.mesh = new BatchedMesh(Math.max(1, count), vertices, indices, instanceMaterial));
    // Sorting costs more than it saves: the objects are small and opaque.
    mesh.sortObjects = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const dummy = new Object3D();
    PROP_KINDS.forEach((kind, k) => {
      const variants = (kind === 'parkedCar' ? parked : [near[k]!]).map((m) => mesh.addGeometry(m));
      const simple = far[k] ? mesh.addGeometry(far[k]) : -1;
      const colors = COLORS[kind] ?? [KERB];
      for (const [x, y, z, heading, scale] of tiles.flatMap((t) => t.props[kind])) {
        const geometry = variants[Math.floor(Math.abs(x * 3.7 + z * 5.3)) % variants.length]!;
        const id = mesh.addInstance(geometry);
        this.near[id] = geometry;
        this.far[id] = simple;
        this.x[id] = x;
        this.z[id] = z;
        dummy.position.set(x, kind === 'parkedCar' || kind === 'manhole' ? y - KERB_HEIGHT : y, z);
        dummy.rotation.y = heading;
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(id, dummy.matrix);
        mesh.setColorAt(id, colors[Math.floor(Math.abs(x * 7.3 + z * 3.1)) % colors.length]!);
      }
    });
    mesh.computeBoundingSphere();
  }

  /** Swaps models according to the distance from the camera, a few objects at a time. */
  update(x: number, z: number): void {
    for (let id = this.slice; id < this.x.length; id += SLICES) {
      const distance = Math.hypot(this.x[id]! - x, this.z[id]! - z);
      // The margin keeps objects at the limit from flickering between models.
      const far = distance > VIEW.propDetailDistance + (this.isFar[id] ? -8 : 8) ? 1 : 0;
      if (far === this.isFar[id]) continue;
      this.isFar[id] = far;
      const model = far ? this.far[id]! : this.near[id]!;
      this.mesh.setVisibleAt(id, model >= 0);
      if (model >= 0) this.mesh.setGeometryIdAt(id, model);
    }
    this.slice = (this.slice + 1) % SLICES;
  }
}

const WIRE_PIECES = 6;
const WIRE_SAG = 0.7;

/** Power lines on the cross-arms, and the bundle of telephone and internet cables below them: [side, drop, sag]. */
const CABLES = [[-0.8, 0, 1], [0, 0, 1], [0.8, 0, 1], [0.12, 1.5, 1.3], [0.16, 1.65, 1.7], [0.1, 1.8, 1.45], [0.18, 1.95, 2.1]] as const;

export function createWires(tiles: Tile[]): LineSegments {
  const points: number[] = [];
  for (const [a, b] of tiles.flatMap((t) => t.wires)) {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const sx = -(b[2] - a[2]) / length;
    const sz = (b[0] - a[0]) / length;
    for (const [side, drop, slack] of CABLES) {
      const at = (i: number): void => {
        const t = i / WIRE_PIECES;
        const sag = drop + 4 * WIRE_SAG * slack * t * (1 - t);
        points.push(a[0] + (b[0] - a[0]) * t + sx * side, a[1] + (b[1] - a[1]) * t - sag + 0.2, a[2] + (b[2] - a[2]) * t + sz * side);
      };
      for (let i = 0; i < WIRE_PIECES; i++) {
        at(i);
        at(i + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  return new LineSegments(g, new LineBasicMaterial({ color: 0x2c2a2b }));
}
