// Mapas: o mar principal (com o porto) e os mares de instância, como o Mar das Brumas.
import { HARBOR, ISLANDS, WORLD, type Circle } from './constants.ts';

export type MapKey = 'principal' | 'brumas';
export interface MapDef {
  key: MapKey;
  name: string;
  w: number; h: number;
  islands: readonly Circle[];
  /** porto seguro (null = mar sem porto) */
  harbor: Circle | null;
  /** onde os navios chegam quando não há porto */
  spawn: { x: number; y: number };
}

export const MAPS: Record<MapKey, MapDef> = {
  principal: { key: 'principal', name: 'Mar principal', w: WORLD.w, h: WORLD.h, islands: ISLANDS, harbor: HARBOR, spawn: { x: HARBOR.x, y: HARBOR.y } },
  brumas: {
    key: 'brumas', name: 'Mar das Brumas', w: 2400, h: 2400, harbor: null, spawn: { x: 1200, y: 1200 },
    // rochedos espalhados: abrigo para fugir do morteiro e das ondas
    islands: [
      { x: 690, y: 640, r: 90 }, { x: 1760, y: 610, r: 70 }, { x: 1790, y: 1760, r: 110 }, { x: 610, y: 1790, r: 80 },
      { x: 1250, y: 330, r: 55 }, { x: 320, y: 1160, r: 60 }, { x: 2080, y: 1220, r: 65 }, { x: 1180, y: 2060, r: 50 },
    ],
  },
};
export const isMapKey = (k: unknown): k is MapKey => typeof k === 'string' && k in MAPS;
