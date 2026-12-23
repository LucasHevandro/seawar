// Liga por temporada (semanal) e eventos agendados.
// Horários no fuso de Brasília (UTC−3, sem horário de verão).
import type { MonsterDef } from './monsters.ts';

export const BRT_OFFSET_MS = -3 * 3600_000;
const DAY = 86_400_000, WEEK = 7 * DAY;

// ---------- temporada ----------
/** Início da temporada que contém `now`: segunda-feira 00:00 em Brasília (ms). */
export function seasonStart(now: number): number {
  const local = now + BRT_OFFSET_MS;
  const day = Math.floor(local / DAY);
  // 1970-01-01 foi quinta-feira: (dia + 3) % 7 dá 0 na segunda
  const monday = day - ((day + 3) % 7);
  return monday * DAY - BRT_OFFSET_MS;
}
export const seasonEnd = (now: number) => seasonStart(now) + WEEK;
/** Chave da temporada: data local da segunda-feira em que começou (ex.: 2026-12-14). */
export const seasonKey = (now: number) => new Date(seasonStart(now) + BRT_OFFSET_MS).toISOString().slice(0, 10);

export type DivisionKey = 'bronze' | 'prata' | 'ouro' | 'coral' | 'almirantado';
export interface DivisionDef { name: string; icon: string; min: number; pearls: number; color: string }
/** Divisões por pontos na temporada; o prêmio (pérolas) sai no fechamento. */
export const DIVISIONS: Record<DivisionKey, DivisionDef> = {
  bronze: { name: 'Bronze', icon: '🥉', min: 10, pearls: 100, color: '#c98a4b' },
  prata: { name: 'Prata', icon: '🥈', min: 100, pearls: 300, color: '#c9d1d9' },
  ouro: { name: 'Ouro', icon: '🥇', min: 300, pearls: 600, color: '#f1c40f' },
  coral: { name: 'Coral', icon: '🐚', min: 700, pearls: 1000, color: '#ff7f6e' },
  almirantado: { name: 'Almirantado', icon: '⚓', min: 1500, pearls: 1800, color: '#7fd3ff' },
};
export const DIVISION_KEYS = Object.keys(DIVISIONS) as DivisionKey[];
/** Divisão pelos pontos (null = ainda sem divisão). */
export function divisionOf(points: number): DivisionKey | null {
  let d: DivisionKey | null = null;
  for (const k of DIVISION_KEYS) if (points >= DIVISIONS[k].min) d = k;
  return d;
}
/** Bônus em pérolas para os três primeiros da temporada. */
export const PODIUM_PEARLS = [1500, 1000, 500] as const;
/** Prêmio de fim de temporada. */
export const seasonPrize = (points: number, rank: number) =>
  (divisionOf(points) ? DIVISIONS[divisionOf(points)!].pearls : 0) + (rank >= 1 && rank <= 3 && points >= DIVISIONS.bronze.min ? PODIUM_PEARLS[rank - 1]! : 0);

/** Insígnias da liga entregues junto com o prêmio, por pérola do prêmio. */
export const INSIGNIA_PER_PEARL = 0.03;
/** Fichas de festa dos eventos. */
export const FESTA = {
  /** cada capitão que divide o Kraken */
  kraken: [5, 8] as [number, number],
  /** cada baú da Corrida das Pérolas */
  chest: 1,
  /** chance de uma ficha a cada criatura afundada na Maré Dourada */
  tide: 0.15,
} as const;

/** Pontos de liga por feito. */
export const LEAGUE = {
  /** criatura comum: 1 + força/3; piratas valem 50% a mais */
  creature: (def: MonsterDef) => Math.max(1, Math.round((1 + def.power / 3) * (def.pirate ? 1.5 : 1))),
  /** chefão, almirante ou criatura de evento (para cada um que divide a recompensa) */
  boss: 30,
  pvp: (victimRank: number) => 10 + Math.floor(victimRank / 2),
  fort: 40,
  brumas: 25,
  mission: 5,
  chest: 3,
  /** quantos aparecem no ranking */
  top: 20,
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
  season: string; end: number;
  top: { name: string; points: number }[];
  me: { points: number; rank: number | null };
  /** Regata das Boias da semana */
  regatta?: import('./regatta.ts').RegattaSnap;
}
/** Evento agora (com fim) e o próximo (com início), em ms. */
export interface EventsSnap { active: { key: EventKey; end: number } | null; next: { key: EventKey; start: number } | null;
  /** temporada do calendário */
  season?: import('./seasons.ts').SeasonSnap }
