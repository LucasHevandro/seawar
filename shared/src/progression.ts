// Progressão profunda: pérolas (moeda rara), árvore de habilidades e módulos encaixados no navio.
// Tudo vira um só `Bonus`, que o servidor soma aos atributos do navio e às recompensas.
import { isShipKey, type ShipModelKey } from './constants.ts';
import { CANNON_KEYS, MAX_CANNONS, type CannonCount } from './canhoes.ts';
import { gearBonus, isExtKey, type ExtKey, type GearState } from './gear.ts';
import { DECK_KEYS, isPetKey, isPieceKey, type DeckKey, type PetKey, type PieceKey } from './workshop.ts';
import { isDesignKey, type DesignKey } from './trophies.ts';

// ---------- pérolas ----------
/** Teto de pérolas guardadas. */
export const MAX_PEARLS = 99_999_999;
/** Redistribuir a árvore: a primeira vez é grátis; depois custa isto (sobe a cada vez, até o teto). */
export const RESPEC = { base: 300, step: 200, max: 1500 } as const;
export const respecCost = (done: number) => (done <= 0 ? 0 : Math.min(RESPEC.max, RESPEC.base + RESPEC.step * (done - 1)));

// ---------- bônus ----------
/** Frações somadas aos atributos (0,05 = +5%). `cooldown`, `price` são reduções. */
export interface Bonus {
  dmg: number; acc: number; crit: number; cooldown: number; harpoon: number;
  hp: number; ward: number; dodge: number; repair: number; dr: number; speed: number;
  gold: number; xp: number; loot: number; price: number; board: number;
}
export type BonusKey = keyof Bonus;
export const NO_BONUS: Bonus = { dmg: 0, acc: 0, crit: 0, cooldown: 0, harpoon: 0, hp: 0, ward: 0, dodge: 0, repair: 0, dr: 0, speed: 0, gold: 0, xp: 0, loot: 0, price: 0, board: 0 };
/** Tetos para os bônus não quebrarem o jogo (somando habilidades e módulos). */
const BONUS_CAP: Partial<Bonus> = { cooldown: 0.3, price: 0.2, dodge: 0.12, dr: 0.15, acc: 0.2, crit: 0.2 };

/** Como cada bônus aparece na interface: +N% e o nome. */
export const BONUS_LABEL: Record<BonusKey, string> = {
  dmg: 'dano', acc: 'acerto', crit: 'crítico', cooldown: 'recarga dos canhões', harpoon: 'dano do arpão',
  hp: 'casco', ward: 'Couraça', dodge: 'esquiva', repair: 'velocidade de reparo', dr: 'redução de dano', speed: 'velocidade',
  gold: 'ouro das caçadas', xp: 'experiência', loot: 'chance de saque', price: 'desconto na loja', board: 'chance de abordagem',
};
/** Bônus somado (cooldown e price aparecem como "-N%"). */
export const bonusText = (k: BonusKey, v: number) => `${k === 'cooldown' ? '-' : '+'}${+(v * 100).toFixed(1)}% ${BONUS_LABEL[k]}`;

// ---------- árvore de habilidades ----------
export type BranchKey = 'artilharia' | 'casco' | 'comercio';
export const BRANCHES: Record<BranchKey, { name: string; desc: string }> = {
  artilharia: { name: 'Artilharia', desc: 'Dano, mira e recarga dos canhões.' },
  casco: { name: 'Casco', desc: 'Casco, Couraça, esquiva e reparo.' },
  comercio: { name: 'Comércio', desc: 'Ouro, experiência, saque e abordagem.' },
};
export const BRANCH_KEYS = Object.keys(BRANCHES) as BranchKey[];

export type SkillKey =
  | 'canhoneiro' | 'olho_agudo' | 'polvora_fina' | 'recarga_rapida' | 'arpoeiro'
  | 'madeira_dura' | 'couraca_viva' | 'manobra' | 'remendo' | 'lastro'
  | 'mercador' | 'instinto' | 'porao_fundo' | 'pechincha' | 'abordador';

