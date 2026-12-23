// Equipamento: a bateria (canhoes.ts) e o nível dos canhões, as extensões do navio e o aparelho (aparelho.ts).
import { SHIP_KEYS, type ShipModelKey } from './constants.ts';
import { CANNON_KEYS, CANNON_MAX_LEVEL, cloneCannons, countCannons, fitCannons, newCannons, normalizeCannons, type CannonLevels, type CannonState } from './canhoes.ts';
import { cloneRig, newRig, normalizeRig, type RigState } from './aparelho.ts';
import { cloneCastle, normalizeCastle, type CastleState } from './castelos.ts';
import { normalizeCrewWant, type CrewWant } from './hunt.ts';
import type { Price } from './precos.ts';
import type { Bonus, BonusKey } from './progression.ts';

// ---------- extensões ----------
export type ExtKey = 'vigas' | 'reliquia' | 'velame' | 'lanternas' | 'arpoador';
type Step = [first: number, perLevel: number];
export interface ExtDef {
  name: string; desc: string; icon: string;
  /** valores inteiros: cada peça soma os seus */
  flat: Partial<Record<BonusKey, Step>>;
  /** percentuais: vale a média de todas as peças no navio */
  pct: Partial<Record<BonusKey, Step>>;
  /** preço da peça de nível 1; cada nível custa 1,8 vez o anterior */
  price: Price;
  /** nível do capitão para comprar */
  level: number;
}
/** Velocidade na escala do jogo: 380 da planilha são 170 aqui. */
const KNOT = 170 / 380;
export const EXTENSIONS: Record<ExtKey, ExtDef> = {
  vigas:     { name: 'Vigas de ferro',        icon: '🔩', desc: 'Cavername e placas de ferro batido: o navio que aguenta.', level: 5, price: { pearls: 500 },
    flat: { hull: [2000, 600] }, pct: { dr: [0.12, 0.03] } },
  reliquia:  { name: 'Relíquia das marés',    icon: '🔱', desc: 'Bronze antigo que alimenta a Couraça: bom para lutas longas.', level: 8, price: { pearls: 650 },
    flat: { hull: [500, 150], shield: [2200, 650] }, pct: { dr: [0.06, 0.015] } },
  velame:    { name: 'Velame de corso',       icon: '⛵', desc: 'Panos leves e muita manobra: difícil de acertar e de alcançar.', level: 8, price: { pearls: 700 },
    flat: { hull: [400, 100], shield: [400, 100], knots: [2 * KNOT, KNOT] }, pct: { dodge: [0.1, 0.025] } },
  lanternas: { name: 'Lanternas de batalha',  icon: '🏮', desc: 'Os artilheiros enxergam tudo, e o inimigo também: muito dano, menos defesa.', level: 20, price: { dobrao: 35 },
    flat: {}, pct: { dmg: [0.08, 0.02], critDmg: [0.1, 0.025], dr: [-0.05, 0] } },
  arpoador:  { name: 'Torre de arpoador',     icon: '🎯', desc: 'Sarilhos e apoio para o arpão: feita para caçar monstros.', level: 5, price: { pearls: 450 },
    flat: { hull: [800, 200], knots: [KNOT, 0] }, pct: { dr: [0.04, 0.01], harpoon: [0.2, 0.06] } },
};
export const EXT_KEYS = Object.keys(EXTENSIONS) as ExtKey[];
export const EXT_MAX_LEVEL = 5;
/** Peça de um tipo e nível: "vigas3". */
export type ExtId = `${ExtKey}${1 | 2 | 3 | 4 | 5}`;
export const extId = (k: ExtKey, lvl: number) => `${k}${lvl}` as ExtId;
/** Todas as peças, por tipo e nível. */
export const EXT_IDS: ExtId[] = EXT_KEYS.flatMap((k) => Array.from({ length: EXT_MAX_LEVEL }, (_, i) => extId(k, i + 1)));
const PARTS = new Map(EXT_IDS.map((id) => [id as string, { k: id.slice(0, -1) as ExtKey, lvl: Number(id.slice(-1)) }]));
export const parseExt = (id: unknown) => (typeof id === 'string' ? PARTS.get(id) ?? null : null);
export const isExtId = (id: unknown): id is ExtId => parseExt(id) !== null;
export const extName = (id: ExtId) => { const p = parseExt(id)!; return `${EXTENSIONS[p.k].name} nível ${p.lvl}`; };
const at = ([first, per]: Step, lvl: number) => +(first + per * (lvl - 1)).toFixed(4);
const steps = (o: Partial<Record<BonusKey, Step>>, lvl: number) => Object.fromEntries(Object.entries(o).map(([k, s]) => [k, at(s, lvl)])) as Partial<Bonus>;
/** O que a peça dá: o que soma e o que entra na média. */
export const extStats = (k: ExtKey, lvl: number) => ({ flat: steps(EXTENSIONS[k].flat, lvl), pct: steps(EXTENSIONS[k].pct, lvl) });
export const extPrice = (k: ExtKey, lvl: number): Price => Object.fromEntries(Object.entries(EXTENSIONS[k].price).map(([m, v]) => [m, Math.floor(+(v * 1.8 ** (lvl - 1)).toFixed(4))]));
/** Levar uma peça ao nível seguinte custa a diferença entre as duas. */
export const extUpPrice = (k: ExtKey, lvl: number): Price | null => (lvl >= EXT_MAX_LEVEL ? null
  : Object.fromEntries(Object.entries(extPrice(k, lvl + 1)).map(([m, v]) => [m, v - (extPrice(k, lvl) as Record<string, number>)[m]!])));

