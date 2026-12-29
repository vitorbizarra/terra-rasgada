import { circle, headingTo, onWall, strip } from './placing.ts';
import type { PlacedLandmark, PlacedPaving, Places, Ring, XZ } from './placing.ts';
import type { PlacedProp } from './props.ts';

/*
 * Behind the Fórum Velho: the pavement around the building, the yard at the back and the
 * paths to the streets. The aerial photo shows the yard and the sides. The trees hide the
 * rest, so where the two paths reach the streets is an estimate.
 */

/** Ends of the front. The outline of the building includes the portico, which here is open. */
export const FORUM = { west: [-317.07, 341.66] as XZ, north: [-293.09, 324.84] as XZ, inside: [-300, 340] as XZ };

/** `a` runs along the front from the west end, and `b` from the front to the back. */
const F = (a: number, b: number): XZ => [Math.round((-317.07 + 0.8187 * a + 0.5742 * b) * 100) / 100, Math.round((341.66 - 0.5742 * a + 0.8187 * b) * 100) / 100];
const rect = (a0: number, a1: number, b0: number, b1: number): Ring => [F(a0, b0), F(a1, b0), F(a1, b1), F(a0, b1)];
const TO_BUILDING = headingTo(F(0, 1), F(0, 0));
const AWAY = TO_BUILDING + Math.PI;

const WIDTH = 2.8;
const BEND: XZ = [-265, 339.5];
const pavement: Ring[] = [
  rect(-4, 0.5, -3, 19.5), rect(29, 33.6, -3, 19.5), rect(-4, 33.6, 14, 19.5), rect(2, 23, 19.4, 25),
  // To Rua Voluntários de Sorocaba, and to Rua Doutor Arthur Martins.
  strip(F(4.5, 24.5), [-303, 379.5], WIDTH), strip(F(33, 14), BEND, WIDTH), circle(BEND, WIDTH / 2, 12), strip(BEND, [-253, 352.5], WIDTH),
];

export const FORUM_BACK = {
  plazas: pavement,
  // The park of the OpenStreetMap leaves a bare strip around the building.
  greens: [rect(-8, 36, -4, 23)],
  landmarks: [onWall('forumRoof', FORUM.west, FORUM.north, FORUM.inside)] satisfies PlacedLandmark[],
  props: [
    ...([[5, 23.8], [12.5, 23.8], [20, 23.8]] as const).map(([a, b]): PlacedProp => ({ kind: 'bench', x: F(a, b)[0], z: F(a, b)[1], heading: AWAY })),
    ...([[-3, 18.5], [22, 24], [32.6, 18.5], [8.8, 24.2]] as const).map(([a, b]): PlacedProp => ({ kind: 'twinLamp', x: F(a, b)[0], z: F(a, b)[1], heading: TO_BUILDING })),
    { kind: 'twinLamp', x: -299.6, z: 370, heading: 0 }, { kind: 'twinLamp', x: -266, z: 337, heading: 0 }, { kind: 'bin', x: F(16.2, 24)[0], z: F(16.2, 24)[1] },
  ] satisfies PlacedProp[],
  paving: pavement.map((ring): PlacedPaving => ({ ring, color: 'beige', mosaic: { kind: 'squareTiles', x: F(0, 0)[0], z: F(0, 0)[1], heading: TO_BUILDING, half: 1 } })),
} satisfies Partial<Places>;
