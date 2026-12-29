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

const CLEAR_SEARCH_STEP = 4;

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

  /**
   * Closest point of a street that passes the test. Tries the closest point first and
   * then points along the streets, further and further away. Allocates: not for every frame.
   */
  nearestClear(x: number, z: number, out: RoadHit, filter: RoadFilter, isClear: (hit: RoadHit) => boolean): boolean {
    if (this.nearest(x, z, out, filter) && isClear(out)) return true;
    const candidates: RoadHit[] = [];
    this.owners.forEach((owner, i) => {
      const road = this.roads[owner]!;
      if (!filter(road)) return;
      const [ax, az, bx, bz] = this.segments.slice(i * 4, i * 4 + 4) as [number, number, number, number];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / CLEAR_SEARCH_STEP));
      for (let k = 0; k <= steps; k++) {
        const px = ax + ((bx - ax) * k) / steps;
        const pz = az + ((bz - az) * k) / steps;
        const heading = Math.atan2(ax - bx, az - bz);
        candidates.push({ road, x: px, z: pz, heading, distance: Math.hypot(px - x, pz - z) });
      }
    });
    candidates.sort((a, b) => a.distance - b.distance);
    const found = candidates.find(isClear);
    if (found) Object.assign(out, found);
    return found !== undefined;
  }
}
