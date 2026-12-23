// Diário de conquistas: metas permanentes da carreira e de cada mar. Cada uma paga pérolas uma vez e dá um
// bônus pequeno para sempre; algumas liberam um título, que aparece junto do nome do navio.
import { masteryTotal, normalizeMastery, type MasteryRanks } from './maestria.ts';
import type { MapKey } from './maps.ts';
import { isMonsterKey, type MonsterKey } from './monsters.ts';
import { bonusText, type Bonus, type BonusKey } from './progression.ts';

/** Contadores guardados (nível e PvP vêm do próprio capitão). */
export type AchStat = 'criaturas' | 'piratas' | 'chefoes' | 'almirantes' | 'fortes' | 'expedicoes';
export const ACH_STATS: AchStat[] = ['criaturas', 'piratas', 'chefoes', 'almirantes', 'fortes', 'expedicoes'];
/** Tudo o que uma conquista pode medir (`mar`: criaturas e navios da lista `of`; `elite`: Nível de Elite; `mestre`: graus de maestria somados). */
export type AchMeasure = AchStat | 'pvp' | 'nivel' | 'elite' | 'mar' | 'mestre';

export interface AchDef { name: string; desc: string; icon: string; measure: AchMeasure; goal: number; pearls: number; title?: string;
  /** o que se ganha para sempre: atributos, slots de canhão e de extensão */
  bonus?: Partial<Bonus>; gun?: number; ext?: number;
  /** meta de um mar: qual, e o que precisa afundar */
  sea?: MapKey; of?: MonsterKey[];
  /** só conta a partir deste nível */
  level?: number }

const feras = (sea: MapKey, name: string, icon: string, of: MonsterKey[], goal: number, pearls: number, bonus: Partial<Bonus>, what: string): AchDef =>
  ({ name, desc: `Afunde ${goal} ${what}.`, icon, measure: 'mar', goal, pearls, bonus, sea, of });
const almirante = (sea: MapKey, name: string, of: MonsterKey, who: string, pearls: number, title: string, gain: Pick<AchDef, 'gun' | 'ext' | 'bonus'>): AchDef =>
  ({ name, desc: `Ajude a derrubar ${who} 5 vezes.`, icon: '⚑', measure: 'mar', goal: 5, pearls, title, sea, of: [of], ...gain });

