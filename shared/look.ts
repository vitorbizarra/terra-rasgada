/*
 * How a character and its car look. Every field is a position in one of the
 * lists below, so a look is small to send, easy to check and never invalid.
 */

export type LookGroup = 'character' | 'car';
/** Pages of the customizer. */
export const TABS = {
  body: { group: 'character', label: 'Corpo' },
  face: { group: 'character', label: 'Rosto' },
  hair: { group: 'character', label: 'Cabelo' },
  clothes: { group: 'character', label: 'Roupa' },
  extras: { group: 'character', label: 'Acessórios' },
  model: { group: 'car', label: 'Modelo' },
  paint: { group: 'car', label: 'Pintura' },
  parts: { group: 'car', label: 'Peças' },
} as const satisfies Record<string, { group: LookGroup; label: string }>;
export type LookTab = keyof typeof TABS;

interface Choices { tab: LookTab; label: string; choices: readonly (readonly [id: string, name: string])[] }
interface Colors { tab: LookTab; label: string; colors: readonly (readonly [hex: number, name: string])[] }

const CLOTH = [
  [0xf4ead6, 'Creme'], [0xb8502c, 'Terra'], [0x2f7d86, 'Azul-petróleo'], [0x2d55a8, 'Azul'], [0xe0b04a, 'Amarelo'], [0x5f8a3a, 'Verde'],
  [0xb03a3a, 'Vermelho'], [0x7a4a8c, 'Roxo'], [0xd9779f, 'Rosa'], [0x8b8f94, 'Cinza'], [0x34363b, 'Preto'], [0xf6f5f1, 'Branco'],
  [0x8fc4d6, 'Azul-claro'], [0xa9d0b0, 'Menta'], [0xc9a7d8, 'Lilás'], [0xe8825a, 'Coral'], [0x1f2f52, 'Marinho'], [0x6d2338, 'Vinho'],
] as const;

/*
 * New options go to the end of each list: saved looks and their positions stay the same.
 * The first one is what somebody who never chose gets.
 */
