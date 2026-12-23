// Clãs: fundação, cargos, cofre, diplomacia e ilhas conquistáveis.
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
/** Pacto de não agressão: não se atacam (navios nem ilhas), mas não dividem nada. */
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

// ---------- ilhas de clã ----------
// Uma por mar, a partir do Mar das Brumas: uma fortaleza no meio de um anel com posições para torres.
export type FortKey = 'brumas' | 'correntes' | 'tormenta' | 'sargaco' | 'degelo' | 'cinzas' | 'miragens' | 'eclipse';
export interface FortDef {
  name: string;
  sea: MapKey;
  /** criatura que representa cada torre (casco, canhões) */
  monster: MonsterKey;
  /** centro da ilha */
  at: { x: number; y: number };
  /** pago ao cofre do clã dono a cada FORT.incomeEvery */
  income: { gold: number; pearls: number; dobrao?: number };
}
export const FORTS: Record<FortKey, FortDef> = {
  brumas: { name: 'Fortaleza da Névoa', sea: 'brumas', monster: 'forte_brumas', at: { x: 4650, y: 850 }, income: { gold: 8000, pearls: 200 } },
  correntes: { name: 'Fortaleza das Correntes', sea: 'correntes', monster: 'forte_correntes', at: { x: 4750, y: 850 }, income: { gold: 15000, pearls: 400, dobrao: 12 } },
  tormenta: { name: 'Fortaleza da Tormenta', sea: 'tormenta', monster: 'forte_tormenta', at: { x: 4750, y: 1400 }, income: { gold: 24000, pearls: 600, dobrao: 12 } },
  cinzas: { name: 'Fortaleza das Cinzas', sea: 'cinzas', monster: 'forte_cinzas', at: { x: 2750, y: 1900 }, income: { gold: 54000, pearls: 1200, dobrao: 18 } },
  sargaco: { name: 'Fortaleza do Sargaço', sea: 'sargaco', monster: 'forte_sargaco', at: { x: 850, y: 2450 }, income: { gold: 56000, pearls: 1200, dobrao: 16 } },
  degelo: { name: 'Fortaleza do Degelo', sea: 'degelo', monster: 'forte_degelo', at: { x: 4700, y: 5900 }, income: { gold: 56000, pearls: 1200, dobrao: 16 } },
  miragens: { name: 'Fortaleza das Miragens', sea: 'miragens', monster: 'forte_miragens', at: { x: 4500, y: 2150 }, income: { gold: 56000, pearls: 1200, dobrao: 16 } },
  eclipse: { name: 'Fortaleza do Eclipse', sea: 'eclipse', monster: 'forte_eclipse', at: { x: 850, y: 2450 }, income: { gold: 84000, pearls: 1800, dobrao: 16 } },
};
export const FORT_KEYS = Object.keys(FORTS) as FortKey[];
export const isFortKey = (v: unknown): v is FortKey => typeof v === 'string' && Object.hasOwn(FORTS, v);

export const FORT = {
  /** posições de torre em volta da ilha, a distância delas ao centro e o raio da ilha */
  slots: 8, ring: 225, radius: 300,
  /** segundos de trégua depois de trocar de dono (ninguém ataca nem é atacado) */
  shield: 1800,
  /** de quanto em quanto tempo (segundos, relógio real) a ilha paga o dono */
  incomeEvery: 3600,
  /** sem levar dano por este tempo, as torres se reconstroem aos poucos (fração do casco por segundo) */
  regenDelay: 20, regen: 0.01,
  /** segundos sem ataque para poder construir ou melhorar */
  calm: 60,
  /** segundos sem ataque para o cerco acabar: a conta do dano zera e, sem dono, os piratas reerguem as torres */
  siegeEnd: 600,
  /** XP para cada capitão do clã vencedor que ajudou a derrubar */
  captureXp: 20_000,
} as const;
/** Lugar de cada posição, em volta do centro (nenhuma bem atrás da fortaleza, para não ficar escondida). */
export const slotAt = (k: FortKey, i: number) => { const a = (i + 0.5) / FORT.slots * Math.PI * 2 - Math.PI / 2; return { x: Math.round(FORTS[k].at.x + Math.cos(a) * FORT.ring), y: Math.round(FORTS[k].at.y + Math.sin(a) * FORT.ring) }; };

