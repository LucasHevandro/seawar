// Progressão profunda: pérolas (moeda rara), talentos comprados com moeda e predefinições do navio.
// Tudo vira um só `Bonus`, que o servidor soma aos atributos do navio e às recompensas.
import { isShipKey, type ShipModelKey } from './constants.ts';
import { CANNON_KEYS, MAX_CANNONS, type CannonCount } from './canhoes.ts';
import { EXT_IDS, MAX_EXT, extBonus, type ExtCount, type GearState } from './gear.ts';
import { RIGS, isRigKey, isRigSlot, rigBonus, type RigFit } from './aparelho.ts';
import { castleBonus, normalizeCastleFit, type CastleFit } from './castelos.ts';
import { normalizeCrewWant, type CrewWant } from './hunt.ts';
import { addPrice, type Price } from './precos.ts';
import { isPetKey, type PetKey } from './workshop.ts';
import { isDesignKey, type DesignKey } from './trophies.ts';

// ---------- pérolas ----------
/** Teto de pérolas guardadas. */
export const MAX_PEARLS = 99_999_999;

// ---------- bônus ----------
/** Frações somadas aos atributos (0,05 = +5%). `cooldown`, `price` são reduções. `hull`, `shield` e `knots` são pontos inteiros de casco, Couraça e velocidade; `range`, células de alcance. */
export interface Bonus {
  dmg: number; acc: number; crit: number; cooldown: number; harpoon: number;
  hp: number; ward: number; dodge: number; repair: number; dr: number; speed: number;
  gold: number; xp: number; loot: number; price: number; board: number;
  critDmg: number; pearls: number; hull: number; shield: number; knots: number; range: number;
  /** dano somado a cada salva de munição de elite */
  elite: number;
}
export type BonusKey = keyof Bonus;
export const NO_BONUS: Bonus = { dmg: 0, acc: 0, crit: 0, cooldown: 0, harpoon: 0, hp: 0, ward: 0, dodge: 0, repair: 0, dr: 0, speed: 0, gold: 0, xp: 0, loot: 0, price: 0, board: 0, critDmg: 0, pearls: 0, hull: 0, shield: 0, knots: 0, range: 0, elite: 0 };
/** Tetos para os bônus não quebrarem o jogo (somando tudo). */
const BONUS_CAP: Partial<Bonus> = { cooldown: 0.3, price: 0.2, dodge: 0.4, dr: 0.5, acc: 0.3, crit: 0.2, knots: 90 };

/** Como cada bônus aparece na interface: +N% e o nome. */
export const BONUS_LABEL: Record<BonusKey, string> = {
  dmg: 'dano', acc: 'acerto', crit: 'crítico', cooldown: 'recarga dos canhões', harpoon: 'dano do arpão',
  hp: 'casco', ward: 'Couraça', dodge: 'esquiva', repair: 'velocidade de reparo', dr: 'redução de dano', speed: 'velocidade',
  gold: 'ouro das caçadas', xp: 'experiência', loot: 'chance de saque', price: 'desconto na loja', board: 'chance de abordagem',
  critDmg: 'dano crítico', pearls: 'pérolas das caçadas', hull: 'casco', shield: 'Couraça', knots: 'velocidade', range: 'alcance', elite: 'dano por salva de elite',
};
/** Bônus em pontos, não em porcentagem. */
const FLAT_BONUS: BonusKey[] = ['hull', 'shield', 'knots', 'range', 'elite'];
/** Bônus somado (o de recarga aparece como "-N%"; os de pontos, sem a porcentagem). */
export const bonusText = (k: BonusKey, v: number) => (FLAT_BONUS.includes(k)
  ? `${v < 0 ? '-' : '+'}${+Math.abs(v).toFixed(2)} ${k === 'range' ? 'células de ' : 'de '}${BONUS_LABEL[k]}`
  : `${(k === 'cooldown') !== (v < 0) ? '-' : '+'}${+(Math.abs(v) * 100).toFixed(1)}% ${BONUS_LABEL[k]}`);

