import type { BufferGeometry, Color } from 'three';
import type { Junction, Mosaic, Road, Tile, PavingColor } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { drapePolygon } from '../world/drape.ts';
import { GeometryBuilder } from './geometryBuilder.ts';
import type { Extra, Point } from './geometryBuilder.ts';
import { KERB_HEIGHT, signedArea } from './groundGeometry.ts';
import { GROUND_PATTERN } from './materials.ts';
import { PAINT_WHITE, PAINT_YELLOW, PAVING } from './palette.ts';

const LIFT = 0.015;
/** Paint lies over the other floors, and those over the plain ones. */
const LAYER: Record<PavingColor, number> = { asphalt: 0, grey: 0, stone: 0.004, red: 0.004, blue: 0.004, yellow: 0.004, white: 0.008 };
const DASH = { length: 2, gap: 3, width: 0.13 };
const STRIPE = { width: 0.4, gap: 0.45, length: 3 };
const STOP_LINE = 0.35;
const MIN_ROAD = 6;

/** Lane lines, crosswalks and stop lines. Yellow separates opposite directions, as in Brazil. */
export function buildMarkings(tile: Tile, junctions: Junction[], terrain: Terrain): BufferGeometry | null {
  const g = new GeometryBuilder('ground');

  /** Rectangle around a point: `along` the heading and `across` it, in metres. */
  const rectangle = (
    x: number, z: number, heading: number,
    along0: number, along1: number, across0: number, across1: number, color: Color,
  ): void => {
    const fx = -Math.sin(heading), fz = -Math.cos(heading);
    const rx = -fz, rz = fx;
    const at = (a: number, c: number): Point => {
      const px = x + fx * a + rx * c;
      const pz = z + fz * a + rz * c;
      return [px, terrain.heightAt(px, pz) - KERB_HEIGHT + LIFT, pz];
    };
    g.face([at(along0, across0), at(along0, across1), at(along1, across1), at(along1, across0)], color);
  };

  for (const p of tile.paving) {
    const ring = signedArea(p.ring) > 0 ? [...p.ring].reverse() : p.ring;
    drapePolygon(ring.map(([x, , z]): [number, number] => [x, z]), terrain, (piece) => {
      // The plaza lies over the ends of the paths.
      const lift = LIFT + LAYER[p.color] - (p.onRoad ? KERB_HEIGHT : 0) + (p.mosaic?.kind === 'rosette' ? 0.004 : 0);
      g.face(
        piece.map(([x, z]): Point => [x, terrain.heightAt(x, z) + lift, z]),
        PAVING[p.color],
        p.mosaic && piece.map(([x, z]) => mosaicPoint(p.mosaic!, x, z)),
      );
    });
  }

  for (const c of tile.crosswalks) {
    const [x, , z] = c.position;
    const pitch = STRIPE.width + STRIPE.gap;
    const count = Math.floor((c.width - 0.4) / pitch);
    const start = -((count - 1) * pitch) / 2;
    for (let i = 0; i < count; i++) {
      const across = start + i * pitch;
      rectangle(x, z, c.heading, -STRIPE.length / 2, STRIPE.length / 2, across - STRIPE.width / 2, across + STRIPE.width / 2, PAINT_WHITE);
    }
    // The heading points away from the junction: the stop line comes after the crosswalk.
    rectangle(x, z, c.heading, 2.6, 2.6 + STOP_LINE, -c.width / 2 + 0.3, c.width / 2 - 0.3, PAINT_WHITE);
  }

  const nearJunction = (x: number, z: number): boolean =>
    junctions.some((j) => Math.hypot(j.x - x, j.z - z) < j.radius + 5.5);
  for (const road of tile.roads) {
    if (!hasLaneLines(road)) continue;
    const lanes = road.oneway ? road.lanes : 2;
    for (let i = 1; i < road.line.length; i++) {
      const a = road.line[i - 1]!;
      const b = road.line[i]!;
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const heading = Math.atan2(a[0] - b[0], a[2] - b[2]);
      for (let s = 0.5; s + DASH.length < length; s += DASH.length + DASH.gap) {
        const t = s / length;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[2] + (b[2] - a[2]) * t;
        if (nearJunction(x, z)) continue;
        for (let lane = 1; lane < lanes; lane++) {
          const across = (lane / lanes - 0.5) * road.width;
          rectangle(x, z, heading, 0, DASH.length, across - DASH.width / 2, across + DASH.width / 2, road.oneway ? PAINT_WHITE : PAINT_YELLOW);
        }
      }
    }
  }
  return g.empty ? null : g.build();
}

/** Position along and across the path, for the shader that draws the stones. */
function mosaicPoint(m: Mosaic, x: number, z: number): Extra {
  const fx = -Math.sin(m.heading), fz = -Math.cos(m.heading);
  const dx = x - m.x, dz = z - m.z;
  return [GROUND_PATTERN[m.kind], dx * fx + dz * fz, dz * fx - dx * fz, m.half];
}

const hasLaneLines = (r: Road): boolean =>
  r.use === 'vehicle' && r.width >= MIN_ROAD && r.kind !== 'service' && r.kind !== 'busway' && (!r.oneway || r.lanes > 1);
