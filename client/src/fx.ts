// Partículas (x, y no mar; z = altura) e efeitos com duração.
import type { AmmoKey } from '@seawar/shared';
import { TAU, rnd } from './art.ts';
import { ctx, toScreen } from './state.ts';
import { settings } from './settings.ts';
import { play } from './audio.ts';

type PType = 'wake' | 'foam' | 'debris' | 'smoke' | 'spark';
interface Particle {
  type: PType; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  age: number; life: number; size: number;
  air?: boolean; grav?: number; grow?: number; dark?: boolean; color?: string; rot?: number; vr?: number;
}
type ParticleInit = Omit<Particle, 'age' | 'z' | 'vz'> & { z?: number; vz?: number };

export type Effect =
  | { kind: 'ball'; x1: number; y1: number; x2: number; y2: number; t0: number; dur: number; ammo: AmmoKey; npc: boolean; lob?: number }
  | { kind: 'flash'; x: number; y: number; z: number; t0: number; dur: number }
  | { kind: 'boom'; x: number; y: number; z: number; t0: number; dur: number; ammo: AmmoKey }
  | { kind: 'dmg'; x: number; y: number; z: number; t0: number; dur: number; text: string; color: string; big?: boolean; small?: boolean }
  | { kind: 'sinkRing'; x: number; y: number; t0: number; dur: number }
  | { kind: 'marker'; x: number; y: number; t0: number; dur: number }
  | { kind: 'rocket'; x1: number; y1: number; x2: number; y2: number; t0: number; dur: number }
  /** arpão: ponta voando com a corda presa ao navio (que segue o navio enquanto dura) */
  | { kind: 'harpoon'; from: number; x1: number; y1: number; x2: number; y2: number; t0: number; dur: number }
  | { kind: 'blastRing'; x: number; y: number; r: number; t0: number; dur: number }
  | { kind: 'ring'; x: number; y: number; r: number; color: string; t0: number; dur: number }
  /** pilar de luz: navio chegou por uma passagem, ao porto ou renasceu */
  | { kind: 'pillar'; x: number; y: number; t0: number; dur: number }
  /** bolha da Couraça: o escudo segurou parte do tiro */
  | { kind: 'ward'; x: number; y: number; r: number; t0: number; dur: number };

/** Salva que caiu na água: colunas brancas de espuma em volta do alvo. */
export function missSplash(x: number, y: number) {
  const now = performance.now();
  for (let k = 0; k < 3; k++) {
    const sx = x + rnd(-55, 55), sy = y + rnd(-40, 40);
    effects.push({ kind: 'blastRing', x: sx, y: sy, r: 26, t0: now + k * 90, dur: 600 });
    if (!settings.gfx.particles) continue;
    for (let i = 0; i < 9; i++) emit({ type: 'foam', x: sx + rnd(-4, 4), y: sy + rnd(-3, 3), z: 2, vz: rnd(160, 300), vx: rnd(-18, 18), vy: rnd(-12, 12), life: rnd(0.7, 1.1), size: rnd(2.5, 4.5), air: true, grav: 420 });
  }
}

/** Bolha da Couraça pulsando em volta do navio quando ela absorve dano. */
export function wardBubble(x: number, y: number, r: number) {
  const now = performance.now();
  if (effects.some((e) => e.kind === 'ward' && now - e.t0 < 250 && Math.abs(e.x - x) < 30 && Math.abs(e.y - y) < 30)) return; // a salva toda vira uma bolha só
  effects.push({ kind: 'ward', x, y, r, t0: now, dur: 650 });
}

/** Pilar de luz subindo do mar onde um navio chegou. */
export function telePillar(x: number, y: number) {
  play('tele', x, y);
  effects.push({ kind: 'pillar', x, y, t0: performance.now(), dur: 1400 });
  buffRings(x, y, '#bff6ff', 90);
}

/** Anéis brilhando na água em volta do navio: item ou buff ativado. */
export function buffRings(x: number, y: number, color: string, r = 70) {
  const now = performance.now();
  for (let i = 0; i < 3; i++) effects.push({ kind: 'ring', x, y, r, color, t0: now + i * 160, dur: 900 });
}

/** Bolinha com halo (dois discos fracos por baixo; sombra borrada pesaria a cada bala). */
function glowDot(x: number, y: number, r: number, core: string, aura: string) {
  const a = ctx.globalAlpha;
  ctx.fillStyle = aura;
  ctx.globalAlpha = a * 0.2; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, TAU); ctx.fill();
  ctx.globalAlpha = a * 0.4; ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, TAU); ctx.fill();
  ctx.globalAlpha = a; ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
const particles: Particle[] = [];
export const effects: Effect[] = [];

export function emit(p: ParticleInit) {
  if (particles.length < 1000) particles.push({ age: 0, z: 0, vz: 0, ...p });
}