export interface SkillDef {
  name: string; branch: BranchKey; stat: BonusKey;
  /** bônus por ponto */
  per: number; max: number;
  /** pontos já gastos no ramo para liberar */
  req: number;
}
/** A ordem define a coluna na janela: os de `req` maior ficam embaixo. */
export const SKILLS: Record<SkillKey, SkillDef> = {
  canhoneiro:     { name: 'Canhoneiro',      branch: 'artilharia', stat: 'dmg',      per: 0.03, max: 5, req: 0 },
  olho_agudo:     { name: 'Olho agudo',      branch: 'artilharia', stat: 'acc',      per: 0.02, max: 3, req: 0 },
  polvora_fina:   { name: 'Pólvora fina',    branch: 'artilharia', stat: 'crit',     per: 0.02, max: 3, req: 3 },
  recarga_rapida: { name: 'Recarga rápida',  branch: 'artilharia', stat: 'cooldown', per: 0.03, max: 3, req: 5 },
  arpoeiro:       { name: 'Arpoeiro',        branch: 'artilharia', stat: 'harpoon',  per: 0.1,  max: 3, req: 5 },
  madeira_dura:   { name: 'Madeira dura',    branch: 'casco',      stat: 'hp',       per: 0.04, max: 5, req: 0 },
  couraca_viva:   { name: 'Couraça viva',    branch: 'casco',      stat: 'ward',     per: 0.06, max: 3, req: 0 },
  manobra:        { name: 'Manobra',         branch: 'casco',      stat: 'dodge',    per: 0.015, max: 3, req: 3 },
  remendo:        { name: 'Remendo rápido',  branch: 'casco',      stat: 'repair',   per: 0.15, max: 3, req: 5 },
  lastro:         { name: 'Lastro',          branch: 'casco',      stat: 'dr',       per: 0.02, max: 3, req: 5 },
  mercador:       { name: 'Mercador',        branch: 'comercio',   stat: 'gold',     per: 0.05, max: 5, req: 0 },
  instinto:       { name: 'Instinto de caça', branch: 'comercio',  stat: 'xp',       per: 0.04, max: 3, req: 0 },
  porao_fundo:    { name: 'Porão fundo',     branch: 'comercio',   stat: 'loot',     per: 0.1,  max: 3, req: 3 },
  pechincha:      { name: 'Pechincha',       branch: 'comercio',   stat: 'price',    per: 0.03, max: 3, req: 5 },
  abordador:      { name: 'Abordador',       branch: 'comercio',   stat: 'board',    per: 0.05, max: 3, req: 5 },
};
export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[];
export const isSkillKey = (k: unknown): k is SkillKey => typeof k === 'string' && Object.hasOwn(SKILLS, k);

export type SkillRanks = Partial<Record<SkillKey, number>>;
export interface SkillState {
  /** pontos da folha em uso */
  ranks: SkillRanks;
  /** redistribuições já feitas (a primeira é grátis) */
  respecs: number;
  /** folha em uso (0, 1 ou 2) e as guardadas; a posição da folha em uso fica vazia (ela está em ranks) */
  sheet?: number; sheets?: (SkillRanks | null)[];
}
export const NO_SKILLS: SkillState = { ranks: {}, respecs: 0 };
/** Folhas de habilidade: cada uma tem os mesmos pontos, distribuídos à parte. Trocar é grátis, fora de combate. */
export const SKILL_SHEETS = ['Folha I', 'Folha II', 'Folha III'] as const;
export const cloneSkills = (s: SkillState): SkillState => ({ ranks: { ...s.ranks }, respecs: s.respecs,
  ...(s.sheet ? { sheet: s.sheet } : {}), ...(s.sheets ? { sheets: s.sheets.map((r) => (r ? { ...r } : null)) } : {}) });
/** Pontos de uma folha guardada (a em uso vem de ranks). */
export const sheetRanks = (s: SkillState, i: number): SkillRanks => (i === (s.sheet ?? 0) ? s.ranks : s.sheets?.[i] ?? {});

/** Um ponto por nível e mais 3 por Teste de Ascensão (veja rankFor), mais os forjados com cristais. */
export const skillPoints = (rank: number, forged = 0) => Math.max(0, rank - 1) + forged;
export const spentPoints = (r: SkillRanks) => SKILL_KEYS.reduce((n, k) => n + (r[k] ?? 0), 0);
export const branchPoints = (r: SkillRanks, b: BranchKey) => SKILL_KEYS.reduce((n, k) => n + (SKILLS[k].branch === b ? r[k] ?? 0 : 0), 0);

/** Por que este ponto não pode ser comprado agora (null = pode). */
export function skillBlock(st: SkillState, rank: number, k: SkillKey, forged = 0): string | null {
  const d = SKILLS[k], cur = st.ranks[k] ?? 0;
  if (cur >= d.max) return `${d.name} já está no máximo.`;
  if (spentPoints(st.ranks) >= skillPoints(rank, forged)) return 'Sem pontos livres: cada nível rende um ponto, cada Teste de Ascensão rende mais 3 (e a forja de cristais, mais alguns).';
  if (branchPoints(st.ranks, d.branch) < d.req) return `${d.name} libera com ${d.req} pontos em ${BRANCHES[d.branch].name}.`;
  return null;
}

