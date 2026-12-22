// Caça de verdade: arpão (só contra criaturas), frotas piratas, almirantes e abordagem.

/** Arpão: a única arma contra monstros (e não fere navios). Gasta 1 do estoque por tiro. */
export const HARPOON = {
  /** dano base (multiplicado pelo dano dos canhões do navio) */
  dmg: 22,
  /** bem menor que o de qualquer munição de canhão (a mais curta alcança 300) */
  range: 240,
  /** segundos entre arpões, independente da recarga dos canhões */
  cooldown: 1.6,
  /** o porto completa o porão até aqui, de graça: ninguém fica sem ter como caçar */
  reserve: 20,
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
  /** limites da chance de tomar o navio */
  min: 0.1, max: 0.92,
  /** defesa do pirata: nível × perLevel + base */
  defBase: 8, defPerLevel: 2,
  /** fração dos marujos que cai ao vencer e ao ser repelido (e sabres perdidos junto) */
  winLoss: 0.1, failLoss: 0.3,
  /** ouro e XP do navio tomado (o saque também é rolado duas vezes) */
  bonus: 1.6,
  /** tripulação repelida: o seu casco perde esta fração */
  failDmg: 0.12,
  /** segundos até tentar de novo */
  cooldown: 15,
} as const;

/** Marujos e sabres que entram na luta: o navio limita os marujos, e cada sabre arma um marujo. */
export function boardCrew(marujos: number, sabres: number, crewCap: number) {
  const crew = Math.max(0, Math.min(marujos, crewCap));
  return { crew, sabres: Math.max(0, Math.min(sabres, crew)) };
}
/** Valor de abordagem: nível do capitão + marujos + sabres (marujo armado luta por dois). */
export const boardPower = (captainLevel: number, crew: number, sabres: number) => captainLevel + crew + sabres;
/** Defesa do convés pirata. */
export const boardDefense = (pirateLevel: number) => BOARD.defBase + pirateLevel * BOARD.defPerLevel;
/** Chance de tomar o navio: valor de abordagem contra a defesa (mais o bônus de habilidade). */
export const boardChance = (power: number, defense: number, bonus = 0) =>
  Math.max(BOARD.min, Math.min(BOARD.max, power / Math.max(1, power + defense) + bonus));

/** Almirante: aparece depois de `quota` navios piratas afundados no mesmo mar, com escolta. */
/** Baía do Motim: o Capitão Motineiro vem depois de RAID.quota amotinados; o superchefe, a cada bossEvery segundos. */
export const RAID = {
  quota: 100,
  bossEvery: 6 * 3600,
  /** almirantes soltam um medalhão para cada capitão que divide a recompensa, com esta chance */
  medalDrop: 0.15,
} as const;

export const ADMIRAL = {
  quota: 25,
  /** navios piratas que vêm junto */
  escort: 3,
} as const;
