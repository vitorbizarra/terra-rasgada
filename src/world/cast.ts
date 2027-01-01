import { LOOK, firstLook } from '../../shared/look.ts';
import type { Look } from '../../shared/look.ts';
import type { Instrument } from '../../shared/samba.ts';
import { UMBRELLAS } from '../../shared/things.ts';
import type { Gesture, Item } from '../../shared/things.ts';
import type { Period } from '../core/dayCycle.ts';
import { placeIn, placesOf } from './bloco.ts';
import type { Place } from './bloco.ts';
import { BUS_STOPS, busAt } from './busLine.ts';
import { FAIR, STAGE, beside, fairWalks } from './events.ts';
import type { Perch, Spots } from './spots.ts';
import { walkAt } from './walkways.ts';
import type { Pace, Walkway } from './walkways.ts';

/*
 * The people of the city that nobody plays. Where each one is comes from the clock of the
 * server, so everybody sees the same ones without any message.
 */
export interface Role {
  /** Negative, to tell them apart from the players. */
  id: number;
  look: Look;
  lines: readonly string[];
  /** Fills where the person is at a time in seconds. False when not in the city. */
  at(time: number, period: Period, out: Pace): boolean;
  gesture: Gesture;
  perch?: Perch;
  music?: { instrument: Instrument; song: number };
  /** Goes on foot, and can stop to talk or to listen. */
  walks?: true;
  /** Goes with the bloco, in the middle of the street. Its height comes from the ground below. */
  street?: true;
  /** What opens when it rains. Those who walk and have none run. */
  umbrella?: Item;
}
/** How much faster they run, for each second of strong rain. */
export const RUSH = 2;

export const FIRST_ROLE = -100;
const STAND: Gesture = { posture: 'stand', act: 'none', item: 'none' };
/** The song of the roda in the Largo, as in shared/samba.ts. */
const LARGO_SONG = 2;
const BAND: readonly Instrument[] = ['cavaco', 'surdo', 'pandeiro', 'guitar', 'tamborim'];
/** The march, which only the bloco plays. */
const BLOCO_SONG = 7;
const BLOCO_BAND: readonly Instrument[] = ['cavaco', 'pandeiro', 'agogo', 'surdo', 'tamborim', 'surdo'];
const DRINKS: readonly Item[] = ['beer', 'caipirinha', 'soda', 'copao', 'none'];

const WALKERS = [
  'Bom dia para quem é de bom dia!', 'Já foi à feira? É de manhã, na Praça Frei Baraúna.', 'À tarde tem samba no Largo. Leve o seu instrumento.', 'Dizem que há azulejos com histórias escondidos pelo Centro.',
  'O pessoal joga sinuca na garagem ao lado do bar.', 'Toque um pouco na praça e veja quanto cai no chapéu.', 'O ônibus passa ali na Cesário Mota.', 'Sorocaba quer dizer terra rasgada, sabia?', 'Hoje tem pista do tesouro no celular. Já olhou?',
  'Tem bicicleta de graça na praça. Dá até para trabalhar com ela.', 'Quando chove, as entregas pagam mais.',
  'À noite sai um bloco do Largo até a praça. Vá atrás!', 'Toque andando: tem gente que vai atrás de quem toca.',
  'Se você tem carro, dá para trabalhar de táxi.', 'Cuidado com os pombos.', 'Ouvi dizer que alguém fez a volta do Centro em menos de um minuto e meio.',
];
/** How many go up and down the avenue of the fair. */
const STROLLERS = 6;
const DRINKERS = ['Puxe uma cadeira!', 'Quem perder no dominó paga a próxima.', 'Esse bar já viu de tudo.', 'A bola 8 é a última, não esqueça.', 'Aqui a conversa não acaba.'];
const CUSTOMERS = ['Venho à feira toda semana.', 'O pastel daqui é o melhor.', 'Que bonito esse trabalho!', 'Só estou olhando.'];
const MUSICIANS = ['Pegue um instrumento e entre na roda!', 'Com mais instrumentos, cai mais no chapéu.'];
const REVELLERS = ['Vem com a gente até a praça!', 'O bloco sai toda noite do Largo.', 'Quem tem instrumento entra com Q!', 'Ninguém fica parado aqui.', 'Olha o bloco passando!'];
const PASSENGERS = ['Será que o ônibus demora?', 'Este vai até o Centro.'];

