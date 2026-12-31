import type { LandmarkKind, Tile } from '../../shared/mapFormat.ts';
import type { Item } from '../../shared/things.ts';
import type { Period } from '../core/dayCycle.ts';
import { placer } from '../landmarks/placement.ts';

type XZ = { x: number; z: number };
export type Spot = { x: number; y: number; z: number };

// --- Pictures

/** What there is in a picture. */
export interface Shot {
  mode: 'front' | 'selfie';
  x: number;
  z: number;
  period: Period;
  item: Item;
  seated: boolean;
  /** Something is inside the picture, and not further than this. */
  sees(at: XZ | null, reach: number): boolean;
  /** The closest person who plays. */
  musician: number;
  car: XZ | null;
  bus: XZ | null;
  pigeons: XZ | null;
  fair: XZ | null;
}
export interface PhotoQuest { id: string; name: string; hint: string; prize: number; fits(shot: Shot): boolean }
const LOOKS = { cathedral: { x: -53, z: -6 }, obelisk: { x: -338, z: 283 }, monastery: { x: -199, z: 210 }, forum: { x: -305, z: 333 }, bar: { x: -324, z: 235 } };

export const PHOTO_QUESTS: readonly PhotoQuest[] = [
  { id: 'catedral', name: 'Catedral à noite', hint: 'Fotografe a frente da Catedral, à noite', prize: 20, fits: (s) => s.mode === 'front' && s.period === 'Noite' && s.sees(LOOKS.cathedral, 60) },
  { id: 'obelisco', name: 'Obelisco de manhã', hint: 'O obelisco da Praça Frei Baraúna, de manhã', prize: 15, fits: (s) => s.mode === 'front' && s.period === 'Manhã' && s.sees(LOOKS.obelisk, 40) },
  { id: 'musica', name: 'Selfie com música', hint: 'Uma selfie com alguém tocando por perto', prize: 20, fits: (s) => s.mode === 'selfie' && s.musician < 9 },
  { id: 'mosteiro', name: 'Mosteiro à tarde', hint: 'O Mosteiro de São Bento, à tarde', prize: 15, fits: (s) => s.mode === 'front' && s.period === 'Tarde' && s.sees(LOOKS.monastery, 45) },
  { id: 'bar', name: 'Noite no bar', hint: 'Uma selfie sentado perto do bar da esquina, à noite', prize: 20, fits: (s) => s.mode === 'selfie' && s.seated && s.period === 'Noite' && Math.hypot(s.x - LOOKS.bar.x, s.z - LOOKS.bar.z) < 40 },
  { id: 'onibus', name: 'Lá vem o ônibus', hint: 'O ônibus passando, bem de perto', prize: 25, fits: (s) => s.mode === 'front' && s.sees(s.bus, 26) },
  { id: 'pombos', name: 'Pombos da praça', hint: 'Os pombos, sem espantar', prize: 15, fits: (s) => s.mode === 'front' && s.sees(s.pigeons, 14) },
  { id: 'carro', name: 'Carro no Fórum', hint: 'O seu carro com o Fórum Velho ao fundo', prize: 20, fits: (s) => s.mode === 'front' && s.sees(s.car, 25) && s.sees(LOOKS.forum, 70) },
  { id: 'feira', name: 'Dia de feira', hint: 'As barracas da feira, de manhã', prize: 15, fits: (s) => s.mode === 'front' && s.sees(s.fair, 25) },
  { id: 'girassol', name: 'Girassol', hint: 'Uma selfie com um girassol na mão', prize: 15, fits: (s) => s.mode === 'selfie' && s.item === 'flower' },
];

// --- Tiles with stories

