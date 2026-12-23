// Mapas: os mares permanentes, ligados por passagens nas bordas, e os mares de
// instância (como o Coração das Brumas). A viagem é um pedido do capitão encostado na borda. Os cinco mares da campanha
// abrem nos níveis 1, 5, 10, 20 e 30; os outros quatro, no 40.
import { CENTER, ISLANDS, WORLD, type Circle } from './constants.ts';
import { FORT, FORTS, FORT_KEYS } from './clan.ts';
import type { CoinKey } from './regions.ts';

export type MapKey = 'principal' | 'correntes' | 'tormenta' | 'sargaco' | 'degelo' | 'cinzas' | 'miragens' | 'eclipse' | 'motim' | 'brumas' | 'coracao' | 'naufragios' | 'fenda' | 'abismo';

/** Passagem: o lado do mar onde ela fica leva ao mar `to` (o círculo é só o marco na água). `arrive` é a chegada padrão. */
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
  /** meio do mar: onde os navios chegam sem passagem */
  spawn: { x: number; y: number };
  /** mar fixo do mundo (true) ou instância temporária (false) */
  persistent: boolean;
  /** nível do capitão para entrar */
  minLevel: number;
  passages: Passage[];
  /** combate livre entre capitães (o mar inicial é só contra criaturas e piratas) */
  pvp: boolean;
  /** cores da água (topo, meio, fundo) e da carta náutica (centro, borda) */
  water: [string, string, string];
  chart: [string, string];
  /** moeda regional aceita no mercado deste mar (veja regions.ts) */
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

const SEA_W = 7200, SEA_H = 7200, MID = 3600;

