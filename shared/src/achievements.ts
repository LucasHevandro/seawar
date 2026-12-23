// Conquistas: marcos da carreira do capitão. Cada uma paga pérolas uma vez; algumas
// liberam um título, que aparece junto do nome do navio.

/** Contadores guardados (nível e PvP vêm do próprio capitão). */
export type AchStat = 'criaturas' | 'piratas' | 'chefoes' | 'almirantes' | 'fortes' | 'expedicoes';
export const ACH_STATS: AchStat[] = ['criaturas', 'piratas', 'chefoes', 'almirantes', 'fortes', 'expedicoes'];
/** Tudo o que uma conquista pode medir. */
export type AchMeasure = AchStat | 'pvp' | 'nivel';

export interface AchDef { name: string; desc: string; icon: string; measure: AchMeasure; goal: number; pearls: number; title?: string }

export const ACHIEVEMENTS = {
  criaturas_1: { name: 'Primeiras presas', desc: 'Afunde 50 criaturas marinhas.', icon: '🐍', measure: 'criaturas', goal: 50, pearls: 200 },
  criaturas_2: { name: 'Caçador de serpes', desc: 'Afunde 500 criaturas marinhas.', icon: '🐍', measure: 'criaturas', goal: 500, pearls: 600, title: 'Caçador de Serpes' },
  criaturas_3: { name: 'Terror dos abismos', desc: 'Afunde 3.000 criaturas marinhas.', icon: '🐉', measure: 'criaturas', goal: 3000, pearls: 1500, title: 'Terror dos Abismos' },
  piratas_1: { name: 'Bandeira arriada', desc: 'Afunde ou tome 25 navios piratas.', icon: '☠', measure: 'piratas', goal: 25, pearls: 300 },
  piratas_2: { name: 'Flagelo dos piratas', desc: 'Afunde ou tome 250 navios piratas.', icon: '☠', measure: 'piratas', goal: 250, pearls: 1000, title: 'Flagelo dos Piratas' },
  chefoes_1: { name: 'Gigante abatido', desc: 'Ajude a afundar um chefão (Leviatã, Kraken).', icon: '🐋', measure: 'chefoes', goal: 1, pearls: 300 },
  chefoes_2: { name: 'Matador de gigantes', desc: 'Ajude a afundar 10 chefões.', icon: '🐋', measure: 'chefoes', goal: 10, pearls: 1000, title: 'Matador de Gigantes' },
  almirantes_1: { name: 'Nau capitânia', desc: 'Ajude a afundar um almirante pirata.', icon: '⚑', measure: 'almirantes', goal: 1, pearls: 400 },
  almirantes_2: { name: 'Caçador de almirantes', desc: 'Ajude a afundar 10 almirantes piratas.', icon: '⚑', measure: 'almirantes', goal: 10, pearls: 1200, title: 'Caçador de Almirantes' },
  fortes_1: { name: 'Bandeira no forte', desc: 'Ajude seu clã a tomar um forte.', icon: '🏰', measure: 'fortes', goal: 1, pearls: 500, title: 'Conquistador' },
  fortes_2: { name: 'Senhor dos fortes', desc: 'Ajude seu clã a tomar 10 fortes.', icon: '🏰', measure: 'fortes', goal: 10, pearls: 1500, title: 'Senhor dos Fortes' },
  expedicoes_1: { name: 'Baú aberto', desc: 'Vença uma expedição num mapa bônus.', icon: '🗺️', measure: 'expedicoes', goal: 1, pearls: 200 },
  expedicoes_2: { name: 'Desbravador', desc: 'Vença 20 expedições em mapas bônus.', icon: '🗺️', measure: 'expedicoes', goal: 20, pearls: 1000, title: 'Desbravador' },
  pvp_1: { name: 'Primeiro duelo', desc: 'Afunde 10 capitães (com recompensa).', icon: '⚔', measure: 'pvp', goal: 10, pearls: 300 },
  pvp_2: { name: 'Lobo do mar', desc: 'Afunde 100 capitães (com recompensa).', icon: '⚔', measure: 'pvp', goal: 100, pearls: 1200, title: 'Lobo do Mar' },
  nivel_1: { name: 'Marinheiro', desc: 'Chegue ao nível 5.', icon: '⚓', measure: 'nivel', goal: 5, pearls: 200 },
  nivel_2: { name: 'Veterano', desc: 'Chegue ao nível 20.', icon: '⚓', measure: 'nivel', goal: 20, pearls: 800, title: 'Veterano' },
  nivel_3: { name: 'Lenda dos mares', desc: 'Chegue ao nível 30.', icon: '👑', measure: 'nivel', goal: 30, pearls: 2000, title: 'Lenda dos Mares' },
  nivel_4: { name: 'Soberano dos Sete Mares', desc: 'Chegue ao nível 40.', icon: '🌑', measure: 'nivel', goal: 40, pearls: 4000, title: 'Soberano dos Sete Mares' },
} satisfies Record<string, AchDef>;
export type AchKey = keyof typeof ACHIEVEMENTS;
export const ACH_KEYS = Object.keys(ACHIEVEMENTS) as AchKey[];
export const isAchKey = (k: unknown): k is AchKey => typeof k === 'string' && Object.hasOwn(ACHIEVEMENTS, k);
export const achDef = (k: AchKey): AchDef => ACHIEVEMENTS[k];

export interface AchState {
  stats: Record<AchStat, number>;
  done: AchKey[];
  /** conquista cujo título o capitão usa (null = nenhum) */
  title: AchKey | null;
}
export const NO_ACH: AchState = { stats: { criaturas: 0, piratas: 0, chefoes: 0, almirantes: 0, fortes: 0, expedicoes: 0 }, done: [], title: null };
export const cloneAch = (a: AchState): AchState => ({ stats: { ...a.stats }, done: [...a.done], title: a.title });
export function normalizeAch(raw: unknown): AchState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const st = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>;
  const out = cloneAch(NO_ACH);
  for (const k of ACH_STATS) out.stats[k] = Math.max(0, Math.floor(Number(st[k]) || 0));
  out.done = [...new Set(Array.isArray(r.done) ? r.done.filter(isAchKey) : [])];
  out.title = isAchKey(r.title) && out.done.includes(r.title) && achDef(r.title).title ? r.title : null;
  return out;
}
/** Título que aparece no navio (vazio = nenhum). */
export const titleOf = (a: AchState) => (a.title ? achDef(a.title).title ?? '' : '');
