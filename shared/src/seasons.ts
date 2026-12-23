// Temporadas do calendário: cada uma traz uma moeda temporária, uma criatura de
// temporada (no Mar do Farol), um mercado próprio e um design.
// Acabada a temporada, a moeda que sobrou vira ouro no próximo login.
import { BRT_OFFSET_MS } from './league.ts';
import type { MonsterKey } from './monsters.ts';
import type { CoinKey } from './regions.ts';
import type { DesignKey } from './trophies.ts';

export type SeasonKey = 'geada' | 'regata' | 'farol' | 'brumas';
export interface SeasonDef {
  name: string; icon: string; desc: string;
  /** de [mês, dia] até [mês, dia], inclusive, no horário de Brasília (pode virar o ano) */
  from: [number, number]; to: [number, number];
  coin: CoinKey; boss: MonsterKey; design: DesignKey;
  /** clima do mar no cliente */
  weather: 'neve' | 'sol' | 'fogos' | 'nevoa';
}
export const SEASONS: Record<SeasonKey, SeasonDef> = {
  geada: { name: 'Festival das Lanternas Geladas', icon: '❄', desc: 'Neve sobre os mares e a Baleia das Lanternas no Mar do Farol. Flocos de lanterna em cada caçada.',
    from: [12, 10], to: [1, 10], coin: 'floco', boss: 'baleia_lanternas', design: 'lanternas_geladas', weather: 'neve' },
  regata: { name: 'Regata do Sol', icon: '☀', desc: 'O verão traz a Tartaruga Dourada ao Mar do Farol. Conchas de sol em cada caçada.',
    from: [1, 25], to: [2, 25], coin: 'concha', boss: 'tartaruga_dourada', design: 'vela_solar', weather: 'sol' },
  farol: { name: 'Aniversário do Farol', icon: '🎆', desc: 'Fogos no céu e o Polvo de Festa no Mar do Farol. Medalhas de aniversário em cada caçada.',
    from: [6, 15], to: [7, 10], coin: 'medalha', boss: 'polvo_festa', design: 'bandeirolas', weather: 'fogos' },
  brumas: { name: 'Noite das Brumas Mortas', icon: '🕯', desc: 'Névoa e o Galeão Afogado no Mar do Farol. Velas de breu em cada caçada.',
    from: [10, 20], to: [11, 10], coin: 'vela', boss: 'galeao_afogado', design: 'casco_afogado', weather: 'nevoa' },
};
export const SEASON_KEYS = Object.keys(SEASONS) as SeasonKey[];
export const isSeasonKey = (k: unknown): k is SeasonKey => typeof k === 'string' && Object.hasOwn(SEASONS, k);
/** Moedas de temporada (as outras moedas não vencem). */
export const SEASON_COINS = SEASON_KEYS.map((k) => SEASONS[k].coin);
export const seasonOfCoin = (c: CoinKey) => SEASON_KEYS.find((k) => SEASONS[k].coin === c) ?? null;

export const SEASON = {
  /** chance de cada caçada render moeda (quem saqueia), mais um pouco por nível da presa */
  drop: 0.12, dropPerLevel: 0.004,
  /** a criatura da temporada sobe a cada tantos minutos (se não houver outra viva) */
  bossEvery: 90,
  /** moedas por capitão que divide a criatura */
  boss: [12, 20] as [number, number],
  /** ouro por moeda que sobrou quando a temporada acaba */
  leftoverGold: 1200,
} as const;

const md = (m: number, d: number) => m * 100 + d;
const localDate = (now: number) => { const t = new Date(now + BRT_OFFSET_MS); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
/** Temporada valendo agora (ou null). */
export function activeSeason(now: number): SeasonKey | null {
  const { m, d } = localDate(now), x = md(m, d);
  for (const k of SEASON_KEYS) {
    const s = SEASONS[k], a = md(...s.from), b = md(...s.to);
    if (a <= b ? x >= a && x <= b : x >= a || x <= b) return k;
  }
  return null;
}
/** Fim (ms) da temporada que vale agora: meia-noite de Brasília depois do último dia. */
export function seasonEndsAt(k: SeasonKey, now: number): number {
  const { y, m } = localDate(now), s = SEASONS[k];
  const year = s.from[0] > s.to[0] && m >= s.from[0] ? y + 1 : y;
  return Date.UTC(year, s.to[0] - 1, s.to[1] + 1) - BRT_OFFSET_MS;
}
/** Início (ms) da temporada que vale agora. */
export function seasonBeganAt(k: SeasonKey, now: number): number {
  const { y, m } = localDate(now), s = SEASONS[k];
  return Date.UTC(s.from[0] > s.to[0] && m <= s.to[0] ? y - 1 : y, s.from[0] - 1, s.from[1]) - BRT_OFFSET_MS;
}
/** Início (ms) da próxima ocorrência da temporada. */
export function seasonStartsAt(k: SeasonKey, now: number): number {
  const { y } = localDate(now), s = SEASONS[k];
  for (const yy of [y - 1, y, y + 1]) {
    const t = Date.UTC(yy, s.from[0] - 1, s.from[1]) - BRT_OFFSET_MS;
    if (t > now) return t;
  }
  return Infinity;
}
/** Próxima temporada a começar (para o aviso no cliente). */
export function nextSeason(now: number): { key: SeasonKey; start: number } {
  return SEASON_KEYS.map((key) => ({ key, start: seasonStartsAt(key, now) })).sort((a, b) => a.start - b.start)[0]!;
}
export interface SeasonSnap { active: { key: SeasonKey; end: number } | null; next: { key: SeasonKey; start: number } }
export const seasonSnap = (now: number): SeasonSnap => {
  const k = activeSeason(now);
  return { active: k ? { key: k, end: seasonEndsAt(k, now) } : null, next: nextSeason(now) };
};
