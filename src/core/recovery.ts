import { LOOK_KEYS, cleanLook, cleanNick } from '../../shared/look.ts';
import type { Profile } from '../net/connection.ts';
import { cleanPocket } from './pocket.ts';
import type { Pocket } from './pocket.ts';

/*
 * The progress of a player as a text to keep, because there are no accounts. The pictures of
 * the album do not fit in it: only which ones were taken, so that nobody is paid twice.
 */
const MARK = 'TERRA1';
/** Much more than a code ever needs. */
const LONGEST = 20_000;

export interface Progress { profile: Profile; pocket: Pocket }

/** Tells a code with a missing or a changed letter. */
function checkOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36).padStart(7, '0');
}

async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function makeCode({ profile, pocket }: Progress): Promise<string> {
  const { photos, ...rest } = pocket;
  // By name, because new parts of the look may come between the others.
  const look = Object.fromEntries(LOOK_KEYS.filter((k) => profile.look[k]).map((k) => [k, profile.look[k]]));
  const bytes = await through(new TextEncoder().encode(JSON.stringify({ nick: profile.nick, look, pocket: { ...rest, photos: Object.keys(photos) } })), new CompressionStream('deflate-raw'));
  const body = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  return `${MARK}.${checkOf(body)}.${body}`;
}

/** Null when it is not a whole code. `picture` takes the place of those that stayed in the other browser. */
export async function readCode(text: string, picture: string): Promise<Progress | null> {
  if (text.length > LONGEST) return null;
  // Messages break long lines.
  const [mark, check, body, more] = text.replace(/\s/g, '').split('.');
  if (mark !== MARK || !body || more !== undefined || check !== checkOf(body)) return null;
  try {
    const bytes = Uint8Array.from(atob(body.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const saved = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw')))) as { nick?: unknown; look?: unknown; pocket?: Record<string, unknown> } | null;
    const nick = cleanNick(saved?.nick), pocket = saved?.pocket;
    if (!nick || typeof pocket !== 'object' || pocket === null) return null;
    const photos = Array.isArray(pocket['photos']) ? pocket['photos'].filter((p): p is string => typeof p === 'string') : [];
    return { profile: { nick, look: cleanLook(saved!.look) }, pocket: cleanPocket({ ...pocket, photos: Object.fromEntries(photos.map((p) => [p, picture])) }) };
  } catch {
    return null;
  }
}

/** Pictures that this browser already has stay. */
export function keepPictures(next: Pocket, now: Pocket): void {
  for (const id of Object.keys(next.photos)) next.photos[id] = now.photos[id] ?? next.photos[id]!;
}
