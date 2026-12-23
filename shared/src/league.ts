// Liga mensal, semana da regata e eventos agendados.
// Horários no fuso de Brasília (UTC−3, sem horário de verão).
import type { Bonus } from './progression.ts';
import type { DesignKey } from './trophies.ts';

export const BRT_OFFSET_MS = -3 * 3600_000;
const DAY = 86_400_000, WEEK = 7 * DAY;

// ---------- semana (Regata das Boias) ----------
/** Início da semana que contém `now`: segunda-feira 00:00 em Brasília (ms). */
export function seasonStart(now: number): number {
  const local = now + BRT_OFFSET_MS;
  const day = Math.floor(local / DAY);
  // 1970-01-01 foi quinta-feira: (dia + 3) % 7 dá 0 na segunda
  const monday = day - ((day + 3) % 7);
  return monday * DAY - BRT_OFFSET_MS;
}
export const seasonEnd = (now: number) => seasonStart(now) + WEEK;
/** Chave da semana: data local da segunda-feira em que começou (ex.: 2026-12-14). */
export const seasonKey = (now: number) => new Date(seasonStart(now) + BRT_OFFSET_MS).toISOString().slice(0, 10);

// ---------- mês (liga) ----------
/** Dia em Brasília (ex.: 2026-12-14): conta os dias ativos do capitão. */
export const dayKey = (now: number) => new Date(now + BRT_OFFSET_MS).toISOString().slice(0, 10);
/** Chave do ciclo da liga: o mês em Brasília (ex.: 2026-12). */
export const leagueKey = (now: number) => dayKey(now).slice(0, 7);
/** Fim do ciclo `key` (ms), ou do ciclo `more` meses à frente. */
export const leagueEnd = (key: string, more = 0) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) + more, 1) - BRT_OFFSET_MS;
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const leagueMonth = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;

export type DivisionKey = 'bronze' | 'prata' | 'ouro' | 'almirantado';
export interface DivisionDef {
  name: string; icon: string; color: string;
  /** dano a mais de quem está na liga, enquanto estiver nela */
  dmg: number;
  /** bônus do mês seguinte para o terço de cima: casco, Couraça, slots e dano por salva de elite */
  buff: { hull: number; shield: number; gun: number; ext: number; elite: number };
  /** prêmio de fim de mês para cada capitão ativo */
  pearls: number; dobrao: number;
  /** o que falta, além de ficar no terço de cima da liga anterior, para subir a esta */
  need: { points: number; days: number; level: number };
}
/** As quatro ligas. Todo capitão começa na Bronze e ninguém é rebaixado. */
export const DIVISIONS: Record<DivisionKey, DivisionDef> = {
  bronze: { name: 'Bronze', icon: '🥉', color: '#c98a4b', dmg: 0.01, buff: { hull: 5000, shield: 5000, gun: 5, ext: 3, elite: 500 }, pearls: 2000, dobrao: 0, need: { points: 0, days: 0, level: 1 } },
  prata: { name: 'Prata', icon: '🥈', color: '#c9d1d9', dmg: 0.02, buff: { hull: 10_000, shield: 10_000, gun: 10, ext: 6, elite: 1000 }, pearls: 5000, dobrao: 50, need: { points: 300, days: 7, level: 1 } },
  ouro: { name: 'Ouro', icon: '🥇', color: '#f1c40f', dmg: 0.03, buff: { hull: 15_000, shield: 15_000, gun: 15, ext: 9, elite: 1500 }, pearls: 10_000, dobrao: 150, need: { points: 3000, days: 7, level: 20 } },
  almirantado: { name: 'Almirantado', icon: '⚓', color: '#7fd3ff', dmg: 0.04, buff: { hull: 20_000, shield: 20_000, gun: 20, ext: 12, elite: 2000 }, pearls: 20_000, dobrao: 400, need: { points: 10_000, days: 7, level: 40 } },
};
export const DIVISION_KEYS = Object.keys(DIVISIONS) as DivisionKey[];
export const isDivisionKey = (k: unknown): k is DivisionKey => typeof k === 'string' && Object.hasOwn(DIVISIONS, k);
/** Liga seguinte (null = já na mais alta). */
export const nextDivision = (k: DivisionKey): DivisionKey | null => DIVISION_KEYS[DIVISION_KEYS.indexOf(k) + 1] ?? null;

/** Situação do capitão na liga: em qual está, pontos de elite da carreira e o bônus do mês, se ganhou. */
export interface LeagueStanding { div: DivisionKey; elite: number; buff?: { div: DivisionKey; until: number } }
export const newStanding = (): LeagueStanding => ({ div: 'bronze', elite: 0 });
export const cloneStanding = (s: LeagueStanding): LeagueStanding => ({ ...s, ...(s.buff ? { buff: { ...s.buff } } : {}) });
/** Bônus de atributo da liga e do mês. */
export function leagueBonus(s: LeagueStanding, now: number): Partial<Bonus> {
  const b = s.buff && s.buff.until > now ? DIVISIONS[s.buff.div].buff : null;
  return { dmg: DIVISIONS[s.div].dmg, ...(b ? { hull: b.hull, shield: b.shield, elite: b.elite } : {}) };
}
/** Slots que o bônus do mês empresta. */
export const leagueSlots = (s: LeagueStanding, now: number) => (s.buff && s.buff.until > now ? { gun: DIVISIONS[s.buff.div].buff.gun, ext: DIVISIONS[s.buff.div].buff.ext } : { gun: 0, ext: 0 });

