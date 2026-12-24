// Tudo o que voa: balas, arpões e foguetes, do clarão no canhão até o impacto, e o tranco nos navios.
// As posições são calculadas pelo tempo de voo (o servidor decide quando acerta); aqui é só o desenho.
import { MONSTERS, SHIP_MODELS, isMonsterKey, isShipKey, type AmmoKey, type ServerMsg, type ShipSnap } from '@seawar/shared';
import { TAU, ctx2d, offscreen, rnd } from './art.ts';
import { effects, emit, foamTile } from './fx.ts';
import { settings } from './settings.ts';
import { cam, ctx, renderPos, state, toScreen } from './state.ts';

type P3 = { x: number; y: number; z: number };
export type Ball = { kind: 'ball'; to: number; x1: number; y1: number; z1: number; x2: number; y2: number; ox: number; oy: number; t0: number; dur: number; ammo: AmmoKey; water: boolean };
export type Harpoon = { kind: 'harpoon'; color: string; mend: boolean; from: number; to: number; side: number; x1: number; y1: number; x2: number; y2: number; t0: number; fly: number; dur: number; miss?: boolean; wet?: boolean };
export type Rocket = { kind: 'rocket'; to: number; x1: number; y1: number; x2: number; y2: number; t0: number; dur: number };
export type Splash = { kind: 'splash'; x: number; y: number; h: number; lean: number; t0: number; dur: number };
export type Flash = { kind: 'flash'; x: number; y: number; z: number; ang: number; size: number; t0: number; dur: number };

const scaleOf = (i: ShipSnap) => (isMonsterKey(i.m) ? MONSTERS[i.m].scale : isShipKey(i.m) ? SHIP_MODELS[i.m].scale : 1) ?? 1;
/** Do que o alvo é feito: muda os estilhaços. */
export type Stuff = 'madeira' | 'pedra' | 'bicho';
export function stuffOf(i: ShipSnap): Stuff {
  if (i.fo) return 'pedra';
  const d = isMonsterKey(i.m) ? MONSTERS[i.m] : null;
  return d && !d.pirate && !d.admiral && i.m !== 'mercenario' ? 'bicho' : 'madeira';
}
const shown = (id: number, now: number) => { const s = state.ships.get(id); return s && !s.info.d ? renderPos(s, now) : null; };

// ---------- tranco ----------
const kicks = new Map<number, { t: number; dx: number; dy: number; roll: number }>();
const KICK_MS = 700;
/** Empurra o desenho de um navio na direção `ang` (recuo do canhão, pancada recebida). */
export function kick(id: number, ang: number, force: number) {
  if (settings.gfx.shake) kicks.set(id, { t: performance.now(), dx: Math.cos(ang) * force, dy: Math.sin(ang) * force, roll: Math.cos(ang) * Math.min(0.05, force * 0.006) });
}
/** Deslocamento e balanço de um navio agora (nulo quando está firme). */
export function kickOf(id: number, now: number) {
  const k = kicks.get(id);
  if (!k) return null;
  const p = (now - k.t) / KICK_MS;
  if (p >= 1) { kicks.delete(id); return null; }
  const push = p < 0.1 ? p / 0.1 : Math.exp(-(p - 0.1) * 6) * (1 - p);
  return { x: k.dx * push, y: k.dy * push, rot: k.roll * Math.sin(p * 13) * (1 - p) ** 2 };
}

// ---------- disparo ----------
/** Quantas balas a salva mostra: uma para cada punhado de canhões (só visual). */
export const ballsOf = (i: ShipSnap | undefined) => !i ? 1 : i.fo ? 2 : isShipKey(i.m) ? Math.max(2, Math.min(6, Math.round(SHIP_MODELS[i.m].cannons / 9))) : stuffOf(i) === 'madeira' ? 3 : 1;

