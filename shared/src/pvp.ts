// Regras de combate entre capitães. O servidor aplica; o cliente usa as mesmas regras
// para mostrar quem pode ser atacado. Vale para o mar inteiro, fora do porto, sem limite de nível.
import { seaName, type MapDef } from './maps.ts';

export const PVP = {
  /** segundos até o mesmo capitão render recompensa de novo pelo mesmo adversário */
  repeatCooldown: 600,
} as const;

/** Recompensa por afundar um capitão, pelo posto dele. */
export const pvpReward = (victimRank: number) => ({ gold: 30 + 10 * victimRank, xp: 40 + 8 * victimRank });

/** null se capitães se enfrentam neste mar; senão, o motivo (texto para o jogador). */
export const pvpBlock = (sea: Pick<MapDef, 'key' | 'pvp'>): string | null => {
  if (sea.pvp) return null;
  const where = seaName(sea.key, 'no');
  return `${where[0]!.toUpperCase()}${where.slice(1)} capitães não se enfrentam.`;
};
