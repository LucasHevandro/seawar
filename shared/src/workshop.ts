// Oficina: gemas (encaixadas no design por tipo, fundidas 3 em 1) e mascotes, que são só companhia.
// Tudo vale para qualquer navio da frota.
import type { Price } from './precos.ts';
import type { Bonus, BonusKey } from './progression.ts';

// ---------- gemas ----------
export type GemKey = 'rubi' | 'topazio' | 'esmeralda' | 'ametista' | 'agua_marinha' | 'granada' | 'opala';
export type GemSlot = 'ataque' | 'defesa' | 'especial';
export const GEM_SLOTS: Record<GemSlot, string> = { ataque: 'Ataque', defesa: 'Defesa', especial: 'Especial' };
/** `per`: quanto cada nível da gema soma (o nível 10 vale dez vezes o 1). */
export const GEMS: Record<GemKey, { name: string; color: string; slot: GemSlot; stat: BonusKey; per: number }> = {
  rubi: { name: 'Rubi', color: '#e0445a', slot: 'ataque', stat: 'dmg', per: 0.025 },
  esmeralda: { name: 'Esmeralda', color: '#3cc47a', slot: 'ataque', stat: 'acc', per: 0.02 },
  topazio: { name: 'Topázio', color: '#f0b43c', slot: 'ataque', stat: 'critDmg', per: 0.03 },
  agua_marinha: { name: 'Água-marinha', color: '#58c8e0', slot: 'defesa', stat: 'dr', per: 0.022 },
  ametista: { name: 'Ametista', color: '#a070e0', slot: 'defesa', stat: 'dodge', per: 0.018 },
  granada: { name: 'Granada', color: '#9b2d3a', slot: 'especial', stat: 'hull', per: 5000 },
  opala: { name: 'Opala', color: '#dfe6f2', slot: 'especial', stat: 'shield', per: 4000 },
};
export const GEM_KEYS = Object.keys(GEMS) as GemKey[];
export const isGemKey = (k: unknown): k is GemKey => typeof k === 'string' && Object.hasOwn(GEMS, k);
export const GEM = {
  maxLevel: 10,
  /** fundir 3 gemas iguais do nível n dá uma do nível n+1 */
  fuse: 3,
  /** fundir para passar deste nível pede capitão do nível `highPlayer` (Teste de Ascensão) */
  highLevel: 3, highPlayer: 15,
  /** encaixes de cada design do navio, cada um com o seu tipo */
  slots: ['ataque', 'ataque', 'defesa', 'defesa', 'especial'] as readonly GemSlot[],
  /** gema de nível 1 no joalheiro, e quantas vão de uma vez */
  pearls: 300, packs: [1, 9, 27] as readonly number[],
  /** chance de uma criatura soltar uma gema (piratas um pouco mais) */
  creature: (power: number) => Math.min(0.06, 0.01 + power * 0.001),
  pirate: 0.05,
  /** nível da gema que o inimigo solta: 1, 2 da Tormenta em diante e 3 das Cinzas em diante */
  drop: (power: number) => (power >= 30 ? 3 : power >= 20 ? 2 : 1),
  /** chefões e almirantes dão uma a cada um que ganhou parte; às vezes, um nível acima */
  bossUp: 0.3,
  maxBag: 999,
} as const;
/** Preço de fundir três gemas do nível `from` numa do nível seguinte: ouro até o 4, pérolas do 5 ao 7, dobrões do 8 ao 10. */
export const gemFusePrice = (from: number): Price => { const n = from + 1; return n <= 4 ? { gold: 1500 * n } : n <= 7 ? { pearls: 400 * n } : { dobrao: 45 * n }; };
/** Gema com nível: "rubi:2". */
export type GemId = `${GemKey}:${number}`;
export const gemId = (k: GemKey, lvl: number) => `${k}:${lvl}` as GemId;
export function parseGem(id: unknown): { k: GemKey; lvl: number } | null {
  if (typeof id !== 'string') return null;
  const [k, l] = id.split(':'), lvl = Number(l);
  return isGemKey(k) && Number.isInteger(lvl) && lvl >= 1 && lvl <= GEM.maxLevel ? { k, lvl } : null;
}
/** O que a gema soma ao navio. */
export const gemStat = (id: GemId): { stat: BonusKey; v: number } => { const g = parseGem(id)!; return { stat: GEMS[g.k].stat, v: +(GEMS[g.k].per * g.lvl).toFixed(4) }; };
/** Primeiro encaixe livre que aceita esta gema (-1 = nenhum). */
export const gemFreeSlot = (list: readonly (GemId | null)[], id: GemId) => { const slot = GEMS[parseGem(id)!.k].slot; return GEM.slots.findIndex((t, i) => t === slot && !list[i]); };
/** Encaixes de um design vindos do banco: gema estragada ou de outro tipo não fica. */
export const normalizeGems = (raw: unknown): (GemId | null)[] => GEM.slots.map((t, i) => { const g = parseGem(Array.isArray(raw) ? raw[i] : null); return g && GEMS[g.k].slot === t ? gemId(g.k, g.lvl) : null; });
export const gemName = (id: GemId) => { const g = parseGem(id)!; return `${GEMS[g.k].name} ${g.lvl}`; };

