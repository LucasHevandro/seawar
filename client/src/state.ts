// Estado do cliente e projeção da câmera.
//
// O servidor simula um mar plano (x, y). A tela mostra esse plano por uma câmera
// inclinada (padrão 45°): o eixo y do mar é achatado por K = sin(inclinação) e
// alturas (mastros, fumaça, balas no ar) sobem na tela por H = cos(inclinação).
import { type CamKey, ZOOM, settings } from './settings.ts';
import type { AccountInfo, AmmoDef, AmmoKey, Circle, MeSnap, MineSnap, RankEntry, ChartMark, ShipSnap, MapKey, Passage } from '@seawar/shared';

export interface Snap { x: number; y: number; a: number; t: number }
/** `buf`: últimas posições recebidas, na hora do servidor. */
export interface ShipView { buf: Snap[]; prev: Snap; next: Snap; info: ShipSnap; wakeT: number; seed: number }

export const state = {
  myId: null as number | null,
  myName: '',
  /** dados da conta (número, criação, próxima troca de nome) */
  acc: null as AccountInfo | null,
  world: null as { w: number; h: number } | null,
  islands: [] as readonly Circle[],
  /** mapa atual (o principal ou uma instância, como o Mar das Brumas) */
  mapKey: 'principal' as MapKey,
  /** passagens nas bordas do mar atual */
  passages: [] as Passage[],
  mapName: '',
  ammo: {} as Record<AmmoKey, AmmoDef>,
  me: null as MeSnap | null,
  /** para onde o capitão mandou navegar (null = parado ou chegou) */
  dest: null as { x: number; y: number; t: number } | null,
  /** nome do que está sob o mouse no mar: destroços, brilhos, baús e minas */
  hoverName: null as { x: number; y: number; text: string } | null,
  ships: new Map<number, ShipView>(),
  /** outros capitães na carta */
  mini: [] as ChartMark[],
  rank: [] as RankEntry[],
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
/** Teclas de câmera apertadas agora. */
export const camHeld = new Set<CamKey>();
/** Leva a câmera pelas teclas e segue o navio (presa) ou o ponto escolhido (solta). */
export function moveCam(ship: { x: number; y: number } | undefined, dt: number) {
  if (settings.prefs.camFree && !cam.look && ship) cam.look = { x: ship.x, y: ship.y }; // solta: começa no navio e fica
  if (camHeld.size) {
    cam.look ??= { x: cam.x, y: cam.y };
    let dx = (camHeld.has('camRight') ? 1 : 0) - (camHeld.has('camLeft') ? 1 : 0), dy = (camHeld.has('camDown') ? 1 : 0) - (camHeld.has('camUp') ? 1 : 0);
    if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    const v = 900 * settings.prefs.camSpeed / cam.zoom * dt; // mesma velocidade na tela, com qualquer zoom
    cam.look.x += dx * v; cam.look.y += dy * v / proj.K;
  }
  if (cam.look) {
    Object.assign(cam.look, inBounds(cam.look)); // parado na borda, não acumula caminho do lado de fora
    cam.x += (cam.look.x - cam.x) * Math.min(1, dt * 10); cam.y += (cam.look.y - cam.y) * Math.min(1, dt * 10);
  } else if (ship) { cam.x = ship.x; cam.y = ship.y; }
}
/** Parte da tela livre dos painéis (px): o navio e a seta ficam dentro dela. */
export function clearView() {
  const z = settings.ui.scale, W = canvas.width, H = canvas.height, side = Math.min(300 * z, W * 0.3);
  return { l: side, r: W - side, t: Math.min(100 * z, H * 0.2), b: H - Math.min(250 * z, H * 0.36) };
}
/** Ponto mais próximo que a câmera alcança: perto da borda do mar ela passa um pouco do limite, para o navio não sumir atrás dos painéis. */
function inBounds(p: { x: number; y: number }) {
  const w = state.world;
  if (!w) return p;
  const v = clearView(), top = Math.min(v.t + 85, canvas.height * 0.35), cx = canvas.width / 2, cy = canvas.height / 2, ky = proj.K * cam.zoom;
  return { x: Math.min(w.w - (cx - v.l) / cam.zoom, Math.max((cx - v.l) / cam.zoom, p.x)), y: Math.min(w.h - (v.b - cy) / ky, Math.max((cy - top) / ky, p.y)) };
}
export function clampCam() {
  const w = state.world;
  if (!w) return;
  // tela grande num mar pequeno: aproxima o bastante para a borda ficar no limite da tela
  const fit = Math.max(canvas.width / w.w, canvas.height / proj.K / w.h);
  cam.zoom = Math.max(Math.min(ZOOM.max, Math.max(ZOOM.min, settings.prefs.zoom)), fit);
  Object.assign(cam, inBounds(cam));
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
// ---------- ritmo ----------
// Os snapshots saem do servidor a cada 50 ms, mas chegam aos trancos (rede, abas, temporizadores).
// Em vez de usar a hora de chegada, o jogo segue o relógio do servidor um pouco atrasado: a folga
// cobre os atrasos e cresce sozinha quando a conexão piora.
const clock = { offset: null as number | null, late: 0, delay: 80 };
export function resetClock() { clock.offset = null; clock.late = 0; clock.delay = 80; }
/** Um snapshot do instante `t` (servidor) chegou em `now` (cliente). */
export function syncClock(t: number, now: number) {
  const diff = now - t;
  if (clock.offset === null || Math.abs(diff - clock.offset) > 2000) { resetClock(); clock.offset = diff; return; }
  const late = diff - clock.offset;
  if (late < 0) clock.offset = diff; // o mais rápido visto é a referência
  else clock.offset += late * 0.005; // e ela cede devagar, para acompanhar a deriva dos relógios
  clock.late = Math.max(late, clock.late * 0.985);
  // a folga muda aos poucos: mudar de uma vez faria o mar pular
  clock.delay += Math.max(-0.5, Math.min(6, 60 + Math.min(190, clock.late) - clock.delay));
}
/** Posição do navio no instante mostrado agora. */
export function renderPos(s: ShipView, now: number) {
  const b = s.buf, last = b[b.length - 1]!;
  const t = clock.offset === null ? last.t : now - clock.offset - clock.delay;
  if (t <= b[0]!.t || b.length < 2) { const p = t >= last.t ? last : b[0]!; return { x: p.x, y: p.y, a: p.a }; }
  let i = b.length - 1;
  while (i > 1 && b[i - 1]!.t > t) i--;
  const p = b[i - 1]!, n = b[i]!;
  if (Math.hypot(n.x - p.x, n.y - p.y) > 250) return { x: n.x, y: n.y, a: n.a }; // teleporte não desliza
  // passou do último: segue no mesmo rumo por um instante, em vez de parar
  const k = Math.min((t - p.t) / (n.t - p.t), 1 + 100 / (n.t - p.t));
  return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k, a: lerpAngle(p.a, n.a, Math.min(1, k)) };
}
