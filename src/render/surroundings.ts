import { BoxGeometry, Color, InstancedMesh, Mesh, MeshLambertMaterial, Object3D } from 'three';
import { areaEdges, insideArea, distanceToEdge } from '../../shared/area.ts';
import type { AreaRing } from '../../shared/area.ts';
import type { Manifest } from '../../shared/mapFormat.ts';
import { Terrain } from '../../shared/terrain.ts';
import { drapeSegment } from '../world/drape.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Point } from './geometryBuilder.ts';
import { plainMaterial } from './materials.ts';
import { EARTH, SURFACE_COLOR, TILE_ROOFS, TOWERS, WALLS } from './palette.ts';
import { litAtNight } from './nightLight.ts';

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
export function createBarrier(area: AreaRing, terrain: Terrain): Mesh {
  const g = new GeometryBuilder();
  const color = EARTH.clone().multiplyScalar(0.85);
  const { depth, height: top, thickness } = BARRIER;
  for (const { a, b, out } of areaEdges(area)) {
    const cuts = drapeSegment(a[0], a[1], b[0], b[1], terrain);
    const [ox, oz] = [out[0] * thickness, out[1] * thickness];
    for (let k = 1; k < cuts.length; k++) {
      const at = (t: number): Point => {
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        return [x, terrain.heightAt(x, z), z];
      };
      const [x0, y0, z0] = at(cuts[k - 1]!), [x1, y1, z1] = at(cuts[k]!);
      const faces: Point[][] = [
        [[x0, y0 - depth, z0], [x1, y1 - depth, z1], [x1, y1 + top, z1], [x0, y0 + top, z0]],
        [[x0, y0 + top, z0], [x1, y1 + top, z1], [x1 + ox, y1 + top, z1 + oz], [x0 + ox, y0 + top, z0 + oz]],
      ];
      // Seen from inside the area, whichever way round the ring goes.
      const flip = (b[1] - a[1]) * out[0] - (b[0] - a[0]) * out[1] < 0;
      for (const f of faces) g.face(flip ? f.reverse() : f, color);
    }
  }
  const mesh = new Mesh(g.build(), plainMaterial);
  mesh.receiveShadow = true;
  return mesh;
}

/** Some lit windows on the blocks far away. */
const WINDOWS = `{
  vec3 cell = vWorld / vec3(2.7, 3.0, 2.7);
  vec2 wall = vec2(abs(normal.x) > 0.0 ? cell.x + cell.z : 0.0, cell.y);
  vec2 f = fract(wall);
  float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float chance = fract(sin(dot(floor(wall), vec2(12.9898, 78.233))) * 43758.5453);
  float seen = 1.0 - smoothstep(0.35, 0.9, max(fwidth(wall.x), fwidth(wall.y)));
  float pane = step(0.3, f.x) * step(f.x, 0.72) * step(0.35, f.y) * step(f.y, 0.78) * step(0.7, chance);
  if (abs(up) < 0.5) totalEmissiveRadiance += vec3(1.0, 0.66, 0.34) * mix(0.045, pane * 0.6, seen) * night;
}`;

/** Plain blocks beyond the edge, so that the city seems to go on. They are not real buildings. */
export function createSkyline(manifest: Manifest): InstancedMesh {
  const { area, bounds } = manifest;
  const near = new Terrain(manifest.terrain), far = new Terrain(manifest.surroundings);
  const edges = areaEdges(area);
  const around = edges.reduce((sum, e) => sum + e.length, 0);
  let seed = 20261229;
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const geometry = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new InstancedMesh(geometry, litAtNight(new MeshLambertMaterial(), 'skyline', WINDOWS), SKYLINE.count);
  const dummy = new Object3D();
  const color = new Color();
  let count = 0;
  while (count < SKYLINE.count) {
    // Denser near the map, where it matters.
    const away = SKYLINE.from + random() ** 1.6 * SKYLINE.reach;
    // Straight out from a random point of the edge, spreading sideways with the distance.
    let along = random() * around;
    const { a, b, length, out } = edges.find((e) => (along -= e.length) < 0) ?? edges.at(-1)!;
    const share = (along + (random() - 0.5) * away * 2) / length;
    const x = a[0] + (b[0] - a[0]) * share + out[0] * away, z = a[1] + (b[1] - a[1]) * share + out[1] * away;
    // The outline has dents, where straight out can lead back in.
    if (insideArea(area, x, z) || distanceToEdge(area, x, z) < SKYLINE.from) continue;
    const onTiles = x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ;
    const ground = (onTiles ? near : far).heightAt(x, z);
    const tower = random() < 0.07;
    const height = tower ? 18 + random() * 38 : 4 + random() * 5;
    dummy.position.set(x, ground - 2, z);
    dummy.rotation.y = Math.floor(random() * 2) * 0.35 + 0.5;
    dummy.scale.set(9 + random() * 10, height + 2, 9 + random() * 12);
    dummy.updateMatrix();
    mesh.setMatrixAt(count, dummy.matrix);
    const palette = tower ? TOWERS : random() < 0.4 ? TILE_ROOFS : WALLS;
    mesh.setColorAt(count++, color.copy(palette[Math.floor(random() * palette.length)]!).multiplyScalar(0.92));
  }
  mesh.computeBoundingSphere();
  return mesh;
}
