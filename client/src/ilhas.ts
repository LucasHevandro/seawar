// Que desenho cada ilha e cada forte usa. Vale para o jogo, para o gerador de sprites
// (tools/bake.js) e para o teste que confere se nenhuma arte falta.
import { ISLANDS, MAPS, MAP_KEYS, TOWER, TOWER_KEYS, type MapKey, type TowerKey } from '@seawar/shared';

/** Tamanhos em que as ilhas são desenhadas (raio): o jogo ajusta um pouco para o raio de cada uma. */
export const ISLAND_SIZES = { p: 60, m: 88, g: 114 } as const;
export type IslandSize = keyof typeof ISLAND_SIZES;
export interface IslandArt { key: string; scale: number }

const sizeFor = (r: number) => (Object.keys(ISLAND_SIZES) as IslandSize[])
  .reduce((a, b) => (Math.abs(Math.log(r / ISLAND_SIZES[b])) < Math.abs(Math.log(r / ISLAND_SIZES[a])) ? b : a));
/** Desenhos diferentes de cada tamanho: três nos mares, dois nas baías e expedições. */
const variants = (sea: MapKey) => (MAPS[sea].grid ? 3 : 2);

/** Desenho da ilha `i` de um mar. O Mar do Farol tem oito ilhas próprias, no tamanho exato. */
export function islandArt(sea: MapKey, i: number): IslandArt {
  if (sea === 'principal') return { key: `island_${i % 8}`, scale: 1 };
  const all = MAPS[sea].islands, size = sizeFor(all[i]!.r);
  let n = 0; // as do mesmo tamanho se alternam: vizinhas não saem iguais
  for (let j = 0; j < i; j++) if (sizeFor(all[j]!.r) === size) n++;
  return { key: `ilha_${sea}_${size}${n % variants(sea) + 1}`, scale: all[i]!.r / ISLAND_SIZES[size] };
}
/** Todos os desenhos de ilha de um mar. */
export const seaIslandKeys = (sea: MapKey) => [...new Set((sea === 'principal' ? ISLANDS : MAPS[sea].islands).map((_, i) => islandArt(sea, i).key))];
export const ISLAND_KEYS = MAP_KEYS.filter((k) => k !== 'principal').flatMap(seaIslandKeys);

/** Desenho do forte: o velho torreão, ou a torre construída no nível em que está. */
export const fortArt = (tower?: TowerKey | null, lvl = 1) => (tower ? `forte_${tower}_${Math.max(1, Math.min(TOWER.maxLevel, lvl))}` : 'forte');
export const FORT_ART_KEYS = ['forte', ...TOWER_KEYS.flatMap((t) => Array.from({ length: TOWER.maxLevel }, (_, i) => fortArt(t, i + 1)))];
/** Pedra de cada mar: o mesmo desenho, na cor do lugar. */
export const FORT_STONE: Partial<Record<MapKey, string>> = {
  correntes: 'sepia(0.25) saturate(1.1)',
  tormenta: 'brightness(0.8) saturate(0.6)',
  cinzas: 'brightness(0.62) contrast(1.15) sepia(0.2)',
  miragens: 'sepia(0.45) saturate(1.25) brightness(1.06)',
  eclipse: 'brightness(0.7) saturate(0.5) contrast(1.05)',
};