export const ACHIEVEMENTS = {
  criaturas_1: { name: 'Primeiras presas', desc: 'Afunde 50 criaturas marinhas.', icon: '🐍', measure: 'criaturas', goal: 50, pearls: 200 },
  criaturas_2: { name: 'Caçador de serpes', desc: 'Afunde 500 criaturas marinhas.', icon: '🐍', measure: 'criaturas', goal: 500, pearls: 600, title: 'Caçador de Serpes' },
  criaturas_3: { name: 'Terror dos abismos', desc: 'Afunde 3.000 criaturas marinhas.', icon: '🐉', measure: 'criaturas', goal: 3000, pearls: 1500, title: 'Terror dos Abismos', bonus: { xp: 0.02 } },
  criaturas_4: { name: 'Dente do milésimo', desc: 'Afunde 1.000 criaturas marinhas.', icon: '🦷', measure: 'criaturas', goal: 1000, pearls: 800, bonus: { dmg: 0.02 } },
  piratas_1: { name: 'Bandeira arriada', desc: 'Afunde ou tome 25 navios piratas.', icon: '☠', measure: 'piratas', goal: 25, pearls: 300 },
  piratas_2: { name: 'Flagelo dos piratas', desc: 'Afunde ou tome 250 navios piratas.', icon: '☠', measure: 'piratas', goal: 250, pearls: 1000, title: 'Flagelo dos Piratas' },
  piratas_3: { name: 'Casco pirata', desc: 'Afunde ou tome 400 navios piratas.', icon: '🏴', measure: 'piratas', goal: 400, pearls: 1200, bonus: { hp: 0.03 } },
  chefoes_1: { name: 'Gigante abatido', desc: 'Ajude a afundar um chefão (Leviatã, Kraken).', icon: '🐋', measure: 'chefoes', goal: 1, pearls: 300 },
  chefoes_2: { name: 'Matador de gigantes', desc: 'Ajude a afundar 10 chefões.', icon: '🐋', measure: 'chefoes', goal: 10, pearls: 1000, title: 'Matador de Gigantes' },
  chefoes_3: { name: 'Coroa de gigantes', desc: 'Ajude a afundar 25 chefões.', icon: '👑', measure: 'chefoes', goal: 25, pearls: 1500, bonus: { loot: 0.05 } },
  almirantes_1: { name: 'Nau capitânia', desc: 'Ajude a afundar um almirante pirata.', icon: '⚑', measure: 'almirantes', goal: 1, pearls: 400 },
  almirantes_2: { name: 'Caçador de almirantes', desc: 'Ajude a afundar 10 almirantes piratas.', icon: '⚑', measure: 'almirantes', goal: 10, pearls: 1200, title: 'Caçador de Almirantes' },
  almirantes_3: { name: 'Estandarte capturado', desc: 'Ajude a afundar 25 almirantes piratas.', icon: '🚩', measure: 'almirantes', goal: 25, pearls: 2000, bonus: { acc: 0.02 } },
  fortes_1: { name: 'Bandeira no forte', desc: 'Ajude seu clã a tomar um forte.', icon: '🏰', measure: 'fortes', goal: 1, pearls: 500, title: 'Conquistador' },
  fortes_2: { name: 'Senhor dos fortes', desc: 'Ajude seu clã a tomar 10 fortes.', icon: '🏰', measure: 'fortes', goal: 10, pearls: 1500, title: 'Senhor dos Fortes' },
  fortes_3: { name: 'Chave da fortaleza', desc: 'Ajude seu clã a tomar 25 fortes.', icon: '🗝️', measure: 'fortes', goal: 25, pearls: 2500, bonus: { dr: 0.02 } },
  expedicoes_1: { name: 'Baú aberto', desc: 'Vença uma expedição num mapa bônus.', icon: '🗺️', measure: 'expedicoes', goal: 1, pearls: 200 },
  expedicoes_2: { name: 'Desbravador', desc: 'Vença 20 expedições em mapas bônus.', icon: '🗺️', measure: 'expedicoes', goal: 20, pearls: 1000, title: 'Desbravador' },
  expedicoes_3: { name: 'Mapa dourado', desc: 'Vença 50 expedições em mapas bônus.', icon: '🗺️', measure: 'expedicoes', goal: 50, pearls: 2000, bonus: { gold: 0.05 } },
  pvp_1: { name: 'Primeiro duelo', desc: 'Afunde 10 capitães (com recompensa).', icon: '⚔', measure: 'pvp', goal: 10, pearls: 300 },
  pvp_2: { name: 'Lobo do mar', desc: 'Afunde 100 capitães (com recompensa).', icon: '⚔', measure: 'pvp', goal: 100, pearls: 1200, title: 'Lobo do Mar' },
  pvp_3: { name: 'Lâmina dos duelos', desc: 'Afunde 250 capitães (com recompensa).', icon: '🗡️', measure: 'pvp', goal: 250, pearls: 2500, bonus: { crit: 0.02 } },
  nivel_1: { name: 'Marinheiro', desc: 'Chegue ao nível 5.', icon: '⚓', measure: 'nivel', goal: 5, pearls: 200 },
  nivel_2: { name: 'Veterano', desc: 'Chegue ao nível 20.', icon: '⚓', measure: 'nivel', goal: 20, pearls: 800, title: 'Veterano' },
  nivel_3: { name: 'Lenda dos mares', desc: 'Chegue ao nível 30.', icon: '👑', measure: 'nivel', goal: 30, pearls: 2000, title: 'Lenda dos Mares' },
  nivel_4: { name: 'Soberano dos Sete Mares', desc: 'Chegue ao nível 40.', icon: '🌑', measure: 'nivel', goal: 40, pearls: 4000, title: 'Soberano dos Sete Mares', bonus: { xp: 0.05 } },
  elite_1: { name: 'Pólvora contada', desc: 'Chegue ao Nível de Elite 5.', icon: '✴', measure: 'elite', goal: 5, pearls: 3000, bonus: { elite: 300 }, level: 35 },
  elite_2: { name: 'Mão de ferro', desc: 'Chegue ao Nível de Elite 10.', icon: '✴', measure: 'elite', goal: 10, pearls: 6000, gun: 2, level: 35 },
  elite_3: { name: 'Elite dos mares', desc: 'Chegue ao Nível de Elite 20.', icon: '✴', measure: 'elite', goal: 20, pearls: 15_000, ext: 2, title: 'Elite dos Mares', level: 35 },
  // diário de cada mar
  farol_1: feras('principal', 'Águas da costa', '🐍', ['serpe', 'abissal'], 150, 500, { hull: 1000 }, 'criaturas do Mar do Farol'),
  farol_2: { name: 'Recife limpo', desc: 'Afunde ou tome 100 Corsários do Recife.', icon: '☠', measure: 'mar', goal: 100, pearls: 800, gun: 2, sea: 'principal', of: ['corsario'] },
  farol_3: { name: 'O velho do Farol', desc: 'Ajude a afundar o Leviatã Ancestral 3 vezes.', icon: '🐋', measure: 'mar', goal: 3, pearls: 1500, title: 'Domador do Leviatã', bonus: { dr: 0.01 }, sea: 'principal', of: ['leviata'] },
  mestre_1: { name: 'Além das Cinzas', desc: 'Some 10 graus de maestria nos mares finais.', icon: '🧭', measure: 'mestre', goal: 10, pearls: 10_000, bonus: { hull: 2500 }, level: 40 },
  mestre_2: { name: 'Sem mar estranho', desc: 'Some 25 graus de maestria nos mares finais.', icon: '🧭', measure: 'mestre', goal: 25, pearls: 25_000, bonus: { shield: 2500 }, title: 'Navegador do Além', level: 40 },
  mestre_3: { name: 'Os quatro cantos', desc: 'Alcance o grau 10 de maestria nos quatro mares finais.', icon: '🧭', measure: 'mestre', goal: 40, pearls: 60_000, bonus: { dmg: 0.01 }, title: 'Mestre dos Mares', level: 40 },
  brumas_1: feras('brumas', 'Através da névoa', '🐍', ['neblina', 'brasa'], 200, 800, { shield: 1000 }, 'criaturas do Mar das Brumas'),
  brumas_2: { name: 'Fim dos saques', desc: 'Afunde ou tome 100 Saqueadores Rubros.', icon: '☠', measure: 'mar', goal: 100, pearls: 1000, bonus: { acc: 0.01 }, sea: 'brumas', of: ['saqueador'] },
  brumas_3: almirante('brumas', 'Penas do Corvo', 'alm_farol', 'o Almirante Corvo-Negro', 2000, 'Quebra-Névoa', { ext: 1 }),
  correntes_1: feras('correntes', 'Contra a corrente', '🐍', ['enguia', 'recifal', 'hidra'], 250, 1200, { hull: 1500 }, 'criaturas do Mar das Correntes'),
  correntes_2: { name: 'Prêmio pela cabeça', desc: 'Afunde ou tome 120 Bucaneiros das Correntes ou Caçadores de Recompensas.', icon: '☠', measure: 'mar', goal: 120, pearls: 1500, bonus: { dmg: 0.01 }, sea: 'correntes', of: ['bucaneiro', 'cacador'] },
  correntes_3: almirante('correntes', 'Maré virada', 'alm_correntes', 'o Almirante das Marés', 3000, 'Senhor das Correntes', { gun: 2 }),
  tormenta_1: feras('tormenta', 'Dentro do raio', '🐍', ['trovao', 'devoradora', 'colosso'], 250, 1800, { shield: 1500 }, 'criaturas do Mar da Tormenta'),
  tormenta_2: { name: 'Fogo apagado', desc: 'Afunde ou tome 120 Incendiários da Tormenta.', icon: '☠', measure: 'mar', goal: 120, pearls: 2200, bonus: { crit: 0.01 }, sea: 'tormenta', of: ['incendiario'] },
  tormenta_3: almirante('tormenta', 'Depois da tempestade', 'alm_tormenta', 'o Almirante Tempestade', 4500, 'Olho da Tormenta', { ext: 1 }),
  cinzas_1: feras('cinzas', 'Sob a chuva de cinza', '🐍', ['cinzenta', 'vulcanica', 'tita'], 300, 2500, { hull: 2500 }, 'criaturas do Mar das Cinzas'),
  cinzas_2: { name: 'De volta ao fundo', desc: 'Afunde ou tome 120 Corsários Afogados.', icon: '☠', measure: 'mar', goal: 120, pearls: 3000, bonus: { dr: 0.01 }, sea: 'cinzas', of: ['naufrago'] },
  cinzas_3: almirante('cinzas', 'Brasa fria', 'alm_cinzas', 'o Almirante Brasa-Viva', 6000, 'Coroa de Brasa', { gun: 2 }),
  sargaco_1: feras('sargaco', 'Entre as algas', '🐍', ['medusa', 'couracada'], 300, 3000, { repair: 0.05 }, 'criaturas do Mar do Sargaço'),
  sargaco_2: { name: 'Algas vermelhas', desc: 'Afunde ou tome 80 Corsários das Algas.', icon: '☠', measure: 'mar', goal: 80, pearls: 3500, bonus: { dodge: 0.01 }, sea: 'sargaco', of: ['corsario_algas'] },
  degelo_1: feras('degelo', 'Rota do gelo', '🐍', ['orca', 'narval'], 300, 3000, { hull: 2500 }, 'criaturas do Mar do Degelo'),
  degelo_2: { name: 'Arpões partidos', desc: 'Afunde ou tome 80 Baleeiros Renegados.', icon: '☠', measure: 'mar', goal: 80, pearls: 3500, bonus: { dodge: 0.01 }, sea: 'degelo', of: ['baleeiro'] },
  miragens_1: feras('miragens', 'Nada é o que parece', '🐍', ['miragem', 'escaravelho', 'espirito'], 300, 4000, { shield: 2500 }, 'criaturas do Mar das Miragens'),
  miragens_2: almirante('miragens', 'Sol posto', 'alm_miragens', 'o Almirante Sol-Poente', 8000, 'Senhor das Miragens', { ext: 1 }),
  eclipse_1: feras('eclipse', 'No escuro', '🐍', ['sombra', 'leviata_eclipse'], 300, 5000, { critDmg: 0.02 }, 'criaturas do Mar do Eclipse'),
  eclipse_2: almirante('eclipse', 'Meia-noite em ponto', 'alm_eclipse', 'o Almirante Meia-Noite', 10_000, 'Luz do Eclipse', { gun: 2 }),
} satisfies Record<string, AchDef>;
export type AchKey = keyof typeof ACHIEVEMENTS;
export const ACH_KEYS = Object.keys(ACHIEVEMENTS) as AchKey[];
export const isAchKey = (k: unknown): k is AchKey => typeof k === 'string' && Object.hasOwn(ACHIEVEMENTS, k);
/** Mares do diário, na ordem em que se abrem, e as metas de cada um. */
export const ACH_SEAS = [...new Set(ACH_KEYS.flatMap((k) => (ACHIEVEMENTS[k] as AchDef).sea ?? []))];
export const achDef = (k: AchKey): AchDef => ACHIEVEMENTS[k];

