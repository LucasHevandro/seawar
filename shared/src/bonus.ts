// Mar das Brumas: mapa bônus em instância. O grupo entra com um bilhete,
// enfrenta ondas de criaturas e, vencendo a última, abre o baú.
import type { StockKey } from './constants.ts';
import type { MonsterKey } from './monsters.ts';

export interface BonusWave { name: string; monsters: [MonsterKey, number][] }

export const BONUS = {
  /** nível mínimo para entrar (de cada capitão que entra) */
  minLevel: 5,
  /** segundos de folga entre uma onda e a próxima */
  pause: 8,
  /** tempo total da expedição, em segundos */
  timeLimit: 8 * 60,
  /** segundos no mar depois do fim, antes de voltar ao porto */
  exitDelay: 12,
  /** vida das criaturas cresce com o grupo: × (1 + hpPerExtra × (capitães − 1)) */
  hpPerExtra: 0.5,
  /** as criaturas chegam em bando: cada uma bate mais fraco que no mar aberto */
  dmgMul: 0.5,
  waves: [
    { name: 'Vultos na névoa', monsters: [['serpe', 4]] },
    { name: 'Sombras do fundo', monsters: [['abissal', 3]] },
    { name: 'Água fervendo', monsters: [['abissal', 2], ['brasa', 1]] },
    { name: 'Cerco de brasas', monsters: [['brasa', 3]] },
    { name: 'O Guardião das Brumas', monsters: [['brasa', 1], ['guardiao', 1]] },
  ] as BonusWave[],
  chest: {
    gold: [300, 450] as [number, number],
    xp: [350, 500] as [number, number],
    /** pérolas do baú */
    pearls: [1, 2] as [number, number],
    items: [
      { item: 'foguete', chance: 1, min: 4, max: 6 },
      { item: 'mina', chance: 1, min: 2, max: 3 },
      { item: 'kit', chance: 1, min: 1, max: 1 },
      { item: 'escudo', chance: 0.35, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.25, min: 1, max: 1 },
    ] as { item: StockKey; chance: number; min: number; max: number }[],
  },
} as const;

/** Estado da expedição, como o cliente vê. */
export interface RunSnap {
  wave: number;      // onda atual (1…n); 0 antes da primeira
  waves: number;
  name: string;      // nome da onda
  left: number;      // criaturas vivas
  t: number;         // segundos restantes da expedição
  next: number;      // segundos até a próxima onda (0 durante a onda)
  st: 'pausa' | 'onda' | 'vitoria' | 'derrota';
}