/** De que lado veio o último tiro em cada navio: os estilhaços saltam de volta por ali. */
const inbound = new Map<number, number>();
export function fireSalvo(m: Extract<ServerMsg, { type: 'shot' }>) {
  const now = performance.now(), s = state.ships.get(m.from), info = s?.info, at = (s && !info!.d && renderPos(s, now)) || { x: m.x1, y: m.y1, a: 0 };
  const ang = Math.atan2(m.y2 - at.y, m.x2 - at.x), size = info ? scaleOf(info) : 1, stuff = info ? stuffOf(info) : 'madeira', fly = m.flight * 1000;
  inbound.set(m.to, ang);
  const n = effects.length > 160 ? 1 : ballsOf(info);
  // costado voltado ao alvo: as bocas ficam em linha ao longo do casco
  const side = Math.sin(ang - at.a) >= 0 ? 1 : -1, beam = at.a + side * Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) - 0.5 : 0, along = stuff === 'madeira' ? k * 78 * size : k * 26, out = stuff === 'pedra' ? 30 : 15 * size;
    const dir = stuff === 'madeira' ? beam : ang;
    const x = at.x + Math.cos(at.a) * along + Math.cos(dir) * out, y = at.y + Math.sin(at.a) * along + Math.sin(dir) * out, z = stuff === 'pedra' ? 52 * size : stuff === 'bicho' ? 20 * size : 15 * size;
    // a salva corre pelo costado; todas chegam junto com o acerto que o servidor marcou
    const lag = Math.min(fly * 0.35, i * rnd(28, 48)), ox = n > 1 ? rnd(-20, 20) : 0, oy = n > 1 ? rnd(-14, 14) : 0;
    effects.push({ kind: 'ball', to: m.to, x1: x, y1: y, z1: z, x2: m.x2 + ox, y2: m.y2 + oy, ox, oy, t0: now + lag, dur: fly - lag, ammo: m.ammo, water: stuff === 'bicho' });
    if (settings.gfx.shots) muzzle(x, y, z, stuff === 'madeira' ? beam * 0.35 + (beam + Math.atan2(Math.sin(ang - beam), Math.cos(ang - beam))) * 0.65 : ang, stuff === 'bicho', now + lag, Math.min(1.5, 0.75 + size * 0.3));
  }
  if (stuff !== 'pedra') kick(m.from, ang + Math.PI, stuff === 'bicho' ? 3 : 3 + n * 0.8);
  if (m.from === state.myId && stuff === 'madeira') cam.shake = Math.max(cam.shake, 1 + n * 0.35);
}

/** Boca do canhão: língua de fogo e um jato de fumaça que o vento leva. Criatura cospe água. */
function muzzle(x: number, y: number, z: number, ang: number, water: boolean, t0: number, size: number) {
  const c = Math.cos(ang), s = Math.sin(ang), wait = Math.max(0, t0 - performance.now()) / 1000;
  if (water) {
    if (settings.gfx.particles) for (let i = 0; i < 12; i++) { const v = rnd(50, 150), a = ang + rnd(-0.35, 0.35); emit({ type: 'foam', x, y, z, vz: rnd(20, 80), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.4, 0.7), size: rnd(1.5, 3.5), air: true, grav: 240, wait }); }
    return;
  }
  effects.push({ kind: 'flash', x, y, z, ang, size, t0, dur: 150 });
  if (!settings.gfx.particles) return;
  for (let i = 0; i < 4; i++) { // jato: rápido na saída, freia e incha
    const v = rnd(60, 230), a = ang + rnd(-0.16, 0.16);
    emit({ type: 'smoke', x: x + c * 6, y: y + s * 6, z, vz: rnd(3, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.8, 1.7), size: rnd(5, 8) * size, grow: rnd(13, 22) * size, wait });
  }
  for (let i = 0; i < 4; i++) { const v = rnd(120, 300), a = ang + rnd(-0.22, 0.22); emit({ type: 'spark', x, y, z, vz: rnd(0, 60), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.15, 0.35), size: rnd(1.5, 2.5), color: i % 2 ? '#ffd27a' : '#ff9a3c', grav: 200, wait }); }
}

export function drawFlash(e: Flash, p: number) {
  const a = 1 - p, o = toScreen(e.x, e.y, e.z), L = (20 + 26 * Math.min(1, p * 3)) * e.size, t = toScreen(e.x + Math.cos(e.ang) * L, e.y + Math.sin(e.ang) * L, e.z);
  const dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy) || 1, w = 7 * e.size * a + 1.5, nx = -dy / d * w, ny = dx / d * w;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(o.x + dx * 0.25, o.y + dy * 0.25, 30 * e.size * (0.7 + p * 0.5), 'fogo', a * 0.8);
  for (const [k, col] of [[1, `rgba(255,140,50,${0.75 * a})`], [0.62, `rgba(255,236,180,${0.95 * a})`]] as const) { // língua de fogo
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(o.x - nx * k * 0.5, o.y - ny * k * 0.5);
    ctx.quadraticCurveTo(o.x + dx * 0.45 * k + nx * k * 1.5, o.y + dy * 0.45 * k + ny * k * 1.5, o.x + dx * k, o.y + dy * k);
    ctx.quadraticCurveTo(o.x + dx * 0.45 * k - nx * k * 1.5, o.y + dy * 0.45 * k - ny * k * 1.5, o.x - nx * k * -0.5, o.y - ny * k * -0.5); ctx.fill();
  }
  ctx.restore();
}

