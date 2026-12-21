// Moedas regionais: cada mar alto tem a sua, que só as criaturas de lá soltam
// e só o mercado do porto de lá aceita.
import type { Stock } from './constants.ts';
import type { MapKey } from './maps.ts';
import type { BonusMapKey } from './bonus.ts';
import type { DesignKey } from './trophies.ts';

export type CoinKey = 'obsidiana' | 'ambar' | 'estilha' | 'selo' | 'ficha' | 'insignia';
export interface CoinDef { name: [string, string]; sea: MapKey; icon: string; desc: string; /** mercado em todos os portos, com este nome */ anyPort?: true; shop?: string }
export const COINS: Record<CoinKey, CoinDef> = {
  obsidiana: { name: ['obsidiana', 'obsidianas'], sea: 'cinzas', icon: '◆',
    desc: 'Lasca de vidro vulcânico. Só as criaturas do Mar das Cinzas soltam, e só o Mercado das Cinzas aceita.' },
  ambar: { name: ['âmbar', 'âmbares'], sea: 'miragens', icon: '⬢',
    desc: 'Resina fóssil que brilha ao sol. Só as criaturas do Mar das Miragens soltam, e só o Mercado das Miragens aceita.' },
  ficha: { name: ['ficha de festa', 'fichas de festa'], sea: 'principal', icon: '✪', anyPort: true, shop: 'Barraca do Festival',
    desc: 'Ficha dos eventos: o Kraken, os baús da Corrida das Pérolas e as caçadas da Maré Dourada. A Barraca do Festival, em todos os portos, aceita.' },
  insignia: { name: ['insígnia da liga', 'insígnias da liga'], sea: 'principal', icon: '✠', anyPort: true, shop: 'Salão da Liga',
    desc: 'Vem com o prêmio de fim de temporada da liga (três por pérola do prêmio). O Salão da Liga, em todos os portos, aceita.' },
  selo: { name: ['selo da Fenda', 'selos da Fenda'], sea: 'fenda', icon: '⬣', anyPort: true, shop: 'Loja da Fenda',
    desc: 'Selo de lava esfriada. Vem das ondas e do baú da Fenda Vulcânica e da Garganta Abissal; a Loja da Fenda, em todos os portos, aceita.' },
  estilha: { name: ['estilha de eclipse', 'estilhas de eclipse'], sea: 'eclipse', icon: '✦',
    desc: 'Lasca de metal negro que não reflete luz. Só as criaturas do Mar do Eclipse soltam, e só o Mercado do Eclipse aceita.' },
};
export const COIN_KEYS = Object.keys(COINS) as CoinKey[];
export const isCoinKey = (k: unknown): k is CoinKey => typeof k === 'string' && k in COINS;
export const MAX_COINS = 99999;
export type Coins = Record<CoinKey, number>;
export const NO_COINS: Coins = { obsidiana: 0, ambar: 0, estilha: 0, selo: 0, ficha: 0, insignia: 0 };
export function normalizeCoins(raw: unknown): Coins {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out = { ...NO_COINS };
  for (const k of COIN_KEYS) out[k] = Math.max(0, Math.min(MAX_COINS, Math.floor(Number(r[k]) || 0)));
  return out;
}
export const coinName = (k: CoinKey, n: number) => `${n} ${COINS[k].name[n === 1 ? 0 : 1]}`;

// ---------- mercado regional ----------
export interface RegionGive { stock?: Partial<Stock>; crystals?: number; pearls?: number; pieces?: Partial<Record<BonusMapKey, number>>; design?: DesignKey }
export interface RegionOffer { name: string; desc: string; coin: CoinKey; price: number; give: RegionGive }
export type RegionOfferKey = 'cristais' | 'perola' | 'kits' | 'escudos' | 'presas' | 'peca_fenda'
  | 'ambar_cristais' | 'ambar_perolas' | 'ambar_polvora' | 'ambar_amuletos' | 'estilha_cristais' | 'estilha_perolas' | 'estilha_elite' | 'estilha_placas'
  | 'selo_medalhao' | 'selo_cristais' | 'selo_peconha' | 'selo_abismo' | 'selo_perolas'
  | 'ficha_bilhetes' | 'ficha_foguetes' | 'ficha_gemas' | 'ficha_perolas' | 'ficha_design' | 'insignia_design'
  | 'insignia_cristais' | 'insignia_sangria' | 'insignia_medalhoes' | 'insignia_perolas';
