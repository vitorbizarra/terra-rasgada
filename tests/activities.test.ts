import { Matrix4, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOK } from '../shared/look.ts';
import { PROTOCOL, STATE_LENGTH, isState } from '../shared/protocol.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { INSTRUMENT_KINDS, SONGS } from '../shared/samba.ts';
import { ACTS, CHORDS, ITEMS, POSTURES, isStrum, readGesture, readStrum, strumCode, writeGesture } from '../shared/things.ts';
import { Room } from '../server/room.ts';
import { pluck } from '../src/audio/strings.ts';
import type { Input } from '../src/controls/input.ts';
import { Activities } from '../src/core/activities.ts';
import type { World } from '../src/core/activities.ts';
import { cleanPocket } from '../src/core/pocket.ts';
import { corners, placer } from '../src/landmarks/placement.ts';
import { landmarkModel } from '../src/landmarks/models.ts';
import { heldGeometry } from '../src/render/heldItems.ts';
import { PlayerModel } from '../src/render/playerModel.ts';
import { PLACE_NAMES } from '../src/ui/cityMap.ts';
import { photoName } from '../src/ui/photo.ts';
import { insideRing } from '../src/world/polygon.ts';
import { findSpots } from '../src/world/spots.ts';
import { createHarness, tiles } from './harness.ts';
import type { Harness } from './harness.ts';

const spots = findSpots(tiles);

/** The keys that the activities read, pressed once. */
function keys(...codes: string[]): Input {
  const pressed = new Set(codes);
  const consume = (c: string): boolean => pressed.delete(c);
  return {
    consume, isDown: (c: string) => codes.includes(c),
    consumeDigit: () => [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => consume(`Digit${n}`)) ?? 0,
  } as unknown as Input;
}

describe('spots of the city', () => {
  it('has a seat under every place to sit', () => {
    const tops = tiles.flatMap((t) => t.landmarks).flatMap((l) => landmarkModel(l.kind).parts.filter((p) => p.shape === 'prism').map((p) => {
      const points = corners(p).map(placer(l, p.turn));
      return { ring: points.filter((_, i) => i % 2 === 1), y: points[1]![1] };
    }));
    const benches = tiles.flatMap((t) => t.props.bench);
    expect(spots.perches.length).toBeGreaterThan(150);
    for (const p of spots.perches) {
      const chair = tops.some(({ ring, y }) => Math.abs(y - p.y) < 0.05 && insideRing(p.x, p.z, ring));
      const bench = benches.some(([x, y, z]) => Math.hypot(x - p.x, z - p.z) < 0.7 && Math.abs(p.y - y - 0.485) < 0.12);
      expect(chair || bench, `${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)}`).toBe(true);
    }
  });

  it('has shops and doors where somebody can stand', async () => {
    const { sim } = await createHarness();
    expect(spots.shops.map((s) => s.name)).toEqual(['Bar da esquina', 'Loja 24 horas', 'Café e lanches', 'Floricultura', 'Quiosque da praça']);
    expect(spots.doors.length).toBe(10);
    const room = sim as unknown as { groundBelow(x: number, y: number, z: number): number | null; canStand(x: number, y: number, z: number): boolean };
    for (const { name, x, y, z } of [...spots.shops, ...spots.doors]) {
      const ground = room.groundBelow(x, y + 1.2, z);
      expect(ground, name).not.toBeNull();
      expect(Math.abs(ground! - y), name).toBeLessThan(0.5);
      expect(room.canStand(x, ground!, z), name).toBe(true);
    }
  });
});

