import RAPIER from '@dimforge/rapier3d-compat';
import type { Bounds, Tile } from '../../shared/mapFormat.ts';
import { FIXED_STEP } from '../core/loop.ts';
import { convexParts } from '../world/polygon.ts';
import type { Tree } from '../world/trees.ts';

/** Collision layers. */
const SOLID = 1;
const TREE = 2;
const BARRIER = 4;
const PLAYER = 8;
const CAR = 16;

const groups = (member: number, collidesWith: number): number => ((member << 16) | collidesWith) >>> 0;

export const GROUPS = {
  player: groups(PLAYER, SOLID | TREE | BARRIER | CAR),
  car: groups(CAR, SOLID | TREE | BARRIER | PLAYER),
  wheels: groups(CAR, SOLID),
  /** The camera ignores thin trunks and the invisible part of the barrier. */
  camera: groups(0xffff, SOLID),
};

const GROUND_CELL = 50;
const FOUNDATION = 1;
const TRUNK = { radius: 0.22, halfHeight: 1.5 };
const BARRIER_THICKNESS = 8;
const BARRIER_HEIGHT = 60;
const BARRIER_PIECE = 50;

/** Rapier world with everything that does not move. */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly bounds: Bounds;

  static async create(bounds: Bounds): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(bounds);
  }

  private constructor(bounds: Bounds) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_STEP;
    this.bounds = bounds;

    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    const hx = (bounds.maxX - bounds.minX) / 2;
    const hz = (bounds.maxZ - bounds.minZ) / 2;
    // Rapier loses precision on very large boxes: the player sinks into a floor of 1 km.
    // A height field does not, and it is also ready for relief.
    const cols = Math.ceil((2 * hx) / GROUND_CELL) + 2;
    const rows = Math.ceil((2 * hz) / GROUND_CELL) + 2;
    const size = { x: cols * GROUND_CELL, y: 1, z: rows * GROUND_CELL };
    this.world.createCollider(
      RAPIER.ColliderDesc.heightfield(rows, cols, new Float32Array((rows + 1) * (cols + 1)), size)
        .setTranslation(cx, 0, cz)
        .setFriction(0.8)
        .setCollisionGroups(groups(SOLID, 0xffff)),
    );

    const t = BARRIER_THICKNESS / 2;
    const wall = (x: number, z: number, halfX: number, halfZ: number): void => {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(halfX, BARRIER_HEIGHT / 2, halfZ)
          .setTranslation(x, BARRIER_HEIGHT / 2 - 1, z)
          .setFriction(0)
          .setCollisionGroups(groups(BARRIER, 0xffff)),
      );
    };
    const half = BARRIER_PIECE / 2;
    for (let x = bounds.minX + half; x < bounds.maxX + half; x += BARRIER_PIECE) {
      wall(x, bounds.minZ - t, half, t);
      wall(x, bounds.maxZ + t, half, t);
    }
    for (let z = bounds.minZ + half; z < bounds.maxZ + half; z += BARRIER_PIECE) {
      wall(bounds.minX - t, z, t, half);
      wall(bounds.maxX + t, z, t, half);
    }
  }

  /**
   * Buildings become solid convex pieces. A triangle mesh would be hollow, and
   * anything that got inside a building would stay there.
   */
  addTile(tile: Tile, trees: Tree[]): void {
    for (const b of tile.buildings) {
      for (const ring of convexParts(b)) {
        const points = new Float32Array(ring.length * 6);
        ring.forEach((p, i) => {
          const bottom = b.base > 0 ? b.base : -FOUNDATION;
          points.set([p[0], p[1] + bottom, p[2], p[0], p[1] + b.height, p[2]], i * 6);
        });
        const desc = RAPIER.ColliderDesc.convexHull(points);
        if (!desc) continue;
        this.world.createCollider(desc.setFriction(0.2).setCollisionGroups(groups(SOLID, 0xffff)));
      }
    }
    for (const t of trees) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(TRUNK.halfHeight, TRUNK.radius * t.scale)
          .setTranslation(t.x, t.y + TRUNK.halfHeight, t.z)
          .setFriction(0.2)
          .setCollisionGroups(groups(TREE, 0xffff)),
      );
    }
  }

  isInside(x: number, z: number, margin: number): boolean {
    const b = this.bounds;
    return x > b.minX + margin && x < b.maxX - margin && z > b.minZ + margin && z < b.maxZ - margin;
  }
}
