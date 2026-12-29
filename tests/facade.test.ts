import type { IncomingMessage } from 'node:http';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseRecords } from '../shared/facade.ts';
import type { FacadeRecords } from '../shared/facade.ts';
import { isLocal } from '../server/survey.ts';
import { convert } from '../tools/map/convert.ts';
import { options, response, square, way } from './fixtures.ts';

const outline = (x: number, z: number, size: number) => square(x, z, size).slice(0, -1);
const build = (records: FacadeRecords, fill = false, ...elements: Parameters<typeof response>) => {
  const { tiles, report } = convert(response(...elements), { ...options, records, fillEmptyLots: fill });
  return { buildings: tiles.flatMap((t) => t.buildings), report };
};

describe('records', () => {
  it('decide the look of a building', () => {
    const { buildings, report } = build(
      { w700: { kind: 'shop', floors: 3, wall: '#4f7fa8', entrance: 'glass', trade: 'PADARIA', source: 'memory' } },
      false, way(square(40, 12, 10), { building: 'house', 'building:levels': '1' }, 700),
    );
    expect(buildings[0]).toMatchObject({ use: 'shop', trade: 'PADARIA', height: 10.2, heightSource: 'record', facade: { floors: 3, wall: '#4f7fa8', entrance: 'glass' } });
    expect(report.records).toEqual({ used: 1, unused: [] });
  });

  it('remove what does not exist, and add what is missing', () => {
    const { buildings } = build(
      { w701: { kind: 'empty', source: 'visit' }, mabc: { kind: 'public', floors: 2, source: 'memory', ring: outline(60, 40, 15) } },
      false, way(square(40, 12, 10), { building: 'yes' }, 701),
    );
    expect(buildings.map((b) => [b.id, b.use, b.generated ?? false])).toEqual([['mabc', 'public', false]]);
  });

  it('keep the other invented buildings where they were', () => {
    // The same streets both times, or the ids would change.
    const data = response();
    const lots = (records: FacadeRecords) => convert(data, { ...options, records, fillEmptyLots: true }).tiles.flatMap((t) => t.buildings);
    const before = lots({});
    const chosen = before.filter((b) => b.use !== 'wall' && !before.some((w) => w.id === `${b.id}w`));
    const [first, second] = chosen;
    const ring = (b: (typeof before)[number]): [number, number][] => b.outer.map(([x, , z]) => [x, z]);
    const after = lots({ [first!.id]: { kind: 'house', floors: 2, source: 'memory', ring: ring(first!) }, [second!.id]: { kind: 'empty', source: 'memory', ring: ring(second!) } });
    expect(after.map((b) => b.id).sort()).toEqual(before.map((b) => b.id).filter((id) => id !== second!.id).sort());
    const kept = after.find((b) => b.id === first!.id)!;
    expect(kept.facade?.floors).toBe(2);
    expect(kept.generated).toBeUndefined();
  });

  it('that match nothing are reported', () => {
    expect(build({ w999: { kind: 'house', source: 'memory' } }).report.records).toEqual({ used: 0, unused: ['w999'] });
  });

  it('are checked before they are used', () => {
    const ok = { kind: 'house', source: 'memory' };
    expect(parseRecords({ w1: { ...ok, extra: 1 } })).toEqual({ w1: ok });
    for (const bad of [{ kind: 'castle' }, { floors: 0 }, { floors: 1.5 }, { wall: 'red' }, { roof: 'straw' }, { source: 'google' }, { trade: 'A'.repeat(40) }, { ring: [[0, 0], [1, 1]] }]) {
      expect(() => parseRecords({ w1: { ...ok, ...bad } }), JSON.stringify(bad)).toThrow();
    }
    expect(() => parseRecords({ '__proto__x': ok })).toThrow();
    expect(() => parseRecords({ m1: ok })).toThrow();
  });

  it('of the project are valid', () => {
    expect(() => parseRecords(JSON.parse(readFileSync(new URL('../tools/map/facades.json', import.meta.url), 'utf8')))).not.toThrow();
  });
});

it('only a page on this computer can write records', () => {
  const from = (remoteAddress: string, headers: Record<string, string>): boolean => isLocal({ socket: { remoteAddress }, headers } as unknown as IncomingMessage);
  expect(from('::1', { host: 'localhost:5173', origin: 'http://localhost:5173' })).toBe(true);
  expect(from('127.0.0.1', { host: '127.0.0.1:5173' })).toBe(true);
  expect(from('192.168.0.9', { host: 'localhost:5173' })).toBe(false);
  expect(from('::1', { host: 'localhost:5173', origin: 'https://example.com' })).toBe(false);
  expect(from('::1', { host: 'example.com' })).toBe(false);
});