// ---------- mascotes ----------
export type PetKey = 'papagaio' | 'macaco' | 'gato' | 'tartaruga';
export const PETS: Record<PetKey, { name: string; icon: string; desc: string; pearls: number; level: number }> = {
  papagaio: { name: 'Papagaio falador', icon: '🦜', desc: 'Repete tudo o que ouve no convés, na pior hora.', pearls: 2000, level: 5 },
  macaco: { name: 'Macaco gatuno', icon: '🐒', desc: 'Some no porão e volta com o chapéu de alguém.', pearls: 2500, level: 5 },
  gato: { name: 'Gato do porão', icon: '🐈', desc: 'Guarda a carga dos ratos e dorme em cima dos mapas.', pearls: 2500, level: 5 },
  tartaruga: { name: 'Tartaruga anciã', icon: '🐢', desc: 'Já viu mais marés do que qualquer capitão.', pearls: 3000, level: 15 },
};
export const PET_KEYS = Object.keys(PETS) as PetKey[];
export const isPetKey = (k: unknown): k is PetKey => typeof k === 'string' && Object.hasOwn(PETS, k);

// ---------- estado ----------
export interface Workshop {
  /** gemas guardadas (fora dos encaixes) */
  bag: Partial<Record<GemId, number>>;
  /** gemas do design em uso, na ordem de `GEM.slots` */
  ship: (GemId | null)[];
  pets: PetKey[];
  /** mascote a bordo */
  on: PetKey | null;
}
export const newWorkshop = (): Workshop => ({ bag: {}, ship: GEM.slots.map(() => null), pets: [], on: null });
export const cloneWorkshop = (w: Workshop): Workshop => ({ bag: { ...w.bag }, ship: [...w.ship], pets: [...w.pets], on: w.on });
const lvl = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
export function normalizeWorkshop(raw: unknown): Workshop {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>, w = newWorkshop();
  for (const [id, n] of Object.entries(r.bag ?? {})) { const g = parseGem(id), c = lvl(n, GEM.maxBag); if (g && c) w.bag[gemId(g.k, g.lvl)] = c; }
  w.ship = normalizeGems(r.ship);
  w.pets = [...new Set(Array.isArray(r.pets) ? r.pets.filter(isPetKey) : [])];
  w.on = isPetKey(r.on) && w.pets.includes(r.on) ? r.on : null;
  return w;
}

/** Soma das gemas do design em uso. */
export function gemBonus(w: Pick<Workshop, 'ship'>): Partial<Bonus> {
  const b: Partial<Bonus> = {};
  for (const id of w.ship) if (id) { const g = gemStat(id); b[g.stat] = (b[g.stat] ?? 0) + g.v; }
  return b;
}
