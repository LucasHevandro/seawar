// Partículas (x, y no mar; z = altura) e efeitos com duração.
import type { AmmoKey } from '@seawar/shared';
import { TAU, ctx2d, offscreen, rnd } from './art.ts';
import { ctx, toScreen } from './state.ts';
import { settings } from './settings.ts';
import { play } from './audio.ts';
import { type Ball, type Flash, type Harpoon, type Rocket, type Splash, arc, drawBall, drawBoom, drawFlash, drawHarpoon, drawRocket, drawSplash, puff } from './tiros.ts';

type PType = 'wake' | 'foam' | 'debris' | 'smoke' | 'spark' | 'chip';
interface Particle {
  type: PType; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  age: number; life: number; size: number;
  air?: boolean; grav?: number; grow?: number; dark?: boolean; color?: string; rot?: number; vr?: number;
  /** segundos até aparecer (salva em sequência) */
  wait?: number;
}
type ParticleInit = Omit<Particle, 'age' | 'z' | 'vz'> & { z?: number; vz?: number };

export type Effect =
  | Ball | Harpoon | Rocket | Splash | Flash
  | { kind: 'boom'; x: number; y: number; z: number; t0: number; dur: number; ammo: AmmoKey; size?: number }
  | { kind: 'dmg'; x: number; y: number; z: number; t0: number; dur: number; text: string; color: string; big?: boolean; small?: boolean }
  | { kind: 'sinkRing'; x: number; y: number; t0: number; dur: number }
  | { kind: 'marker'; x: number; y: number; t0: number; dur: number }
  | { kind: 'blastRing'; x: number; y: number; r: number; t0: number; dur: number }
  | { kind: 'ring'; x: number; y: number; r: number; color: string; t0: number; dur: number }
  /** pilar de luz: navio chegou por uma passagem ou renasceu */
  | { kind: 'pillar'; x: number; y: number; t0: number; dur: number }
  /** bolha da Couraça: o escudo segurou parte do tiro */
  | { kind: 'ward'; x: number; y: number; r: number; t0: number; dur: number };

/** Bolha da Couraça pulsando em volta do navio quando ela absorve dano. */
export function wardBubble(x: number, y: number, r: number) {
  const now = performance.now();
  if (effects.some((e) => e.kind === 'ward' && now - e.t0 < 250 && Math.abs(e.x - x) < 30 && Math.abs(e.y - y) < 30)) return; // a salva toda vira uma bolha só
  effects.push({ kind: 'ward', x, y, r, t0: now, dur: 650 });
}

/** Pilar de luz subindo do mar onde um navio chegou. */
export function telePillar(x: number, y: number) {
  play('chegada', x, y);
  effects.push({ kind: 'pillar', x, y, t0: performance.now(), dur: 1400 });
  buffRings(x, y, '#bff6ff', 90);
}

/** Anéis brilhando na água em volta do navio: item ou buff ativado. */
export function buffRings(x: number, y: number, color: string, r = 70) {
  const now = performance.now();
  for (let i = 0; i < 3; i++) effects.push({ kind: 'ring', x, y, r, color, t0: now + i * 160, dur: 900 });
}

const particles: Particle[] = [];
export const effects: Effect[] = [];

export function emit(p: ParticleInit) {
  if (particles.length < 1000) particles.push({ age: 0, z: 0, vz: 0, ...p });
}

/** Explosão de mina: coluna d'água, fogo e anel no mar do tamanho da área atingida. */
export function blastFx(x: number, y: number, r: number) {
  play('explosao', x, y);
  const now = performance.now();
  effects.push({ kind: 'blastRing', x, y, r, t0: now, dur: 700 });
  if (!settings.gfx.shots) return;
  effects.push({ kind: 'boom', x, y, z: 10, t0: now, dur: 520, ammo: 'brasa' });
  for (let i = 0; i < 40; i++) {
    const a = rnd(0, TAU), v = rnd(20, 90);
    emit({ type: 'foam', x: x + rnd(-10, 10), y: y + rnd(-10, 10), z: 2, vz: rnd(120, 260), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.8, 1.3), size: rnd(2.5, 5), air: true, grav: 320 });
  }
  for (let i = 0; i < 8; i++) {
    const a = rnd(0, TAU), v = rnd(80, 200);
    emit({ type: 'spark', x, y, z: 14, vz: rnd(40, 140), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.7), size: rnd(2, 3.5), color: i % 2 ? '#d08a4a' : '#a0441e', grav: 300 });
  }
  for (let i = 0; i < 10; i++) emit({ type: 'smoke', x, y, z: 12, vz: rnd(15, 35), vx: rnd(-30, 30), vy: rnd(-30, 30), life: rnd(1.2, 2), size: rnd(8, 14), grow: 26, dark: true });
}

