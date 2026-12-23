// Equipamento: níveis de canhão (0 a 6), extensões encaixadas no navio e cristais
// (que também forjam pontos de habilidade extras).
import { MAX_LEVEL, SHIP_KEYS, WEAPONS, WEAPON_KEYS, isWeaponKey, type ShipModelKey, type WeaponKey } from './constants.ts';
import type { Bonus, BonusKey } from './progression.ts';

// ---------- cristais ----------
export const MAX_CRYSTALS = 9999;
export const CRYSTAL = {
  /** chance de uma criatura comum soltar 1 cristal (sobe com o nível dela) */
  creature: (power: number) => Math.min(0.25, 0.03 + power * 0.006),
  /** chance de um pirata comum soltar 1 cristal (dobra na abordagem) */
  pirate: 0.15,
  /** chefões, almirantes e o Kraken: cristais para cada um que ganhou parte */
  boss: [2, 5] as [number, number],
  /** baú das Brumas */
  brumas: 3,
} as const;

// ---------- níveis de canhão ----------
export const WEAPON_UP = {
  max: 6,
  /** preço para ir do nível n ao n+1 (ouro × peso da arma, e cristais) */
  gold: [400, 900, 1800, 3200, 5500, 8500],
  crystals: [1, 2, 3, 5, 7, 10],
  /** nível do capitão: o da arma, mais um a cada `perLevel` níveis de canhão */
  perLevel: 2,
  /** bônus por nível */
  per: { dmg: 0.05, acc: 0.01, crit: 0.01, cooldown: 0.02 } satisfies Partial<Bonus>,
} as const;
/** Armas mais fortes custam mais para subir. */
export const WEAPON_TIER: Record<WeaponKey, number> = { bronze: 1, longo: 1.4, morteiro: 1.8, sentinela: 4, estandarte: 5, cometa: 7 };
export const weaponUpCost = (k: WeaponKey, cur: number) => cur >= WEAPON_UP.max ? null : {
  gold: Math.round(WEAPON_UP.gold[cur]! * WEAPON_TIER[k] / 10) * 10,
  crystals: WEAPON_UP.crystals[cur]!,
  level: Math.min(MAX_LEVEL, WEAPONS[k].level + Math.floor(cur / WEAPON_UP.perLevel)),
};

// ---------- extensões ----------
export type ExtKey = 'vela_latina' | 'vela_estai' | 'viga_carvalho' | 'viga_ferro' | 'escudo_proa' | 'corrente_ancora' | 'costado_liso' | 'oficina_bordo';
export interface ExtDef {
  name: string; desc: string; icon: string;
  bonus: Partial<Bonus>;
  gold: number; crystals: number;
  /** nível do capitão para comprar */
  level: number;
}
export const EXTENSIONS: Record<ExtKey, ExtDef> = {
  vela_latina:     { name: 'Vela latina',        icon: '⛵', desc: 'Vela triangular extra: pega vento de través.', bonus: { speed: 0.05 }, gold: 900, crystals: 0, level: 1 },
  vela_estai:      { name: 'Velas de estai',     icon: '🪁', desc: 'Jogo de velas entre os mastros.', bonus: { speed: 0.08 }, gold: 2600, crystals: 3, level: 3 },
  viga_carvalho:   { name: 'Vigas de carvalho',  icon: '🪵', desc: 'Cavername reforçado.', bonus: { hp: 0.06 }, gold: 900, crystals: 0, level: 1 },
  viga_ferro:      { name: 'Vigas de ferro',     icon: '🔩', desc: 'Cavername de ferro batido.', bonus: { hp: 0.1 }, gold: 2600, crystals: 3, level: 3 },
  escudo_proa:     { name: 'Escudo de proa',     icon: '🛡️', desc: 'Chapas que seguram o primeiro impacto.', bonus: { ward: 0.1 }, gold: 1200, crystals: 0, level: 1 },
  corrente_ancora: { name: 'Correntes de costado', icon: '⛓️', desc: 'Correntes penduradas no costado amortecem as balas.', bonus: { dr: 0.03 }, gold: 1800, crystals: 1, level: 2 },
  costado_liso:    { name: 'Costado liso',       icon: '💨', desc: 'Casco raspado e encerado: mais difícil de acertar.', bonus: { dodge: 0.02 }, gold: 2000, crystals: 2, level: 2 },
  oficina_bordo:   { name: 'Oficina de bordo',   icon: '🧰', desc: 'Carpinteiros e madeira sobressalente.', bonus: { repair: 0.3 }, gold: 800, crystals: 0, level: 1 },
};
export const EXT_KEYS = Object.keys(EXTENSIONS) as ExtKey[];
export const isExtKey = (k: unknown): k is ExtKey => typeof k === 'string' && Object.hasOwn(EXTENSIONS, k);
/** Encaixes de extensão de cada navio. */
export const EXT_SLOTS: Record<ShipModelKey, number> = { sloop: 2, escuna: 2, bergantim: 3, fragata: 4, galeao: 5 };
export const MAX_EXT = 9;

