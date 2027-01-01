import { beforeAll, describe, expect, it } from 'vitest';
import { INSTRUMENT_KINDS } from '../shared/samba.ts';
import { Activities } from '../src/core/activities.ts';
import type { Input } from '../src/controls/input.ts';
import type { Period } from '../src/core/dayCycle.ts';
import { cleanPocket } from '../src/core/pocket.ts';
import type { Simulation } from '../src/core/simulation.ts';
import { Adventures } from '../src/play/adventures.ts';
import { COURSES, Run, medalOf, trialPrize } from '../src/play/courses.ts';
import { MatchClient } from '../src/play/matchClient.ts';
import { CHART, Hat, Rhythm, makeChart, rhythmPrize, songFor } from '../src/play/music.ts';
import { AZULEJOS, CLUES_A_DAY, PHOTO_QUESTS, cluesOf, findClues } from '../src/play/quests.ts';
import { PLACE_STOPS, Taxi } from '../src/play/taxi.ts';
import { BUS, BUS_STOPS, TRIP, busAt } from '../src/world/busLine.ts';
import { castOf } from '../src/world/cast.ts';
import { FAIR, FLOCKS, STAGE, STALL, beside } from '../src/world/events.ts';
import { findSpots } from '../src/world/spots.ts';
import { insideRing } from '../src/world/polygon.ts';
import { findWalkways, walkAt } from '../src/world/walkways.ts';
import type { Pace } from '../src/world/walkways.ts';
import { createRoadHit } from '../src/world/roadIndex.ts';
import { createHarness, insideBuilding, roads, tiles } from './harness.ts';

let sim: Simulation;
const spots = findSpots(tiles), clues = findClues(tiles);
beforeAll(async () => {
  ({ sim } = await createHarness());
});

describe('music', () => {
  const crowd = { playing: true, listeners: 2, parts: 1, x: 0, z: 0, period: 'Tarde' };

  it('pays more with more people and more instruments, until the place gave all it had', () => {
    expect(Hat.tip({ listeners: 3, parts: 3 })).toBeGreaterThan(Hat.tip({ listeners: 0, parts: 1 }));
    const hat = new Hat(), got = Array.from({ length: 400 }, () => hat.update(1, crowd));
    expect(got.filter((t) => t === null)).toHaveLength(1);
    expect(got.filter((t) => t)).toHaveLength(5);
    expect(Array.from({ length: 30 }, () => hat.update(1, { ...crowd, x: 100 })).some((t) => t)).toBe(true);
    expect(Array.from({ length: 30 }, () => hat.update(1, { ...crowd, playing: false })).some((t) => t !== 0)).toBe(false);
  });

  it('has a challenge that can be won with every instrument', () => {
    for (const kind of INSTRUMENT_KINDS) {
      for (let times = 0; times < 6; times++) {
        const notes = makeChart(songFor(kind, times), kind, 1000.3);
        expect(notes.length, kind).toBeGreaterThan(8);
        expect(notes.length, kind).toBeLessThan(100);
        expect(notes[0]!.time).toBeGreaterThanOrEqual(1000.3 + CHART.lead - 0.001);
      }
      const game = new Rhythm(kind, songFor(kind, 0), 50);
      for (const n of game.notes) expect(game.hit(n.digit, n.time + 0.03)).toBe(n);
      expect(game.score).toBe(100);
      expect(rhythmPrize(game.score)).toBeGreaterThan(0);
      const lazy = new Rhythm(kind, songFor(kind, 0), 50);
      expect(lazy.update(1000)).toBe(true);
      expect(lazy.score).toBe(0);
    }
  });
});

