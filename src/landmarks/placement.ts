import type { Landmark } from '../../shared/mapFormat.ts';
import type { P3, Part, Turn } from './parts.ts';

/** Turns the coordinates of a model into those of the world. */
export function placer(l: Landmark, turn?: Turn): (p: P3) => [number, number, number] {
  const sin = Math.sin(l.heading), cos = Math.cos(l.heading);
  const ts = turn ? Math.sin(turn.angle) : 0, tc = turn ? Math.cos(turn.angle) : 1;
  const tx = turn?.x ?? 0, tz = turn?.z ?? 0;
  const [sx, sz] = l.slope ?? [0, 0];
  return ([px, y, pz]) => {
    const x = tx + (px - tx) * tc + (pz - tz) * ts;
    const z = tz - (px - tx) * ts + (pz - tz) * tc;
    const dx = -cos * x - sin * z, dz = sin * x - cos * z;
    return [l.position[0] + dx, l.position[1] + y + sx * dx + sz * dz, l.position[2] + dz];
  };
}

/** Corners of a convex piece, for its collider. */
export function corners(part: Part): P3[] {
  switch (part.shape) {
    case 'prism': {
      const cx = part.ring.reduce((s, p) => s + p[0], 0) / part.ring.length;
      const cz = part.ring.reduce((s, p) => s + p[1], 0) / part.ring.length;
      return part.ring.flatMap(([x, z]): P3[] => [[x, part.y0, z], [cx + (x - cx) * part.top[0], part.y1, cz + (z - cz) * part.top[1]]]);
    }
    case 'plate':
      return part.ring.flatMap(([x, y]): P3[] => [[x, y, part.z0], [x, y, part.z1]]);
    case 'sheet':
      // The ground of a terrace is thick, so that nothing falls through it.
      return part.solid ? part.points.flatMap(([x, y, z]): P3[] => [[x, y, z], [x, y - 1, z]]) : part.points;
    case 'ramp': {
      const { x0, x1, back, front } = part;
      const low = -1.2;
      return [x0, x1].flatMap((x): P3[] => [[x, low, back.z], [x, back.y, back.z], [x, low, front.z], [x, front.y, front.z]]);
    }
  }
}
