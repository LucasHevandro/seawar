// Mapas bônus em instância. O grupo entra a partir do porto, enfrenta ondas de
// criaturas e, vencendo a última, abre o baú. O Mar das Brumas pede um bilhete;
// os outros pedem um mapa completo, montado com peças achadas nos brilhos do mar.
import type { StockKey } from './constants.ts';
import type { MonsterKey } from './monsters.ts';
import type { CoinKey } from './regions.ts';

export interface BonusWave { name: string; monsters: [MonsterKey, number][] }

export type BonusMapKey = 'brumas' | 'naufragios' | 'fenda';

export interface BonusChest {
  gold: [number, number];
  xp: [number, number];
  pearls: [number, number];
  crystals: number;
  coins?: { key: CoinKey; n: [number, number] };
  items: { item: StockKey; chance: number; min: number; max: number }[];
}

export interface BonusDef {
  key: BonusMapKey;
  name: string;
  /** gênero do nome, para "o/a", "do/da", "no/na" */
  g: 'm' | 'f';
  /** ícone na barra e no placar */
  icon: string;
  /** nível mínimo para entrar (de cada capitão que entra) */
  minLevel: number;
  /** o que abre a expedição: um bilhete do estoque ou um mapa completo de peças */
  cost: { ticket: 'bilhete' } | { pieces: number };
  /** tempo total da expedição, em segundos */
  timeLimit: number;
  waves: BonusWave[];
  chest: BonusChest;
  /** frase do baú na vitória */
  win: string;
}

/** Regras comuns a todos os mapas bônus. */
export const BONUS_RULES = {
  /** segundos de folga entre uma onda e a próxima */
  pause: 8,
  /** segundos no mar depois do fim, antes de voltar ao porto */
  exitDelay: 12,
  /** vida das criaturas cresce com o grupo: × (1 + hpPerExtra × (capitães − 1)) */
  hpPerExtra: 0.5,
  /** as criaturas chegam em bando: cada uma bate mais fraco que no mar aberto */
  dmgMul: 0.5,
  /** contagem para partir do porto e para sair da expedição */
  countdown: 15,
} as const;