// ---------- brilhos e fumaça prontos ----------
const GLOWS = { fogo: '255,150,60', branco: '255,240,210', verde: '110,230,110', gelo: '150,215,255', sangue: '225,50,70', ouro: '255,225,110', osso: '235,210,160', cinza: '200,130,110' } as const;
type GlowKey = keyof typeof GLOWS;
const glowTiles = new Map<GlowKey, HTMLCanvasElement>();
/** Brilho macio já desenhado uma vez: carimbar custa bem menos que um degradê por bala. */
export function glow(x: number, y: number, r: number, k: GlowKey, alpha: number) {
  let c = glowTiles.get(k);
  if (!c) {
    c = offscreen(64, 64); const g = ctx2d(c), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, `rgba(${GLOWS[k]},1)`); grd.addColorStop(0.35, `rgba(${GLOWS[k]},.45)`); grd.addColorStop(1, `rgba(${GLOWS[k]},0)`);
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64); glowTiles.set(k, c);
  }
  ctx.globalAlpha = alpha; ctx.drawImage(c, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
}
const puffs: Record<string, HTMLCanvasElement[]> = {};
/** Tufo de fumaça (quatro formas, clara ou escura), com luz por cima. */
export function puff(dark: boolean, i: number) {
  const list = puffs[String(dark)] ??= Array.from({ length: 4 }, () => {
    const c = offscreen(96, 96), g = ctx2d(c);
    for (let k = 0; k < 15; k++) {
      const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * 23, x = 48 + Math.cos(a) * d, y = 48 + Math.sin(a) * d, r = rnd(11, 22), l = (dark ? 58 : 205) + (48 - y) * (dark ? 0.7 : 1.1) + rnd(-8, 8);
      const grd = g.createRadialGradient(x, y, 0, x, y, r), rgb = dark ? `${l | 0},${l * 0.93 | 0},${l * 0.86 | 0}` : `${l | 0},${l * 0.985 | 0},${l * 0.95 | 0}`;
      grd.addColorStop(0, `rgba(${rgb},.5)`); grd.addColorStop(0.6, `rgba(${rgb},.25)`); grd.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grd; g.fillRect(0, 0, 96, 96);
    }
    return c;
  });
  return list[i & 3]!;
}

