import type { WebGLRenderer } from 'three';

const REFRESH = 0.5;

/** Shown with ?debug in the address. */
export class DebugPanel {
  private readonly element = document.createElement('pre');
  private frames = 0;
  private elapsed = 0;

  constructor(root: HTMLElement) {
    this.element.className = 'debug';
    root.append(this.element);
  }

  update(frameTime: number, renderer: WebGLRenderer, x: number, z: number): void {
    this.frames++;
    this.elapsed += frameTime;
    if (this.elapsed < REFRESH) return;
    const { calls, triangles } = renderer.info.render;
    const canvas = renderer.domElement;
    this.element.textContent =
      `FPS         ${(this.frames / this.elapsed).toFixed(0)}\n` +
      `Draw calls  ${calls}\n` +
      `Triângulos  ${triangles.toLocaleString('pt-BR')}\n` +
      `Resolução   ${canvas.width}x${canvas.height}\n` +
      `Posição     ${x.toFixed(0)}, ${z.toFixed(0)}`;
    this.frames = 0;
    this.elapsed = 0;
  }
}
