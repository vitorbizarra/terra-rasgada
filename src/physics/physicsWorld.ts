import RAPIER from '@dimforge/rapier3d-compat';
import { areaEdges, insideArea } from '../../shared/area.ts';
import type { AreaRing } from '../../shared/area.ts';
import type { PropKind, Tile } from '../../shared/mapFormat.ts';
import { Terrain } from '../../shared/terrain.ts';
import type { TerrainGrid } from '../../shared/terrain.ts';
import { FIXED_STEP } from '../core/loop.ts';
import { landmarkModel } from '../landmarks/models.ts';
import { corners, placer } from '../landmarks/placement.ts';
import { convexParts } from '../world/polygon.ts';
import { bankEdges } from '../world/river.ts';

/** Collision layers. */
const SOLID = 1;
const POST = 2;
const BARRIER = 4;
const PLAYER = 8;
const CAR = 16;

const groups = (member: number, collidesWith: number): number => ((member << 16) | collidesWith) >>> 0;

export const GROUPS = {
  player: groups(PLAYER, SOLID | POST | BARRIER | CAR),
  car: groups(CAR, SOLID | POST | BARRIER | PLAYER),
  wheels: groups(CAR, SOLID),
  /** The camera ignores trunks, poles and the invisible part of the barrier. */
  camera: groups(0xffff, SOLID),
};

const FOUNDATION = 1;
/** Radius of the props that are thin and upright. */
const POSTS: Partial<Record<PropKind, number>> = {
  tree: 0.24, ipeYellow: 0.2, ipePink: 0.2, palm: 0.22, sibipiruna: 0.3, pole: 0.16, transformerPole: 0.18, lamp: 0.1, twinLamp: 0.1,
  trafficLight: 0.1, signPost: 0.04, phoneBooth: 0.16, bin: 0.28,
};
const POST_HALF_HEIGHT = 1.5;
const SIGN_POST_RADIUS = 0.06;
/** Half sizes. */
const BENCH = { x: 0.8, y: 0.25, z: 0.25 };
const BARRIER_THICKNESS = 8;
const BARRIER_HEIGHT = 160;
const BARRIER_PIECE = 50;
/** Along the river, from below the ground up to where nobody can jump over it. */
const BANK_WALL = { bottom: 2, top: 8, halfThickness: 0.15 };

