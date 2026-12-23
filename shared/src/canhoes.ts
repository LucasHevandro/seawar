// Bateria: canhões equipados um a um nos slots do navio. O nível é do tipo de canhão e vale para todos os iguais.
import { SHIP_KEYS, SHIP_MODELS, type ShipModelKey } from './constants.ts';
import { mulPrice, type Price } from './precos.ts';

export type CannonKey = 'ferro' | 'almirante' | 'relampago' | 'quebramar' | 'soberano';
export interface CannonStats {
  /** dano da peça, somado ao da bala */
  dmg: number;
  /** multiplica o dano da munição de elite */
  elite: number;
  /** segundos entre salvas */
  cooldown: number;
  /** somado à chance de acerto; chance de crítico; quanto o crítico soma ao dano (0,2 = +20%) */
  acc: number; crit: number; critDmg: number;
}
export interface CannonDef extends CannonStats {
  name: string; desc: string; icon: string;
  tier: number;
  /** nível do capitão para comprar */
  level: number;
  /** preço de cada peça, e o da primeira melhoria (a do nível n custa n vezes isto, mais a sucata, uma vez só para todas as peças) */
  price: Price; up: Price;
  /** sucata de cada melhoria e a que uma peça rende ao ser desmanchada em cada nível */
  upScrap: number[]; melt: number[];
  /** plantas da Fenda que cada melhoria gasta, e o nível de capitão para as duas últimas */
  plans?: number; lateLevel?: number;
  /** alcance a mais, em células */
  range?: number;
  /** sobrecarga: dano a mais na salva de elite depois de `OVERLOAD.every` salvas de elite, com a bateria toda deste tipo */
  over?: number;
  /** o que cada nível soma */
  per: CannonStats;
  /** experiência a mais com a bateria toda deste tipo */
  xp?: number;
}
export const CANNONS: Record<CannonKey, CannonDef> = {
  ferro: { name: 'Canhão de ferro', desc: 'Peça simples e barata. A chalupa já vem com 20.', icon: '💥', tier: 1, level: 1, price: { gold: 2500 }, up: { gold: 1000 }, upScrap: [7, 15, 22, 30, 37], melt: [5, 7, 10, 12, 15, 17],
    dmg: 25, elite: 1, cooldown: 7, acc: 0, crit: 0.05, critDmg: 0.2,
    per: { dmg: 2, elite: 0.02, cooldown: -0.1, acc: 0.005, crit: 0.01, critDmg: 0.02 } },
  almirante: { name: 'Canhão de almirante', desc: 'Mais dano, mira melhor e recarga mais curta. Com a bateria toda deles, a caça rende 5% a mais de experiência.', icon: '⚜️', tier: 2, level: 5, price: { gold: 15000 }, up: { gold: 6000 }, upScrap: [18, 36, 54, 72, 90], melt: [12, 18, 24, 30, 36, 42], xp: 0.05,
    dmg: 45, elite: 1.1, cooldown: 6.4, acc: 0.02, crit: 0.08, critDmg: 0.25,
    per: { dmg: 4, elite: 0.03, cooldown: -0.1, acc: 0.005, crit: 0.01, critDmg: 0.03 } },
  relampago: { name: 'Canhão relâmpago', desc: 'Culatra de bronze que esfria depressa: recarga curta e munição de elite bem mais forte.', icon: '⚡', tier: 3, level: 10, price: { pearls: 1800 }, up: { pearls: 720 }, upScrap: [37, 75, 112, 150, 187], melt: [25, 37, 50, 62, 75, 87],
    dmg: 65, elite: 1.35, cooldown: 5.5, acc: 0.04, crit: 0.12, critDmg: 0.35,
    per: { dmg: 6, elite: 0.06, cooldown: -0.12, acc: 0.008, crit: 0.015, critDmg: 0.04 } },
  quebramar: { name: 'Canhão quebra-mar', desc: 'Peça de cerco, de cano longo: atira de mais longe e rasga qualquer costado.', icon: '🌊', tier: 4, level: 20, price: { dobrao: 120 }, up: { dobrao: 48 }, upScrap: [75, 150, 225, 300, 375], melt: [50, 75, 100, 125, 150, 175], range: 1,
    dmg: 95, elite: 1.65, cooldown: 4.6, acc: 0.06, crit: 0.16, critDmg: 0.45,
    per: { dmg: 9, elite: 0.08, cooldown: -0.12, acc: 0.01, crit: 0.02, critDmg: 0.05 } },
  soberano: { name: 'Canhão soberano', desc: 'O maior canhão dos mares. Alcança mais longe e entra em sobrecarga: depois de 10 salvas de elite, a seguinte sai com 25% a mais de dano. Cada melhoria pede uma planta da Fenda Vulcânica.', icon: '👑', tier: 5, level: 32, price: { dobrao: 350 }, up: { dobrao: 140 }, upScrap: [135, 270, 405, 540, 675], melt: [90, 135, 180, 225, 270, 315], range: 2, over: 0.25, plans: 1, lateLevel: 35,
    dmg: 130, elite: 2, cooldown: 4, acc: 0.08, crit: 0.2, critDmg: 0.6,
    per: { dmg: 12, elite: 0.1, cooldown: -0.1, acc: 0.012, crit: 0.025, critDmg: 0.06 } },
};
export const CANNON_KEYS = Object.keys(CANNONS) as CannonKey[];
export const isCannonKey = (k: unknown): k is CannonKey => typeof k === 'string' && Object.hasOwn(CANNONS, k);
export const CANNON_MAX_LEVEL = 5;
/** Sobrecarga: depois de tantas salvas com munição de elite, a seguinte sai mais forte. */
export const OVERLOAD = { every: 10 } as const;
/** Todo capitão tem ao menos estes: a bateria da chalupa. */
export const START_CANNONS = 20;
/** Teto de peças de cada tipo (o maior navio, com todos os slots). */
export const MAX_CANNONS = 300;
/** Uma célula de alcance, em unidades do mar. */
export const CELL = 20;
/** Recarga nunca fica abaixo disto, em segundos. */
export const MIN_COOLDOWN = 2;