describe('activities', () => {
  let h: Harness;
  let act: Activities;
  let told: string[];
  let chords: number[];
  let near = 0;
  let world: World;
  const at = (p: { x: number; z: number }, away = 0): void => {
    h.sim.stand();
    h.sim.player.place(p.x + away, h.sim.physics.terrain.heightAt(p.x + away, p.z), p.z, 0);
  };
  const press = (...codes: string[]): void => act.step(keys(...codes));

  beforeEach(async () => {
    h = await createHarness();
    told = [];
    chords = [];
    near = 0;
    world = {
      sim: h.sim, spots, pocket: cleanPocket({ owned: INSTRUMENT_KINDS.map((k) => `instrument:${k}`) }), places: PLACE_NAMES,
      songNear: () => near, isTaken: () => false, isCarBusy: () => false, notify: (t) => told.push(t), play: () => {}, strum: (_, c) => chords.push(c),
    };
    act = new Activities(world, () => 0);
  });

  it('sits on a chair, and stands where it was', () => {
    const bench = spots.perches.find((p) => p.x < -340 && p.z > 255)!;
    at(bench, 0.9);
    const before = { ...h.playerAt() };
    act.update(0, '');
    expect(act.target?.name).toBe('Sentar');
    expect(act.interact(Infinity)).toBe(true);
    expect(act.gesture.posture).toBe('sit');
    h.run(0.5, {});
    const seat = h.sim.perch!;
    expect(Math.hypot(h.playerAt().x - seat.x, h.playerAt().z - seat.z)).toBeLessThan(0.01);
    // Moving is enough to stand.
    h.run(0.02, { forward: 1 });
    expect(h.sim.perch).toBeNull();
    expect(Math.hypot(h.playerAt().x - before.x, h.playerAt().z - before.z)).toBeLessThan(0.1);
  });

  it('leaves the chairs where somebody sits', () => {
    world.isTaken = () => true;
    at(spots.perches[0]!, 0.5);
    act.update(0, '');
    expect(act.target?.name ?? '').not.toBe('Sentar');
  });

  it('buys, drinks and throws away', () => {
    const shop = spots.shops.find((s) => s.name === 'Floricultura')!, cafe = spots.shops.find((s) => s.name === 'Café e lanches')!;
    at(cafe);
    act.update(0, '');
    expect(act.target?.name).toBe('Comprar');
    act.interact(Infinity);
    expect(act.sheet?.options.map((o) => o.label)).toEqual(['Café coado', 'Coxinha', 'Caldo de cana', 'Água']);
    press('Digit1');
    expect([act.money, act.gesture.item, act.sheet]).toEqual([45, 'coffee', null]);
    for (let i = 0; i < 4; i++) {
      press('KeyQ');
      expect(act.gesture.act).toBe('use');
      act.update(1.3, '');
    }
    expect(act.gesture).toMatchObject({ act: 'none', item: 'empty' });
    at(spots.bins[0]!, 0.6);
    act.update(0, '');
    expect(act.target?.name).toBe('Jogar fora');
    act.interact(Infinity);
    expect([act.money, act.gesture.item]).toEqual([46, 'none']);
    // Without money, nothing is sold.
    world.pocket.money = 3;
    at(shop);
    act.update(0, '');
    act.interact(Infinity);
    press('Digit1');
    expect([act.money, act.gesture.item]).toEqual([3, 'none']);
  });

  it('delivers something, on time', () => {
    press('KeyT');
    press('Digit2');
    const [first] = act.sheet!.options;
    const pay = Number(first!.note!.replace('R$ ', ''));
    press('Digit1');
    const { goal } = act;
    expect(goal?.text).toMatch(/^Buscar/);
    at(goal!);
    act.update(0, '');
    act.interact(Infinity);
    expect(act.gesture.item).toBe('parcel');
    expect(act.goal!.text).toMatch(/^Entregar/);
    // A delivery goes on inside a car.
    at(act.goal!);
    act.update(5, '');
    act.interact(Infinity);
    expect([act.money, act.goal, world.pocket.deliveries]).toEqual([50 + pay + 5, null, 1]);
  });

  it('plays chords, and songs by itself', () => {
    press('KeyG');
    expect(act.sheet!.options.length).toBe(INSTRUMENT_KINDS.length);
    press('Digit1');
    expect(act.gesture).toMatchObject({ act: 'play', item: 'guitar' });
    press('Digit3');
    press('Digit3', 'ShiftLeft');
    expect(chords).toEqual([2, 2 + CHORDS.length]);
    press('KeyQ');
    expect(act.song).toBe(1);
    // A number takes the player out of the song.
    press('Digit1');
    expect(act.song).toBe(0);
    press('KeyG');
    expect(act.gesture).toMatchObject({ act: 'none', item: 'none' });
  });

  it('has the timbal and the atabaque in the last keys of the menu', () => {
    for (const [key, item] of [['Digit8', 'timbal'], ['Digit9', 'atabaque']] as const) {
      press('KeyG');
      press(key);
      expect(act.gesture).toMatchObject({ act: 'play', item });
      press('Digit3');
      press('Digit4');
      press('KeyG');
    }
    expect(chords).toEqual([2, 2]);
  });

  it('beats the drums, and joins the song of who is near', () => {
    press('KeyG');
    press(`Digit${INSTRUMENT_KINDS.indexOf('agogo') + 1}`);
    press('Digit2', 'ShiftLeft');
    press('Digit3');
    expect(chords).toEqual([1]);
    near = 2;
    expect(act.special!.find((a) => a.key === 'Q')!.name).toBe('Entrar na roda');
    press('KeyQ');
    expect(act.song).toBe(2);
    expect(told.at(-1)).toContain(SONGS[1]!.name);
    // Only the songs with a part for it, and then none.
    press('KeyQ');
    press('KeyQ');
    press('KeyQ');
    expect(act.song).toBe(0);
    // This one has no agogô.
    near = 4;
    press('KeyQ');
    expect(act.song).toBe(1);
  });

  it('takes pictures, and calls the car', () => {
    press('KeyT');
    press('Digit1');
    expect(act.photo).toBe('front');
    press('KeyF');
    press('Space');
    expect([act.photo, act.takePhoto(), act.takePhoto()]).toEqual(['selfie', true, false]);
    press('KeyT');
    expect(act.photo).toBeNull();
    at({ x: -200, z: 215 });
    press('KeyT');
    press('Digit3');
    const p = h.playerAt(), c = h.carAt();
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(4);
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(45);
    expect(photoName('Praça Cel. Fernando Prestes', 21.5)).toBe('terra-rasgada-praca-cel-fernando-prestes-21h30.jpg');
  });

  it('pays once for each place', () => {
    for (const place of ['Catedral', 'Catedral', '', 'Outro lugar']) act.update(0, place);
    expect(act.money).toBe(60);
    for (const place of PLACE_NAMES) act.update(0, place);
    expect(act.money).toBe(60 + (PLACE_NAMES.length - 2) * 10 + 50);
    expect(cleanPocket(JSON.parse(JSON.stringify(world.pocket)))).toEqual(world.pocket);
    expect(cleanPocket({ money: -5, places: [1, 'a', 'a'], deliveries: 'x' })).toMatchObject({ money: 0, places: ['a'], deliveries: 0 });
  });
});

