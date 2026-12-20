// Moedas regionais: cada mar alto tem a sua, que só as criaturas de lá soltam
// e só o mercado do porto de lá aceita.
import type { Stock } from './constants.ts';
import type { MapKey } from './maps.ts';
import type { BonusMapKey } from './bonus.ts';

export type CoinKey = 'obsidiana';
export interface CoinDef { name: [string, string]; sea: MapKey; icon: string; desc: string }
export const COINS: Record<CoinKey, CoinDef> = {
  obsidiana: { name: ['obsidiana', 'obsidianas'], sea: 'cinzas', icon: '◆',
    desc: 'Lasca de vidro vulcânico. Só as criaturas do Mar das Cinzas soltam, e só o Mercado das Cinzas aceita.' },
};
export const COIN_KEYS = Object.keys(COINS) as CoinKey[];
export const isCoinKey = (k: unknown): k is CoinKey => typeof k === 'string' && k in COINS;
export const MAX_COINS = 99999;
export type Coins = Record<CoinKey, number>;
export const NO_COINS: Coins = { obsidiana: 0 };
export function normalizeCoins(raw: unknown): Coins {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out = { ...NO_COINS };
  for (const k of COIN_KEYS) out[k] = Math.max(0, Math.min(MAX_COINS, Math.floor(Number(r[k]) || 0)));
  return out;
}
export const coinName = (k: CoinKey, n: number) => `${n} ${COINS[k].name[n === 1 ? 0 : 1]}`;

// ---------- mercado regional ----------
export interface RegionGive { stock?: Partial<Stock>; crystals?: number; pearls?: number; pieces?: Partial<Record<BonusMapKey, number>> }
export interface RegionOffer { name: string; desc: string; coin: CoinKey; price: number; give: RegionGive }
export type RegionOfferKey = 'cristais' | 'perola' | 'kits' | 'escudos' | 'presas' | 'peca_fenda';
export const REGION_SHOP: Record<RegionOfferKey, RegionOffer> = {
  cristais: { name: 'Saco de cristais', desc: '5 cristais para níveis de canhão e extensões.', coin: 'obsidiana', price: 25, give: { crystals: 5 } },
  perola: { name: 'Pérola negra', desc: 'Uma pérola.', coin: 'obsidiana', price: 40, give: { pearls: 1 } },
  kits: { name: 'Caixa de reparo', desc: '2 kits de reparo.', coin: 'obsidiana', price: 12, give: { stock: { kit: 2 } } },
  escudos: { name: 'Escudos de basalto', desc: '2 escudos.', coin: 'obsidiana', price: 20, give: { stock: { escudo: 2 } } },
  presas: { name: 'Balas de presa', desc: '40 balas de presa (munição de elite contra criaturas).', coin: 'obsidiana', price: 30, give: { stock: { presa: 40 } } },
  peca_fenda: { name: 'Peça da Fenda Vulcânica', desc: 'Uma peça do mapa da Fenda Vulcânica.', coin: 'obsidiana', price: 35, give: { pieces: { fenda: 1 } } },
};
export const REGION_OFFER_KEYS = Object.keys(REGION_SHOP) as RegionOfferKey[];
export const isRegionOfferKey = (k: unknown): k is RegionOfferKey => typeof k === 'string' && k in REGION_SHOP;
/** Moeda aceita no porto deste mar (null = mar sem mercado regional). */
export const seaCoin = (sea: MapKey): CoinKey | null => COIN_KEYS.find((k) => COINS[k].sea === sea) ?? null;
