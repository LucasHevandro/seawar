// Caça de verdade: arpão (só contra criaturas), frotas piratas, almirantes e abordagem.

/** Arpão: dispara sozinho junto com os canhões quando o alvo é uma criatura. Gasta 1 do estoque por tiro. */
export const HARPOON = {
  /** dano base (multiplicado pelo dano dos canhões do navio) */
  dmg: 14,
  range: 330,
  /** segundos entre arpões, independente da recarga dos canhões */
  cooldown: 3,
  speed: 700,
} as const;

/** Abordagem: só em navios piratas comuns (almirantes não se rendem), com pouco casco e colado neles. */
export const BOARD = {
  /** o pirata precisa estar abaixo desta fração do casco */
  hpFrac: 0.25,
  /** distância máxima para lançar os ganchos (e para manter a abordagem) */
  range: 150,
  /** até esta distância, pedir a abordagem faz o navio encostar sozinho no pirata */
  approach: 600,
  /** segundos de luta no convés */
  time: 3,
  /** chance base de tomar o navio; cada nível acima do pirata soma `perLevel` */
  base: 0.55, perLevel: 0.04, min: 0.2, max: 0.9,
  /** ouro e XP do navio tomado (o saque também é rolado duas vezes) */
  bonus: 1.6,
  /** tripulação repelida: o seu casco perde esta fração */
  failDmg: 0.12,
  /** segundos até tentar de novo */
  cooldown: 15,
} as const;

/** Chance de tomar o navio pirata, pela diferença de nível. */
export const boardChance = (captainLevel: number, pirateLevel: number) =>
  Math.max(BOARD.min, Math.min(BOARD.max, BOARD.base + (captainLevel - pirateLevel) * BOARD.perLevel));

/** Almirante: aparece depois de `quota` navios piratas afundados no mesmo mar, com escolta. */
export const ADMIRAL = {
  quota: 25,
  /** navios piratas que vêm junto */
  escort: 3,
} as const;
