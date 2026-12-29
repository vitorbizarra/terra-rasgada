import { DEFAULT_LOOK, cleanLook, cleanNick } from '../../shared/look.ts';
import type { Profile } from '../net/connection.ts';

const KEY = 'terra-rasgada:profile';

/** Nick and look of the last visit. Some browsers forbid the storage, and then they last until the page closes. */
export function loadProfile(): Profile {
  let saved: Partial<Profile> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Profile>;
  } catch {
    // Starts again with the default.
  }
  const nick = cleanNick(saved.nick) || `Visitante ${100 + Math.floor(Math.random() * 900)}`;
  return { nick, look: saved.look ? cleanLook(saved.look) : { ...DEFAULT_LOOK } };
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // Nothing to do: the game works without it.
  }
}