export interface AchState {
  stats: Record<AchStat, number>;
  done: AchKey[];
  /** afundados de cada tipo, para as metas dos mares */
  by: Partial<Record<MonsterKey, number>>;
  /** conquista cujo título o capitão usa (null = nenhum) */
  title: AchKey | null;
  /** graus de maestria já pagos (veja maestria.ts) */
  mae?: MasteryRanks;
}
export const NO_ACH: AchState = { stats: { criaturas: 0, piratas: 0, chefoes: 0, almirantes: 0, fortes: 0, expedicoes: 0 }, done: [], by: {}, title: null };
export const cloneAch = (a: AchState): AchState => ({ stats: { ...a.stats }, done: [...a.done], by: { ...a.by }, title: a.title, ...(a.mae ? { mae: { ...a.mae } } : {}) });
/** Quanto o capitão já fez desta meta. */
export function achValue(k: AchKey, a: AchState, me: { pvp: number; level: number; elite: number }) {
  const { measure: m, of } = achDef(k);
  return m === 'mar' ? of!.reduce((n, t) => n + (a.by[t] ?? 0), 0) : m === 'pvp' ? me.pvp : m === 'nivel' ? me.level : m === 'elite' ? me.elite : m === 'mestre' ? masteryTotal(a.mae) : a.stats[m];
}
/** O que a conquista dá para sempre, por extenso (vazio = só as pérolas). */
export const achGain = (d: Pick<AchDef, 'bonus' | 'gun' | 'ext'>) => [
  ...(Object.entries(d.bonus ?? {}) as [BonusKey, number][]).map(([k, v]) => bonusText(k, v)),
  ...(d.gun ? [`+${d.gun} slots de canhão`] : []), ...(d.ext ? [`+${d.ext} slot${d.ext === 1 ? '' : 's'} de extensão`] : []),
].join(', ');
/** Atributos e slots das conquistas feitas. */
export function achBonus(done: readonly AchKey[]): Partial<Bonus> {
  const out: Partial<Bonus> = {};
  for (const k of done) for (const [s, v] of Object.entries(achDef(k).bonus ?? {}) as [BonusKey, number][]) out[s] = (out[s] ?? 0) + v;
  return out;
}
export const achSlots = (done: readonly AchKey[]) => done.reduce((n, k) => ({ gun: n.gun + (achDef(k).gun ?? 0), ext: n.ext + (achDef(k).ext ?? 0) }), { gun: 0, ext: 0 });
export function normalizeAch(raw: unknown): AchState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const st = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>;
  const out = cloneAch(NO_ACH);
  for (const k of ACH_STATS) out.stats[k] = Math.max(0, Math.floor(Number(st[k]) || 0));
  const by = (r.by && typeof r.by === 'object' ? r.by : {}) as Record<string, unknown>;
  for (const k of Object.keys(by)) { const n = Math.max(0, Math.floor(Number(by[k]) || 0)); if (n && isMonsterKey(k)) out.by[k] = n; }
  const mae = normalizeMastery(r.mae);
  if (mae) out.mae = mae;
  out.done = [...new Set(Array.isArray(r.done) ? r.done.filter(isAchKey) : [])];
  out.title = isAchKey(r.title) && out.done.includes(r.title) && achDef(r.title).title ? r.title : null;
  return out;
}
/** Título que aparece no navio (vazio = nenhum). */
export const titleOf = (a: AchState) => (a.title ? achDef(a.title).title ?? '' : '');
