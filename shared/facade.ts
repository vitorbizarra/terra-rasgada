/**
 * Records of real buildings, filled in by hand on the page fichas.html and kept in
 * tools/map/facades.json. The pipeline turns them into buildings of the map.
 */
export const RECORD_KINDS = ['house', 'shop', 'apartments', 'office', 'warehouse', 'public', 'wall', 'empty'] as const;
/** `empty` means that nothing stands there. */
export type RecordKind = (typeof RECORD_KINDS)[number];

export const ROOFS = ['tile', 'flat', 'metal'] as const;
export type RoofKind = (typeof ROOFS)[number];

/** What the ground floor has towards the street. */
export const ENTRANCES = ['door', 'gate', 'glass', 'shutter', 'mixed'] as const;
export type Entrance = (typeof ENTRANCES)[number];

export const RECORD_SOURCES = ['memory', 'commons', 'visit', 'photo'] as const;

/** What the game needs to draw a building as its record says. */
export interface Facade {
  floors: number;
  /** Colours as #rrggbb. */
  wall?: string;
  accent?: string;
  roof?: RoofKind;
  entrance?: Entrance;
  awning?: boolean;
}

export interface FacadeRecord extends Partial<Facade> {
  kind: RecordKind;
  /** Kind of business, never a brand. Without it, a shop has no sign. */
  trade?: string;
  source: (typeof RECORD_SOURCES)[number];
  note?: string;
  /** Outline in metres, for the buildings that are in no data: drawn by hand, or invented before. */
  ring?: [x: number, z: number][];
}

export type FacadeRecords = Record<string, FacadeRecord>;

export const MAX_FLOORS = 40;
const COLOR = /^#[0-9a-f]{6}$/;
/** Ways and relations of OpenStreetMap, Overture, invented lots, and `m` for the ones drawn by hand. */
const ID = /^[wrogm][\w-]{1,80}$/;

const isOneOf = <T>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

/** Checks everything, because the text comes from a browser or from a file edited by hand. */
export function parseRecords(data: unknown): FacadeRecords {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('As fichas precisam ser um objeto.');
  return Object.fromEntries(
    Object.entries(data).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, value]) => [id, parseRecord(id, value)]),
  );
}

function parseRecord(id: string, value: unknown): FacadeRecord {
  const check = (ok: boolean, field: string): void => {
    if (!ok) throw new Error(`Ficha ${id}: ${field} inválido.`);
  };
  check(ID.test(id), 'identificador');
  check(typeof value === 'object' && value !== null, 'conteúdo');
  const { kind, floors, wall, accent, roof, entrance, awning, trade, source, note, ring } = value as Record<string, unknown>;
  check(isOneOf(RECORD_KINDS, kind), 'tipo');
  check(isOneOf(RECORD_SOURCES, source), 'fonte');
  check(floors === undefined || (Number.isInteger(floors) && (floors as number) >= 1 && (floors as number) <= MAX_FLOORS), 'número de andares');
  for (const color of [wall, accent]) check(color === undefined || (typeof color === 'string' && COLOR.test(color)), 'cor');
  check(roof === undefined || isOneOf(ROOFS, roof), 'telhado');
  check(entrance === undefined || isOneOf(ENTRANCES, entrance), 'entrada');
  check(awning === undefined || typeof awning === 'boolean', 'toldo');
  check(trade === undefined || (typeof trade === 'string' && trade.length > 0 && trade.length <= 24), 'ramo');
  check(note === undefined || (typeof note === 'string' && note.length <= 500), 'observação');
  const isPoint = (p: unknown): boolean => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v as number) < 5000);
  check(ring === undefined || (Array.isArray(ring) && ring.length >= 3 && ring.length <= 60 && ring.every(isPoint)), 'contorno');
  check(ring !== undefined || !/^[gm]/.test(id), 'contorno');
  const all = { kind, floors, wall, accent, roof, entrance, awning, trade, source, note, ring };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as unknown as FacadeRecord;
}
