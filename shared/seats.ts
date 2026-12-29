import { choiceOf } from './look.ts';
import type { Look } from './look.ts';

/** Place for somebody who does not drive. Relative to the centre of the car, whose front is -Z. */
export interface Seat {
  /** Where the hips go. */
  x: number;
  y: number;
  z: number;
  /** Rotation around Y. 0 faces the front of the car. */
  heading: number;
  /** On the floor of the bed of the pickup, with the legs straight. */
  floor?: true;
  name: string;
}

const FRONT: Seat = { x: 0.34, y: -0.13, z: 0.3, heading: 0, name: 'banco da frente' };
const REAR: Seat[] = [-0.3, 0.3].map((x) => ({ x, y: -0.1, z: 0.93, heading: 0, name: x < 0 ? 'banco de trás, à esquerda' : 'banco de trás, à direita' }));
const BED: Seat[] = [-0.36, 0.36].map((x) => ({ x, y: 0.1, z: 0.8, heading: Math.PI, floor: true, name: x < 0 ? 'caçamba, à esquerda' : 'caçamba, à direita' }));

const SEATS = { hatch: [FRONT, ...REAR], sedan: [FRONT, ...REAR], pickup: [FRONT, ...BED], convertible: [FRONT], suv: [FRONT, ...REAR], wagon: [FRONT, ...REAR], coupe: [FRONT], classic: [FRONT, ...REAR], jeep: [FRONT, ...REAR] } as const satisfies Record<string, readonly Seat[]>;

/** The driver has seat 0, so the first of this list is seat 1. */
export const passengerSeats = (look: Look): readonly Seat[] => SEATS[choiceOf(look, 'carBody')];
