// Progressão profunda: pérolas (moeda rara), talentos comprados com moeda e módulos encaixados no navio.
// Tudo vira um só `Bonus`, que o servidor soma aos atributos do navio e às recompensas.
import { isShipKey, type ShipModelKey } from './constants.ts';
import { CANNON_KEYS, MAX_CANNONS, type CannonCount } from './canhoes.ts';
import { EXT_IDS, MAX_EXT, extBonus, type ExtCount, type GearState } from './gear.ts';
import { addPrice, type Price } from './precos.ts';
import { DECK_KEYS, isPetKey, isPieceKey, type DeckKey, type PetKey, type PieceKey } from './workshop.ts';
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
/** Tetos para os bônus não quebrarem o jogo (somando talentos, extensões e módulos). */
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
  artilharia: { name: 'Artilharia', desc: 'Canhões, mira, recarga e alcance.' },
  casco: { name: 'Casco e manobra', desc: 'Encaixes, casco, defesa e reparo.' },
  corsario: { name: 'Corsário', desc: 'Velocidade, caça, saque e descontos.' },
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
}
export const SKILL_MAX = 20;
export const SKILLS: Record<SkillKey, SkillDef> = {
  bateria:     { name: 'Bateria ampliada',      branch: 'artilharia', stats: [], per: 1.5, slots: 'gun' },
  recarga:     { name: 'Mãos ligeiras',         branch: 'artilharia', stats: ['cooldown'], per: 0.01 },
  mira:        { name: 'Olho firme',            branch: 'artilharia', stats: ['acc'], per: 0.01 },
  critico:     { name: 'Pólvora seca',          branch: 'artilharia', stats: ['critDmg'], per: 0.015 },
  alcance:     { name: 'Vista da gávea',        branch: 'artilharia', stats: ['range'], per: 0.15 },
  encaixes:    { name: 'Convés reforçado',      branch: 'casco', stats: [], per: 0.75, slots: 'ext' },
  madeira:     { name: 'Madeira de lei',        branch: 'casco', stats: ['hull'], per: 5000 },
  costado:     { name: 'Costado espesso',       branch: 'casco', stats: ['dr'], per: 0.01 },
  leme:        { name: 'Mão no leme',           branch: 'casco', stats: ['dodge'], per: 0.008 },
  carpintaria: { name: 'Carpinteiros de bordo', branch: 'casco', stats: ['repair'], per: 0.03 },
  vento:       { name: 'Vento em popa',         branch: 'corsario', stats: ['knots'], per: 1.57 },
  monstros:    { name: 'Caçador de monstros',   branch: 'corsario', stats: ['harpoon'], per: 0.05 },
  faro:        { name: 'Faro de saqueador',     branch: 'corsario', stats: ['gold', 'pearls'], per: 0.015 },
  lendas:      { name: 'Lendas do mar',         branch: 'corsario', stats: ['xp'], per: 0.02 },
  estaleiro:   { name: 'Amigo do estaleiro',    branch: 'corsario', stats: ['price'], per: 0.01 },
};
export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[];
export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && Object.hasOwn(SKILLS, k);

export type SkillRanks = Partial<Record<SkillKey, number>>;
export interface SkillState { ranks: SkillRanks }
export const NO_SKILLS: SkillState = { ranks: {} };
export const cloneSkills = (s: SkillState): SkillState => ({ ranks: { ...s.ranks } });
export const spentPoints = (r: SkillRanks) => SKILL_KEYS.reduce((n, k) => n + (r[k] ?? 0), 0);
export const branchPoints = (r: SkillRanks, b: BranchKey) => SKILL_KEYS.reduce((n, k) => n + (SKILLS[k].branch === b ? r[k] ?? 0 : 0), 0);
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

// ---------- módulos ----------
export type ModuleKey =
  | 'leme_bronze' | 'paiol_reforcado' | 'chapa_cobre' | 'luneta_fina'
  | 'polvora_negra' | 'lona_dupla' | 'bomba_porao' | 'cofre_falso'
  | 'canhao_mestre' | 'casco_de_teca';