export const BONUS_MAPS: Record<BonusMapKey, BonusDef> = {
  brumas: {
    key: 'brumas', name: 'Mar das Brumas', g: 'm', icon: '🌫️', minLevel: 5, cost: { ticket: 'bilhete' }, timeLimit: 8 * 60,
    win: 'As Brumas se abrem!',
    waves: [
      { name: 'Vultos na névoa', monsters: [['serpe', 4]] },
      { name: 'Sombras do fundo', monsters: [['abissal', 3]] },
      { name: 'Água fervendo', monsters: [['abissal', 2], ['brasa', 1]] },
      { name: 'Cerco de brasas', monsters: [['brasa', 3]] },
      { name: 'O Guardião das Brumas', monsters: [['brasa', 1], ['guardiao', 1]] },
    ],
    chest: {
      gold: [300, 450], xp: [350, 500], pearls: [1, 2], crystals: 3,
      items: [
        { item: 'foguete', chance: 1, min: 4, max: 6 },
        { item: 'mina', chance: 1, min: 2, max: 3 },
        { item: 'kit', chance: 1, min: 1, max: 1 },
        { item: 'escudo', chance: 0.35, min: 1, max: 1 },
        { item: 'bilhete', chance: 0.25, min: 1, max: 1 },
      ],
    },
  },
  naufragios: {
    key: 'naufragios', name: 'Cemitério de Naufrágios', g: 'm', icon: '☠', minLevel: 12, cost: { pieces: 6 }, timeLimit: 9 * 60,
    win: 'O Cemitério se cala!',
    waves: [
      { name: 'Velas rasgadas', monsters: [['corsario', 4]] },
      { name: 'Tripulação perdida', monsters: [['saqueador', 3]] },
      { name: 'Bandeira negra', monsters: [['saqueador', 2], ['bucaneiro', 2]] },
      { name: 'Abordagem dos afogados', monsters: [['bucaneiro', 3]] },
      { name: 'O Capitão Afogado', monsters: [['bucaneiro', 1], ['afogado', 1]] },
    ],
    chest: {
      gold: [700, 1000], xp: [800, 1000], pearls: [2, 3], crystals: 5,
      items: [
        { item: 'arpao', chance: 1, min: 20, max: 35 },
        { item: 'mina', chance: 1, min: 2, max: 4 },
        { item: 'kit', chance: 1, min: 1, max: 2 },
        { item: 'sabre', chance: 0.5, min: 3, max: 6 },
        { item: 'escudo', chance: 0.4, min: 1, max: 1 },
      ],
    },
  },
  fenda: {
    key: 'fenda', name: 'Fenda Vulcânica', g: 'f', icon: '🌋', minLevel: 30, cost: { pieces: 6 }, timeLimit: 10 * 60,
    win: 'A Fenda esfria!',
    waves: [
      { name: 'Fumaça no horizonte', monsters: [['trovao', 4]] },
      { name: 'Cinzas que respiram', monsters: [['cinzenta', 3]] },
      { name: 'Rio de lava', monsters: [['devoradora', 2], ['vulcanica', 1]] },
      { name: 'O chão treme', monsters: [['colosso', 2], ['vulcanica', 1]] },
      { name: 'O Senhor da Fenda', monsters: [['tita', 1], ['senhor_fenda', 1]] },
    ],
    chest: {
      gold: [2000, 2800], xp: [2000, 2500], pearls: [4, 6], crystals: 9, coins: { key: 'obsidiana', n: [12, 18] },
      items: [
        { item: 'kit', chance: 1, min: 2, max: 3 },
        { item: 'escudo', chance: 1, min: 1, max: 2 },
        { item: 'presa', chance: 0.5, min: 20, max: 40 },
        { item: 'amuleto', chance: 0.5, min: 2, max: 4 },
      ],
    },
  },
};
const ART = { m: { o: 'o', do: 'do', no: 'no' }, f: { o: 'a', do: 'da', no: 'na' } } as const;
/** "o Mar das Brumas", "da Fenda Vulcânica", "no Cemitério de Naufrágios"… */
export const bonusName = (k: BonusMapKey, prep: 'o' | 'do' | 'no' = 'o') => `${ART[BONUS_MAPS[k].g][prep]} ${BONUS_MAPS[k].name}`;
export const BONUS_KEYS = Object.keys(BONUS_MAPS) as BonusMapKey[];
export const isBonusKey = (k: unknown): k is BonusMapKey => typeof k === 'string' && k in BONUS_MAPS;
/** Mapas montados com peças (os que aparecem nos brilhos). */
export const PIECE_MAPS = BONUS_KEYS.filter((k) => 'pieces' in BONUS_MAPS[k].cost);
export const piecesNeeded = (k: BonusMapKey) => { const c = BONUS_MAPS[k].cost; return 'pieces' in c ? c.pieces : 0; };

/** Mar das Brumas (atalho: as regras comuns e o mapa do bilhete). */
export const BONUS = { ...BONUS_RULES, ...BONUS_MAPS.brumas };

// ---------- peças de mapa ----------
export type Pieces = Record<BonusMapKey, number>;
export const MAX_PIECES = 99;
export const NO_PIECES: Pieces = { brumas: 0, naufragios: 0, fenda: 0 };
export function normalizePieces(raw: unknown): Pieces {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out = { ...NO_PIECES };
  for (const k of PIECE_MAPS) out[k] = Math.max(0, Math.min(MAX_PIECES, Math.floor(Number(r[k]) || 0)));
  return out;
}

/** Brilhos no mar: passar por cima dá uma peça de mapa (de um mapa liberado para o seu nível). */
export const GLINT = {
  /** quantos brilhos boiam em cada mar permanente */
  perSea: 4,
  /** distância para pegar */
  pickup: 70,
  /** segundos até um brilho novo aparecer depois de pego */
  respawn: [40, 80] as [number, number],
  /** sem mapa liberado no nível: o brilho vira um punhado de ouro */
  gold: [30, 60] as [number, number],
} as const;

/** Estado da expedição, como o cliente vê. */
export interface RunSnap {
  /** mapa bônus */
  k: BonusMapKey;
  wave: number;      // onda atual (1…n); 0 antes da primeira
  waves: number;
  name: string;      // nome da onda
  left: number;      // criaturas vivas
  t: number;         // segundos restantes da expedição
  next: number;      // segundos até a próxima onda (0 durante a onda)
  st: 'pausa' | 'onda' | 'vitoria' | 'derrota';
}