export type CannonCount = Partial<Record<CannonKey, number>>;
export interface CannonState {
  own: CannonCount;
  /** quantos de cada tipo estão em cada navio (a mesma peça serve a toda a frota) */
  fit: Partial<Record<ShipModelKey, CannonCount>>;
  /** slots extras comprados, os do talento Bateria ampliada e os emprestados pela liga e pelas conquistas */
  x?: number; t?: number; l?: number;
}
export const newCannons = (): CannonState => ({ own: { ferro: START_CANNONS }, fit: { sloop: { ferro: START_CANNONS } } });
export const cloneCannons = (c: CannonState): CannonState => ({ own: { ...c.own }, fit: Object.fromEntries(Object.entries(c.fit).map(([k, v]) => [k, { ...v }])), ...(c.x ? { x: c.x } : {}), ...(c.t ? { t: c.t } : {}), ...(c.l ? { l: c.l } : {}) });

/** Slots extras de canhão: do 1º ao 20º em ouro, do 21º ao 65º em pérolas, do 66º ao 100º em dobrões. */
export const CANNON_SLOTS_EXTRA = 100;
export const cannonSlotCost = (n: number): Price => (n <= 20 ? { gold: Math.round(2000 * 1.12 ** (n - 1) / 100) * 100 }
  : n <= 65 ? { pearls: Math.round(150 * 1.07 ** (n - 21) / 10) * 10 } : { dobrao: Math.round(25 * 1.065 ** (n - 66)) });

export const cannonSlots = (c: CannonState, ship: ShipModelKey) => SHIP_MODELS[ship].cannons + (c.x ?? 0) + (c.t ?? 0) + (c.l ?? 0);
export const countCannons = (c: CannonCount | undefined) => CANNON_KEYS.reduce((n, k) => n + (c?.[k] ?? 0), 0);
/** Peças deste tipo fora deste navio. */
export const spareCannons = (c: CannonState, ship: ShipModelKey, k: CannonKey) => (c.own[k] ?? 0) - (c.fit[ship]?.[k] ?? 0);
/** A bateria mais forte que cabe no navio: as melhores peças primeiro. */
export function bestBattery(c: CannonState, ship: ShipModelKey): CannonCount {
  const out: CannonCount = {};
  let left = cannonSlots(c, ship);
  for (const k of [...CANNON_KEYS].sort((a, b) => CANNONS[b].tier - CANNONS[a].tier)) {
    const n = Math.min(left, c.own[k] ?? 0);
    if (n > 0) { out[k] = n; left -= n; }
  }
  return out;
}
const BEST_FIRST = [...CANNON_KEYS].sort((a, b) => CANNONS[b].tier - CANNONS[a].tier);
/** Quantidades pedidas, cortadas no que o capitão tem e no que cabe. */
export function fitCannons(c: CannonState, ship: ShipModelKey, want: unknown): CannonCount {
  const src = (want && typeof want === 'object' ? want : {}) as Record<string, unknown>, out: CannonCount = {};
  let left = cannonSlots(c, ship);
  for (const k of BEST_FIRST) { // faltando slot, as peças mais fracas é que saem
    const n = Math.max(0, Math.min(left, c.own[k] ?? 0, Math.floor(Number(src[k]) || 0)));
    if (n) { out[k] = n; left -= n; }
  }
  return out;
}