/** Encaixes de extensão de cada navio, fora os comprados e os do talento. */
export const EXT_SLOTS: Record<ShipModelKey, number> = { sloop: 5, escuna: 8, bergantim: 14, fragata: 22, galeao: 32 };
/** Teto de peças de cada tipo e nível. */
export const MAX_EXT = 200;
/** Encaixes extras: do 1º ao 35º em pérolas, do 36º ao 60º em dobrões. */
export const EXT_SLOTS_EXTRA = 60;
export const extSlotCost = (n: number): Price => (n <= 35 ? { pearls: Math.round(120 * 1.08 ** (n - 1) / 10) * 10 } : { dobrao: Math.round(20 * 1.085 ** (n - 36)) });

export type ExtCount = Partial<Record<ExtId, number>>;
export const countExt = (c: ExtCount | undefined) => Object.values(c ?? {}).reduce((n, v) => n + v, 0);

// ---------- estado ----------
export interface GearState {
  /** nível de cada tipo de canhão (ausente = 0) */
  wl: CannonLevels;
  /** canhões possuídos, os que estão em cada navio e slots extras */
  cn: CannonState;
  /** extensões possuídas e as que estão em cada navio; `x`: encaixes comprados; `t`: encaixes do talento; `l`: emprestados pela liga e pelas conquistas */
  ext: { x?: number; t?: number; l?: number; owned: ExtCount; fit: Partial<Record<ShipModelKey, ExtCount>> };
  /** figura de proa, velas e núcleo */
  rig: RigState;
  /** piratas a bordo de cada navio, quando o capitão escolheu quantos */
  crew?: Partial<Record<ShipModelKey, CrewWant>>;
  /** castelos do navio: nichos, módulos e montagem (ausente = ainda não começou) */
  castle?: CastleState;
}
export const newGear = (): GearState => ({ wl: {}, cn: newCannons(), ext: { owned: {}, fit: {} }, rig: newRig() });
export const cloneGear = (g: GearState): GearState => ({
  wl: { ...g.wl }, cn: cloneCannons(g.cn), rig: cloneRig(g.rig), ...(g.castle ? { castle: cloneCastle(g.castle) } : {}), ...(g.crew ? { crew: Object.fromEntries(Object.entries(g.crew).map(([k, v]) => [k, { ...v }])) } : {}),
  ext: { ...(g.ext.x ? { x: g.ext.x } : {}), ...(g.ext.t ? { t: g.ext.t } : {}), ...(g.ext.l ? { l: g.ext.l } : {}), owned: { ...g.ext.owned }, fit: Object.fromEntries(Object.entries(g.ext.fit).map(([k, v]) => [k, { ...v }])) },
});
export const extSlots = (g: GearState, ship: ShipModelKey) => EXT_SLOTS[ship] + (g.ext.x ?? 0) + (g.ext.t ?? 0) + (g.ext.l ?? 0);
/** Peças destas fora deste navio. Só um navio está no mar de cada vez, então a mesma peça serve a toda a frota. */
export const spareExt = (g: GearState, ship: ShipModelKey, id: ExtId) => (g.ext.owned[id] ?? 0) - (g.ext.fit[ship]?.[id] ?? 0);

