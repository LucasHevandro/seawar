// Mapas: os mares permanentes, ligados por passagens nas bordas, e os mares de
// instância (como o Mar das Brumas). Cada mar permanente exige um nível para entrar.
import { HARBOR, ISLANDS, WORLD, type Circle } from './constants.ts';
import { missionDef, type MissionKey } from './missions.ts';
import type { CoinKey } from './regions.ts';

export type MapKey = 'principal' | 'correntes' | 'tormenta' | 'sargaco' | 'degelo' | 'cinzas' | 'miragens' | 'eclipse' | 'motim' | 'brumas' | 'naufragios' | 'fenda' | 'abismo';

/** Passagem na borda: entrar no círculo leva ao mar `to`, chegando em `arrive`. */
export interface Passage { x: number; y: number; r: number; to: MapKey; arrive: { x: number; y: number } }

/** Variante do mar: manchas que mudam a velocidade de quem passa (algas prendem o casco, o degelo empurra). */
export interface SeaPatch { x: number; y: number; r: number; kind: 'algas' | 'degelo' }
export const PATCH = { algas: { mul: 0.6, name: 'Bancos de sargaço' }, degelo: { mul: 1.35, name: 'Correntes de degelo' } } as const;
/** Multiplicador de velocidade num ponto (1 = mar comum). */
export function patchMul(m: MapDef, p: { x: number; y: number }) {
  for (const z of m.patches ?? []) if (Math.hypot(p.x - z.x, p.y - z.y) < z.r) return PATCH[z.kind].mul;
  return 1;
}

/** Bioma de um mar: muda as ilhas e os enfeites da água. */
export type Biome = 'polar' | 'tropical' | 'vulcanico' | 'deserto' | 'ruinas';

export interface MapDef {
  key: MapKey;
  name: string;
  w: number; h: number;
  islands: readonly Circle[];
  /** porto seguro (null = mar sem porto) */
  harbor: Circle | null;
  /** onde os navios chegam quando não há porto */
  spawn: { x: number; y: number };
  /** mar fixo do mundo (true) ou instância temporária (false) */
  persistent: boolean;
  /** nível do capitão para entrar */
  minLevel: number;
  /** Prova de capitão exigida para entrar */
  prova?: MissionKey;
  passages: Passage[];
  /** combate entre capitães fora do porto (o mar principal usa as zonas) */
  pvp: boolean;
  /** cores da água (topo, meio, fundo) e da carta náutica (centro, borda) */
  water: [string, string, string];
  chart: [string, string];
  /** moeda regional aceita no mercado do porto (veja regions.ts) */
  coin?: CoinKey;
  /** nome feminino ("a Baía", "na Garganta") */
  g?: 'f';
  /** raide: só se entra com um Medalhão do Motim, e quem afunda lá volta ao Mar do Farol */
  raid?: true;
  /** bioma: muda as ilhas e os enfeites do mar (polar: gelo e neve; tropical: coral e água turquesa) */
  biome?: Biome;
  /** manchas que mudam a velocidade (veja SeaPatch) */
  patches?: readonly SeaPatch[];
  /** posição no mapa-múndi (coluna, linha); instâncias não aparecem */
  grid?: [number, number];
}

const SEA_W = 3200, SEA_H = 3200, MID = 1600;