export function sinkFx(x: number, y: number, npc: boolean) {
  effects.push({ kind: 'sinkRing', x, y, t0: performance.now(), dur: 2000 });
  for (let i = 0; i < 36; i++) {
    const a = rnd(0, TAU), v = rnd(20, 130);
    emit({ type: 'foam', x, y, z: 2, vz: rnd(20, 90), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.8, 1.6), size: rnd(2, 5), air: true, grav: 200 });
  }
  if (!npc) for (let i = 0; i < 16; i++) {
    const a = rnd(0, TAU), v = rnd(15, 60);
    emit({ type: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(4, 7), size: rnd(4, 9), rot: rnd(0, TAU), vr: rnd(-2, 2) });
  }
  for (let i = 0; i < 12; i++) emit({ type: 'smoke', x, y, z: 10, vz: rnd(10, 30), vx: rnd(-25, 25), vy: rnd(-25, 25), life: rnd(1.5, 2.8), size: rnd(10, 16), grow: 24, dark: true });
}

export function updateParticles(dt: number) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]!;
    if (p.wait && p.wait > 0) { p.wait -= dt; continue; }
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    const drag = p.type === 'spark' ? 0.92 : p.type === 'wake' ? 0.96 : 0.94;
    p.vx *= Math.pow(drag, dt * 60); p.vy *= Math.pow(drag, dt * 60);
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.grav) p.vz -= p.grav * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    if (p.type === 'chip' && p.z === 0 && p.vz < 0) { p.type = 'debris'; p.air = false; p.vz = p.grav = 0; p.vx *= 0.3; p.vy *= 0.3; p.vr = (p.vr ?? 0) * 0.1; } // caiu na água: boia
    if (p.vr && p.rot != null) p.rot += p.vr * dt;
  }
}

const foams: HTMLCanvasElement[] = [];
/** Mancha de espuma com furinhos (três formas). */
export function foamTile(seed: number) {
  if (!foams.length) for (let f = 0; f < 3; f++) {
    const c = offscreen(48, 48), g = ctx2d(c);
    for (let i = 0; i < 16; i++) {
      const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * 14, x = 24 + Math.cos(a) * d, y = 24 + Math.sin(a) * d, r = rnd(4, 9), grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(232,246,250,.6)'); grd.addColorStop(1, 'rgba(232,246,250,0)'); g.fillStyle = grd; g.fillRect(0, 0, 48, 48);
    }
    foams.push(c);
  }
  return foams[Math.floor(seed * 997) % 3]!;
}
/** Espuma, rastro e destroços: desenhar dentro de groundBegin(). */
export function drawGroundParticles() {
  for (const p of particles) {
    if (p.wait! > 0 || p.air || !(p.type === 'wake' || p.type === 'foam' || p.type === 'debris')) continue;
    const k = p.age / p.life;
    if (p.type === 'debris') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot ?? 0); ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = p.color ?? '#6b4a2b'; ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
      ctx.restore(); ctx.globalAlpha = 1;
    } else {
      // espuma macia: as manchas se juntam numa esteira, em vez de uma fila de bolinhas
      const r = p.size * (p.type === 'wake' ? 1.9 + k * 5 : 1.7 + k * 1.2);
      ctx.globalAlpha = (1 - k) * (p.type === 'wake' ? 0.42 : 0.7); ctx.drawImage(foamTile(p.life + p.size), p.x - r, p.y - r, r * 2, r * 2); ctx.globalAlpha = 1;
    }
  }
}

