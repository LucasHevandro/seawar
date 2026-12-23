// Navio de capitão: o casco (com o design, se houver) e a figura de proa por cima. As folhas são feitas em
// client/tools/designs.js; enquanto a do design baixa, o casco comum aparece tingido na cor dele.
import { DESIGNS, DESIGN_KEYS, RIG_KEYS, RIGS, SHIP_KEYS, type PetKey, type DesignKey, type RigKey, type ShipModelKey } from '@seawar/shared';
import { Sprites } from './sprites.ts';

const PROAS = RIG_KEYS.filter((k) => RIGS[k].slot === 'proa');
export const designArt = (dz: DesignKey, model: string) => `dz_${dz}_${model}`;
export const designIcon = (dz: DesignKey, model: string) => `/assets/${designArt(dz, model)}_icon.webp`;
/** `_d`: a figura recortada para as velas dos navios com design. */
export const prowArt = (k: RigKey, model: string, design: boolean) => `proa_${k}_${model}${design ? '_d' : ''}`;
/** Todas as folhas que só alguns capitães usam. */
export const CAPTAIN_ART = SHIP_KEYS.flatMap((m: ShipModelKey) => [...DESIGN_KEYS.map((k) => designArt(k, m)), ...PROAS.flatMap((k) => [prowArt(k, m, false), prowArt(k, m, true)])]);

/** Mascotes: folha e miniatura feitas em client/tools/mascotes.js. */
export const petArt = (k: PetKey) => `pet_${k}`;
export const petPic = (k: PetKey) => `<img class="pet-pic" src="/assets/${petArt(k)}_icon.webp" alt="">`;

export interface CaptainLook { m: string; dz?: DesignKey | null; pr?: RigKey | null; c?: string }
/** Folhas que este navio usa agora. */
export const artOf = (s: CaptainLook) => [...(s.dz ? [designArt(s.dz, s.m)] : []), ...(s.pr ? [prowArt(s.pr, s.m, false), prowArt(s.pr, s.m, true)] : [])];

/** Desenha e devolve true; false enquanto nem o casco comum baixou. */
export function drawCaptainShip(g: CanvasRenderingContext2D, s: CaptainLook, x: number, y: number, o: { angle: number; time: number; phase?: number; scale?: number }) {
  const d = s.dz ? DESIGNS[s.dz] : null, key = s.dz ? designArt(s.dz, s.m) : '', own = !!key && Sprites.has(key);
  const ok = own ? Sprites.draw(g, key, x, y, o) : Sprites.has(s.m) && Sprites.draw(g, s.m, x, y, { ...o, tint: d?.tint ?? s.c, filter: d?.filter });
  if (ok && s.pr) { const p = prowArt(s.pr, s.m, own); if (Sprites.has(p)) Sprites.draw(g, p, x, y, o); }
  return ok;
}
