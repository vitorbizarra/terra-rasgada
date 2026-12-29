import type { Bounds } from '../../shared/mapFormat.ts';
import type { Paths } from './geometry.ts';

const CELL = 0.5;

/** Occupied ground, for quick questions about free space. Accurate to half a metre. */
export class Raster {
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: Uint8Array;
  private readonly bounds: Bounds;

  constructor(bounds: Bounds) {
    this.bounds = bounds;
    this.cols = Math.ceil((bounds.maxX - bounds.minX) / CELL);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / CELL);
    this.cells = new Uint8Array(this.cols * this.rows);
  }

  /** Marks the cells whose centre is inside the paths, in centimetres. Holes stay free. */
  fill(paths: Paths): void {
    const { minX, minZ } = this.bounds;
    const crossings: number[][] = Array.from({ length: this.rows }, () => []);
    for (const path of paths) {
      for (let i = 0; i < path.length; i++) {
        const a = path[i]!;
        const b = path[(i + 1) % path.length]!;
        const az = a.y / 100;
        const bz = b.y / 100;
        if (az === bz) continue;
        const first = Math.max(0, Math.ceil((Math.min(az, bz) - minZ) / CELL - 0.5));
        const last = Math.min(this.rows - 1, Math.ceil((Math.max(az, bz) - minZ) / CELL - 0.5) - 1);
        for (let row = first; row <= last; row++) {
          const z = minZ + (row + 0.5) * CELL;
          crossings[row]!.push((a.x + ((b.x - a.x) * (z - az)) / (bz - az)) / 100);
        }
      }
    }
    crossings.forEach((xs, row) => {
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = Math.max(0, Math.ceil((xs[i]! - minX) / CELL - 0.5));
        const to = Math.min(this.cols - 1, Math.ceil((xs[i + 1]! - minX) / CELL - 0.5) - 1);
        if (to >= from) this.cells.fill(1, row * this.cols + from, row * this.cols + to + 1);
      }
    });
  }

  /** Outside of the raster everything is taken. */
  isTaken(x: number, z: number): boolean {
    const col = Math.floor((x - this.bounds.minX) / CELL);
    const row = Math.floor((z - this.bounds.minZ) / CELL);
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return true;
    return this.cells[row * this.cols + col] === 1;
  }

  /** Whether a circle is free, tested at its centre and around it. */
  isClear(x: number, z: number, radius: number): boolean {
    if (this.isTaken(x, z)) return false;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      if (this.isTaken(x + Math.cos(a) * radius, z + Math.sin(a) * radius)) return false;
    }
    return true;
  }
}