/** Nível de Elite (1 a 20), pelos pontos de toda a carreira. Não zera nunca. */
export const ELITE_MAX = 20;
/** Pontos de elite da carreira para chegar ao nível `n`. */
export const eliteAt = (n: number) => 250 * (n - 1) ** 2;
export const eliteLevel = (points: number) => Math.min(ELITE_MAX, Math.floor(Math.sqrt(Math.max(0, points) / 250)) + 1);
/** Designs que só o Nível de Elite libera. */
export const ELITE_DESIGNS: { level: number; design: DesignKey }[] = [
  { level: 5, design: 'elite_cobre' }, { level: 10, design: 'elite_marfim' }, { level: 15, design: 'elite_noturno' }, { level: 20, design: 'elite_aurora' },
];

/** Pontos de elite por feito. Caça comum, missões e baús não contam. */
export const LEAGUE = {
  /** a cada tantas balas de elite disparadas, 1 ponto */
  balls: 1000,
  /** almirante derrubado (para cada um que divide o prêmio) */
  admiral: 50,
  /** chefão ou criatura de evento */
  boss: 30,
  pvp: (victimRank: number) => 10 + Math.floor(victimRank / 2),
  fort: 60,
  /** expedição vencida */
  bonus: 30,
  /** pontos no mês para contar como ativo: entrar na classificação e receber prêmio */
  active: 100,
  /** parte dos ativos de cada liga que ganha o bônus do mês e pode subir */
  cut: 1 / 3,
  /** quantos aparecem no ranking */
  top: 20,
} as const;
/** Quantos dos `n` ativos ficam no terço de cima. */
export const leagueCut = (n: number) => Math.ceil(n * LEAGUE.cut);

/** Bônus em pérolas para as três maiores pontuações do mês, em qualquer liga. */
export const PODIUM_PEARLS = [15_000, 10_000, 5000] as const;
/** Insígnias da liga entregues junto com o prêmio, por pérola do prêmio. */
export const INSIGNIA_PER_PEARL = 0.005;

/** Fichas de festa dos eventos. */
export const FESTA = {
  /** cada capitão que divide o Kraken */
  kraken: [5, 8] as [number, number],
  /** cada baú da Corrida das Pérolas */
  chest: 1,
  /** chance de uma ficha a cada criatura afundada na Maré Dourada */
  tide: 0.15,
} as const;

// ---------- eventos ----------
export type EventKey = 'mare_dourada' | 'kraken' | 'perolas';
export interface EventDef {
  name: string; icon: string; desc: string;
  /** minutos de duração */
  minutes: number;
  /** horas de início (horário de Brasília) */
  hours: number[];
}
export const EVENTS: Record<EventKey, EventDef> = {
  mare_dourada: { name: 'Maré Dourada', icon: '☀', desc: 'Ouro em dobro em todas as caçadas, em todos os mares.', minutes: 30, hours: [12, 20] },
  kraken: { name: 'Caçada ao Kraken', icon: '🐙', desc: 'O Kraken sobe no Mar do Farol. Recompensa dividida pelo dano, com pérolas para todos.', minutes: 30, hours: [15, 21] },
  perolas: { name: 'Corrida das Pérolas', icon: '💎', desc: 'Baús de pérolas boiam pelos mares. Passe por cima para pegar.', minutes: 15, hours: [18, 22] },
};
export const EVENT_KEYS = Object.keys(EVENTS) as EventKey[];
export const isEventKey = (v: unknown): v is EventKey => typeof v === 'string' && Object.hasOwn(EVENTS, v);

/** Baús da Corrida das Pérolas. */
export const PEARL_RACE = { chestsPerSea: 10, pickup: 55, pearls: [100, 300] as [number, number] } as const;
export const GOLD_TIDE_MUL = 2;

/** Ocorrência de um evento: início e fim (ms). */
export interface EventSlot { key: EventKey; start: number; end: number }
/** Ocorrências de hoje e de amanhã (Brasília), em ordem. */
export function eventSlots(now: number): EventSlot[] {
  const local = now + BRT_OFFSET_MS, day0 = Math.floor(local / DAY) * DAY - BRT_OFFSET_MS;
  const out: EventSlot[] = [];
  for (const d of [0, 1]) for (const k of EVENT_KEYS) for (const h of EVENTS[k].hours) {
    const start = day0 + d * DAY + h * 3600_000;
    out.push({ key: k, start, end: start + EVENTS[k].minutes * 60_000 });
  }
  return out.sort((a, b) => a.start - b.start);
}
/** Evento acontecendo agora, se houver. */
export const activeSlot = (now: number) => eventSlots(now - DAY).concat(eventSlots(now)).find((s) => s.start <= now && now < s.end) ?? null;
/** Próximo evento a começar. */
export const nextSlot = (now: number) => eventSlots(now).find((s) => s.start > now) ?? null;

// ---------- o que o cliente recebe ----------
export interface LeagueSnap {
  /** mês (chave) e quando ele termina (ms) */
  season: string; end: number;
  /** a liga do capitão: os primeiros, quantos estão ativos */
  top: { name: string; points: number }[]; active: number;
  me: { points: number; rank: number | null; days: number };
  /** Regata das Boias da semana */
  regatta?: import('./regatta.ts').RegattaSnap;
}
/** Evento agora (com fim) e o próximo (com início), em ms. */
export interface EventsSnap { active: { key: EventKey; end: number } | null; next: { key: EventKey; start: number } | null;
  /** temporada do calendário */
  season?: import('./seasons.ts').SeasonSnap }
