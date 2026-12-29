import RAPIER from '@dimforge/rapier3d-compat';
import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments } from 'three';
import type { Scene } from 'three';

const material = new LineBasicMaterial({ vertexColors: true });

/** Draws the outlines of the colliders, for ?debug. */
export class ColliderView {
  private readonly world: RAPIER.World;
  private readonly fixed = new LineSegments(new BufferGeometry(), material);
  private readonly moving = new LineSegments(new BufferGeometry(), material);

  constructor(world: RAPIER.World, scene: Scene) {
    this.world = world;
    this.fill(this.fixed.geometry, RAPIER.QueryFilterFlags.ONLY_FIXED);
    this.moving.frustumCulled = false;
    scene.add(this.fixed, this.moving);
  }

  toggle(): void {
    this.fixed.visible = this.moving.visible = !this.fixed.visible;
  }

  update(): void {
    if (this.moving.visible) this.fill(this.moving.geometry, RAPIER.QueryFilterFlags.EXCLUDE_FIXED);
  }

  private fill(geometry: BufferGeometry, flags: RAPIER.QueryFilterFlags): void {
    const { vertices, colors } = this.world.debugRender(flags);
    const position = geometry.getAttribute('position') as BufferAttribute | undefined;
    if (position && position.array.length === vertices.length) {
      position.copyArray(vertices).needsUpdate = true;
      return;
    }
    geometry.dispose();
    geometry.setAttribute('position', new BufferAttribute(vertices.slice(), 3));
    geometry.setAttribute('color', new BufferAttribute(colors.slice(), 4));
  }
}