export const LOOK = {
  figure: { tab: 'body', label: 'Corpo', choices: [['masculine', 'Masculino'], ['feminine', 'Feminino']] },
  build: { tab: 'body', label: 'Porte', choices: [['medium', 'Médio'], ['slim', 'Magro'], ['broad', 'Largo']] },
  height: { tab: 'body', label: 'Altura', choices: [['medium', 'Média'], ['short', 'Baixa'], ['tall', 'Alta']] },
  skin: {
    tab: 'body', label: 'Pele',
    colors: [[0xa9714b, 'Morena'], [0xf0cdb0, 'Muito clara'], [0xdfae88, 'Clara'], [0xc68f66, 'Média'], [0x8a5a3a, 'Marrom'], [0x6b4330, 'Escura'], [0x4a2f24, 'Muito escura']],
  },
  hair: {
    tab: 'hair', label: 'Corte',
    choices: [
      ['short', 'Curto'], ['none', 'Sem cabelo'], ['buzz', 'Raspado'], ['curly', 'Cacheado'], ['afro', 'Black power'], ['long', 'Comprido'], ['ponytail', 'Rabo de cavalo'], ['bun', 'Coque'], ['mohawk', 'Moicano'],
      ['bob', 'Chanel'], ['fringe', 'Franja'], ['wavy', 'Ondulado'], ['pixie', 'Joãozinho'], ['pigtails', 'Maria-chiquinha'], ['braids', 'Tranças'], ['dreads', 'Dreads'], ['buns', 'Dois coques'], ['longcurls', 'Cachos longos'],
    ],
  },
  hairColor: {
    tab: 'hair', label: 'Cor do cabelo',
    colors: [[0x2b1d18, 'Preto'], [0x5a3825, 'Castanho'], [0x8f5f35, 'Castanho-claro'], [0xd0a558, 'Loiro'], [0xa8472a, 'Ruivo'], [0xb9b6b0, 'Grisalho'], [0x3f7fb5, 'Azul'], [0xd9779f, 'Rosa'], [0x5f8a3a, 'Verde'], [0xe6d3a3, 'Platinado'], [0x7a4a8c, 'Roxo'], [0x8c1f2f, 'Vermelho']],
  },
  beard: { tab: 'face', label: 'Barba', choices: [['none', 'Sem barba'], ['moustache', 'Bigode'], ['goatee', 'Cavanhaque'], ['full', 'Barba cheia']] },
  hat: {
    tab: 'extras', label: 'Cabeça',
    choices: [
      ['straw', 'Chapéu de palha'], ['none', 'Nada'], ['cap', 'Boné'], ['backwards', 'Boné para trás'], ['beanie', 'Touca'], ['bucket', 'Bucket'],
      ['cowboy', 'Chapéu de boiadeiro'], ['beret', 'Boina'], ['bandana', 'Bandana'], ['headband', 'Tiara'], ['bow', 'Laço'], ['flower', 'Flor'], ['headphones', 'Fones'],
    ],
  },
  hatColor: { tab: 'extras', label: 'Cor do que vai na cabeça', colors: [[0xd9b46a, 'Palha'], ...CLOTH] },
  glasses: { tab: 'face', label: 'Óculos', choices: [['none', 'Sem óculos'], ['clear', 'De grau'], ['dark', 'Escuros'], ['round', 'Redondos'], ['heart', 'Coloridos']] },
  top: {
    tab: 'clothes', label: 'Parte de cima',
    choices: [
      ['tshirt', 'Camiseta'], ['tank', 'Regata'], ['striped', 'Listrada'], ['plaid', 'Xadrez'], ['hoodie', 'Moletom'], ['jacket', 'Jaqueta'],
      ['longsleeve', 'Manga longa'], ['polo', 'Polo'], ['jersey', 'Camisa de time'], ['blazer', 'Blazer'], ['crop', 'Cropped'], ['strappy', 'Alcinha'], ['overalls', 'Jardineira'], ['dress', 'Vestido'], ['longdress', 'Vestido longo'],
    ],
  },
  topColor: { tab: 'clothes', label: 'Cor de cima', colors: CLOTH },
  bottom: {
    tab: 'clothes', label: 'Parte de baixo',
    choices: [['trousers', 'Calça'], ['shorts', 'Bermuda'], ['skirt', 'Saia'], ['leggings', 'Legging'], ['flared', 'Boca de sino'], ['cargo', 'Cargo'], ['ripped', 'Jeans rasgado'], ['hotpants', 'Short curto'], ['miniskirt', 'Saia curta'], ['longskirt', 'Saia longa']],
  },
  bottomColor: { tab: 'clothes', label: 'Cor de baixo', colors: [[0x3c4f66, 'Jeans'], [0x8a7a5c, 'Cáqui'], ...CLOTH] },
  shoeColor: { tab: 'clothes', label: 'Cor do calçado', colors: [[0x4a2c20, 'Marrom'], ...CLOTH] },
  backpack: { tab: 'extras', label: 'Bolsa', choices: [['none', 'Nada'], ['worn', 'Mochila'], ['sling', 'Tiracolo'], ['fanny', 'Pochete'], ['guitar', 'Violão']] },
  carBody: {
    tab: 'model', label: 'Modelo',
    choices: [['hatch', 'Hatch'], ['sedan', 'Sedã'], ['pickup', 'Picape'], ['convertible', 'Conversível'], ['suv', 'SUV'], ['wagon', 'Perua'], ['coupe', 'Esportivo'], ['classic', 'Antigo'], ['jeep', 'Jipe']],
  },
  carPaint: {
    tab: 'paint', label: 'Pintura',
    colors: [
      [0x2f7d86, 'Azul-petróleo'], [0xb8502c, 'Terra'], [0xe9e7e2, 'Branco'], [0xb9bbbe, 'Prata'], [0x34363b, 'Preto'], [0x8e2f2a, 'Vinho'], [0x2d55a8, 'Azul'], [0xe0b04a, 'Amarelo'], [0x5f8a3a, 'Verde'], [0xe07a2c, 'Laranja'], [0xd9779f, 'Rosa'],
      [0xc8312b, 'Vermelho'], [0x7a4a8c, 'Roxo'], [0x8fc4d6, 'Azul-claro'], [0xa9d0b0, 'Menta'], [0xe6d6b4, 'Bege'], [0x5c4030, 'Marrom'], [0x2e4a38, 'Verde-escuro'],
    ],
  },
  carRoof: { tab: 'paint', label: 'Teto', choices: [['cream', 'Creme'], ['paint', 'Da cor do carro'], ['black', 'Preto']] },
  eyeColor: { tab: 'face', label: 'Olhos', colors: [[0x241a17, 'Pretos'], [0x6a4022, 'Castanhos'], [0xa9742e, 'Cor de mel'], [0x4f7a3e, 'Verdes'], [0x3a74a8, 'Azuis'], [0x7b858c, 'Cinza']] },
  expression: { tab: 'face', label: 'Expressão', choices: [['calm', 'Calma'], ['smile', 'Sorriso'], ['grin', 'Risada'], ['serious', 'Brava'], ['surprised', 'Surpresa']] },
  marks: { tab: 'face', label: 'Detalhes da pele', choices: [['none', 'Nenhum'], ['freckles', 'Sardas'], ['mole', 'Pinta'], ['blush', 'Bochecha rosada']] },
  makeup: { tab: 'face', label: 'Maquiagem', choices: [['none', 'Sem maquiagem'], ['lips', 'Batom'], ['eyes', 'Sombra'], ['full', 'Batom e sombra']] },
  makeupColor: { tab: 'face', label: 'Cor da maquiagem', colors: [[0xb3303a, 'Vermelho'], [0xcf5f86, 'Rosa'], [0x8a3550, 'Vinho'], [0xb5654a, 'Nude'], [0x7a4a8c, 'Roxo'], [0x3a74a8, 'Azul']] },
  detailColor: { tab: 'clothes', label: 'Cor do detalhe', colors: CLOTH.toSorted((a, b) => Number(b[1] === 'Terra') - Number(a[1] === 'Terra')) },
  shoes: { tab: 'clothes', label: 'Calçado', choices: [['sneakers', 'Tênis'], ['boots', 'Bota'], ['loafers', 'Social'], ['sandals', 'Sandália'], ['heels', 'Salto'], ['flipflops', 'Chinelo']] },
  earrings: { tab: 'extras', label: 'Brincos', choices: [['none', 'Sem brincos'], ['studs', 'Pequenos'], ['hoops', 'Argolas'], ['drops', 'Pingentes']] },
  neck: { tab: 'extras', label: 'Pescoço', choices: [['none', 'Nada'], ['chain', 'Corrente'], ['beads', 'Colar de contas'], ['tie', 'Gravata'], ['scarf', 'Cachecol']] },
  neckColor: { tab: 'extras', label: 'Cor do pescoço', colors: [[0xd9a941, 'Dourado'], ...CLOTH] },
  bagColor: { tab: 'extras', label: 'Cor da bolsa', colors: CLOTH.toSorted((a, b) => Number(b[1] === 'Terra') - Number(a[1] === 'Terra')) },
  carDecal: { tab: 'paint', label: 'Faixas e adesivos', choices: [['none', 'Nada'], ['double', 'Duas faixas'], ['single', 'Faixa larga'], ['side', 'Faixa lateral'], ['twotone', 'Duas cores'], ['checkers', 'Xadrez'], ['flames', 'Chamas'], ['flowers', 'Flores']] },
  carDecalColor: { tab: 'paint', label: 'Cor das faixas', colors: CLOTH.toSorted((a, b) => Number(b[1] === 'Branco') - Number(a[1] === 'Branco')) },
  carExtra: { tab: 'model', label: 'Em cima do teto', choices: [['none', 'Nada'], ['rack', 'Bagageiro'], ['luggage', 'Malas'], ['surf', 'Prancha'], ['bike', 'Bicicleta'], ['ladder', 'Escada'], ['taxi', 'Luminoso']] },
  carSpoiler: { tab: 'model', label: 'Aerofólio', choices: [['none', 'Sem aerofólio'], ['lip', 'Discreto'], ['wing', 'Grande']] },
  carWheels: { tab: 'parts', label: 'Rodas', choices: [['spokes', 'Sete raios'], ['steel', 'Calota'], ['sport', 'Cinco raios'], ['whitewall', 'Faixa branca'], ['wire', 'Raiada'], ['offroad', 'Trilha']] },
  carWheelColor: { tab: 'parts', label: 'Cor das rodas', colors: [[0xc6c5c0, 'Prata'], [0x34363b, 'Preto'], [0xd9a941, 'Dourado'], [0xf1efe9, 'Branco'], [0xc8312b, 'Vermelho'], [0x2d55a8, 'Azul'], [0xd9779f, 'Rosa'], [0x7fbf4a, 'Verde-limão']] },
  carGlass: { tab: 'parts', label: 'Vidros', choices: [['clear', 'Claros'], ['dark', 'Escuros'], ['blue', 'Azulados']] },
  carSeats: { tab: 'parts', label: 'Bancos', colors: [[0x6a4a38, 'Marrom'], [0x2b2c30, 'Preto'], [0xd8c7a6, 'Bege'], [0xb03a3a, 'Vermelho'], [0x8b8f94, 'Cinza'], [0xd9779f, 'Rosa'], [0x2f7d86, 'Azul-petróleo']] },
  carGlow: { tab: 'parts', label: 'Luz embaixo do carro', choices: [['none', 'Sem luz'], ['white', 'Branca'], ['blue', 'Azul'], ['pink', 'Rosa'], ['green', 'Verde'], ['orange', 'Laranja']] },
  carHorn: { tab: 'parts', label: 'Buzina', choices: [['usual', 'Comum'], ['deep', 'Grave'], ['beep', 'Fininha'], ['truck', 'Caminhão'], ['tune', 'Musical']] },
} as const satisfies Record<string, Choices | Colors>;

