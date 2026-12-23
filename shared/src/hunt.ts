// Caça de verdade: arpão (só contra criaturas), frotas piratas, almirantes e abordagem.
import type { MapKey } from './maps.ts';

/** Arpão: a única arma contra monstros (e não fere navios). Gasta 1 do estoque por tiro. */
export const HARPOON = {
  /** dano de cada arpão, em salvas comuns do navio: cresce com a bateria */
  salvos: 0.9,
  /** bem menor que o de qualquer munição de canhão (a mais curta alcança 300) */
  range: 240,
  /** segundos entre arpões, independente da recarga dos canhões */
  cooldown: 3,
  /** fora de combate, a tripulação forja arpões até este tanto, de graça: ninguém fica sem ter como caçar */
  reserve: 20,
  /** segundos para forjar cada um */
  forge: 3,
  speed: 700,
} as const;

/**
 * Tipos de arpão: o comum é forjado de graça; os outros se compram. `dmg` multiplica o dano de HARPOON.salvos.
 * A munição escolhida continua valendo na ponta de qualquer um deles.
 */
export const HARPOONS = {
  arpao: { dmg: 1, range: HARPOON.range, color: '#e9eef2' },
  arpao_longo: { dmg: 0.9, range: 380, color: '#9ad1ff' },
  arpao_farpado: { dmg: 1.4, range: HARPOON.range, color: '#ff9c7a' },
  arpao_obsidiana: { dmg: 1.8, range: 280, color: '#c08cff' },
} as const;
export type HarpoonKey = keyof typeof HARPOONS;
export const HARPOON_KEYS = Object.keys(HARPOONS) as HarpoonKey[];
export const isHarpoonKey = (k: unknown): k is HarpoonKey => typeof k === 'string' && Object.hasOwn(HARPOONS, k);

/** Abordagem: navios piratas, almirantes e outros capitães, com pouco casco e colado neles. */
export const BOARD = {
  /** o pirata precisa estar abaixo desta fração do casco */
  hpFrac: 0.25,
  /** distância máxima para lançar os ganchos (e para manter a abordagem) */
  range: 150,
  /** segundos de luta no convés */
  time: 3,
  /** limites da chance de tomar o navio */
  min: 0.1, max: 0.92,
  /** defesa do pirata: nível × perLevel + base */
  defBase: 8, defPerLevel: 2,
  /** fração dos marujos que cai ao vencer e ao ser repelido (e sabres perdidos junto) */
  winLoss: 0.1, failLoss: 0.3,
  /** ouro e XP do navio tomado (o saque também é rolado duas vezes) */
  bonus: 1.6,
  /** tripulação repelida: o seu casco perde esta fração */
  failDmg: 0.12,
  /** segundos até tentar de novo */
  cooldown: 15,
  /** nau capitânia: quase afundada, tripulação de elite (defesa ×), prêmio de todos maior e derrota mais cara (×) */
  admiral: { hpFrac: 0.1, def: 1.5, bonus: 1.25, fail: 1.5 },
  /** outro capitão: a defesa é o valor de abordagem dele; vencendo, a recompensa sobe; repelido, ele fica `safe` segundos livre de ganchos */
  captain: { hpFrac: 0.2, bonus: 1.6, safe: 30 },
} as const;
/** Fração do casco abaixo da qual dá para abordar este tipo de navio. */
export const boardFrac = (kind: 'pirata' | 'almirante' | 'capitao') => (kind === 'pirata' ? BOARD : kind === 'almirante' ? BOARD.admiral : BOARD.captain).hpFrac;

/** Marujos e sabres que entram na luta: o navio limita os marujos, e cada sabre arma um marujo. */
export function boardCrew(marujos: number, sabres: number, crewCap: number) {
  const crew = Math.max(0, Math.min(marujos, crewCap));
  return { crew, sabres: Math.max(0, Math.min(sabres, crew)) };
}
/** Quantos marujos e sabres o capitão quer a bordo; o que falta aqui sobe até o limite do navio. */
export interface CrewWant { m?: number; s?: number }
/** Quem está a bordo agora: o que o capitão pediu, até onde há gente na armazenagem e lugar no navio. */
export const crewAboard = (want: CrewWant | undefined, stock: { marujo: number; sabre: number }, crewCap: number) =>
  boardCrew(Math.min(stock.marujo, want?.m ?? Infinity), Math.min(stock.sabre, want?.s ?? Infinity), crewCap);
export function normalizeCrewWant(raw: unknown): CrewWant | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { m?: unknown; s?: unknown }, n = (v: unknown) => (typeof v === 'number' && v >= 0 && v < 1000 ? Math.floor(v) : null);
  const men = n(o.m), blades = n(o.s);
  return men == null && blades == null ? null : { ...(men != null ? { m: men } : {}), ...(blades != null ? { s: blades } : {}) };
}
/** Valor de abordagem: força do nível do capitão + marujos + sabres (marujo armado luta por dois). */
export const boardPower = (captainRank: number, crew: number, sabres: number) => captainRank + crew + sabres;
/** Defesa do convés pirata. */
export const boardDefense = (piratePower: number) => BOARD.defBase + piratePower * BOARD.defPerLevel;
/** Chance de tomar o navio: valor de abordagem contra a defesa (mais o bônus de habilidade). */
export const boardChance = (power: number, defense: number, bonus = 0) =>
  Math.max(BOARD.min, Math.min(BOARD.max, power / Math.max(1, power + defense) + bonus));

/** Baía do Motim: o Capitão Motineiro vem depois de RAID.quota amotinados; o superchefe, a cada bossEvery segundos. */
export const RAID = {
  quota: 100,
  bossEvery: 6 * 3600,
  /** almirantes soltam um medalhão para cada capitão que divide a recompensa, com esta chance */
  medalDrop: 0.15,
} as const;

/** Almirante: aparece depois de tantos navios piratas afundados no mar dele (veja admiralQuota), com escolta. */
export const ADMIRAL = {
  /** no primeiro mar com almirante a cota é menor */
  quota: 50, firstQuota: 25,
  /** quem dá o último disparo leva a mais esta fração do prêmio inteiro */
  lastShot: 0.15,
  /** navios piratas que vêm junto */
  escort: 3,
} as const;
/** Navios piratas afundados para o almirante deste mar aparecer. */
export const admiralQuota = (sea: MapKey) => (sea === 'motim' ? RAID.quota : sea === 'brumas' ? ADMIRAL.firstQuota : ADMIRAL.quota);
