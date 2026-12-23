// Oficina: conveses do navio (6 partes com 3 encaixes cada, encaixe e peça até o
// nível 8), gemas (encaixadas no navio e no mascote, fundidas 3 em 1) e mascotes.
// Tudo vale para qualquer navio da frota.
import type { Bonus, BonusKey } from './progression.ts';

// ---------- conveses ----------
export type DeckKey = 'gavea' | 'proa' | 'popa' | 'altar' | 'artilharia' | 'tripulacao';
export const DECK_KEYS: DeckKey[] = ['gavea', 'proa', 'popa', 'altar', 'artilharia', 'tripulacao'];
export const DECKS: Record<DeckKey, { name: string; icon: string; desc: string }> = {
  gavea: { name: 'Gávea', icon: '🔭', desc: 'O cesto do mastro: mira, pólvora e reparo.' },
  proa: { name: 'Castelo de proa', icon: '⚓', desc: 'A frente do navio: recarga, casco e velocidade.' },
  popa: { name: 'Castelo de popa', icon: '🧭', desc: 'O leme e o paiol: manobra, arpão e lastro.' },
  altar: { name: 'Altar dos amuletos', icon: '🔮', desc: 'Amuletos e mandingas: Couraça, esquiva e proteção.' },
  artilharia: { name: 'Convés de artilharia', icon: '💥', desc: 'As baterias: dano, mira e arpão.' },
  tripulacao: { name: 'Convés da tripulação', icon: '👥', desc: 'A marujada: abordagem, ouro e experiência.' },
};
export const DECK = {
  slots: 3,
  max: 8,
  /** encaixe: ir do nível n ao n+1 (o nível 1 abre o encaixe) */
  slotGold: [15000, 30000, 50000, 80000, 120000, 180000, 260000, 360000],
  slotCrystals: [0, 1, 2, 3, 5, 7, 9, 12],
  /** nível do capitão para o encaixe chegar ao nível n+1 */
  slotLevel: (n: number) => (n ? n * 5 : 1),
  /** peça nova (nível 1) e subir a peça do nível n ao n+1 */
  pieceGold: 25000,
  pieceUpGold: [0, 12000, 24000, 40000, 65000, 95000, 140000, 200000],
  pieceUpCrystals: [0, 1, 1, 2, 3, 4, 6, 8],
} as const;

export type PieceKey =
  | 'astrolabio' | 'polvora_fina' | 'carpintaria' | 'luneta'
  | 'carregador' | 'casco_duplo' | 'bolina' | 'espigao'
  | 'cadaste' | 'timao_fino' | 'paiol' | 'lastro'
  | 'amuleto' | 'miragem' | 'talisma' | 'defumador'
  | 'fogo_grego' | 'mira_dupla' | 'arpoeiro' | 'estopim'
  | 'veterano' | 'guarda_livros' | 'timoneiro' | 'turno_noite';
