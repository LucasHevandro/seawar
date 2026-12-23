// Regras de combate entre capitães. O servidor aplica; o cliente usa as mesmas regras
// para mostrar quem pode ser atacado. Vale para o mar inteiro, sem limite de nível.
import { seaName, type MapDef } from './maps.ts';

export const PVP = {
  /** segundos até o mesmo capitão render recompensa de novo pelo mesmo adversário */
  repeatCooldown: 600,
} as const;

/** Recompensa por afundar um capitão, pela força do nível dele. */
export const pvpReward = (victimRank: number) => ({ gold: 300 + 100 * victimRank, xp: 40 + Math.round(60 * Math.pow(victimRank - 1, 1.25)) });

/** null se capitães se enfrentam neste mar; senão, o motivo (texto para o jogador). */
export const pvpBlock = (sea: Pick<MapDef, 'key' | 'pvp'>): string | null => {
  if (sea.pvp) return null;
  const where = seaName(sea.key, 'no');
  return `${where[0]!.toUpperCase()}${where.slice(1)} capitães não se enfrentam.`;
};
