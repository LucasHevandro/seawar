// Missões do dia: três por dia, iguais para todos os capitães da mesma faixa de nível. Não se aceitam nem se recebem: contam sozinhas
// e pagam na hora, em pérolas; quem cumpre as três ganha mais pérolas e, do nível 10 em diante, cartas náuticas.
import type { MapKey } from './maps.ts';
import { MONSTERS, MONSTER_KEYS, isBeast, type MonsterKey } from './monsters.ts';

export type DailyGoal =
  /** afundar criaturas de um tipo */
  | { kind: 'beast'; monster: MonsterKey; count: number }
  /** afundar ou tomar navios piratas daquele mar */
  | { kind: 'pirate'; sea: MapKey; count: number }
  /** tomar navios piratas por abordagem, em qualquer mar */
  | { kind: 'board'; count: number }
  /** recolher brilhos dourados ou destroços, em qualquer mar */
  | { kind: 'glint' | 'wreck'; count: number };

/** O que está salvo: o dia, o nível do capitão quando ele abriu (as metas não mudam se ele subir) e o progresso de cada uma. */
export interface DailyState { d: string; lvl: number; p: number[] }

export const DAILY = {
  minLevel: 5,
  slots: 3,
  /** cartas náuticas por cumprir as três */
  cards: 5, cardsLevel: 10,
  /** cumprir as três paga mais este tanto de vezes o prêmio de uma */
  allMul: 2,
} as const;

/** Faixas de nível: o mar das metas e as pérolas por missão, perto do que rende a caça de quatro ou cinco navios de lá. */
const BANDS: { from: number; sea: MapKey; pearls: number }[] = [
  { from: 30, sea: 'cinzas', pearls: 6000 }, { from: 20, sea: 'tormenta', pearls: 2500 }, { from: 10, sea: 'correntes', pearls: 800 }, { from: 0, sea: 'brumas', pearls: 300 },
];
const bandOf = (lvl: number) => BANDS.find((b) => lvl >= b.from)!;
export const dailyPearls = (lvl: number) => bandOf(lvl).pearls;
export const dailyCards = (lvl: number) => (lvl >= DAILY.cardsLevel ? DAILY.cards : 0);

/** Número fixo por dia e casa: todos sorteiam o mesmo, e o servidor não precisa guardar as metas. */
function pick(day: string, slot: number, n: number) {
  let h = 2166136261;
  for (const c of `${day}#${slot}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) % n;
}

/** As três metas de um dia para um capitão deste nível: uma criatura, os piratas e uma de navegar. */
export function dailyGoals(day: string, lvl: number): DailyGoal[] {
  const sea = bandOf(lvl).sea;
  const beasts = MONSTER_KEYS.filter((k) => { const m = MONSTERS[k]; return m.sea === sea && m.count > 0 && isBeast(m) && !m.boss && !m.event && !m.season; })
    .sort((a, b) => MONSTERS[a].power - MONSTERS[b].power);
  const fit = beasts.filter((k, i) => i === 0 || MONSTERS[k].power <= lvl);
  const ships: DailyGoal[] = [{ kind: 'pirate', sea, count: 6 }, { kind: 'pirate', sea, count: 8 }, { kind: 'board', count: 3 }];
  const sail: DailyGoal[] = [{ kind: 'glint', count: 6 }, { kind: 'wreck', count: 6 }];
  return [{ kind: 'beast', monster: fit[pick(day, 0, fit.length)]!, count: 8 }, ships[pick(day, 1, ships.length)]!, sail[pick(day, 2, sail.length)]!];
}

export const newDaily = (day: string, lvl: number): DailyState => ({ d: day, lvl, p: [0, 0, 0] });
/** Quantas das três já foram cumpridas. */
export const dailyDone = (s: DailyState) => dailyGoals(s.d, s.lvl).filter((g, i) => (s.p[i] ?? 0) >= g.count).length;

/** Limpa o que vem do banco (undefined = nada que preste: abre outra no próximo passo). */
export function normalizeDaily(raw: unknown): DailyState | undefined {
  const o = raw as Partial<DailyState> | null;
  if (!o || typeof o !== 'object' || typeof o.d !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(o.d) || !Array.isArray(o.p)) return undefined;
  const lvl = Math.max(DAILY.minLevel, Math.min(40, Math.floor(Number(o.lvl) || 0)));
  return { d: o.d, lvl, p: dailyGoals(o.d, lvl).map((g, i) => Math.max(0, Math.min(g.count, Math.floor(Number(o.p![i]) || 0)))) };
}

export function dailyText(g: DailyGoal, seaNames: Record<MapKey, string>): string {
  if (g.kind === 'beast') return `Afunde ${g.count} × ${MONSTERS[g.monster].name}`;
  if (g.kind === 'pirate') return `Afunde ou tome ${g.count} navios piratas · ${seaNames[g.sea]}`;
  if (g.kind === 'board') return `Tome ${g.count} navios piratas por abordagem`;
  return g.kind === 'glint' ? `Recolha ${g.count} brilhos dourados` : `Recolha ${g.count} destroços`;
}
