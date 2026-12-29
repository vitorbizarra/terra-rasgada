import { BufferAttribute, BufferGeometry, Mesh, MeshLambertMaterial } from 'three';
import type { Tile } from '../../shared/mapFormat.ts';
import { landmarkModel } from '../landmarks/models.ts';
import type { EngravedText } from '../landmarks/parts.ts';
import type { AtlasStyle } from './textAtlas.ts';
import { TextAtlas } from './textAtlas.ts';
import { litAtNight } from './nightLight.ts';

/** Flat text: centre, direction that it faces (unit vector) and size. */
export interface Label {
  text: string;
  /** Key of the text of a landmark, which sets its own colours. */
  engraved?: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  width: number;
  height: number;
}

const SHOP_STYLES: AtlasStyle[] = [
  { background: '#b5342a', color: '#fff3dc' },
  { background: '#1f5f8b', color: '#ffffff' },
  { background: '#f2b632', color: '#3a2011' },
  { background: '#2d7a4b', color: '#fff8e6' },
  { background: '#f4ead6', color: '#a8482a' },
  { background: '#3a2a4f', color: '#ffd978' },
];
const ENGRAVED_STYLE: AtlasStyle = { background: '#f1ece0', color: '#7d7668' };
const STREET_STYLE: AtlasStyle = { background: '#17478f', color: '#ffffff' };

/** The same words can have other colours in another place. */
export const engravedKey = ({ text, background = ENGRAVED_STYLE.background, ink = ENGRAVED_STYLE.color }: EngravedText): string => `engraved/${text}/${background}/${ink}`;

/** The signs of the shops have some light of their own. */
const SIGN_GLOW = 'totalEmissiveRadiance += diffuseColor.rgb * 0.22 * night;';

export const PLATE = { width: 1.5, height: 0.32, y: 2.75 };

const short = (name: string): string =>
  name.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. ').replace(/^Praça /, 'Pça. ').replace(/^Travessa /, 'Tv. ')
    .replace('Coronel', 'Cel.').replace('Doutor', 'Dr.').replace('Professor', 'Prof.').replace('General', 'Gal.');

/** Shop signs and street plates, all in one texture. */
export class SignPainter {
  private readonly material: MeshLambertMaterial;
  private readonly atlas: TextAtlas;

  constructor(tiles: Tile[]) {
    const trades = new Set(tiles.flatMap((t) => t.buildings.map((b) => b.trade)).filter((t) => t !== undefined));
    const streets = new Set(tiles.flatMap((t) => t.signs.flatMap((s) => s.plates.map((p) => p.name))));
    const engraved = new Map(tiles.flatMap((t) => t.landmarks.flatMap((l) => landmarkModel(l.kind).texts ?? [])).map((t) => [engravedKey(t), t]));
    this.atlas = new TextAtlas([
      ...[...engraved].map(([key, { text, background, ink }]) => ({
        key,
        text,
        style: { background: background ?? ENGRAVED_STYLE.background, color: ink ?? ENGRAVED_STYLE.color },
      })),
      ...[...trades].map((text, i) => ({ key: `shop/${text}`, text, style: SHOP_STYLES[i % SHOP_STYLES.length]! })),
      ...[...streets].map((text) => ({ key: `street/${text}`, text: short(text), style: STREET_STYLE })),
    ]);
    this.material = litAtNight(new MeshLambertMaterial({ map: this.atlas.texture }), 'sign', SIGN_GLOW);
  }

  build(tile: Tile, shops: Label[]): Mesh | null {
    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const add = (key: string, l: Omit<Label, 'text'>): void => {
      const c = this.atlas.cell(key);
      const first = position.length / 3;
      // To the right of someone who looks at the sign.
      const rx = (l.nz * l.width) / 2;
      const rz = (-l.nx * l.width) / 2;
      for (const [sx, sy, u, v] of [[-1, -1, c.u0, c.v0], [1, -1, c.u1, c.v0], [1, 1, c.u1, c.v1], [-1, 1, c.u0, c.v1]] as const) {
        position.push(l.x + rx * sx, l.y + (sy * l.height) / 2, l.z + rz * sx);
        normal.push(l.nx, 0, l.nz);
        uv.push(u, v);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    for (const s of shops) add(s.engraved ?? `shop/${s.text}`, s);
    for (const s of tile.signs) {
      s.plates.forEach((p, i) => {
        const y = s.position[1] + PLATE.y - i * (PLATE.height + 0.04);
        // The plate is parallel to its street, and can be read from both sides.
        for (const side of [1, -1]) {
          const nx = Math.cos(p.heading) * side;
          const nz = -Math.sin(p.heading) * side;
          add(`street/${p.name}`, { x: s.position[0] + nx * 0.04, y, z: s.position[2] + nz * 0.04, nx, nz, width: PLATE.width, height: PLATE.height });
        }
      });
    }
    if (!index.length) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    return new Mesh(g, this.material);
  }
}