export type LookKey = keyof typeof LOOK;
export type Look = Record<LookKey, number>;
export const LOOK_KEYS = Object.keys(LOOK) as LookKey[];
export const groupOf = (key: LookKey): LookGroup => TABS[LOOK[key].tab].group;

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

/** Hats that press the hair. The others sit on it. */
const OPEN_HATS = ['none', 'headband', 'bow', 'flower', 'headphones'];
export const coversHair = (look: Look): boolean => !OPEN_HATS.includes(choiceOf(look, 'hat'));
export const isDress = (look: Look): boolean => ['dress', 'longdress'].includes(choiceOf(look, 'top'));
export const hasRoof = (look: Look): boolean => !['convertible', 'jeep'].includes(choiceOf(look, 'carBody'));
export const hasSpoiler = (look: Look): boolean => !['pickup', 'jeep'].includes(choiceOf(look, 'carBody'));
const PLAIN_TOPS = ['tshirt', 'tank', 'longsleeve', 'crop', 'strappy', 'overalls', 'plaid'];

/** Whether a field changes anything with the rest of this look: the colour of a hat does not, without a hat. */
export function matters(look: Look, key: LookKey): boolean {
  switch (key) {
    case 'hairColor': return choiceOf(look, 'hair') !== 'none' || choiceOf(look, 'beard') !== 'none';
    case 'hatColor': return choiceOf(look, 'hat') !== 'none';
    case 'makeupColor': return choiceOf(look, 'makeup') !== 'none';
    case 'detailColor': return !PLAIN_TOPS.includes(choiceOf(look, 'top'));
    case 'bottom': case 'bottomColor': return !isDress(look);
    case 'neckColor': return choiceOf(look, 'neck') !== 'none';
    case 'bagColor': return choiceOf(look, 'backpack') !== 'none';
    case 'carRoof': return choiceOf(look, 'carBody') !== 'jeep';
    case 'carExtra': return hasRoof(look);
    case 'carSpoiler': return hasSpoiler(look);
    case 'carDecalColor': return choiceOf(look, 'carDecal') !== 'none';
    default: return true;
  }
}

