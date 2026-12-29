import { distance, strip } from './placing.ts';
import type { PlacedPaving, Ring, StreetRules, XZ } from './placing.ts';

/*
 * Two open car parks on Rua Padre Luiz. The outlines come from OpenStreetMap and from the
 * aerial photo; the painted lines are plausible, not measured.
 */

/** Concrete yard. In OpenStreetMap it is only the lanes, which would look like a street. */
const YARD: Ring = [
  [-152, 17.5], [-160, 22.8], [-168.3, 27], [-177.7, 12], [-205, 25], [-199, 34], [-194.5, 31], [-183, 42], [-173.5, 44], [-154.5, 31.3], [-148, 25],
];
const ASPHALT: Ring = [[-146.8, 36.9], [-130.8, 62.1], [-153.4, 78.1], [-171.8, 52.3]];
/** Over the sidewalk. The part on the street is cut. */
const ENTRANCE: Ring = strip([-139, 57], [-131, 51.6], 6);

/** Lines between the cars, along a wall that has the yard on its right. */
function spaces(from: XZ, to: XZ, count: number, length = 4.8): PlacedPaving[] {
  const l = distance(from, to), dx = (to[0] - from[0]) / l, dz = (to[1] - from[1]) / l;
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = i * 2.5;
    const a: XZ = [from[0] + dx * s, from[1] + dz * s];
    return { ring: strip(a, [a[0] - dz * length, a[1] + dx * length], 0.1), color: 'white' };
  });
}

export const CAR_PARKS = {
  streets: { w916313647: { hidden: true }, w916313648: { hidden: true } } satisfies Record<string, StreetRules>,
  /** Neither buildings nor trees go here. */
  areas: [YARD, ASPHALT],
  paving: [
    { ring: YARD, color: 'grey' }, { ring: ASPHALT, color: 'asphalt' }, { ring: ENTRANCE, color: 'grey' },
    ...spaces([-202.6, 24.3], [-180, 13.6], 9),
    ...spaces([-170.6, 52.2], [-147.6, 38], 10),
    ...spaces([-131.8, 62.2], [-153.2, 77.3], 9),
  ] satisfies PlacedPaving[],
};
