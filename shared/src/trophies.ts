// Sala de Troféus, Liga de Capitães (expedições) e designs de navio.
import type { AchStat } from './achievements.ts';
import type { Bonus } from './progression.ts';
import type { StockKey } from './constants.ts';
import type { CoinKey } from './regions.ts';
import type { BonusMapKey } from './bonus.ts';
import { GEM, gemId, parseGem, type GemId, type Workshop } from './workshop.ts';
import { isAvatarKey, type AvatarKey } from './perfil.ts';

// ---------- troféus ----------
/** Marcos de longo prazo. Liberado, o troféu vai para uma estante e dá o bônus enquanto estiver lá. */
export type TrophyKey = 'presa_mil' | 'casco_pirata' | 'coroa_chefoes' | 'estandarte_almirante' | 'mapa_dourado' | 'chave_forte' | 'lamina_duelo' | 'astrolabio';
export type TrophyMeasure = AchStat | 'pvp' | 'nivel';
export interface TrophyDef { name: string; icon: string; desc: string; measure: TrophyMeasure; goal: number; bonus: Partial<Bonus> }
export const TROPHIES: Record<TrophyKey, TrophyDef> = {
  presa_mil: { name: 'Dente do Milésimo', icon: '🦷', desc: 'Afunde 1.000 criaturas.', measure: 'criaturas', goal: 1000, bonus: { dmg: 0.02 } },
  casco_pirata: { name: 'Casco Pirata', icon: '🏴', desc: 'Afunde ou tome 400 navios piratas.', measure: 'piratas', goal: 400, bonus: { hp: 0.03 } },
  coroa_chefoes: { name: 'Coroa de Gigantes', icon: '👑', desc: 'Ajude a afundar 25 chefões.', measure: 'chefoes', goal: 25, bonus: { loot: 0.05 } },
  estandarte_almirante: { name: 'Estandarte Capturado', icon: '🚩', desc: 'Ajude a afundar 25 almirantes.', measure: 'almirantes', goal: 25, bonus: { acc: 0.02 } },
  mapa_dourado: { name: 'Mapa Dourado', icon: '🗺️', desc: 'Vença 50 expedições em mapas bônus.', measure: 'expedicoes', goal: 50, bonus: { gold: 0.05 } },
  chave_forte: { name: 'Chave da Fortaleza', icon: '🗝️', desc: 'Ajude seu clã a tomar 25 fortes.', measure: 'fortes', goal: 25, bonus: { dr: 0.02 } },
  lamina_duelo: { name: 'Lâmina dos Duelos', icon: '🗡️', desc: 'Afunde 250 capitães (com recompensa).', measure: 'pvp', goal: 250, bonus: { crit: 0.02 } },
  astrolabio: { name: 'Astrolábio de Ouro', icon: '🧭', desc: 'Chegue ao nível 40.', measure: 'nivel', goal: 40, bonus: { xp: 0.05 } },
};
export const TROPHY_KEYS = Object.keys(TROPHIES) as TrophyKey[];
export const isTrophyKey = (k: unknown): k is TrophyKey => typeof k === 'string' && Object.hasOwn(TROPHIES, k);
/** Estantes: 3 de início, mais uma no nível 35 e outra no 40. */
export const shelvesFor = (level: number) => 3 + (level >= 35 ? 1 : 0) + (level >= 40 ? 1 : 0);
export interface TrophyProgress { stats: Record<AchStat, number>; pvp: number; level: number }
export const trophyValue = (k: TrophyKey, p: TrophyProgress) => { const m = TROPHIES[k].measure; return m === 'pvp' ? p.pvp : m === 'nivel' ? p.level : p.stats[m]; };
export const trophyUnlocked = (k: TrophyKey, p: TrophyProgress) => trophyValue(k, p) >= TROPHIES[k].goal;
/** Bônus dos troféus que estão nas estantes. */
export function trophyBonus(shelf: readonly TrophyKey[]): Partial<Bonus> {
  const out: Partial<Bonus> = {};
  for (const k of shelf) for (const [s, v] of Object.entries(TROPHIES[k].bonus) as [keyof Bonus, number][]) out[s] = (out[s] ?? 0) + v;
  return out;
}
export const normalizeShelf = (raw: unknown): TrophyKey[] => Array.isArray(raw) ? [...new Set(raw.filter(isTrophyKey))].slice(0, shelvesFor(99)) : [];