const int = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
/** Quantidades pedidas, cortadas no que o capitão tem e no que cabe (as de nível maior primeiro). */
export function fitExt(g: GearState, ship: ShipModelKey, want: unknown): ExtCount {
  const src = (want && typeof want === 'object' ? want : {}) as Record<string, unknown>, out: ExtCount = {};
  let left = extSlots(g, ship);
  for (let lvl = EXT_MAX_LEVEL; lvl >= 1; lvl--) for (const k of EXT_KEYS) {
    const id = extId(k, lvl), n = int(src[id], 0, Math.min(left, g.ext.owned[id] ?? 0));
    if (n) { out[id] = n; left -= n; }
  }
  return out;
}
/** Slots que a liga e as conquistas dão agora. Quando diminuem, o que não cabe mais sai do navio e fica guardado (true = saiu algo). */
export function grantSlots(g: GearState, gun: number, ext: number): boolean {
  if ((g.cn.l ?? 0) === gun && (g.ext.l ?? 0) === ext) return false;
  const less = gun < (g.cn.l ?? 0) || ext < (g.ext.l ?? 0);
  if (gun) g.cn.l = gun; else delete g.cn.l;
  if (ext) g.ext.l = ext; else delete g.ext.l;
  if (!less) return false;
  let out = false;
  for (const ship of SHIP_KEYS) {
    const c = g.cn.fit[ship], e = g.ext.fit[ship];
    if (c) { const n = fitCannons(g.cn, ship, c); out ||= countCannons(n) < countCannons(c); g.cn.fit[ship] = n; }
    if (e) { const n = fitExt(g, ship, e); out ||= countExt(n) < countExt(e); g.ext.fit[ship] = n; }
  }
  return out;
}
/** Completa os encaixes com um tipo só, para não diluir a média: o que já é maioria no navio ou, sem nenhum, o que mais há. */
export function fillExt(g: GearState, ship: ShipModelKey): ExtCount {
  const now = { ...g.ext.fit[ship] }, of = (c: ExtCount, k: ExtKey) => EXT_IDS.reduce((n, id) => n + (parseExt(id)!.k === k ? c[id] ?? 0 : 0), 0);
  const base = countExt(now) ? now : g.ext.owned, main = [...EXT_KEYS].sort((a, b) => of(base, b) - of(base, a))[0]!;
  let left = extSlots(g, ship) - countExt(now);
  for (let lvl = EXT_MAX_LEVEL; lvl >= 1; lvl--) {
    const id = extId(main, lvl), n = Math.min(left, spareExt(g, ship, id));
    if (n > 0) { now[id] = (now[id] ?? 0) + n; left -= n; }
  }
  return now;
}

/** Equipamento vindo do banco: chaves conhecidas, níveis no limite, nunca mais encaixes que peças. */
export function normalizeGear(raw: unknown): GearState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const wl: GearState['wl'] = {};
  const srcWl = (o.wl && typeof o.wl === 'object' ? o.wl : {}) as Record<string, unknown>;
  for (const k of CANNON_KEYS) { const n = int(srcWl[k], 0, CANNON_MAX_LEVEL); if (n) wl[k] = n; }
  const ext = (o.ext && typeof o.ext === 'object' ? o.ext : {}) as { owned?: unknown; fit?: unknown; x?: unknown; t?: unknown; l?: unknown };
  const srcOwned = (ext.owned && typeof ext.owned === 'object' ? ext.owned : {}) as Record<string, unknown>;
  const x = int(ext.x, 0, EXT_SLOTS_EXTRA), t = int(ext.t, 0, 15), l = int(ext.l, 0, 20);
  const out: GearState = { wl, cn: normalizeCannons(o.cn), rig: normalizeRig(o.rig), ext: { ...(x ? { x } : {}), ...(t ? { t } : {}), ...(l ? { l } : {}), owned: {}, fit: {} } };
  for (const id of EXT_IDS) { const n = int(srcOwned[id], 0, MAX_EXT); if (n) out.ext.owned[id] = n; }
  const fit = (ext.fit && typeof ext.fit === 'object' ? ext.fit : {}) as Record<string, unknown>;
  for (const ship of SHIP_KEYS) { const c = fitExt(out, ship, fit[ship]); if (countExt(c)) out.ext.fit[ship] = c; }
  if (o.castle) out.castle = normalizeCastle(o.castle);
  const crew = (o.crew && typeof o.crew === 'object' ? o.crew : {}) as Record<string, unknown>;
  for (const ship of SHIP_KEYS) { const w = normalizeCrewWant(crew[ship]); if (w) (out.crew ??= {})[ship] = w; }
  return out;
}

/** Quantos tipos de extensão estão misturados no navio: com mais de um, a média dilui os percentuais. */
export const extKinds = (c: ExtCount | undefined): ExtKey[] => EXT_KEYS.filter((k) => EXT_IDS.some((id) => (c?.[id] ?? 0) > 0 && parseExt(id)!.k === k));
/** Bônus das extensões: os valores inteiros somam; os percentuais são a média de todas as peças do navio. */
export function extBonus(c: ExtCount | undefined): Partial<Bonus> {
  const b: Partial<Bonus> = {}, n = countExt(c);
  if (!n) return b;
  for (const [id, q] of Object.entries(c!) as [ExtId, number][]) {
    const p = parseExt(id)!, s = extStats(p.k, p.lvl);
    for (const [k, v] of Object.entries(s.flat) as [BonusKey, number][]) b[k] = (b[k] ?? 0) + v * q;
    for (const [k, v] of Object.entries(s.pct) as [BonusKey, number][]) b[k] = (b[k] ?? 0) + v * q / n;
  }
  return b;
}