/** Changes every field of a group, with the options that `isFree` allows. */
export function shuffleLook(look: Look, group: LookGroup, random: () => number = Math.random, isFree: (key: LookKey, option: number) => boolean = () => true): Look {
  const next = { ...look };
  for (const key of LOOK_KEYS) {
    if (groupOf(key) !== group) continue;
    const options = optionsOf(key).map((_, i) => i).filter((i) => isFree(key, i));
    next[key] = options[Math.floor(random() * options.length)]!;
  }
  // Whoever wants both can still choose them.
  if (choiceOf(next, 'figure') === 'feminine') next.beard = 0;
  return next;
}

/** Position of an option, by its id or by the name of its colour. */
function find(key: LookKey, option: string): number {
  const field: Choices | Colors = LOOK[key];
  const at = 'colors' in field ? field.colors.findIndex(([, name]) => name === option) : field.choices.findIndex(([id]) => id === option);
  if (at < 0) throw new Error(`There is no ${option} in ${key}`);
  return at;
}
export interface Style { name: string; group: LookGroup; look: Partial<Look> }
/** What a style does not mention goes back to these. */
const PLAIN = { character: { hat: 'none', expression: 'smile' }, car: { carRoof: 'paint' } } as const;
const style = (group: LookGroup, name: string, options: Partial<Record<LookKey, string>>): Style => ({
  name, group,
  look: Object.fromEntries(LOOK_KEYS.filter((k) => groupOf(k) === group).map((k) => {
    const option = options[k] ?? (PLAIN[group] as Partial<Record<LookKey, string>>)[k];
    return [k, option === undefined ? 0 : find(k, option)];
  })),
});

