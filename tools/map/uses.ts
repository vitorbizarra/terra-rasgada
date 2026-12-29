import type { BuildingUse } from '../../shared/mapFormat.ts';
import type { Tags } from './osm.ts';

/** OSM value to the text of a generic sign. The names of real businesses are left out. */
const TRADES: Record<string, string> = {
  pharmacy: 'FARMÁCIA',
  bank: 'BANCO',
  restaurant: 'RESTAURANTE',
  fast_food: 'LANCHONETE',
  cafe: 'CAFÉ',
  pub: 'BAR',
  bar: 'BAR',
  ice_cream: 'SORVETERIA',
  doctors: 'CLÍNICA',
  clinic: 'CLÍNICA',
  dentist: 'DENTISTA',
  cinema: 'CINEMA',
  library: 'BIBLIOTECA',
  marketplace: 'MERCADO',
  arts_centre: 'CULTURA',
  museum: 'MUSEU',
  hotel: 'HOTEL',
  clothes: 'MODAS',
  shoes: 'CALÇADOS',
  department_store: 'MAGAZINE',
  mall: 'GALERIA',
  bakery: 'PADARIA',
  butcher: 'AÇOUGUE',
  supermarket: 'MERCADO',
  greengrocer: 'HORTIFRUTI',
  optician: 'ÓTICA',
  newsagent: 'BANCA',
  furniture: 'MÓVEIS',
  beauty: 'BELEZA',
  hairdresser: 'CABELEIREIRO',
  gift: 'PRESENTES',
  jewelry: 'JOIAS',
  perfumery: 'PERFUMARIA',
  copyshop: 'XEROX',
  sewing: 'ARMARINHO',
  lottery: 'LOTÉRICA',
  car: 'VEÍCULOS',
  car_repair: 'AUTO CENTER',
  money_lender: 'CRÉDITO',
};

/** Signs for shops whose kind of business is unknown. */
export const COMMON_TRADES = [
  'MODAS', 'CALÇADOS', 'LANCHONETE', 'PADARIA', 'PRESENTES', 'ELETRÔNICOS', 'PAPELARIA', 'MÓVEIS', 'ÓTICA',
  'CABELEIREIRO', 'ARMARINHO', 'BAZAR', 'CELULARES', 'FERRAGENS', 'BRINQUEDOS', 'FARMÁCIA', 'RESTAURANTE',
  'PET SHOP', 'BICICLETAS', 'TINTAS', 'BOLSAS', 'UTILIDADES', 'PASTELARIA', 'AÇAÍ',
] as const;

/** Every text that a sign can have, for the page of the records. */
export const TRADE_NAMES = [...new Set([...COMMON_TRADES, ...Object.values(TRADES)])].sort((a, b) => a.localeCompare(b, 'pt'));

export function tradeOf(t: Tags): string | undefined {
  for (const key of ['shop', 'amenity', 'tourism']) {
    const trade = TRADES[t[key] ?? ''];
    if (trade) return trade;
  }
  return undefined;
}

/** `r` decides the cases that the tags leave open. */
export function buildingUse(t: Tags, height: number, commercialStreet: boolean, r: number): BuildingUse {
  const kind = t['building'];
  if (kind === 'roof' || kind === 'carport') return 'canopy';
  if (kind === 'cathedral') return 'cathedral';
  if (kind === 'church' || kind === 'chapel') return height > 5 || t['amenity'] === 'place_of_worship' ? 'church' : 'public';
  if (kind === 'warehouse' || kind === 'industrial' || kind === 'shed') return 'warehouse';
  if (kind === 'public' || kind === 'school' || kind === 'university' || kind === 'train_station') return 'public';
  if (t['tourism'] === 'museum' || t['amenity'] === 'library' || t['amenity'] === 'arts_centre') return 'public';
  if (kind === 'office' || t['office']) return height > 9 ? 'office' : 'shop';
  if (kind === 'apartments' || t['tourism'] === 'hotel') return 'apartments';
  if (kind === 'retail' || kind === 'commercial' || t['shop'] || tradeOf(t)) return height > 14 ? 'office' : 'shop';
  if (height > 12) return r < 0.6 ? 'apartments' : 'office';
  if (kind === 'house' || kind === 'detached' || kind === 'semidetached_house' || kind === 'residential') return 'house';
  return r < (commercialStreet ? 0.85 : 0.35) ? 'shop' : 'house';
}
