import { describe, expect, it } from 'vitest';
import { insideArea } from '../shared/area.ts';
import { TERRACE_BACK, TERRACE_FRONT, TERRACE_STAIRS, largoPoint, terraceFront, terraceGround, terraceLevel, terraceLift } from '../shared/largoTerrace.ts';
import { LANDMARK_KINDS } from '../shared/mapFormat.ts';
import type { Landmark, LandmarkKind, Polygon, Vec3 } from '../shared/mapFormat.ts';
import { landmarkModel } from '../src/landmarks/models.ts';
import { corners, placer } from '../src/landmarks/placement.ts';
import { PLAYER } from '../src/config/tuning.ts';
import { insidePolygon } from '../src/world/polygon.ts';
import { Terrain } from '../shared/terrain.ts';
import { overlapArea, toPath } from '../tools/map/geometry.ts';
import type { Path } from '../tools/map/geometry.ts';
import { PLACES } from '../tools/map/places.ts';
import { CAR_PARK_WALLS, CROSSING_AXIS, FORUM_PAVEMENT, REGISTRY_YARD, SCHOOL_YARD } from '../tools/map/places.ts';
import { createHarness, insideBuilding, manifest, tiles } from './harness.ts';

const landmarks = tiles.flatMap((t) => t.landmarks);
/** Places beyond the edge stay in the code, for when the map grows. */
const onMap = PLACES.landmarks.filter((l) => insideArea(manifest.area, l.x, l.z));
const BEYOND: LandmarkKind[] = ['marketFront', 'clockColumn', 'palaceCorner', 'stationFront'];
const BUILDINGS_BEYOND = ['w362464962', 'w325402127', 'w325402125', 'w482953888', 'w449202777', 'w482953883', 'w482953885'];
const find = (kind: LandmarkKind): Landmark => landmarks.find((l) => l.kind === kind)!;
const world = (l: Landmark, x: number, z: number): [number, number, number] => placer(l)([x, 0, z]);
const polygon = (ring: readonly (readonly [number, number])[]): Polygon => ({ outer: ring.map(([x, z]) => [x, 0, z]), holes: [] });

