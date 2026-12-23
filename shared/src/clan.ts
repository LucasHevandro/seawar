// Clãs: fundação, cargos, cofre, diplomacia e fortes conquistáveis.
// O servidor aplica as regras; o cliente usa as mesmas para mostrar botões e preços.
import type { MapKey } from './maps.ts';
import type { MonsterKey } from './monsters.ts';
import type { Bonus, BonusKey } from './progression.ts';

export const CLAN = {
  /** fundar um clã */
  foundLevel: 5, foundGold: 50000,
  maxMembers: 25,
  /** segundos que um convite (de capitão ou de diplomacia) fica valendo */
  inviteTtl: 120, proposalTtl: 300,
  /** linhas do diário guardadas */
  logKeep: 40,
  maxAllies: 3,
  /** pactos de não agressão ao mesmo tempo */
  maxPacts: 5,
  motdMax: 140,
  /** saldo máximo do cofre */
  maxGold: 100000000, maxPearls: 9999900, maxDobrao: 999999,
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
export type ClanRelation = 'mesmo' | 'alianca' | 'pacto' | 'guerra';
/** Relação guardada entre dois clãs diferentes. */
export type ClanBond = 'alianca' | 'pacto' | 'guerra';
export const isClanBond = (v: unknown): v is ClanBond => v === 'alianca' || v === 'pacto' || v === 'guerra';
/** Pacto de não agressão: não se atacam (navios nem fortes), mas não dividem nada. */
export type ProposalKind = 'alianca' | 'paz' | 'pacto';
export const PROPOSAL_NAME: Record<ProposalKind, string> = { alianca: 'aliança', paz: 'paz', pacto: 'pacto de não agressão' };
/** Clãs que não podem se atacar. */
export const isFriendlyRel = (r: ClanRelation | null) => r === 'mesmo' || r === 'alianca' || r === 'pacto';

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
export type FortKey = 'farol' | 'recife' | 'sentinela' | 'correntes' | 'coral' | 'tormenta' | 'rochedo' | 'cinzas' | 'basalto' | 'caldeira'
  | 'miragens' | 'oasis' | 'eclipse' | 'penumbra';
export interface FortDef {
  name: string;
  sea: MapKey;
  /** criatura que representa o forte (casco, canhões) */
  monster: MonsterKey;
  /** onde fica, na borda de uma ilha */
  at: { x: number; y: number };
  /** pago ao cofre do clã dono a cada FORT.incomeEvery */
  income: { gold: number; pearls: number; dobrao?: number };
}
export const FORTS: Record<FortKey, FortDef> = {
  farol: { name: 'Forte do Farol', sea: 'principal', monster: 'forte_farol', at: { x: 7315, y: 4315 }, income: { gold: 4000, pearls: 100 } },
  recife: { name: 'Forte do Recife', sea: 'principal', monster: 'forte_farol', at: { x: 2130, y: 5610 }, income: { gold: 4000, pearls: 100 } },
  sentinela: { name: 'Forte da Sentinela', sea: 'principal', monster: 'forte_farol', at: { x: 6515, y: 6300 }, income: { gold: 4000, pearls: 100 } },
  correntes: { name: 'Forte das Correntes', sea: 'correntes', monster: 'forte_correntes', at: { x: 5546, y: 1602 }, income: { gold: 7500, pearls: 200, dobrao: 6 } },
  coral: { name: 'Forte do Coral', sea: 'correntes', monster: 'forte_correntes', at: { x: 1838, y: 5588 }, income: { gold: 7500, pearls: 200, dobrao: 6 } },
  tormenta: { name: 'Forte da Tormenta', sea: 'tormenta', monster: 'forte_tormenta', at: { x: 5357, y: 5357 }, income: { gold: 12000, pearls: 300, dobrao: 6 } },
  rochedo: { name: 'Forte do Rochedo Negro', sea: 'tormenta', monster: 'forte_tormenta', at: { x: 1490, y: 2166 }, income: { gold: 12000, pearls: 300, dobrao: 6 } },
  cinzas: { name: 'Forte das Cinzas', sea: 'cinzas', monster: 'forte_cinzas', at: { x: 5583, y: 5471 }, income: { gold: 18000, pearls: 400, dobrao: 6 } },
  basalto: { name: 'Forte de Basalto', sea: 'cinzas', monster: 'forte_cinzas', at: { x: 1716, y: 1940 }, income: { gold: 18000, pearls: 400, dobrao: 6 } },
  caldeira: { name: 'Forte da Caldeira', sea: 'cinzas', monster: 'forte_cinzas', at: { x: 5496, y: 1706 }, income: { gold: 18000, pearls: 400, dobrao: 6 } },
  miragens: { name: 'Forte das Miragens', sea: 'miragens', monster: 'forte_miragens', at: { x: 5471, y: 5357 }, income: { gold: 28000, pearls: 600, dobrao: 8 } },
  oasis: { name: 'Forte do Oásis', sea: 'miragens', monster: 'forte_miragens', at: { x: 1612, y: 1838 }, income: { gold: 28000, pearls: 600, dobrao: 8 } },
  eclipse: { name: 'Forte do Eclipse', sea: 'eclipse', monster: 'forte_eclipse', at: { x: 5372, y: 1858 }, income: { gold: 42000, pearls: 900, dobrao: 8 } },
  penumbra: { name: 'Forte da Penumbra', sea: 'eclipse', monster: 'forte_eclipse', at: { x: 1736, y: 5362 }, income: { gold: 42000, pearls: 900, dobrao: 8 } },
};
export const FORT_KEYS = Object.keys(FORTS) as FortKey[];
export const isFortKey = (v: unknown): v is FortKey => typeof v === 'string' && Object.hasOwn(FORTS, v);

export const FORT = {
  /** nível do capitão para atacar um forte (Teste de Ascensão) */
  level: 15,
  /** segundos de trégua depois de trocar de dono (não leva dano) */
  shield: 1800,
  /** de quanto em quanto tempo (segundos, relógio real) o forte paga o dono */
  incomeEvery: 3600,
  /** sem levar dano por este tempo, o forte se reconstrói aos poucos (fração do casco por segundo) */
  regenDelay: 20, regen: 0.01,
  /** XP para cada capitão do clã vencedor que ajudou a derrubar */
  captureXp: 20_000,
} as const;

// ---------- torres ----------
/** O clã dono constrói uma torre no forte (com o cofre). Trocar custa de novo; perder o forte derruba a torre. */
export type TowerKey = 'ofensiva' | 'defensiva' | 'neutra';
export interface TowerDef { name: string; icon: string; desc: string; dmg?: number; range?: number; hp?: number; regen?: number; income?: number }
export const TOWERS: Record<TowerKey, TowerDef> = {
  ofensiva: { name: 'Torre de canhões', icon: '🎯', desc: 'O forte bate 60% mais forte e alcança 20% mais longe.', dmg: 0.6, range: 0.2 },
  defensiva: { name: 'Muralha', icon: '🧱', desc: 'O forte tem 60% mais casco e se reconstrói duas vezes mais rápido.', hp: 0.6, regen: 1 },
  neutra: { name: 'Feitoria', icon: '⚖', desc: 'O forte rende 60% mais ouro e pérolas ao cofre.', income: 0.6 },
};
export const TOWER_KEYS = Object.keys(TOWERS) as TowerKey[];
export const isTowerKey = (v: unknown): v is TowerKey => typeof v === 'string' && Object.hasOwn(TOWERS, v);
/** Níveis das torres: cada nível acima do 1 soma metade do efeito base. */
export const TOWER = { maxLevel: 5, step: 0.5 } as const;
export const towerMul = (lvl: number) => 1 + TOWER.step * (Math.max(1, Math.min(TOWER.maxLevel, lvl)) - 1);
/** Efeito da torre no nível. */
export function towerFx(k: TowerKey | null, lvl = 1): { dmg: number; range: number; hp: number; regen: number; income: number } {
  if (!k) return { dmg: 0, range: 0, hp: 0, regen: 0, income: 0 };
  const d = TOWERS[k], m = towerMul(lvl);
  return { dmg: (d.dmg ?? 0) * m, range: (d.range ?? 0) * m, hp: (d.hp ?? 0) * m, regen: (d.regen ?? 0) * m, income: (d.income ?? 0) * m };
}
/** Preço para subir a torre do nível `lvl` ao seguinte (null no máximo). */
export const towerUpCost = (k: FortKey, lvl: number) => lvl >= TOWER.maxLevel ? null : { gold: towerCost(k).gold * (lvl + 1), pearls: towerCost(k).pearls * (lvl + 1) };

// ---------- benefícios de quem tem fortes ----------
/** Para os membros do clã dono: brilhos rendem mais e às vezes em dobro no mar do forte,
 *  munição especial às vezes não se gasta lá, e cada forte dá desconto na loja. */
export const FORT_PERKS = { glintGold: 0.1, glintExtra: 0.1, ammoSave: 0.1, pricePerFort: 0.01, priceMax: 0.1,
  /** casco e dano a mais no mar em que o clã tem forte (um ou vários) */
  sea: 0.05,
  /** parte do ouro e dos dobrões da caça do mar que os fortes dele rendem aos donos, dividida entre os fortes; não sai de quem caçou */
  toll: 0.05 } as const;
/** Quantos fortes há em cada mar. */
export const fortsIn = (sea: MapKey) => FORT_KEYS.filter((k) => FORTS[k].sea === sea);
export const fortDiscount = (forts: number) => Math.min(FORT_PERKS.priceMax, FORT_PERKS.pricePerFort * forts);

/** Bônus dos fortes do clã no mar em que o capitão está. */
export const seaFortBonus = (forts: readonly FortKey[], sea: MapKey): Partial<Bonus> => (forts.some((k) => FORTS[k].sea === sea) ? { hp: FORT_PERKS.sea, dmg: FORT_PERKS.sea } : {});

// ---------- imposto ----------
/** Parte do ouro de caça dos membros que vai ao cofre. O teto sobe 1 ponto por forte do clã. */
export const TAX = { base: 3, perFort: 1, max: 10 } as const;
export const taxCap = (forts: number) => Math.min(TAX.max, TAX.base + TAX.perFort * forts);

// ---------- frota mercenária ----------
/** Contratada com o cofre: navios que escoltam quem contratou e atiram no alvo dele. */
export const MERC = { ships: 3, minutes: 10, gold: 600000, pearls: 2000, clanLevel: 3, follow: 160, cooldown: 120 } as const;

/** Preço de uma torre, pago do cofre: cresce com a renda do forte. */
export const towerCost = (k: FortKey) => ({ gold: FORTS[k].income.gold * 25, pearls: FORTS[k].income.pearls * 5 });

/** Dono de cada forte, como o cliente recebe (null = sem dono). */
export interface FortOwner { clan: number; tag: string; name: string; color: string; shield: number; tower?: TowerKey; lvl?: number }

// ---------- nível e benefícios do clã ----------
export const CLAN_XP = {
  /** parte da experiência de cada membro que vai para o clã */
  share: 0.1,
  /** XP total do clã para chegar a cada nível (nível 1 = 0) */
  levels: [0, 400_000, 1_200_000, 2_800_000, 5_500_000, 9_500_000, 15_000_000, 23_000_000, 34_000_000, 50_000_000],
} as const;
export const CLAN_MAX_LEVEL = CLAN_XP.levels.length;
export function clanLevel(xp: number) {
  let l = 1;
  while (l < CLAN_MAX_LEVEL && xp >= CLAN_XP.levels[l]!) l++;
  return l;
}
/** XP que falta para o próximo nível (null = nível máximo). */
export const clanNextXp = (xp: number) => { const l = clanLevel(xp); return l >= CLAN_MAX_LEVEL ? null : CLAN_XP.levels[l]!; };

export type PerkKey = 'tesouro' | 'saber' | 'carpinteiros' | 'artilheiros' | 'saqueadores';
export interface PerkDef {
  name: string; icon: string; desc: string;
  stat: BonusKey; per: number;
  /** nível do clã pedido para cada grau (1, 2, 3) */
  level: [number, number, number];
  /** preço de cada grau, pago do cofre */
  cost: [{ gold: number; pearls: number }, { gold: number; pearls: number }, { gold: number; pearls: number }];
}
export const PERK_MAX = 3;
export const PERKS: Record<PerkKey, PerkDef> = {
  tesouro: { name: 'Tesouro comum', icon: '💰', desc: 'Mais ouro nas caçadas para todos os membros.', stat: 'gold', per: 0.03,
    level: [2, 5, 8], cost: [{ gold: 150000, pearls: 500 }, { gold: 450000, pearls: 1500 }, { gold: 1200000, pearls: 4000 }] },
  saber: { name: 'Diário de bordo', icon: '📘', desc: 'Mais experiência para todos os membros.', stat: 'xp', per: 0.03,
    level: [2, 5, 8], cost: [{ gold: 150000, pearls: 500 }, { gold: 450000, pearls: 1500 }, { gold: 1200000, pearls: 4000 }] },
  carpinteiros: { name: 'Carpinteiros', icon: '🔨', desc: 'Reparo mais rápido para todos os membros.', stat: 'repair', per: 0.08,
    level: [1, 4, 7], cost: [{ gold: 80000, pearls: 200 }, { gold: 300000, pearls: 1000 }, { gold: 900000, pearls: 3000 }] },
  artilheiros: { name: 'Escola de artilheiros', icon: '🎯', desc: 'Mais acerto dos canhões para todos os membros.', stat: 'acc', per: 0.01,
    level: [3, 6, 9], cost: [{ gold: 250000, pearls: 800 }, { gold: 700000, pearls: 2500 }, { gold: 1600000, pearls: 6000 }] },
  saqueadores: { name: 'Faro de saqueador', icon: '🧭', desc: 'Mais chance de saque para todos os membros.', stat: 'loot', per: 0.04,
    level: [3, 6, 10], cost: [{ gold: 250000, pearls: 800 }, { gold: 700000, pearls: 2500 }, { gold: 2000000, pearls: 8000 }] },
};
export const PERK_KEYS = Object.keys(PERKS) as PerkKey[];
export const isPerkKey = (v: unknown): v is PerkKey => typeof v === 'string' && Object.hasOwn(PERKS, v);
export type ClanPerks = Partial<Record<PerkKey, number>>;
export function normalizePerks(raw: unknown): ClanPerks {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out: ClanPerks = {};
  for (const k of PERK_KEYS) { const n = Math.max(0, Math.min(PERK_MAX, Math.floor(Number(r[k]) || 0))); if (n) out[k] = n; }
  return out;
}
/** Bônus que os benefícios do clã dão a cada membro. */
export function perkBonus(perks: ClanPerks): Partial<Bonus> {
  const b: Partial<Bonus> = {};
  for (const k of PERK_KEYS) { const r = perks[k] ?? 0; if (r) b[PERKS[k].stat] = (b[PERKS[k].stat] ?? 0) + PERKS[k].per * r; }
  return b;
}

/** Tudo o que o clã dá a cada membro: benefícios comprados e o desconto dos fortes. */
export function clanBonusOf(perks: ClanPerks, forts: number): Partial<Bonus> {
  const b = perkBonus(perks);
  if (forts > 0) b.price = (b.price ?? 0) + fortDiscount(forts);
  return b;
}

// ---------- o que o cliente recebe ----------
export interface ClanMemberSnap { id: number; name: string; rank: ClanRank; online: boolean; lvl?: number; /** o que deu ao cofre */ cg: number; cp: number }
export interface ClanSnap {
  id: number; name: string; tag: string; color: string;
  gold: number; pearls: number; /** dobrões no cofre: vêm dos fortes */ dobrao: number; motd: string;
  /** experiência e benefícios do clã */
  xp: number; perks: ClanPerks;
  /** cargo de quem recebe */
  rank: ClanRank;
  members: ClanMemberSnap[];
  log: { at: number; text: string }[];
  relations: { id: number; tag: string; name: string; kind: ClanBond }[];
  /** imposto (%) sobre o ouro de caça dos membros, e o teto atual */
  tax: number; taxMax: number;
  /** frota mercenária: até quando ela pode ser contratada de novo (ms) */
  mercAt?: number;
  /** propostas de outros clãs esperando resposta */
  proposals: { from: number; tag: string; name: string; kind: ProposalKind }[];
  forts: FortKey[];
}
/** Entrada da lista pública de clãs. */
export interface ClanListEntry { id: number; tag: string; name: string; color: string; members: number; forts: number; lvl: number; xp: number }
