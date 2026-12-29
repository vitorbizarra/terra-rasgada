import type { Scene, Sprite } from 'three';
import { createBubble, disposeLabel } from './labels.ts';

const MOST = 3;
/** Seconds on screen: some to notice it, and more for each letter. */
const timeFor = (text: string): number => 5 + text.length * 0.06;

/** Balloons over the head of one person, with the newest at the bottom. */
export class Speech {
  private readonly bubbles: { sprite: Sprite; left: number }[] = [];
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  say(text: string): void {
    const sprite = createBubble(text);
    this.scene.add(sprite);
    this.bubbles.unshift({ sprite, left: timeFor(text) });
    if (this.bubbles.length > MOST) disposeLabel(this.bubbles.pop()!.sprite);
  }

  /** `seat` when in a car, so that the balloons of the people inside do not cover each other: the driver has 0. */
  update(dt: number, x: number, y: number, z: number, visible: boolean, seat: number | null = null): void {
    let height = y + (seat !== null && seat > 1 ? 0.75 : 0);
    const side = seat === null ? 0.5 : seat === 0 || seat === 2 ? 1.02 : -0.02;
    for (const b of [...this.bubbles]) {
      b.left -= dt;
      if (b.left <= 0) {
        disposeLabel(b.sprite);
        this.bubbles.splice(this.bubbles.indexOf(b), 1);
        continue;
      }
      b.sprite.visible = visible;
      b.sprite.center.x = side;
      b.sprite.position.set(x, height, z);
      b.sprite.material.opacity = Math.min(1, b.left * 2);
      height += b.sprite.scale.y + 0.06;
    }
  }

  dispose(): void {
    for (const { sprite } of this.bubbles) disposeLabel(sprite);
    this.bubbles.length = 0;
  }
}