export interface PieceDef { name: string; deck: DeckKey; stat: BonusKey; per: number }
export const PIECES: Record<PieceKey, PieceDef> = {
  astrolabio: { name: 'Astrolábio', deck: 'gavea', stat: 'acc', per: 0.004 },
  polvora_fina: { name: 'Pólvora fina', deck: 'gavea', stat: 'dmg', per: 0.01 },
  carpintaria: { name: 'Mestre carpinteiro', deck: 'gavea', stat: 'repair', per: 0.03 },
  luneta: { name: 'Luneta de latão', deck: 'gavea', stat: 'crit', per: 0.004 },
  carregador: { name: 'Carregador de balas', deck: 'proa', stat: 'cooldown', per: 0.006 },
  casco_duplo: { name: 'Casco duplo', deck: 'proa', stat: 'hp', per: 0.015 },
  bolina: { name: 'Bolina', deck: 'proa', stat: 'speed', per: 0.01 },
  espigao: { name: 'Espigão de proa', deck: 'proa', stat: 'dr', per: 0.003 },
  cadaste: { name: 'Cadaste', deck: 'popa', stat: 'speed', per: 0.008 },
  timao_fino: { name: 'Timão fino', deck: 'popa', stat: 'dodge', per: 0.003 },
  paiol: { name: 'Paiol de arpões', deck: 'popa', stat: 'harpoon', per: 0.02 },
  lastro: { name: 'Lastro de chumbo', deck: 'popa', stat: 'hp', per: 0.01 },
  amuleto: { name: 'Amuleto de conchas', deck: 'altar', stat: 'ward', per: 0.02 },
  miragem: { name: 'Miragem', deck: 'altar', stat: 'dodge', per: 0.003 },
  talisma: { name: 'Talismã de coral', deck: 'altar', stat: 'dr', per: 0.003 },
  defumador: { name: 'Defumador', deck: 'altar', stat: 'repair', per: 0.02 },
  fogo_grego: { name: 'Fogo grego', deck: 'artilharia', stat: 'dmg', per: 0.012 },
  mira_dupla: { name: 'Mira dupla', deck: 'artilharia', stat: 'acc', per: 0.004 },
  arpoeiro: { name: 'Arpoeiro-mor', deck: 'artilharia', stat: 'harpoon', per: 0.025 },
  estopim: { name: 'Estopim curto', deck: 'artilharia', stat: 'crit', per: 0.004 },
  veterano: { name: 'Veterano de abordagem', deck: 'tripulacao', stat: 'board', per: 0.01 },
  guarda_livros: { name: 'Guarda-livros', deck: 'tripulacao', stat: 'gold', per: 0.015 },
  timoneiro: { name: 'Timoneiro de elite', deck: 'tripulacao', stat: 'speed', per: 0.006 },
  turno_noite: { name: 'Turno da noite', deck: 'tripulacao', stat: 'xp', per: 0.012 },
};
export const PIECE_KEYS = Object.keys(PIECES) as PieceKey[];
export const isPieceKey = (k: unknown): k is PieceKey => typeof k === 'string' && Object.hasOwn(PIECES, k);
export const isDeckKey = (k: unknown): k is DeckKey => typeof k === 'string' && Object.hasOwn(DECKS, k);
export const piecesOf = (d: DeckKey) => PIECE_KEYS.filter((k) => PIECES[k].deck === d);

export const slotUpCost = (cur: number) => cur >= DECK.max ? null : { gold: DECK.slotGold[cur]!, crystals: DECK.slotCrystals[cur]!, level: DECK.slotLevel(cur) };
export const pieceUpCost = (cur: number) => cur < 1 || cur >= DECK.max ? null : { gold: DECK.pieceUpGold[cur]!, crystals: DECK.pieceUpCrystals[cur]! };

