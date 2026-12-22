// Capitães de teste já adiantados: experiência e missões piratas de um posto ou nível.
import { MAX_LEVEL, PIRATE_MISSIONS, startRank, xpForRank, type MissionKey } from '@seawar/shared';

/** Missões piratas recebidas por quem está no nível. */
export const doneAt = (level: number): MissionKey[] => PIRATE_MISSIONS.slice(0, level - 1);
/** XP com que se chega ao nível. */
export const xpAt = (level: number) => xpForRank(startRank(level));
/** Maior nível em que cabe esta experiência. */
export const levelOfXp = (xp: number) => { let l = 1; while (l < MAX_LEVEL && xp >= xpAt(l + 1)) l++; return l; };
/** Missões piratas de quem está no posto (um capitão de posto 30 está começando o nível 6). */
export const doneFor = (rank: number) => doneAt(levelOfXp(xpForRank(rank)));