export const MAPS: Record<MapKey, MapDef> = {
  principal: {
    key: 'principal', name: 'Mar do Farol', w: WORLD.w, h: WORLD.h, islands: ISLANDS, spawn: { x: CENTER.x, y: CENTER.y },
    persistent: true, minLevel: 1, pvp: false, grid: [0, 0],
    passages: [{ x: WORLD.w - 120, y: CENTER.y, r: 110, to: 'brumas', arrive: { x: 280, y: MID } }],
    water: ['#2b4446', '#213739', '#172a2b'], chart: ['#4e6a66', '#1e2e2e'],
  },
  brumas: {
    key: 'brumas', name: 'Mar das Brumas', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 5, pvp: false, grid: [1, 0],
    passages: [
      { x: 120, y: MID, r: 110, to: 'principal', arrive: { x: WORLD.w - 280, y: CENTER.y } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'correntes', arrive: { x: 280, y: MID } },
    ],
    // rochedos e ruínas de faróis perdidos na névoa
    islands: [
      { x: 1500, y: 1650, r: 105 }, { x: 5700, y: 1550, r: 90 }, { x: 5550, y: 5650, r: 115 }, { x: 1620, y: 5600, r: 95 },
      { x: 3500, y: 1250, r: 65 }, { x: 3720, y: 6050, r: 60 }, { x: 2450, y: 3050, r: 60 }, { x: 4800, y: 4150, r: 70 },
      { x: 2850, y: 4550, r: 85 }, { x: 4420, y: 2700, r: 75 }, { x: 6450, y: 2850, r: 100 }, { x: 740, y: 4350, r: 65 }, { x: 4850, y: 6650, r: 80 }, { x: 860, y: 2750, r: 55 },
      { x: 450, y: 420, r: 80 }, { x: 360, y: 6720, r: 95 }, { x: 6800, y: 380, r: 65 }, { x: 6760, y: 6840, r: 85 }, { x: 2420, y: 360, r: 105 }, { x: 6620, y: 4520, r: 60 },
    ],
    water: ['#3a4a50', '#2f3d43', '#232e33'], chart: ['#6d6b7c', '#2b2a36'], biome: 'ruinas',
  },
  correntes: {
    key: 'correntes', name: 'Mar das Correntes', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 10, pvp: true, grid: [2, 0],
    passages: [
      { x: 120, y: MID, r: 110, to: 'brumas', arrive: { x: SEA_W - 280, y: MID } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'tormenta', arrive: { x: 280, y: MID } },
      { x: MID, y: SEA_H - 120, r: 110, to: 'sargaco', arrive: { x: MID, y: 280 } },
    ],
    // recifes e bancos de areia
    islands: [
      { x: 1576, y: 1576, r: 90 }, { x: 5626, y: 1462, r: 110 }, { x: 5850, y: 5626, r: 85 }, { x: 1688, y: 5738, r: 120 },
      { x: 3600, y: 1350, r: 60 }, { x: 3600, y: 5962, r: 70 }, { x: 2362, y: 2812, r: 55 }, { x: 4838, y: 4388, r: 65 },
      { x: 2922, y: 4389, r: 95 }, { x: 4375, y: 2783, r: 70 }, { x: 6438, y: 2949, r: 110 }, { x: 692, y: 4251, r: 60 }, { x: 4957, y: 6632, r: 85 }, { x: 914, y: 2783, r: 55 },
      { x: 500, y: 380, r: 70 }, { x: 320, y: 6650, r: 105 }, { x: 6850, y: 330, r: 60 }, { x: 6740, y: 6890, r: 90 }, { x: 2500, y: 320, r: 115 }, { x: 6600, y: 4480, r: 65 },
    ],
    water: ['#2c4f4c', '#23423f', '#193331'], chart: ['#557a6e', '#1d3430'], biome: 'tropical',
  },
  tormenta: {
    key: 'tormenta', name: 'Mar da Tormenta', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 20, pvp: true, grid: [3, 0],
    passages: [
      { x: 120, y: MID, r: 110, to: 'correntes', arrive: { x: SEA_W - 280, y: MID } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'cinzas', arrive: { x: 280, y: MID } },
      { x: MID, y: SEA_H - 120, r: 110, to: 'degelo', arrive: { x: MID, y: 280 } },
    ],
    // rochedos negros
    islands: [
      { x: 1350, y: 2026, r: 100 }, { x: 5738, y: 1800, r: 80 }, { x: 5512, y: 5512, r: 120 }, { x: 1800, y: 5400, r: 90 },
      { x: 3376, y: 1238, r: 70 }, { x: 4388, y: 6076, r: 60 }, { x: 2476, y: 4276, r: 55 }, { x: 4950, y: 2812, r: 60 },
      { x: 6092, y: 3988, r: 95 }, { x: 1980, y: 582, r: 70 }, { x: 734, y: 6605, r: 110 }, { x: 568, y: 4292, r: 60 }, { x: 4445, y: 4320, r: 85 }, { x: 2769, y: 2742, r: 55 },
      { x: 6740, y: 6890, r: 70 }, { x: 6850, y: 330, r: 105 }, { x: 2710, y: 6900, r: 60 }, { x: 4970, y: 350, r: 90 }, { x: 350, y: 570, r: 115 }, { x: 6830, y: 2610, r: 65 },
    ],
    water: ['#2a3640', '#222d36', '#18212a'], chart: ['#56646e', '#1e262e'], biome: 'polar',
  },
  // ---------- segunda fileira: mares ao sul da rota principal ----------
  sargaco: {
    key: 'sargaco', name: 'Mar do Sargaço', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 40, pvp: true, grid: [2, 1], biome: 'tropical',
    passages: [
      { x: MID, y: 120, r: 110, to: 'correntes', arrive: { x: MID, y: SEA_H - 280 } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'degelo', arrive: { x: 280, y: MID } },
    ],
    // atóis baixos no meio de um mar de algas
    islands: [
      { x: 1462, y: 1462, r: 85 }, { x: 5738, y: 1396, r: 75 }, { x: 5626, y: 5738, r: 105 }, { x: 1576, y: 5512, r: 90 },
      { x: 2588, y: 4612, r: 55 }, { x: 4838, y: 2476, r: 60 }, { x: 1350, y: 3488, r: 50 }, { x: 3826, y: 6188, r: 60 },
      { x: 3351, y: 1135, r: 95 }, { x: 5898, y: 3905, r: 70 }, { x: 2894, y: 2838, r: 110 }, { x: 4195, y: 4486, r: 60 }, { x: 6632, y: 2617, r: 85 }, { x: 4708, y: 595, r: 55 },
      { x: 430, y: 6820, r: 70 }, { x: 6740, y: 6890, r: 105 }, { x: 2270, y: 6900, r: 60 }, { x: 6810, y: 320, r: 90 }, { x: 500, y: 380, r: 115 }, { x: 430, y: 4560, r: 65 },
    ],
    patches: [
      { x: 2250, y: 2250, r: 504, kind: 'algas' }, { x: 5062, y: 4050, r: 582, kind: 'algas' }, { x: 3376, y: 5400, r: 426, kind: 'algas' },
      { x: 5962, y: 2812, r: 349, kind: 'algas' }, { x: 946, y: 4612, r: 388, kind: 'algas' },
    ],
    water: ['#2e4a3a', '#253e31', '#1a2f25'], chart: ['#5e7048', '#1e2c1c'],
  },
  degelo: {
    key: 'degelo', name: 'Mar do Degelo', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 40, pvp: true, grid: [3, 1], biome: 'polar',
    passages: [
      { x: MID, y: 120, r: 110, to: 'tormenta', arrive: { x: MID, y: SEA_H - 280 } },
      { x: 120, y: MID, r: 110, to: 'sargaco', arrive: { x: SEA_W - 280, y: MID } },
    ],
    // geleiras partidas e icebergs
    islands: [
      { x: 1576, y: 1576, r: 115 }, { x: 5512, y: 1462, r: 95 }, { x: 5738, y: 5512, r: 120 }, { x: 1462, y: 5738, r: 100 },
      { x: 2362, y: 3488, r: 60 }, { x: 4950, y: 3600, r: 65 }, { x: 3600, y: 6076, r: 70 }, { x: 4276, y: 1462, r: 50 },
      { x: 6480, y: 3005, r: 95 }, { x: 734, y: 4348, r: 70 }, { x: 803, y: 2894, r: 110 }, { x: 2797, y: 609, r: 60 }, { x: 3074, y: 2257, r: 85 }, { x: 3378, y: 4611, r: 55 },
      { x: 6810, y: 320, r: 70 }, { x: 6740, y: 6890, r: 105 }, { x: 500, y: 380, r: 60 }, { x: 5130, y: 6880, r: 90 }, { x: 380, y: 6840, r: 115 }, { x: 2270, y: 6900, r: 65 },
    ],
    patches: [
      { x: 2250, y: 4612, r: 465, kind: 'degelo' }, { x: 5176, y: 2362, r: 485, kind: 'degelo' }, { x: 6076, y: 4276, r: 388, kind: 'degelo' },
      { x: 2812, y: 2026, r: 388, kind: 'degelo' },
    ],
    water: ['#34464e', '#2a3a42', '#1e2c33'], chart: ['#7a8a90', '#26343a'],
  },
  cinzas: {
    key: 'cinzas', name: 'Mar das Cinzas', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 30, pvp: true, grid: [4, 0], coin: 'obsidiana',
    passages: [
      { x: 120, y: MID, r: 110, to: 'tormenta', arrive: { x: SEA_W - 280, y: MID } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'miragens', arrive: { x: 280, y: MID } },
    ],
    // ilhas de basalto
    islands: [
      { x: 1576, y: 1800, r: 110 }, { x: 5626, y: 1576, r: 90 }, { x: 5738, y: 5626, r: 100 }, { x: 1688, y: 5512, r: 120 },
      { x: 3600, y: 1170, r: 65 }, { x: 3600, y: 6120, r: 60 }, { x: 2520, y: 3376, r: 55 }, { x: 4770, y: 3870, r: 70 },
      { x: 582, y: 4334, r: 95 }, { x: 6535, y: 2894, r: 70 }, { x: 609, y: 6618, r: 110 }, { x: 568, y: 595, r: 60 }, { x: 2991, y: 4708, r: 85 }, { x: 4057, y: 2548, r: 55 },
      { x: 6850, y: 330, r: 70 }, { x: 6890, y: 6800, r: 105 }, { x: 2210, y: 370, r: 60 }, { x: 430, y: 2810, r: 90 }, { x: 4860, y: 300, r: 115 }, { x: 5130, y: 6880, r: 65 },
    ],
    water: ['#2a2523', '#221d1b', '#171312'], chart: ['#5e4636', '#261a14'], biome: 'vulcanico',
  },
  miragens: {
    key: 'miragens', name: 'Mar das Miragens', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 40, pvp: true, grid: [5, 0], coin: 'ambar',
    passages: [
      { x: 120, y: MID, r: 110, to: 'cinzas', arrive: { x: SEA_W - 280, y: MID } },
      { x: SEA_W - 120, y: MID, r: 110, to: 'eclipse', arrive: { x: 280, y: MID } },
    ],
    // dunas e oásis em ilhotas de areia dourada
    islands: [
      { x: 1462, y: 1688, r: 115 }, { x: 5738, y: 1576, r: 95 }, { x: 5626, y: 5512, r: 110 }, { x: 1800, y: 5626, r: 100 },
      { x: 3600, y: 1126, r: 70 }, { x: 3488, y: 6188, r: 65 }, { x: 2362, y: 3712, r: 60 }, { x: 4950, y: 3376, r: 55 },
      { x: 554, y: 4500, r: 95 }, { x: 4071, y: 4652, r: 70 }, { x: 6577, y: 2894, r: 110 }, { x: 3254, y: 2589, r: 60 }, { x: 623, y: 6605, r: 85 }, { x: 6563, y: 4265, r: 55 },
      { x: 6740, y: 6890, r: 70 }, { x: 6850, y: 330, r: 105 }, { x: 430, y: 320, r: 60 }, { x: 310, y: 2790, r: 90 }, { x: 2210, y: 370, r: 115 }, { x: 4860, y: 300, r: 65 },
    ],
    water: ['#33483f', '#2a3c35', '#1f2e29'], chart: ['#8a7a52', '#3a301e'], biome: 'deserto',
  },
  eclipse: {
    key: 'eclipse', name: 'Mar do Eclipse', w: SEA_W, h: SEA_H, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 40, pvp: true, grid: [6, 0], coin: 'estilha',
    passages: [{ x: 120, y: MID, r: 110, to: 'miragens', arrive: { x: SEA_W - 280, y: MID } }],
    // ruínas de um império afundado
    islands: [
      { x: 1688, y: 1576, r: 105 }, { x: 5512, y: 1688, r: 120 }, { x: 5850, y: 5400, r: 90 }, { x: 1576, y: 5512, r: 115 },
      { x: 3600, y: 1238, r: 60 }, { x: 3712, y: 6076, r: 70 }, { x: 2588, y: 3038, r: 50 }, { x: 4726, y: 4276, r: 60 },
      { x: 3018, y: 4569, r: 95 }, { x: 1135, y: 3752, r: 70 }, { x: 6037, y: 3711, r: 110 }, { x: 4375, y: 2686, r: 60 }, { x: 582, y: 6549, r: 85 }, { x: 6508, y: 609, r: 55 },
      { x: 6740, y: 6890, r: 70 }, { x: 500, y: 380, r: 105 }, { x: 5050, y: 6860, r: 60 }, { x: 6810, y: 2440, r: 90 }, { x: 2520, y: 6830, r: 115 }, { x: 4860, y: 300, r: 65 },
    ],
    water: ['#24222c', '#1c1a24', '#13121a'], chart: ['#55506a', '#1c1a26'], biome: 'ruinas',
  },
  motim: {
    key: 'motim', name: 'Baía do Motim', w: 4200, h: 4200, spawn: { x: 2100, y: 3710 },
    persistent: true, raid: true, g: 'f', minLevel: 25, pvp: true,
    passages: [{ x: 2100, y: 4080, r: 100, to: 'principal', arrive: { x: CENTER.x + 330, y: CENTER.y + 330 } }],
    // recifes de uma baía fechada, com a saída ao sul
    islands: [
      { x: 840, y: 840, r: 120 }, { x: 3360, y: 840, r: 120 }, { x: 2100, y: 1820, r: 140 }, { x: 840, y: 2660, r: 100 },
      { x: 3360, y: 2660, r: 100 }, { x: 1400, y: 420, r: 60 }, { x: 2800, y: 420, r: 60 }, { x: 364, y: 1750, r: 70 }, { x: 3836, y: 1750, r: 70 },
    ],
    water: ['#283632', '#202d2a', '#16211f'], chart: ['#625a42', '#262014'],
  },
  coracao: {
    key: 'coracao', name: 'Coração das Brumas', w: 2400, h: 2400, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 5, pvp: false, passages: [],
    // rochedos espalhados: abrigo para fugir do morteiro e das ondas
    islands: [
      { x: 690, y: 640, r: 90 }, { x: 1760, y: 610, r: 70 }, { x: 1790, y: 1760, r: 110 }, { x: 610, y: 1790, r: 80 },
      { x: 1250, y: 330, r: 55 }, { x: 320, y: 1160, r: 60 }, { x: 2080, y: 1220, r: 65 }, { x: 1180, y: 2060, r: 50 },
    ],
    water: ['#2b4446', '#213739', '#172a2b'], chart: ['#4e4c5e', '#22212c'],
  },
  naufragios: {
    key: 'naufragios', name: 'Cemitério de Naufrágios', w: 2400, h: 2400, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 10, pvp: false, passages: [],
    // cascos encalhados
    islands: [
      { x: 600, y: 700, r: 75 }, { x: 1800, y: 560, r: 85 }, { x: 1850, y: 1800, r: 70 }, { x: 560, y: 1700, r: 95 },
      { x: 1200, y: 380, r: 50 }, { x: 330, y: 1250, r: 55 }, { x: 2060, y: 1150, r: 60 }, { x: 1250, y: 2050, r: 65 },
    ],
    water: ['#26393a', '#1e2f30', '#152223'], chart: ['#46605a', '#162424'],
  },
  fenda: {
    key: 'fenda', name: 'Fenda Vulcânica', g: 'f', w: 2400, h: 2400, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 25, pvp: false, passages: [], coin: 'obsidiana', // o Senhor da Fenda solta obsidiana
    // cones de lava esfriada
    islands: [
      { x: 650, y: 620, r: 95 }, { x: 1750, y: 650, r: 75 }, { x: 1780, y: 1780, r: 100 }, { x: 640, y: 1760, r: 85 },
      { x: 1200, y: 340, r: 55 }, { x: 340, y: 1200, r: 60 }, { x: 2060, y: 1200, r: 55 }, { x: 1200, y: 2060, r: 60 },
    ],
    water: ['#2a201c', '#221915', '#18110e'], chart: ['#64402c', '#281810'], biome: 'vulcanico',
  },
  abismo: {
    key: 'abismo', name: 'Garganta Abissal', g: 'f', w: 2400, h: 2400, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 30, pvp: false, passages: [],
    // paredões de uma fossa: pouco abrigo, a frota precisa se proteger junto
    islands: [
      { x: 520, y: 520, r: 80 }, { x: 1880, y: 520, r: 80 }, { x: 1880, y: 1880, r: 80 }, { x: 520, y: 1880, r: 80 },
    ],
    water: ['#1a2228', '#141b20', '#0d1216'], chart: ['#3e5260', '#141c22'],
  },
};
// as ilhas de clã são terra como as outras; vão no fim da lista para nenhuma ilha mudar de desenho
for (const k of FORT_KEYS) { const f = FORTS[k]; MAPS[f.sea].islands = [...MAPS[f.sea].islands, { ...f.at, r: FORT.radius }]; }
// ---------- borda e viagem ----------
/** distância da borda em que o botão de viajar aparece */
export const EDGE = 150;
export type Side = 'norte' | 'sul' | 'leste' | 'oeste';
interface SeaBox { w: number; h: number }
const sideDist = (m: SeaBox, p: { x: number; y: number }): Record<Side, number> => ({ norte: p.y, sul: m.h - p.y, leste: m.w - p.x, oeste: p.x });
/** Lado do mar em que a passagem fica. */
export function passageSide(m: SeaBox, g: Passage): Side {
  const d = sideDist(m, g);
  return (Object.keys(d) as Side[]).reduce((a, b) => (d[b] < d[a] ? b : a));
}
/** Passagem do lado em que o navio está encostado (qualquer ponto daquela borda vale). */
export function passageAt(m: SeaBox & { passages: readonly Passage[] }, p: { x: number; y: number }): Passage | null {
  const d = sideDist(m, p);
  let best: Passage | null = null, bd = EDGE;
  for (const g of m.passages) { const q = d[passageSide(m, g)]; if (q <= bd) { best = g; bd = q; } }
  return best;
}
/** Onde se chega: na borda oposta do outro mar, na mesma altura em que se saiu. */
export function arrivalAt(from: MapDef, g: Passage, p: { x: number; y: number }): { x: number; y: number } {
  const to = MAPS[g.to];
  if (from.raid) return g.arrive;
  const inset = EDGE + 130, along = (v: number, a: number, b: number) => Math.min(b - 200, Math.max(200, v / a * b));
  switch (passageSide(from, g)) {
    case 'leste': return { x: inset, y: along(p.y, from.h, to.h) };
    case 'oeste': return { x: to.w - inset, y: along(p.y, from.h, to.h) };
    case 'sul': return { x: along(p.x, from.w, to.w), y: inset };
    case 'norte': return { x: along(p.x, from.w, to.w), y: to.h - inset };
  }
}