// ---------- balas ----------
/** Rastro e brilho de cada munição. Ferro só deixa um fio de fumaça. */
const LOOK: Record<string, { trail: string; glow?: GlowKey; core?: string }> = {
  ferro: { trail: '225,220,208' }, corrente: { trail: '205,214,220' }, lastro: { trail: '190,170,140' },
  brasa: { trail: '255,130,40', glow: 'fogo', core: '#ffd38a' }, peconha: { trail: '95,220,95', glow: 'verde', core: '#d6ffb8' }, sangria: { trail: '225,45,65', glow: 'sangue', core: '#ffb3bd' },
  presa: { trail: '235,212,165', glow: 'osso', core: '#fff6dc' }, geada: { trail: '160,220,255', glow: 'gelo', core: '#ffffff' }, cinza: { trail: '190,120,95', glow: 'cinza', core: '#ffc79a' }, centelha: { trail: '255,232,110', glow: 'ouro', core: '#fffde0' },
};
let ironTile: HTMLCanvasElement | null = null;
function iron(x: number, y: number, r: number) {
  if (!ironTile) {
    ironTile = offscreen(32, 32); const g = ctx2d(ironTile), grd = g.createRadialGradient(11, 10, 1, 16, 16, 15);
    grd.addColorStop(0, '#b9b4aa'); grd.addColorStop(0.3, '#5c5852'); grd.addColorStop(1, '#141312');
    g.fillStyle = grd; g.beginPath(); g.arc(16, 16, 15, 0, TAU); g.fill();
  }
  ctx.drawImage(ironTile, x - r, y - r, r * 2, r * 2);
}
/** O alvo anda enquanto a bala voa: o fim do arco acompanha. */
export function aim(e: { to: number; x2: number; y2: number; ox?: number; oy?: number }, now: number) {
  const t = shown(e.to, now);
  if (t && Math.hypot(t.x - e.x2, t.y - e.y2) < 220) { e.x2 = t.x + (e.ox ?? 0); e.y2 = t.y + (e.oy ?? 0); }
}
export function arc(e: { x1: number; y1: number; z1: number; x2: number; y2: number }, p: number, z2 = 16): P3 {
  const top = Math.max(20, Math.min(72, Math.hypot(e.x2 - e.x1, e.y2 - e.y1) * 0.17));
  return { x: e.x1 + (e.x2 - e.x1) * p, y: e.y1 + (e.y2 - e.y1) * p, z: e.z1 + (z2 - e.z1) * p + Math.sin(p * Math.PI) * top };
}
/** Rastro que afina: os pontos por onde a bala acabou de passar. */
function streak(e: Ball, p: number, rgb: string, w: number, alpha: number, ms: number) {
  const N = 6, step = ms / e.dur / N;
  let a = arc(e, p), s = toScreen(a.x, a.y, a.z);
  for (let i = 1; i <= N; i++) {
    const q = p - step * i; if (q < 0) break;
    a = arc(e, q); const b = toScreen(a.x, a.y, a.z), k = 1 - i / (N + 1);
    ctx.strokeStyle = `rgba(${rgb},${alpha * k})`; ctx.lineWidth = Math.max(0.5, w * k);
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(b.x, b.y); ctx.stroke(); s = b;
  }
}
export function drawBall(e: Ball, p: number, now: number) {
  aim(e, now);
  const at = arc(e, p), s = toScreen(at.x, at.y, at.z), parts = settings.gfx.particles;
  if (e.water) { // jato d'água da criatura
    streak(e, p, '190,230,245', 9, 0.5, 130); streak(e, p, '240,252,255', 4, 0.8, 80);
    ctx.fillStyle = 'rgba(205,238,250,.9)'; ctx.beginPath(); ctx.arc(s.x, s.y, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(s.x - 1.5, s.y - 2, 2, 0, TAU); ctx.fill();
    if (parts && Math.random() < 0.5) emit({ type: 'foam', ...at, vx: rnd(-14, 14), vy: rnd(-14, 14), vz: rnd(-10, 20), life: 0.45, size: rnd(1, 2.4), air: true, grav: 260 });
    return;
  }
  const look = LOOK[e.ammo] ?? LOOK.ferro!, r = e.ammo === 'lastro' ? 6.5 : 4.4;
  if (look.glow) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    streak(e, p, look.trail, 7, 0.55, 150); streak(e, p, look.trail, 3, 0.8, 90);
    glow(s.x, s.y, 17 + Math.sin(now / 35 + e.ox) * 2, look.glow, 0.85);
    ctx.restore();
  } else streak(e, p, look.trail, r * 1.3, 0.38, 110);
  if (e.ammo === 'corrente') { // duas balas girando, com os elos entre elas
    const g = now / 42 + e.ox, dx = Math.cos(g) * 10, dy = Math.sin(g) * 6;
    ctx.strokeStyle = '#30302e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x - dx, s.y - dy); ctx.lineTo(s.x + dx, s.y + dy); ctx.stroke();
    ctx.strokeStyle = '#c3cbd0'; ctx.lineWidth = 1.6; ctx.setLineDash([2.4, 1.8]); ctx.stroke(); ctx.setLineDash([]);
    iron(s.x - dx, s.y - dy, 3.8); iron(s.x + dx, s.y + dy, 3.8);
  } else if (e.ammo === 'presa' || e.ammo === 'geada') { // presa ou lasca de gelo, de ponta para a frente
    const b = arc(e, Math.min(1, p + 0.03)), f = toScreen(b.x, b.y, b.z);
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(f.y - s.y, f.x - s.x));
    ctx.fillStyle = look.core!; ctx.strokeStyle = e.ammo === 'geada' ? '#6fb4dc' : '#8a7348'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-3, -4.2); ctx.lineTo(-7, 0); ctx.lineTo(-3, 4.2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  } else if (look.core) { ctx.fillStyle = look.core; ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.85, 0, TAU); ctx.fill(); } else iron(s.x, s.y, r);
  if (e.ammo === 'centelha' && Math.random() < 0.7) { // faísca saltando em volta
    ctx.strokeStyle = 'rgba(255,250,200,.9)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(s.x, s.y); let x = s.x, y = s.y;
    for (let i = 0; i < 3; i++) { x += rnd(-9, 9); y += rnd(-9, 9); ctx.lineTo(x, y); } ctx.stroke();
  }
  if (!parts) return;
  if (e.ammo === 'brasa' || e.ammo === 'cinza') {
    if (Math.random() < 0.6) emit({ type: 'spark', ...at, vz: rnd(-10, 25), vx: rnd(-18, 18), vy: rnd(-18, 18), life: rnd(0.25, 0.5), size: rnd(1.5, 2.6), color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2a' });
    if (Math.random() < 0.3) emit({ type: 'smoke', ...at, vz: rnd(4, 12), vx: 0, vy: 0, life: rnd(0.5, 0.9), size: 3, grow: 9, dark: true });
  } else if (look.glow && Math.random() < 0.3) emit({ type: 'spark', ...at, vz: rnd(-30, 0), vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0.4, size: rnd(1.2, 2.2), color: look.core ?? '#fff', grav: 120 });
  else if (!look.glow && Math.random() < 0.18) emit({ type: 'smoke', ...at, vz: 3, vx: 0, vy: 0, life: 0.6, size: 2, grow: 7 });
}

// ---------- impacto ----------
const CHIPS: Record<Stuff, string[]> = { madeira: ['#8a6238', '#5d3f22', '#b08450'], pedra: ['#8d8574', '#6b6558', '#b9b09b'], bicho: ['#cfeaf2', '#8fc4d2', '#e9f8fb'] };
/** Bala no alvo: clarão, estilhaços do que ele é feito e o tranco para longe de quem atirou. */
export function impact(id: number, x: number, y: number, ammo: AmmoKey, stuff: Stuff, crit: boolean) {
  const ang = inbound.get(id) ?? rnd(0, TAU);
  inbound.delete(id);
  if (stuff !== 'pedra') kick(id, ang, crit ? 8 : 4.5);
  if (!settings.gfx.shots) return;
  const now = performance.now(), hits = crit ? 3 : 2;
  for (let h = 0; h < hits; h++) {
    const hx = x + rnd(-20, 20), hy = y + rnd(-9, 9), z = stuff === 'pedra' ? rnd(20, 60) : rnd(12, 34), wait = h * 0.06, look = LOOK[ammo] ?? LOOK.ferro!;
    effects.push({ kind: 'boom', x: hx, y: hy, z, t0: now + wait * 1000, dur: crit ? 460 : 340, ammo, size: (crit ? 1.35 : 0.95) * (stuff === 'bicho' ? 0.75 : 1) });
    if (!settings.gfx.particles) continue;
    for (let i = 0; i < 8; i++) { // estilhaços girando: caem na água e boiam um pouco
      const a = ang + Math.PI + rnd(-1.3, 1.3), v = rnd(30, 150);
      if (stuff === 'bicho') emit({ type: 'foam', x: hx, y: hy, z, vz: rnd(50, 170), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 0.9), size: rnd(1.5, 3.5), air: true, grav: 330, wait });
      else emit({ type: 'chip', x: hx, y: hy, z, vz: rnd(60, 210), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1.6, 2.6), size: rnd(2, 5.5), rot: rnd(0, TAU), vr: rnd(-16, 16), grav: 380, color: CHIPS[stuff][i % 3]!, wait });
    }
    for (let i = 0; i < 5; i++) { const a = rnd(0, TAU), v = rnd(70, 200); emit({ type: 'spark', x: hx, y: hy, z, vz: rnd(20, 130), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.2, 0.5), size: rnd(1.4, 2.6), color: look.core ?? (i % 2 ? '#ffd27a' : '#e8934a'), grav: 300, wait }); }
    if (stuff !== 'bicho') for (let i = 0; i < 4; i++) emit({ type: 'smoke', x: hx, y: hy, z, vz: rnd(14, 34), vx: Math.cos(ang) * rnd(0, 30) + rnd(-14, 14), vy: rnd(-14, 14), life: rnd(1, 1.9), size: rnd(5, 9), grow: rnd(14, 24), dark: i % 2 === 0, wait });
  }
}
export function drawBoom(e: { x: number; y: number; z: number; ammo: AmmoKey; size?: number }, p: number) {
  const s = toScreen(e.x, e.y, e.z), k = e.size ?? 1, a = 1 - p, look = LOOK[e.ammo] ?? LOOK.ferro!, g = look.glow ?? 'fogo';
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  glow(s.x, s.y, (16 + 34 * Math.sqrt(p)) * k, g, a * 0.9);
  if (p < 0.45) { // estrela do choque
    const q = 1 - p / 0.45, r = (10 + 26 * p / 0.45) * k;
    glow(s.x, s.y, r * 0.8, 'branco', q);
    ctx.strokeStyle = `rgba(255,238,200,${q * 0.9})`; ctx.lineWidth = 2.2 * q * k; ctx.beginPath();
    for (let i = 0; i < 7; i++) { const t = i / 7 * TAU + e.x, l = r * (0.7 + (i * 37 % 10) / 14); ctx.moveTo(s.x + Math.cos(t) * r * 0.3, s.y + Math.sin(t) * r * 0.3); ctx.lineTo(s.x + Math.cos(t) * l, s.y + Math.sin(t) * l); }
    ctx.stroke();
  }
  ctx.restore();
}

