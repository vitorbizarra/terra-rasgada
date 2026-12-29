import type { BufferGeometry, Color } from 'three';
import type { Crosswalk, Junction, Mosaic, Road, Tile, PavingColor } from '../../shared/mapFormat.ts';
import type { Terrain } from '../../shared/terrain.ts';
import { drapePolygon } from '../world/drape.ts';
import { GeometryBuilder, triangulate } from './geometryBuilder.ts';
import type { Extra, Point } from './geometryBuilder.ts';
import { KERB_HEIGHT } from './groundGeometry.ts';
import { GROUND_PATTERN } from './materials.ts';
import { PAINT_BLUE, PAINT_WHITE, PAINT_YELLOW, PAVING } from './palette.ts';

const LIFT = 0.015;
/** Paint lies over the other floors, and those over the plain ones. */
const LAYER: Record<PavingColor, number> = { asphalt: 0, grey: 0, beige: 0, stone: 0.004, red: 0.004, blue: 0.004, yellow: 0.004, white: 0.008 };
const DASH = { length: 2, gap: 3, width: 0.13 };
const STRIPE = { width: 0.4, gap: 0.45, length: 3 };
const STOP_LINE = 0.35;
const MIN_ROAD = 6;
/** Half of the length and the width of a parking space, and what it takes from the street. */
const BAY = { half: 2.75, width: 2.1, line: 0.1, reach: 2.25 };
/** Narrower lanes are not painted: the street has fewer of them. */
const MIN_LANE = 2.3;

/** Lane lines, crosswalks and stop lines. Yellow separates opposite directions, as in Brazil. */
export function buildMarkings(tile: Tile, junctions: Junction[], crosswalks: Crosswalk[], terrain: Terrain): BufferGeometry | null {
  const g = new GeometryBuilder('ground');

  /** Rectangle around a point: `along` the heading and `across` it, in metres. */
  const rectangle = (
    x: number, z: number, heading: number,
    along0: number, along1: number, across0: number, across1: number, color: Color, lift = 0,
  ): void => {
    const fx = -Math.sin(heading), fz = -Math.cos(heading);
    const rx = -fz, rz = fx;
    const at = (a: number, c: number): Point => {
      const px = x + fx * a + rx * c;
      const pz = z + fz * a + rz * c;
      return [px, terrain.heightAt(px, pz) - KERB_HEIGHT + LIFT + lift, pz];
    };
    g.face([at(along0, across0), at(along0, across1), at(along1, across1), at(along1, across0)], color);
  };

  for (const p of tile.paving) {
    const points = [p.ring, ...(p.holes ?? [])].flat();
    for (const triangle of triangulate({ outer: p.ring, holes: p.holes ?? [] })) drapePolygon(triangle.map((i): [number, number] => [points[i]![0], points[i]![2]]), terrain, (piece) => {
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
    // The heading points away from the junction, so the cars that arrive are on its left.
    if (c.stop) rectangle(x, z, c.heading, 2.6, 2.6 + STOP_LINE, -c.width / 2 + 0.3, c.stop === 'all' ? c.width / 2 - 0.3 : -0.1, PAINT_WHITE);
  }

  for (const { position: [x, , z], heading, kerb, use } of tile.bays) {
    // Across the street, counted from the outer line to the kerb.
    const across = (from: number, to: number): [number, number] => (kerb > 0 ? [from, to] : [-to, -from]);
    const w = BAY.width / 2;
    rectangle(x, z, heading, -BAY.half, -BAY.half + BAY.line, ...across(-w, w), PAINT_WHITE);
    rectangle(x, z, heading, BAY.half - BAY.line, BAY.half, ...across(-w, w), PAINT_WHITE);
    for (const a of [-BAY.half, -0.6, BAY.half - 1.2]) rectangle(x, z, heading, a, a + 1.2, ...across(-w, -w + BAY.line), PAINT_WHITE);
    if (use === 'motorbike') for (let a = -1.65; a < 2; a += 1.1) rectangle(x, z, heading, a, a + 0.08, ...across(-w, w), PAINT_WHITE);
    if (use === 'disabled') {
      rectangle(x, z, heading, -0.8, 0.8, ...across(-0.8, 0.8), PAINT_BLUE);
      // Wheelchair, in its simplest form.
      for (const [a0, a1, c0, c1] of [[0.42, 0.62, -0.12, 0.08], [-0.2, 0.36, -0.1, 0.04], [-0.24, -0.12, -0.1, 0.36], [-0.56, -0.12, 0.26, 0.38], [-0.56, -0.44, -0.3, 0.14], [-0.5, 0, -0.38, -0.27]] as const) {
        rectangle(x, z, heading, a0, a1, c0, c1, PAINT_WHITE, 0.006);
      }
    }
  }

  const nearJunction = (x: number, z: number): boolean =>
    junctions.some((j) => Math.hypot(j.x - x, j.z - z) < j.radius + 2) || crosswalks.some((c) => Math.hypot(c.position[0] - x, c.position[2] - z) < 5.5);
  for (const road of tile.roads) {
    if (!hasLaneLines(road)) continue;
    // The lanes share what the parked cars leave.
    const taken = road.parking ? BAY.reach : 0;
    const free = road.width - taken;
    const lanes = Math.min(road.oneway ? road.lanes : 2, Math.floor(free / MIN_LANE));
    const middle = -((road.parking ?? 1) * taken) / 2;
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
          const across = (lane / lanes - 0.5) * free + middle;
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
