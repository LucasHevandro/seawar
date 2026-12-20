// Mapas: os mares permanentes, ligados por passagens nas bordas, e os mares de
// instância (como o Mar das Brumas). Cada mar permanente exige um nível para entrar.
import { HARBOR, ISLANDS, WORLD, type Circle } from './constants.ts';
import { missionDef, type MissionKey } from './missions.ts';

export type MapKey = 'principal' | 'correntes' | 'tormenta' | 'brumas';

/** Passagem na borda: entrar no círculo leva ao mar `to`, chegando em `arrive`. */
export interface Passage { x: number; y: number; r: number; to: MapKey; arrive: { x: number; y: number } }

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
    ],
    // recifes e bancos de areia
    islands: [
      { x: 700, y: 700, r: 90 }, { x: 2500, y: 650, r: 110 }, { x: 2600, y: 2500, r: 85 }, { x: 750, y: 2550, r: 120 },
      { x: 1600, y: 600, r: 60 }, { x: 1600, y: 2650, r: 70 }, { x: 1050, y: 1250, r: 55 }, { x: 2150, y: 1950, r: 65 },
    ],
    water: ['#0c5d66', '#0a505a', '#06404a'], chart: ['#1f8a8a', '#0b4a52'],
  },
  tormenta: {
    key: 'tormenta', name: 'Mar da Tormenta', w: SEA_W, h: SEA_H, harbor: { x: MID, y: MID, r: 240 }, spawn: { x: MID, y: MID },
    persistent: true, minLevel: 20, prova: 'prova_tormenta', pvp: true, grid: [2, 0],
    passages: [{ x: 120, y: MID, r: 110, to: 'correntes', arrive: { x: SEA_W - 280, y: MID } }],
    // rochedos negros
    islands: [
      { x: 600, y: 900, r: 100 }, { x: 2550, y: 800, r: 80 }, { x: 2450, y: 2450, r: 120 }, { x: 800, y: 2400, r: 90 },
      { x: 1500, y: 550, r: 70 }, { x: 1950, y: 2700, r: 60 }, { x: 1100, y: 1900, r: 55 }, { x: 2200, y: 1250, r: 60 },
    ],
    water: ['#1c2b3d', '#17243a', '#101b2c'], chart: ['#3b4f6b', '#18243a'],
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
};
export const MAP_KEYS = Object.keys(MAPS) as MapKey[];
export const SEA_KEYS = MAP_KEYS.filter((k) => MAPS[k].persistent);
export const isMapKey = (k: unknown): k is MapKey => typeof k === 'string' && k in MAPS;
/** Por que o capitão não pode entrar no mar (null = pode). */
export function seaBlock(k: MapKey, level: number, done: readonly MissionKey[]): string | null {
  const m = MAPS[k];
  if (level < m.minLevel) return `O ${m.name} é para capitães a partir do nível ${m.minLevel}.`;
  if (m.prova && !done.includes(m.prova)) return `Para entrar no ${m.name} complete a ${missionDef(m.prova).name} (quadro de missões do porto).`;
  return null;
}
/** Mar onde um capitão pode ficar salvo: permanente e liberado para ele; senão, o mar inicial. */
export const homeSea = (k: unknown, level: number, done: readonly MissionKey[]): MapKey =>
  isMapKey(k) && MAPS[k].persistent && !seaBlock(k, level, done) ? k : 'principal';
