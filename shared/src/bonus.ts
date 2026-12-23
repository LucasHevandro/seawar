// Mapas bônus em instância. O grupo entra junto, enfrenta ondas de
// criaturas e, vencendo a última, abre o baú. O Coração das Brumas pede um bilhete;
// os outros pedem um mapa completo, montado com peças achadas nos brilhos do mar.
import type { StockKey } from './constants.ts';
import type { MonsterKey } from './monsters.ts';
import type { CoinKey } from './regions.ts';

export interface BonusWave { name: string; monsters: [MonsterKey, number][] }

export type BonusMapKey = 'coracao' | 'naufragios' | 'fenda' | 'abismo';

export interface BonusChest {
  gold: [number, number];
  xp: [number, number];
  pearls: [number, number];
  coins?: { key: CoinKey; n: [number, number] }[];
  /** nível de cada gema do baú e a chance dela (padrão: uma 2 e uma 1) */
  gems?: [level: number, chance: number][];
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
  /** `from`: paga com as peças de outro mapa (a Fenda usa as cartas náuticas do Cemitério) */
  cost: { ticket: 'bilhete' } | { pieces: number; from?: BonusMapKey };
  /** tempo total da expedição, em segundos */
  timeLimit: number;
  waves: BonusWave[];
  chest: BonusChest;
  /** frase do baú na vitória */
  win: string;
  /** mapa de grupo: só abre com pelo menos tantos capitães do grupo no mesmo mar */
  minCrew?: number;
  /** só o capitão que abre entra, mesmo em grupo */
  solo?: true;
  /** segundos entre as ondas, se não for o padrão (dá para reparar parado) */
  pause?: number;
  /** moeda para cada capitão a cada onda vencida */
  waveCoin?: { key: CoinKey; n: number };
}

/** Regras comuns a todos os mapas bônus. */
export const BONUS_RULES = {
  /** mapa de grupo: um kit de reparo também conserta os companheiros perto, nesta fração e distância */
  kitShare: 0.5, kitRange: 600,
  /** segundos de folga entre uma onda e a próxima */
  pause: 8,
  /** segundos no mar depois do fim, antes de voltar */
  exitDelay: 12,
  /** vida das criaturas cresce com o grupo: × (1 + hpPerExtra × (capitães − 1)) */
  hpPerExtra: 0.5,
  /** as criaturas chegam em bando: cada uma bate mais fraco que no mar aberto */
  dmgMul: 0.5,
  /** contagem para partir e para sair da expedição */
  countdown: 15,
} as const;