function numbers(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Somebody dressed for the bloco. */
function dressed(random: () => number): Look {
  const look = firstLook(random), any = (n: number): number => Math.floor(random() * n);
  const pick = (key: 'hat' | 'glasses' | 'neck' | 'expression', ids: readonly string[]): number => {
    const wanted = ids[any(ids.length)];
    return (LOOK[key].choices as readonly (readonly string[])[]).findIndex(([id]) => id === wanted);
  };
  return {
    ...look, hat: pick('hat', ['flower', 'bow', 'headband', 'bandana', 'straw', 'flower']), hatColor: 1 + any(9), glasses: pick('glasses', ['none', 'heart', 'heart', 'dark']),
    neck: pick('neck', ['beads', 'beads', 'chain']), neckColor: any(9), expression: pick('expression', ['smile', 'grin']), topColor: 1 + any(8),
  };
}

/** `walkers` is how many people go by, and `dancers` how many go behind the bloco. The others are always the same. */
export function castOf(spots: Spots, ways: readonly Walkway[], ground: (x: number, z: number) => number, walkers: number, dancers = 14): Role[] {
  const random = numbers(77), roles: Omit<Role, 'id'>[] = [];
  const still = (x: number, z: number, heading: number, when: (time: number, period: Period) => boolean): Role['at'] => {
    const y = ground(x, z);
    return (time, period, out) => {
      Object.assign(out, { x, y, z, heading, speed: 0 });
      return when(time, period);
    };
  };
  STAGE.places.forEach(([x, z], i) => roles.push({
    look: firstLook(random), lines: MUSICIANS, at: still(x, z, Math.atan2(-(STAGE.x - x), -(STAGE.z - z)), (_, p) => p === 'Tarde'),
    gesture: { posture: 'stand', act: 'play', item: BAND[i]! }, music: { instrument: BAND[i]!, song: LARGO_SONG },
  }));
  FAIR.forEach((stall, i) => {
    const seller = beside(stall, 0.1, -0.95), customer = beside(stall, i % 2 ? 0.95 : -0.95, 1);
    roles.push({ look: firstLook(random), lines: [stall.line], at: still(seller.x, seller.z, stall.heading + Math.PI, (_, p) => p === 'Manhã'), gesture: STAND });
    if (i !== 2) roles.push({ look: firstLook(random), lines: [CUSTOMERS[i % CUSTOMERS.length]!], at: still(customer.x, customer.z, stall.heading, (_, p) => p === 'Manhã'), gesture: STAND });
  });
  const walks = fairWalks(ground);
  for (let i = 0; i < STROLLERS; i++) {
    const way = walks[i % walks.length]!, speed = 0.7 + random() * 0.4, start = random() * 200;
    roles.push({
      look: firstLook(random), walks: true, umbrella: UMBRELLAS[i % 3]!, gesture: STAND, lines: [CUSTOMERS[i % CUSTOMERS.length]!],
      at: (time, period, out) => {
        walkAt(way, speed, time + start, out);
        return period === 'Manhã';
      },
    });
  }
  // Two or three at each table of the bar, and always a free chair.
  const bar = spots.perches.filter((p, i) => p.table !== undefined && Math.hypot(p.x + 322, p.z - 239) < 14 && i % 3 !== 0);
  for (const perch of bar.slice(0, 14)) {
    const { x, z, heading } = perch;
    roles.push({
      look: firstLook(random), lines: DRINKERS, perch, gesture: { posture: 'sit', act: 'none', item: DRINKS[Math.floor(random() * DRINKS.length)]! },
      at: (_, period, out) => {
        Object.assign(out, { x, y: perch.y - 0.46, z, heading, speed: 0 });
        return period === 'Noite';
      },
    });
  }
  BUS_STOPS.slice(0, -1).forEach((stop, i) => {
    const near = ways.flatMap((w) => w.points).sort((a, b) => Math.hypot(a.x - stop.x, a.z - stop.z) - Math.hypot(b.x - stop.x, b.z - stop.z));
    for (const p of [near[0]!, near[1]!]) {
      roles.push({
        look: firstLook(random), umbrella: UMBRELLAS[i % 3]!, lines: PASSENGERS, gesture: STAND,
        // They get in when the bus comes, and others arrive when the trip is over.
        at: still(p.x, p.z, Math.atan2(-(stop.x - p.x) || 1, -(stop.z - p.z)), (time) => {
          const bus = busAt(time);
          return bus === null || (bus.next <= i && bus.stop !== i);
        }),
      });
    }
  });
  const total = ways.reduce((n, w) => n + w.length, 0);
  for (let i = 0; i < walkers && ways.length; i++) {
    // Longer stretches have more people.
    let k = random() * total, way = ways[0]!;
    for (const w of ways) {
      way = w;
      if ((k -= w.length) < 0) break;
    }
    const speed = 1.05 + random() * 0.55, start = random() * 1000, owl = random() < 0.45;
    roles.push({
      look: firstLook(random), walks: true, ...(i % 5 < 3 ? { umbrella: UMBRELLAS[i % 7 % 3]! } : {}), gesture: STAND, lines: [WALKERS[i % WALKERS.length]!, WALKERS[(i * 5 + 3) % WALKERS.length]!],
      at: (time, period, out) => {
        walkAt(way, speed, time + start, out);
        return period !== 'Noite' || owl;
      },
    });
  }
  // At the end, so that nobody before them changes.
  const places = placesOf(BLOCO_BAND.length, dancers), join = (place: Place, role: Pick<Role, 'gesture' | 'music'>): void => {
    const all = roles.length;
    roles.push({
      look: dressed(random), street: true, lines: [REVELLERS[all % REVELLERS.length]!, REVELLERS[(all + 2) % REVELLERS.length]!], ...role,
      at: (time, _, out) => {
        out.y = 0;
        return placeIn(place, time, out);
      },
    });
  };
  join(places.banner, { gesture: { posture: 'stand', act: 'none', item: 'banner' } });
  places.players.forEach((place, i) => join(place, { gesture: { posture: 'stand', act: 'play', item: BLOCO_BAND[i]! }, music: { instrument: BLOCO_BAND[i]!, song: BLOCO_SONG } }));
  places.dancers.forEach((place, i) => join(place, { gesture: { posture: 'stand', act: i % 4 === 3 ? 'dance' : 'samba', item: 'none' } }));
  return roles.map((r, i) => ({ ...r, id: FIRST_ROLE - i }));
}