// ---------- gemas ----------
export type GemKey = 'rubi' | 'topazio' | 'esmeralda' | 'granada' | 'ametista' | 'agua_marinha';
export const GEMS: Record<GemKey, { name: string; color: string; stat: BonusKey; per: number }> = {
  rubi: { name: 'Rubi', color: '#e0445a', stat: 'dmg', per: 0.01 },
  topazio: { name: 'Topázio', color: '#f0b43c', stat: 'crit', per: 0.004 },
  esmeralda: { name: 'Esmeralda', color: '#3cc47a', stat: 'acc', per: 0.004 },
  granada: { name: 'Granada', color: '#9b2d3a', stat: 'hp', per: 0.02 },
  ametista: { name: 'Ametista', color: '#a070e0', stat: 'dodge', per: 0.003 },
  agua_marinha: { name: 'Água-marinha', color: '#58c8e0', stat: 'speed', per: 0.01 },
};
export const GEM_KEYS = Object.keys(GEMS) as GemKey[];
export const isGemKey = (k: unknown): k is GemKey => typeof k === 'string' && Object.hasOwn(GEMS, k);
export const GEM = {
  maxLevel: 6,
  /** força de cada nível (vezes o `per` da gema) */
  mul: [0, 1, 2, 3.5, 5.5, 8, 11],
  /** fundir 3 gemas iguais do nível n dá uma do nível n+1 */
  fuse: 3,
  /** fundir para passar deste nível pede capitão do nível `highPlayer` (Teste de Ascensão) */
  highLevel: 3, highPlayer: 15,
  fuseGold: (n: number) => 4000 * n * n,
  /** encaixes: em cada design do navio e no mascote */
  shipSlots: 5,
  petSlots: 2,
  /** gema de nível 1 no joalheiro */
  pearls: 300,
  /** chance de uma criatura soltar uma gema de nível 1 (piratas um pouco mais) */
  creature: (power: number) => Math.min(0.06, 0.01 + power * 0.001),
  pirate: 0.05,
  /** chefões e almirantes: uma gema de nível 1 ou 2 para cada um que ganhou parte */
  boss: true,
  maxBag: 99,
} as const;
/** Gema com nível: "rubi:2". */
export type GemId = `${GemKey}:${number}`;
export const gemId = (k: GemKey, lvl: number) => `${k}:${lvl}` as GemId;
export function parseGem(id: unknown): { k: GemKey; lvl: number } | null {
  if (typeof id !== 'string') return null;
  const [k, l] = id.split(':'), lvl = Number(l);
  return isGemKey(k) && Number.isInteger(lvl) && lvl >= 1 && lvl <= GEM.maxLevel ? { k, lvl } : null;
}
export const gemName = (id: GemId) => { const g = parseGem(id)!; return `${GEMS[g.k].name} ${g.lvl}`; };

// ---------- mascotes ----------
export type PetKey = 'papagaio' | 'macaco' | 'gato' | 'tartaruga';
export const PETS: Record<PetKey, { name: string; icon: string; desc: string; bonus: Partial<Bonus>; pearls: number; level: number }> = {
  papagaio: { name: 'Papagaio falador', icon: '🦜', desc: 'Repete tudo o que ouve no convés: o capitão aprende mais.', bonus: { xp: 0.03 }, pearls: 2000, level: 5 },
  macaco: { name: 'Macaco gatuno', icon: '🐒', desc: 'Some no porão do inimigo e volta com alguma coisa.', bonus: { loot: 0.04 }, pearls: 2500, level: 5 },
  gato: { name: 'Gato do porão', icon: '🐈', desc: 'Guarda a carga dos ratos: as caçadas rendem mais ouro.', bonus: { gold: 0.03 }, pearls: 2500, level: 5 },
  tartaruga: { name: 'Tartaruga anciã', icon: '🐢', desc: 'Dá sorte ao casco que a carrega.', bonus: { hp: 0.03 }, pearls: 3000, level: 15 },
};
export const PET_KEYS = Object.keys(PETS) as PetKey[];
export const isPetKey = (k: unknown): k is PetKey => typeof k === 'string' && Object.hasOwn(PETS, k);