/** Fumaça, faíscas e respingos: coordenadas de tela. */
export function drawAirParticles() {
  for (const p of particles) {
    if (p.wait! > 0 || !(p.air || p.type === 'smoke' || p.type === 'spark' || p.type === 'chip')) continue;
    const k = p.age / p.life, s = toScreen(p.x, p.y, p.z);
    if (p.type === 'smoke') {
      const r = (p.size + (p.grow ?? 0) * Math.sqrt(k)) * 1.5; // incha rápido e depois se desfaz
      ctx.globalAlpha = Math.min(1, k * 12) * (1 - k) ** 1.5 * 0.62; ctx.drawImage(puff(!!p.dark, Math.floor(p.life * 1000)), s.x - r, s.y - r, r * 2, r * 2); ctx.globalAlpha = 1;
    } else if (p.type === 'chip') {
      const w = p.size * Math.abs(Math.cos((p.rot ?? 0) * 1.7)) + 1; // girando no ar
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(p.rot ?? 0); ctx.fillStyle = p.color ?? '#6b4a2b'; ctx.fillRect(-w, -p.size * 0.3, w * 2, p.size * 0.6); ctx.restore();
    } else if (p.type === 'spark') {
      ctx.fillStyle = p.color ?? '#fff'; ctx.globalAlpha = 1 - k;
      ctx.fillRect(s.x - p.size / 2, s.y - p.size / 2, p.size, p.size); ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = `rgba(235,250,255,${(1 - k) * 0.85})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, p.size, 0, TAU); ctx.fill();
    }
  }
}

/** Efeitos no plano do mar (dentro de groundBegin). */
export function drawGroundEffects(now: number) {
  for (const e of effects) {
    const p = (now - e.t0) / e.dur;
    if (p >= 1 || p < 0) continue; // p < 0: bala da salva que ainda não saiu
    if (e.kind === 'sinkRing') {
      for (let r = 0; r < 4; r++) {
        const q = Math.min(1, p * 1.2 + r * 0.08);
        ctx.strokeStyle = `rgba(235,250,255,${(1 - q) * 0.8})`; ctx.lineWidth = 3.5 - r * 0.6;
        ctx.beginPath(); ctx.arc(e.x, e.y, 20 + q * 110 + r * 12, 0, TAU); ctx.stroke();
      }
      const grd = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, 60);
      grd.addColorStop(0, `rgba(0,15,35,${(1 - p) * 0.55})`); grd.addColorStop(1, 'rgba(0,15,35,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(e.x, e.y, 60, 0, TAU); ctx.fill();
    } else if (e.kind === 'marker') {
      ctx.strokeStyle = `rgba(255,235,160,${1 - p})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, 10 + p * 26, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(e.x, e.y, 4 + p * 10, 0, TAU); ctx.stroke();
    } else if (e.kind === 'ring') {
      const q = 1 - (1 - p) * (1 - p); // abre rápido e desacelera
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.9; ctx.strokeStyle = e.color; ctx.lineWidth = 3 * (1 - p) + 1;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.35 + q * 0.65), 0, TAU); ctx.stroke();
      ctx.globalAlpha *= 0.25; ctx.lineWidth += 6; ctx.stroke(); // brilho em volta
      ctx.restore();
    } else if (e.kind === 'blastRing') {
      ctx.strokeStyle = `rgba(255,240,210,${(1 - p) * 0.9})`; ctx.lineWidth = 4 * (1 - p) + 1;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.3 + p * 0.7), 0, TAU); ctx.stroke();
    } else if (e.kind === 'ball') { // sombra da bala no mar
      const a = arc(e, p); // quanto mais alta, maior e mais fraca
      ctx.fillStyle = `rgba(0,15,35,${0.42 - a.z / 300})`; ctx.beginPath(); ctx.arc(a.x, a.y, 3.5 + a.z / 25, 0, TAU); ctx.fill();
    }
  }
}

/** Balas, clarões, explosões e números de dano (coordenadas de tela). Remove os efeitos vencidos. */
export function drawAirEffects(now: number) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i]!, p = (now - e.t0) / e.dur;
    if (p >= 1) { effects.splice(i, 1); continue; }
    if (p < 0) continue;
    if (e.kind === 'ward') {
      const c = toScreen(e.x, e.y, 40), a = Math.sin(p * Math.PI), rx = e.r * (0.9 + p * 0.15);
      ctx.save();
      const grd = ctx.createRadialGradient(c.x, c.y, rx * 0.4, c.x, c.y, rx);
      grd.addColorStop(0, 'rgba(120,130,140,0)'); grd.addColorStop(0.75, `rgba(140,150,160,${0.16 * a})`); grd.addColorStop(1, `rgba(170,175,180,${0.4 * a})`);
      ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, rx * 0.62, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(190,190,185,${0.55 * a})`; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      continue;
    }
    if (e.kind === 'pillar') {
      const base = toScreen(e.x, e.y), top = toScreen(e.x, e.y, 520), a = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8, w = 34 * (1 - p * 0.5);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const grd = ctx.createLinearGradient(0, base.y, 0, top.y);
      grd.addColorStop(0, `rgba(180,200,200,${0.5 * a})`); grd.addColorStop(0.6, `rgba(150,170,175,${0.22 * a})`); grd.addColorStop(1, 'rgba(150,170,175,0)');
      ctx.fillStyle = grd; ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
      ctx.fillStyle = `rgba(220,220,210,${0.3 * a})`; ctx.fillRect(base.x - w / 6, top.y, w / 3, base.y - top.y);
      ctx.restore();
      if (settings.gfx.particles && Math.random() < 0.6) emit({ type: 'spark', x: e.x + rnd(-14, 14), y: e.y + rnd(-10, 10), z: rnd(0, 60), vz: rnd(120, 260), vx: 0, vy: 0, life: rnd(0.6, 1.1), size: rnd(1.5, 2.5), color: '#dffbff' });
      continue;
    }
    if (e.kind === 'ball') drawBall(e, p, now);
    else if (e.kind === 'harpoon') drawHarpoon(e, now);
    else if (e.kind === 'rocket') drawRocket(e, p, now);
    else if (e.kind === 'flash') drawFlash(e, p);
    else if (e.kind === 'boom') drawBoom(e, p);
    else if (e.kind === 'splash') drawSplash(e, p);
    else if (e.kind === 'dmg') {
      if (!settings.ui.numbers) continue;
      const s = toScreen(e.x, e.y, e.z + p * 40), scale = p < 0.15 ? 1 + (0.15 - p) * 4 : 1;
      ctx.save(); ctx.translate(s.x, s.y); ctx.scale(scale, scale);
      ctx.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      ctx.font = `bold ${e.big ? 27 : e.small ? 15 : 19}px Georgia, serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#2a0a00'; ctx.strokeText(e.text, 0, 0);
      ctx.fillStyle = e.color; ctx.fillText(e.text, 0, 0);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
}