describe('real places', () => {
  it('are all on the map', () => {
    expect(new Set(landmarks.map((l) => l.kind))).toEqual(new Set(LANDMARK_KINDS.filter((k) => !BEYOND.includes(k))));
    expect(landmarks).toHaveLength(onMap.length);
  });

  it('keep invented buildings out of their squares and gardens', () => {
    const areas = [...PLACES.plazas, ...PLACES.greens].map(polygon);
    const invented = tiles.flatMap((t) => t.buildings).filter((b) => b.id.startsWith('g'));
    expect(invented.length).toBeGreaterThan(100);
    const inside = invented.filter((b) => {
      const x = b.outer.reduce((s, p) => s + p[0], 0) / b.outer.length;
      const z = b.outer.reduce((s, p) => s + p[2], 0) / b.outer.length;
      return areas.some((a) => insidePolygon(x, z, a));
    });
    expect(inside.map((b) => b.id)).toEqual([]);
  });

  it('leave the streets free', () => {
    const streets = tiles.flatMap((t) => t.surfaces.road);
    for (const l of landmarks) {
      for (const part of landmarkModel(l.kind).parts) {
        if (!part.solid) continue;
        for (const [x, , z] of corners(part).map(placer(l, part.turn))) {
          // With estimated widths, a few streets run into real buildings. Models may not add to that.
          if (insideBuilding(x, z)) continue;
          expect(streets.some((s) => insidePolygon(x, z, s)), `${l.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
        }
      }
    }
  });

  it('have no tree or furniture on the streets', () => {
    const streets = tiles.flatMap((t) => t.surfaces.road);
    const onStreet = PLACES.props.filter((p) => streets.some((s) => insidePolygon(p.x, p.z, s)));
    expect(onStreet.map((p) => `${p.kind} at ${p.x}, ${p.z}`)).toEqual([]);
  });

  it('refer to buildings that exist in OpenStreetMap', () => {
    const ids = new Set(tiles.flatMap((t) => t.buildings).map((b) => b.id));
    expect(Object.keys(PLACES.buildings).filter((id) => !ids.has(id)).sort()).toEqual([...BUILDINGS_BEYOND].sort());
  });

  it('have valid pieces', () => {
    for (const kind of LANDMARK_KINDS) {
      for (const part of landmarkModel(kind).parts) {
        const points = corners(part);
        expect(points.flat().every(Number.isFinite), kind).toBe(true);
        if (part.shape !== 'plate') continue;
        const area = part.ring.reduce((sum, p, i) => {
          const q = part.ring[(i + 1) % part.ring.length]!;
          const same = Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
          expect(same, `${kind} repeats a point`).toBe(false);
          return sum + p[0] * q[1] - q[0] * p[1];
        }, 0);
        // Clockwise plates would only be visible from inside the wall.
        expect(area, `${kind} has an inverted plate`).toBeGreaterThan(0);
        expect(part.z1).toBeGreaterThan(part.z0);
      }
    }
  });
});

describe('Largo de São Bento', () => {
  const terrain = new Terrain(manifest.terrain);

  it('has a terrace that fits the ground of the map', () => {
    for (let t = 16; t <= 80; t += 4) {
      for (let o = terraceFront(t); o <= TERRACE_BACK; o += 3) {
        expect(Math.abs(terraceGround(t, o) - terrain.heightAt(...largoPoint(t, o))), `${t}, ${o}`).toBeLessThan(0.08);
      }
      // It meets the square at the back, and is well above the sidewalk in front of the stairs.
      expect(terraceLift(t, TERRACE_BACK)).toBeLessThan(0.1);
    }
    expect(terraceLift(TERRACE_STAIRS.from, 8.7)).toBeGreaterThan(0.9);
    expect(terraceLift(TERRACE_FRONT[0]![0] - 1, 28)).toBe(0);
  });

  const walkTo = async (points: [number, number][], seconds: number) => {
    const { sim, run, playerAt } = await createHarness();
    const at = points.map(([t, o]) => largoPoint(t, o));
    sim.player.place(at[0]![0], terrain.heightAt(...at[0]!) + terraceLift(...points[0]!), at[0]![1], 0);
    run(0.5, {});
    for (const [x, z] of at.slice(1)) {
      for (let i = 0; i < seconds * 10 && Math.hypot(playerAt().x - x, playerAt().z - z) > 0.5; i++) {
        run(0.1, { forward: 1, cameraYaw: Math.atan2(playerAt().x - x, playerAt().z - z) });
      }
    }
    const [x, z] = at.at(-1)!;
    return { left: Math.hypot(playerAt().x - x, playerAt().z - z), y: playerAt().y - PLAYER.radius - PLAYER.halfHeight };
  };

  it.each([['south', 58.6], ['north', 49.4]])('is climbed from the sidewalk by the %s stairs, and crossed to the square', async (_, foot) => {
    const { left, y } = await walkTo([[foot, 7.7], [53.9, 7.7], [53.9, 12], [53.9, 34]], 10);
    expect(left).toBeLessThan(0.6);
    expect(Math.abs(y - terrain.heightAt(...largoPoint(53.9, 34)))).toBeLessThan(0.15);
  });

  it('carries the player on top of the garden', async () => {
    const { left, y } = await walkTo([[53.9, 14], [46, 12]], 6);
    expect(left).toBeLessThan(0.6);
    expect(Math.abs(y - terraceLevel(46, 12))).toBeLessThan(0.15);
  });

  it('cannot be entered through its wall', async () => {
    const { left } = await walkTo([[64, 6.2], [64, 14]], 4);
    expect(left).toBeGreaterThan(4);
  });
});

describe('streets', () => {
  const pathOf = (ring: readonly Vec3[]): Path => {
    const path = toPath(ring.map(([x, , z]) => ({ x, z })));
    return path.reduce((sum, p, i) => sum + p.x * path[(i + 1) % path.length]!.y - path[(i + 1) % path.length]!.x * p.y, 0) < 0 ? path.reverse() : path;
  };
  const areaOf = (path: Path): number => overlapArea([path], [path]);
  const road = tiles.flatMap((t) => t.surfaces.road).flatMap((p) => [p.outer, ...p.holes].map((r) => toPath(r.map(([x, , z]) => ({ x, z })))));
  const rectangle = (x: number, z: number, heading: number, length: number, width: number): Path => {
    const fx = -Math.sin(heading), fz = -Math.cos(heading);
    return pathOf(([[-1, -1], [-1, 1], [1, 1], [1, -1]] as const).map(([a, b]): Vec3 => [x + (fx * a * length - fz * b * width) / 2, 0, z + (fz * a * length + fx * b * width) / 2]));
  };
  const crosswalks = tiles.flatMap((t) => t.crosswalks);

  it('have the crosswalks on the road, from kerb to kerb', () => {
    expect(crosswalks.length).toBeGreaterThan(30);
    for (const { position: [x, , z], heading, width } of crosswalks) {
      const stripes = rectangle(x, z, heading, 3, width - 0.3);
      expect(overlapArea([stripes], road) / areaOf(stripes), `${x}, ${z}`).toBeGreaterThan(0.98);
      const wider = rectangle(x, z, heading, 3, width + 1.6);
      expect(areaOf(wider) - overlapArea([wider], road), `${x}, ${z}`).toBeGreaterThan(3 * 1.4);
    }
  });

  it('do not have two crosswalks together', () => {
    const close = crosswalks.filter((a, i) => crosswalks.some((b, k) => k > i && Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]) < 6));
    expect(close).toEqual([]);
  });

  it('are not under a floor or a building', () => {
    const floors = tiles.flatMap((t) => t.paving).filter((p) => !p.onRoad).map((p) => pathOf(p.ring));
    const walls = tiles.flatMap((t) => t.buildings).filter((b) => b.base === 0).map((b) => pathOf(b.outer));
    expect(floors.filter((f) => overlapArea([f], road) > 0.3)).toEqual([]);
    expect(walls.filter((w) => overlapArea([w], road) > 0.5)).toEqual([]);
  });

  it('have the parking spaces inside the kerbs', () => {
    const outside = tiles.flatMap((t) => t.bays).filter(({ position: [x, , z], heading }) => {
      const space = rectangle(x, z, heading, 5, 1.9);
      return overlapArea([space], road) / areaOf(space) < 0.97;
    });
    expect(outside).toEqual([]);
  });
});

describe('floors', () => {
  it('with a drawing do not lie over each other', () => {
    const floors = tiles.flatMap((t) => t.paving).filter((p) => p.mosaic).map((p) => ({ p, path: toPath(p.ring.map(([x, , z]) => ({ x, z }))) }));
    const over = floors.flatMap((a, i) => floors.slice(i + 1).filter((b) => overlapArea([a.path], [b.path]) > 0.3).map((b) => [a.p.mosaic!.kind, b.p.mosaic!.kind, a.p.ring[0]]));
    expect(over).toEqual([]);
  });
});

describe('parking bays', () => {
  it('are on the streets, away from the crossings', () => {
    const streets = tiles.flatMap((t) => t.surfaces.road);
    const bays = tiles.flatMap((t) => t.bays);
    expect(bays.length).toBeGreaterThan(60);
    expect(bays.filter((b) => !streets.some((s) => insidePolygon(b.position[0], b.position[2], s)))).toEqual([]);
    const crosswalks = tiles.flatMap((t) => t.crosswalks);
    expect(bays.filter((b) => crosswalks.some((c) => Math.hypot(b.position[0] - c.position[0], b.position[2] - c.position[2]) < 3))).toEqual([]);
  });
});

describe('Praça Frei Baraúna', () => {
  const { player, car } = manifest.spawn;

  it('is where the game starts, facing the obelisk', () => {
    const [x, , z] = find('obelisk').position;
    const dx = x - player.position[0], dz = z - player.position[2];
    expect(Math.hypot(dx, dz)).toBeLessThan(45);
    expect(-Math.sin(player.heading) * dx - Math.cos(player.heading) * dz).toBeGreaterThan(0.99 * Math.hypot(dx, dz));
  });

  it('has the car on the street', () => {
    const [x, , z] = car.position;
    expect(tiles.flatMap((t) => t.surfaces.road).some((s) => insidePolygon(x, z, s))).toBe(true);
  });

  it('leaves the promenade free from the start to the Fórum', async () => {
    const { sim, run, playerAt } = await createHarness();
    run(0.5, {});
    // Down one side of the garden beds, around the obelisk and on to the other street.
    for (const [u, v] of [[-3.1, -30], [-3.1, -9], [-5.9, 0], [-3.1, 9], [-3.1, 46]] as const) {
      const target = PLACES.landmarks.find((l) => l.kind === 'obelisk')!;
      const x = target.x + 0.8192 * u + 0.5736 * v, z = target.z - 0.5736 * u + 0.8192 * v;
      for (let i = 0; i < 140 && Math.hypot(playerAt().x - x, playerAt().z - z) > 0.6; i++) {
        run(0.1, { forward: 1, cameraYaw: Math.atan2(playerAt().x - x, playerAt().z - z) });
      }
      expect(Math.hypot(playerAt().x - x, playerAt().z - z), `towards ${u}, ${v}`).toBeLessThan(0.7);
    }
    expect(sim.mode).toBe('walk');
  });
});

describe('on foot', () => {
  /** Walks from one point of a landmark towards another, both seen from its front. */
  const walk = async (l: Landmark, from: [number, number], to: [number, number], seconds: number) => {
    const { sim, run, playerAt } = await createHarness();
    const a = world(l, ...from);
    const b = world(l, ...to);
    sim.player.place(a[0], sim.physics.terrain.heightAt(a[0], a[2]), a[2], 0);
    run(0.5, {});
    run(seconds, { forward: 1, cameraYaw: Math.atan2(a[0] - b[0], a[2] - b[2]) });
    const p = playerAt();
    return { p, left: Math.hypot(p.x - b[0], p.z - b[2]), up: p.y - l.position[1] };
  };

  it('climbs the stairs of the Fórum and stops at the door', async () => {
    const forum = find('forumFront');
    const { left, up } = await walk(forum, [0, 8.5], [0, 0], 8);
    expect(left).toBeLessThan(0.8);
    expect(up).toBeGreaterThan(1.8);
  });

  it('climbs the stairs of the cathedral', async () => {
    const { up } = await walk(find('cathedralFront'), [0, 7], [0, 0], 8);
    expect(up).toBeGreaterThan(1.8);
  });

  it('walks from the sidewalk into the corner bar', async () => {
    // It walks on until the back wall.
    const { left } = await walk(find('cornerBar'), [-0.3, 1.5], [-0.3, -7], 5);
    expect(left).toBeLessThan(0.8);
  });

  it('walks through the gate to the back of the garage', async () => {
    const garage = find('billiardGarage');
    const { left, up } = await walk(garage, [-0.9, 1.5], [-0.9, -29.5], 11);
    expect(left).toBeLessThan(0.8);
    // Feet on the concrete, although the ground below it slopes down.
    expect(up).toBeGreaterThan(0.95);
  });

  it('walks from the yard to the tables under the roof', async () => {
    const garage = find('billiardGarage');
    const { left, up } = await walk(garage, [-1, -18.36], [-7.4, -18.36], 4);
    expect(left).toBeLessThan(0.8);
    // On the floor, not on the roof or on a table.
    expect(up).toBeLessThan(1.2);
  });

  it('stops at the railings of the garage', async () => {
    const { left } = await walk(find('billiardGarage'), [-4.45, 1.5], [-4.45, -4], 5);
    expect(left).toBeGreaterThan(3.5);
  });

  it('walks between the cars to the back of the parking lot', async () => {
    // The mural is on the left when seen from the lot, so X goes from it to the wall at the back.
    const { left } = await walk(find('sewingMural'), [-14, 9.5], [20.1, 9.5], 13);
    expect(left).toBeLessThan(0.8);
  });

  it('walks over the empty lot to the wall at its back', async () => {
    const { left } = await walk(find('lotWall'), [0, 13], [0, 0.4], 6);
    expect(left).toBeLessThan(0.8);
  });

  it('stops at the wall of Rua Doutor Arthur Martins', async () => {
    const { left } = await walk(find('tanWall'), [0, 2], [0, -4], 5);
    expect(left).toBeGreaterThan(3.8);
  });

  it('cannot walk through the obelisk', async () => {
    const { left } = await walk(find('obelisk'), [0, 8], [0, -8], 10);
    expect(left).toBeGreaterThan(8);
  });
});

describe('gardens and yards', () => {
  const terrain = new Terrain(manifest.terrain);
  type Flat = [number, number][];
  const area = (r: Flat): number => r.reduce((sum, p, i) => sum + p[0] * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * p[1], 0) / 2;
  /** Outline from above of a solid piece, a little smaller than it is. */
  const outline = (points: [number, number, number][]): Flat => {
    const sorted = points.map(([x, , z]): [number, number] => [x, z]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list: Flat): Flat => {
      const r: Flat = [];
      for (const p of list) {
        while (r.length > 1 && area([r.at(-2)!, r.at(-1)!, p]) <= 1e-9) r.pop();
        r.push(p);
      }
      return r.slice(0, -1);
    };
    return [...half(sorted), ...half([...sorted].reverse())];
  };
  const pieces = landmarks.flatMap((l) => landmarkModel(l.kind).parts.flatMap((part) => {
    if (!part.solid || part.shape === 'ramp' || part.shape === 'sheet') return [];
    const points = corners(part).map(placer(l, part.turn));
    const heights = points.map((p) => p[1] - l.position[1]);
    return Math.min(...heights) > 2 || Math.max(...heights) < 0.25 ? [] : [{ l, wall: part.solid === 'wall', top: Math.max(...heights), ring: outline(points) }];
  }));
  const near = (p: readonly number[], ring: Flat): number => Math.min(...ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!, dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0]! - a[0]) * dx + (p[1]! - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(p[0]! - a[0] - dx * t, p[1]! - a[1] - dz * t);
  }));

  it('have beds that follow the ground from end to end', () => {
    const beds = landmarks.filter((l) => l.slope);
    expect(beds.length).toBeGreaterThan(30);
    for (const l of beds) {
      for (const part of landmarkModel(l.kind).parts) {
        // Low pieces: kerbs, earth and grass.
        if (part.shape !== 'prism' || part.y1 > 0.2 || part.y1 <= 0) continue;
        corners(part).map(placer(l, part.turn)).forEach(([x, y, z], i) => {
          const above = y - terrain.heightAt(x, z);
          if (i % 2) expect(above, `${l.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0.03);
          if (i % 2) expect(above, `${l.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.35);
        });
      }
    }
  });

  it('have railings without gaps', () => {
    const rails = landmarks.filter((l) => l.kind === 'plantedRailing').map((l) => [placer(l)([-1, 0.8, 0]), placer(l)([1, 0.8, 0])]);
    const ends = rails.flat();
    const open = ends.filter((p, i) => !ends.some((q, k) => k >> 1 !== i >> 1 && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.3));
    // Three runs: one on the side of the church, and two around the way in to the garage.
    expect(open).toHaveLength(6);
  });

  it('have the walls of the corner car park in line with the sidewalk', () => {
    const sidewalk = tiles.flatMap((t) => t.surfaces.sidewalk);
    const bare: string[] = [];
    for (const [a, b] of CAR_PARK_WALLS) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (let s = 0.3; s < l - 0.3; s += 0.5) {
        const [x, z] = [a[0] + ux * s + uz * 0.4, a[1] + uz * s - ux * 0.4];
        if (!sidewalk.some((p) => insidePolygon(x, z, p))) bare.push(`${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
    expect(bare).toEqual([]);
    // The two streets meet at a right angle.
    const [[a, b], [, c]] = CAR_PARK_WALLS;
    const turn = ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.hypot(c[0] - b[0], c[1] - b[1]);
    expect(Math.abs(turn)).toBeLessThan(0.1);
  });

  it('are closed by walls and buildings', () => {
    const walls = pieces.filter((p) => p.wall && p.top > 1.7);
    const buildings = tiles.flatMap((t) => t.buildings).filter((b) => b.base === 0).map((b) => b.outer.map((p): [number, number] => [p[0], p[2]]));
    // The yard of the register office has a way in for the cars, 5 m wide.
    for (const [ring, way] of [[SCHOOL_YARD, 0], [REGISTRY_YARD, 5.5]] as const) {
      let open = 0;
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length]!, steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
        for (let k = 0; k < steps; k++) {
          const p: [number, number] = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps];
          if (!insideBuilding(...p) && !walls.some((w) => near(p, w.ring) < 0.3) && !buildings.some((r) => near(p, r) < 0.3)) open += 0.1;
        }
      });
      expect(open).toBeLessThanOrEqual(way);
    }
  });

  it('have no furniture inside other things', () => {
    const inside = pieces.filter((p) => !p.wall).flatMap(({ l, ring }) => {
      const x = ring.reduce((s, p) => s + p[0], 0) / ring.length, z = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      const other = pieces.find((o) => o.l !== l && Math.hypot(o.ring[0]![0] - x, o.ring[0]![1] - z) < 40 && insidePolygon(x, z, polygon(o.ring)));
      return other ? [`${l.kind} in ${other.l.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`] : [];
    });
    expect(inside).toEqual([]);
  });

  it('have an unbroken kerb around the paths behind the Fórum, with grass beside it', () => {
    const [cx, cz] = [-300, 345];
    const close = (p: Polygon): boolean => p.outer.some((q) => Math.hypot(q[0] - cx, q[2] - cz) < 110);
    const paved = [
      ...tiles.flatMap((t) => t.paving).map((p): Polygon => ({ outer: p.ring, holes: p.holes ?? [] })),
      ...tiles.flatMap((t) => [...t.surfaces.sidewalk, ...t.surfaces.road]),
    ].filter(close);
    const green = tiles.flatMap((t) => t.surfaces.green);
    const turn = Math.sign(area(FORUM_PAVEMENT as Flat));
    let kerb = 0;
    const missing: string[] = [];
    FORUM_PAVEMENT.forEach((a, i) => {
      const b = FORUM_PAVEMENT[(i + 1) % FORUM_PAVEMENT.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = (turn * (b[1] - a[1])) / l, nz = (-turn * (b[0] - a[0])) / l;
      for (let s = 0.05; s < l; s += 0.25) {
        const at = (off: number): [number, number] => [a[0] + ((b[0] - a[0]) * s) / l + nx * off, a[1] + ((b[1] - a[1]) * s) / l + nz * off];
        const on = (off: number, list: Polygon[]): boolean => list.some((p) => insidePolygon(...at(off), p));
        if (!on(0.1, paved)) missing.push(at(0.1).map((v) => v.toFixed(1)).join());
        if (on(0.5, green)) kerb += 0.25;
        else if (!on(0.5, paved)) missing.push(`earth at ${at(0.5).map((v) => v.toFixed(1)).join()}`);
      }
    });
    expect(missing).toEqual([]);
    expect(kerb).toBeGreaterThan(150);
  });

  it('have the crossing of the Fórum between the promenade and the stairs', () => {
    const [from, to] = CROSSING_AXIS;
    const red = tiles.flatMap((t) => t.paving).filter((p) => p.onRoad && p.color === 'red');
    expect(red).toHaveLength(1);
    const [x, z] = [0, 2].map((k) => red[0]!.ring.reduce((s, p) => s + p[k]!, 0) / red[0]!.ring.length) as [number, number];
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]);
    expect(Math.abs((x - from[0]) * (to[1] - from[1]) - (z - from[1]) * (to[0] - from[0])) / l).toBeLessThan(1);
    const stairs = find('forumFront').position;
    expect(Math.hypot(x - stairs[0], z - stairs[2])).toBeLessThan(14);
  });
});