/** Whole looks to start from. */
export const STYLES: readonly Style[] = [
  style('character', 'Passeio', { figure: 'feminine', skin: 'Morena', hair: 'longcurls', hairColor: 'Castanho', top: 'dress', topColor: 'Amarelo', detailColor: 'Terra', shoes: 'sandals', earrings: 'hoops', backpack: 'sling', makeup: 'lips', makeupColor: 'Nude', eyeColor: 'Castanhos' }),
  style('character', 'Feira', { top: 'plaid', topColor: 'Verde', hat: 'straw', beard: 'moustache', shoes: 'boots', skin: 'Média', eyeColor: 'Castanhos' }),
  style('character', 'Pista', { figure: 'feminine', skin: 'Clara', hair: 'bob', hairColor: 'Rosa', top: 'crop', topColor: 'Preto', bottom: 'cargo', bottomColor: 'Cáqui', shoeColor: 'Vermelho', hat: 'headphones', hatColor: 'Branco', neck: 'chain', eyeColor: 'Verdes' }),
  style('character', 'Futebol', { skin: 'Escura', hair: 'afro', top: 'jersey', topColor: 'Preto', detailColor: 'Branco', bottom: 'shorts', bottomColor: 'Branco', shoeColor: 'Preto', expression: 'grin' }),
  style('character', 'Trabalho', { figure: 'feminine', skin: 'Marrom', hair: 'braids', top: 'blazer', topColor: 'Marinho', detailColor: 'Branco', bottomColor: 'Marinho', shoes: 'heels', shoeColor: 'Preto', glasses: 'clear', earrings: 'studs', makeup: 'full', makeupColor: 'Vinho' }),
  style('character', 'Show', { figure: 'masculine', skin: 'Muito clara', hair: 'long', hairColor: 'Ruivo', beard: 'full', top: 'jacket', topColor: 'Preto', detailColor: 'Branco', bottom: 'ripped', shoes: 'boots', shoeColor: 'Preto', glasses: 'dark', backpack: 'guitar', bagColor: 'Vinho', eyeColor: 'Azuis' }),
  style('character', 'Verão', { figure: 'feminine', skin: 'Média', hair: 'wavy', hairColor: 'Loiro', top: 'strappy', topColor: 'Coral', bottom: 'hotpants', shoes: 'flipflops', shoeColor: 'Azul-petróleo', hat: 'flower', hatColor: 'Rosa', marks: 'freckles', eyeColor: 'Cor de mel' }),
  style('character', 'Inverno', { skin: 'Clara', hair: 'curly', hairColor: 'Castanho-claro', top: 'hoodie', topColor: 'Azul-petróleo', detailColor: 'Branco', hat: 'beanie', hatColor: 'Terra', neck: 'scarf', neckColor: 'Amarelo', glasses: 'round', shoeColor: 'Branco' }),
  style('car', 'Passeio', { carBody: 'hatch', carPaint: 'Azul-petróleo', carRoof: 'cream' }),
  style('car', 'Táxi', { carBody: 'sedan', carPaint: 'Branco', carDecal: 'checkers', carDecalColor: 'Preto', carExtra: 'taxi', carWheels: 'steel' }),
  style('car', 'Praia', { carBody: 'wagon', carPaint: 'Azul-claro', carRoof: 'cream', carDecal: 'twotone', carExtra: 'surf', carWheels: 'whitewall' }),
  style('car', 'Corrida', { carBody: 'coupe', carPaint: 'Vermelho', carDecal: 'double', carSpoiler: 'wing', carWheels: 'sport', carWheelColor: 'Dourado', carGlass: 'dark', carGlow: 'orange' }),
  style('car', 'Trilha', { carBody: 'jeep', carPaint: 'Verde-escuro', carWheels: 'offroad', carWheelColor: 'Preto', carHorn: 'deep' }),
  style('car', 'Flores', { carBody: 'classic', carPaint: 'Rosa', carDecal: 'flowers', carWheels: 'whitewall', carHorn: 'beep', carSeats: 'Bege' }),
  style('car', 'Roça', { carBody: 'pickup', carPaint: 'Terra', carRoof: 'cream', carWheels: 'steel', carHorn: 'tune' }),
  style('car', 'Noite', { carBody: 'suv', carPaint: 'Preto', carGlass: 'dark', carGlow: 'blue', carWheels: 'sport', carWheelColor: 'Preto', carHorn: 'truck' }),
];

/** For somebody who comes for the first time, so that not everybody looks the same. */
export function firstLook(random: () => number = Math.random): Look {
  const pick = (group: LookGroup): Partial<Look> => {
    const styles = STYLES.filter((s) => s.group === group);
    return styles[Math.floor(random() * styles.length)]!.look;
  };
  return { ...DEFAULT_LOOK, ...pick('character'), ...pick('car') };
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
