import { readFileSync, readdirSync } from 'node:fs';
import type { Building, Manifest, Tile } from '../shared/mapFormat.ts';
import { FIXED_STEP } from '../src/core/loop.ts';
import { Simulation } from '../src/core/simulation.ts';
import type { Intent } from '../src/core/simulation.ts';
import { PhysicsWorld } from '../src/physics/physicsWorld.ts';
import { insidePolygon } from '../src/world/polygon.ts';
import { RoadIndex } from '../src/world/roadIndex.ts';

const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(`../public/map/${file}`, import.meta.url), 'utf8')) as T;
export const manifest = read<Manifest>('manifest.json');
export const tiles = readdirSync(new URL('../public/map/', import.meta.url)).filter((f) => f.startsWith('tile_')).map((f) => read<Tile>(f));
const buildings: Building[] = tiles.flatMap((t) => t.buildings).filter((b) => b.base === 0);

export const roads = new RoadIndex();
for (const t of tiles) roads.addTile(t);

const idle: Intent = { right: 0, forward: 0, cameraYaw: 0, run: false, jump: false, throttle: 0, steer: 0, handbrake: false };
export const insideBuilding = (x: number, z: number): string | undefined => buildings.find((b) => insidePolygon(x, z, b))?.id;

/** Repeatable random numbers. */
export function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A simulation on the real map, with shortcuts for the tests. */
export async function createHarness() {
  const physics = await PhysicsWorld.create(manifest.bounds, manifest.terrain);
  for (const t of tiles) physics.addTile(t);
  const sim = new Simulation(physics, roads, manifest.spawn);
  return {
    sim,
    /** Puts the player on the sidewalk, beside the parked car. */
    walkToCar(): void {
      const { x, z } = sim.car.body.translation();
      const px = x + Math.cos(sim.car.heading) * 2, pz = z - Math.sin(sim.car.heading) * 2;
      sim.player.place(px, physics.terrain.heightAt(px, pz), pz, 0);
    },
    run(seconds: number, intent: Partial<Intent>): void {
      for (let i = 0; i < seconds / FIXED_STEP; i++) sim.step(FIXED_STEP, { ...idle, ...intent });
    },
    carAt: () => sim.car.body.translation(),
    playerAt: () => sim.player.body.translation(),
  };
}

export type Harness = Awaited<ReturnType<typeof createHarness>>;
