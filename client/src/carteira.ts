// Dinheiro na tela: preços em qualquer mistura de moedas e o que falta para pagar.
import { MONEY_KEYS, cutPrice, missing, priceText, type MoneyKey, type Price } from '@seawar/shared';
import { t } from './i18n.ts';
import { pearlOk } from './settings.ts';
import { state } from './state.ts';

const ICON: Record<MoneyKey, string> = {
  gold: '<span class="coin"></span>', pearls: '<span class="pearl"></span>',
  dobrao: '<span class="obsidian coin-dobrao" title="dobrões"></span>', sucata: '<span class="obsidian coin-sucata" title="sucatas"></span>', planta: '<span class="obsidian coin-planta" title="plantas de canhão"></span>',
};
const wallet = (): Record<MoneyKey, number> => { const me = state.me!; return { gold: me.gold, pearls: me.pearls, dobrao: me.co.dobrao, sucata: me.co.sucata, planta: me.co.planta }; };
export const priceHtml = (p: Price) => MONEY_KEYS.filter((k) => p[k]).map((k) => `${ICON[k]} ${p[k]!.toLocaleString('pt-BR')}`).join(' ') || '—';
/** As moedas da progressão que o capitão tem (as plantas só aparecem para quem já achou uma). */
export const walletHtml = () => { const w = wallet(); return MONEY_KEYS.filter((k) => k !== 'planta' || w.planta > 0).map((k) => `${ICON[k]} ${w[k].toLocaleString('pt-BR')}`).join(' · '); };
export const canPay = (p: Price) => !missing(p, wallet());
/** "Faltam 300 pérolas", ou vazio se dá para pagar. */
export const lackText = (p: Price) => { const l = missing(p, wallet()); return l ? `${t('Faltam')} ${priceText(l).split(', ').map((x) => t(x)).join(', ')}` : ''; };
export const discounted = (p: Price, cut: number) => cutPrice(p, cut);
/** Confirma o gasto de pérolas, se o capitão pediu isso nas opções. */
export const payOk = (p: Price, what: string) => !p.pearls || pearlOk(p.pearls, what);