// ---------- talentos ----------
export type BranchKey = 'artilharia' | 'casco' | 'corsario';
export const BRANCHES: Record<BranchKey, { name: string; desc: string }> = {
  artilharia: { name: 'Dano', desc: 'Canhões, mira, recarga e alcance.' },
  casco: { name: 'Defensivo', desc: 'Casco, defesa, reparo, velocidade e encaixes.' },
  corsario: { name: 'Financeiro', desc: 'Caça, saque, experiência e descontos.' },
};
export const BRANCH_KEYS = Object.keys(BRANCHES) as BranchKey[];

export type SkillKey =
  | 'bateria' | 'recarga' | 'mira' | 'critico' | 'alcance'
  | 'encaixes' | 'madeira' | 'costado' | 'leme' | 'carpintaria'
  | 'vento' | 'monstros' | 'faro' | 'lendas' | 'estaleiro';
export interface SkillDef {
  name: string; branch: BranchKey;
  /** atributos que sobem, e quanto por ponto */
  stats: BonusKey[]; per: number;
  /** em vez de atributo, dá slots: de canhão ou de extensão (só os inteiros contam) */
  slots?: 'gun' | 'ext';
  /** talentos que vêm antes na trilha: basta um deles com SKILL_GATE pontos */
  after?: SkillKey[];
}
export const SKILL_MAX = 20;
/** Pontos no talento anterior para abrir o seguinte da trilha. */
export const SKILL_GATE = 5;
export const SKILLS: Record<SkillKey, SkillDef> = {
  bateria:     { name: 'Bateria ampliada',      branch: 'artilharia', stats: [], per: 1.5, slots: 'gun', after: ['recarga', 'critico'] },
  recarga:     { name: 'Mãos ligeiras',         branch: 'artilharia', stats: ['cooldown'], per: 0.01, after: ['mira'] },
  mira:        { name: 'Olho firme',            branch: 'artilharia', stats: ['acc'], per: 0.01 },
  critico:     { name: 'Pólvora seca',          branch: 'artilharia', stats: ['critDmg'], per: 0.015, after: ['mira', 'alcance'] },
  alcance:     { name: 'Vista da gávea',        branch: 'artilharia', stats: ['range'], per: 0.15 },
  encaixes:    { name: 'Convés reforçado',      branch: 'casco', stats: [], per: 0.75, slots: 'ext', after: ['carpintaria', 'leme'] },
  madeira:     { name: 'Madeira de lei',        branch: 'casco', stats: ['hull'], per: 5000 },
  costado:     { name: 'Costado espesso',       branch: 'casco', stats: ['dr'], per: 0.01 },
  leme:        { name: 'Mão no leme',           branch: 'casco', stats: ['dodge'], per: 0.008, after: ['costado', 'vento'] },
  carpintaria: { name: 'Carpinteiros de bordo', branch: 'casco', stats: ['repair'], per: 0.03, after: ['madeira', 'costado'] },
  vento:       { name: 'Vento em popa',         branch: 'casco', stats: ['knots'], per: 1.57 },
  monstros:    { name: 'Caçador de monstros',   branch: 'corsario', stats: ['harpoon'], per: 0.05 },
  faro:        { name: 'Faro de saqueador',     branch: 'corsario', stats: ['gold', 'pearls'], per: 0.015, after: ['monstros'] },
  lendas:      { name: 'Lendas do mar',         branch: 'corsario', stats: ['xp'], per: 0.02, after: ['faro'] },
  estaleiro:   { name: 'Amigo do estaleiro',    branch: 'corsario', stats: ['price'], per: 0.01, after: ['faro'] },
};
export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[];
export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && Object.hasOwn(SKILLS, k);