// ---------- torres ----------
/** O clã dono constrói com o cofre: as simples custam ouro e as mais fortes, pérolas. Torre derrubada some da posição. */
export type TowerKey = 'vigia' | 'defensiva' | 'ofensiva' | 'bastiao';
export interface TowerDef { name: string; icon: string; desc: string; /** parte do casco e do dano da torre padrão do mar */ hp: number; dmg: number; range: number; /** preço, em horas de renda da ilha */ cost: { gold?: number; pearls?: number } }
export const TOWERS: Record<TowerKey, TowerDef> = {
  vigia: { name: 'Torre de vigia', icon: '🏯', desc: 'De madeira, barata: casco e canhões leves.', hp: 0.2, dmg: 0.35, range: 0, cost: { gold: 4 } },
  defensiva: { name: 'Muralha', icon: '🧱', desc: 'De pedra: segura muito dano, mas atira pouco.', hp: 0.5, dmg: 0.3, range: 0, cost: { gold: 10 } },
  ofensiva: { name: 'Bateria de canhões', icon: '💥', desc: 'Bate forte e alcança 10% mais longe.', hp: 0.35, dmg: 0.75, range: 0.1, cost: { pearls: 6 } },
  bastiao: { name: 'Bastião real', icon: '🏰', desc: 'O melhor casco, com canhões pesados.', hp: 0.75, dmg: 0.6, range: 0.05, cost: { pearls: 9 } },
};
export const TOWER_KEYS = Object.keys(TOWERS) as TowerKey[];
export const isTowerKey = (v: unknown): v is TowerKey => typeof v === 'string' && Object.hasOwn(TOWERS, v);
/** Cada nível acima do 1 soma `step` do casco e do dano do nível 1. */
export const TOWER = { maxLevel: 5, step: 0.25 } as const;
/** Torre numa posição da ilha: tipo e nível. */
export interface FortTower { k: TowerKey; l: number }
export type FortSlots = (FortTower | null)[];
export const noTowers = (): FortSlots => Array.from({ length: FORT.slots }, () => null);
/** Torres dos piratas que guardam a ilha sem dono, e as que o clã ganha ao tomá-la. */
export const garrison = (): FortSlots => noTowers().map((_, i) => (i === 3 ? { k: 'defensiva', l: 1 } : i % 2 ? null : { k: 'vigia', l: 1 }));
export const starterTowers = (): FortSlots => noTowers().map((_, i) => (i === 0 || i === 4 ? { k: 'vigia', l: 1 } : null));
export function normalizeTowers(raw: unknown): FortSlots {
  const list = Array.isArray(raw) ? raw as unknown[] : [];
  return noTowers().map((_, i) => { const t = list[i] as Partial<FortTower> | null | undefined; return t && isTowerKey(t.k) ? { k: t.k, l: Math.max(1, Math.min(TOWER.maxLevel, Math.floor(Number(t.l)) || 1)) } : null; });
}
/** O que multiplica o casco, o dano e o alcance da torre padrão do mar. */
export const towerFx = ({ k, l }: FortTower) => { const d = TOWERS[k], m = 1 + TOWER.step * (l - 1); return { hp: d.hp * m, dmg: d.dmg * m, range: 1 + d.range }; };
/** Preço de uma torre nova, pago do cofre. */
export const towerCost = (f: FortKey, k: TowerKey) => ({ gold: FORTS[f].income.gold * (TOWERS[k].cost.gold ?? 0), pearls: FORTS[f].income.pearls * (TOWERS[k].cost.pearls ?? 0) });
/** Preço para subir a torre um nível (null no máximo). */
export const towerUpCost = (f: FortKey, t: FortTower) => { if (t.l >= TOWER.maxLevel) return null; const c = towerCost(f, t.k); return { gold: c.gold * t.l, pearls: c.pearls * t.l }; };

// ---------- benefícios de quem tem ilhas ----------
/** Para os membros do clã dono: brilhos rendem mais e às vezes em dobro no mar da ilha,
 *  munição especial às vezes não se gasta lá, e cada ilha dá desconto na loja. */
export const FORT_PERKS = { glintGold: 0.1, glintExtra: 0.1, ammoSave: 0.1, pricePerFort: 0.01, priceMax: 0.1,
  /** casco e dano a mais no mar em que o clã tem a ilha */
  sea: 0.05,
  /** parte do ouro e dos dobrões da caça do mar que a ilha dele rende ao dono; não sai de quem caçou */
  toll: 0.05 } as const;
/** Ilhas de clã de cada mar (uma, ou nenhuma). */
export const fortsIn = (sea: MapKey) => FORT_KEYS.filter((k) => FORTS[k].sea === sea);
export const fortDiscount = (forts: number) => Math.min(FORT_PERKS.priceMax, FORT_PERKS.pricePerFort * forts);

/** Bônus da ilha do clã no mar em que o capitão está. */
export const seaFortBonus = (forts: readonly FortKey[], sea: MapKey): Partial<Bonus> => (forts.some((k) => FORTS[k].sea === sea) ? { hp: FORT_PERKS.sea, dmg: FORT_PERKS.sea } : {});

// ---------- imposto ----------
/** Parte do ouro de caça dos membros que vai ao cofre. O teto sobe 1 ponto por ilha do clã. */
export const TAX = { base: 3, perFort: 1, max: 10 } as const;
export const taxCap = (forts: number) => Math.min(TAX.max, TAX.base + TAX.perFort * forts);

// ---------- frota mercenária ----------
/** Contratada com o cofre: navios que escoltam quem contratou e atiram no alvo dele. */
export const MERC = { ships: 3, minutes: 10, gold: 600000, pearls: 2000, clanLevel: 3, follow: 160, cooldown: 120 } as const;

/** Dono de cada ilha, como o cliente recebe (null = sem dono). */
export interface FortOwner { clan: number; tag: string; name: string; color: string; shield: number; towers: FortSlots }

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

/** Tudo o que o clã dá a cada membro: benefícios comprados e o desconto das ilhas. */
export function clanBonusOf(perks: ClanPerks, forts: number): Partial<Bonus> {
  const b = perkBonus(perks);
  if (forts > 0) b.price = (b.price ?? 0) + fortDiscount(forts);
  return b;
}

// ---------- o que o cliente recebe ----------
export interface ClanMemberSnap { id: number; name: string; rank: ClanRank; online: boolean; lvl?: number; /** o que deu ao cofre */ cg: number; cp: number }
export interface ClanSnap {
  id: number; name: string; tag: string; color: string;
  gold: number; pearls: number; /** dobrões no cofre: vêm das ilhas */ dobrao: number; motd: string;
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
