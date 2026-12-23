// Castelos do navio: seis lugares do casco com três nichos cada. O capitão abre e melhora os nichos com pérolas,
// melhora os módulos com ouro e escolhe quais vão em cada castelo. Vale para a frota toda.
import type { Bonus, BonusKey } from './progression.ts';
import type { Price } from './precos.ts';

export type CastleKey = 'proa' | 'popa' | 'leme' | 'paiol' | 'gavea' | 'alojamento';
export const CASTLES: Record<CastleKey, { name: string; desc: string }> = {
  proa: { name: 'Castelo de proa', desc: 'A frente do navio: caça e abordagem.' },
  popa: { name: 'Castelo de popa', desc: 'A cabine do capitão: ouro, pérolas e experiência.' },
  leme: { name: 'Casa do leme', desc: 'Manobra, esquiva e defesa.' },
  paiol: { name: 'Paiol', desc: 'Pólvora e balas: dano e recarga.' },
  gavea: { name: 'Gávea', desc: 'Os olhos do navio: acerto e alcance.' },
  alojamento: { name: 'Alojamento', desc: 'A tripulação: casco, Couraça e reparo.' },
};
export const CASTLE_KEYS = Object.keys(CASTLES) as CastleKey[];
export const isCastleKey = (v: unknown): v is CastleKey => typeof v === 'string' && Object.hasOwn(CASTLES, v);

export type ModuleKey = 'cacador' | 'arpoeira' | 'ariete' | 'carranca' | 'cofre' | 'perolas' | 'biblioteca' | 'arcas' | 'timao' | 'lastro' | 'bujarrona' | 'defensas'
  | 'barris' | 'carregadores' | 'estopim' | 'forja' | 'sextante' | 'luneta' | 'vigia' | 'mira' | 'enfermaria' | 'carpintaria' | 'placas' | 'armas';
export interface ModuleDef { name: string; icon: string; castle: CastleKey; stat: BonusKey; per: number }
export const MODULES: Record<ModuleKey, ModuleDef> = {
  cacador: { name: 'Canhão caçador', icon: '💥', castle: 'proa', stat: 'dmg', per: 0.004 },
  arpoeira: { name: 'Arpoeira', icon: '🔱', castle: 'proa', stat: 'harpoon', per: 0.01 },
  ariete: { name: 'Aríete', icon: '🪓', castle: 'proa', stat: 'board', per: 0.01 },
  carranca: { name: 'Carranca de guarda', icon: '🗿', castle: 'proa', stat: 'dr', per: 0.003 },
  cofre: { name: 'Cofre de bordo', icon: '💰', castle: 'popa', stat: 'gold', per: 0.006 },
  perolas: { name: 'Escrínio de pérolas', icon: '⚪', castle: 'popa', stat: 'pearls', per: 0.006 },
  biblioteca: { name: 'Biblioteca de viagem', icon: '📖', castle: 'popa', stat: 'xp', per: 0.006 },
  arcas: { name: 'Arcas de saque', icon: '📦', castle: 'popa', stat: 'loot', per: 0.01 },
  timao: { name: 'Timão reforçado', icon: '⚙️', castle: 'leme', stat: 'dodge', per: 0.004 },
  lastro: { name: 'Lastro de chumbo', icon: '⚓', castle: 'leme', stat: 'dr', per: 0.004 },
  bujarrona: { name: 'Bujarrona extra', icon: '⛵', castle: 'leme', stat: 'knots', per: 0.6 },
  defensas: { name: 'Defensas de cortiça', icon: '🛡️', castle: 'leme', stat: 'ward', per: 0.006 },
  barris: { name: 'Barris secos', icon: '🛢️', castle: 'paiol', stat: 'dmg', per: 0.005 },
  carregadores: { name: 'Elevador de balas', icon: '⏱️', castle: 'paiol', stat: 'cooldown', per: 0.004 },
  estopim: { name: 'Estopins trançados', icon: '🧨', castle: 'paiol', stat: 'critDmg', per: 0.01 },
  forja: { name: 'Forja de balas', icon: '🔨', castle: 'paiol', stat: 'crit', per: 0.003 },
  sextante: { name: 'Sextante', icon: '🧭', castle: 'gavea', stat: 'acc', per: 0.005 },
  luneta: { name: 'Luneta de latão', icon: '🔭', castle: 'gavea', stat: 'range', per: 0.05 },
  vigia: { name: 'Vigia noturno', icon: '👁️', castle: 'gavea', stat: 'dodge', per: 0.003 },
  mira: { name: 'Bandeiras de tiro', icon: '🎯', castle: 'gavea', stat: 'crit', per: 0.003 },
  enfermaria: { name: 'Enfermaria', icon: '🧪', castle: 'alojamento', stat: 'hp', per: 0.005 },
  carpintaria: { name: 'Banca de carpinteiro', icon: '🛠️', castle: 'alojamento', stat: 'repair', per: 0.02 },
  placas: { name: 'Placas de reserva', icon: '🔩', castle: 'alojamento', stat: 'ward', per: 0.006 },
  armas: { name: 'Sala de armas', icon: '⚔️', castle: 'alojamento', stat: 'board', per: 0.01 },
};
export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];
export const isModuleKey = (v: unknown): v is ModuleKey => typeof v === 'string' && Object.hasOwn(MODULES, v);