export const MAP_KEYS = Object.keys(MAPS) as MapKey[];
export const SEA_KEYS = MAP_KEYS.filter((k) => MAPS[k].persistent);
export const isMapKey = (k: unknown): k is MapKey => typeof k === 'string' && Object.hasOwn(MAPS, k);
const SEA_ART = { m: { o: 'o', O: 'O', do: 'do', no: 'no', ao: 'ao' }, f: { o: 'a', O: 'A', do: 'da', no: 'na', ao: 'à' } } as const;
/** "no Mar das Cinzas", "na Baía do Motim"… */
export const seaName = (k: MapKey, prep: 'o' | 'O' | 'do' | 'no' | 'ao') => `${SEA_ART[MAPS[k].g ?? 'm'][prep]} ${MAPS[k].name}`;
/** Por que o capitão não pode entrar no mar (null = pode). */
export function seaBlock(k: MapKey, level: number): string | null {
  const m = MAPS[k];
  return level < m.minLevel ? `${seaName(k, 'O')} é para capitães a partir do nível ${m.minLevel}.` : null;
}
/** Mar onde um capitão pode ficar salvo: permanente e liberado para ele; senão, o mar inicial. */
export const homeSea = (k: unknown, level: number): MapKey => isMapKey(k) && MAPS[k].persistent && !seaBlock(k, level) ? k : 'principal';
/** Nomes dos mares, para os textos. */
export const SEA_NAMES = Object.fromEntries(MAP_KEYS.map((k) => [k, MAPS[k].name])) as Record<MapKey, string>;
