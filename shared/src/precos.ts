// Preços em mais de uma moeda. Quem cobra é sempre o servidor (veja `pay` em loja.ts).
export type MoneyKey = 'gold' | 'pearls' | 'dobrao' | 'sucata' | 'planta';
export type Price = Partial<Record<MoneyKey, number>>;
export const MONEY_KEYS: MoneyKey[] = ['gold', 'pearls', 'dobrao', 'sucata', 'planta'];
export const addPrice = (a: Price, b: Price): Price => {
  const out: Price = { ...a };
  for (const k of MONEY_KEYS) if (b[k]) out[k] = (out[k] ?? 0) + b[k]!;
  return out;
};
export const mulPrice = (p: Price, n: number): Price => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v * n]));
/** Preço com desconto (sucata e plantas não entram: são material, não moeda). */
export const cutPrice = (p: Price, cut: number): Price => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, k === 'sucata' || k === 'planta' ? v : Math.ceil(+(v * (1 - cut)).toFixed(6))]));
/** O que falta na carteira para pagar (null = dá para pagar). */
export function missing(p: Price, have: Record<MoneyKey, number>): Price | null {
  const out: Price = {};
  for (const k of MONEY_KEYS) if ((p[k] ?? 0) > have[k]) out[k] = p[k]! - have[k];
  return Object.keys(out).length ? out : null;
}
const NAME: Record<MoneyKey, [string, string]> = { gold: ['de ouro', 'de ouro'], pearls: ['pérola', 'pérolas'], dobrao: ['dobrão', 'dobrões'], sucata: ['de sucata', 'de sucata'], planta: ['planta de canhão', 'plantas de canhão'] };
/** "1500 de ouro, 30 de sucata". */
export const priceText = (p: Price) => MONEY_KEYS.filter((k) => p[k]).map((k) => `${p[k]} ${NAME[k][p[k] === 1 ? 0 : 1]}`).join(', ');
