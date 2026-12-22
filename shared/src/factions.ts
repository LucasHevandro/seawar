// Elementos e facções. A partir do Mar das Cinzas as criaturas têm um elemento:
// a munição do elemento oposto fere mais, a do mesmo elemento fere menos.
// Cada facção caça as criaturas do elemento oposto ao seu e paga em reputação.

export type ElementKey = 'fogo' | 'gelo' | 'raio' | 'terra';
export interface ElementDef { name: string; icon: string; color: string; opposite: ElementKey }
export const ELEMENTS: Record<ElementKey, ElementDef> = {
  fogo: { name: 'Fogo', icon: '🔥', color: '#ff7a2e', opposite: 'gelo' },
  gelo: { name: 'Gelo', icon: '❄️', color: '#8fd8ff', opposite: 'fogo' },
  raio: { name: 'Raio', icon: '⚡', color: '#ffe45a', opposite: 'terra' },
  terra: { name: 'Terra', icon: '⛰️', color: '#b8905a', opposite: 'raio' },
};
export const ELEMENT_KEYS = Object.keys(ELEMENTS) as ElementKey[];
export const isElementKey = (k: unknown): k is ElementKey => typeof k === 'string' && Object.hasOwn(ELEMENTS, k);

/** Multiplicadores de dano da munição elemental contra o elemento do alvo. */
export const ELEMENT_MUL = { strong: 1.6, same: 0.6 } as const;
/** Quanto a munição `ammo` multiplica o dano num alvo do elemento `target` (sem elemento: 1). */
export function elementMul(ammo: ElementKey | undefined, target: ElementKey | undefined): number {
  if (!ammo || !target) return 1;
  if (ELEMENTS[target].opposite === ammo) return ELEMENT_MUL.strong;
  return ammo === target ? ELEMENT_MUL.same : 1;
}

// ---------- facções ----------
export type FactionKey = 'fornalha' | 'geada' | 'relampago' | 'pedra';
export interface FactionDef { name: string; element: ElementKey; desc: string }
export const FACTIONS: Record<FactionKey, FactionDef> = {
  fornalha: { name: 'Ordem da Fornalha', element: 'fogo', desc: 'Ferreiros do Eclipse que derretem as criaturas de gelo.' },
  geada: { name: 'Vigília da Geada', element: 'gelo', desc: 'Guardam as rotas quentes e apagam as feras de fogo.' },
  relampago: { name: 'Coro do Relâmpago', element: 'raio', desc: 'Navegadores das nuvens de cinza; quebram as feras de pedra.' },
  pedra: { name: 'Pacto da Pedra Funda', element: 'terra', desc: 'Mineiros do fundo do mar; aterram as feras de raio.' },
};
export const FACTION_KEYS = Object.keys(FACTIONS) as FactionKey[];
export const isFactionKey = (k: unknown): k is FactionKey => typeof k === 'string' && Object.hasOwn(FACTIONS, k);
/** A facção que paga reputação por afundar uma criatura deste elemento. */
export const factionHunting = (e: ElementKey): FactionKey =>
  FACTION_KEYS.find((k) => FACTIONS[k].element === ELEMENTS[e].opposite)!;

export type Rep = Partial<Record<FactionKey, number>>;
export const REP = {
  /** pontos para cada patamar: Neutro, Conhecido, Aliado, Honrado, Exaltado */
  tiers: [0, 300, 1200, 4000, 10000] as const,
  names: ['Neutro', 'Conhecido', 'Aliado', 'Honrado', 'Exaltado'] as const,
  /** moeda regional a mais nas presas da facção, por patamar */
  coin: [0, 0.1, 0.25, 0.5, 1] as const,
  /** patamar que libera os contratos da facção */
  contracts: 2,
  /** patamar que dá dano a mais nas presas da facção, e quanto */
  dmgTier: 3, dmg: 0.05,
  max: 50000,
  /** reputação por criatura afundada */
  perKill: (power: number) => Math.max(1, Math.round(power / 4)),
} as const;
export function repTier(points: number): number {
  let t = 0;
  REP.tiers.forEach((need, i) => { if (points >= need) t = i; });
  return t;
}
/** Reputação vinda do banco: só facções conhecidas e números válidos. */
export function normalizeRep(raw: unknown): Rep {
  const out: Rep = {};
  if (raw && typeof raw === 'object') for (const k of FACTION_KEYS) {
    const v = Math.floor(Number((raw as Record<string, unknown>)[k]) || 0);
    if (v > 0) out[k] = Math.min(REP.max, v);
  }
  return out;
}