// ---------- estado ----------
export interface Workshop {
  /** nível de cada encaixe (0 = fechado) */
  slots: Record<DeckKey, number[]>;
  /** peças compradas e o nível delas */
  pieces: Partial<Record<PieceKey, number>>;
  /** peça em cada encaixe */
  fit: Record<DeckKey, (PieceKey | null)[]>;
  /** gemas guardadas (fora dos encaixes) */
  bag: Partial<Record<GemId, number>>;
  /** gemas do design em uso */
  ship: (GemId | null)[];
  pet: (GemId | null)[];
  pets: PetKey[];
  /** mascote a bordo */
  on: PetKey | null;
}
const deckRec = <T>(f: () => T) => Object.fromEntries(DECK_KEYS.map((d) => [d, f()])) as Record<DeckKey, T>;
export const newWorkshop = (): Workshop => ({
  slots: deckRec(() => Array.from({ length: DECK.slots }, () => 0)),
  pieces: {}, fit: deckRec(() => Array.from({ length: DECK.slots }, () => null)),
  bag: {}, ship: Array.from({ length: GEM.shipSlots }, () => null), pet: Array.from({ length: GEM.petSlots }, () => null),
  pets: [], on: null,
});
export const cloneWorkshop = (w: Workshop): Workshop => ({
  slots: Object.fromEntries(DECK_KEYS.map((d) => [d, [...w.slots[d]]])) as Record<DeckKey, number[]>,
  pieces: { ...w.pieces }, fit: Object.fromEntries(DECK_KEYS.map((d) => [d, [...w.fit[d]]])) as Record<DeckKey, (PieceKey | null)[]>,
  bag: { ...w.bag }, ship: [...w.ship], pet: [...w.pet], pets: [...w.pets], on: w.on,
});
const lvl = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
export function normalizeWorkshop(raw: unknown): Workshop {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>, w = newWorkshop();
  for (const d of DECK_KEYS) for (let i = 0; i < DECK.slots; i++) w.slots[d][i] = lvl(r.slots?.[d]?.[i], DECK.max);
  for (const k of PIECE_KEYS) { const l = lvl(r.pieces?.[k], DECK.max); if (l) w.pieces[k] = l; }
  const used = new Set<PieceKey>();
  for (const d of DECK_KEYS) for (let i = 0; i < DECK.slots; i++) {
    const k = r.fit?.[d]?.[i];
    if (isPieceKey(k) && PIECES[k].deck === d && w.pieces[k] && w.slots[d][i]! > 0 && !used.has(k)) { w.fit[d][i] = k; used.add(k); }
  }
  for (const [id, n] of Object.entries(r.bag ?? {})) { const g = parseGem(id), c = lvl(n, GEM.maxBag); if (g && c) w.bag[gemId(g.k, g.lvl)] = c; }
  for (let i = 0; i < GEM.shipSlots; i++) { const g = parseGem(r.ship?.[i]); w.ship[i] = g ? gemId(g.k, g.lvl) : null; }
  for (let i = 0; i < GEM.petSlots; i++) { const g = parseGem(r.pet?.[i]); w.pet[i] = g ? gemId(g.k, g.lvl) : null; }
  w.pets = [...new Set(Array.isArray(r.pets) ? r.pets.filter(isPetKey) : [])];
  w.on = isPetKey(r.on) && w.pets.includes(r.on) ? r.on : null;
  return w;
}

/** Nível que vale de uma peça encaixada: não passa do nível do encaixe. */
export const pieceEffective = (w: Workshop, d: DeckKey, i: number) => { const k = w.fit[d][i]; return k ? Math.min(w.pieces[k] ?? 0, w.slots[d][i] ?? 0) : 0; };
const gemValue = (id: GemId | null) => { const g = id ? parseGem(id) : null; return g ? { stat: GEMS[g.k].stat, v: GEMS[g.k].per * GEM.mul[g.lvl]! } : null; };

/** Bônus da oficina: peças dos conveses, gemas do navio e, com mascote a bordo, o dele e as gemas dele. */
export function workshopBonus(w: Workshop): Partial<Bonus> {
  const b: Partial<Bonus> = {};
  const add = (k: BonusKey, v: number) => { b[k] = (b[k] ?? 0) + v; };
  for (const d of DECK_KEYS) for (let i = 0; i < DECK.slots; i++) {
    const k = w.fit[d][i], l = pieceEffective(w, d, i);
    if (k && l) add(PIECES[k].stat, PIECES[k].per * l);
  }
  for (const id of w.ship) { const g = gemValue(id); if (g) add(g.stat, g.v); }
  if (w.on) {
    for (const [k, v] of Object.entries(PETS[w.on].bonus) as [BonusKey, number][]) add(k, v);
    for (const id of w.pet) { const g = gemValue(id); if (g) add(g.stat, g.v); }
  }
  return b;
}