export interface ModuleDef {
  name: string; desc: string; icon: string;
  rare?: true;
  bonus: Partial<Bonus>;
  /** preço em pérolas no joalheiro */
  pearls: number;
}
export const MODULES: Record<ModuleKey, ModuleDef> = {
  leme_bronze:     { name: 'Leme de bronze',     icon: '⚙️', desc: 'Curva e arrancada mais firmes.', bonus: { speed: 0.06 }, pearls: 400 },
  paiol_reforcado: { name: 'Paiol reforçado',    icon: '🧨', desc: 'Pólvora seca e bem guardada.', bonus: { dmg: 0.06 }, pearls: 500 },
  chapa_cobre:     { name: 'Chapa de cobre',     icon: '🧱', desc: 'Forro de cobre no casco.', bonus: { hp: 0.08 }, pearls: 500 },
  luneta_fina:     { name: 'Luneta fina',        icon: '🔭', desc: 'O artilheiro mira melhor.', bonus: { acc: 0.04 }, pearls: 400 },
  polvora_negra:   { name: 'Pólvora negra',      icon: '⚫', desc: 'Disparos que rasgam o casco.', bonus: { crit: 0.04 }, pearls: 400 },
  lona_dupla:      { name: 'Lona dupla',         icon: '🔷', desc: 'Velas que seguram o impacto.', bonus: { ward: 0.1 }, pearls: 400 },
  bomba_porao:     { name: 'Bomba de porão',     icon: '💧', desc: 'Tira a água mais rápido.', bonus: { repair: 0.25 }, pearls: 300 },
  cofre_falso:     { name: 'Cofre falso',        icon: '💰', desc: 'Sempre sobra um pouco a mais.', bonus: { gold: 0.08 }, pearls: 500 },
  canhao_mestre:   { name: 'Canhão-mestre',      icon: '💥', desc: 'Peça rara: dano e mira.', rare: true, bonus: { dmg: 0.08, acc: 0.03 }, pearls: 1200 },
  casco_de_teca:   { name: 'Casco de teca',      icon: '🌳', desc: 'Peça rara: casco e lastro.', rare: true, bonus: { hp: 0.1, dr: 0.03 }, pearls: 1200 },
};
export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];
export const isModuleKey = (k: unknown): k is ModuleKey => typeof k === 'string' && Object.hasOwn(MODULES, k);
/** Encaixes de módulo de cada navio. */
export const MODULE_SLOTS: Record<ShipModelKey, number> = { sloop: 1, escuna: 2, bergantim: 2, fragata: 3, galeao: 4 };
/** Chance de um pirata comum soltar um módulo comum (almirantes sempre soltam um raro). */
export const PIRATE_MODULE = 0.03;
export const MAX_MODULES = 99;

export interface ModuleState {
  /** quantos de cada módulo o capitão tem */
  owned: Partial<Record<ModuleKey, number>>;
  /** módulos encaixados em cada navio (por encaixe; null = vazio) */
  fit: Partial<Record<ShipModelKey, (ModuleKey | null)[]>>;
  /** encaixes extras comprados (valem em todos os navios) */
  x?: number;
  /** predefinições; a ativa vale pelo que está no navio agora e só é guardada ao trocar para outra */
  pre?: EquipPreset[];
  /** qual está ativa */
  on?: number;
}
export const NO_MODULES: ModuleState = { owned: {}, fit: {} };
/** Predefinição: o navio inteiro, de uma vez. O que falta (guardada por versões antigas) fica como está ao trocar. */
export interface EquipPreset {
  n: string; ship?: ShipModelKey; /** canhões de cada tipo */ cn?: CannonCount; ext: ExtCount; mod: (ModuleKey | null)[];
  deck?: Record<DeckKey, (PieceKey | null)[]>; pet?: PetKey | null; dsn?: DesignKey | null;
}
export const PRESET_MAX = 10;
export const PRESET_NAME_MAX = 20;
/** Sempre há ao menos uma predefinição. */
export const presetsOf = (m: ModuleState): EquipPreset[] => (m.pre?.length ? [...m.pre] : [{ n: 'Predefinição 1', ext: {}, mod: [] }]);
export const cloneModules = (m: ModuleState): ModuleState => ({ owned: { ...m.owned }, fit: Object.fromEntries(Object.entries(m.fit).map(([k, v]) => [k, [...(v ?? [])]])),
  ...(m.x ? { x: m.x } : {}), ...(m.pre ? { pre: structuredClone(m.pre), on: m.on ?? 0 } : {}) });
