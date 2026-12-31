import type { RoadIndex } from '../world/roadIndex.ts';
import { createRoadHit } from '../world/roadIndex.ts';

/** The places of the treasure are also where people take a taxi. */
export const PLACE_STOPS = (places: readonly { name: string; at: { x: number; y: number; z: number } }[], roads: RoadIndex): Stop[] => findStops(places.map(({ name, at }) => ({ name: name[0]!.toUpperCase() + name.slice(1), ...at })), roads);

export interface Stop { name: string; x: number; y: number; z: number; /** The closest point of the street. */ roadX: number; roadZ: number }
/** The car has to be this close to the stop, and almost still. */
const REACH = 9;
const STILL = 1.2;
const SHORTEST = 110;
const BOARDING = 1.2;

export interface Fare { from: Stop; to: Stop; pay: number; limit: number; left: number; aboard: boolean }
export type TaxiEvent = { kind: 'aboard'; fare: Fare } | { kind: 'paid'; amount: number; tip: number; fare: Fare };

/** Stops beside a street, for whoever drives. */
export function findStops(places: readonly { name: string; x: number; y: number; z: number }[], roads: RoadIndex): Stop[] {
  const hit = createRoadHit();
  return places.flatMap((p) => (roads.nearest(p.x, p.z, hit, (r) => r.use === 'vehicle') && hit.distance < 45 ? [{ name: p.name, x: p.x, y: p.y, z: p.z, roadX: hit.x, roadZ: hit.z }] : []));
}

/** Work with the own car: people who want to go somewhere. */
export class Taxi {
  fare: Fare | null = null;
  on = false;
  private wait = 0;
  private readonly stops: readonly Stop[];
  private readonly random: () => number;

  constructor(stops: readonly Stop[], random: () => number = Math.random) {
    this.stops = stops;
    this.random = random;
  }

  start(x: number, z: number): void {
    this.on = true;
    this.next(x, z);
  }

  stop(): void {
    this.on = false;
    this.fare = null;
  }

  private next(x: number, z: number): void {
    const near = [...this.stops].filter((s) => Math.hypot(s.roadX - x, s.roadZ - z) > 25).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 4);
    const from = near[Math.floor(this.random() * near.length)]!;
    const far = this.stops.filter((s) => Math.hypot(s.roadX - from.roadX, s.roadZ - from.roadZ) > SHORTEST);
    const to = far[Math.floor(this.random() * far.length)]!, way = Math.hypot(to.x - from.x, to.z - from.z), limit = Math.round(30 + way / 4);
    this.fare = { from, to, pay: Math.round(7 + way / 16), limit, left: limit, aboard: false };
    this.wait = 0;
  }

  /** Where to go now. */
  get goal(): { x: number; y: number; z: number; text: string } | null {
    const { fare } = this;
    if (!fare) return null;
    const stop = fare.aboard ? fare.to : fare.from;
    return { x: stop.roadX, y: stop.y, z: stop.roadZ, text: fare.aboard ? `Levar: ${stop.name}` : `Passageiro: ${stop.name}` };
  }

  update(dt: number, x: number, z: number, speed: number): TaxiEvent | null {
    const { fare } = this;
    if (!fare) return null;
    if (fare.aboard) fare.left = Math.max(0, fare.left - dt);
    const stop = fare.aboard ? fare.to : fare.from;
    this.wait = Math.hypot(stop.roadX - x, stop.roadZ - z) < REACH && Math.abs(speed) < STILL ? this.wait + dt : 0;
    if (this.wait < BOARDING) return null;
    this.wait = 0;
    if (!fare.aboard) {
      fare.aboard = true;
      return { kind: 'aboard', fare };
    }
    const tip = fare.left > 0 ? Math.round(2 + 6 * (fare.left / fare.limit)) : 0;
    this.next(x, z);
    return { kind: 'paid', amount: fare.pay + tip, tip, fare };
  }
}
