/** A race against the clock. The first point is the start and the last one the end. */
export interface Course {
  id: string;
  name: string;
  /** Drawn on the map as an arrow of points: x, z. */
  points: readonly (readonly [x: number, z: number])[];
  onFoot: boolean;
  /** Seconds for the gold, the silver and the bronze medal. */
  medals: readonly [number, number, number];
}
/** How close somebody has to pass, in metres. */
export const PASS = { car: 8, foot: 3.5 };
export const MEDALS = ['ouro', 'prata', 'bronze'] as const;
const PRIZES = [30, 20, 10] as const;

/** Their positions are part of the messages: new ones go at the end, and MATCH_LIMITS has to follow. */
export const COURSES: readonly Course[] = [
  {
    id: 'centro', name: 'Volta do Centro', onFoot: false, medals: [85, 105, 140],
    points: [[-300, 203], [-250, 167], [-200, 179], [-136, 146], [-93, 115], [-59, 182], [-36, 226], [-80, 251], [-166, 302], [-222, 337], [-269, 296], [-318, 251], [-336, 228], [-300, 203]],
  },
  {
    id: 'sao-bento', name: 'Descida da São Bento', onFoot: false, medals: [45, 56, 75],
    points: [[-369, 251], [-300, 203], [-250, 167], [-200, 179], [-136, 146], [-93, 115], [-54, 85], [-10, 50], [41, 10], [86, -27]],
  },
  {
    id: 'forum', name: 'Volta do Fórum', onFoot: false, medals: [27, 34, 46],
    points: [[-389, 272], [-374, 313], [-359, 354], [-315, 326], [-271, 297], [-294, 273], [-318, 251], [-336, 230]],
  },
  {
    id: 'praca', name: 'Volta na praça', onFoot: true, medals: [24, 29, 40],
    points: [[-359, 255], [-345, 273], [-331, 291], [-347, 289], [-363, 297], [-349, 271], [-359, 255]],
  },
  {
    id: 'largo', name: 'Do bar ao Largo', onFoot: true, medals: [29, 35, 48],
    points: [[-299, 239], [-262, 183], [-243, 173], [-217, 181], [-203, 191], [-193, 199], [-183, 207]],
  },
  {
    id: 'catedral', name: 'Do Largo à Catedral', onFoot: true, medals: [31, 38, 52],
    points: [[-179, 191], [-154, 153], [-121, 129], [-97, 110], [-66, 88], [-18, 49], [-32, 19], [-44, 8]],
  },
];

/** The medal of a time, from 0 for gold, or 3 for none. */
export const medalOf = (course: Course, seconds: number): number => {
  const i = course.medals.findIndex((m) => seconds <= m);
  return i < 0 ? 3 : i;
};
/** Only what is better than before pays: each medal once. */
export function trialPrize(course: Course, seconds: number, before: number | undefined): number {
  const now = medalOf(course, seconds), old = before === undefined ? 3 : medalOf(course, before);
  return PRIZES.reduce<number>((sum, prize, i) => sum + (i >= now && i < old ? prize : 0), 0);
}
export const lengthOf = ({ points }: Course): number => points.slice(1).reduce((n, [x, z], i) => n + Math.hypot(x - points[i]![0], z - points[i]![1]), 0);

/** Somebody on a course. All the times are in seconds of one clock. */
export class Run {
  /** The point that comes next. */
  next = 1;
  time: number | null = null;
  readonly course: Course;
  readonly start: number;

  constructor(course: Course, start: number) {
    this.course = course;
    this.start = start;
  }

  /** True when a point was passed. */
  update(x: number, z: number, clock: number): boolean {
    const point = this.course.points[this.next];
    if (!point || clock < this.start || Math.hypot(point[0] - x, point[1] - z) > (this.course.onFoot ? PASS.foot : PASS.car)) return false;
    this.next++;
    if (this.next === this.course.points.length) this.time = clock - this.start;
    return true;
  }
}

/** As 1:05,3. */
export function timeText(seconds: number): string {
  const tenths = Math.max(0, Math.floor(seconds * 10));
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')},${tenths % 10}`;
}