const int = (v: unknown, hi: number) => Math.max(0, Math.min(hi, Math.floor(Number(v) || 0)));
/** Canhões vindos do banco. Sem nada salvo, a bateria inicial. */
export function normalizeCannons(raw: unknown): CannonState {
  if (!raw || typeof raw !== 'object') return newCannons();
  const o = raw as { own?: Record<string, unknown>; fit?: Record<string, unknown>; x?: unknown; t?: unknown; l?: unknown };
  const x = int(o.x, CANNON_SLOTS_EXTRA), t = int(o.t, 30), l = int(o.l, 40), out: CannonState = { own: {}, fit: {}, ...(x ? { x } : {}), ...(t ? { t } : {}), ...(l ? { l } : {}) };
  for (const k of CANNON_KEYS) { const n = int(o.own?.[k], MAX_CANNONS); if (n) out.own[k] = n; }
  out.own.ferro = Math.max(START_CANNONS, out.own.ferro ?? 0);
  for (const s of SHIP_KEYS) if (o.fit?.[s]) out.fit[s] = fitCannons(out, s, o.fit[s]);
  return out;
}

export type CannonLevels = Partial<Record<CannonKey, number>>;
export function cannonAt(k: CannonKey, lvl: number): CannonStats {
  const d = CANNONS[k], v = (s: keyof CannonStats) => +(d[s] + d.per[s] * lvl).toFixed(4);
  return { dmg: v('dmg'), elite: v('elite'), cooldown: v('cooldown'), acc: v('acc'), crit: v('crit'), critDmg: v('critDmg') };
}
/** Preço de levar todos os canhões deste tipo ao nível seguinte (null = já no máximo). */
export const cannonUpCost = (k: CannonKey, cur: number): Price | null => (cur >= CANNON_MAX_LEVEL ? null : { ...mulPrice(CANNONS[k].up, cur + 1), sucata: CANNONS[k].upScrap[cur]!, ...(CANNONS[k].plans ? { planta: CANNONS[k].plans } : {}) });
/** Nível de capitão que a próxima melhoria pede (0 = nenhum): as duas últimas dos canhões de fim de jogo. */
export const cannonUpLevel = (k: CannonKey, cur: number) => (cur >= CANNON_MAX_LEVEL - 2 ? CANNONS[k].lateLevel ?? 0 : 0);
/** Peças deste tipo que dá para desmanchar: as que não estão no navio (as 20 de ferro da chalupa ficam sempre). */
export const meltable = (c: CannonState, ship: ShipModelKey, k: CannonKey) =>
  Math.max(0, Math.min(spareCannons(c, ship, k), (c.own[k] ?? 0) - (k === 'ferro' ? START_CANNONS : 0)));

/** A bateria inteira vista como uma peça só: `n` canhões com a média dos atributos. */
export interface Battery extends CannonStats { n: number; xp: number; /** alcance a mais, em células */ range: number; /** dano a mais na salva em sobrecarga */ over: number }
export function batteryOf(c: CannonState, levels: CannonLevels, ship: ShipModelKey): Battery {
  const fit = fitCannons(c, ship, c.fit[ship]), n = countCannons(fit);
  const sum: Battery = { n, dmg: 0, elite: 0, cooldown: 0, acc: 0, crit: 0, critDmg: 0, xp: 0, range: 0, over: 0 };
  if (!n) return { ...sum, elite: 1, cooldown: CANNONS.ferro.cooldown };
  for (const k of CANNON_KEYS) {
    const share = (fit[k] ?? 0) / n;
    if (!share) continue;
    const s = cannonAt(k, levels[k] ?? 0);
    for (const a of ['dmg', 'elite', 'cooldown', 'acc', 'crit', 'critDmg'] as const) sum[a] += s[a] * share;
    sum.xp += (CANNONS[k].xp ?? 0) * share; sum.range += (CANNONS[k].range ?? 0) * share; sum.over += (CANNONS[k].over ?? 0) * share;
  }
  return sum;
}
