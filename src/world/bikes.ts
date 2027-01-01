/** Where the bicycles of the city wait. They are for everybody, and cost nothing. */
export interface Rack { name: string; x: number; z: number; /** The way out is at its +Z, turned by this. */ heading: number }
export const RACKS: readonly Rack[] = [
  { name: 'Praça Frei Baraúna', x: -378, z: 248, heading: Math.PI / 4 },
  { name: 'Bar da esquina', x: -318, z: 259, heading: 0 },
  { name: 'Praça Carlos de Campos', x: -243, z: 170, heading: 0 },
  { name: 'Largo de São Bento', x: -198, z: 172, heading: Math.PI / 2 },
  { name: 'Edifício Antares', x: -59, z: 247, heading: 0 },
  { name: 'Catedral', x: -8, z: 40, heading: 0 },
];
/** Bicycles in each one, and the metres between them. */
export const RACK = { bikes: 4, gap: 0.62, reach: 2.6, /** Half sizes of what nobody walks through. */ half: { x: 1.35, y: 0.5, z: 0.75 } } as const;

/** Closest first. */
export const racksFrom = (x: number, z: number): (Rack & { distance: number })[] => RACKS.map((r) => ({ ...r, distance: Math.hypot(r.x - x, r.z - z) })).sort((a, b) => a.distance - b.distance);
