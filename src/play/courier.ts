import type { Door, Shop } from '../world/spots.ts';

/** How close the bicycle has to be, and how slow. */
const REACH = 7;
const SLOW = 2;
const STOP = 0.7;
/** Doors of one round, and how far they are from the shop at least. */
const STOPS = 3;
const NEAREST = 45;
/** What is added for each round after the first, up to some, in reais. */
const STREAK = 2;
const LONGEST_STREAK = 5;
/** Nobody wants to go out in the rain. */
const WET_PAY = 1.5;

export interface Order { door: Door; pay: number }
export interface Round { shop: Pick<Shop, 'name' | 'x' | 'y' | 'z'>; orders: Order[]; total: number; limit: number; left: number; picked: boolean }
export type CourierEvent = { kind: 'picked'; round: Round } | { kind: 'paid'; amount: number; tip: number; wet: boolean; name: string; more: number } | null;

/** Work with a bicycle: three orders from one shop, one round after the other. */
export class Courier {
  round: Round | null = null;
  rounds = 0;
  private wait = 0;
  private readonly shops: () => readonly Shop[];
  private readonly doors: readonly Door[];
  private readonly random: () => number;

  /** `shops` are those that are open now. */
  constructor(shops: () => readonly Shop[], doors: readonly Door[], random: () => number = Math.random) {
    this.shops = shops;
    this.doors = doors;
    this.random = random;
  }

  get on(): boolean {
    return this.round !== null;
  }

  start(x: number, z: number): void {
    this.rounds = 0;
    this.next(x, z);
  }

  stop(): void {
    this.round = null;
  }

  private next(x: number, z: number): void {
    const last = this.round?.shop.name;
    // One of the closest, and never the same twice.
    const near = this.shops().filter((s) => s.name !== last).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 3);
    const shop = near[Math.floor(this.random() * near.length)]!;
    const far = this.doors.filter((d) => Math.hypot(d.x - shop.x, d.z - shop.z) > NEAREST), orders: Order[] = [];
    while (orders.length < STOPS && far.length) {
      const door = far.splice(Math.floor(this.random() * far.length), 1)[0]!;
      orders.push({ door, pay: Math.round(6 + Math.hypot(door.x - shop.x, door.z - shop.z) / 30) + STREAK * Math.min(LONGEST_STREAK, this.rounds) });
    }
    // The way from one door to the closest next one.
    let way = 0, at: { x: number; z: number } = shop;
    const rest = orders.map((o) => o.door);
    while (rest.length) {
      rest.sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
      const to = rest.shift()!;
      way += Math.hypot(to.x - at.x, to.z - at.z);
      at = to;
    }
    const limit = Math.round(25 + way / 4.5);
    this.round = { shop, orders, total: orders.length, limit, left: limit, picked: false };
    this.wait = 0;
  }

  /** The closest door, or the shop. */
  private target(x: number, z: number): { order: Order | null; name: string; x: number; y: number; z: number } | null {
    const { round } = this;
    if (!round) return null;
    if (!round.picked) return { order: null, ...round.shop };
    const order = [...round.orders].sort((a, b) => Math.hypot(a.door.x - x, a.door.z - z) - Math.hypot(b.door.x - x, b.door.z - z))[0]!;
    return { order, ...order.door };
  }

  goal(x: number, z: number): { x: number; y: number; z: number; text: string } | null {
    const to = this.target(x, z);
    return to && { x: to.x, y: to.y, z: to.z, text: to.order ? `Entregar: ${to.name}` : `Buscar: ${to.name}` };
  }

  update(dt: number, x: number, z: number, speed: number, rain: number): CourierEvent {
    const { round } = this, to = this.target(x, z);
    if (!round || !to) return null;
    if (round.picked) round.left = Math.max(0, round.left - dt);
    this.wait = Math.hypot(to.x - x, to.z - z) < REACH && speed < SLOW ? this.wait + dt : 0;
    if (this.wait < STOP) return null;
    this.wait = 0;
    if (!to.order) {
      round.picked = true;
      return { kind: 'picked', round };
    }
    round.orders.splice(round.orders.indexOf(to.order), 1);
    const wet = rain > 0.2, tip = round.left > 0 ? Math.round(1 + 4 * (round.left / round.limit)) : 0;
    const amount = Math.round(to.order.pay * (wet ? WET_PAY : 1)) + tip, more = round.orders.length;
    if (!more) {
      this.rounds++;
      this.next(x, z);
    }
    return { kind: 'paid', amount, tip, wet, name: to.name, more };
  }
}
