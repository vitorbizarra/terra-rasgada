/*
 * How a character and its car look. Every field is a position in one of the
 * lists below, so a look is small to send, easy to check and never invalid.
 */

export type LookGroup = 'character' | 'car';
interface Choices { group: LookGroup; label: string; choices: readonly (readonly [id: string, name: string])[] }
interface Colors { group: LookGroup; label: string; colors: readonly (readonly [hex: number, name: string])[] }

const CLOTH = [
  [0xf4ead6, 'Creme'], [0xb8502c, 'Terra'], [0x2f7d86, 'Azul-petróleo'], [0x2d55a8, 'Azul'], [0xe0b04a, 'Amarelo'], [0x5f8a3a, 'Verde'],
  [0xb03a3a, 'Vermelho'], [0x7a4a8c, 'Roxo'], [0xd9779f, 'Rosa'], [0x8b8f94, 'Cinza'], [0x34363b, 'Preto'], [0xf6f5f1, 'Branco'],
] as const;

export const LOOK = {
  build: { group: 'character', label: 'Porte', choices: [['medium', 'Médio'], ['slim', 'Magro'], ['broad', 'Largo']] },
  skin: {
    group: 'character', label: 'Pele',
    colors: [[0xa9714b, 'Morena'], [0xf0cdb0, 'Muito clara'], [0xdfae88, 'Clara'], [0xc68f66, 'Média'], [0x8a5a3a, 'Marrom'], [0x6b4330, 'Escura'], [0x4a2f24, 'Muito escura']],
  },
  hair: {
    group: 'character', label: 'Cabelo',
    choices: [['short', 'Curto'], ['none', 'Sem cabelo'], ['buzz', 'Raspado'], ['curly', 'Cacheado'], ['afro', 'Black power'], ['long', 'Comprido'], ['ponytail', 'Rabo de cavalo'], ['bun', 'Coque'], ['mohawk', 'Moicano']],
  },
  hairColor: {
    group: 'character', label: 'Cor do cabelo',
    colors: [[0x2b1d18, 'Preto'], [0x5a3825, 'Castanho'], [0x8f5f35, 'Castanho-claro'], [0xd0a558, 'Loiro'], [0xa8472a, 'Ruivo'], [0xb9b6b0, 'Grisalho'], [0x3f7fb5, 'Azul'], [0xd9779f, 'Rosa'], [0x5f8a3a, 'Verde']],
  },
  beard: { group: 'character', label: 'Barba', choices: [['none', 'Sem barba'], ['moustache', 'Bigode'], ['goatee', 'Cavanhaque'], ['full', 'Barba cheia']] },
  hat: { group: 'character', label: 'Chapéu', choices: [['straw', 'Chapéu de palha'], ['none', 'Sem chapéu'], ['cap', 'Boné'], ['backwards', 'Boné para trás'], ['beanie', 'Touca'], ['bucket', 'Bucket']] },
  hatColor: { group: 'character', label: 'Cor do chapéu', colors: [[0xd9b46a, 'Palha'], ...CLOTH] },
  glasses: { group: 'character', label: 'Óculos', choices: [['none', 'Sem óculos'], ['clear', 'De grau'], ['dark', 'Escuros']] },
  top: { group: 'character', label: 'Parte de cima', choices: [['tshirt', 'Camiseta'], ['tank', 'Regata'], ['striped', 'Listrada'], ['plaid', 'Xadrez'], ['hoodie', 'Moletom'], ['jacket', 'Jaqueta']] },
  topColor: { group: 'character', label: 'Cor de cima', colors: CLOTH },
  bottom: { group: 'character', label: 'Parte de baixo', choices: [['trousers', 'Calça'], ['shorts', 'Bermuda'], ['skirt', 'Saia']] },
  bottomColor: { group: 'character', label: 'Cor de baixo', colors: [[0x3c4f66, 'Jeans'], [0x8a7a5c, 'Cáqui'], ...CLOTH] },
  shoeColor: { group: 'character', label: 'Calçado', colors: [[0x4a2c20, 'Marrom'], ...CLOTH] },
  backpack: { group: 'character', label: 'Mochila', choices: [['none', 'Sem mochila'], ['worn', 'Com mochila']] },
  carBody: { group: 'car', label: 'Modelo', choices: [['hatch', 'Hatch'], ['sedan', 'Sedã'], ['pickup', 'Picape'], ['convertible', 'Conversível']] },
  carPaint: {
    group: 'car', label: 'Pintura',
    colors: [[0x2f7d86, 'Azul-petróleo'], [0xb8502c, 'Terra'], [0xe9e7e2, 'Branco'], [0xb9bbbe, 'Prata'], [0x34363b, 'Preto'], [0x8e2f2a, 'Vinho'], [0x2d55a8, 'Azul'], [0xe0b04a, 'Amarelo'], [0x5f8a3a, 'Verde'], [0xe07a2c, 'Laranja'], [0xd9779f, 'Rosa']],
  },
  carRoof: { group: 'car', label: 'Teto', choices: [['cream', 'Creme'], ['paint', 'Da cor do carro'], ['black', 'Preto']] },
} as const satisfies Record<string, Choices | Colors>;

export type LookKey = keyof typeof LOOK;
export type Look = Record<LookKey, number>;
export const LOOK_KEYS = Object.keys(LOOK) as LookKey[];

type ChoiceKey = { [K in LookKey]: (typeof LOOK)[K] extends { choices: unknown } ? K : never }[LookKey];
type ColorKey = Exclude<LookKey, ChoiceKey>;

/** Names of the options of a field, and the colours when it has them. */
export function optionsOf(key: LookKey): { name: string; color: number | null }[] {
  const field: Choices | Colors = LOOK[key];
  return 'colors' in field ? field.colors.map(([color, name]) => ({ name, color })) : field.choices.map(([, name]) => ({ name, color: null }));
}

export const choiceOf = <K extends ChoiceKey>(look: Look, key: K): (typeof LOOK)[K]['choices'][number][0] => LOOK[key].choices[look[key]]![0];
export const colorOf = (look: Look, key: ColorKey): number => LOOK[key].colors[look[key]]![0];

export const DEFAULT_LOOK = Object.fromEntries(LOOK_KEYS.map((k) => [k, 0])) as Look;

/** Accepts anything, such as old saved data or a message from the network. */
export function cleanLook(value: unknown): Look {
  const given = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const look = { ...DEFAULT_LOOK };
  for (const key of LOOK_KEYS) {
    const n = given[key];
    if (Object.hasOwn(given, key) && typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < optionsOf(key).length) look[key] = n;
  }
  return look;
}

/** Changes every field of a group. */
export function shuffleLook(look: Look, group: LookGroup, random: () => number = Math.random): Look {
  const next = { ...look };
  for (const key of LOOK_KEYS) if (LOOK[key].group === group) next[key] = Math.floor(random() * optionsOf(key).length);
  return next;
}

export const MAX_NICK = 16;
export const MAX_CHAT = 120;

/** One line of visible text. Empty when nothing is left. */
function cleanLine(value: unknown, longest: number): string {
  if (typeof value !== 'string') return '';
  // Composed first, so that accents survive the removal of loose marks.
  const text = value.slice(0, 600).normalize('NFKC').replace(/[\p{C}\p{M}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, longest).join('').trim();
}
export const cleanNick = (value: unknown): string => cleanLine(value, MAX_NICK);
export const cleanChat = (value: unknown): string => cleanLine(value, MAX_CHAT);