// ---------- Liga de Capitães ----------
export type CaptainKey = 'iara' | 'bento' | 'zuma' | 'otavio';
export interface CaptainDef { name: string; icon: string; desc: string; level: number; gold?: number; pearls?: number; perk: 'loot' | 'gold' | 'time' | 'pearls' }
export const CAPTAINS: Record<CaptainKey, CaptainDef> = {
  iara: { name: 'Iara Rastreadora', icon: '🧭', desc: 'Acha o que ninguém acha: 30% a mais de itens e moedas.', level: 5, gold: 200000, perk: 'loot' },
  bento: { name: 'Bento Casco-Duro', icon: '⚓', desc: 'Negocia em cada mar: 30% a mais de ouro.', level: 15, gold: 400000, perk: 'gold' },
  zuma: { name: 'Zuma Vela-Leve', icon: '⛵', desc: 'Pega todo vento: expedições 25% mais curtas.', level: 20, pearls: 1500, perk: 'time' },
  otavio: { name: 'Otávio das Cartas', icon: '📜', desc: 'Conhece as rotas das pérolas: 200 pérolas a mais por viagem.', level: 30, pearls: 2500, perk: 'pearls' },
};
export const CAPTAIN_KEYS = Object.keys(CAPTAINS) as CaptainKey[];
export const isCaptainKey = (k: unknown): k is CaptainKey => typeof k === 'string' && Object.hasOwn(CAPTAINS, k);

export type ExpeditionKey = 'costa' | 'recifes' | 'cinzas' | 'eclipse';
export interface ExpeditionDef {
  name: string; icon: string; hours: number;
  /** nível do capitão do jogador e do capitão contratado */
  level: number; capLevel: number;
  gold: [number, number]; pearls?: [number, number]; crystals?: [number, number];
  coin?: { key: CoinKey; n: [number, number] };
  items?: { item: StockKey; min: number; max: number }[];
  piece?: { map: BonusMapKey; chance: number };
  gem?: number;
  /** experiência do capitão contratado */
  xp: number;
}
export const EXPEDITIONS: Record<ExpeditionKey, ExpeditionDef> = {
  costa: { name: 'Rota da Costa', icon: '🏝️', hours: 1, level: 1, capLevel: 1, gold: [20000, 40000], items: [{ item: 'kit', min: 1, max: 2 }], xp: 10 },
  recifes: { name: 'Recifes Distantes', icon: '🪸', hours: 4, level: 15, capLevel: 2, gold: [60000, 90000], pearls: [100, 300], crystals: [2, 4], xp: 30,
    piece: { map: 'naufragios', chance: 0.4 } },
  cinzas: { name: 'Travessia das Cinzas', icon: '🌋', hours: 8, level: 30, capLevel: 4, gold: [100000, 150000], pearls: [200, 400], coin: { key: 'obsidiana', n: [15, 25] }, xp: 60,
    piece: { map: 'fenda', chance: 0.5 } },
  eclipse: { name: 'Rota do Eclipse', icon: '🌑', hours: 12, level: 40, capLevel: 7, gold: [200000, 300000], pearls: [400, 700], coin: { key: 'estilha', n: [15, 25] }, gem: 0.5, xp: 100 },
};
export const EXPEDITION_KEYS = Object.keys(EXPEDITIONS) as ExpeditionKey[];
export const isExpeditionKey = (k: unknown): k is ExpeditionKey => typeof k === 'string' && Object.hasOwn(EXPEDITIONS, k);
export const CREW = {
  maxLevel: 10,
  /** experiência por nível do capitão contratado */
  xpPerLevel: 100,
  /** recompensa a mais por nível acima do 1 */
  perLevel: 0.05,
} as const;
export interface CrewMember { lvl: number; xp: number; trip?: { exp: ExpeditionKey; end: number } }
export type CrewState = Partial<Record<CaptainKey, CrewMember>>;
/** Horas da expedição com este capitão. */
export const tripHours = (cap: CaptainKey, exp: ExpeditionKey) => EXPEDITIONS[exp].hours * (CAPTAINS[cap].perk === 'time' ? 0.75 : 1);
export function normalizeCrew(raw: unknown): CrewState {
  const out: CrewState = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of CAPTAIN_KEYS) {
    const m = (raw as Record<string, unknown>)[k] as Partial<CrewMember> | undefined;
    if (!m || typeof m !== 'object') continue;
    const lvl = Math.max(1, Math.min(CREW.maxLevel, Math.floor(Number(m.lvl) || 1)));
    const xp = Math.max(0, Math.min(CREW.xpPerLevel - 1, Math.floor(Number(m.xp) || 0)));
    const t = m.trip && isExpeditionKey(m.trip.exp) && Number.isFinite(Number(m.trip.end)) ? { exp: m.trip.exp, end: Number(m.trip.end) } : undefined;
    out[k] = { lvl, xp, ...(t ? { trip: t } : {}) };
  }
  return out;
}
export const cloneCrew = (c: CrewState): CrewState => Object.fromEntries(Object.entries(c).map(([k, m]) => [k, { ...m!, ...(m!.trip ? { trip: { ...m!.trip } } : {}) }])) as CrewState;