export interface Azulejo { id: string; name: string; x: number; z: number; story: string }
/** The stories come from the IBGE, the Revista de História of the USP and the other sources that are in the README. */
export const AZULEJOS: readonly Azulejo[] = [
  { id: 'nome', name: 'Terra rasgada', x: -345, z: 271, story: 'O nome Sorocaba vem do tupi: terra fendida, ou rasgada.' },
  { id: 'fundacao', name: '1654', x: -195, z: 201, story: 'Em 1654, Baltazar Fernandes se mudou para cá com a família e fundou o povoado.' },
  { id: 'mosteiro', name: 'Os beneditinos', x: -191, z: 211, story: 'Por volta de 1660, a capela do fundador foi doada aos monges de São Bento, que começaram o mosteiro, de taipa.' },
  { id: 'praca', name: 'A praça', x: -331, z: 293, story: 'A Praça Frei Baraúna e as ruas Cesário Mota e Artur Martins foram abertas a partir de 1864, em terreno de São Bento.' },
  { id: 'cruz', name: 'A cruz de João Peão', x: -295, z: 319, story: 'Perto daqui ficava a cruz de um condenado, sempre com velas de promessa. Durou até cerca de 1890, conta Aluísio de Almeida.' },
  { id: 'feira', name: 'A feira de muares', x: -121, z: 129, story: 'Por mais de um século, tropeiros trouxeram mulas do sul para vender na feira de Sorocaba.' },
  { id: 'ponte', name: 'Nossa Senhora da Ponte', x: -42, z: -8, story: 'A Catedral é de Nossa Senhora da Ponte. Em 1960, o papa João XXIII fez dela a padroeira de toda a diocese.' },
  { id: 'trem', name: 'A Sorocabana', x: -5, z: -65, story: 'Luís Mateus Maylasky, comprador de algodão, criou com Roberto Dias Baptista a Estrada de Ferro Sorocabana. Ela foi inaugurada em 10 de julho de 1875.' },
  { id: 'fabricas', name: 'Manchester Paulista', x: 20, z: -56, story: 'Com o trem e as fábricas de tecidos, Sorocaba ganhou o apelido de Manchester Paulista.' },
  { id: 'luz', name: 'A luz', x: -151.7, z: -57.9, story: 'A usina de Itupararanga, de 1914, foi feita pela São Paulo Electric Company.' },
];
export const TILE_PRIZE = 8;
export const ALL_TILES_PRIZE = 80;

// --- The treasure of the day

export interface Clue { name: string; at: Spot; text: string }
/** Things of the city that a clue can talk about. `ahead` is where somebody stands, in front of it. */
const CLUES: readonly { kind: LandmarkKind; ahead: number; name: string; text: string }[] = [
  { kind: 'obelisk', ahead: 5, name: 'o obelisco', text: 'Aponto para o céu no meio da praça, e nunca me canso.' },
  { kind: 'founderStatue', ahead: 4, name: 'a estátua do fundador', text: 'Cheguei em 1654 e continuo de pé, na frente do mosteiro.' },
  { kind: 'newsstand', ahead: 3, name: 'a banca de jornal', text: 'Vendo notícias na praça, perto de onde o ônibus para.' },
  { kind: 'flowerKiosk', ahead: 2.6, name: 'a floricultura', text: 'Tenho girassóis, ao lado de muita cerveja.' },
  { kind: 'hoop', ahead: 4, name: 'a cesta de basquete', text: 'Atrás do mosteiro, quem me acerta ganha dois pontos.' },
  { kind: 'muralWall', ahead: 3, name: 'o muro pintado', text: 'Sou um muro cheio de cores, perto do bar da esquina.' },
  { kind: 'kiosk', ahead: 2.6, name: 'o quiosque', text: 'Caldo de cana e sombra, na praça da Catedral.' },
  { kind: 'monasteryFront', ahead: 3, name: 'o mosteiro', text: 'Minhas paredes são de taipa, e meus donos usam hábito.' },
  { kind: 'cathedralFront', ahead: 4, name: 'a Catedral', text: 'Nossa Senhora da Ponte mora aqui.' },
  { kind: 'libraryFront', ahead: 2.5, name: 'a livraria', text: 'Na descida para a Rua da Penha, vendo histórias que não são minhas.' },
  { kind: 'blueHouseFront', ahead: 1.8, name: 'a casa azul', text: 'Sou uma casa da cor do céu, na rua Artur Martins.' },
  { kind: 'antares', ahead: 3, name: 'o Edifício Antares', text: 'Tenho nome de estrela e muitos andares.' },
  { kind: 'opticianShop', ahead: 1.8, name: 'a ótica', text: 'Venha me ver na Cesário Mota. Se não conseguir, é de mim que você precisa.' },
  { kind: 'convenienceStore', ahead: 3, name: 'a loja 24 horas', text: 'Nunca fecho, nem quando a cidade dorme.' },
];
export const CLUES_A_DAY = 3;
export const HUNT_PRIZE = 45;

export function findClues(tiles: readonly Tile[]): Clue[] {
  const landmarks = tiles.flatMap((t) => t.landmarks);
  return CLUES.flatMap(({ kind, ahead, name, text }) => landmarks.filter((l) => l.kind === kind).slice(0, 1).map((l) => {
    const [x, y, z] = placer(l)([0, 0, ahead]);
    return { name, text, at: { x, y, z } };
  }));
}

/** Number of the day in Sorocaba, three hours behind Greenwich, at a time in milliseconds. */
export const dayOf = (time: number): number => Math.floor((time - 3 * 3_600_000) / 86_400_000);

/** The same ones for everybody who plays on this day. */
export function cluesOf(day: number, clues: readonly Clue[]): Clue[] {
  let seed = Math.imul(day + 1, 2654435761) >>> 0;
  const left = [...clues], chosen: Clue[] = [];
  while (chosen.length < CLUES_A_DAY && left.length) {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    chosen.push(left.splice(seed % left.length, 1)[0]!);
  }
  return chosen;
}