describe('gestures', () => {
  it('survive the network, whatever arrives', () => {
    for (const posture of POSTURES) for (const act of ACTS) for (const item of ITEMS) expect(readGesture(...writeGesture({ posture, act, item }))).toEqual({ posture, act, item });
    expect(readGesture(-1, 0.5, 4000)).toEqual({ posture: 'stand', act: 'none', item: 'none' });
    const state = Array<number>(STATE_LENGTH).fill(0);
    state[12] = 1;
    expect(isState(state)).toBe(true);
    for (let c = 0; c < CHORDS.length; c++) for (const touch of ['strum', 'pick'] as const) expect(readStrum(strumCode(c, touch))).toEqual({ chord: c, touch });
    for (const wrong of [-1, 0.5, CHORDS.length * 2, '1', null]) expect(isStrum(wrong)).toBe(false);
  });

  it('sends the chords to the others, and not too many', () => {
    const room = new Room();
    const enter = (key: string): { got: ServerMessage[]; say: (m: object, now?: number) => boolean } => {
      const got: ServerMessage[] = [];
      const session = room.connect({ send: (t) => got.push(JSON.parse(t) as ServerMessage) }, 0);
      const say = (m: object, now = 0): boolean => session.receive(JSON.stringify(m), now);
      say({ t: 'join', v: PROTOCOL, key: key.repeat(16), nick: key, look: {} });
      return { got, say };
    };
    const a = enter('a'), b = enter('b');
    for (let i = 0; i < 20; i++) expect(a.say({ t: 'strum', c: 3 })).toBe(true);
    expect(b.got.filter((m) => m.t === 'strum').length).toBe(12);
    expect(a.got.filter((m) => m.t === 'strum').length).toBe(0);
    expect(b.say({ t: 'strum', c: 99 })).toBe(false);
  });

  it('keep the hands within reach, and the feet on the ground', () => {
    const model = new PlayerModel({ ...DEFAULT_LOOK, backpack: LOOK.backpack.choices.findIndex(([id]) => id === 'guitar') });
    const spot = new Vector3(), inverse = new Matrix4();
    for (const posture of POSTURES) for (const act of ACTS) for (const item of ITEMS) {
      for (let i = 0; i < 40; i++) model.walk({ x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true }, 1 / 30, { posture, act, item });
      model.root.updateMatrixWorld(true);
      const bones = Object.fromEntries((model as unknown as { mesh: { skeleton: { bones: { matrixWorld: Matrix4 }[] } } }).mesh.skeleton.bones.map((b, i) => [i, b]));
      const why = `${posture} ${act} ${item}`;
      for (const [arm, forearm] of [[3, 5], [4, 6]] as const) {
        const elbow = new Vector3().setFromMatrixPosition(bones[forearm]!.matrixWorld);
        const hand = spot.set(0, -0.26, 0).applyMatrix4(bones[forearm]!.matrixWorld);
        expect(Number.isFinite(hand.x + elbow.x), why).toBe(true);
        // Not behind the back.
        inverse.copy(bones[1]!.matrixWorld).invert();
        expect(hand.clone().applyMatrix4(inverse).z, `${why} ${arm}`).toBeLessThan(0.16);
      }
      for (const shin of [9, 10]) {
        const foot = spot.set(0, -0.46, 0).applyMatrix4(bones[shin]!.matrixWorld);
        expect(foot.y, why).toBeGreaterThan(-0.12);
        expect(foot.y, why).toBeLessThan(0.55);
      }
    }
  });

  it('draws everything that goes in the hands', () => {
    for (const kind of [...ITEMS.slice(1), 'phone', 'stick', 'mallet'] as Parameters<typeof heldGeometry>[0][]) {
      const g = heldGeometry(kind);
      g.computeBoundingBox();
      const size = g.boundingBox!.getSize(new Vector3());
      expect(size.length(), kind).toBeGreaterThan(0.08);
      if (kind.toLowerCase().match(/umbrella|banner/)) expect(size.length(), kind).toBeLessThan(kind === 'banner' ? 2.5 : 2);
      else expect(size.length(), kind).toBeLessThan(['guitar', 'cavaco', 'timbal', 'atabaque'].includes(kind) ? 1.1 : kind === 'surdo' ? 0.8 : 0.6);
      expect(g.getAttribute('position').count, kind).toBeLessThan(1500);
    }
  });
});

describe('guitar', () => {
  it('is in tune', () => {
    for (const note of [40, 45, 52, 60, 67]) {
      const wave = pluck(note), f = 440 * 2 ** ((note - 69) / 12);
      // The best match of the wave with itself is one period later.
      const from = 4000, count = 6000;
      const match = (lag: number): number => {
        const whole = Math.floor(lag), part = lag - whole;
        let sum = 0;
        for (let i = from; i < from + count; i++) sum += wave[i]! * (wave[i + whole]! * (1 - part) + wave[i + whole + 1]! * part);
        return sum;
      };
      const period = 22_050 / f;
      let best = 0, most = -Infinity;
      for (let lag = period * 0.94; lag < period * 1.06; lag += 0.1) if (match(lag) > most) [best, most] = [lag, match(lag)];
      expect(Math.abs(1200 * Math.log2(period / best)), `note ${note}`).toBeLessThan(18);
      expect(Math.max(...wave)).toBeLessThan(1.2);
      expect(Math.abs(wave.at(-1)!)).toBeLessThan(0.01);
    }
  });
});
