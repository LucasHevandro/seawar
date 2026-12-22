// Estado do cliente e projeção da câmera.
//
// O servidor simula um mar plano (x, y). A tela mostra esse plano por uma câmera
// inclinada (padrão 45°): o eixo y do mar é achatado por K = sin(inclinação) e
// alturas (mastros, fumaça, balas no ar) sobem na tela por H = cos(inclinação).
import { ZOOM, settings } from './settings.ts';
import type { AmmoDef, AmmoKey, Circle, MeSnap, MineSnap, MiniEntry, ShipSnap, MapKey, Passage } from '@seawar/shared';

export interface Snap { x: number; y: number; a: number; t: number }
export interface ShipView { prev: Snap; next: Snap; info: ShipSnap; wakeT: number; seed: number }

export const state = {
  myId: null as number | null,
  myName: '',
  world: null as { w: number; h: number } | null,
  islands: [] as readonly Circle[],
  harbor: null as Circle | null,
  /** mapa atual (o principal ou uma instância, como o Mar das Brumas) */
  mapKey: 'principal' as MapKey,
  /** passagens nas bordas do mar atual */
  passages: [] as Passage[],
  mapName: '',
  ammo: {} as Record<AmmoKey, AmmoDef>,
  me: null as MeSnap | null,
  ships: new Map<number, ShipView>(),
  mini: [] as MiniEntry[],
  /** minas na água por perto */
  mines: [] as MineSnap[],
  /** brilhos com peças de mapa por perto: [id, x, y] */
  glints: [] as [number, number, number][],
  wrecks: [] as [number, number, number][],
  /** chefão vivo no mar (para a carta náutica) */
  boss: null as [number, number] | null,
  online: 0,
  hoverId: null as number | null,
};

export const canvas = document.getElementById('c') as HTMLCanvasElement;
export const ctx = canvas.getContext('2d')!;

export const cam = {
  x: 2000, y: 2000, shake: 0, sx: 0, sy: 0,
  /** escala da visão (roda do mouse): menor = vê mais mar */
  zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, settings.prefs.zoom)),
  /** ponto olhado pela carta náutica (null = segue o navio) */
  look: null as { x: number; y: number } | null,
};
export function setZoom(z: number) {
  cam.zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, z));
  settings.prefs.zoom = cam.zoom;
  localStorage.setItem('seawar-config', JSON.stringify(settings));
}
/** Prende a câmera ao mar: a tela nunca mostra além da borda (nem espiando pela carta). */
export function clampCam() {
  const w = state.world;
  if (!w) return;
  // tela grande num mar pequeno: aproxima o bastante para a borda ficar no limite da tela
  const fit = Math.max(canvas.width / w.w, canvas.height / proj.K / w.h);
  cam.zoom = Math.max(Math.min(ZOOM.max, Math.max(ZOOM.min, settings.prefs.zoom)), fit);
  const hw = canvas.width / 2 / cam.zoom, hh = canvas.height / 2 / proj.K / cam.zoom;
  cam.x = Math.min(w.w - hw, Math.max(hw, cam.x)); cam.y = Math.min(w.h - hh, Math.max(hh, cam.y));
}
/** Ponto da tela sem o zoom (o mundo é desenhado com escala em volta do centro). */
export const unzoom = (sx: number, sy: number) => ({
  x: (sx - canvas.width / 2) / cam.zoom + canvas.width / 2,
  y: (sy - canvas.height / 2) / cam.zoom + canvas.height / 2,
});
export const proj = {
  K: Math.sin(Math.PI / 4),
  H: Math.cos(Math.PI / 4),
  setElevation(deg: number) {
    this.K = Math.sin(deg * Math.PI / 180);
    this.H = Math.cos(deg * Math.PI / 180);
  },
};

export const toScreen = (x: number, y: number, z = 0) => ({
  x: x - cam.x + canvas.width / 2 + cam.sx,
  y: (y - cam.y) * proj.K + canvas.height / 2 - z * proj.H + cam.sy,
});
export const toWorld = (sx0: number, sy0: number) => {
  const { x: sx, y: sy } = unzoom(sx0, sy0);
  return { x: sx - canvas.width / 2 + cam.x, y: (sy - canvas.height / 2) / proj.K + cam.y };
};
/** Abre um contexto em que se desenha no plano do mar com coordenadas do mundo. Feche com ctx.restore(). */
export function groundBegin() {
  ctx.save();
  ctx.translate(canvas.width / 2 + cam.sx, canvas.height / 2 + cam.sy);
  ctx.scale(1, proj.K);
  ctx.translate(-cam.x, -cam.y);
}

export function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
/** Interpola entre os dois últimos snapshots (renderiza um tick "no passado"). */
export function renderPos(s: ShipView, now: number) {
  const span = s.next.t - s.prev.t;
  const k = span > 0 ? Math.min(1, Math.max(0, (now - s.next.t) / span)) : 1;
  return { x: s.prev.x + (s.next.x - s.prev.x) * k, y: s.prev.y + (s.next.y - s.prev.y) * k, a: lerpAngle(s.prev.a, s.next.a, k) };
}