// ---------- forja de pontos ----------
/** Pontos de habilidade forjados com cristais: até `max`, cada um mais caro. */
export const FORGE = { max: 10, base: 3, step: 2 } as const;
export const forgeCost = (forged: number) => (forged >= FORGE.max ? null : FORGE.base + FORGE.step * forged);

// ---------- estado ----------
export interface GearState {
  /** nível de cada arma (ausente = 0) */
  wl: Partial<Record<WeaponKey, number>>;
  /** extensões possuídas e encaixadas em cada navio */
  ext: { /** encaixes extras comprados (valem em todos os navios) */ x?: number; owned: Partial<Record<ExtKey, number>>; fit: Partial<Record<ShipModelKey, (ExtKey | null)[]>> };
  /** pontos de habilidade forjados */
  forged: number;
}
export const NO_GEAR: GearState = { wl: {}, ext: { owned: {}, fit: {} }, forged: 0 };
export const cloneGear = (g: GearState): GearState => ({
  wl: { ...g.wl }, forged: g.forged,
  ext: { ...(g.ext.x ? { x: g.ext.x } : {}), owned: { ...g.ext.owned }, fit: Object.fromEntries(Object.entries(g.ext.fit).map(([k, v]) => [k, [...(v ?? [])]])) },
});

/** Quantas desta extensão estão encaixadas neste navio. Só um navio está no mar de cada vez, então a mesma peça serve a toda a frota. */
export const extFitted = (g: GearState, k: ExtKey, ship: ShipModelKey) => (g.ext.fit[ship] ?? []).filter((x) => x === k).length;
/** Encaixes extras de extensão que dá para comprar (preços em perfil.ts). */
const EXT_EXTRA_MAX = 3;

const int = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));

/** Equipamento vindo do banco: chaves conhecidas, níveis no limite, nunca mais encaixes que peças. */
export function normalizeGear(raw: unknown): GearState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const wl: GearState['wl'] = {};
  const srcWl = (o.wl && typeof o.wl === 'object' ? o.wl : {}) as Record<string, unknown>;
  for (const k of WEAPON_KEYS) { const n = int(srcWl[k], 0, WEAPON_UP.max); if (n) wl[k] = n; }
  const ext = (o.ext && typeof o.ext === 'object' ? o.ext : {}) as { owned?: unknown; fit?: unknown };
  const owned: GearState['ext']['owned'] = {};
  const srcOwned = (ext.owned && typeof ext.owned === 'object' ? ext.owned : {}) as Record<string, unknown>;
  for (const k of EXT_KEYS) { const n = int(srcOwned[k], 0, MAX_EXT); if (n) owned[k] = n; }
  const out: GearState = { wl, ext: { owned, fit: {} }, forged: int(o.forged, 0, FORGE.max) };
  const x = int((ext as { x?: unknown }).x, 0, EXT_EXTRA_MAX);
  if (x) out.ext.x = x;
  const fit = (ext.fit && typeof ext.fit === 'object' ? ext.fit : {}) as Record<string, unknown>;
  for (const ship of SHIP_KEYS) {
    const list = Array.isArray(fit[ship]) ? fit[ship] as unknown[] : [];
    const slots: (ExtKey | null)[] = [];
    for (let i = 0; i < EXT_SLOTS[ship] + x; i++) {
      const k = list[i];
      slots.push(isExtKey(k) && slots.filter((x) => x === k).length < (owned[k] ?? 0) ? k : null);
    }
    if (slots.some(Boolean)) out.ext.fit[ship] = slots;
  }
  return out;
}

/** Bônus do equipamento: nível da arma equipada + extensões do navio em uso. */
export function gearBonus(g: GearState, ship: ShipModelKey, weapon: WeaponKey): Partial<Bonus> {
  const b: Partial<Bonus> = {};
  const add = (k: BonusKey, v: number) => { b[k] = (b[k] ?? 0) + v; };
  const lvl = isWeaponKey(weapon) ? g.wl[weapon] ?? 0 : 0;
  if (lvl) for (const [k, v] of Object.entries(WEAPON_UP.per) as [BonusKey, number][]) add(k, v * lvl);
  for (const k of g.ext.fit[ship] ?? []) if (k) for (const [s, v] of Object.entries(EXTENSIONS[k].bonus) as [BonusKey, number][]) add(s, v);
  return b;
}