function normalizePresets(raw: unknown, on: unknown): { pre: EquipPreset[]; on: number } | null {
  if (!Array.isArray(raw)) return null;
  const list = <T>(v: unknown, is: (k: unknown) => k is T, max: number) => (Array.isArray(v) ? v : []).slice(0, max).map((k) => (is(k) ? k : null));
  const counts = <K extends string>(v: unknown, keys: K[], max: number) => Object.fromEntries(keys.map((k) => [k, Math.max(0, Math.min(max, Math.floor(Number((v as Record<string, unknown> | null)?.[k]) || 0)))]).filter(([, n]) => n)) as Partial<Record<K, number>>;
  const pre = raw.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object').slice(0, PRESET_MAX).map((p, i): EquipPreset => {
    const deck = p.deck as Record<string, unknown> | undefined;
    return {
      n: String(p.n ?? '').replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX) || `Predefinição ${i + 1}`,
      ...(isShipKey(p.ship) ? { ship: p.ship } : {}), ...(p.cn && typeof p.cn === 'object' ? { cn: counts(p.cn, CANNON_KEYS, MAX_CANNONS) } : {}),
      ext: counts(p.ext, EXT_IDS, MAX_EXT), mod: list(p.mod, isModuleKey, 8),
      ...(deck && typeof deck === 'object' ? { deck: Object.fromEntries(DECK_KEYS.map((d) => [d, list(deck[d], isPieceKey, 3)])) as Record<DeckKey, (PieceKey | null)[]> } : {}),
      ...(p.pet === null || isPetKey(p.pet) ? { pet: p.pet } : {}), ...(p.dsn === null || isDesignKey(p.dsn) ? { dsn: p.dsn } : {}),
    };
  });
  if (!pre.length) return null;
  // as três de antes não tinham uma ativa: o navio como está vira a primeira
  if (!Number.isInteger(on)) return { pre: [{ n: 'Predefinição 1', ext: {}, mod: [] }, ...pre].slice(0, PRESET_MAX), on: 0 };
  return { pre, on: Math.max(0, Math.min(pre.length - 1, on as number)) };
}

/** Quantos deste módulo estão encaixados neste navio (a mesma peça serve a toda a frota). */
export const fittedCount = (m: ModuleState, k: ModuleKey, ship: ShipModelKey) => (m.fit[ship] ?? []).filter((x) => x === k).length;
/** Encaixes extras de módulo que dá para comprar (preços em perfil.ts). */
const MOD_EXTRA_MAX = 2;

/** Módulos vindos do banco: chaves conhecidas, encaixes dentro do navio e nunca mais encaixados que possuídos. */
export function normalizeModules(raw: unknown): ModuleState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { owned?: unknown; fit?: unknown; x?: unknown; pre?: unknown; on?: unknown };
  const owned: ModuleState['owned'] = {};
  const src = (o.owned && typeof o.owned === 'object' ? o.owned : {}) as Record<string, unknown>;
  for (const k of MODULE_KEYS) { const n = Math.min(MAX_MODULES, Math.max(0, Math.floor(Number(src[k]) || 0))); if (n) owned[k] = n; }
  const x = Math.max(0, Math.min(MOD_EXTRA_MAX, Math.floor(Number(o.x) || 0)));
  const out: ModuleState = { owned, fit: {}, ...(x ? { x } : {}) };
  const fit = (o.fit && typeof o.fit === 'object' ? o.fit : {}) as Record<string, unknown>;
  for (const ship of Object.keys(MODULE_SLOTS) as ShipModelKey[]) {
    const list = Array.isArray(fit[ship]) ? fit[ship] as unknown[] : [];
    const slots: (ModuleKey | null)[] = [];
    for (let i = 0; i < MODULE_SLOTS[ship] + x; i++) {
      const k = list[i];
      slots.push(isModuleKey(k) && slots.filter((x) => x === k).length < (owned[k] ?? 0) ? k : null);
    }
    if (slots.some(Boolean)) out.fit[ship] = slots;
  }
  return Object.assign(out, normalizePresets(o.pre, o.on));
}

// ---------- soma ----------
/** Soma talentos, módulos, extensões e `extra` (benefícios do clã), com os tetos. */
export function bonusOf(skills: SkillState, modules: ModuleState, ship: ShipModelKey, gear?: GearState, extra?: Partial<Bonus>): Bonus {
  const b = { ...NO_BONUS };
  for (const k of SKILL_KEYS) { const r = skills.ranks[k] ?? 0; if (r) for (const stat of SKILLS[k].stats) b[stat] += +(SKILLS[k].per * r).toFixed(4); }
  for (const k of modules.fit[ship] ?? []) {
    if (!k) continue;
    for (const [stat, v] of Object.entries(MODULES[k].bonus) as [BonusKey, number][]) b[stat] += v;
  }
  if (gear) for (const [stat, v] of Object.entries(extBonus(gear.ext.fit[ship])) as [BonusKey, number][]) b[stat] += v;
  if (extra) for (const [stat, v] of Object.entries(extra) as [BonusKey, number][]) b[stat] += v;
  for (const [k, cap] of Object.entries(BONUS_CAP) as [BonusKey, number][]) b[k] = Math.min(b[k], cap);
  return b;
}

/** Preço com o desconto do talento Amigo do estaleiro (sempre ao menos 1). */
export const priceWith = (price: number, b: Pick<Bonus, 'price'>) => Math.max(1, Math.ceil(price * (1 - b.price)));
