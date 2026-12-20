// Regras de combate entre capitães. O servidor aplica; o cliente usa as mesmas regras
// para mostrar quem pode ser atacado.
import { zoneAt, ZONES, type ZoneKey } from './monsters.ts';

export const PVP = {
  /** abaixo deste nível o capitão não ataca nem é atacado por outros capitães */
  minLevel: 5,
  /** zona onde capitães não se enfrentam */
  safeZone: 'calmas' as ZoneKey,
  /** segundos até o mesmo capitão render recompensa de novo pelo mesmo adversário */
  repeatCooldown: 600,
} as const;

/** Recompensa por afundar um capitão, pelo nível dele. */
export const pvpReward = (victimLevel: number) => ({ gold: 30 + 10 * victimLevel, xp: 40 + 8 * victimLevel });

interface Captain { x: number; y: number; level: number }

/**
 * null se `att` pode atacar `vic`; senão, o motivo (texto para o jogador).
 * `from` é de onde sai o ataque (a mina, no caso de minas); por padrão, o próprio atacante.
 */
export function pvpBlock(att: Captain, vic: Captain, from: { x: number; y: number } = att): string | null {
  if (att.level < PVP.minLevel) return `Você está protegido até o nível ${PVP.minLevel} e ainda não pode atacar capitães.`;
  if (vic.level < PVP.minLevel) return `Capitães abaixo do nível ${PVP.minLevel} estão protegidos.`;
  const safe = ZONES[PVP.safeZone].name;
  if (zoneAt(vic.x, vic.y) === PVP.safeZone || zoneAt(from.x, from.y) === PVP.safeZone) {
    return `Nas ${safe} capitães não se enfrentam.`;
  }
  return null;
}

/** O capitão está num lugar e nível em que pode ser atacado (e atacar)? */
export const inPvp = (c: Captain) => c.level >= PVP.minLevel && zoneAt(c.x, c.y) !== PVP.safeZone;