/** Bala na água: uma coluna que sobe, desaba e abre anéis. */
export function splash(x: number, y: number, h: number, delay = 0) {
  const now = performance.now() + delay;
  effects.push({ kind: 'splash', x, y, h, lean: rnd(-0.12, 0.12), t0: now, dur: 620 + h * 3 });
  effects.push({ kind: 'ring', x, y, r: h * 0.42, color: '#dcecf0', t0: now + 60, dur: 900 }, { kind: 'ring', x, y, r: h * 0.7, color: '#dcecf0', t0: now + 230, dur: 1100 });
  if (settings.gfx.particles) for (let i = 0; i < 10; i++) emit({ type: 'foam', x: x + rnd(-4, 4), y: y + rnd(-3, 3), z: 3, vz: rnd(1.4, 3) * h, vx: rnd(-0.5, 0.5) * h, vy: rnd(-0.4, 0.4) * h, life: rnd(0.7, 1.1), size: rnd(1.4, 3.2), air: true, grav: 6 * h, wait: delay / 1000 });
}
/** A salva errou: as balas caem em volta do casco, não em cima dele. */
export function missSplash(x: number, y: number, size: number) {
  if (!settings.gfx.shots) return;
  const a0 = rnd(0, TAU);
  for (let k = 0; k < 4; k++) { const a = a0 + k * 1.7 + rnd(-0.4, 0.4), d = rnd(72, 112) * size; splash(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(44, 76), k * 70); }
}
export function drawSplash(e: Splash, p: number) {
  const o = toScreen(e.x, e.y), up = p < 0.28 ? Math.sin(p / 0.28 * Math.PI / 2) : 1 - ((p - 0.28) / 0.72) ** 2, h = e.h * up, a = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55, N = 11;
  for (let i = 0; i < N; i++) { // manchas de espuma empilhadas: larga na água, fina e rala no alto
    const k = i / (N - 1), j = Math.sin(e.x * 7 + i * 2.4), r = e.h * (0.3 - 0.17 * k) * (0.8 + p * 0.7);
    ctx.globalAlpha = a * (1 - k * 0.55);
    ctx.drawImage(foamTile(i * 0.37 + e.h), o.x + e.lean * h * k + j * r * 0.3 - r, o.y - h * k - r * (0.9 + k * 0.4), r * 2, r * (1.6 + k * 1.3));
  }
  ctx.globalAlpha = 1;
}