// ---------- designs de navio ----------
export type DesignKey = 'motim' | 'abismo' | 'festa' | 'liga' | 'brasa' | 'capitania'
  | 'lanternas_geladas' | 'vela_solar' | 'bandeirolas' | 'casco_afogado' | 'espuma_mares';
export interface DesignDef { name: string; desc: string; from: string; tint: string; filter: string; glow: string }
export const DESIGNS: Record<DesignKey, DesignDef> = {
  motim: { name: 'Velame do Motim', desc: 'Velas negras com costuras de ouro.', from: 'Rei das Marés Negras (Baía do Motim)', tint: '#1c1408', filter: 'saturate(0.7) contrast(1.2) sepia(0.35)', glow: '#ffcf5a' },
  abismo: { name: 'Escamas do Abismo', desc: 'Casco que brilha como o fundo do mar.', from: 'baú da Garganta Abissal', tint: '#1a3a7a', filter: 'hue-rotate(170deg) saturate(1.4)', glow: '#5ab4ff' },
  festa: { name: 'Lanternas de Festa', desc: 'Lanternas coloridas penduradas no cordame.', from: 'Barraca do Festival', tint: '#d0408a', filter: 'saturate(1.5) brightness(1.08)', glow: '#ff8ad0' },
  liga: { name: 'Estandarte da Liga', desc: 'As cores azul e ouro do Salão da Liga.', from: 'Salão da Liga', tint: '#1f5aa8', filter: 'hue-rotate(190deg) saturate(1.2)', glow: '#ffd36a' },
  brasa: { name: 'Casco de Brasa', desc: 'Madeira curada na lava da Fenda.', from: 'baú da Fenda Vulcânica', tint: '#8a2a0a', filter: 'sepia(0.5) saturate(1.8) hue-rotate(-15deg)', glow: '#ff7a2e' },
  lanternas_geladas: { name: 'Lanternas Geladas', desc: 'Casco branco com lanternas azuis.', from: 'Festival das Lanternas Geladas', tint: '#d8ecff', filter: 'saturate(0.4) brightness(1.25) hue-rotate(180deg)', glow: '#9ad4ff' },
  vela_solar: { name: 'Vela Solar', desc: 'Velas douradas que brilham ao sol.', from: 'Regata do Sol', tint: '#ffcf3a', filter: 'sepia(0.6) saturate(2) brightness(1.1)', glow: '#ffe066' },
  bandeirolas: { name: 'Bandeirolas', desc: 'Cordame cheio de bandeirolas de festa.', from: 'Aniversário do Farol', tint: '#e0306a', filter: 'saturate(1.7) hue-rotate(-20deg)', glow: '#ff9a3a' },
  casco_afogado: { name: 'Casco Afogado', desc: 'Madeira verde de quem voltou do fundo.', from: 'Noite das Brumas Mortas', tint: '#2a5a3a', filter: 'hue-rotate(80deg) saturate(0.8) brightness(0.85)', glow: '#7aff9a' },
  espuma_mares: { name: 'Espuma das Marés', desc: 'Casco verde-água com espuma prateada.', from: 'Caldeirão das Marés', tint: '#3ad0c0', filter: 'hue-rotate(140deg) saturate(1.3) brightness(1.1)', glow: '#bff6ee' },
  capitania: { name: 'Bandeira Capitânia', desc: 'O vermelho e preto dos almirantes piratas.', from: 'almirantes piratas', tint: '#7a1010', filter: 'contrast(1.25) saturate(1.3) brightness(0.9)', glow: '#ff4a4a' },
};
export const DESIGN_KEYS = Object.keys(DESIGNS) as DesignKey[];
export const isDesignKey = (k: unknown): k is DesignKey => typeof k === 'string' && Object.hasOwn(DESIGNS, k);
/** Chance de cada fonte soltar o design dela. */
export const DESIGN_DROP = { motim: 0.25, abismo: 0.3, brasa: 0.15, capitania: 0.05 } as const;
/** Navio sem design: as velas na cor do capitão. */
export const PLAIN = 'padrao';
export interface DesignState {
  owned: DesignKey[]; on: DesignKey | null;
  /** retrato do capitão */
  av?: AvatarKey;
  fav?: DesignKey[];
  /** gemas presas em cada design fora de uso (as do design em uso ficam em `Workshop.ship`) */
  gems?: Partial<Record<DesignKey | typeof PLAIN, (GemId | null)[]>>;
}
export const cloneDesigns = (d: DesignState): DesignState => ({
  owned: [...d.owned], on: d.on, ...(d.av ? { av: d.av } : {}), ...(d.fav ? { fav: [...d.fav] } : {}), ...(d.gems ? { gems: structuredClone(d.gems) } : {}),
});
export function normalizeDesigns(raw: unknown): DesignState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const owned = Array.isArray(o.owned) ? [...new Set(o.owned.filter(isDesignKey))] : [];
  const out: DesignState = { owned, on: isDesignKey(o.on) && owned.includes(o.on) ? o.on : null };
  if (isAvatarKey(o.av)) out.av = o.av;
  if (Array.isArray(o.fav)) out.fav = owned.filter((k) => (o.fav as unknown[]).includes(k));
  const src = (o.gems && typeof o.gems === 'object' ? o.gems : {}) as Record<string, unknown>;
  for (const k of [PLAIN, ...DESIGN_KEYS] as const) {
    if (k === (out.on ?? PLAIN) || !Array.isArray(src[k])) continue;
    const list = Array.from({ length: GEM.shipSlots }, (_, i) => { const g = parseGem((src[k] as unknown[])[i]); return g ? gemId(g.k, g.lvl) : null; });
    if (list.some(Boolean)) (out.gems ??= {})[k] = list;
  }
  return out;
}
/** Troca o design em uso. Cada design tem as próprias gemas: as do antigo ficam presas nele. */
export function swapDesign(d: DesignState, w: Workshop, to: DesignKey | null) {
  if (d.on === to) return;
  const gems = { ...d.gems }, old = d.on ?? PLAIN, now = to ?? PLAIN;
  if (w.ship.some(Boolean)) gems[old] = w.ship; else delete gems[old];
  w.ship = Array.from({ length: GEM.shipSlots }, (_, i) => gems[now]?.[i] ?? null);
  delete gems[now];
  if (Object.keys(gems).length) d.gems = gems; else delete d.gems;
  d.on = to;
}