export type SkillRanks = Partial<Record<SkillKey, number>>;
export interface SkillState { ranks: SkillRanks }
export const NO_SKILLS: SkillState = { ranks: {} };
export const cloneSkills = (s: SkillState): SkillState => ({ ranks: { ...s.ranks } });
export const spentPoints = (r: SkillRanks) => SKILL_KEYS.reduce((n, k) => n + (r[k] ?? 0), 0);
export const branchPoints = (r: SkillRanks, b: BranchKey) => SKILL_KEYS.reduce((n, k) => n + (SKILLS[k].branch === b ? r[k] ?? 0 : 0), 0);
/** O talento já pode ser comprado? Quem já tinha pontos nele antes da trilha segue podendo subir. */
export const skillOpen = (r: SkillRanks, k: SkillKey) => (r[k] ?? 0) > 0 || !SKILLS[k].after || SKILLS[k].after.some((a) => (r[a] ?? 0) >= SKILL_GATE);
/** Quanto da aba já foi comprado, de 0 a 1. */
export const branchPart = (r: SkillRanks, b: BranchKey) => branchPoints(r, b) / (SKILL_KEYS.filter((k) => SKILLS[k].branch === b).length * SKILL_MAX);
/** Talentos Dominantes: três por aba, de graça, conforme a aba enche. */
export const DOMINANT_AT = [0.3, 0.6, 0.8] as const;
export const DOMINANTS: Record<BranchKey, readonly { name: string; bonus: Partial<Bonus> }[]> = {
  artilharia: [{ name: 'Salva certeira', bonus: { acc: 0.02 } }, { name: 'Fogo cerrado', bonus: { critDmg: 0.1 } }, { name: 'Senhor da pólvora', bonus: { dmg: 0.05 } }],
  casco: [{ name: 'Couraça polida', bonus: { ward: 0.05 } }, { name: 'Mãos de estaleiro', bonus: { repair: 0.15 } }, { name: 'Quilha de carvalho', bonus: { hp: 0.05 } }],
  corsario: [{ name: 'Olho no porão', bonus: { loot: 0.05 } }, { name: 'Rota dos mercadores', bonus: { gold: 0.05 } }, { name: 'Dono do cais', bonus: { gold: 0.05, pearls: 0.05 } }],
};
export const dominantsOf = (r: SkillRanks, b: BranchKey) => { const part = branchPart(r, b); return DOMINANTS[b].filter((_, i) => part >= DOMINANT_AT[i]!); };
/** Preço do ponto `n` (1 a 20) de qualquer talento: ouro até o 5, pérolas até o 14, dobrões no fim. */
export const skillPointCost = (n: number): Price => (n <= 5 ? { gold: Math.round(3000 * 1.45 ** (n - 1) / 100) * 100 }
  : n <= 14 ? { pearls: Math.round(350 * 1.22 ** (n - 6) / 10) * 10 } : { dobrao: Math.round(30 * 1.28 ** (n - 15)) });
/** Preço de comprar mais `n` pontos, já tendo `have`. */
export const skillCost = (have: number, n: number): Price => Array.from({ length: Math.max(0, Math.min(n, SKILL_MAX - have)) }, (_, i) => skillPointCost(have + i + 1)).reduce(addPrice, {});
/** Slots que os talentos dão. */
export const skillSlots = (r: SkillRanks, kind: 'gun' | 'ext') => SKILL_KEYS.reduce((n, k) => n + (SKILLS[k].slots === kind ? Math.floor(SKILLS[k].per * (r[k] ?? 0)) : 0), 0);
/** O que o talento dá com `r` pontos. */
export const skillText = (k: SkillKey, r: number) => { const d = SKILLS[k]; return d.slots ? `+${Math.floor(d.per * r)} ${d.slots === 'gun' ? 'slots de canhão' : 'encaixes de extensão'}` : d.stats.map((s) => bonusText(s, d.per * r)).join(' · '); };

/** Talentos vindos do banco: só chaves conhecidas, dentro do máximo. */
export function normalizeSkills(raw: unknown): SkillState {
  const src = ((raw as { ranks?: unknown } | null)?.ranks ?? {}) as Record<string, unknown>, ranks: SkillRanks = {};
  for (const k of SKILL_KEYS) { const n = Math.max(0, Math.min(SKILL_MAX, Math.floor(Number(src[k]) || 0))); if (n) ranks[k] = n; }
  return { ranks };
}

