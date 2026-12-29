import { BoxGeometry, Color, InstancedMesh, Mesh, MeshLambertMaterial, Object3D } from 'three';
import type { Bounds, Manifest } from '../../shared/mapFormat.ts';
import { Terrain } from '../../shared/terrain.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { plainMaterial } from './materials.ts';
import { EARTH, SURFACE_COLOR, TILE_ROOFS, TOWERS, WALLS } from './palette.ts';

const BARRIER = { thickness: 0.8, height: 1.3, depth: 8 };
const SKYLINE = { count: 2600, from: 25, reach: 1500 };

/** Real relief from the edge of the map to the horizon. */
export function createHorizon(manifest: Manifest): Mesh {
  const { bounds: b, surroundings: grid } = manifest;
  const inner = new Terrain(manifest.terrain);
  const outer = new Terrain(grid);
  const onMap = (x: number, z: number): boolean => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  const at = (i: number, j: number): Point => {
    const x = grid.minX + i * grid.step;
    const z = grid.minZ + j * grid.step;
    return [x, (onMap(x, z) ? inner : outer).heightAt(x, z) - 0.1, z];
  };
  const g = new GeometryBuilder();
  const color = EARTH.clone().lerp(SURFACE_COLOR.green, 0.35);
  for (let i = 0; i < grid.cols - 1; i++) {
    for (let j = 0; j < grid.rows - 1; j++) {
      if (onMap(grid.minX + (i + 0.5) * grid.step, grid.minZ + (j + 0.5) * grid.step)) continue;
      g.face([at(i, j), at(i, j + 1), at(i + 1, j)], color);
      g.face([at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)], color);
    }
  }
  return new Mesh(g.build(), plainMaterial);
}

/** Low wall of rammed earth where the map ends. The collider is much taller. */
export function createBarrier(b: Bounds, terrain: Terrain): Mesh {
  const g = new GeometryBuilder();
  const color = EARTH.clone().multiplyScalar(0.85);
  const { step } = terrain.grid;
  const piece = (x0: number, z0: number, x1: number, z1: number, ox: number, oz: number): void => {
    const y0 = terrain.heightAt(x0, z0);
    const y1 = terrain.heightAt(x1, z1);
    const top = BARRIER.height;
    const t = BARRIER.thickness;
    const faces: Point[][] = [
      [[x0, y0 - BARRIER.depth, z0], [x1, y1 - BARRIER.depth, z1], [x1, y1 + top, z1], [x0, y0 + top, z0]],
      [[x0, y0 + top, z0], [x1, y1 + top, z1], [x1 + ox * t, y1 + top, z1 + oz * t], [x0 + ox * t, y0 + top, z0 + oz * t]],
    ];
    for (const f of faces) g.face(f, color);
  };
  for (let x = b.minX; x < b.maxX; x += step) {
    piece(x, b.minZ, x + step, b.minZ, 0, -1);
    piece(x + step, b.maxZ, x, b.maxZ, 0, 1);
  }
  for (let z = b.minZ; z < b.maxZ; z += step) {
    piece(b.minX, z + step, b.minX, z, -1, 0);
    piece(b.maxX, z, b.maxX, z + step, 1, 0);
  }
  const mesh = new Mesh(g.build(), plainMaterial);
  mesh.receiveShadow = true;
  return mesh;
}

/** Plain blocks beyond the edge, so that the city seems to go on. They are not real buildings. */
export function createSkyline(manifest: Manifest): InstancedMesh {
  const { bounds: b } = manifest;
  const terrain = new Terrain(manifest.surroundings);
  let seed = 20261229;
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new InstancedMesh(geometry, new MeshLambertMaterial(), SKYLINE.count);
  const dummy = new Object3D();
  const color = new Color();
  for (let i = 0; i < SKYLINE.count; i++) {
    // Denser near the map, where it matters.
    const away = SKYLINE.from + random() ** 1.6 * SKYLINE.reach;
    const share = random() - 0.5;
    const x0 = b.minX - away, x1 = b.maxX + away, z0 = b.minZ - away, z1 = b.maxZ + away;
    const alongX = (x0 + x1) / 2 + share * (x1 - x0), alongZ = (z0 + z1) / 2 + share * (z1 - z0);
    const side = Math.floor(random() * 4);
    const [x, z] = side === 0 ? [alongX, z0] : side === 1 ? [alongX, z1] : side === 2 ? [x0, alongZ] : [x1, alongZ];
    const tower = random() < 0.07;
    const height = tower ? 18 + random() * 38 : 4 + random() * 5;
    dummy.position.set(x!, terrain.heightAt(x!, z!) - 2, z!);
    dummy.rotation.y = Math.floor(random() * 2) * 0.35 + 0.5;
    dummy.scale.set(9 + random() * 10, height + 2, 9 + random() * 12);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const palette = tower ? TOWERS : random() < 0.4 ? TILE_ROOFS : WALLS;
    mesh.setColorAt(i, color.copy(palette[Math.floor(random() * palette.length)]!).multiplyScalar(0.92));
  }
  mesh.computeBoundingSphere();
  return mesh;
}
