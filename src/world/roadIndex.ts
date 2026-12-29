import type { Road, Tile } from '../../shared/mapFormat.ts';

export interface RoadHit {
  road: Road | null;
  x: number;
  z: number;
  /** Direction of the street at that point, as a rotation around Y. */
  heading: number;
  /** Distance to the centre line. */
  distance: number;
}

export type RoadFilter = (road: Road) => boolean;

export const createRoadHit = (): RoadHit => ({ road: null, x: 0, z: 0, heading: 0, distance: Infinity });

/** Finds the closest street to a point. Queries do not allocate. */
export class RoadIndex {
  private readonly roads: Road[] = [];
  /** ax, az, bx, bz for each segment. */
  private readonly segments: number[] = [];
  private readonly owners: number[] = [];

  addTile(tile: Tile): void {
    for (const road of tile.roads) {
      const owner = this.roads.push(road) - 1;
      for (let i = 1; i < road.line.length; i++) {
        const a = road.line[i - 1]!;
        const b = road.line[i]!;
        this.segments.push(a[0], a[2], b[0], b[2]);
        this.owners.push(owner);
      }
    }
  }

  nearest(x: number, z: number, out: RoadHit, filter?: RoadFilter): boolean {
    const s = this.segments;
    let best = Infinity;
    out.road = null;
    for (let i = 0; i < this.owners.length; i++) {
      const ax = s[i * 4]!;
      const az = s[i * 4 + 1]!;
      const dx = s[i * 4 + 2]! - ax;
      const dz = s[i * 4 + 3]! - az;
      const lengthSq = dx * dx + dz * dz;
      const t = lengthSq > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq)) : 0;
      const px = ax + dx * t;
      const pz = az + dz * t;
      const d = (x - px) ** 2 + (z - pz) ** 2;
      if (d >= best) continue;
      const road = this.roads[this.owners[i]!]!;
      if (filter && !filter(road)) continue;
      best = d;
      out.road = road;
      out.x = px;
      out.z = pz;
      out.heading = Math.atan2(-dx, -dz);
    }
    out.distance = Math.sqrt(best);
    return out.road !== null;
  }
}