describe('courses', () => {
  it('only go through places where somebody fits', () => {
    for (const { id, points } of COURSES) for (const [x, z] of points) expect(sim.freeGround(x, z), `${id} ${x},${z}`).not.toBeNull();
  });

  it('count every point in order, and pay once for each medal', () => {
    const [course] = COURSES, run = new Run(course!, 10);
    const last = course!.points.at(-1)!;
    run.update(last[0], last[1], 11);
    expect(run.time).toBeNull();
    course!.points.forEach(([x, z], i) => run.update(x, z, 12 + i));
    expect(run.time).toBeGreaterThan(0);
    expect(medalOf(course!, 1)).toBe(0);
    expect(trialPrize(course!, 1, undefined)).toBeGreaterThan(0);
    expect(trialPrize(course!, 1, 1)).toBe(0);
  });
});

describe('things to find', () => {
  it('are where somebody can go', () => {
    for (const { id, x, z } of AZULEJOS) expect(sim.freeGround(x, z), id).not.toBeNull();
    for (const { name, at } of clues) expect(Math.abs(sim.physics.terrain.heightAt(at.x, at.z) - at.y), name).toBeLessThan(1.4);
  });

  it('are the same treasure for everybody, and another on the next day', () => {
    expect(cluesOf(20_000, clues)).toEqual(cluesOf(20_000, clues));
    expect(new Set(cluesOf(20_000, clues)).size).toBe(CLUES_A_DAY);
    expect(new Set(Array.from({ length: 10 }, (_, d) => cluesOf(20_000 + d, clues).map((c) => c.name).join()))).not.toHaveProperty('size', 1);
    expect(new Set(PHOTO_QUESTS.map((q) => q.id)).size).toBe(PHOTO_QUESTS.length);
  });
});

describe('the taxi', () => {
  it('takes somebody and is paid', () => {
    const taxi = new Taxi(PLACE_STOPS(clues, roads), () => 0.4);
    taxi.start(-360, 247);
    const from = taxi.goal!;
    expect(taxi.update(2, from.x, from.z, 8)).toBeNull();
    expect(taxi.update(2, from.x, from.z, 0)?.kind).toBe('aboard');
    const to = taxi.goal!;
    expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(80);
    expect(taxi.update(2, to.x, to.z, 0)).toMatchObject({ kind: 'paid' });
    expect(taxi.fare?.aboard).toBe(false);
  });
});

describe('the city by the clock', () => {
  it('has a bus that stays on the streets and stops everywhere', () => {
    const hit = createRoadHit(), stops = new Set<number>();
    let before = busAt(0)!;
    for (let t = 0; t < TRIP; t += 0.1) {
      const bus = busAt(t);
      if (!bus) continue;
      if (t && before) expect(Math.hypot(bus.x - before.x, bus.z - before.z)).toBeLessThan(1.2);
      before = bus;
      if (bus.stop !== null) stops.add(bus.stop);
      roads.nearest(bus.x, bus.z, hit, (r) => r.use === 'vehicle');
      expect(hit.distance).toBeLessThan(1.5);
      const cos = Math.cos(bus.heading), sin = Math.sin(bus.heading);
      for (const x of [-BUS.halfWidth, BUS.halfWidth]) for (const z of [-BUS.halfLength, BUS.halfLength]) expect(insideBuilding(bus.x + cos * x + sin * z, bus.z - sin * x + cos * z)).toBeUndefined();
    }
    expect(stops.size).toBe(BUS_STOPS.length);
    expect(busAt(TRIP - 1)).toBeNull();
    expect(busAt(TRIP * 9 + 20)!.x).toBeCloseTo(busAt(20)!.x);
  });

  it('has people who walk on the sidewalks, and others at the right hours', () => {
    const ways = findWalkways(tiles, (x, z) => sim.freeGround(x, z)), pace: Pace = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };
    expect(ways.length).toBeGreaterThan(60);
    for (const way of ways) {
      walkAt(way, 1.2, 33, pace);
      const { x, z } = pace;
      walkAt(way, 1.2, 33.1, pace);
      expect(Math.hypot(pace.x - x, pace.z - z)).toBeLessThan(0.2);
    }
    const cast = castOf(spots, ways, (x, z) => sim.freeGround(x, z) ?? 0, 30);
    expect(new Set(cast.map((r) => r.id)).size).toBe(cast.length);
    const present = (p: Period) => cast.filter((r) => r.at(1000, p, pace));
    expect(present('Tarde').filter((r) => r.music)).toHaveLength(STAGE.places.length);
    expect(present('Manhã').filter((r) => r.music)).toHaveLength(0);
    expect(present('Noite').filter((r) => r.perch).length).toBeGreaterThan(8);
    expect(present('Tarde').filter((r) => r.perch)).toHaveLength(0);
    // The same for everybody.
    expect(castOf(spots, ways, () => 0, 30).map((r) => r.look)).toEqual(cast.map((r) => r.look));
  });

  it('has room for the fair, the roda and the pigeons', () => {
    const paving = tiles.flatMap((t) => t.paving), onWay = ({ x, z }: { x: number; z: number }) => paving.some((p) => p.color === 'stone' && insideRing(x, z, p.ring));
    for (const stall of FAIR) {
      for (const [along, out] of [[0, -0.95], [0, 0], [1, 0], [-1, 0], [0, 1.15], [0.95, 1], [-0.95, 1]] as const) {
        const { x, z } = beside(stall, along, out);
        expect(sim.freeGround(x, z), `${stall.name} ${along},${out}`).not.toBeNull();
      }
      // The tents stay on the grass, and only the customers are on the way.
      for (const along of [-STALL.side, 0, STALL.side]) for (const out of [-STALL.back, STALL.front]) expect(onWay(beside(stall, along, out)), stall.name).toBe(false);
      expect(onWay(beside(stall, 0, 1.3)), stall.name).toBe(true);
    }
    for (const [x, z] of [...STAGE.places, ...FLOCKS]) expect(sim.freeGround(x, z)).not.toBeNull();
  });

  it('knows the tables of the bar', () => {
    expect(spots.tables).toHaveLength(5);
    expect(spots.boards.length).toBeGreaterThan(5);
    expect(spots.boards.length).toBeLessThanOrEqual(32);
    spots.boards.forEach((_, i) => expect(spots.perches.filter((p) => p.table === i)).toHaveLength(4));
  });
});