export function muzzle(x: number, y: number, ang: number, npc: boolean) {
  play(npc ? 'cannonNpc' : 'cannon', x, y);
  if (!settings.gfx.shots) return; // disparos e explosões desligados nas opções
  if (npc) {
    for (let i = 0; i < 8; i++) emit({ type: 'foam', x, y, z: 6, vz: rnd(20, 50), vx: Math.cos(ang) * rnd(40, 90), vy: Math.sin(ang) * rnd(40, 90), life: 0.6, size: rnd(2, 4), air: true });
    return;
  }
  effects.push({ kind: 'flash', x, y, z: 16, t0: performance.now(), dur: 130 });
  for (let i = 0; i < 10; i++) {
    const a = ang + rnd(-0.5, 0.5), v = rnd(20, 70);
    emit({ type: 'smoke', x, y, z: 16, vz: rnd(6, 18), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1, 1.8), size: rnd(5, 10), grow: 16 });
  }
}

/** brilho das balas de elite (miolo, aura) */
export const ELITE_COLOR: Partial<Record<AmmoKey, [string, string]>> = { peconha: ['#c6ff9a', '#3fd14a'], sangria: ['#ff9aa8', '#d1203a'], presa: ['#fff6dc', '#e0c58a'],
  geada: ['#ffffff', '#8fd8ff'], centelha: ['#fffde0', '#ffe45a'], lastro: ['#e8d4b0', '#9a7448'] };

export function impact(x: number, y: number, ammo: AmmoKey) {
  play('hit', x, y);
  if (!settings.gfx.shots) return;
  effects.push({ kind: 'boom', x, y, z: 18, t0: performance.now(), dur: 380, ammo });
  const col = ammo === 'brasa' ? ['#d08a4a', '#a0441e'] : ammo === 'corrente' ? ['#b8c0c4', '#7e8a92'] : ELITE_COLOR[ammo] ?? ['#d0a868', '#a0602a'];
  for (let i = 0; i < 7; i++) {
    const a = rnd(0, TAU), v = rnd(60, 180);
    emit({ type: 'spark', x, y, z: 18, vz: rnd(30, 120), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.6), size: rnd(1.5, 3), color: col[i % 2], grav: 300 });
  }
  for (let i = 0; i < 5; i++) {
    const a = rnd(0, TAU), v = rnd(30, 80);
    emit({ type: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1.5, 2.5), size: rnd(3, 6), rot: rnd(0, TAU), vr: rnd(-6, 6) });
  }
  for (let i = 0; i < 8; i++) emit({ type: 'smoke', x, y, z: 18, vz: rnd(8, 20), vx: rnd(-18, 18), vy: rnd(-18, 18), life: rnd(1.2, 2), size: rnd(7, 11), grow: 22, dark: true });
  for (let i = 0; i < 6; i++) emit({ type: 'foam', x: x + rnd(-12, 12), y: y + rnd(-8, 8), z: 2, vz: rnd(50, 110), vx: rnd(-15, 15), vy: rnd(-15, 15), life: 0.7, size: rnd(2, 4), air: true, grav: 260 });
}

/** Explosão de mina: coluna d'água, fogo e anel no mar do tamanho da área atingida. */
export function blastFx(x: number, y: number, r: number) {
  play('boom', x, y);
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
  play('sink', x, y);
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
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    const drag = p.type === 'spark' ? 0.92 : p.type === 'wake' ? 0.96 : 0.94;
    p.vx *= Math.pow(drag, dt * 60); p.vy *= Math.pow(drag, dt * 60);
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.grav) p.vz -= p.grav * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    if (p.vr && p.rot != null) p.rot += p.vr * dt;
  }
}

