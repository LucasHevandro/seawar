// Capitães contratados: oficiais da taverna que embarcam por um tempo
// (relógio real) e dão um bônus enquanto o contrato dura.
import type { Bonus, BonusKey } from './progression.ts';

export type HireKey = 'artilheiro' | 'navegador' | 'contramestre' | 'intendente';
export interface HireDef {
  name: string; icon: string; desc: string;
  bonus: Partial<Bonus>;
  /** nível do capitão para contratar */
  level: number;
  /** contrato: preço em ouro ou, se preferir, em pérolas */
  gold: number; pearls: number;
}
export const HIRE = {
  /** duração de cada contrato, em horas */
  hours: 2,
  /** oficiais a bordo ao mesmo tempo */
  max: 2,
} as const;
export const HIRES: Record<HireKey, HireDef> = {
  artilheiro: { name: 'Artilheiro-chefe', icon: '💥', desc: 'Veterano das baterias: os canhões batem mais forte e acertam mais.', bonus: { dmg: 0.08, acc: 0.02 }, level: 5, gold: 60000, pearls: 400 },
  navegador: { name: 'Navegador', icon: '🧭', desc: 'Conhece as correntes: o navio anda mais rápido e desvia melhor.', bonus: { speed: 0.08, dodge: 0.02 }, level: 5, gold: 50000, pearls: 300 },
  contramestre: { name: 'Contramestre', icon: '🔧', desc: 'Toca a tripulação: reparo bem mais rápido e casco mais firme.', bonus: { repair: 0.2, hp: 0.05 }, level: 15, gold: 70000, pearls: 400 },
  intendente: { name: 'Intendente', icon: '📦', desc: 'Cuida do porão: mais ouro e mais saque nas caçadas.', bonus: { gold: 0.1, loot: 0.06 }, level: 15, gold: 90000, pearls: 500 },
};
export const HIRE_KEYS = Object.keys(HIRES) as HireKey[];
export const isHireKey = (k: unknown): k is HireKey => typeof k === 'string' && Object.hasOwn(HIRES, k);
/** Contratos: oficial → fim do contrato (ms do relógio real). */
export type Hires = Partial<Record<HireKey, number>>;
export function normalizeHires(raw: unknown, now: number): Hires {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out: Hires = {};
  for (const k of HIRE_KEYS) { const t = Math.floor(Number(r[k]) || 0); if (t > now) out[k] = t; }
  return out;
}
/** Bônus dos oficiais a bordo. */
export function hireBonus(h: Hires): Partial<Bonus> {
  const b: Partial<Bonus> = {};
  for (const k of HIRE_KEYS) {
    if (!h[k]) continue;
    for (const [s, v] of Object.entries(HIRES[k].bonus) as [BonusKey, number][]) b[s] = (b[s] ?? 0) + v;
  }
  return b;
}
/** Soma dois bônus parciais. */
export function addBonus(a: Partial<Bonus>, b: Partial<Bonus>): Partial<Bonus> {
  const out: Partial<Bonus> = { ...a };
  for (const [k, v] of Object.entries(b) as [BonusKey, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
}
