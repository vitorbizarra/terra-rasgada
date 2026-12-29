import { MAP_FORMAT_VERSION } from '../../shared/mapFormat.ts';
import type { Manifest, Tile } from '../../shared/mapFormat.ts';

const MAP_URL = `${import.meta.env.BASE_URL}map/`;

async function loadJson<T extends { version: number }>(file: string): Promise<T> {
  const res = await fetch(MAP_URL + file);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  const data = (await res.json()) as T;
  if (data.version !== MAP_FORMAT_VERSION) throw new Error(`${file}: unsupported map version`);
  return data;
}

export const loadManifest = (): Promise<Manifest> => loadJson<Manifest>('manifest.json');
export const loadTile = (file: string): Promise<Tile> => loadJson<Tile>(file);
