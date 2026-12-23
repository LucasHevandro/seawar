// Passe da temporada: gratuito, um por temporada. Dezesseis missões, abertas em quatro levas, dão pontos; as missões do dia
// também. A cada tantos pontos o capitão sobe um degrau, que paga na hora. Nada se aceita nem se recebe à mão.
import type { StockKey } from './constants.ts';
import { DAILY, dailyPearls } from './daily.ts';
import { dayKey } from './league.ts';
import { MONSTERS } from './monsters.ts';
import { COINS } from './regions.ts';
import { SEASONS, activeSeason, isSeasonKey, seasonBeganAt, seasonEndsAt, type SeasonKey } from './seasons.ts';

export type PassKind =
  /** criaturas ou navios piratas afundados, em qualquer mar */
  | 'beast' | 'pirate'
  /** navios piratas tomados por abordagem */
  | 'board'
  | 'glint' | 'wreck'
  /** moedas da temporada ganhas em caçadas */
  | 'coin'
  /** ajudar a afundar a criatura da temporada */
  | 'boss'
  /** dias com as três missões do dia cumpridas */
  | 'daily';
export interface PassGoal { kind: PassKind; count: number }

export const PASS = {
  minLevel: DAILY.minLevel,
  /** pontos por degrau */
  step: 150,
  /** pontos por missão da temporada, por missão do dia e por criatura da temporada */
  goal: 100, daily: 25, boss: 50,
  /** dias entre uma leva e a seguinte; as que abriram ficam até o fim */
  batchDays: 5, batchSize: 4,
} as const;

/** As missões, na ordem das levas. */
export const PASS_GOALS: readonly PassGoal[] = [
  { kind: 'beast', count: 30 }, { kind: 'glint', count: 10 }, { kind: 'wreck', count: 10 }, { kind: 'coin', count: 10 },
  { kind: 'pirate', count: 25 }, { kind: 'board', count: 6 }, { kind: 'daily', count: 2 }, { kind: 'boss', count: 1 },
  { kind: 'beast', count: 60 }, { kind: 'coin', count: 25 }, { kind: 'glint', count: 20 }, { kind: 'pirate', count: 40 },
  { kind: 'boss', count: 3 }, { kind: 'daily', count: 4 }, { kind: 'board', count: 12 }, { kind: 'wreck', count: 20 },
];
export const PASS_BATCHES = PASS_GOALS.length / PASS.batchSize;

export type PassPrize =
  | { kind: 'coin' | 'pearls' | 'cards' | 'dobrao'; n: number }
  | { kind: 'stock'; item: StockKey; n: number }
  | { kind: 'design' };
type Rung = { coin: number } | { pearls: number } | { cards: number } | { dobrao: number } | { item: StockKey; n: number } | { ammo: number } | { design: true };
/** `pearls` é quantas vezes o prêmio de uma missão do dia; `ammo`, balas de elite da temporada. */
const RUNGS: readonly Rung[] = [
  { coin: 10 }, { pearls: 1 }, { item: 'kit', n: 5 }, { coin: 15 }, { pearls: 2 }, { cards: 5 },
  { coin: 20 }, { ammo: 2000 }, { pearls: 3 }, { dobrao: 25 }, { coin: 25 }, { design: true },
];
export const PASS_STEPS = RUNGS.length;
export const PASS_MAX = PASS_STEPS * PASS.step;
const AMMO_OF: Record<SeasonKey, StockKey> = { geada: 'geada', regata: 'sangria', farol: 'brasa', brumas: 'peconha' };

/** O que o degrau paga a um capitão deste nível. Cartas e dobrões só servem mais adiante: antes disso viram pérolas. */
export function passPrize(k: SeasonKey, step: number, lvl: number): PassPrize {
  const r = RUNGS[step]!, pearls = (mul: number): PassPrize => ({ kind: 'pearls', n: mul * dailyPearls(lvl) });
  if ('coin' in r) return { kind: 'coin', n: r.coin };
  if ('pearls' in r) return pearls(r.pearls);
  if ('cards' in r) return lvl >= DAILY.cardsLevel ? { kind: 'cards', n: r.cards } : pearls(1);
  if ('dobrao' in r) return lvl >= 20 ? { kind: 'dobrao', n: r.dobrao } : pearls(1);
  if ('item' in r) return { kind: 'stock', item: r.item, n: r.n };
  if ('ammo' in r) return { kind: 'stock', item: AMMO_OF[k], n: r.ammo };
  return { kind: 'design' };
}

/** Salvo com as missões: a temporada (chave e dia em que acaba), o progresso, os pontos e os degraus já pagos. */
export interface PassState { k: SeasonKey; id: string; p: number[]; pts: number; n: number }
/** Esta edição da temporada. Fora de época só acontece em teste, com a temporada ligada à mão. */
export const passId = (k: SeasonKey, now: number) => (activeSeason(now) === k ? dayKey(seasonEndsAt(k, now) - 1) : 'teste');
export const newPass = (k: SeasonKey, now: number): PassState => ({ k, id: passId(k, now), p: PASS_GOALS.map(() => 0), pts: 0, n: 0 });

/** Quando a leva abre (ms). */
export const passOpensAt = (k: SeasonKey, batch: number, now: number) => (activeSeason(now) === k ? seasonBeganAt(k, now) + batch * PASS.batchDays * 86400e3 : 0);
export const passOpen = (k: SeasonKey, goal: number, now: number) => now >= passOpensAt(k, Math.floor(goal / PASS.batchSize), now);
export const passStep = (pts: number) => Math.min(PASS_STEPS, Math.floor(pts / PASS.step));

export const clonePass = (s: PassState): PassState => ({ ...s, p: [...s.p] });
export function normalizePass(raw: unknown): PassState | undefined {
  const o = raw as Partial<PassState> | null;
  if (!o || typeof o !== 'object' || !isSeasonKey(o.k) || typeof o.id !== 'string' || o.id.length > 10 || !Array.isArray(o.p)) return undefined;
  const int = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0))), pts = int(o.pts, PASS_MAX);
  return { k: o.k, id: o.id, p: PASS_GOALS.map((g, i) => int(o.p![i], g.count)), pts, n: int(o.n, PASS_STEPS) };
}

export function passText(g: PassGoal, k: SeasonKey): string {
  const coins = COINS[SEASONS[k].coin].name[1], boss = MONSTERS[SEASONS[k].boss].name;
  switch (g.kind) {
    case 'beast': return `Afunde ${g.count} criaturas`;
    case 'pirate': return `Afunde ou tome ${g.count} navios piratas`;
    case 'board': return `Tome ${g.count} navios piratas por abordagem`;
    case 'glint': return `Recolha ${g.count} brilhos dourados`;
    case 'wreck': return `Recolha ${g.count} destroços`;
    case 'coin': return `Junte ${g.count} ${coins} em caçadas`;
    case 'boss': return g.count > 1 ? `Ajude a afundar ${g.count} vezes: ${boss}` : `Ajude a afundar: ${boss}`;
    case 'daily': return `Cumpra as três missões do dia em ${g.count} dias`;
  }
}
