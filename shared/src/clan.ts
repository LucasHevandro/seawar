// Clãs: fundação, cargos, cofre, diplomacia e fortes conquistáveis.
// O servidor aplica as regras; o cliente usa as mesmas para mostrar botões e preços.
import type { MapKey } from './maps.ts';
import type { MonsterKey } from './monsters.ts';

export const CLAN = {
  /** fundar um clã */
  foundLevel: 10, foundGold: 5000,
  maxMembers: 25,
  /** segundos que um convite (de capitão ou de diplomacia) fica valendo */
  inviteTtl: 120, proposalTtl: 300,
  /** linhas do diário guardadas */
  logKeep: 40,
  maxAllies: 3,
  motdMax: 140,
  /** saldo máximo do cofre */
  maxGold: 10_000_000, maxPearls: 99_999,
} as const;

export type ClanRank = 'lider' | 'oficial' | 'membro';
export const CLAN_RANKS: ClanRank[] = ['lider', 'oficial', 'membro'];
export const RANK_NAME: Record<ClanRank, string> = { lider: 'Líder', oficial: 'Oficial', membro: 'Marujo' };
export const isClanRank = (v: unknown): v is ClanRank => typeof v === 'string' && (CLAN_RANKS as string[]).includes(v);
/** Oficiais e líder convidam, sacam do cofre, cuidam da diplomacia e do recado do dia. */
export const isOfficer = (r: ClanRank) => r !== 'membro';

/** Cores de bandeira oferecidas na fundação. */
export const CLAN_COLORS = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#8e44ad', '#ecf0f1', '#2c3e50', '#d35400'] as const;

/** Relação entre dois clãs ('mesmo' = o próprio clã). */
export type ClanRelation = 'mesmo' | 'alianca' | 'guerra';
export type ProposalKind = 'alianca' | 'paz';

/** Nome: 3 a 20 letras, números, espaço, hífen ou apóstrofo; começa e termina com letra ou número. */
export function clanNameError(name: string): string | null {
  if (name.length < 3 || name.length > 20) return 'O nome do clã tem de 3 a 20 caracteres.';
  if (!/^[\p{L}\p{N}](?:[\p{L}\p{N} '-]*[\p{L}\p{N}])?$/u.test(name) || /\s{2}/.test(name)) return 'Use só letras, números, espaço, hífen ou apóstrofo no nome.';
  return null;
}
/** Sigla: 2 a 4 letras (sem acento) ou números; fica em maiúsculas. */
export function clanTagError(tag: string): string | null {
  if (!/^[A-Z0-9]{2,4}$/.test(tag)) return 'A sigla tem de 2 a 4 letras (sem acento) ou números.';
  return null;
}
export const normalizeTag = (t: unknown) => String(t ?? '').trim().toUpperCase();
export const normalizeClanName = (n: unknown) => String(n ?? '').replace(/\s+/g, ' ').trim();

// ---------- fortes ----------
export type FortKey = 'farol' | 'correntes' | 'tormenta' | 'cinzas';
export interface FortDef {
  name: string;
  sea: MapKey;
  /** criatura que representa o forte (casco, canhões) */
  monster: MonsterKey;
  /** onde fica, na borda de uma ilha */
  at: { x: number; y: number };
  /** pago ao cofre do clã dono a cada FORT.incomeEvery */
  income: { gold: number; pearls: number };
}
export const FORTS: Record<FortKey, FortDef> = {
  farol: { name: 'Forte do Farol', sea: 'principal', monster: 'forte_farol', at: { x: 3290, y: 2015 }, income: { gold: 400, pearls: 1 } },
  correntes: { name: 'Forte das Correntes', sea: 'correntes', monster: 'forte_correntes', at: { x: 2420, y: 790 }, income: { gold: 750, pearls: 2 } },
  tormenta: { name: 'Forte da Tormenta', sea: 'tormenta', monster: 'forte_tormenta', at: { x: 2295, y: 2295 }, income: { gold: 1200, pearls: 3 } },
  cinzas: { name: 'Forte das Cinzas', sea: 'cinzas', monster: 'forte_cinzas', at: { x: 2395, y: 2345 }, income: { gold: 1800, pearls: 4 } },
};
export const FORT_KEYS = Object.keys(FORTS) as FortKey[];
export const isFortKey = (v: unknown): v is FortKey => typeof v === 'string' && v in FORTS;

export const FORT = {
  /** segundos de trégua depois de trocar de dono (não leva dano) */
  shield: 1800,
  /** de quanto em quanto tempo (segundos, relógio real) o forte paga o dono */
  incomeEvery: 3600,
  /** sem levar dano por este tempo, o forte se reconstrói aos poucos (fração do casco por segundo) */
  regenDelay: 20, regen: 0.01,
  /** XP para cada capitão do clã vencedor que ajudou a derrubar */
  captureXp: 300,
} as const;

/** Dono de cada forte, como o cliente recebe (null = sem dono). */
export interface FortOwner { clan: number; tag: string; name: string; color: string; shield: number }

// ---------- o que o cliente recebe ----------
export interface ClanMemberSnap { id: number; name: string; rank: ClanRank; online: boolean; lvl?: number }
export interface ClanSnap {
  id: number; name: string; tag: string; color: string;
  gold: number; pearls: number; motd: string;
  /** cargo de quem recebe */
  rank: ClanRank;
  members: ClanMemberSnap[];
  log: { at: number; text: string }[];
  relations: { id: number; tag: string; name: string; kind: 'alianca' | 'guerra' }[];
  /** propostas de outros clãs esperando resposta */
  proposals: { from: number; tag: string; name: string; kind: ProposalKind }[];
  forts: FortKey[];
}
/** Entrada da lista pública de clãs. */
export interface ClanListEntry { id: number; tag: string; name: string; color: string; members: number; forts: number }