/** Espuma, rastro e destroços: desenhar dentro de groundBegin(). */
export function drawGroundParticles() {
  for (const p of particles) {
    if (p.air || !(p.type === 'wake' || p.type === 'foam' || p.type === 'debris')) continue;
    const k = p.age / p.life;
    if (p.type === 'debris') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot ?? 0); ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = '#6b4a2b'; ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
      ctx.restore(); ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = `rgba(230,248,255,${(1 - k) * (p.type === 'wake' ? 0.5 : 0.75)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + k * (p.type === 'wake' ? 2.4 : 0.6)), 0, TAU); ctx.fill();
    }
  }
}

/** Fumaça, faíscas e respingos: coordenadas de tela. */
export function drawAirParticles() {
  for (const p of particles) {
    if (!(p.air || p.type === 'smoke' || p.type === 'spark')) continue;
    const k = p.age / p.life, s = toScreen(p.x, p.y, p.z);
    if (p.type === 'smoke') {
      ctx.fillStyle = `rgba(${p.dark ? '55,50,46' : '228,228,222'},${(1 - k) * 0.5})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, p.size + (p.grow ?? 0) * k, 0, TAU); ctx.fill();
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
      const x = e.x1 + (e.x2 - e.x1) * p, y = e.y1 + (e.y2 - e.y1) * p;
      ctx.fillStyle = 'rgba(0,15,35,0.35)'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
      if (e.lob) { // morteiro: mira no mar onde a bala vai cair, fechando até o impacto
        ctx.strokeStyle = `rgba(255,120,80,${0.35 + 0.45 * p})`; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.arc(e.x2, e.y2, e.lob * (1.4 - 0.4 * p), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      }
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
    if (e.kind === 'ball') {
      const x = e.x1 + (e.x2 - e.x1) * p, y = e.y1 + (e.y2 - e.y1) * p, z = 16 + Math.sin(p * Math.PI) * (e.lob ? 260 : 45);
      const s = toScreen(x, y, z);
      if (e.npc) {
        ctx.fillStyle = 'rgba(200,250,255,0.9)'; ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, TAU); ctx.fill();
        emit({ type: 'foam', x, y, z, vx: 0, vy: 0, life: 0.3, size: 2, air: true });
      } else if (e.ammo === 'brasa') {
        glowDot(s.x, s.y, 5, '#ffb347', '#ff6a00');
        emit({ type: 'spark', x, y, z, vz: rnd(-10, 10), vx: rnd(-15, 15), vy: rnd(-15, 15), life: 0.3, size: 2, color: '#ff8c42' });
      } else if (e.ammo === 'corrente') {
        const ang = now / 50;
        const a1 = { x: s.x + Math.cos(ang) * 8, y: s.y + Math.sin(ang) * 4 }, a2 = { x: s.x - Math.cos(ang) * 8, y: s.y - Math.sin(ang) * 4 };
        ctx.strokeStyle = '#d8e6f0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke();
        ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(a1.x, a1.y, 3.2, 0, TAU); ctx.arc(a2.x, a2.y, 3.2, 0, TAU); ctx.fill();
      } else if (e.ammo && ELITE_COLOR[e.ammo]) { // elite: bala com aura colorida e rastro
        const [core, aura] = ELITE_COLOR[e.ammo]!;
        glowDot(s.x, s.y, 5, core, aura);
        emit({ type: 'spark', x, y, z, vz: rnd(-8, 8), vx: rnd(-12, 12), vy: rnd(-12, 12), life: 0.35, size: 2, color: aura });
      } else {
        const grd = ctx.createRadialGradient(s.x - 1.5, s.y - 1.5, 0.5, s.x, s.y, 5);
        grd.addColorStop(0, '#999'); grd.addColorStop(1, '#111');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, TAU); ctx.fill();
      }
    } else if (e.kind === 'harpoon') { // corda do navio até a ponta; depois de cravar, fica esticada e some
      const q = Math.min(1, p * 2.2), x = e.x1 + (e.x2 - e.x1) * q, y = e.y1 + (e.y2 - e.y1) * q, z = 14 + Math.sin(q * Math.PI) * 30;
      const s = toScreen(x, y, z), o = toScreen(e.x1, e.y1, 14);
      ctx.globalAlpha = q < 1 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.55);
      ctx.strokeStyle = '#d9c79a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.quadraticCurveTo((o.x + s.x) / 2, (o.y + s.y) / 2 + 14, s.x, s.y); ctx.stroke();
      const ang = Math.atan2(s.y - o.y, s.x - o.x);
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang);
      ctx.fillStyle = '#e9eef2'; ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-3, -5); ctx.lineTo(-1, 0); ctx.lineTo(-3, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
    } else if (e.kind === 'rocket') { // foguete: sobe pouco, rápido, com rastro de fumaça e brilho
      const x = e.x1 + (e.x2 - e.x1) * p, y = e.y1 + (e.y2 - e.y1) * p, z = 22 + Math.sin(p * Math.PI) * 26;
      const s = toScreen(x, y, z), back = toScreen(x - (e.x2 - e.x1) * 0.04, y - (e.y2 - e.y1) * 0.04, z);
      ctx.strokeStyle = '#3b2a1a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(back.x, back.y); ctx.lineTo(s.x, s.y); ctx.stroke(); ctx.lineCap = 'butt';
      glowDot(back.x, back.y, 3.2, '#fff3c4', '#ff8c1a');
      emit({ type: 'smoke', x, y, z, vz: rnd(4, 12), vx: rnd(-8, 8), vy: rnd(-8, 8), life: rnd(0.6, 1), size: rnd(3, 5), grow: 10 });
      emit({ type: 'spark', x, y, z, vz: rnd(-10, 10), vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.25, size: 2, color: '#ffb347' });
    } else if (e.kind === 'flash') {
      const s = toScreen(e.x, e.y, e.z);
      const grd = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 16);
      grd.addColorStop(0, `rgba(240,215,160,${(1 - p) * 0.85})`); grd.addColorStop(0.4, `rgba(200,120,50,${(1 - p) * 0.65})`); grd.addColorStop(1, 'rgba(160,80,30,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.x, s.y, 16, 0, TAU); ctx.fill();
    } else if (e.kind === 'boom') {
      const s = toScreen(e.x, e.y, e.z), r = 8 + p * 30;
      const c = e.ammo === 'corrente' ? '170,180,185' : '200,120,55';
      const grd = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
      grd.addColorStop(0, `rgba(235,205,150,${(1 - p) * 0.8})`); grd.addColorStop(0.45, `rgba(${c},${(1 - p) * 0.6})`); grd.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.fill();
    } else if (e.kind === 'dmg') {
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