/** Rapier world with everything that does not move. */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly area: AreaRing;
  readonly terrain: Terrain;

  static async create(area: AreaRing, terrain: TerrainGrid): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(area, new Terrain(terrain));
  }

  private constructor(area: AreaRing, terrain: Terrain) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_STEP;
    this.area = area;
    this.terrain = terrain;

    // Rapier loses precision on very large boxes: the player sinks into a floor of 1 km.
    // A height field does not. It wants the heights column by column.
    const { cols, rows, step, heights } = terrain.grid;
    const columns = new Float32Array(cols * rows);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) columns[i * rows + j] = heights[j * cols + i]!;
    }
    const size = { x: (cols - 1) * step, y: 1, z: (rows - 1) * step };
    this.world.createCollider(
      RAPIER.ColliderDesc.heightfield(rows - 1, cols - 1, columns, size)
        .setTranslation(terrain.grid.minX + size.x / 2, 0, terrain.grid.minZ + size.z / 2)
        .setFriction(0.8)
        .setCollisionGroups(groups(SOLID, 0xffff)),
    );

    const t = BARRIER_THICKNESS / 2;
    for (const { a, b, length, out } of areaEdges(area)) {
      const turn = Math.atan2(b[0] - a[0], b[1] - a[1]) / 2;
      const pieces = Math.ceil(length / BARRIER_PIECE);
      for (let i = 0; i < pieces; i++) {
        const s = (i + 0.5) / pieces;
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(t, BARRIER_HEIGHT / 2, length / pieces / 2)
            .setTranslation(a[0] + (b[0] - a[0]) * s + out[0] * t, 0, a[1] + (b[1] - a[1]) * s + out[1] * t)
            .setRotation({ x: 0, y: Math.sin(turn), z: 0, w: Math.cos(turn) })
            .setFriction(0)
            .setCollisionGroups(groups(BARRIER, 0xffff)),
        );
      }
    }
  }

  /**
   * Buildings become solid convex pieces. A triangle mesh would be hollow, and
   * anything that got inside a building would stay there.
   */
  addTile(tile: Tile): void {
    const solid = new ShapeGroup();
    for (const b of tile.buildings) {
      for (const ring of convexParts(b)) {
        const points = new Float32Array(ring.length * 6);
        ring.forEach((p, i) => {
          const bottom = b.base > 0 ? b.level + b.base : Math.min(b.level, p[1]) - FOUNDATION;
          points.set([p[0], bottom, p[2], p[0], b.level + b.height, p[2]], i * 6);
        });
        solid.addHull(points);
      }
    }
    const props = new ShapeGroup();
    for (const l of tile.landmarks) {
      for (const part of landmarkModel(l.kind).parts) {
        if (!part.solid) continue;
        const points = new Float32Array(corners(part).flatMap(placer(l, part.turn)));
        (part.solid === 'wall' ? solid : props).addHull(points);
      }
    }
    solid.addTo(this.world, SOLID);
    const banks = new ShapeGroup();
    for (const { a, b } of bankEdges(tile)) {
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const { bottom, top, halfThickness } = BANK_WALL;
      const y = (a[1] + b[1]) / 2 + (top - bottom) / 2;
      const shape = new RAPIER.Cuboid(halfThickness, (top + bottom) / 2, length / 2 + halfThickness);
      banks.add(shape, (a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2, Math.atan2(b[0] - a[0], b[2] - a[2]));
    }
    banks.addTo(this.world, BARRIER);

    const post = (x: number, y: number, z: number, radius: number): void =>
      props.add(new RAPIER.Cylinder(POST_HALF_HEIGHT, radius), x, y + POST_HALF_HEIGHT - 0.3, z);
    for (const [kind, radius] of Object.entries(POSTS) as [PropKind, number][]) {
      for (const [x, y, z, , scale] of tile.props[kind]) post(x, y, z, radius * scale);
    }
    for (const s of tile.signs) post(...s.position, SIGN_POST_RADIUS);
    for (const [x, y, z, heading] of tile.props.bench) {
      props.add(new RAPIER.Cuboid(BENCH.x, BENCH.y, BENCH.z), x, y + BENCH.y, z, heading);
    }
    props.addTo(this.world, POST);
  }

  /** Something that is only there at times. Starts away. The camera does not go through a `roof`. */
  addStall(x: number, y: number, z: number, heading: number, half: { x: number; y: number; z: number }, roof = false): RAPIER.Collider {
    const collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(x, y + half.y, z).setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }).setCollisionGroups(groups(roof ? SOLID : POST, 0xffff)));
    collider.setEnabled(false);
    return collider;
  }

  isInside(x: number, z: number, margin: number): boolean {
    return insideArea(this.area, x, z, margin);
  }
}

/** Many shapes in a single collider: thousands of separate colliders slow down every step. */
class ShapeGroup {
  private readonly shapes: RAPIER.Shape[] = [];
  private readonly positions: RAPIER.Vector3[] = [];
  private readonly rotations: RAPIER.Rotation[] = [];

  add(shape: RAPIER.Shape, x: number, y: number, z: number, heading = 0): void {
    this.shapes.push(shape);
    this.positions.push({ x, y, z });
    this.rotations.push({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) });
  }

  /** The points stay relative to the first one, to keep their precision. */
  addHull(points: Float32Array): void {
    const [x, y, z] = points as unknown as [number, number, number];
    const local = points.map((v, i) => v - [x, y, z][i % 3]!);
    if (!RAPIER.ColliderDesc.convexHull(local)) return;
    this.add(new RAPIER.ConvexPolyhedron(local, null), x, y, z);
  }

  addTo(world: RAPIER.World, layer: number): void {
    if (!this.shapes.length) return;
    world.createCollider(
      RAPIER.ColliderDesc.compound(this.shapes, this.positions, this.rotations)
        .setFriction(0.2)
        .setCollisionGroups(groups(layer, 0xffff)),
    );
  }
}
