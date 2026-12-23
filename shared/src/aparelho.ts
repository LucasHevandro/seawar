// Aparelho do navio: figura de proa, velas e núcleo. Um encaixe de cada por navio; a peça é única,
// sobe do nível 1 ao 5 e serve a toda a frota.
import { SHIP_KEYS, type ShipModelKey } from './constants.ts';
import type { Price } from './precos.ts';
import type { Bonus, BonusKey } from './progression.ts';

export type RigSlot = 'proa' | 'velas' | 'nucleo';
export const RIG_SLOTS: Record<RigSlot, string> = { proa: 'Figura de proa', velas: 'Velas', nucleo: 'Núcleo' };
export const RIG_SLOT_KEYS = Object.keys(RIG_SLOTS) as RigSlot[];
export const isRigSlot = (k: unknown): k is RigSlot => typeof k === 'string' && Object.hasOwn(RIG_SLOTS, k);

export type RigKey = 'leao' | 'serpente' | 'fortuna' | 'corso' | 'tempestade' | 'gavea' | 'brasa' | 'mare' | 'ferro';
type Steps = readonly [number, number, number, number, number];
export interface RigDef { name: string; desc: string; icon: string; slot: RigSlot; /** valor em cada nível, do 1 ao 5 */ stats: Partial<Record<BonusKey, Steps>> }
/** Cresce por igual até `max` no nível 5. */
const even = (max: number) => [1, 2, 3, 4, 5].map((n) => +(max * n / 5).toFixed(4)) as unknown as Steps;
export const RIGS: Record<RigKey, RigDef> = {
  leao:       { name: 'Leão de bronze',      icon: '🦁', slot: 'proa', desc: 'Ruge na frente da salva: os artilheiros atiram com mais vontade.', stats: { dmg: even(0.06) } },
  serpente:   { name: 'Serpente talhada',    icon: '🐍', slot: 'proa', desc: 'Olha as feras nos olhos: feita para quem caça com arpão.', stats: { harpoon: even(0.25) } },
  fortuna:    { name: 'Dama da Fortuna',     icon: '🧜', slot: 'proa', desc: 'Traz sorte a quem volta com o porão cheio.', stats: { gold: even(0.15), pearls: even(0.15) } },
  corso:      { name: 'Pano de corso',       icon: '⛵', slot: 'velas', desc: 'Corte largo que apanha qualquer brisa.', stats: { knots: even(10) } },
  tempestade: { name: 'Pano de tempestade',  icon: '🌪', slot: 'velas', desc: 'Velas curtas para guinar de repente e sair da linha de tiro.', stats: { dodge: even(0.04) } },
  gavea:      { name: 'Gávea de vigia',      icon: '🔭', slot: 'velas', desc: 'Um vigia no alto do mastro corrige a mira de toda a bateria.', stats: { acc: even(0.04) } },
  brasa:      { name: 'Núcleo de brasa',     icon: '🔥', slot: 'nucleo', desc: 'Um braseiro que nunca apaga: o tiro certeiro machuca mais.', stats: { critDmg: even(0.2) } },
  mare:       { name: 'Núcleo de maré',      icon: '💧', slot: 'nucleo', desc: 'Água presa em vidro antigo, que engrossa a Couraça.', stats: { shield: [1400, 3400, 7000, 12400, 20000] } },
  ferro:      { name: 'Núcleo de ferro',     icon: '⚙', slot: 'nucleo', desc: 'Uma quilha de ferro no fundo do porão, que segura o casco inteiro.', stats: { hull: [1700, 4100, 8400, 14900, 24000] } },
};
export const RIG_KEYS = Object.keys(RIGS) as RigKey[];
export const isRigKey = (k: unknown): k is RigKey => typeof k === 'string' && Object.hasOwn(RIGS, k);
export const RIG_MAX_LEVEL = 5;
/** Preço e nível do capitão para levar a peça a cada nível (o primeiro é a compra). */
export const RIG_STEPS: readonly { level: number; price: Price }[] = [
  { level: 10, price: { pearls: 2000 } }, { level: 15, price: { pearls: 8000 } }, { level: 20, price: { pearls: 25_000 } },
  { level: 30, price: { dobrao: 200 } }, { level: 38, price: { dobrao: 600 } },
];
/** O próximo passo de quem tem a peça no nível `lvl` (0 = não tem); null no máximo. */
export const rigNext = (lvl: number) => RIG_STEPS[lvl] ?? null;
/** O que a peça dá neste nível. */
export const rigStats = (k: RigKey, lvl: number): Partial<Bonus> => Object.fromEntries((Object.entries(RIGS[k].stats) as [BonusKey, Steps][]).map(([s, v]) => [s, v[Math.max(1, Math.min(RIG_MAX_LEVEL, lvl)) - 1]!]));

// ---------- estado ----------
export type RigFit = Partial<Record<RigSlot, RigKey>>;
export interface RigState {
  /** nível de cada peça comprada */
  own: Partial<Record<RigKey, number>>;
  /** a peça de cada encaixe, por navio */
  fit: Partial<Record<ShipModelKey, RigFit>>;
}
export const newRig = (): RigState => ({ own: {}, fit: {} });
export const cloneRig = (r: RigState): RigState => ({ own: { ...r.own }, fit: Object.fromEntries(Object.entries(r.fit).map(([k, v]) => [k, { ...v }])) });
/** Só peças que existem, compradas e no encaixe certo. */
export function fitRig(r: RigState, want: unknown): RigFit {
  const src = (want && typeof want === 'object' ? want : {}) as Record<string, unknown>, out: RigFit = {};
  for (const s of RIG_SLOT_KEYS) { const k = src[s]; if (isRigKey(k) && RIGS[k].slot === s && r.own[k]) out[s] = k; }
  return out;
}
/** A melhor peça comprada para o encaixe (a de nível mais alto). */
export const bestRig = (r: RigState, slot: RigSlot): RigKey | undefined => RIG_KEYS.filter((k) => RIGS[k].slot === slot && r.own[k]).sort((a, b) => r.own[b]! - r.own[a]!)[0];
export function normalizeRig(raw: unknown): RigState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { own?: Record<string, unknown> | null; fit?: Record<string, unknown> | null }, out = newRig();
  for (const k of RIG_KEYS) { const n = Math.max(0, Math.min(RIG_MAX_LEVEL, Math.floor(Number(o.own?.[k]) || 0))); if (n) out.own[k] = n; }
  for (const ship of SHIP_KEYS) { const f = fitRig(out, o.fit?.[ship]); if (Object.keys(f).length) out.fit[ship] = f; }
  return out;
}
/** Soma das três peças do navio. */
export function rigBonus(r: RigState, ship: ShipModelKey): Partial<Bonus> {
  const b: Partial<Bonus> = {};
  for (const k of Object.values(r.fit[ship] ?? {})) for (const [s, v] of Object.entries(rigStats(k, r.own[k] ?? 1)) as [BonusKey, number][]) b[s] = (b[s] ?? 0) + v;
  return b;
}