/** Habilidades vindas do banco: só chaves conhecidas, dentro do máximo e dos pontos do nível. */
export function normalizeSkills(raw: unknown, rank: number, forged = 0): SkillState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { ranks?: unknown; respecs?: unknown; sheet?: unknown; sheets?: unknown };
  const one = (r: unknown): SkillRanks => {
    const src = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
    const ranks: SkillRanks = {};
    let left = skillPoints(rank, forged);
    for (const k of SKILL_KEYS) {
      const n = Math.min(SKILLS[k].max, left, Math.max(0, Math.floor(Number(src[k]) || 0)));
      if (n > 0) { ranks[k] = n; left -= n; }
    }
    return ranks;
  };
  const out: SkillState = { ranks: one(o.ranks), respecs: Math.max(0, Math.floor(Number(o.respecs) || 0)) };
  const sheet = Math.floor(Number(o.sheet) || 0);
  if (sheet > 0 && sheet < SKILL_SHEETS.length) out.sheet = sheet;
  if (Array.isArray(o.sheets)) {
    const list = SKILL_SHEETS.map((_, i) => (i === (out.sheet ?? 0) || !o.sheets || !(o.sheets as unknown[])[i] ? null : one((o.sheets as unknown[])[i])));
    if (list.some(Boolean)) out.sheets = list;
  }
  return out;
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
  n: string; ship?: ShipModelKey; /** canhões de cada tipo */ cn?: CannonCount; ext: (ExtKey | null)[]; mod: (ModuleKey | null)[];
  deck?: Record<DeckKey, (PieceKey | null)[]>; pet?: PetKey | null; dsn?: DesignKey | null;
}
export const PRESET_MAX = 10;
export const PRESET_NAME_MAX = 20;
/** Sempre há ao menos uma predefinição. */
export const presetsOf = (m: ModuleState): EquipPreset[] => (m.pre?.length ? [...m.pre] : [{ n: 'Predefinição 1', ext: [], mod: [] }]);
export const cloneModules = (m: ModuleState): ModuleState => ({ owned: { ...m.owned }, fit: Object.fromEntries(Object.entries(m.fit).map(([k, v]) => [k, [...(v ?? [])]])),
  ...(m.x ? { x: m.x } : {}), ...(m.pre ? { pre: structuredClone(m.pre), on: m.on ?? 0 } : {}) });
function normalizePresets(raw: unknown, on: unknown): { pre: EquipPreset[]; on: number } | null {
  if (!Array.isArray(raw)) return null;
  const list = <T>(v: unknown, is: (k: unknown) => k is T, max: number) => (Array.isArray(v) ? v : []).slice(0, max).map((k) => (is(k) ? k : null));
  const pre = raw.filter((p): p is Record<string, unknown> => !!p && typeof p === 'object').slice(0, PRESET_MAX).map((p, i): EquipPreset => {
    const deck = p.deck as Record<string, unknown> | undefined;
    return {
      n: String(p.n ?? '').replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX) || `Predefinição ${i + 1}`,
      ...(isShipKey(p.ship) ? { ship: p.ship } : {}), ...(p.cn && typeof p.cn === 'object' ? { cn: Object.fromEntries(CANNON_KEYS.map((k) => [k, Math.max(0, Math.min(MAX_CANNONS, Math.floor(Number((p.cn as CannonCount)[k]) || 0)))]).filter(([, n]) => n)) as CannonCount } : {}),
      ext: list(p.ext, isExtKey, 8), mod: list(p.mod, isModuleKey, 8),
      ...(deck && typeof deck === 'object' ? { deck: Object.fromEntries(DECK_KEYS.map((d) => [d, list(deck[d], isPieceKey, 3)])) as Record<DeckKey, (PieceKey | null)[]> } : {}),
      ...(p.pet === null || isPetKey(p.pet) ? { pet: p.pet } : {}), ...(p.dsn === null || isDesignKey(p.dsn) ? { dsn: p.dsn } : {}),
    };
  });
  if (!pre.length) return null;
  // as três de antes não tinham uma ativa: o navio como está vira a primeira
  if (!Number.isInteger(on)) return { pre: [{ n: 'Predefinição 1', ext: [], mod: [] }, ...pre].slice(0, PRESET_MAX), on: 0 };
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
/** Soma habilidades, módulos, extensões e `extra` (benefícios do clã), com os tetos. */
export function bonusOf(skills: SkillState, modules: ModuleState, ship: ShipModelKey, gear?: GearState, extra?: Partial<Bonus>): Bonus {
  const b = { ...NO_BONUS };
  for (const k of SKILL_KEYS) { const r = skills.ranks[k] ?? 0; if (r) b[SKILLS[k].stat] += SKILLS[k].per * r; }
  for (const k of modules.fit[ship] ?? []) {
    if (!k) continue;
    for (const [stat, v] of Object.entries(MODULES[k].bonus) as [BonusKey, number][]) b[stat] += v;
  }
  if (gear) for (const [stat, v] of Object.entries(gearBonus(gear, ship)) as [BonusKey, number][]) b[stat] += v;
  if (extra) for (const [stat, v] of Object.entries(extra) as [BonusKey, number][]) b[stat] += v;
  for (const [k, cap] of Object.entries(BONUS_CAP) as [BonusKey, number][]) b[k] = Math.min(b[k], cap);
  return b;
}

/** Preço com o desconto da Pechincha (sempre ao menos 1). */
export const priceWith = (price: number, b: Pick<Bonus, 'price'>) => Math.max(1, Math.ceil(price * (1 - b.price)));