export const CASTLE = { slots: 3, max: 10, /** nível do capitão para começar */ level: 10 } as const;
export type CastleFit = Partial<Record<CastleKey, (ModuleKey | null)[]>>;
export interface CastleState {
  /** nível de cada nicho (0 = fechado) */
  slots: Partial<Record<CastleKey, number[]>>;
  /** nível de cada módulo que o capitão tem */
  mods: Partial<Record<ModuleKey, number>>;
  fit: CastleFit;
}
export const newCastle = (): CastleState => ({ slots: {}, mods: {}, fit: {} });
export const cloneCastle = (c: CastleState): CastleState => structuredClone(c);
export const slotLevel = (c: CastleState | undefined, k: CastleKey, i: number) => c?.slots[k]?.[i] ?? 0;
/** Nichos já abertos no navio inteiro: cada um encarece o próximo. */
export const openSlots = (c: CastleState | undefined) => CASTLE_KEYS.reduce((n, k) => n + (c?.slots[k] ?? []).filter(Boolean).length, 0);
/** Preço para abrir o próximo nicho, tendo `open` abertos. */
export const slotOpenCost = (open: number): Price => ({ pearls: Math.round(800 * 1.18 ** open / 50) * 50 });
/** Preço para levar um nicho do nível `from` ao `to`. */
export const slotUpCost = (from: number, to: number): Price => { let p = 0; for (let l = from; l < to; l++) p += Math.round(300 * 1.35 ** (l - 1) / 10) * 10; return { pearls: p }; };
/** Preço para levar um módulo do nível `from` (0 = ainda não tem) ao seguinte. */
export const moduleCost = (from: number): Price => ({ gold: Math.round(8000 * 1.55 ** from / 100) * 100 });
/** Nível que vale: o do módulo, até o nível do nicho. */
export const moduleWorks = (c: CastleState, k: CastleKey, i: number) => { const m = c.fit[k]?.[i]; return m ? Math.min(c.mods[m] ?? 0, slotLevel(c, k, i)) : 0; };

export function castleBonus(c?: CastleState): Partial<Bonus> {
  const b: Partial<Bonus> = {};
  if (c) for (const k of CASTLE_KEYS) for (let i = 0; i < CASTLE.slots; i++) {
    const m = c.fit[k]?.[i], n = m ? moduleWorks(c, k, i) : 0;
    if (m && n) b[MODULES[m].stat] = +((b[MODULES[m].stat] ?? 0) + MODULES[m].per * n).toFixed(5);
  }
  return b;
}
const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
const lvl = (v: unknown) => Math.max(0, Math.min(CASTLE.max, Math.floor(Number(v)) || 0));
/** Montagem vinda do banco: cada módulo uma vez só, no castelo dele. */
export function normalizeCastleFit(raw: unknown): CastleFit {
  const o = obj(raw), out: CastleFit = {}, seen = new Set<ModuleKey>();
  for (const k of CASTLE_KEYS) {
    if (!Array.isArray(o[k])) continue;
    const list = Array.from({ length: CASTLE.slots }, (_, i) => { const m = (o[k] as unknown[])[i]; if (!isModuleKey(m) || MODULES[m].castle !== k || seen.has(m)) return null; seen.add(m); return m; });
    if (list.some(Boolean)) out[k] = list;
  }
  return out;
}
/** Só o que cabe: nicho aberto e módulo que o capitão tem. */
export function usableFit(c: Pick<CastleState, 'slots' | 'mods'>, fit: CastleFit): CastleFit {
  const out: CastleFit = {};
  for (const k of CASTLE_KEYS) { const list = (fit[k] ?? []).map((m, i) => (m && c.mods[m] && c.slots[k]?.[i] ? m : null)); if (list.some(Boolean)) out[k] = list; }
  return out;
}
export function normalizeCastle(raw: unknown): CastleState {
  const o = obj(raw), c = newCastle(), sl = obj(o.slots), md = obj(o.mods);
  for (const k of CASTLE_KEYS) if (Array.isArray(sl[k])) { const list = Array.from({ length: CASTLE.slots }, (_, i) => lvl((sl[k] as unknown[])[i])); if (list.some(Boolean)) c.slots[k] = list; }
  for (const k of MODULE_KEYS) { const n = lvl(md[k]); if (n) c.mods[k] = n; }
  c.fit = usableFit(c, normalizeCastleFit(o.fit));
  return c;
}
