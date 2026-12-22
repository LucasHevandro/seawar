// Combate tático: cada salva rola acerto contra esquiva e crítico por canhão;
// redução de dano e a Couraça (barra azul) amortecem o que passa.
import { UPGRADES, WEAPONS, type ShipModelDef, type Upgrades, type WeaponKey } from './constants.ts';
import type { MonsterDef } from './monsters.ts';
import type { Bonus } from './progression.ts';

export const COMBAT = {
  /** chance base de acerto de cada bala */
  acc: 0.85,
  /** esquiva das criaturas sem valor próprio */
  npcDodge: 0.05,
  /** acerto e crítico das criaturas */
  npcAcc: 0.85,
  crit: 0.06,
  critMul: 1.6,
  /** a chance final de acerto fica sempre entre estes limites */
  minHit: 0.2, maxHit: 0.97,
  /** teto da redução de dano */
  maxDr: 0.5,
  /**
   * A salva é calibrada para um alvo típico: acerto 0,8 e crítico base.
   * Assim o dano médio continua o mesmo de antes; o que muda é a variação.
   */
  refHit: 0.8,
} as const;

export const WARD = {
  /** fração de cada dano que a Couraça segura enquanto tiver pontos */
  absorb: 0.6,
  /** fração da Couraça máxima recuperada por segundo fora de combate */
  regen: 0.08,
  /** no porto a recuperação é mais rápida */
  regenPort: 0.25,
} as const;

export interface CombatStats {
  acc: number; dodge: number; crit: number; critMul: number; dr: number;
  /** balas por salva */
  guns: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Atributos de combate de um capitão: navio + melhorias + arma + habilidades e módulos (`b`). */
export function playerCombat(model: ShipModelDef, up: Upgrades, weapon: WeaponKey, b?: Pick<Bonus, 'acc' | 'dodge' | 'crit' | 'dr'>): CombatStats {
  const w = WEAPONS[weapon];
  return {
    acc: COMBAT.acc + UPGRADES.mira.perLevel * up.mira + w.acc + (b?.acc ?? 0),
    dodge: model.dodge + (b?.dodge ?? 0),
    crit: COMBAT.crit + 0.01 * up.mira + w.crit + (b?.crit ?? 0),
    critMul: COMBAT.critMul,
    dr: clamp(model.dr + 0.01 * up.couraca + (b?.dr ?? 0), 0, COMBAT.maxDr),
    guns: model.cannons,
  };
}

/** Atributos de combate de uma criatura: uma mordida por ataque. */
export function monsterCombat(def: MonsterDef): CombatStats {
  return { acc: COMBAT.npcAcc, dodge: def.dodge ?? COMBAT.npcDodge, crit: COMBAT.crit, critMul: COMBAT.critMul, dr: def.dr ?? 0, guns: 1 };
}

export const hitChance = (acc: number, dodge: number) => clamp(acc - dodge, COMBAT.minHit, COMBAT.maxHit);

/** Quanto vale, em média, uma bala que acerta no alvo de referência. */
export const SALVO_REF = COMBAT.refHit * (1 + COMBAT.crit * (COMBAT.critMul - 1));
const REF = SALVO_REF;

export interface SalvoResult { dmg: number; hits: number; crits: number; guns: number }

/** A salva inteira conta como crítica? Com muitos canhões quase sempre uma bala é, e o aviso perderia o sentido. */
export const bigCrit = (r: Pick<SalvoResult, 'hits' | 'crits'>) => r.crits > 0 && r.crits * 3 >= r.hits;

/**
 * Rola uma salva de `total` de dano (o valor médio contra o alvo de referência),
 * dividida pelos canhões do atirador. `rnd` permite testes determinísticos.
 */
export function rollSalvo(total: number, att: Pick<CombatStats, 'acc' | 'crit' | 'critMul' | 'guns'>, dodge: number, rnd: () => number = Math.random): SalvoResult {
  const guns = Math.max(1, att.guns), per = total / guns / REF, p = hitChance(att.acc, dodge);
  let dmg = 0, hits = 0, crits = 0;
  for (let i = 0; i < guns; i++) {
    if (rnd() >= p) continue;
    hits++;
    if (rnd() < att.crit) { crits++; dmg += per * att.critMul; } else dmg += per;
  }
  return { dmg, hits, crits, guns };
}

/** Dano depois da redução, dividido entre Couraça e casco. */
export function absorb(amount: number, dr: number, ward: number) {
  const after = amount * (1 - clamp(dr, 0, COMBAT.maxDr));
  const toWard = Math.min(ward, after * WARD.absorb);
  return { ward: toWard, hp: after - toWard };
}
