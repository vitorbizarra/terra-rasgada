import { onWall } from './placing.ts';
import type { PlacedLandmark, PlacedPaving, Places, Ring, XZ } from './placing.ts';

/*
 * Edifício Antares, Rua Doutor Arthur Martins, 63: concrete floors that step back as they
 * rise. The shape follows photos, and the position an aerial one. The measures are approximate.
 */

/** Rua Doutor Arthur Martins: `s` runs from Rua Santa Clara to the largo, and `d` to the south side. */
const M = (s: number, d: number): XZ => [Math.round((-36 - 0.877 * s + 0.48 * d) * 100) / 100, Math.round((226 + 0.48 * s + 0.877 * d) * 100) / 100];
const rect = (s0: number, s1: number, d0: number, d1: number): Ring => [M(s0, d0), M(s1, d0), M(s1, d1), M(s0, d1)];

/** Ends of the front, the line of the ground floor, and the back. */
const S = { from: 37, to: 62 };
const D = { street: 5.4, front: 9.6, back: 29.6 };
const forecourt = rect(S.from - 0.5, S.to + 1, D.street, D.front + 0.4);

export const ANTARES = {
  extraBuildings: [
    { id: 'x-antares', floorAt: M(49.5, D.front), ring: rect(S.from, S.to, D.front, D.back), height: 3.7, use: 'office', look: 'darkGlass' },
  ] satisfies Places['extraBuildings'],
  plazas: [forecourt] satisfies Ring[],
  designed: [forecourt] satisfies Ring[],
  landmarks: [onWall('antares', M(S.from, D.front), M(S.to, D.front), M(49.5, 17))] satisfies PlacedLandmark[],
  paving: [{ ring: forecourt, color: 'grey' }] satisfies PlacedPaving[],
};
