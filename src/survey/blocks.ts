import type { FacadeRecords } from '../../shared/facade.ts';
import type { Building, Tile } from '../../shared/mapFormat.ts';

export type Ring = [x: number, z: number][];

/** A building as the page shows it. */
export interface Block {
  id: string;
  ring: Ring;
  centre: [x: number, z: number];
  state: 'fixed' | 'real' | 'invented';
  /** Street that it faces, and its place in it, counted from one end. */
  street: string | null;
  number: number;
  building: Building | null;
}

const centreOf = (ring: Ring): [number, number] => [
  ring.reduce((s, p) => s + p[0], 0) / ring.length,
  ring.reduce((s, p) => s + p[1], 0) / ring.length,
];

/** Buildings of the map, plus the ones that only exist in the records. */
export function readBlocks(tiles: Tile[], records: FacadeRecords): Block[] {
  const buildings = tiles.flatMap((t) => t.buildings);
  const byId = new Map(buildings.map((b) => [b.id, b]));
  const blocks: Block[] = [];
  for (const b of buildings) {
    // The front wall of an invented yard belongs to its house, and canopies have no façade.
    if (b.use === 'canopy' || (b.generated && b.id.endsWith('w') && byId.has(b.id.slice(0, -1)))) continue;
    const ring = b.outer.map(([x, , z]): [number, number] => [x, z]);
    blocks.push({ id: b.id, ring, centre: centreOf(ring), state: b.look ? 'fixed' : b.generated ? 'invented' : 'real', street: null, number: 0, building: b });
  }
  const shown = new Set(blocks.map((b) => b.id));
  for (const [id, r] of Object.entries(records)) {
    if (!shown.has(id) && r.ring) blocks.push({ id, ring: r.ring, centre: centreOf(r.ring), state: id.startsWith('g') ? 'invented' : 'real', street: null, number: 0, building: null });
  }
  numberBlocks(blocks, tiles);
  return blocks;
}

function numberBlocks(blocks: Block[], tiles: Tile[]): void {
  const roads = tiles.flatMap((t) => t.roads).filter((r) => r.name !== null);
  const streets = new Map<string, Block[]>();
  for (const block of blocks) {
    const { building: b, ring } = block;
    // Those at the back of a lot can be clicked, but are not on the list of any street.
    if (b && !b.fronts.length) continue;
    const fronts = b ? b.fronts : ring.map((_, i) => i);
    let best = 25;
    for (const i of fronts) {
      const p = ring[i]!, q = ring[(i + 1) % ring.length]!;
      const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
      for (const road of roads) {
        for (let k = 1; k < road.line.length; k++) {
          const [ax, , az] = road.line[k - 1]!, [bx, , bz] = road.line[k]!;
          const dx = bx - ax, dz = bz - az;
          const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const d = Math.hypot(x - ax - dx * t, z - az - dz * t) - road.width / 2;
          if (d >= best) continue;
          best = d;
          block.street = road.name;
        }
      }
    }
    if (block.street) streets.set(block.street, [...(streets.get(block.street) ?? []), block]);
  }
  for (const list of streets.values()) {
    const [cx, cz] = centreOf(list.map((b) => b.centre));
    // Direction in which the buildings of the street spread the most.
    let xx = 0, zz = 0, xz = 0;
    for (const { centre: [x, z] } of list) {
      xx += (x - cx) ** 2;
      zz += (z - cz) ** 2;
      xz += (x - cx) * (z - cz);
    }
    const a = Math.atan2(2 * xz, xx - zz) / 2;
    const along = ({ centre: [x, z] }: Block): number => (x - cx) * Math.cos(a) + (z - cz) * Math.sin(a);
    const side = ({ centre: [x, z] }: Block): number => ((z - cz) * Math.cos(a) - (x - cx) * Math.sin(a) > 0 ? 1 : 0);
    // One side and then the other, as somebody would walk.
    list.sort((p, q) => side(p) - side(q) || along(p) - along(q)).forEach((b, i) => (b.number = i + 1));
  }
}

export const area = (ring: Ring): number =>
  Math.abs(ring.reduce((s, p, i) => s + p[0] * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * p[1], 0)) / 2;
