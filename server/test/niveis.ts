import { MAX_LEVEL, TESTS, testsFor, xpAt } from '@seawar/shared';

/** Nível de um capitão "no meio da carreira": o degrau 1 a 60 usado pelos testes, na escala dos 40 níveis (as portas são 10, 15, 20...; abaixo de 10 fica no Mar do Farol, até o nível 4). */
export const levelOf = (step: number) => ([[50, 40], [40, 35], [30, 30], [25, 25], [20, 20], [15, 15], [10, 10]] as const).find(([from]) => step >= from)?.[1] ?? Math.max(1, Math.min(4, step));
/** Experiência e testes vencidos de quem está exatamente no nível. */
export const at = (level: number) => ({ xp: xpAt(level), missions: { active: {}, done: [], tests: testsFor(level) } });
export const xpFor = (step: number) => xpAt(levelOf(step));
export const testsAt = (step: number) => testsFor(levelOf(step));
/** Todos os testes vencidos e a experiência do último nível. */
export const TOP = { level: MAX_LEVEL, tests: TESTS.length };