export const MAPS: Record<MapKey, MapDef> = {
  principal: {
    key: 'principal', name: 'Mar do Farol', w: WORLD.w, h: WORLD.h, islands: ISLANDS, harbor: HARBOR, spawn: { x: HARBOR.x, y: HARBOR.y },
    persistent: true, minLevel: 1, pvp: true, grid: [0, 0],
    passages: [{ x: WORLD.w - 120, y: HARBOR.y, r: 110, to: 'correntes', arrive: { x: 280, y: MID } }],
    water: ['#0d4f73', '#0a4265', '#073453'], chart: ['#1d6f94', '#0b3f5c'],
  },
  correntes: {
    key: 'correntes', name: 'Mar das Correntes', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 10, prova: 'prova_travessia', pvp: true, grid: [1, 0],
    passages: [
      { x: 120, y: MID, r: 110, to: 'principal', arrive: { x: WORLD.w - 280, y: HARBOR.y } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'tormenta', arrive: { x: 280, y: MID } },
      { x: MID, y: SEA_H - 120, r: 110, to: 'sargaco', arrive: { x: MID, y: 280 } },
    ],
    // recifes e bancos de areia
    islands: [
      { x: 700, y: 700, r: 90 }, { x: 2500, y: 650, r: 110 }, { x: 2600, y: 2500, r: 85 }, { x: 750, y: 2550, r: 120 },
      { x: 1600, y: 600, r: 60 }, { x: 1600, y: 2650, r: 70 }, { x: 1050, y: 1250, r: 55 }, { x: 2150, y: 1950, r: 65 },
    ],
    water: ['#0f7a86', '#0b6672', '#075260'], chart: ['#1f9a96', '#0b4a52'], biome: 'tropical',
  },
  tormenta: {
    key: 'tormenta', name: 'Mar da Tormenta', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 20, prova: 'prova_tormenta', pvp: true, grid: [2, 0],
    passages: [
      { x: 120, y: MID, r: 110, to: 'correntes', arrive: { x: SEA_W - 280, y: MID } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'cinzas', arrive: { x: 280, y: MID } },
      { x: MID, y: SEA_H - 120, r: 110, to: 'degelo', arrive: { x: MID, y: 280 } },
    ],
    // rochedos negros
    islands: [
      { x: 600, y: 900, r: 100 }, { x: 2550, y: 800, r: 80 }, { x: 2450, y: 2450, r: 120 }, { x: 800, y: 2400, r: 90 },
      { x: 1500, y: 550, r: 70 }, { x: 1950, y: 2700, r: 60 }, { x: 1100, y: 1900, r: 55 }, { x: 2200, y: 1250, r: 60 },
    ],
    water: ['#22384c', '#1b3044', '#122334'], chart: ['#4f6c86', '#1a2a3c'], biome: 'polar',
  },
  // ---------- segunda fileira: mares ao sul da rota principal ----------
  sargaco: {
    key: 'sargaco', name: 'Mar do Sargaço', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 15, pvp: true, grid: [1, 1], biome: 'tropical',
    passages: [
      { x: MID, y: 120, r: 110, to: 'correntes', arrive: { x: MID, y: SEA_H - 280 } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'degelo', arrive: { x: 280, y: MID } },
    ],
    // atóis baixos no meio de um mar de algas
    islands: [
      { x: 650, y: 650, r: 85 }, { x: 2550, y: 620, r: 75 }, { x: 2500, y: 2550, r: 105 }, { x: 700, y: 2450, r: 90 },
      { x: 1150, y: 2050, r: 55 }, { x: 2150, y: 1100, r: 60 }, { x: 600, y: 1550, r: 50 }, { x: 1700, y: 2750, r: 60 },
    ],
    patches: [
      { x: 1000, y: 1000, r: 260, kind: 'algas' }, { x: 2250, y: 1800, r: 300, kind: 'algas' }, { x: 1500, y: 2400, r: 220, kind: 'algas' },
      { x: 2650, y: 1250, r: 180, kind: 'algas' }, { x: 420, y: 2050, r: 200, kind: 'algas' },
    ],
    water: ['#1c6b5c', '#155a4d', '#0e483d'], chart: ['#4f8a3a', '#183a22'],
  },
  degelo: {
    key: 'degelo', name: 'Mar do Degelo', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 25, pvp: true, grid: [2, 1], biome: 'polar',
    passages: [
      { x: MID, y: 120, r: 110, to: 'tormenta', arrive: { x: MID, y: SEA_H - 280 } },
      { x: 120, y: MID, r: 110, to: 'sargaco', arrive: { x: SEA_W - 280, y: MID } },
    ],
    // geleiras partidas e icebergs
    islands: [
      { x: 700, y: 700, r: 115 }, { x: 2450, y: 650, r: 95 }, { x: 2550, y: 2450, r: 120 }, { x: 650, y: 2550, r: 100 },
      { x: 1050, y: 1550, r: 60 }, { x: 2200, y: 1600, r: 65 }, { x: 1600, y: 2700, r: 70 }, { x: 1900, y: 650, r: 50 },
    ],
    patches: [
      { x: 1000, y: 2050, r: 240, kind: 'degelo' }, { x: 2300, y: 1050, r: 250, kind: 'degelo' }, { x: 2700, y: 1900, r: 200, kind: 'degelo' },
      { x: 1250, y: 900, r: 200, kind: 'degelo' },
    ],
    water: ['#2c5a78', '#234b66', '#183a52'], chart: ['#8ab4cc', '#284a62'],
  },
  cinzas: {
    key: 'cinzas', name: 'Mar das Cinzas', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 30, prova: 'prova_cinzas', pvp: true, grid: [3, 0], coin: 'obsidiana',
    passages: [
      { x: 120, y: MID, r: 110, to: 'tormenta', arrive: { x: SEA_W - 280, y: MID } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'miragens', arrive: { x: 280, y: MID } },
    ],
    // ilhas de basalto
    islands: [
      { x: 700, y: 800, r: 110 }, { x: 2500, y: 700, r: 90 }, { x: 2550, y: 2500, r: 100 }, { x: 750, y: 2450, r: 120 },
      { x: 1600, y: 520, r: 65 }, { x: 1600, y: 2720, r: 60 }, { x: 1120, y: 1500, r: 55 }, { x: 2120, y: 1720, r: 70 },
    ],
    water: ['#2a2321', '#231b19', '#181110'], chart: ['#6a4632', '#2a1710'], biome: 'vulcanico',
  },
  miragens: {
    key: 'miragens', name: 'Mar das Miragens', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 40, prova: 'prova_miragens', pvp: true, grid: [4, 0], coin: 'ambar',
    passages: [
      { x: 120, y: MID, r: 110, to: 'cinzas', arrive: { x: SEA_W - 280, y: MID } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'eclipse', arrive: { x: 280, y: MID } },
    ],
    // dunas e oásis em ilhotas de areia dourada
    islands: [
      { x: 650, y: 750, r: 115 }, { x: 2550, y: 700, r: 95 }, { x: 2500, y: 2450, r: 110 }, { x: 800, y: 2500, r: 100 },
      { x: 1600, y: 500, r: 70 }, { x: 1550, y: 2750, r: 65 }, { x: 1050, y: 1650, r: 60 }, { x: 2200, y: 1500, r: 55 },
    ],
    water: ['#1f6f78', '#185e68', '#104a55'], chart: ['#b08a48', '#4a3618'], biome: 'deserto',
  },
  eclipse: {
    key: 'eclipse', name: 'Mar do Eclipse', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 50, prova: 'prova_eclipse', pvp: true, grid: [5, 0], coin: 'estilha',
    passages: [{ x: 120, y: MID, r: 110, to: 'miragens', arrive: { x: SEA_W - 280, y: MID } }],
    // ruínas de um império afundado
    islands: [
      { x: 750, y: 700, r: 105 }, { x: 2450, y: 750, r: 120 }, { x: 2600, y: 2400, r: 90 }, { x: 700, y: 2450, r: 115 },
      { x: 1600, y: 550, r: 60 }, { x: 1650, y: 2700, r: 70 }, { x: 1150, y: 1350, r: 50 }, { x: 2100, y: 1900, r: 60 },
    ],
    water: ['#1d1830', '#171327', '#0f0c1c'], chart: ['#5a4a8a', '#1c1530'], biome: 'ruinas',
  },
  motim: {
    key: 'motim', name: 'Baía do Motim', w: 3000, h: 3000, harbor: { x: 1500, y: 2650, r: 200 }, spawn: { x: 1500, y: 2650 },
    persistent: true, raid: true, g: 'f', minLevel: 26, pvp: true,
    passages: [{ x: 1500, y: 2880, r: 100, to: 'principal', arrive: { x: HARBOR.x + 330, y: HARBOR.y + 330 } }],
    // recifes de uma baía fechada, com a saída ao sul
    islands: [
      { x: 600, y: 600, r: 120 }, { x: 2400, y: 600, r: 120 }, { x: 1500, y: 1300, r: 140 }, { x: 600, y: 1900, r: 100 },
      { x: 2400, y: 1900, r: 100 }, { x: 1000, y: 300, r: 60 }, { x: 2000, y: 300, r: 60 }, { x: 260, y: 1250, r: 70 }, { x: 2740, y: 1250, r: 70 },
    ],
    water: ['#203a36', '#19302c', '#112421'], chart: ['#6a5a3a', '#2a2014'],
  },
  brumas: {
    key: 'brumas', name: 'Mar das Brumas', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 5, pvp: false, passages: [],
    // rochedos espalhados: abrigo para fugir do morteiro e das ondas
    islands: [
      { x: 690, y: 640, r: 90 }, { x: 1760, y: 610, r: 70 }, { x: 1790, y: 1760, r: 110 }, { x: 610, y: 1790, r: 80 },
      { x: 1250, y: 330, r: 55 }, { x: 320, y: 1160, r: 60 }, { x: 2080, y: 1220, r: 65 }, { x: 1180, y: 2060, r: 50 },
    ],
    water: ['#0d4f73', '#0a4265', '#073453'], chart: ['#4b4a6e', '#24223b'],
  },
  naufragios: {
    key: 'naufragios', name: 'Cemitério de Naufrágios', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 12, pvp: false, passages: [],
    // cascos encalhados
    islands: [
      { x: 600, y: 700, r: 75 }, { x: 1800, y: 560, r: 85 }, { x: 1850, y: 1800, r: 70 }, { x: 560, y: 1700, r: 95 },
      { x: 1200, y: 380, r: 50 }, { x: 330, y: 1250, r: 55 }, { x: 2060, y: 1150, r: 60 }, { x: 1250, y: 2050, r: 65 },
    ],
    water: ['#13404a', '#0f343d', '#0a272f'], chart: ['#2f5a58', '#132a2b'],
  },
  fenda: {
    key: 'fenda', name: 'Fenda Vulcânica', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 30, pvp: false, passages: [], coin: 'obsidiana', // o Senhor da Fenda solta obsidiana
    // cones de lava esfriada
    islands: [
      { x: 650, y: 620, r: 95 }, { x: 1750, y: 650, r: 75 }, { x: 1780, y: 1780, r: 100 }, { x: 640, y: 1760, r: 85 },
      { x: 1200, y: 340, r: 55 }, { x: 340, y: 1200, r: 60 }, { x: 2060, y: 1200, r: 55 }, { x: 1200, y: 2060, r: 60 },
    ],
    water: ['#2b1c18', '#231512', '#190e0b'], chart: ['#7a3b22', '#2e140b'], biome: 'vulcanico',
  },
  abismo: {
    key: 'abismo', name: 'Garganta Abissal', g: 'f', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 35, pvp: false, passages: [],
    // paredões de uma fossa: pouco abrigo, a frota precisa se proteger junto
    islands: [
      { x: 520, y: 520, r: 80 }, { x: 1880, y: 520, r: 80 }, { x: 1880, y: 1880, r: 80 }, { x: 520, y: 1880, r: 80 },
    ],
    water: ['#0a1a2e', '#071324', '#040c18'], chart: ['#2a4a7a', '#0c1a30'],
  },
};
export const MAP_KEYS = Object.keys(MAPS) as MapKey[];
export const SEA_KEYS = MAP_KEYS.filter((k) => MAPS[k].persistent);
export const isMapKey = (k: unknown): k is MapKey => typeof k === 'string' && k in MAPS;
const SEA_ART = { m: { o: 'o', O: 'O', do: 'do', no: 'no', ao: 'ao' }, f: { o: 'a', O: 'A', do: 'da', no: 'na', ao: 'à' } } as const;
/** "no Mar das Cinzas", "na Baía do Motim"… */
export const seaName = (k: MapKey, prep: 'o' | 'O' | 'do' | 'no' | 'ao') => `${SEA_ART[MAPS[k].g ?? 'm'][prep]} ${MAPS[k].name}`;
/** Por que o capitão não pode entrar no mar (null = pode). */
export function seaBlock(k: MapKey, level: number, done: readonly MissionKey[]): string | null {
  const m = MAPS[k];
  if (level < m.minLevel) return `${seaName(k, 'O')} é para capitães a partir do nível ${m.minLevel}.`;
  if (m.prova && !done.includes(m.prova)) return `Para entrar ${seaName(k, 'no')} complete a ${missionDef(m.prova).name} (quadro de missões do porto).`;
  return null;
}
/** Mar onde um capitão pode ficar salvo: permanente e liberado para ele; senão, o mar inicial. */
export const homeSea = (k: unknown, level: number, done: readonly MissionKey[]): MapKey =>
  isMapKey(k) && MAPS[k].persistent && !seaBlock(k, level, done) ? k : 'principal';
