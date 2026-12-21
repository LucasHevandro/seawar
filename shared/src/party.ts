// Grupo de caça: capitães que navegam juntos dividem a recompensa das criaturas
// e não se ferem. O grupo vive só enquanto os capitães estão no mar (não é salvo).

export const PARTY = {
  /** capitães por grupo */
  max: 5,
  /** distância da criatura afundada para um membro receber a parte dele */
  shareRange: 1600,
  /** bônus por companheiro presente: com 3 capitães cada um leva (1 + 2 × 0,15) / 3 do total */
  bonusPerMember: 0.15,
  /** segundos até um convite vencer */
  inviteTtl: 30,
} as const;

/** Fração da recompensa de cada um quando `n` capitães do grupo estão perto. */
export const partyShare = (n: number) => (1 + PARTY.bonusPerMember * (n - 1)) / n;

/** Um capitão do grupo, como o cliente o vê. */
export interface PartyMember {
  id: number;
  n: string;   // nome
  c: string;   // cor
  lv: number;
  hp: number; mhp: number;
  x: number; y: number;
  lead: 0 | 1; // líder (pode convidar e expulsar)
  d: 0 | 1;    // afundado
  o?: 1;       // está em outro mar (fora deste mapa)
}
