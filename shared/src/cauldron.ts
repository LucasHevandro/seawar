// Caldeirão das Marés: no porto, o capitão joga pérolas no caldeirão e tira um prêmio sorteado.
// Prêmios com peso: quanto maior o peso, mais comum. O design Espuma das Marés só sai daqui.
import type { StockKey } from './constants.ts';

export const CAULDRON = {
  /** pérolas por lance */
  pearls: 12,
  /** lance de dez: sai mais barato */
  pack: 10, packPearls: 100,
  /** nível mínimo do capitão */
  level: 5,
  /** design repetido vira pérolas */
  designRefund: 60,
} as const;

export type CauldronPrizeKey = 'ouro' | 'cristais' | 'kit' | 'elite' | 'peca' | 'gema' | 'gema_rara' | 'perolas' | 'design';
export interface CauldronPrizeDef { name: string; icon: string; weight: number; rare?: boolean }
export const CAULDRON_PRIZES: Record<CauldronPrizeKey, CauldronPrizeDef> = {
  ouro: { name: 'Saco de ouro', icon: '💰', weight: 30 },
  cristais: { name: 'Cristais', icon: '🔷', weight: 18 },
  elite: { name: 'Munição de elite', icon: '🎯', weight: 14 },
  kit: { name: 'Kits de reparo', icon: '🧰', weight: 12 },
  peca: { name: 'Peça de mapa', icon: '🗺️', weight: 10 },
  gema: { name: 'Gema', icon: '💎', weight: 8 },
  perolas: { name: 'Pérolas de volta', icon: '🦪', weight: 4 },
  gema_rara: { name: 'Gema lapidada', icon: '💠', weight: 3, rare: true },
  design: { name: 'Design Espuma das Marés', icon: '🌊', weight: 1, rare: true },
};
export const CAULDRON_KEYS = Object.keys(CAULDRON_PRIZES) as CauldronPrizeKey[];
export const CAULDRON_WEIGHT = CAULDRON_KEYS.reduce((t, k) => t + CAULDRON_PRIZES[k].weight, 0);
/** munições de elite que o caldeirão pode dar */
export const CAULDRON_ELITE: StockKey[] = ['sangria', 'presa', 'geada', 'centelha'];

/** Sorteia um prêmio (r em [0, 1)). */
export function rollCauldron(r: number): CauldronPrizeKey {
  let x = r * CAULDRON_WEIGHT;
  for (const k of CAULDRON_KEYS) { x -= CAULDRON_PRIZES[k].weight; if (x < 0) return k; }
  return 'ouro';
}
/** Custo de um lance ou de um pacote. */
export const cauldronCost = (n: 1 | 10) => n === 10 ? CAULDRON.packPearls : CAULDRON.pearls;

/** O que saiu, como o cliente mostra. */
export interface CauldronPrize { k: CauldronPrizeKey; text: string }