describe('adventures', () => {
  async function game() {
    const { sim } = await createHarness(), pocket = cleanPocket({ money: 500 }), told: string[] = [], pressed = new Set<string>(), held = new Set<string>();
    const state = { now: 1_800_000_000_000 };
    const input = {
      consume: (c: string) => pressed.delete(c), isDown: (c: string) => held.has(c), stick: { x: 0, y: 0 },
      consumeDigit: () => [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => pressed.delete(`Digit${n}`)) ?? 0,
    } as unknown as Input;
    const common = { sim, spots, pocket, isCarBusy: () => false, notify: (t: string) => void told.push(t), play: () => {}, strum: () => {} };
    const act = new Activities({ ...common, places: [], songNear: () => 0, isTaken: () => false });
    const matches = new MatchClient(() => {}, () => state.now, () => 'Ana');
    const more = new Adventures({ ...common, clues, stops: PLACE_STOPS(clues, roads), matches, clock: () => state.now, period: () => 'Tarde', rain: () => 0, openShops: () => spots.shops.filter((s) => s.delivers), neighbours: () => [], listeners: () => 2, partsNear: () => [], offers: () => [] }, act);
    act.extras = more;
    const wait = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.05) {
        state.now += 50;
        act.update(0.05, '');
        more.update(0.05);
      }
    };
    const press = (code: string): void => {
      pressed.add(code);
      act.step(input, 0.05);
      pressed.clear();
      wait(0.05);
    };
    const choose = (label: string): void => {
      const i = act.sheet!.options.findIndex((o) => o.label === label);
      expect(i, `${label} in ${act.sheet!.options.map((o) => o.label).join()}`).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(9);
      press(`Digit${i + 1}`);
    };
    const go = (x: number, z: number): void => sim.player.place(x, sim.freeGround(x, z) ?? sim.physics.terrain.heightAt(x, z), z, 0);
    return { sim, pocket, told, act, matches, more, wait, press, choose, go, held, input };
  }

  it('runs against the clock from the phone', async () => {
    const g = await game(), course = COURSES.find((c) => c.onFoot)!;
    g.press('KeyT');
    g.choose('Desafios');
    g.choose('Contra o relógio');
    g.choose(course.name);
    expect(g.act.goal?.text).toBe('Largada');
    g.go(...course.points[0]!);
    g.wait(1);
    expect(g.more.frozen).toBe(true);
    g.wait(3);
    expect(g.more.frozen).toBe(false);
    for (const p of course.points) {
      g.go(...p);
      g.wait(0.1);
    }
    expect(g.pocket.records[`trial:${course.id}`]).toBeGreaterThan(0);
    expect(g.pocket.money).toBeGreaterThan(500);
    expect(g.more.gates).toHaveLength(0);
  });

  it('finds tiles and the treasure of the day', async () => {
    const g = await game(), [tile] = AZULEJOS;
    g.go(tile!.x, tile!.z);
    g.wait(0.1);
    expect(g.pocket.tiles).toEqual([tile!.id]);
    expect(g.act.sheet?.detail).toContain(tile!.story);
    g.act.close();
    g.press('KeyT');
    g.choose('Desafios');
    g.choose('Tesouro de hoje');
    g.act.close();
    for (const clue of cluesOf(g.pocket.hunt.day, clues)) {
      g.go(clue.at.x, clue.at.z);
      const asks = g.more.offerings().filter((o) => o.title === 'Procurar a pista');
      asks.sort((a, b) => Math.hypot(a.at.x - clue.at.x, a.at.z - clue.at.z) - Math.hypot(b.at.x - clue.at.x, b.at.z - clue.at.z))[0]!.act();
    }
    expect(g.pocket.hunt.found).toBe(CLUES_A_DAY);
    expect(g.told.at(-1)).toContain('tesouro');
  });

  it('plays a whole game of dominoes with the people of the bar', async () => {
    const g = await game();
    g.sim.sit(spots.perches.find((p) => p.table === 0)!);
    g.press('KeyF');
    g.press('KeyF');
    g.wait(0.2);
    expect(g.more.table?.domino).toBeDefined();
    expect(g.pocket.money).toBe(495);
    for (let i = 0; i < 4000 && g.matches.mine?.phase === 'on'; i++) {
      const can = g.more.special!.findIndex((a) => !a.off && a.key !== 'E');
      if (can >= 0) g.press(`Digit${can + 1}`);
      g.wait(0.2);
    }
    expect(g.matches.mine?.phase).not.toBe('on');
  });

  it('plays pool with the mouse and the space bar', async () => {
    const g = await game(), [table] = spots.tables;
    g.go(table!.x, table!.z);
    g.more.offerings().find((o) => o.title === 'Jogar sinuca')!.act();
    g.more.offerings().find((o) => o.title.startsWith('Jogar com'))!.act();
    g.wait(0.1);
    for (let i = 0; i < 600 && !g.more.myShot; i++) g.wait(0.1);
    expect(g.more.myShot).toBe(true);
    const { n = 0 } = g.matches.mine!.pool!.shot ?? {};
    g.held.add('Space');
    for (let i = 0; i < 20; i++) g.act.step(g.input, 0.05);
    expect(g.more.hud.gauge).toBeGreaterThan(0.5);
    g.held.clear();
    g.act.step(g.input, 0.05);
    expect(g.matches.mine!.pool!.shot!.n).toBeGreaterThan(n);
    g.press('KeyE');
    expect(g.more.table).toBeNull();
  });

  it('asks for the price of an instrument once, and earns tips', async () => {
    const g = await game();
    g.press('KeyG');
    g.choose('Cuíca');
    expect(g.pocket).toMatchObject({ money: 420, owned: ['instrument:cuica'] });
    g.act.song = songFor('cuica', 0);
    g.wait(40);
    expect(g.pocket.money).toBeGreaterThan(420);
    g.press('KeyF');
    expect(g.more.rhythm).not.toBeNull();
    g.wait(45);
    expect(g.more.rhythm).toBeNull();
  });
});