// ---------- predefinições ----------
/** Predefinição: o navio inteiro, de uma vez. O que falta (guardada por versões antigas) fica como está ao trocar. */
export interface EquipPreset { n: string; ship?: ShipModelKey; /** canhões de cada tipo */ cn?: CannonCount; ext: ExtCount; /** módulos dos castelos */ ca?: CastleFit; /** figura de proa, velas e núcleo */ rig?: RigFit; pet?: PetKey | null; dsn?: DesignKey | null; /** piratas a bordo (null = todos os que couberem) */ cr?: CrewWant | null }
export interface PresetState {
  /** a ativa vale pelo que está no navio agora e só é guardada ao trocar para outra */
  pre?: EquipPreset[];
  /** qual está ativa */
  on?: number;
}
export const PRESET_MAX = 10;
export const PRESET_NAME_MAX = 20;
/** Sempre há ao menos uma predefinição. */
export const presetsOf = (m: PresetState): EquipPreset[] => (m.pre?.length ? [...m.pre] : [{ n: 'Predefinição 1', ext: {} }]);
export const clonePresets = (m: PresetState): PresetState => (m.pre ? { pre: structuredClone(m.pre), on: m.on ?? 0 } : {});
/** Predefinições vindas do banco: só o que existe no jogo. */
export function normalizePresets(raw: unknown): PresetState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { pre?: unknown; on?: unknown };
  if (!Array.isArray(o.pre)) return {};
  const counts = <K extends string>(v: unknown, keys: K[], max: number) => Object.fromEntries(keys.map((k) => [k, Math.max(0, Math.min(max, Math.floor(Number((v as Record<string, unknown> | null)?.[k]) || 0)))]).filter(([, n]) => n)) as Partial<Record<K, number>>;
  const pre = o.pre.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object').slice(0, PRESET_MAX).map((p, i): EquipPreset => ({
    n: String(p.n ?? '').replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX) || `Predefinição ${i + 1}`,
    ...(isShipKey(p.ship) ? { ship: p.ship } : {}), ...(p.cn && typeof p.cn === 'object' ? { cn: counts(p.cn, CANNON_KEYS, MAX_CANNONS) } : {}),
    ext: counts(p.ext, EXT_IDS, MAX_EXT),
    ...(p.rig && typeof p.rig === 'object' ? { rig: Object.fromEntries(Object.entries(p.rig).filter(([slot, k]) => isRigSlot(slot) && isRigKey(k) && RIGS[k].slot === slot)) } : {}),
    ...(p.pet === null || isPetKey(p.pet) ? { pet: p.pet } : {}), ...(p.dsn === null || isDesignKey(p.dsn) ? { dsn: p.dsn } : {}),
    ...(p.cr !== undefined ? { cr: normalizeCrewWant(p.cr) } : {}),
    ...(p.ca !== undefined ? { ca: normalizeCastleFit(p.ca) } : {}),
  }));
  if (!pre.length) return {};
  // as três de antes não tinham uma ativa: o navio como está vira a primeira
  if (!Number.isInteger(o.on)) return { pre: [{ n: 'Predefinição 1', ext: {} }, ...pre].slice(0, PRESET_MAX), on: 0 };
  return { pre, on: Math.max(0, Math.min(pre.length - 1, o.on as number)) };
}

// ---------- soma ----------
/** Soma dois bônus parciais. */
export function addBonus(a: Partial<Bonus>, b: Partial<Bonus>): Partial<Bonus> {
  const out: Partial<Bonus> = { ...a };
  for (const [k, v] of Object.entries(b) as [BonusKey, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
}
/** Soma talentos, extensões, aparelho e `extra` (gemas, conquistas, liga, clã e fortes), com os tetos. */
export function bonusOf(skills: SkillState, ship: ShipModelKey, gear?: GearState, extra?: Partial<Bonus>): Bonus {
  const b = { ...NO_BONUS };
  for (const k of SKILL_KEYS) { const r = skills.ranks[k] ?? 0; if (r) for (const stat of SKILLS[k].stats) b[stat] += +(SKILLS[k].per * r).toFixed(4); }
  for (const br of BRANCH_KEYS) for (const d of dominantsOf(skills.ranks, br)) for (const [stat, v] of Object.entries(d.bonus) as [BonusKey, number][]) b[stat] += v;
  if (gear) for (const from of [extBonus(gear.ext.fit[ship]), rigBonus(gear.rig, ship), castleBonus(gear.castle)]) for (const [stat, v] of Object.entries(from) as [BonusKey, number][]) b[stat] += v;
  if (extra) for (const [stat, v] of Object.entries(extra) as [BonusKey, number][]) b[stat] += v;
  for (const [k, cap] of Object.entries(BONUS_CAP) as [BonusKey, number][]) b[k] = Math.min(b[k], cap);
  return b;
}

/** Preço com o desconto do talento Amigo do estaleiro (sempre ao menos 1). */
export const priceWith = (price: number, b: Pick<Bonus, 'price'>) => Math.max(1, Math.ceil(price * (1 - b.price)));