export const REGION_SHOP: Record<RegionOfferKey, RegionOffer> = {
  cristais: { name: 'Saco de cristais', desc: '5 cristais para níveis de canhão e extensões.', coin: 'obsidiana', price: 25, give: { crystals: 5 } },
  perola: { name: 'Pérola negra', desc: 'Uma pérola.', coin: 'obsidiana', price: 40, give: { pearls: 1 } },
  kits: { name: 'Caixa de reparo', desc: '2 kits de reparo.', coin: 'obsidiana', price: 12, give: { stock: { kit: 2 } } },
  escudos: { name: 'Escudos de basalto', desc: '2 escudos.', coin: 'obsidiana', price: 20, give: { stock: { escudo: 2 } } },
  presas: { name: 'Balas de presa', desc: '40 balas de presa (munição de elite contra criaturas).', coin: 'obsidiana', price: 30, give: { stock: { presa: 40 } } },
  peca_fenda: { name: 'Peça da Fenda Vulcânica', desc: 'Uma peça do mapa da Fenda Vulcânica.', coin: 'obsidiana', price: 35, give: { pieces: { fenda: 1 } } },
  ambar_cristais: { name: 'Baú de cristais', desc: '10 cristais.', coin: 'ambar', price: 30, give: { crystals: 10 } },
  ambar_perolas: { name: 'Colar de pérolas', desc: '3 pérolas.', coin: 'ambar', price: 75, give: { pearls: 3 } },
  ambar_polvora: { name: 'Barril de pólvora fina', desc: '60 cargas de pólvora fina.', coin: 'ambar', price: 25, give: { stock: { polvora: 60 } } },
  ambar_amuletos: { name: 'Amuletos do deserto', desc: '3 amuletos.', coin: 'ambar', price: 30, give: { stock: { amuleto: 3 } } },
  estilha_cristais: { name: 'Cofre de cristais', desc: '20 cristais.', coin: 'estilha', price: 35, give: { crystals: 20 } },
  estilha_perolas: { name: 'Pérolas negras', desc: '6 pérolas.', coin: 'estilha', price: 90, give: { pearls: 6 } },
  estilha_elite: { name: 'Munição do eclipse', desc: '60 balas de peçonha e 60 sangradoras.', coin: 'estilha', price: 45, give: { stock: { peconha: 60, sangria: 60 } } },
  estilha_placas: { name: 'Placas de metal negro', desc: '80 placas de blindagem.', coin: 'estilha', price: 30, give: { stock: { placa: 80 } } },
  selo_medalhao: { name: 'Medalhão do Motim', desc: 'Abre a Baía do Motim (raide).', coin: 'selo', price: 30, give: { stock: { medalhao: 1 } } },
  selo_cristais: { name: 'Cofre de cristais', desc: '12 cristais.', coin: 'selo', price: 45, give: { crystals: 12 } },
  selo_peconha: { name: 'Barril de peçonha', desc: '80 balas de peçonha (elite).', coin: 'selo', price: 25, give: { stock: { peconha: 80 } } },
  selo_abismo: { name: 'Peça da Garganta Abissal', desc: 'Uma peça do mapa de grupo da Garganta Abissal.', coin: 'selo', price: 20, give: { pieces: { abismo: 1 } } },
  ficha_bilhetes: { name: 'Bilhetes das Brumas', desc: '2 bilhetes das Brumas.', coin: 'ficha', price: 8, give: { stock: { bilhete: 2 } } },
  ficha_foguetes: { name: 'Fogos de festa', desc: '20 foguetes.', coin: 'ficha', price: 6, give: { stock: { foguete: 20 } } },
  ficha_gemas: { name: 'Peças de mapa', desc: '2 peças do Cemitério de Naufrágios.', coin: 'ficha', price: 10, give: { pieces: { naufragios: 2 } } },
  ficha_perolas: { name: 'Pérolas de festa', desc: '3 pérolas.', coin: 'ficha', price: 15, give: { pearls: 3 } },
  ficha_design: { name: 'Design: Lanternas de Festa', desc: 'Visual do navio com lanternas coloridas (Oficina, aba Designs).', coin: 'ficha', price: 60, give: { design: 'festa' } },
  insignia_design: { name: 'Design: Estandarte da Liga', desc: 'Visual do navio nas cores do Salão da Liga (Oficina, aba Designs).', coin: 'insignia', price: 80, give: { design: 'liga' } },
  insignia_cristais: { name: 'Baú de cristais', desc: '20 cristais.', coin: 'insignia', price: 30, give: { crystals: 20 } },
  insignia_sangria: { name: 'Barril sangrador', desc: '120 balas sangradoras (elite).', coin: 'insignia', price: 20, give: { stock: { sangria: 120 } } },
  insignia_medalhoes: { name: 'Medalhões do Motim', desc: '2 medalhões do Motim.', coin: 'insignia', price: 15, give: { stock: { medalhao: 2 } } },
  insignia_perolas: { name: 'Cofre de pérolas', desc: '10 pérolas.', coin: 'insignia', price: 25, give: { pearls: 10 } },
  selo_perolas: { name: 'Bolsa de pérolas', desc: '4 pérolas.', coin: 'selo', price: 40, give: { pearls: 4 } },
};
export const REGION_OFFER_KEYS = Object.keys(REGION_SHOP) as RegionOfferKey[];
export const isRegionOfferKey = (k: unknown): k is RegionOfferKey => typeof k === 'string' && k in REGION_SHOP;
/** Moeda aceita no porto deste mar (null = mar sem mercado regional). */
export const seaCoin = (sea: MapKey): CoinKey | null => COIN_KEYS.find((k) => COINS[k].sea === sea) ?? null;
