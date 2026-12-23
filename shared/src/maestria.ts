// Maestria dos mares além das Cinzas: a evolução de quem chegou ao nível 40. Cada navio ou criatura afundada num deles
// dá pontos naquele mar, até o grau 10. Os pontos saem dos afundamentos já guardados com as conquistas (`AchState.by`),
// então o que foi caçado antes também conta; salvo mesmo, só o grau já pago de cada mar (`AchState.mae`).
import { MAX_LEVEL } from './constants.ts';
import type { MapKey } from './maps.ts';
import type { MonsterKey } from './monsters.ts';
import type { Bonus } from './progression.ts';

export type MasterySea = 'sargaco' | 'degelo' | 'miragens' | 'eclipse';
export type MasteryRanks = Partial<Record<MasterySea, number>>;

export const MASTERY = {
  level: MAX_LEVEL,
  max: 10,
  /** pontos do grau n: n vezes isto */
  step: 40,
  /** por grau, só naquele mar: dano a mais nas criaturas e nos piratas, e a menos deles */
  sea: 0.01,
  /** dobrões por grau alcançado: o número do grau vezes isto */
  dobrao: 10,
} as const;

interface MasteryDef {
  /** pontos por afundamento: as presas raras valem mais */
  of: Partial<Record<MonsterKey, number>>;
  /** pérolas por grau alcançado: o número do grau vezes isto */
  pearls: number;
  /** bônus para sempre, em todos os mares, nestes graus */
  gains: { at: number; bonus: Partial<Bonus> }[];
}
export const MASTERIES: Record<MasterySea, MasteryDef> = {
  sargaco: { of: { medusa: 1, couracada: 2, corsario_algas: 2 }, pearls: 2000,
    gains: [{ at: 3, bonus: { repair: 0.03 } }, { at: 6, bonus: { hull: 2500 } }, { at: 10, bonus: { dodge: 0.01 } }] },
  degelo: { of: { orca: 1, narval: 2, baleeiro: 2 }, pearls: 2500,
    gains: [{ at: 3, bonus: { shield: 2000 } }, { at: 6, bonus: { harpoon: 0.03 } }, { at: 10, bonus: { acc: 0.01 } }] },
  miragens: { of: { miragem: 1, escaravelho: 1, espirito: 2, corsario_dunas: 2, alm_miragens: 25 }, pearls: 3500,
    gains: [{ at: 3, bonus: { gold: 0.02 } }, { at: 6, bonus: { shield: 3000 } }, { at: 10, bonus: { crit: 0.01 } }] },
  eclipse: { of: { sombra: 2, leviata_eclipse: 6, espectral: 3, alm_eclipse: 50 }, pearls: 5000,
    gains: [{ at: 3, bonus: { hull: 3000 } }, { at: 6, bonus: { critDmg: 0.03 } }, { at: 10, bonus: { dmg: 0.02 } }] },
};
export const MASTERY_SEAS = Object.keys(MASTERIES) as MasterySea[];
export const isMasterySea = (k: MapKey): k is MasterySea => Object.hasOwn(MASTERIES, k);

type Sunk = Partial<Record<MonsterKey, number>>;
export const masteryPoints = (sea: MasterySea, by: Sunk) =>
  (Object.entries(MASTERIES[sea].of) as [MonsterKey, number][]).reduce((n, [k, w]) => n + w * (by[k] ?? 0), 0);
/** Pontos somados para chegar a um grau. */
export const masteryAt = (rank: number) => MASTERY.step * rank * (rank + 1) / 2;
export function masteryRank(points: number): number {
  let r = 0;
  while (r < MASTERY.max && points >= masteryAt(r + 1)) r++;
  return r;
}
/** Grau, e quanto falta para o seguinte (`need` 0 = grau máximo). */
export function masteryState(sea: MasterySea, by: Sunk) {
  const points = masteryPoints(sea, by), rank = masteryRank(points);
  return rank >= MASTERY.max ? { rank, have: 0, need: 0 } : { rank, have: points - masteryAt(rank), need: masteryAt(rank + 1) - masteryAt(rank) };
}
export const masteryTotal = (m: MasteryRanks | undefined) => MASTERY_SEAS.reduce((n, k) => n + (m?.[k] ?? 0), 0);
/** Bônus para sempre dos graus já alcançados. */
export function masteryBonus(m: MasteryRanks | undefined): Partial<Bonus> {
  const out: Partial<Bonus> = {};
  for (const k of MASTERY_SEAS) for (const g of MASTERIES[k].gains) {
    if ((m?.[k] ?? 0) >= g.at) for (const [b, v] of Object.entries(g.bonus) as [keyof Bonus, number][]) out[b] = (out[b] ?? 0) + v;
  }
  return out;
}
/** Vantagem do capitão contra quem vive neste mar (0 fora dos mares de maestria). */
export const masteryEdge = (m: MasteryRanks | undefined, sea: MapKey) => (isMasterySea(sea) ? (m?.[sea] ?? 0) * MASTERY.sea : 0);
export function normalizeMastery(raw: unknown): MasteryRanks | undefined {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out: MasteryRanks = {};
  for (const k of MASTERY_SEAS) { const n = Math.max(0, Math.min(MASTERY.max, Math.floor(Number(o[k]) || 0))); if (n) out[k] = n; }
  return Object.keys(out).length ? out : undefined;
}