// ---------- arpão ----------
export function throwHarpoon(m: Extract<ServerMsg, { type: 'harpoon' | 'mend' }>, color: string) {
  const now = performance.now(), fly = m.flight * 1000, mend = m.type === 'mend', from = shown(m.from, now), ang = Math.atan2(m.y2 - m.y1, m.x2 - m.x1);
  effects.push({ kind: 'harpoon', color, mend, from: m.from, to: m.to, side: from && Math.sin(ang - from.a) < 0 ? -1 : 1, x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, t0: now, fly, dur: fly + (mend ? 500 : 950) });
  if (mend) return;
  kick(m.from, ang + Math.PI, 2.5);
  if (settings.gfx.shots && settings.gfx.particles) for (let i = 0; i < 5; i++) { const v = rnd(30, 110), a = ang + rnd(-0.3, 0.3); emit({ type: 'smoke', x: m.x1 + Math.cos(ang) * 26, y: m.y1 + Math.sin(ang) * 26, z: 22, vz: rnd(4, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 1), size: rnd(3, 5), grow: 12 }); }
}
/** O arpão que voa para `id` cravou (ou errou e cai na água). */
export function harpoonLands(id: number, x: number, y: number, miss: boolean, stuff: Stuff) {
  const e = effects.find((h): h is Harpoon => h.kind === 'harpoon' && !h.mend && h.to === id && performance.now() - h.t0 > h.fly * 0.6);
  if (miss) { if (e) e.miss = true; return; }
  const ang = e ? Math.atan2(e.y2 - e.y1, e.x2 - e.x1) : rnd(0, TAU);
  kick(id, ang, 6);
  if (!settings.gfx.shots) return;
  splash(x + Math.cos(ang) * -16 + rnd(-6, 6), y + Math.sin(ang) * -10, 34);
  if (settings.gfx.particles) for (let i = 0; i < 8; i++) { const a = ang + Math.PI + rnd(-0.9, 0.9), v = rnd(40, 130); emit({ type: stuff === 'bicho' ? 'foam' : 'chip', x, y, z: 18, vz: rnd(50, 150), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 1), size: rnd(1.4, 3), air: true, grav: 340, color: CHIPS[stuff][i % 3]!, rot: rnd(0, TAU), vr: rnd(-12, 12) }); }
}
/** Corda entre dois pontos da tela: `sag` é a barriga e `wave` a ondulação que corre por ela. */
function rope(a: { x: number; y: number }, b: { x: number; y: number }, sag: number, wave: number, phase: number) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, N = 18;
  ctx.beginPath(); ctx.moveTo(a.x, a.y);
  for (let i = 1; i <= N; i++) { const k = i / N, env = Math.sin(k * Math.PI), w = Math.sin(k * 15 - phase) * wave * env; ctx.lineTo(a.x + dx * k + nx * w, a.y + dy * k + ny * w + env * sag); }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(38,26,14,.75)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#cdb688'; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.strokeStyle = 'rgba(94,70,38,.8)'; ctx.lineWidth = 1.7; ctx.setLineDash([1.6, 3.4]); ctx.stroke(); ctx.setLineDash([]); // trança
}
export function drawHarpoon(e: Harpoon, now: number) {
  const ship = shown(e.from, now), t = now - e.t0, q = Math.min(1, t / e.fly);
  if (ship) { // a corda sai do costado e acompanha o navio
    const dir = Math.atan2(e.y2 - ship.y, e.x2 - ship.x);
    e.x1 = ship.x + Math.cos(dir) * 18; e.y1 = ship.y + Math.sin(dir) * 18;
  }
  if (!e.miss) aim(e, now);
  const o = toScreen(e.x1, e.y1, 22), way = { x1: e.x1, y1: e.y1, z1: 22, x2: e.x2, y2: e.y2 }, end = e.miss ? 0 : 18;
  const flat = (p: number) => { const a = arc(way, p, end); a.z = 22 + (end - 22) * p + (a.z - 22 - (end - 22) * p) * 0.6; return a; }; // voa mais raso que uma bala
  let tip = flat(q), s = toScreen(tip.x, tip.y, tip.z);
  const b0 = flat(Math.max(0, q - 0.05)), back = toScreen(b0.x, b0.y, b0.z), ang = Math.atan2(s.y - back.y, s.x - back.x);
  if (q < 1) { // voo: a corda se desenrola ondulando, cada vez mais esticada
    rope(o, s, 16 * (1 - q) + 6, 7 * (1 - q * 0.6), t / 28);
    if (!e.mend) { ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - Math.cos(ang) * 46, s.y - Math.sin(ang) * 46); ctx.stroke(); ctx.lineCap = 'butt'; }
    drawTip(e, s.x, s.y, ang, 1);
    return;
  }
  const r = t - e.fly, HOLD = e.mend ? 120 : e.miss ? 120 : 520;
  if (e.miss && !e.wet) { e.wet = true; if (settings.gfx.shots) splash(e.x2, e.y2, 38); }
  if (r < HOLD) { // cravado: a corda dá o tranco e vibra até firmar
    const k = r / HOLD;
    rope(o, s, e.miss ? 10 : 2 + 5 * k, e.miss ? 1 : 6 * Math.exp(-k * 5) * Math.cos(r / 17), 0);
    if (!e.miss) drawTip(e, s.x, s.y, ang, 1, true);
    return;
  }
  // recolhe: a ponta da corda volta para o navio, frouxa
  const k = Math.min(1, (r - HOLD) / (e.dur - e.fly - HOLD)), w = 1 - k * k;
  tip = { x: e.x1 + (e.x2 - e.x1) * w, y: e.y1 + (e.y2 - e.y1) * w, z: end * w * (1 - k) + 22 * (1 - w) };
  s = toScreen(tip.x, tip.y, tip.z);
  ctx.globalAlpha = 1 - k * 0.6; rope(o, s, 14 * w, 4 * w, -t / 45); ctx.globalAlpha = 1;
}
/** Haste de madeira com ponta de ferro farpada; cravado, a ponta some dentro do alvo. */
function drawTip(e: Harpoon, x: number, y: number, ang: number, alpha: number, stuck = false) {
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = alpha;
  if (e.mend) { ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 18, 'verde', 0.9); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#9a7448'; ctx.strokeStyle = '#3a2614'; ctx.rotate(ang); ctx.fillRect(-6, -4.5, 12, 9); ctx.strokeRect(-6, -4.5, 12, 9); ctx.restore(); return; }
  ctx.rotate(ang); ctx.lineCap = 'round';
  ctx.strokeStyle = '#2c1c0e'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(-4, 0); ctx.stroke();
  ctx.strokeStyle = '#9b7042'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(230,195,140,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-31, -0.9); ctx.lineTo(-5, -0.9); ctx.stroke();
  ctx.strokeStyle = '#cdb688'; ctx.lineWidth = 1.6; ctx.beginPath(); for (const k of [-31, -28.5, -26]) { ctx.moveTo(k, -2.8); ctx.lineTo(k + 1, 2.8); } ctx.stroke(); // amarra da corda
  if (!stuck) {
    ctx.fillStyle = e.color; ctx.strokeStyle = '#23211f'; ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(3, -5.5); ctx.lineTo(-3, -7); ctx.lineTo(0, -2); ctx.lineTo(-5, -1.6); ctx.lineTo(-5, 1.6); ctx.lineTo(0, 2); ctx.lineTo(-3, 7); ctx.lineTo(3, 5.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(12, -0.8); ctx.lineTo(2, -3.8); ctx.stroke();
  }
  ctx.restore();
}

// ---------- foguete ----------
export function drawRocket(e: Rocket, p: number, now: number) {
  aim(e, now);
  const path = { ...e, z1: 24 }, k = p * p * 0.55 + p * 0.45, at = arc(path, k), nx = arc(path, Math.min(1, k + 0.02)), s = toScreen(at.x, at.y, at.z), f = toScreen(nx.x, nx.y, nx.z), ang = Math.atan2(f.y - s.y, f.x - s.x);
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang + Math.sin(now / 26) * 0.05);
  ctx.globalCompositeOperation = 'lighter'; glow(-14, 0, 20 + Math.random() * 6, 'fogo', 0.9);
  const L = rnd(16, 28); ctx.fillStyle = 'rgba(255,170,70,.85)'; ctx.beginPath(); ctx.moveTo(-11, -3.4); ctx.lineTo(-11 - L, 0); ctx.lineTo(-11, 3.4); ctx.fill();
  ctx.fillStyle = 'rgba(255,245,205,.95)'; ctx.beginPath(); ctx.moveTo(-11, -1.8); ctx.lineTo(-11 - L * 0.5, 0); ctx.lineTo(-11, 1.8); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#3b2a1a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(8, 2.5); ctx.lineTo(-30, 2.5); ctx.stroke(); // vareta
  ctx.fillStyle = '#8c3a26'; ctx.strokeStyle = '#2a140c'; ctx.lineWidth = 1; ctx.fillRect(-11, -4, 18, 8); ctx.strokeRect(-11, -4, 18, 8);
  ctx.fillStyle = '#d8b46a'; ctx.fillRect(-6, -4, 3, 8); ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(7, -5); ctx.lineTo(7, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  if (!settings.gfx.particles) return;
  emit({ type: 'smoke', ...at, vz: rnd(4, 12), vx: rnd(-8, 8), vy: rnd(-8, 8), life: rnd(0.8, 1.5), size: rnd(3, 5), grow: 16 });
  emit({ type: 'spark', ...at, vz: rnd(-20, 10), vx: rnd(-25, 25), vy: rnd(-25, 25), life: rnd(0.2, 0.4), size: 2, color: '#ffb347', grav: 120 });
}