export const BONUS_MAPS: Record<BonusMapKey, BonusDef> = {
  coracao: {
    key: 'coracao', name: 'Coração das Brumas', g: 'm', icon: '🌫️', minLevel: 5, cost: { ticket: 'bilhete' }, timeLimit: 8 * 60,
    win: 'As Brumas se abrem!',
    waves: [
      { name: 'Vultos na névoa', monsters: [['serpe', 4]] },
      { name: 'Sombras do fundo', monsters: [['abissal', 3]] },
      { name: 'Água fervendo', monsters: [['abissal', 2], ['brasa', 1]] },
      { name: 'Cerco de brasas', monsters: [['brasa', 3]] },
      { name: 'O Guardião das Brumas', monsters: [['brasa', 1], ['guardiao', 1]] },
    ],
    chest: {
      gold: [8000, 12000], xp: [2500, 3500], pearls: [200, 300],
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
    key: 'naufragios', name: 'Cemitério de Naufrágios', g: 'm', icon: '☠', minLevel: 10, cost: { pieces: 15 }, timeLimit: 25 * 60,
    win: 'O Cemitério se cala!', solo: true, pause: 16,
    waves: [
      { name: 'Velas rasgadas', monsters: [['corsario', 4]] },
      { name: 'Vultos entre os mastros', monsters: [['corsario', 3], ['saqueador', 1]] },
      { name: 'Tripulação perdida', monsters: [['saqueador', 2]] },
      { name: 'Sino sem dono', monsters: [['corsario', 2], ['saqueador', 2]] },
      { name: 'Bandeira negra', monsters: [['corsario', 1], ['saqueador', 2]] },
      { name: 'Casco contra casco', monsters: [['bucaneiro', 1]] },
      { name: 'Maré de destroços', monsters: [['saqueador', 3]] },
      { name: 'Os que não voltaram', monsters: [['corsario', 5], ['saqueador', 1]] },
      { name: 'Abordagem dos afogados', monsters: [['corsario', 3], ['saqueador', 2]] },
      { name: 'Fogo no convés', monsters: [['corsario', 4], ['saqueador', 2]] },
      { name: 'A guarda do capitão', monsters: [['saqueador', 1], ['bucaneiro', 1]] },
      { name: 'O Capitão Afogado', monsters: [['afogado', 1]] },
    ],
    chest: {
      gold: [50000, 70000], xp: [30000, 40000], pearls: [12000, 12000], coins: [{ key: 'dobrao', n: [80, 80] }], gems: [[2, 1], [3, 1], [4, 0.35]],
      items: [
        { item: 'geada', chance: 1, min: 1500, max: 2500 },
        { item: 'peconha', chance: 1, min: 800, max: 1200 },
        { item: 'arpao', chance: 1, min: 20, max: 35 },
        { item: 'kit', chance: 1, min: 1, max: 2 },
        { item: 'sabre', chance: 0.5, min: 3, max: 6 },
        { item: 'escudo', chance: 0.4, min: 1, max: 1 },
      ],
    },
  },
  fenda: {
    key: 'fenda', name: 'Fenda Vulcânica', g: 'f', icon: '🌋', minLevel: 25, cost: { pieces: 30, from: 'naufragios' }, timeLimit: 40 * 60,
    win: 'A Fenda esfria!', pause: 14, waveCoin: { key: 'selo', n: 2 },
    waves: [
      { name: 'Fumaça no horizonte', monsters: [['trovao', 3]] },
      { name: 'Saqueadores de cinza', monsters: [['incendiario', 2]] },
      { name: 'Cinzas que respiram', monsters: [['cinzenta', 2]] },
      { name: 'Água que ferve', monsters: [['devoradora', 2]] },
      { name: 'Comboio em chamas', monsters: [['incendiario', 3]] },
      { name: 'Rio de lava', monsters: [['vulcanica', 2]] },
      { name: 'O chão treme', monsters: [['colosso', 2]] },
      { name: 'Os que queimaram', monsters: [['naufrago', 1], ['incendiario', 1]] },
      { name: 'Relâmpago na fumaça', monsters: [['trovao', 3], ['cinzenta', 1]] },
      { name: 'Garganta de fogo', monsters: [['vulcanica', 2], ['devoradora', 1]] },
      { name: 'Velas de brasa', monsters: [['naufrago', 1], ['trovao', 1]] },
      { name: 'Pele de obsidiana', monsters: [['tita', 1], ['cinzenta', 1]] },
      { name: 'A última frota', monsters: [['naufrago', 1], ['incendiario', 2]] },
      { name: 'Guarda da Fenda', monsters: [['tita', 1], ['colosso', 1]] },
      { name: 'O Senhor da Fenda', monsters: [['senhor_fenda', 1], ['vulcanica', 1]] },
    ],
    chest: {
      gold: [160000, 200000], xp: [120000, 150000], pearls: [32000, 32000], gems: [[5, 1], [6, 0.5]],
      coins: [{ key: 'dobrao', n: [650, 650] }, { key: 'planta', n: [1, 1] }, { key: 'selo', n: [10, 15] }],
      items: [
        { item: 'cinza', chance: 1, min: 1500, max: 2500 },
        { item: 'kit', chance: 1, min: 2, max: 3 },
        { item: 'escudo', chance: 1, min: 1, max: 2 },
        { item: 'arpao', chance: 1, min: 30, max: 50 },
        { item: 'amuleto', chance: 0.5, min: 2, max: 4 },
      ],
    },
  },
  abismo: {
    key: 'abismo', name: 'Garganta Abissal', g: 'f', icon: '🌀', minLevel: 30, cost: { pieces: 8 }, timeLimit: 15 * 60,
    win: 'A Garganta se fecha!', minCrew: 3, waveCoin: { key: 'selo', n: 4 },
    waves: [
      { name: 'Olhos no escuro', monsters: [['cinzenta', 4], ['devoradora', 2]] },
      { name: 'A maré sobe', monsters: [['vulcanica', 3], ['colosso', 2]] },
      { name: 'Guarda da rainha', monsters: [['tita', 2], ['vulcanica', 2], ['cinzenta', 2]] },
      { name: 'Paredes que mordem', monsters: [['tita', 3], ['colosso', 2]] },
      { name: 'A Rainha do Abismo', monsters: [['rainha_abismo', 1], ['cinzenta', 3]] },
    ],
    chest: {
      gold: [250000, 320000], xp: [180000, 230000], pearls: [9000, 12000], coins: [{ key: 'selo', n: [25, 35] }],
      items: [
        { item: 'kit', chance: 1, min: 3, max: 4 },
        { item: 'escudo', chance: 1, min: 2, max: 3 },
        { item: 'medalhao', chance: 0.5, min: 1, max: 1 },
        { item: 'placa', chance: 0.5, min: 20, max: 40 },
      ],
    },
  },
};
const ART = { m: { o: 'o', do: 'do', no: 'no' }, f: { o: 'a', do: 'da', no: 'na' } } as const;
/** "o Coração das Brumas", "da Fenda Vulcânica", "no Cemitério de Naufrágios"… */
export const bonusName = (k: BonusMapKey, prep: 'o' | 'do' | 'no' = 'o') => `${ART[BONUS_MAPS[k].g][prep]} ${BONUS_MAPS[k].name}`;
export const BONUS_KEYS = Object.keys(BONUS_MAPS) as BonusMapKey[];
export const isBonusKey = (k: unknown): k is BonusMapKey => typeof k === 'string' && Object.hasOwn(BONUS_MAPS, k);
/** Mapas que se abrem com peças. */
export const PIECE_MAPS = BONUS_KEYS.filter((k) => 'pieces' in BONUS_MAPS[k].cost);
/** De qual mapa são as peças que abrem este. */
export const pieceOf = (k: BonusMapKey): BonusMapKey => { const c = BONUS_MAPS[k].cost; return ('pieces' in c && c.from) || k; };
/** Tipos de peça que existem no jogo. */
export const PIECE_KINDS = PIECE_MAPS.filter((k) => pieceOf(k) === k);
export const piecesNeeded = (k: BonusMapKey) => { const c = BONUS_MAPS[k].cost; return 'pieces' in c ? c.pieces : 0; };

/** Coração das Brumas (atalho: as regras comuns e o mapa do bilhete). */
export const BONUS = { ...BONUS_RULES, ...BONUS_MAPS.coracao };

// ---------- peças de mapa ----------
export type Pieces = Record<BonusMapKey, number>;
export const MAX_PIECES = 300;
export const NO_PIECES: Pieces = { coracao: 0, naufragios: 0, fenda: 0, abismo: 0 };
export function normalizePieces(raw: unknown): Pieces {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out = { ...NO_PIECES };
  for (const k of PIECE_KINDS) out[k] = Math.max(0, Math.min(MAX_PIECES, Math.floor(Number(r[k]) || 0)));
  return out;
}

/** Brilhos no mar: passar por cima dá uma peça de mapa (de um mapa liberado para o seu nível). */
export const GLINT = {
  /** quantos brilhos boiam em cada mar permanente */
  perSea: 11,
  /** distância para pegar */
  pickup: 70,
  /** segundos até um brilho novo aparecer depois de pego */
  respawn: [40, 80] as [number, number],
  /** sem mapa liberado no nível: o brilho vira um punhado de ouro */
  gold: [300, 600] as [number, number],
} as const;

/**
 * Cartas náuticas: abrem o Cemitério de Naufrágios (15) e a Fenda Vulcânica (30). Vêm da caça nos mares de nível 10 em diante e de parte dos
 * brilhos; a meta é uma entrada por hora de caça.
 */
export const CARTAS = { minLevel: 10, hunt: 0.1, glint: 0.3 } as const;

/** Destroços boiando: passar por cima recolhe ouro e o que sobrou no porão (mais nos mares de nível alto). */
export const WRECK = {
  perSea: 14,
  pickup: 80,
  respawn: [60, 120] as [number, number],
  /** ouro: base mais tanto por nível mínimo do mar */
  gold: [1200, 2600] as [number, number], goldPerLevel: 50,
  /** chance de cada achado */
  kit: 0.35, marujo: 0.3, ammo: 0.3,
} as const;

/** Expedição parada no meio, guardada com quem a abriu: ondas já vencidas e segundos que restam. Retomar não custa nada. */
export interface SavedRun { w: number; t: number }
export type SavedRuns = Partial<Record<BonusMapKey, SavedRun>>;
/** Limpa o que vem do banco. */
export function normalizeRuns(raw: unknown): SavedRuns {
  const out: SavedRuns = {}, o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, Partial<SavedRun> | null>;
  for (const k of BONUS_KEYS) {
    const r = Object.hasOwn(o, k) ? o[k] : null, w = Math.floor(Number(r?.w)), t = Math.floor(Number(r?.t));
    if (w >= 0 && w < BONUS_MAPS[k].waves.length && t > 0) out[k] = { w, t: Math.min(t, BONUS_MAPS[k].timeLimit) };
  }
  return out;
}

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
