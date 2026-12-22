// Mapas: os mares permanentes, ligados por passagens nas bordas, e os mares de
// instância (como o Mar das Brumas). A viagem é um pedido do capitão encostado na borda. Cada mar permanente exige um nível para entrar.
import { HARBOR, ISLANDS, WORLD, type Circle } from './constants.ts';
import { missionDef, type MissionKey } from './missions.ts';
import type { CoinKey } from './regions.ts';

export type MapKey = 'principal' | 'correntes' | 'tormenta' | 'sargaco' | 'degelo' | 'cinzas' | 'miragens' | 'eclipse' | 'motim' | 'brumas' | 'naufragios' | 'fenda' | 'abismo';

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

const SEA_W = 5200, SEA_H = 5200, MID = 2600;

export const MAPS: Record<MapKey, MapDef> = {
  principal: {
    key: 'principal', name: 'Mar do Farol', w: WORLD.w, h: WORLD.h, islands: ISLANDS, harbor: HARBOR, spawn: { x: HARBOR.x, y: HARBOR.y },
    persistent: true, minLevel: 1, pvp: true, grid: [0, 0],
    passages: [{ x: WORLD.w - 120, y: HARBOR.y, r: 110, to: 'correntes', arrive: { x: 280, y: MID } }],
    water: ['#2b4446', '#213739', '#172a2b'], chart: ['#4e6a66', '#1e2e2e'],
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
      { x: 1138, y: 1138, r: 90 }, { x: 4063, y: 1056, r: 110 }, { x: 4225, y: 4063, r: 85 }, { x: 1219, y: 4144, r: 120 },
      { x: 2600, y: 975, r: 60 }, { x: 2600, y: 4306, r: 70 }, { x: 1706, y: 2031, r: 55 }, { x: 3494, y: 3169, r: 65 },
      { x: 2110, y: 3170, r: 95 }, { x: 3160, y: 2010, r: 70 }, { x: 4650, y: 2130, r: 110 }, { x: 500, y: 3070, r: 60 }, { x: 3580, y: 4790, r: 85 }, { x: 660, y: 2010, r: 55 },
    ],
    water: ['#2c4f4c', '#23423f', '#193331'], chart: ['#557a6e', '#1d3430'], biome: 'tropical',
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
      { x: 975, y: 1463, r: 100 }, { x: 4144, y: 1300, r: 80 }, { x: 3981, y: 3981, r: 120 }, { x: 1300, y: 3900, r: 90 },
      { x: 2438, y: 894, r: 70 }, { x: 3169, y: 4388, r: 60 }, { x: 1788, y: 3088, r: 55 }, { x: 3575, y: 2031, r: 60 },
      { x: 4400, y: 2880, r: 95 }, { x: 1430, y: 420, r: 70 }, { x: 530, y: 4770, r: 110 }, { x: 410, y: 3100, r: 60 }, { x: 3210, y: 3120, r: 85 }, { x: 2000, y: 1980, r: 55 },
    ],
    water: ['#2a3640', '#222d36', '#18212a'], chart: ['#56646e', '#1e262e'], biome: 'polar',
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
      { x: 1056, y: 1056, r: 85 }, { x: 4144, y: 1008, r: 75 }, { x: 4063, y: 4144, r: 105 }, { x: 1138, y: 3981, r: 90 },
      { x: 1869, y: 3331, r: 55 }, { x: 3494, y: 1788, r: 60 }, { x: 975, y: 2519, r: 50 }, { x: 2763, y: 4469, r: 60 },
      { x: 2420, y: 820, r: 95 }, { x: 4260, y: 2820, r: 70 }, { x: 2090, y: 2050, r: 110 }, { x: 3030, y: 3240, r: 60 }, { x: 4790, y: 1890, r: 85 }, { x: 3400, y: 430, r: 55 },
    ],
    patches: [
      { x: 1625, y: 1625, r: 364, kind: 'algas' }, { x: 3656, y: 2925, r: 420, kind: 'algas' }, { x: 2438, y: 3900, r: 308, kind: 'algas' },
      { x: 4306, y: 2031, r: 252, kind: 'algas' }, { x: 683, y: 3331, r: 280, kind: 'algas' },
    ],
    water: ['#2e4a3a', '#253e31', '#1a2f25'], chart: ['#5e7048', '#1e2c1c'],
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
      { x: 1138, y: 1138, r: 115 }, { x: 3981, y: 1056, r: 95 }, { x: 4144, y: 3981, r: 120 }, { x: 1056, y: 4144, r: 100 },
      { x: 1706, y: 2519, r: 60 }, { x: 3575, y: 2600, r: 65 }, { x: 2600, y: 4388, r: 70 }, { x: 3088, y: 1056, r: 50 },
      { x: 4680, y: 2170, r: 95 }, { x: 530, y: 3140, r: 70 }, { x: 580, y: 2090, r: 110 }, { x: 2020, y: 440, r: 60 }, { x: 2220, y: 1630, r: 85 }, { x: 2440, y: 3330, r: 55 },
    ],
    patches: [
      { x: 1625, y: 3331, r: 336, kind: 'degelo' }, { x: 3738, y: 1706, r: 350, kind: 'degelo' }, { x: 4388, y: 3088, r: 280, kind: 'degelo' },
      { x: 2031, y: 1463, r: 280, kind: 'degelo' },
    ],
    water: ['#34464e', '#2a3a42', '#1e2c33'], chart: ['#7a8a90', '#26343a'],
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
      { x: 1138, y: 1300, r: 110 }, { x: 4063, y: 1138, r: 90 }, { x: 4144, y: 4063, r: 100 }, { x: 1219, y: 3981, r: 120 },
      { x: 2600, y: 845, r: 65 }, { x: 2600, y: 4420, r: 60 }, { x: 1820, y: 2438, r: 55 }, { x: 3445, y: 2795, r: 70 },
      { x: 420, y: 3130, r: 95 }, { x: 4720, y: 2090, r: 70 }, { x: 440, y: 4780, r: 110 }, { x: 410, y: 430, r: 60 }, { x: 2160, y: 3400, r: 85 }, { x: 2930, y: 1840, r: 55 },
    ],
    water: ['#2a2523', '#221d1b', '#171312'], chart: ['#5e4636', '#261a14'], biome: 'vulcanico',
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
      { x: 1056, y: 1219, r: 115 }, { x: 4144, y: 1138, r: 95 }, { x: 4063, y: 3981, r: 110 }, { x: 1300, y: 4063, r: 100 },
      { x: 2600, y: 813, r: 70 }, { x: 2519, y: 4469, r: 65 }, { x: 1706, y: 2681, r: 60 }, { x: 3575, y: 2438, r: 55 },
      { x: 400, y: 3250, r: 95 }, { x: 2940, y: 3360, r: 70 }, { x: 4750, y: 2090, r: 110 }, { x: 2350, y: 1870, r: 60 }, { x: 450, y: 4770, r: 85 }, { x: 4740, y: 3080, r: 55 },
    ],
    water: ['#33483f', '#2a3c35', '#1f2e29'], chart: ['#8a7a52', '#3a301e'], biome: 'deserto',
  },
  eclipse: {
    key: 'eclipse', name: 'Mar do Eclipse', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 50, prova: 'prova_eclipse', pvp: true, grid: [5, 0], coin: 'estilha',
    passages: [{ x: 120, y: MID, r: 110, to: 'miragens', arrive: { x: SEA_W - 280, y: MID } }],
    // ruínas de um império afundado
    islands: [
      { x: 1219, y: 1138, r: 105 }, { x: 3981, y: 1219, r: 120 }, { x: 4225, y: 3900, r: 90 }, { x: 1138, y: 3981, r: 115 },
      { x: 2600, y: 894, r: 60 }, { x: 2681, y: 4388, r: 70 }, { x: 1869, y: 2194, r: 50 }, { x: 3413, y: 3088, r: 60 },
      { x: 2180, y: 3300, r: 95 }, { x: 820, y: 2710, r: 70 }, { x: 4360, y: 2680, r: 110 }, { x: 3160, y: 1940, r: 60 }, { x: 420, y: 4730, r: 85 }, { x: 4700, y: 440, r: 55 },
    ],
    water: ['#24222c', '#1c1a24', '#13121a'], chart: ['#55506a', '#1c1a26'], biome: 'ruinas',
  },
  motim: {
    key: 'motim', name: 'Baía do Motim', w: 4200, h: 4200, harbor: { x: 2100, y: 3710, r: 200 }, spawn: { x: 2100, y: 3710 },
    persistent: true, raid: true, g: 'f', minLevel: 26, pvp: true,
    passages: [{ x: 2100, y: 4080, r: 100, to: 'principal', arrive: { x: HARBOR.x + 330, y: HARBOR.y + 330 } }],
    // recifes de uma baía fechada, com a saída ao sul
    islands: [
      { x: 840, y: 840, r: 120 }, { x: 3360, y: 840, r: 120 }, { x: 2100, y: 1820, r: 140 }, { x: 840, y: 2660, r: 100 },
      { x: 3360, y: 2660, r: 100 }, { x: 1400, y: 420, r: 60 }, { x: 2800, y: 420, r: 60 }, { x: 364, y: 1750, r: 70 }, { x: 3836, y: 1750, r: 70 },
    ],
    water: ['#283632', '#202d2a', '#16211f'], chart: ['#625a42', '#262014'],
  },
  brumas: {
    key: 'brumas', name: 'Mar das Brumas', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 5, pvp: false, passages: [],
    // rochedos espalhados: abrigo para fugir do morteiro e das ondas
    islands: [
      { x: 690, y: 640, r: 90 }, { x: 1760, y: 610, r: 70 }, { x: 1790, y: 1760, r: 110 }, { x: 610, y: 1790, r: 80 },
      { x: 1250, y: 330, r: 55 }, { x: 320, y: 1160, r: 60 }, { x: 2080, y: 1220, r: 65 }, { x: 1180, y: 2060, r: 50 },
    ],
    water: ['#2b4446', '#213739', '#172a2b'], chart: ['#4e4c5e', '#22212c'],
  },
  naufragios: {
    key: 'naufragios', name: 'Cemitério de Naufrágios', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 12, pvp: false, passages: [],
    // cascos encalhados
    islands: [
      { x: 600, y: 700, r: 75 }, { x: 1800, y: 560, r: 85 }, { x: 1850, y: 1800, r: 70 }, { x: 560, y: 1700, r: 95 },
      { x: 1200, y: 380, r: 50 }, { x: 330, y: 1250, r: 55 }, { x: 2060, y: 1150, r: 60 }, { x: 1250, y: 2050, r: 65 },
    ],
    water: ['#26393a', '#1e2f30', '#152223'], chart: ['#46605a', '#162424'],
  },
  fenda: {
    key: 'fenda', name: 'Fenda Vulcânica', g: 'f', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 30, pvp: false, passages: [], coin: 'obsidiana', // o Senhor da Fenda solta obsidiana
    // cones de lava esfriada
    islands: [
      { x: 650, y: 620, r: 95 }, { x: 1750, y: 650, r: 75 }, { x: 1780, y: 1780, r: 100 }, { x: 640, y: 1760, r: 85 },
      { x: 1200, y: 340, r: 55 }, { x: 340, y: 1200, r: 60 }, { x: 2060, y: 1200, r: 55 }, { x: 1200, y: 2060, r: 60 },
    ],
    water: ['#2a201c', '#221915', '#18110e'], chart: ['#64402c', '#281810'], biome: 'vulcanico',
  },
  abismo: {
    key: 'abismo', name: 'Garganta Abissal', g: 'f', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    persistent: false, minLevel: 35, pvp: false, passages: [],
    // paredões de uma fossa: pouco abrigo, a frota precisa se proteger junto
    islands: [
      { x: 520, y: 520, r: 80 }, { x: 1880, y: 520, r: 80 }, { x: 1880, y: 1880, r: 80 }, { x: 520, y: 1880, r: 80 },
    ],
    water: ['#1a2228', '#141b20', '#0d1216'], chart: ['#3e5260', '#141c22'],
  },
};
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
export function seaBlock(k: MapKey, level: number, done: readonly MissionKey[]): string | null {
  const m = MAPS[k];
  if (level < m.minLevel) return `${seaName(k, 'O')} é para capitães a partir do nível ${m.minLevel}.`;
  if (m.prova && !done.includes(m.prova)) return `Para entrar ${seaName(k, 'no')} complete a ${missionDef(m.prova).name} (quadro de missões do porto).`;
  return null;
}
/** Mar onde um capitão pode ficar salvo: permanente e liberado para ele; senão, o mar inicial. */
export const homeSea = (k: unknown, level: number, done: readonly MissionKey[]): MapKey =>
  isMapKey(k) && MAPS[k].persistent && !seaBlock(k, level, done) ? k : 'principal';
