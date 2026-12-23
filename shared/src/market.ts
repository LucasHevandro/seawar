// Mercado dos capitães: um capitão põe itens do porão à venda por ouro;
// outro compra. O ouro (menos a taxa) e os itens que voltam
// esperam o vendedor no balcão até ele recolher.
import { isStockKey, MAX_STOCK, type StockKey } from './constants.ts';

export const MARKET = {
  /** anúncios abertos por capitão */
  maxListings: 8,
  /** parte do preço que fica com o mercado */
  tax: 0.05,
  maxPrice: 100_000_000,
  /** dias até o anúncio vencer e os itens voltarem */
  days: 7,
  /** anúncios por página da lista */
  show: 30,
  /** negócios mostrados no histórico */
  history: 20,
} as const;

/** Itens que não vão ao mercado: ferro, que a tripulação funde de graça. */
const BLOCKED: StockKey[] = ['ferro'];
export const tradable = (k: unknown): k is StockKey => isStockKey(k) && !BLOCKED.includes(k);
/** Quanto o vendedor recebe por uma venda. */
export const marketNet = (price: number) => price - Math.ceil(price * MARKET.tax);
/** Por que este anúncio não pode ser feito (null = pode). */
export function listingBlock(item: unknown, qty: number, price: number): string | null {
  if (!tradable(item)) return 'Esse item não vai ao mercado.';
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_STOCK) return 'Quantidade inválida.';
  if (!Number.isInteger(price) || price < 1 || price > MARKET.maxPrice) return `Preço entre 1 e ${MARKET.maxPrice.toLocaleString('pt-BR')} de ouro.`;
  return null;
}

/** Um anúncio como o cliente vê. */
export interface MarketListing { id: number; seller: string; item: StockKey; qty: number; price: number; mine?: 1; until: number }
/** O que espera o vendedor no balcão. */
export interface MarketPending { gold: number; items: Partial<Record<StockKey, number>>; sold: number }
/** novo: mais recentes; preco: menor preço; unidade: menor preço por unidade */
export type MarketSort = 'novo' | 'preco' | 'unidade';
/** Negócio fechado deste capitão, como vendedor (sold) ou comprador. */
export interface MarketTrade { at: number; item: StockKey; qty: number; price: number; sold: boolean; other: string }
export interface MarketSnap { list: MarketListing[]; pending: MarketPending; total: number; page: number; history: MarketTrade[] }
