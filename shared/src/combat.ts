// Combate: cada canhão da salva rola acerto contra a esquiva e crítico; o dano do atacante enfrenta a
// prevenção do alvo, e a Couraça (barra azul) amortece o que passa.
import { UPGRADES, reloadOf, salvoDmg, type AmmoDef, type Upgrades } from './constants.ts';
import { OVERLOAD, type Battery } from './canhoes.ts';
import type { MonsterDef } from './monsters.ts';
import type { Bonus } from './progression.ts';

export const COMBAT = {
  /** chance base de acerto de cada bala; soma o acerto de quem atira e tira a esquiva do alvo */
  acc: 0.75, minHit: 0.15, maxHit: 1,
  /** o dano é multiplicado por 1 + dano do atacante − prevenção do alvo, entre estes limites */
  minMul: 0.25, maxMul: 2.5,
  /** esquiva das criaturas sem valor próprio, e o crítico de todas */
  npcDodge: 0.05, npcCrit: 0.05, npcCritMul: 1.5,
} as const;

export const WARD = {
  /** fração de cada dano que a Couraça segura enquanto tiver pontos */
  absorb: 0.6,
  /** fração da Couraça máxima recuperada por segundo fora de combate */
  regen: 0.025,
} as const;

export interface CombatStats {
  acc: number; dodge: number; crit: number; critMul: number;
  /** bônus de dano e prevenção de dano (frações) */
  dmg: number; dr: number;
  /** balas por salva */
  guns: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Atributos de combate de um capitão: bateria + melhorias + talentos e peças (`b`). */
export function playerCombat(up: Upgrades, bat: Battery, b?: Pick<Bonus, 'acc' | 'dodge' | 'crit' | 'dr' | 'dmg' | 'critDmg'>): CombatStats {
  return {
    acc: COMBAT.acc + UPGRADES.mira.perLevel * up.mira + bat.acc + (b?.acc ?? 0),
    dodge: b?.dodge ?? 0,
    crit: 0.01 * up.mira + bat.crit + (b?.crit ?? 0),
    critMul: 1 + bat.critDmg + (b?.critDmg ?? 0),
    dmg: UPGRADES.canhoes.perLevel * up.canhoes + (b?.dmg ?? 0),
    dr: 0.01 * up.couraca + (b?.dr ?? 0),
    guns: bat.n,
  };
}

/** Atributos de combate de uma criatura ou navio inimigo: um golpe por ataque. */
export function monsterCombat(def: MonsterDef): CombatStats {
  return { acc: COMBAT.acc, dodge: def.dodge ?? COMBAT.npcDodge, crit: COMBAT.npcCrit, critMul: COMBAT.npcCritMul, dmg: 0, dr: def.dr ?? 0, guns: 1 };
}

export const hitChance = (acc: number, dodge: number) => clamp(acc - dodge, COMBAT.minHit, COMBAT.maxHit);
/** Dano do atacante contra a prevenção do alvo. */
export const dmgMul = (dmg: number, dr: number) => clamp(1 + dmg - dr, COMBAT.minMul, COMBAT.maxMul);

/** Dano médio por segundo contra um alvo: o que as contas de balanceamento usam. */
export function expectedDps(att: CombatStats, bat: Battery, ammo: AmmoDef, target: Pick<CombatStats, 'dodge' | 'dr'>, reload = 0) {
  const over = ammo.elite ? 1 + bat.over / (OVERLOAD.every + 1) : 1;
  return salvoDmg(bat, ammo) * over * hitChance(att.acc, target.dodge) * dmgMul(att.dmg, target.dr) * (1 + att.crit * (att.critMul - 1)) / reloadOf(bat, reload);
}

export interface SalvoResult { dmg: number; hits: number; crits: number; guns: number }

/** A salva inteira conta como crítica? Com muitos canhões quase sempre uma bala é, e o aviso perderia o sentido. */
export const bigCrit = (r: Pick<SalvoResult, 'hits' | 'crits'>) => r.crits > 0 && r.crits * 3 >= r.hits;

/**
 * Rola uma salva de `total` de dano (o valor com tudo acertando), dividida pelos canhões do atirador,
 * contra a esquiva e a prevenção do alvo. `rnd` permite testes determinísticos.
 */
export function rollSalvo(total: number, att: Pick<CombatStats, 'acc' | 'crit' | 'critMul' | 'guns' | 'dmg'>, target: Pick<CombatStats, 'dodge' | 'dr'>, rnd: () => number = Math.random): SalvoResult {
  const guns = Math.max(1, att.guns), per = total / guns * dmgMul(att.dmg, target.dr), p = hitChance(att.acc, target.dodge);
  let dmg = 0, hits = 0, crits = 0;
  for (let i = 0; i < guns; i++) {
    if (rnd() >= p) continue;
    hits++;
    if (rnd() < att.crit) { crits++; dmg += per * att.critMul; } else dmg += per;
  }
  return { dmg, hits, crits, guns };
}

/** Divide o dano entre Couraça e casco. `wear` é o desgaste a mais que a bala causa na Couraça (0,15 = +15%). */
export function absorb(amount: number, ward: number, wear = 0) {
  const toWard = Math.min(ward, amount * WARD.absorb * (1 + wear));
  return { ward: toWard, hp: amount - toWard / (1 + wear) };
}
