import { describe, expect, it } from 'vitest';
import { gearAt } from '../src/audio/sound.ts';
import { wrapText } from '../src/render/labels.ts';
import { placeAt, streetNames } from '../src/ui/cityMap.ts';
import { SurroundingsIndex } from '../src/world/surroundingsIndex.ts';
import { tiles } from './harness.ts';

const width = (text: string): number => text.length;

describe('interface and sounds', () => {
  it('breaks what people say into lines', () => {
    expect(wrapText('bom dia para todos', 8, width)).toEqual(['bom dia', 'para', 'todos']);
    expect(wrapText('kkkkkkkkkkkkkk sim', 6, width)).toEqual(['kkkkkk', 'kkkkkk', 'kk sim']);
  });

  it('writes each street once, never upside down', () => {
    const names = streetNames(tiles.flatMap((t) => t.roads));
    expect(names.map((n) => n.name)).toContain('Rua Cesário Mota');
    expect(new Set(names.map((n) => n.name)).size).toBe(names.length);
    for (const { angle } of names) expect(Math.abs(angle)).toBeLessThanOrEqual(Math.PI / 2 + 1e-6);
  });

  it('changes gears as the car gets faster', () => {
    expect([0, 6, -6, 12, 25].map((v) => gearAt(v).gear)).toEqual([1, 2, 2, 3, 5]);
    for (let v = 0; v < 45; v++) expect(gearAt(v).turn).toBeLessThanOrEqual(1);
  });

  it('knows the ground and the trees', () => {
    const around = new SurroundingsIndex(tiles);
    // The garden of the Fórum Velho, and the middle of Rua Cesário Mota.
    expect(around.leafiness(-338, 300)).toBeGreaterThan(0.5);
    expect(around.isSoft(-363.34, 253.62)).toBe(false);
    expect(around.leafiness(9999, 0)).toBe(0);
  });
});

describe('places', () => {
  it('knows where somebody arrived, and nothing on the way', () => {
    expect(placeAt(-338, 283)).toBe('Praça Frei Baraúna');
    expect(placeAt(-50, -4)).toBe('Catedral');
    expect(placeAt(-14, 30)).toBe('Praça Cel. Fernando Prestes');
    expect(placeAt(-130, 90)).toBe('');
  });
});
