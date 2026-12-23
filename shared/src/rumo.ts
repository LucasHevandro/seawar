// Objetivo em destaque: a missão (ou o Teste de Ascensão) que a seta segue, e para onde ela manda ir.
import { MAPS, type MapKey } from './maps.ts';
import { MONSTERS, type MonsterDef, type MonsterKey } from './monsters.ts';
import { openTest, testProgress } from './ascensao.ts';
import { STORY_KEYS, MISSION_KEYS, missionBlock, missionDef, type Focus, type MissionKey, type MissionState } from './missions.ts';

/** Até este nível a seta aponta a caça mais próxima; depois, só os lugares da história e a troca de mar. */
export const GUIDE_LEVEL = 10;

/** O que está em destaque: a escolha do capitão, enquanto valer; senão o teste aberto; senão a primeira missão por cumprir. */
export function focusOf(ms: MissionState, xp: number): Focus | null {
  const keys = Object.keys(ms.active) as MissionKey[], test = !!openTest(xp, ms.tests);
  if (ms.foc === 'teste' ? test : ms.foc && ms.active[ms.foc] != null) return ms.foc!;
  if (test) return 'teste';
  return keys.find((k) => ms.active[k]! < missionDef(k).goal.count) ?? keys[0] ?? null;
}

/** Para onde o objetivo manda ir: o mar (null = qualquer um) e o que caçar lá (sem `prey` = não é caça). */
export interface Seek { sea: MapKey | null; prey?: (type: MonsterKey, def: MonsterDef) => boolean }
const homeOf = (m: MonsterKey): MapKey => MONSTERS[m].sea ?? 'principal';
export function seekOf(ms: MissionState, xp: number): Seek | null {
  const f = focusOf(ms, xp);
  if (!f) return null;
  if (f === 'teste') {
    const test = openTest(xp, ms.tests)!, prog = testProgress(test, ms), g = test.goals.find((o, i) => prog[i]! < o.count);
    if (g?.kind !== 'sink') return { sea: null };
    // o almirante só surge depois de muitos piratas afundados: até lá, a caça são eles
    return { sea: homeOf(g.monster), prey: MONSTERS[g.monster].admiral ? (_t, d) => !!d.pirate : (t) => t === g.monster };
  }
  const g = missionDef(f).goal;
  if (ms.active[f]! >= g.count) return null; // pronta: falta só receber
  switch (g.kind) {
    case 'visit': return { sea: g.sea };
    case 'board': case 'pirate': return { sea: g.sea ?? null, prey: (_t, d) => !!d.pirate };
    case 'admiral': return { sea: g.sea ?? null, prey: (_t, d) => !!d.admiral };
    case 'boss': return { sea: null, prey: (_t, d) => !!d.boss };
    case 'kill': return g.monster ? { sea: homeOf(g.monster), prey: (t) => t === g.monster }
      : { sea: g.sea ?? null, prey: (_t, d) => (g.element ? d.element === g.element : !d.pirate) };
  }
}

/** Mares a atravessar até o destino, só pelos liberados para este nível ([] = já está lá; null = sem caminho). */
export function seaRoute(from: MapKey, to: MapKey, level: number): MapKey[] | null {
  const prev = new Map<MapKey, MapKey>([[from, from]]), queue: MapKey[] = [from];
  for (let k = queue.shift(); k && k !== to; k = queue.shift())
    for (const p of MAPS[k].passages) if (!prev.has(p.to) && level >= MAPS[p.to].minLevel) { prev.set(p.to, k); queue.push(p.to); }
  if (!prev.has(to)) return null;
  const path: MapKey[] = [];
  for (let k = to; k !== from; k = prev.get(k)!) path.unshift(k);
  return path;
}

/** Sugestão para quem está sem missão: o próximo capítulo da história; senão, a missão mais perto do nível do capitão. */
export function suggestMission(ms: MissionState, lvl: number, allowed: (k: MissionKey) => boolean = () => true): MissionKey | null {
  const free = (k: MissionKey) => ms.active[k] == null && !ms.done.includes(k) && !missionBlock(k, lvl, ms.done) && allowed(k);
  const top = (list: MissionKey[]) => list.reduce<MissionKey | null>((a, b) => (a && missionDef(a).level >= missionDef(b).level ? a : b), null);
  const rest = MISSION_KEYS.filter((k) => free(k) && !missionDef(k).fim && !missionDef(k).desafio);
  return STORY_KEYS.find(free) ?? top(rest.filter((k) => !missionDef(k).repeat)) ?? top(rest);
}
