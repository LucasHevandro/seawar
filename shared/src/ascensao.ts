// Níveis 1 a 40 e os Testes de Ascensão: a cada 5 níveis a barra de experiência enche e trava até o capitão passar no teste.
import { MAX_LEVEL, SHIP_KEYS, SHIP_MODELS, xpAt } from './constants.ts';
import { BONUS_KEYS, BONUS_MAPS, type BonusMapKey } from './bonus.ts';
import { DAILY } from './daily.ts';
import { MAPS, MAP_KEYS, seaName } from './maps.ts';
import { MONSTERS, type MonsterKey } from './monsters.ts';
import type { MissionState } from './missions.ts';

export type TestGoal =
  /** afundar (ou, em almirantes, ajudar a afundar) */
  | { kind: 'sink'; monster: MonsterKey; count: number }
  /** recolher brilhos dourados do mar (as peças de mapa) */
  | { kind: 'glint'; count: number }
  /** vencer um mapa bônus */
  | { kind: 'bonus'; map: BonusMapKey; count: number };

export interface AscensionTest {
  /** nível que o teste libera */
  level: number;
  name: string;
  desc: string;
  goals: TestGoal[];
  reward: { gold: number; pearls: number };
  /** o que mais o nível abre, além dos mares, navios e mapas bônus */
  extra?: string;
}

/** De quantos em quantos níveis há um teste. */
export const TEST_EVERY = 5;
export const TESTS: readonly AscensionTest[] = [
  { level: 5, name: 'Batismo de fogo', desc: 'Os Corsários do Recife cercam a saída do Mar do Farol. Abra caminho para as Brumas.',
    goals: [{ kind: 'sink', monster: 'corsario', count: 10 }], reward: { gold: 15_000, pearls: 500 } },
  { level: 10, name: 'A cabeça do Corvo-Negro', desc: 'Afunde saqueadores no Mar das Brumas até o Almirante Corvo-Negro aparecer e ajude a derrubá-lo.',
    goals: [{ kind: 'sink', monster: 'alm_farol', count: 1 }], reward: { gold: 40_000, pearls: 1500 } },
  { level: 15, name: 'Cartógrafo das Correntes', desc: 'Recolha brilhos dourados no mar e quebre a frota dos Bucaneiros.',
    goals: [{ kind: 'glint', count: 15 }, { kind: 'sink', monster: 'bucaneiro', count: 20 }], reward: { gold: 80_000, pearls: 3000 },
    extra: 'ataque aos fortes de clã e fusão de gemas de nível 4 em diante' },
  { level: 20, name: 'O dono das marés', desc: 'Ajude a derrubar o Almirante das Marés, no Mar das Correntes.',
    goals: [{ kind: 'sink', monster: 'alm_correntes', count: 1 }], reward: { gold: 150_000, pearls: 5000 } },
  { level: 25, name: 'Vigília no Cemitério', desc: 'Vença uma expedição ao Cemitério de Naufrágios.',
    goals: [{ kind: 'bonus', map: 'naufragios', count: 1 }], reward: { gold: 250_000, pearls: 8000 } },
  { level: 30, name: 'O olho da tempestade', desc: 'Ajude a derrubar o Almirante Tempestade, no Mar da Tormenta.',
    goals: [{ kind: 'sink', monster: 'alm_tormenta', count: 1 }], reward: { gold: 400_000, pearls: 12_000 } },
  { level: 35, name: 'O que o mar devolve', desc: 'Corsários Afogados e Titãs de Obsidiana dominam o Mar das Cinzas. Mostre que as cinzas são suas.',
    goals: [{ kind: 'sink', monster: 'naufrago', count: 30 }, { kind: 'sink', monster: 'tita', count: 5 }], reward: { gold: 600_000, pearls: 18_000 },
    extra: 'melhorias 4 e 5 dos canhões soberanos e conquistas de elite' },
  { level: 40, name: 'Soberano dos Sete Mares', desc: 'Ajude a derrubar o Almirante Brasa-Viva, no Mar das Cinzas.',
    goals: [{ kind: 'sink', monster: 'alm_cinzas', count: 1 }], reward: { gold: 1_000_000, pearls: 30_000 }, extra: 'título Soberano dos Sete Mares' },
];

/** Testes que um capitão neste nível já venceu. */
export const testsFor = (level: number) => Math.floor(Math.max(1, Math.min(MAX_LEVEL, level)) / TEST_EVERY);
/** Nível até onde a experiência leva com estes testes vencidos (a barra trava na porta do seguinte). */
export const levelCap = (tests: number) => (tests >= TESTS.length ? MAX_LEVEL : (tests + 1) * TEST_EVERY - 1);
/** Nível do capitão: pela experiência, até a porta do próximo teste. */
export function playerLevel(xp: number, tests = 0): number {
  const cap = levelCap(tests);
  let lvl = 1;
  while (lvl < cap && xp >= xpAt(lvl + 1)) lvl++;
  return lvl;
}
/** Experiência em que a barra trava enquanto o teste não é vencido (Infinity = já passou em todos). */
export const xpCap = (tests: number) => (tests >= TESTS.length ? Infinity : xpAt((tests + 1) * TEST_EVERY));
/** Teste aberto agora: só com a barra cheia na porta dele. */
export function openTest(xp: number, tests = 0): AscensionTest | null {
  return xp >= xpCap(tests) ? TESTS[tests]! : null;
}
/** Progresso do teste, uma casa por objetivo. */
export const testProgress = (t: AscensionTest, ms: Pick<MissionState, 'prog'>) => t.goals.map((g, i) => Math.min(g.count, ms.prog?.[i] ?? 0));

export function testGoalText(g: TestGoal): string {
  if (g.kind === 'glint') return `Recolha ${g.count} brilhos dourados`;
  if (g.kind === 'bonus') return `Vença ${g.count} × ${BONUS_MAPS[g.map].name}`;
  return MONSTERS[g.monster].admiral ? `Ajude a afundar: ${MONSTERS[g.monster].name}` : `Afunde ${g.count} × ${MONSTERS[g.monster].name}`;
}

/** O que se abre exatamente neste nível: mares, navios e mapas bônus. */
export function unlocksAt(level: number): string[] {
  const after = MAPS.eclipse.minLevel;
  const seas = MAP_KEYS.filter((k) => MAPS[k].grid && MAPS[k].minLevel === level);
  return [
    ...(level === after ? ['os mares além das Cinzas'] : seas.map((k) => seaName(k, 'o'))),
    ...SHIP_KEYS.filter((k) => level > 1 && SHIP_MODELS[k].level === level).map((k) => SHIP_MODELS[k].name),
    ...BONUS_KEYS.filter((k) => BONUS_MAPS[k].minLevel === level).map((k) => BONUS_MAPS[k].name),
    ...(level === DAILY.minLevel ? ['missões do dia e passe da temporada'] : []),
    ...TESTS.filter((t) => t.level === level && t.extra).map((t) => t.extra!),
  ];
}
