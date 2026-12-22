// Desenho do mundo: mar, objetos em pé (ordenados por profundidade), efeitos e minimapa.
import {
  TAU, ctx2d, drawSerpent, drawShipBody, makeHarborSprite, makeIslandSprite, offscreen, rnd, seeded, type StaticSprite,
} from './art.ts';
import {
  drawAirEffects, drawAirParticles, drawGroundEffects, drawGroundParticles, emit, updateParticles,
} from './fx.ts';
import { engraveFilter, fillIcons, measureIcons } from './engrave.ts';
import { EDGE, HARPOON, VIEW_RADIUS, isBeast, passageSide, type Side, REGATTA, DIVISIONS, type Biome, BOARD, DESIGNS, SEASONS, FORTS, FORT_KEYS, TOWERS, PETS, MAPS, seaBlock, type Passage, MONSTERS, SHIP_MODELS, ammoFor, ZONES, ZONE_KEYS, isMonsterKey, isShipKey, pvpBlock, type MineSnap, type MonsterDef } from '@seawar/shared';
import { Sprites } from './sprites.ts';
import { cam, canvas, clampCam, ctx, groundBegin, proj, renderPos, state, toScreen, type ShipView } from './state.ts';
import { isMate } from './party.ts';
import { clanRel, clanState } from './clan.ts';
import { leagueState } from './league.ts';
import { settings } from './settings.ts';
import { missionMark } from './missions.ts';
import type { ShipSnap } from '@seawar/shared';

/** Navios afundando: o casco inclina e desce sob a linha d'água. */
export const sinking: { info: ShipSnap; x: number; y: number; a: number; t0: number; seed: number }[] = [];
const SINK_MS = 2600;

const SHIP_SCALE = 1.35 * 1.4; // arte procedural (fallback sem sprites)
export const BODY_LIFT = 34;    // centro visual do navio fica acima da linha d'água

const miniCanvas = document.getElementById('mini') as HTMLCanvasElement;
const mctx = ctx2d(miniCanvas);

// ---------- texturas ----------
function makeWaterTile(size: number, seed: number, light: boolean) {
  const c = offscreen(size, size), g = ctx2d(c), r = seeded(seed);
  for (let i = 0; i < 80; i++) {
    const x = r() * size, y = r() * size, rad = 25 + r() * 80;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      const a = light ? 0.04 + r() * 0.05 : 0.1 + r() * 0.1;
      grd.addColorStop(0, light ? `rgba(160,180,170,${a})` : `rgba(5,12,12,${a * 0.6})`); // reflexo cinza de céu fechado
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  if (light) {
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const x = r() * size, y = r() * size, w = 8 + r() * 26;
      g.strokeStyle = `rgba(190,200,190,${0.08 + r() * 0.14})`; g.lineWidth = 1 + r() * 2.4; // cristas de onda, sem brilho
      for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
        g.beginPath(); g.moveTo(x + ox - w, y + oy); g.quadraticCurveTo(x + ox, y + oy - 6, x + ox + w, y + oy); g.stroke();
      }
    }
  }
  return c;
}
const waterDark = makeWaterTile(512, 7, false);
const waterLight = makeWaterTile(384, 13, true);
let patDark: CanvasPattern | null = null, patLight: CanvasPattern | null = null;
const glints = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 10, s: 0.6 + Math.random() }));

let vignette = offscreen(1, 1);
function makeVignette() {
  const c = offscreen(canvas.width, canvas.height), g = ctx2d(c);
  const grd = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75);
  grd.addColorStop(0, 'rgba(5,8,8,0)'); grd.addColorStop(1, 'rgba(5,8,8,0.2)');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  return c;
}
export function resize() { canvas.width = innerWidth; canvas.height = innerHeight; vignette = makeVignette(); }

// ---------- enfeites do bioma: blocos de gelo boiando (polar) e recifes de coral (tropical) ----------
type Decor = { x: number; y: number; r: number; a: number; k: number };
let decor: Decor[] = [];
function makeDecor(biome?: Biome): Decor[] {
  if (!biome || !state.world) return [];
  let seed = state.mapKey.length * 977 + 13;
  const rr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const out: Decor[] = [], n = biome === 'polar' ? 70 : biome === 'tropical' ? 55 : 30;
  for (let i = 0; i < n * 3 && out.length < n; i++) {
    const x = rr() * state.world.w, y = rr() * state.world.h, r = biome === 'polar' ? 14 + rr() * 34 : biome === 'tropical' ? 18 + rr() * 30 : 10 + rr() * 22;
    if (state.islands.some((is) => Math.hypot(is.x - x, is.y - y) < is.r * 1.4 + r)) continue;
    if (state.harbor && Math.hypot(state.harbor.x - x, state.harbor.y - y) < state.harbor.r + 60) continue;
    out.push({ x, y, r, a: rr() * TAU, k: rr() });
  }
  return out;
}
function drawDecor(now: number, near: (x: number, y: number) => boolean) {
  const biome = MAPS[state.mapKey].biome;
  if (!biome || !decor.length) return;
  groundBegin();
  for (const d of decor) {
    if (!near(d.x, d.y)) continue;
    if (biome === 'polar') { // bloco de gelo: deriva devagar e balança
      const x = d.x + Math.sin(now / 9000 + d.k * 9) * 12, y = d.y + Math.cos(now / 11000 + d.k * 7) * 8;
      ctx.save(); ctx.translate(x, y); ctx.rotate(d.a + Math.sin(now / 5000 + d.k * 5) * 0.05);
      ctx.fillStyle = 'rgba(160,210,235,0.35)'; ctx.beginPath(); ctx.ellipse(3, 4, d.r * 1.15, d.r * 0.85, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e9f6ff'; ctx.strokeStyle = '#9cc6df'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = d.r * (0.7 + ((d.k * 31 + i * 0.37) % 1) * 0.35); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q * 0.8); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(-d.r * 0.2, -d.r * 0.2, d.r * 0.3, d.r * 0.15, -0.4, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (biome === 'vulcanico') { // fumarola: bolhas de gás quente e brilho alaranjado no fundo
      const a = 0.25 + Math.sin(now / 700 + d.k * 30) * 0.12;
      const grd = ctx.createRadialGradient(d.x, d.y, 1, d.x, d.y, d.r * 1.4);
      grd.addColorStop(0, `rgba(255,140,50,${a})`); grd.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * 1.4, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,180,0.35)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) { const t = ((now / 900 + d.k * 3 + i / 3) % 1); ctx.beginPath(); ctx.arc(d.x + Math.cos(d.a + i * 2) * d.r * 0.4, d.y + Math.sin(d.a + i * 2) * d.r * 0.3, 2 + t * 5, 0, TAU); ctx.globalAlpha = 1 - t; ctx.stroke(); ctx.globalAlpha = 1; }
      if (settings.gfx.particles && Math.random() < 0.01) emit({ type: 'smoke', x: d.x, y: d.y, z: 2, vz: 20, vx: 0, vy: 0, life: 2.5, size: 8, grow: 14 });
    } else if (biome === 'deserto') { // banco de areia raso
      ctx.fillStyle = 'rgba(240,215,150,0.35)'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r * 1.8, d.r * 0.8, d.a, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (biome === 'ruinas') { // coluna afundada aparecendo na água
      ctx.fillStyle = 'rgba(120,90,180,0.18)'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r * 1.5, d.r, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b8b0a0'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * 0.45, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#7a7466'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * 0.45 + 4 + Math.sin(now / 800 + d.k * 9) * 2, 0, TAU); ctx.stroke();
    } else { // recife de coral sob a água: manchas coloridas que tremem com a luz
      const cols = ['150,100,90', '150,120,85', '120,100,110', '140,130,90'], c = cols[Math.floor(d.k * 4)]!; // coral apagado
      const a = 0.22 + Math.sin(now / 1300 + d.k * 20) * 0.06;
      ctx.fillStyle = `rgba(90,120,105,${0.16})`; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r * 1.6, d.r * 1.2, d.a, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(${c},${a})`;
      for (let i = 0; i < 6; i++) { const t = d.a + i * 1.1; ctx.beginPath(); ctx.arc(d.x + Math.cos(t) * d.r * 0.6, d.y + Math.sin(t) * d.r * 0.45, d.r * (0.22 + ((i * 0.13 + d.k) % 0.2)), 0, TAU); ctx.fill(); }
    }
  }
  ctx.restore();
}

/** Variantes do mar: bancos de sargaço (frondes que balançam) e correntes de degelo (riscos de água clara correndo). */
function drawPatches(now: number) {
  const list = MAPS[state.mapKey].patches;
  if (!list) return;
  const vw = canvas.width / cam.zoom, vh = canvas.height / proj.K / cam.zoom;
  groundBegin();
  for (const z of list) {
    if (Math.abs(z.x - cam.x) > vw / 2 + z.r || Math.abs(z.y - cam.y) > vh / 2 + z.r) continue;
    let seed = Math.round(z.x * 7 + z.y * 13);
    const rr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    if (z.kind === 'algas') {
      const grd = ctx.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
      grd.addColorStop(0, 'rgba(60,120,30,0.42)'); grd.addColorStop(0.8, 'rgba(70,130,40,0.28)'); grd.addColorStop(1, 'rgba(70,130,40,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(150,190,60,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) { // frondes
        const a = rr() * TAU, d = Math.sqrt(rr()) * z.r * 0.85, x = z.x + Math.cos(a) * d, y = z.y + Math.sin(a) * d, L = 14 + rr() * 20, sw = Math.sin(now / 900 + i) * 6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y - L / 2, x + sw * 1.6, y - L); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(200,170,60,0.6)';
      for (let i = 0; i < 14; i++) { const a = rr() * TAU, d = Math.sqrt(rr()) * z.r * 0.8; ctx.beginPath(); ctx.arc(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, 3, 0, TAU); ctx.fill(); }
    } else {
      const grd = ctx.createRadialGradient(z.x, z.y, z.r * 0.1, z.x, z.y, z.r);
      grd.addColorStop(0, 'rgba(190,235,255,0.22)'); grd.addColorStop(1, 'rgba(190,235,255,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(235,250,255,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      const dir = rr() * TAU;
      for (let i = 0; i < 22; i++) { // riscos correndo na direção da corrente
        const off = (rr() - 0.5) * 2 * z.r * 0.8, ph = (now / 2600 + rr()) % 1, along = (ph - 0.5) * 2 * z.r * 0.8;
        const x = z.x + Math.cos(dir) * along - Math.sin(dir) * off, y = z.y + Math.sin(dir) * along + Math.cos(dir) * off;
        if (Math.hypot(x - z.x, y - z.y) > z.r * 0.9) continue;
        ctx.globalAlpha = Math.sin(ph * Math.PI);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(dir) * 26, y + Math.sin(dir) * 26); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

// ---------- fallbacks procedurais das peças estáticas ----------
let islandFallbacks: (StaticSprite & { i: number })[] = [];
let harborFallback: StaticSprite | null = null;
export function prepareWorldArt() {
  const biome = MAPS[state.mapKey].biome;
  islandFallbacks = state.islands.map((is, i) => ({ i, ...makeIslandSprite(is, biome) }));
  decor = makeDecor(biome);
  harborFallback = state.harbor ? makeHarborSprite(state.harbor) : null;
}
/** Chave do sprite da ilha: os mares de instância têm arte própria (ou o desenho procedural). */
const islandKey = (i: number) => state.mapKey === 'principal' ? `island_${i % 8}` : `${state.mapKey}_island_${i}`;

// ---------- mar ----------
/** Fundo do mar em degradê (na tela inteira, antes do zoom). */
function drawWaterBase() {
  const grd = ctx.createLinearGradient(0, 0, 0, canvas.height);
  const [w0, w1, w2] = MAPS[state.mapKey].water;
  grd.addColorStop(0, w0); grd.addColorStop(0.5, w1); grd.addColorStop(1, w2);
  ctx.fillStyle = grd; ctx.fillRect(0, 0, canvas.width, canvas.height);
}
/** Ondas, reflexos e brilhos do sol (no plano do mar, com o zoom). */
function drawWater(now: number) {
  patDark ??= ctx.createPattern(waterDark, 'repeat');
  patLight ??= ctx.createPattern(waterLight, 'repeat');
  const t = now / 1000, K = proj.K;
  groundBegin(); // texturas no plano do mar: achatadas pela perspectiva
  const z = cam.zoom, x0 = cam.x - canvas.width / 2 / z - 600, y0 = cam.y - canvas.height / K / 2 / z - 600, w = canvas.width / z + 1200, h = canvas.height / K / z + 1200;
  if (!settings.gfx.water) { // água parada: só a textura escura, sem movimento
    if (patDark) { ctx.fillStyle = patDark; ctx.fillRect(x0, y0, w, h); }
    ctx.restore();
    return;
  }
  if (patDark) { ctx.save(); ctx.translate(t * 6, t * 4); ctx.fillStyle = patDark; ctx.fillRect(x0 - t * 6, y0 - t * 4, w, h); ctx.restore(); }
  if (patLight) {
    ctx.save(); ctx.globalAlpha = 0.7 + Math.sin(t * 0.7) * 0.15; ctx.translate(-t * 14, t * 9);
    ctx.fillStyle = patLight; ctx.fillRect(x0 + t * 14, y0 - t * 9, w, h); ctx.restore();
  }
  ctx.restore();
  for (const g of settings.gfx.glints ? glints : []) { // brilhos do sol
    const a = Math.max(0, Math.sin(t * 2.2 * g.s + g.p));
    if (a < 0.6) continue;
    const sx = ((g.x * 1600 - cam.x * 0.98) % 1600 + 1600) % 1600 - 200, sy = ((g.y * 1100 - cam.y * K * 0.98) % 1100 + 1100) % 1100 - 100;
    ctx.fillStyle = `rgba(220,215,195,${(a - 0.6) * 0.7})`; // reflexo fraco: o sol está atrás das nuvens
    ctx.fillRect(sx, sy, 3 * g.s, 1.2);
  }
}

function spawnWake(s: ShipView, pos: { x: number; y: number; a: number }, dt: number) {
  if (!settings.gfx.particles) return;
  const vx = s.next.x - s.prev.x, vy = s.next.y - s.prev.y;
  if (Math.hypot(vx, vy) < 1.5 || s.info.d) return;
  s.wakeT -= dt;
  if (s.wakeT > 0) return;
  s.wakeT = 0.035;
  const a = pos.a, npc = s.info.k === 1 && !monsterOf(s.info)?.pirate, back = npc ? -45 : -58, half = npc ? 8 : 14;
  const bx = pos.x + Math.cos(a) * back, by = pos.y + Math.sin(a) * back;
  for (const side of [-1, 1]) {
    emit({ type: 'wake', x: bx + Math.cos(a + Math.PI / 2) * side * half, y: by + Math.sin(a + Math.PI / 2) * side * half,
           vx: Math.cos(a + side * 2.4) * 26, vy: Math.sin(a + side * 2.4) * 26, life: 1.8, size: rnd(2.5, 4) });
  }
  const fx = pos.x + Math.cos(a) * (npc ? 50 : 66), fy = pos.y + Math.sin(a) * (npc ? 50 : 66);
  for (const side of [-1, 1]) emit({ type: 'foam', x: fx, y: fy, vx: Math.cos(a + side * 1.9) * 40, vy: Math.sin(a + side * 1.9) * 40, life: 0.6, size: rnd(1.5, 3) });
}

/** Definição da criatura (ou undefined para navios de jogadores). */
export const monsterOf = (info: { k: number; m: string }): MonsterDef | undefined =>
  info.k === 1 && isMonsterKey(info.m) ? MONSTERS[info.m] : undefined;
/** Tamanho visual relativo (criaturas maiores usam o mesmo sprite ampliado). */
export const sizeOf = (info: { k: number; m: string }) =>
  monsterOf(info)?.scale ?? (isShipKey(info.m) ? SHIP_MODELS[info.m].scale : 1);

/** Cor do nível da criatura em relação ao capitão: cinza (fácil) → branco → laranja → vermelho (perigosa). */
function levelColor(lv: number) {
  const mine = state.me?.lvl ?? 1, d = lv - mine;
  return d <= -4 ? '#a9b4b8' : d <= 1 ? '#f4f0e0' : d <= 4 ? '#ffb45a' : '#ff6a5a';
}

/** Posso atacar este capitão agora? (mesma regra do servidor) */
export function canAttack(s: ShipView, pos: { x: number; y: number }) {
  if (isMate(s.info.id)) return false;
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId) : undefined;
  if (!me || !mine) return false;
  const rel = clanRel(s.info.ci);
  if (rel === 'mesmo' || rel === 'alianca') return false;
  if (rel === 'guerra') { // clãs em guerra: só o porto e o nível protegem
    if (state.mapKey !== 'principal' && !MAPS[state.mapKey].pvp) return false;
    if (state.harbor && Math.hypot(pos.x - state.harbor.x, pos.y - state.harbor.y) < state.harbor.r) return false;
    return !pvpBlock({ x: -1e5, y: -1e5, level: me.lvl }, { x: -1e5, y: -1e5, level: s.info.lv ?? 1 });
  }
  if (state.mapKey !== 'principal') { // fora do mar inicial só o nível protege (e o porto)
    if (!MAPS[state.mapKey].pvp || (state.harbor && Math.hypot(pos.x - state.harbor.x, pos.y - state.harbor.y) < state.harbor.r)) return false;
    return !pvpBlock({ x: -1e5, y: -1e5, level: me.lvl }, { x: -1e5, y: -1e5, level: s.info.lv ?? 1 });
  }
  return !pvpBlock({ ...mine.next, level: me.lvl }, { ...pos, level: s.info.lv ?? 1 });
}

function drawSelection(pos: { x: number; y: number }, isTarget: boolean, now: number, size: number) { // dentro de groundBegin
  ctx.save(); ctx.translate(pos.x, pos.y); ctx.scale(size, size);
  ctx.strokeStyle = isTarget ? '#ff3b3b' : 'rgba(255,255,255,0.65)';
  ctx.lineWidth = isTarget ? 4 : 2.5;
  ctx.shadowColor = isTarget ? '#ff2020' : '#fff'; ctx.shadowBlur = isTarget ? 12 : 0;
  for (let i = 0; i < 4; i++) { const a = now / 600 + i * Math.PI / 2; ctx.beginPath(); ctx.arc(0, 0, 72, a, a + 0.95); ctx.stroke(); }
  ctx.restore();
}

/** Forte de clã: torre de pedra com a bandeira do dono (arte procedural até chegar o sprite 'forte'). */
function drawFort(s: ShipView, pos: { x: number; y: number }, now: number) {
  const info = s.info, size = sizeOf(info);
  const b = toScreen(pos.x, pos.y);
  if (!Sprites.draw(ctx, 'forte', b.x, b.y, { angle: 0, time: now, tint: info.c, phase: 0, scale: 1 })) {
    const r = 36 * size, h = 42 * size;
    ctx.save();
    // base de pedra (elipse no chão) e muralha
    ctx.fillStyle = '#5e5a52'; ctx.beginPath(); ctx.ellipse(b.x, b.y, r * 1.15, r * 1.15 * proj.K, 0, 0, TAU); ctx.fill();
    const top = toScreen(pos.x, pos.y, h).y;
    const wall = ctx.createLinearGradient(b.x - r, 0, b.x + r, 0);
    wall.addColorStop(0, '#6f685c'); wall.addColorStop(0.45, '#a39a87'); wall.addColorStop(1, '#5a544a');
    ctx.fillStyle = wall; ctx.fillRect(b.x - r, top, r * 2, b.y - top);
    ctx.fillStyle = '#8d8574'; ctx.beginPath(); ctx.ellipse(b.x, b.y, r, r * proj.K, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#b9b09b'; ctx.beginPath(); ctx.ellipse(b.x, top, r, r * proj.K, 0, 0, TAU); ctx.fill();
    // ameias
    ctx.fillStyle = '#7c7464';
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = b.x + Math.cos(a) * r * 0.92, y = top + Math.sin(a) * r * 0.92 * proj.K; ctx.fillRect(x - 4 * size, y - 8 * size, 8 * size, 8 * size); }
    // pedras e canhoneiras
    ctx.strokeStyle = 'rgba(40,34,26,0.35)'; ctx.lineWidth = 1;
    for (let yy = top + 10 * size; yy < b.y - 4; yy += 10 * size) { ctx.beginPath(); ctx.moveTo(b.x - r, yy); ctx.lineTo(b.x + r, yy); ctx.stroke(); }
    ctx.fillStyle = '#1c1812';
    for (const dx of [-0.55, 0, 0.55]) ctx.fillRect(b.x + dx * r - 3.5 * size, top + (b.y - top) * 0.45, 7 * size, 5 * size);
    // mastro e bandeira (cor do clã dono; branca sem dono)
    const fx = b.x, fy = top - 4, fh = 34 * size;
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - fh); ctx.stroke();
    const wave = Math.sin(now / 260) * 4;
    ctx.fillStyle = info.c ?? '#e8e2d2'; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(fx, fy - fh); ctx.quadraticCurveTo(fx + 14 * size, fy - fh + wave, fx + 28 * size, fy - fh + 4 + wave);
    ctx.lineTo(fx + 28 * size, fy - fh + 19 * size + wave); ctx.quadraticCurveTo(fx + 14 * size, fy - fh + 15 * size - wave, fx, fy - fh + 16 * size); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (info.cl) { ctx.font = `bold ${Math.round(8 * size)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#000a'; ctx.fillText(info.cl, fx + 14 * size, fy - fh + 12 * size + wave / 2); }
    ctx.restore();
  }
  if (info.br) emit({ type: 'smoke', x: pos.x + rnd(-40, 40), y: pos.y + rnd(-30, 30), z: 50, vz: rnd(10, 25), vx: rnd(-10, 10), vy: rnd(-10, 10), life: 1.2, size: rnd(6, 10), grow: 14 });
}

/** Casco (sprite ou arte procedural) de um navio ou criatura. */
function drawHull(info: ShipSnap, pos: { x: number; y: number; a: number }, now: number, seed: number) {
  const sc = toScreen(pos.x, pos.y), mon = monsterOf(info), size = sizeOf(info);
  // criatura sem arte própria: usa o sprite base com outra cor e tamanho
  const own = Sprites.has(info.m);
  const model = own ? info.m : mon ? mon.sprite : 'sloop';
  // pirata sem arte própria: casco escurecido; criatura: outra cor
  const dz = info.dz ? DESIGNS[info.dz] : null;
  const filter = dz ? dz.filter : own ? undefined : mon?.pirate ? 'brightness(0.75) saturate(0.65) contrast(1.12)' : mon?.hue ? `hue-rotate(${mon.hue}deg) saturate(0.75) brightness(0.92)` : undefined;
  // pirata: usa o sprite do modelo de navio, já no tamanho dele
  const scale = own || (mon?.pirate && Sprites.has(mon.sprite)) ? 1 : size;
  if (dz) { // design: um brilho suave na cor dele, embaixo do casco
    const g = ctx.createRadialGradient(sc.x, sc.y, 6, sc.x, sc.y, 60);
    g.addColorStop(0, dz.glow + '88'); g.addColorStop(1, dz.glow + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sc.x, sc.y, 64, 34, 0, 0, TAU); ctx.fill();
  }
  if (Sprites.draw(ctx, model, sc.x, sc.y, { angle: pos.a, time: now, tint: dz ? dz.tint : info.c, phase: seed % 1, scale, filter })) {
    if (info.br) { // em chamas: brilho alaranjado tremulando
      const c = toScreen(pos.x, pos.y, 30), grd = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 55);
      grd.addColorStop(0, `rgba(255,120,30,${0.35 + Math.sin(now / 70) * 0.12})`); grd.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(c.x, c.y, 55, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    }
  } else {
    groundBegin(); ctx.translate(pos.x, pos.y); ctx.rotate(pos.a); ctx.scale(SHIP_SCALE * scale, SHIP_SCALE * scale);
    if (filter) ctx.filter = filter;
    if (info.k === 1 && !mon?.pirate) drawSerpent(ctx, info, now, seed); else drawShipBody(ctx, info, now, seed);
    ctx.restore();
  }
}

/** Chefão ou almirante: sombra escura pulsando na água e fiapos de fumaça em volta. */
function drawAura(pos: { x: number; y: number }, size: number, now: number, admiral: boolean) {
  const w = toScreen(pos.x, pos.y), r = 95 * size, pulse = 0.5 + Math.sin(now / 420) * 0.5;
  ctx.save();
  const grd = ctx.createRadialGradient(w.x, w.y, r * 0.3, w.x, w.y, r);
  const c = admiral ? '120,40,170' : '170,30,20';
  grd.addColorStop(0, `rgba(${c},${0.28 + 0.12 * pulse})`); grd.addColorStop(1, `rgba(${c},0)`);
  ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(w.x, w.y, r, r * proj.K, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(${admiral ? '210,160,255' : '255,140,90'},${0.35 + 0.25 * pulse})`; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -now / 50;
  ctx.beginPath(); ctx.ellipse(w.x, w.y, r * 0.85, r * 0.85 * proj.K, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  if (settings.gfx.particles && Math.random() < 0.35)
    emit({ type: 'smoke', x: pos.x + rnd(-70, 70) * size, y: pos.y + rnd(-50, 50) * size, z: rnd(20, 60), vz: rnd(8, 20), vx: rnd(-8, 8), vy: rnd(-8, 8), life: rnd(1.2, 2), size: rnd(8, 14), grow: 16 });
}

function drawShip(s: ShipView, pos: { x: number; y: number; a: number }, isMe: boolean, now: number) {
  const info = s.info;
  if (info.fo) { drawFort(s, pos, now); drawPlate(s, pos, isMe, now); return; }
  const mon = monsterOf(info), size = sizeOf(info);
  if (info.b) drawAura(pos, size, now, !!mon?.admiral);
  if (info.pe && settings.gfx.pets) drawPet(s, pos, now, true);
  drawHull(info, pos, now, s.seed);
  if (info.pe && settings.gfx.pets) drawPet(s, pos, now, false);
  // casco avariado: fumaça escura abaixo da metade, fogo abaixo de um quarto (navios)
  const frac = info.hp / info.mhp;
  if (settings.gfx.particles && (info.k === 0 || mon?.pirate) && frac < 0.5) {
    if (Math.random() < (0.5 - frac) * 0.6)
      emit({ type: 'smoke', x: pos.x + rnd(-25, 25), y: pos.y + rnd(-18, 18), z: rnd(40, 70), vz: rnd(14, 30), vx: rnd(-8, 8), vy: rnd(-8, 8), life: rnd(1, 1.8), size: rnd(7, 12), grow: 18 });
    if (frac < 0.25 && Math.random() < 0.35)
      emit({ type: 'spark', x: pos.x + rnd(-22, 22), y: pos.y + rnd(-16, 16), z: rnd(35, 60), vz: rnd(25, 55), vx: rnd(-10, 10), vy: rnd(-10, 10), life: rnd(0.4, 0.8), size: rnd(2.5, 4), color: Math.random() < 0.5 ? '#ffb347' : '#ff6a2a' });
  }
  if (info.sh) drawShield(pos, size, now);
  if (info.rp) drawRepair(pos, size, now);
  if (info.sg || info.ry) drawWeaponAura(pos, size, now, !!info.sg, !!info.ry);
  if (info.fz) drawFrost(pos, size, now);
  if (info.sm && Math.random() < 0.7) // fumaça: nuvem cinza em volta do navio
    emit({ type: 'smoke', x: pos.x + rnd(-55, 55), y: pos.y + rnd(-40, 40), z: rnd(10, 40), vz: rnd(4, 14), vx: rnd(-12, 12), vy: rnd(-12, 12), life: rnd(1.2, 2), size: rnd(12, 20), grow: 22 });
  if (info.pz && Math.random() < 0.25) // veneno: bolhas verdes subindo
    emit({ type: 'spark', x: pos.x + rnd(-30, 30), y: pos.y + rnd(-20, 20), z: 30, vz: rnd(20, 40), vx: 0, vy: 0, life: 0.8, size: 2.5, color: '#7dff6a' });
  drawPlate(s, pos, isMe, now);
}

/** Canhões de ponta: anel dourado na postura de cerco e chamas vermelhas sob o Grito de Guerra. */
function drawWeaponAura(pos: { x: number; y: number }, size: number, now: number, siege: boolean, rally: boolean) {
  groundBegin();
  const r = 62 * size;
  if (siege) {
    ctx.strokeStyle = `rgba(255,215,110,${0.55 + Math.sin(now / 160) * 0.2})`; ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]); ctx.lineDashOffset = now / 40;
    ctx.beginPath(); ctx.arc(pos.x, pos.y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  if (rally) {
    const g = ctx.createRadialGradient(pos.x, pos.y, r * 0.4, pos.x, pos.y, r * 1.25);
    g.addColorStop(0, 'rgba(255,60,40,0)'); g.addColorStop(0.75, `rgba(255,70,40,${0.18 + Math.sin(now / 220) * 0.08})`); g.addColorStop(1, 'rgba(255,70,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pos.x, pos.y, r * 1.25, 0, TAU); ctx.fill();
  }
  ctx.restore();
  if (rally && settings.gfx.particles && Math.random() < 0.3)
    emit({ type: 'spark', x: pos.x + rnd(-40, 40) * size, y: pos.y + rnd(-30, 30) * size, z: rnd(10, 40), vz: rnd(30, 60), vx: 0, vy: 0, life: rnd(0.5, 0.9), size: rnd(2, 3), color: Math.random() < 0.5 ? '#ff6a3a' : '#ffd23a' });
}

/** Mascote: segue o navio com atraso suave. O papagaio voa por cima; a tartaruga nada atrás;
 *  macaco e gato vão num botezinho rebocado. `under`: a parte que fica embaixo do casco (água e bote). */
const petPos = new Map<number, { x: number; y: number; t: number }>();
function drawPet(s: ShipView, pos: { x: number; y: number; a: number }, now: number, under: boolean) {
  const kind = s.info.pe!, fly = kind === 'papagaio', id = s.info.id;
  const size = sizeOf(s.info), back = fly ? 30 * size : 95 + 110 * size, side = fly ? 40 * size : 24;
  const tx = pos.x - Math.cos(pos.a) * back - Math.sin(pos.a) * side, ty = pos.y - Math.sin(pos.a) * back + Math.cos(pos.a) * side;
  let p = petPos.get(id);
  if (!p || Math.hypot(p.x - tx, p.y - ty) > 600) p = { x: tx, y: ty, t: now };
  if (under) { // anda uma vez por quadro (na passada de baixo)
    const k = Math.min(1, (now - p.t) / 1000 * (fly ? 4 : 2.5));
    p.x += (tx - p.x) * k; p.y += (ty - p.y) * k; p.t = now;
    petPos.set(id, p);
    if (petPos.size > 200) for (const k2 of petPos.keys()) { if (!state.ships.has(k2)) petPos.delete(k2); }
  }
  if (fly ? under : !under) return; // o papagaio só aparece na passada de cima; os outros na de baixo
  const bob = Math.sin(now / (fly ? 160 : 500) + id) * (fly ? 6 : 2);
  const sc = toScreen(p.x, p.y, fly ? 95 + bob : 4 + bob);
  ctx.save();
  if (!fly) {
    const w = toScreen(p.x, p.y);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(w.x, w.y + 2, 16, 6, 0, 0, TAU); ctx.fill();
    if (kind === 'macaco' || kind === 'gato') { // botezinho
      ctx.fillStyle = '#6a4424'; ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(w.x, w.y - 2, 15, 6, 0, 0, TAU); ctx.fill(); ctx.stroke();
    }
  } else { // sombra do papagaio na água
    const w = toScreen(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(w.x, w.y, 8, 3, 0, 0, TAU); ctx.fill();
  }
  ctx.font = `${fly ? 20 : 18}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.filter = 'saturate(0.45) brightness(0.72) sepia(0.3)'; // mascote no mesmo tom gasto do resto
  if (fly && Math.sin(now / 90) > 0) { ctx.translate(sc.x, sc.y); ctx.scale(1, 0.85); ctx.fillText(PETS[kind].icon, 0, 0); }
  else ctx.fillText(PETS[kind].icon, sc.x, sc.y - (kind === 'tartaruga' ? 0 : 6));
  ctx.restore(); ctx.textBaseline = 'alphabetic';
}

/** Reparo em alto-mar: faíscas de carpintaria no convés e um martelo batendo acima do navio. */
function drawRepair(pos: { x: number; y: number }, size: number, now: number) {
  if (settings.gfx.particles && Math.random() < 0.4)
    emit({ type: 'spark', x: pos.x + rnd(-24, 24) * size, y: pos.y + rnd(-16, 16) * size, z: rnd(25, 50), vz: rnd(30, 70), vx: rnd(-25, 25), vy: rnd(-25, 25), life: rnd(0.3, 0.6), size: rnd(1.5, 2.5), color: Math.random() < 0.5 ? '#d2bb88' : '#ece4d0', grav: 220 });
  const p = toScreen(pos.x, pos.y, 120 * size + 26), swing = Math.sin(now / 110) * 0.6;
  ctx.save();
  ctx.translate(p.x, p.y); ctx.scale(1 / cam.zoom, 1 / cam.zoom);
  ctx.fillStyle = 'rgba(20,40,20,0.7)'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#8fb07a'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.rotate(swing); fillIcons(ctx, '🔨', -8, 5, '#d8ccb0', 16);
  ctx.restore(); ctx.textBaseline = 'alphabetic';
}

/** Casco afundando: inclina, desce e some sob a linha d'água. */
function drawSinking(o: (typeof sinking)[number], now: number) {
  const k = Math.min(1, (now - o.t0) / SINK_MS), sc = toScreen(o.x, o.y), size = sizeOf(o.info);
  ctx.save();
  ctx.beginPath(); ctx.rect(sc.x - 400, sc.y - 600, 800, 600 + 4 * size); ctx.clip(); // só o que está acima d'água
  ctx.globalAlpha = 1 - k * 0.5;
  ctx.translate(sc.x, sc.y + k * k * 90 * size); ctx.rotate((o.seed % 2 > 1 ? 1 : -1) * k * 0.45); ctx.translate(-sc.x, -sc.y);
  drawHull(o.info, o, now, o.seed);
  ctx.restore();
  if (settings.gfx.particles && Math.random() < 0.5)
    emit({ type: 'foam', x: o.x + rnd(-40, 40) * size, y: o.y + rnd(-25, 25) * size, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.8, size: rnd(2, 4) });
}

/** Quadro de missões do porto: ! (missão nova), ? com lacre (pronta para entregar), ? desbotado (em andamento). */
function drawMissionMark(now: number) {
  const h = state.harbor, mark = missionMark();
  if (!h || !mark) return;
  const p = toScreen(h.x + h.r * 0.35, h.y - h.r * 0.2, 175 + Math.sin(now / 380) * 6);
  // aviso de papel pregado: tinta escura, cravo em cima e lacre quando há recompensa a receber
  const off = mark === 'andamento';
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(Math.sin(now / 900) * 0.04);
  if (off) ctx.globalAlpha = 0.65;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-13, -17, 30, 39);
  ctx.beginPath(); // borda rasgada
  ctx.moveTo(-15, -19); ctx.lineTo(-4, -20); ctx.lineTo(6, -18.5); ctx.lineTo(15, -19.5); ctx.lineTo(14.5, 6); ctx.lineTo(15.5, 18);
  ctx.lineTo(7, 19.5); ctx.lineTo(1, 17.5); ctx.lineTo(-6, 20); ctx.lineTo(-15.5, 18); ctx.lineTo(-14.5, 3); ctx.closePath();
  const paper = ctx.createLinearGradient(-15, -19, 15, 20); paper.addColorStop(0, off ? '#a8a08c' : '#d6c498'); paper.addColorStop(1, off ? '#857c68' : '#a88e5e');
  ctx.fillStyle = paper; ctx.fill(); ctx.strokeStyle = '#3a2814'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#2e2014'; ctx.font = "bold 27px 'Palatino Linotype', Palatino, Georgia, serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(mark === 'nova' ? '!' : '?', 0, 2);
  ctx.fillStyle = '#2a2722'; ctx.beginPath(); ctx.arc(0, -16, 2.4, 0, TAU); ctx.fill();
  if (mark === 'pronta') { ctx.fillStyle = '#7a2418'; ctx.beginPath(); ctx.arc(10, 14, 5.5, 0, TAU); ctx.fill(); ctx.strokeStyle = '#4a120c'; ctx.stroke(); }
  ctx.restore(); ctx.textBaseline = 'alphabetic';
}

/** Preso no gelo: placa de gelo azulada sob o navio, com cristais. */
function drawFrost(pos: { x: number; y: number }, size: number, now: number) {
  const w = toScreen(pos.x, pos.y), r = 62 * size;
  ctx.save();
  ctx.globalAlpha = 0.55 + Math.sin(now / 300) * 0.08;
  const grd = ctx.createRadialGradient(w.x, w.y, 4, w.x, w.y, r);
  grd.addColorStop(0, 'rgba(235,250,255,0.9)'); grd.addColorStop(0.7, 'rgba(150,210,255,0.55)'); grd.addColorStop(1, 'rgba(150,210,255,0)');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(w.x, w.y, r, r * proj.K, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6, x = w.x + Math.cos(a) * r * 0.75, y = w.y + Math.sin(a) * r * 0.75 * proj.K;
    ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke();
  }
  ctx.restore();
}

/** Placa com nome, nível e vida (acima do navio, da criatura ou do forte). */
function drawPlate(s: ShipView, pos: { x: number; y: number }, isMe: boolean, now: number) {
  const info = s.info, mon = monsterOf(info), size = sizeOf(info);
  if (info.fo && info.sh) drawShield(pos, size * 1.4, now);
  const { x, y } = toScreen(pos.x, pos.y, (info.fo ? 92 : info.k === 1 && !mon?.pirate ? 92 : 150) * size);
  const ui = settings.ui;
  if (!(isMe ? ui.myBar : ui.bars) && !ui.names) return;
  ctx.save(); // a placa não encolhe nem cresce com o zoom
  ctx.translate(x, y); ctx.scale(1 / cam.zoom, 1 / cam.zoom); ctx.translate(-x, -y);
  drawPlateAt(s, pos, isMe, x, y);
  ctx.restore();
}
function drawPlateAt(s: ShipView, pos: { x: number; y: number }, isMe: boolean, x: number, y: number) {
  const info = s.info, mon = monsterOf(info), ui = settings.ui, showBar = isMe ? ui.myBar : ui.bars;
  const rel = clanRel(info.ci);
  const mate = !isMe && ((info.k === 0 && isMate(info.id)) || rel === 'mesmo' || rel === 'alianca');
  const enemy = !isMe && rel === 'guerra';
  const hostile = !isMe && !mate && info.k === 0 && canAttack(s, pos);
  // pirata comum com pouco casco: dá para abordar
  const boardable = !!mon?.pirate && !mon.admiral && info.hp > 0 && info.hp < info.mhp * BOARD.hpFrac;
  const owner = info.fo ? (info.cl ? ` · [${info.cl}]${info.tw ? ` ${TOWERS[info.tw].icon}` : ''}` : ' · sem dono') : '';
  const main = isMe ? '#d8c08c' : mate ? '#a3b98a' : enemy ? '#ff5a4a' : info.b ? '#c9a866' : hostile ? '#b8806e' : info.k === 0 ? '#ece4d0' : info.lv ? levelColor(info.lv) : '#ece4d0';
  // tag do clã na cor da diplomacia: verde (seu clã e aliados), vermelha (guerra), branca (neutros)
  const tagColor = rel === 'mesmo' || rel === 'alianca' ? '#8fb07a' : rel === 'guerra' ? '#ff5a4a' : '#ece4d0';
  const parts: [string, string][] = [];
  if (ui.names || info.k === 1) {
    if (info.lv) {
      parts.push([`${hostile ? '⚔ ' : ''}${mate && info.k === 0 ? '⚓ ' : ''}${mon?.pirate ? '☠ ' : ''}${info.fo ? '🏰 ' : ''}${info.pe ? `${PETS[info.pe].icon} ` : ''}`, main]);
      if (info.cl && !info.fo && ui.tags) parts.push([`[${info.cl}] `, tagColor]);
      if (info.dv && ui.titles) parts.push([`${DIVISIONS[info.dv].icon} `, DIVISIONS[info.dv].color]);
      parts.push([info.n, main]);
      if (info.ti && ui.titles) parts.push([` «${info.ti}»`, '#f3cf7a']);
      parts.push([` · Nv ${info.lv}${owner}${boardable ? ' · abordar (B)' : ''}`, main]);
    } else parts.push([info.n, main]);
  }
  const label = parts.map((p) => p[0]).join('');
  ctx.font = `600 ${info.b ? 14 : 12}px 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif`; ctx.textAlign = 'left';
  ctx.fontVariantCaps = 'small-caps';
  const isz = info.b ? 14 : 12, tw = measureIcons(ctx, label, isz), w = Math.max(info.b ? 160 : 64, tw + 18);
  if (label) {
    // tabuinha pregada: madeira escura com veio, borda queimada e dois cravos de ferro
    const l = Math.round(x - w / 2), t = Math.round(y - 12), h = 18;
    const wood = ctx.createLinearGradient(0, t, 0, t + h);
    if (info.b) { wood.addColorStop(0, 'rgba(74,30,20,0.92)'); wood.addColorStop(1, 'rgba(38,14,10,0.92)'); }
    else { wood.addColorStop(0, 'rgba(70,50,32,0.88)'); wood.addColorStop(0.5, 'rgba(52,36,24,0.88)'); wood.addColorStop(1, 'rgba(34,23,15,0.9)'); }
    ctx.fillStyle = wood; ctx.fillRect(l, t, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; // veios
    ctx.fillRect(l + 3, t + 5, w * 0.55, 1); ctx.fillRect(l + w * 0.35, t + 12, w * 0.6 - 3, 1);
    ctx.strokeStyle = 'rgba(12,8,5,0.95)'; ctx.lineWidth = 1; ctx.strokeRect(l + 0.5, t + 0.5, w - 1, h - 1);
    ctx.fillStyle = 'rgba(255,240,210,0.08)'; ctx.fillRect(l + 1, t + 1, w - 2, 1);
    for (const nx of [l + 4.5, l + w - 4.5]) { // cravos
      ctx.fillStyle = '#1a1714'; ctx.beginPath(); ctx.arc(nx, t + h / 2, 2.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7a756a'; ctx.beginPath(); ctx.arc(nx - 0.6, t + h / 2 - 0.6, 0.9, 0, TAU); ctx.fill();
    }
    let px = x - tw / 2;
    ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowOffsetY = 1;
    for (const [tx, c] of parts) if (tx) px += fillIcons(ctx, tx, px, y + 1, c, isz); // ícones de traço, não emojis
    ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  }
  ctx.textAlign = 'center'; ctx.fontVariantCaps = 'normal';
  if (!showBar) return;
  const bw = w - 10, frac = Math.max(0, info.hp / info.mhp);
  ctx.fillStyle = '#0d0a08'; ctx.fillRect(x - bw / 2 - 1, y + 7, bw + 2, 6);
  const col = frac > 0.5 ? ['#93a876', '#4e6636'] : frac > 0.25 ? ['#c2a466', '#7e6230'] : ['#b07a68', '#6a2a20'];
  const grd = ctx.createLinearGradient(0, y + 8, 0, y + 12); grd.addColorStop(0, col[0]!); grd.addColorStop(1, col[1]!);
  ctx.fillStyle = grd; ctx.fillRect(x - bw / 2, y + 8, bw * frac, 4);
  if (info.mwd) { // Couraça logo abaixo do casco
    ctx.fillStyle = '#0a1214'; ctx.fillRect(x - bw / 2, y + 13, bw, 2);
    ctx.fillStyle = '#7f98a6'; ctx.fillRect(x - bw / 2, y + 13, bw * Math.max(0, Math.min(1, (info.wd ?? 0) / info.mwd)), 3);
  }
  let ix = x + w / 2 + 4; // estados como ícones de traço
  const st = (e: string, c: string) => { ix += fillIcons(ctx, e, ix, y + 3, c, 13, c) + 3; };
  if (info.sl) st('⛓', '#b8b0a0');
  if (info.br) st('🔥', '#c08a5a');
  if (info.pz) st('🧪', '#9ab07a');
  if (info.fz) st('❄', '#a8c0cc');
  if (info.sh) st('🛡', '#c9b48a');
}

/** Baú da Corrida das Pérolas: caixa de madeira boiando, com brilho perolado. */
function drawChest([id, x, y]: [number, number, number], now: number) {
  const bob = Math.sin(now / 380 + id) * 2, w = toScreen(x, y), s = toScreen(x, y, 8 + bob);
  const glow = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 34);
  glow.addColorStop(0, `rgba(255,250,235,${0.45 + Math.sin(now / 200 + id) * 0.15})`); glow.addColorStop(1, 'rgba(255,250,235,0)');
  ctx.fillStyle = 'rgba(0,15,35,0.35)'; ctx.beginPath(); ctx.ellipse(w.x, w.y, 16, 16 * proj.K, 0, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(s.x, s.y, 34, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#7a4a1e'; ctx.fillRect(s.x - 12, s.y - 6, 24, 14);
  ctx.fillStyle = '#9b6230'; ctx.beginPath(); ctx.ellipse(s.x, s.y - 6, 12, 6, 0, Math.PI, TAU); ctx.fill();
  ctx.strokeStyle = '#b8955a'; ctx.lineWidth = 2; ctx.strokeRect(s.x - 12, s.y - 6, 24, 14);
  ctx.beginPath(); ctx.moveTo(s.x, s.y - 12); ctx.lineTo(s.x, s.y + 8); ctx.stroke();
  ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(s.x + 6, s.y - 9, 3, 0, TAU); ctx.fill();
}

/** Brilho com peça de mapa: um faiscar dourado na água que gira devagar. */
/** Destroços: tábuas, um barril e um pedaço de vela boiando, balançando com as ondas. */
/** Boia da regata: flutuador listrado de vermelho e branco com bandeirola e o número; a próxima pulsa. */
function drawBuoy(x: number, y: number, i: number, next: boolean, now: number) {
  const bob = Math.sin(now / 420 + i) * 3;
  groundBegin();
  ctx.strokeStyle = next ? `rgba(255,220,120,${0.5 + 0.4 * Math.sin(now / 200)})` : 'rgba(255,255,255,0.35)'; ctx.lineWidth = next ? 4 : 2;
  ctx.beginPath(); ctx.arc(x, y, REGATTA.radius, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, 18 + ((now / 30) % 14), 0, TAU); ctx.stroke();
  ctx.restore();
  const p = toScreen(x, y, 6 + bob);
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(0,10,25,0.3)'; ctx.beginPath(); ctx.ellipse(0, 8 - bob, 14, 5, 0, 0, TAU); ctx.fill();
  for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#f4f4f4' : '#d8322a'; ctx.fillRect(-8, -18 + k * 7, 16, 7); }
  ctx.fillStyle = '#d8322a'; ctx.beginPath(); ctx.ellipse(0, 3, 10, 5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, -40); ctx.stroke();
  ctx.fillStyle = next ? '#c9a866' : '#ece4d0'; ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(16 + Math.sin(now / 150) * 2, -35); ctx.lineTo(0, -30); ctx.fill();
  ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000a';
  ctx.strokeText(String(i + 1), 0, -46); ctx.fillStyle = next ? '#d8c08c' : '#fff'; ctx.fillText(String(i + 1), 0, -46);
  ctx.restore();
}
function drawWreck([id, x, y]: [number, number, number], now: number) {
  const bob = Math.sin(now / 700 + id) * 2, rot = Math.sin(now / 1900 + id) * 0.12 + id;
  groundBegin();
  ctx.translate(x, y + bob); ctx.rotate(rot);
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(0, 0, 44, 30, 0, 0, TAU); ctx.fill(); // espuma
  const plank = (px: number, py: number, w: number, h: number, a: number) => {
    ctx.save(); ctx.translate(px, py); ctx.rotate(a);
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#4a2f18'; ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#9a6a40'; ctx.fillRect(-w / 2, -h / 2, w, h * 0.3);
    ctx.restore();
  };
  plank(-14, -6, 40, 7, 0.3); plank(10, 8, 34, 6, -0.5); plank(4, -14, 26, 6, 1.2);
  ctx.fillStyle = '#d9cfb4'; ctx.beginPath(); ctx.moveTo(-26, 8); ctx.lineTo(-8, 16); ctx.lineTo(-18, 24); ctx.closePath(); ctx.fill(); // vela rasgada
  ctx.restore();
  const b = toScreen(x + 18, y - 4, 6 + bob); // barril em pé
  ctx.fillStyle = '#6a4424'; ctx.beginPath(); ctx.ellipse(b.x, b.y, 7, 9, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(b.x - 7, b.y - 3); ctx.lineTo(b.x + 7, b.y - 3); ctx.moveTo(b.x - 7, b.y + 3); ctx.lineTo(b.x + 7, b.y + 3); ctx.stroke();
  if (settings.gfx.glints) { const p = toScreen(x, y, 30 + Math.sin(now / 400 + id) * 4); ctx.globalAlpha = 0.85; fillIcons(ctx, '📦', p.x - 7, p.y, '#d8ccb0', 14); ctx.globalAlpha = 1; }
}
function drawGlint([id, x, y]: [number, number, number], now: number) {
  const s = toScreen(x, y, 4), pulse = 0.6 + Math.sin(now / 260 + id) * 0.4, rot = now / 1400 + id;
  ctx.globalCompositeOperation = 'lighter';
  if (settings.gfx.glints) {
    const glow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, 30);
    glow.addColorStop(0, `rgba(255,226,140,${0.55 * pulse})`); glow.addColorStop(1, 'rgba(255,226,140,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(s.x, s.y, 30, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = `rgba(255,244,205,${0.5 + 0.5 * pulse})`; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) { // estrela de quatro pontas
    const a = rot + i * Math.PI / 2, r = i % 2 ? 9 : 15;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * proj.K); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Mina boiando: esfera escura com pinos e luz piscando (verde = sua, vermelha = de outro capitão). */
function drawMine([id, x, y, mine]: MineSnap, now: number) {
  const bob = Math.sin(now / 420 + id) * 1.5, s = toScreen(x, y, 6 + bob), w = toScreen(x, y);
  ctx.fillStyle = 'rgba(0,15,35,0.35)'; ctx.beginPath(); ctx.ellipse(w.x, w.y, 13, 13 * proj.K, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + 0.3;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(a) * 12, s.y + Math.sin(a) * 9); ctx.stroke();
  }
  const grd = ctx.createRadialGradient(s.x - 3, s.y - 3, 1, s.x, s.y, 9);
  grd.addColorStop(0, '#6a6a6a'); grd.addColorStop(1, '#141414');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, TAU); ctx.fill();
  const on = Math.floor(now / 450 + id) % 2 === 0;
  ctx.fillStyle = mine ? (on ? '#8fb07a' : '#2d6b33') : (on ? '#ff4a3a' : '#6b2018');
  if (on) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10; }
  ctx.beginPath(); ctx.arc(s.x, s.y - 8, 2.6, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
}

/** Escudo: bolha azulada em volta do navio, pulsando. */
function drawShield(pos: { x: number; y: number }, size: number, now: number) {
  const c = toScreen(pos.x, pos.y, 34 * size), r = 78 * size, pulse = 0.5 + Math.sin(now / 160) * 0.15;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grd = ctx.createRadialGradient(c.x, c.y, r * 0.55, c.x, c.y, r);
  grd.addColorStop(0, 'rgba(120,200,255,0)'); grd.addColorStop(0.85, `rgba(120,200,255,${0.18 * pulse})`); grd.addColorStop(1, `rgba(190,235,255,${0.55 * pulse})`);
  ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.8, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

/** Borda do mar: faixa escura onde o mapa acaba; no lado que leva a outro mar, uma linha de rota. */
function drawEdges(w: { w: number; h: number }, now: number) {
  const sides: Record<Side, [number, number, number, number]> = { norte: [0, 0, w.w, 0], sul: [0, w.h, w.w, w.h], oeste: [0, 0, 0, w.h], leste: [w.w, 0, w.w, w.h] };
  for (const [k, [x1, y1, x2, y2]] of Object.entries(sides) as [Side, [number, number, number, number]][]) {
    const g = state.passages.find((p) => passageSide(w, p) === k), nx = k === 'oeste' ? 1 : k === 'leste' ? -1 : 0, ny = k === 'norte' ? 1 : k === 'sul' ? -1 : 0;
    const band = ctx.createLinearGradient(x1, y1, x1 + nx * 90, y1 + ny * 90);
    band.addColorStop(0, 'rgba(6,12,14,0.75)'); band.addColorStop(1, 'rgba(6,12,14,0)');
    ctx.fillStyle = band;
    ctx.fillRect(Math.min(x1, x1 + nx * 90, x2), Math.min(y1, y1 + ny * 90, y2), Math.abs(x2 - x1) || 90, Math.abs(y2 - y1) || 90);
    if (!g) continue;
    const open = !!state.me && !seaBlock(g.to, state.me.lvl, state.me.ms.done), q = EDGE;
    ctx.strokeStyle = open ? 'rgba(150,200,170,0.4)' : 'rgba(170,170,175,0.25)'; ctx.lineWidth = 3;
    ctx.setLineDash([26, 20]); ctx.lineDashOffset = -now / 60;
    ctx.beginPath(); ctx.moveTo(x1 + nx * q, y1 + ny * q); ctx.lineTo(x2 + nx * q, y2 + ny * q); ctx.stroke(); ctx.setLineDash([]);
  }
}

/** Passagem para outro mar: redemoinho na água, boias e placa com o destino. */
function drawPassage(g: Passage, now: number) {
  const open = !!state.me && !seaBlock(g.to, state.me.lvl, state.me.ms.done), to = MAPS[g.to];
  groundBegin();
  ctx.translate(g.x, g.y);
  { // redemoinho: espiral de espuma girando para o centro, com o olho escuro
    const eye = ctx.createRadialGradient(0, 0, 4, 0, 0, g.r * 0.8);
    eye.addColorStop(0, open ? 'rgba(4,20,30,0.75)' : 'rgba(20,20,30,0.5)'); eye.addColorStop(1, 'rgba(4,20,30,0)');
    ctx.fillStyle = eye; ctx.beginPath(); ctx.arc(0, 0, g.r * 0.8, 0, TAU); ctx.fill();
    const spin = now / 900;
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) {
      ctx.strokeStyle = open ? `rgba(200,255,240,${0.35 - arm * 0.04})` : 'rgba(210,210,220,0.25)'; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.05) { const a = spin + arm * TAU / 4 + t * 4.2, q = g.r * (0.95 - t * 0.85); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  for (let i = 0; i < 3; i++) { // anéis girando
    ctx.strokeStyle = open ? `rgba(140,255,215,${0.5 - i * 0.12})` : `rgba(190,190,205,${0.4 - i * 0.1})`;
    ctx.lineWidth = 5 - i; ctx.setLineDash([22, 14]); ctx.lineDashOffset = -now / (28 + i * 10);
    ctx.beginPath(); ctx.arc(0, 0, g.r - i * 24, 0, TAU); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
  const p = toScreen(g.x, g.y, 70), label = `${open ? '➜' : '🔒'} ${to.name} · Nv ${to.minLevel}+`;
  ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(8,16,24,0.7)'; ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - 15, w, 22, 5); ctx.fill();
  ctx.fillStyle = open ? '#9ab8a8' : '#c4c4cf'; ctx.fillText(label, p.x, p.y);
}

/** Mar da Tormenta: céu escuro e, de tempos em tempos, um relâmpago. */
function drawStorm(now: number) {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = 'rgba(10,14,30,0.18)'; ctx.fillRect(0, 0, W, H);
  const t = now % 9000;
  if (t < 140 || (t > 260 && t < 330)) { ctx.fillStyle = `rgba(225,230,255,${t < 140 ? 0.28 : 0.16})`; ctx.fillRect(0, 0, W, H); }
}

/** Mar das Cinzas e Fenda Vulcânica: ar pesado, cinza caindo e brasas subindo (mais brasas na Fenda). */
const ASH = Array.from({ length: 70 }, (_, i) => ({ x: Math.random(), y: Math.random(), v: 0.5 + Math.random(), ember: i % 5 === 0 }));
function drawAsh(now: number, hot: boolean) {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = hot ? 'rgba(90,30,10,0.16)' : 'rgba(40,30,28,0.18)'; ctx.fillRect(0, 0, W, H);
  for (const p of ASH) {
    const up = p.ember && hot, t = now / 1000;
    const x = ((p.x + Math.sin(t * 0.3 + p.y * 9) * 0.02) % 1) * W;
    const y = (((up ? p.y - t * 0.03 * p.v : p.y + t * 0.02 * p.v) % 1 + 1) % 1) * H;
    ctx.fillStyle = up ? `rgba(255,140,60,${0.5 + 0.3 * Math.sin(t * 4 + p.x * 20)})` : p.ember ? 'rgba(255,120,50,0.35)' : 'rgba(200,190,185,0.35)';
    ctx.fillRect(x, y, up ? 2.5 : 2, up ? 2.5 : 2);
  }
}

/** Clima da temporada (por cima do mar, leve para não atrapalhar a caçada). */
const FLAKES = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), v: 0.4 + Math.random() * 0.8, r: 1 + Math.random() * 2 }));
function drawSeason(kind: 'neve' | 'sol' | 'fogos' | 'nevoa', now: number) {
  const W = canvas.width, H = canvas.height, t = now / 1000;
  if (kind === 'neve') {
    ctx.fillStyle = 'rgba(200,225,255,0.05)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const p of FLAKES) {
      const x = ((p.x + Math.sin(t * 0.5 + p.y * 12) * 0.015) % 1) * W, y = ((p.y + t * 0.04 * p.v) % 1) * H;
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, TAU); ctx.fill();
    }
  } else if (kind === 'sol') {
    const g = ctx.createRadialGradient(W * 0.85, H * 0.05, 10, W * 0.85, H * 0.05, Math.max(W, H) * 0.7);
    g.addColorStop(0, `rgba(255,230,150,${0.22 + 0.04 * Math.sin(t)})`); g.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (kind === 'fogos') { //: de tempos em tempos um estouro colorido no alto da tela
    for (let i = 0; i < 3; i++) {
      const cycle = 2.6 + i * 0.7, ph = (t + i * 1.3) % cycle, k = Math.floor((t + i * 1.3) / cycle);
      if (ph > 1.2) continue;
      const x = W * (0.2 + ((k * 0.37 + i * 0.29) % 0.6)), y = H * (0.1 + ((k * 0.23 + i * 0.17) % 0.25)), r = 20 + ph * 90, a = 1 - ph / 1.2;
      const hue = (k * 67 + i * 120) % 360;
      ctx.fillStyle = `hsla(${hue},90%,65%,${a})`;
      for (let j = 0; j < 14; j++) { const ang = (j / 14) * TAU; ctx.fillRect(x + Math.cos(ang) * r, y + Math.sin(ang) * r, 3, 3); }
    }
  }
}

/** Cor da névoa em cada mar. */
const FOG_TINT: Partial<Record<string, string>> = {
  brumas: '78,74,98', naufragios: '58,80,74', miragens: '112,96,68', eclipse: '42,36,64', cinzas: '62,55,52', fenda: '66,48,42', tormenta: '50,56,68', degelo: '98,110,118',
};
const fogTile = (() => { // nuvens que se repetem sem emenda
  const size = 256, c = offscreen(size, size), g = ctx2d(c), r = seeded(29);
  for (let i = 0; i < 46; i++) {
    const x = r() * size, y = r() * size, rad = 40 + r() * 60, a = 0.03 + r() * 0.05, dark = i % 2 === 0;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      grd.addColorStop(0, dark ? `rgba(20,26,28,${a})` : `rgba(225,228,220,${a})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  return c;
})();
const FOG_SCALE = 4; // desenhada pequena e ampliada: fica macia e sai barata
const fogCanvas = offscreen(1, 1), fogCtx = ctx2d(fogCanvas);
let fogPat: CanvasPattern | null = null;
/** Névoa do mar: cobre só o que o navio não enxerga. O servidor manda navios até VIEW_RADIUS; ela fecha um pouco antes. */
function drawFog(eye: { x: number; y: number }, now: number) {
  const W = Math.ceil(canvas.width / FOG_SCALE), H = Math.ceil(canvas.height / FOG_SCALE), K = proj.K, z = cam.zoom / FOG_SCALE;
  const ex = W / 2 + (eye.x - cam.x) * z, ey = H / 2 + (eye.y - cam.y) * K * z, far = VIEW_RADIUS * z;
  // a tela inteira está à vista: nada a desenhar
  if (Math.hypot(Math.max(ex, W - ex), Math.max(ey, H - ey) / K) < far * 0.8) return;
  if (fogCanvas.width !== W || fogCanvas.height !== H) { fogCanvas.width = W; fogCanvas.height = H; }
  const g = fogCtx;
  g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
  g.fillStyle = `rgba(${FOG_TINT[state.mapKey] ?? '66,76,76'},0.9)`; g.fillRect(0, 0, W, H);
  fogPat ??= g.createPattern(fogTile, 'repeat');
  if (fogPat) for (const [s, vx, vy] of settings.gfx.weather ? [[4.2, 14, 5], [2.6, -9, 7]] as const : []) { // presa ao mar, deslizando devagar
    g.save();
    g.translate(W / 2, H / 2); g.scale(z * s, z * s * K);
    const ox = -cam.x / s + now / 1000 * vx / s, oy = -cam.y / s + now / 1000 * vy / s;
    g.translate(ox, oy); g.fillStyle = fogPat;
    const hw = W / 2 / (z * s), hh = H / 2 / (z * s * K);
    g.fillRect(-ox - hw, -oy - hh, hw * 2, hh * 2);
    g.restore();
  }
  g.globalCompositeOperation = 'destination-out'; // abre o campo de visão
  g.save(); g.translate(ex, ey); g.scale(1, K);
  const hole = g.createRadialGradient(0, 0, far * 0.8, 0, 0, far);
  hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(0.35, 'rgba(0,0,0,.8)'); hole.addColorStop(0.75, 'rgba(0,0,0,.22)'); hole.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hole; g.beginPath(); g.arc(0, 0, far, 0, TAU); g.fill(); g.restore();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fogCanvas, 0, 0, W * FOG_SCALE, H * FOG_SCALE);
}

function drawStatic(key: string, x: number, y: number, fallback: StaticSprite | null) {
  const sc = toScreen(x, y);
  if (Sprites.draw(ctx, key, sc.x, sc.y) || !fallback) return;
  groundBegin(); ctx.drawImage(fallback.canvas, x - fallback.ox, y - fallback.oy); ctx.restore();
}

function drawMinimap() {
  const world = state.world, harbor = state.harbor, [c0, c1] = MAPS[state.mapKey].chart;
  if (!world) return;
  const W = miniCanvas.width, k = W / world.w;
  const grd = mctx.createRadialGradient(W / 2, W / 2, 10, W / 2, W / 2, W * 0.7);
  grd.addColorStop(0, c0); grd.addColorStop(1, c1);
  mctx.fillStyle = grd; mctx.fillRect(0, 0, W, W);
  mctx.strokeStyle = 'rgba(255,255,255,0.07)'; mctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) { const p = i * W / 8; mctx.beginPath(); mctx.moveTo(p, 0); mctx.lineTo(p, W); mctx.moveTo(0, p); mctx.lineTo(W, p); mctx.stroke(); }
  for (const z of MAPS[state.mapKey].patches ?? []) { // algas e correntes de degelo
    mctx.fillStyle = z.kind === 'algas' ? 'rgba(80,105,60,0.5)' : 'rgba(190,205,205,0.3)';
    mctx.beginPath(); mctx.arc(z.x * k, z.y * k, z.r * k, 0, TAU); mctx.fill();
  }
  for (const is of state.islands) {
    mctx.fillStyle = '#b0a080'; mctx.beginPath(); mctx.arc(is.x * k, is.y * k, Math.max(3, is.r * k + 1.5), 0, TAU); mctx.fill();
    mctx.fillStyle = '#56663e'; mctx.beginPath(); mctx.arc(is.x * k, is.y * k, Math.max(2, is.r * k - 1), 0, TAU); mctx.fill();
  }
  // anéis das zonas (a cor marca onde o mar começa a ficar perigoso)
  mctx.lineWidth = 2; mctx.setLineDash([5, 3]);
  if (harbor && state.mapKey === 'principal') for (const z of ZONE_KEYS) {
    const r = ZONES[z].from;
    if (!r) continue;
    mctx.strokeStyle = ZONES[z].color + 'dd';
    mctx.beginPath(); mctx.arc(harbor.x * k, harbor.y * k, r * k, 0, TAU); mctx.stroke();
  }
  mctx.lineWidth = 1;
  if (harbor) {
    mctx.strokeStyle = '#ffd166'; mctx.setLineDash([3, 2]);
    mctx.beginPath(); mctx.arc(harbor.x * k, harbor.y * k, harbor.r * k, 0, TAU); mctx.stroke();
  }
  mctx.setLineDash([]);
  // passagens para os outros mares: seta na borda
  for (const g of state.passages) {
    const open = !!state.me && !seaBlock(g.to, state.me.lvl, state.me.ms.done);
    mctx.fillStyle = mctx.strokeStyle = open ? '#8fc0a4' : '#8a8a92';
    const sd = passageSide(world, g); mctx.lineWidth = 3; mctx.beginPath();
    if (sd === 'norte' || sd === 'sul') { const y = sd === 'norte' ? 1.5 : W - 1.5; mctx.moveTo(0, y); mctx.lineTo(W, y); } else { const x = sd === 'oeste' ? 1.5 : W - 1.5; mctx.moveTo(x, 0); mctx.lineTo(x, W); }
    mctx.stroke();
    mctx.beginPath(); mctx.arc(g.x * k, g.y * k, 4.5, 0, TAU); mctx.fill();
    mctx.strokeStyle = '#0008'; mctx.lineWidth = 1; mctx.stroke();
  }
  mctx.strokeStyle = 'rgba(255,255,255,0.5)';
  const vw = canvas.width / cam.zoom, vh = canvas.height / proj.K / cam.zoom;
  mctx.strokeRect((cam.x - vw / 2) * k, (cam.y - vh / 2) * k, vw * k, vh * k);
  for (const p of state.mini) {
    if (p.id === state.myId || isMate(p.id)) continue;
    mctx.fillStyle = '#ff6b6b'; mctx.beginPath(); mctx.arc(p.x * k, p.y * k, 2.5, 0, TAU); mctx.fill();
  }
  // companheiros de grupo: verdes e maiores, sempre atualizados (vêm em todo snapshot)
  for (const m of state.me?.pt ?? []) {
    if (m.id === state.myId || m.d) continue;
    mctx.fillStyle = '#8fb07a'; mctx.strokeStyle = '#0b2a10'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.arc(m.x * k, m.y * k, 3.6, 0, TAU); mctx.fill(); mctx.stroke();
  }
  const rg = state.me?.rg; // regata: linha até a próxima boia e as que faltam
  if (rg) {
    mctx.strokeStyle = '#c9a866'; mctx.lineWidth = 1; mctx.setLineDash([3, 3]); mctx.beginPath();
    rg.pts.slice(rg.i).forEach((b, j) => (j ? mctx.lineTo(b.x * k, b.y * k) : mctx.moveTo(b.x * k, b.y * k))); mctx.stroke(); mctx.setLineDash([]);
    rg.pts.forEach((b, i) => { if (i < rg.i) return; mctx.fillStyle = i === rg.i ? '#c9a866' : '#ff6b5a'; mctx.beginPath(); mctx.arc(b.x * k, b.y * k, i === rg.i ? 3.5 : 2.5, 0, TAU); mctx.fill(); });
  }
  for (const [, x, y] of state.wrecks) { // destroços por perto
    mctx.fillStyle = '#c08a4a'; mctx.fillRect(x * k - 1.5, y * k - 1.5, 3, 3);
  }
  for (const [, x, y] of state.glints) { // brilhos por perto
    mctx.fillStyle = '#c9a866'; mctx.beginPath(); mctx.arc(x * k, y * k, 2, 0, TAU); mctx.fill();
  }
  for (const [, x, y] of leagueState.chests) { // baús por perto
    mctx.fillStyle = '#fffaf0'; mctx.beginPath(); mctx.arc(x * k, y * k, 2.2, 0, TAU); mctx.fill();
  }
  for (const fk of FORT_KEYS) { // fortes deste mar: quadrado na cor do dono
    const f = FORTS[fk];
    if (f.sea !== state.mapKey) continue;
    const o = clanState.forts[fk];
    mctx.fillStyle = o?.color ?? '#d8d2c2'; mctx.strokeStyle = '#000c'; mctx.lineWidth = 1.5;
    mctx.fillRect(f.at.x * k - 4, f.at.y * k - 4, 8, 8); mctx.strokeRect(f.at.x * k - 4, f.at.y * k - 4, 8, 8);
  }
  if (state.boss) { // chefão: caveira pulsando
    const [bx, by] = state.boss, pulse = 5 + Math.sin(performance.now() / 180) * 1.5;
    mctx.fillStyle = 'rgba(255,90,60,0.35)'; mctx.beginPath(); mctx.arc(bx * k, by * k, pulse + 3, 0, TAU); mctx.fill();
    mctx.font = '11px system-ui'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
    mctx.fillStyle = '#fff'; mctx.fillText('☠', bx * k, by * k + 1);
  }
  const mine = state.myId != null ? state.ships.get(state.myId) : undefined, me = mine ? mine.next : { x: cam.x, y: cam.y };
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000';
  mctx.beginPath(); mctx.arc(me.x * k, me.y * k, 3.5, 0, TAU); mctx.fill(); mctx.stroke();
}

// ---------- quadro ----------
let lastFrame = performance.now();
export function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
  const { ships, me, world, harbor } = state;
  const mine = state.myId != null ? ships.get(state.myId) : undefined;
  if (cam.look) { cam.x += (cam.look.x - cam.x) * Math.min(1, dt * 8); cam.y += (cam.look.y - cam.y) * Math.min(1, dt * 8); }
  else if (mine) { const p = renderPos(mine, now); cam.x = p.x; cam.y = p.y; }
  clampCam();
  cam.shake *= 0.88;
  if (!settings.gfx.shake) cam.shake = 0;
  cam.sx = Math.round(rnd(-cam.shake, cam.shake)); cam.sy = Math.round(rnd(-cam.shake, cam.shake));
  updateParticles(dt);
  drawWaterBase();
  // o mundo é desenhado com escala (zoom) em volta do centro da tela
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-canvas.width / 2, -canvas.height / 2);
  drawWater(now);
  if (world) {
    // --- plano do mar ---
    groundBegin();
    drawEdges(world, now);
    const hunted = me?.target != null ? ships.get(me.target)?.info : undefined; // caçando monstro, o círculo é o do arpão
    const ammo = hunted && monsterOf(hunted) && isBeast(monsterOf(hunted)!) ? HARPOON : me && state.ammo[me.ammo] ? ammoFor(me.ammo, me.wpn) : undefined;
    if (mine && !mine.info.d && ammo) {
      const p = renderPos(mine, now);
      ctx.strokeStyle = 'rgba(255,230,170,0.25)'; ctx.lineWidth = 2; ctx.setLineDash([6, 12]); ctx.lineDashOffset = -now / 60;
      ctx.beginPath(); ctx.arc(p.x, p.y, ammo.range, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const s of ships.values()) spawnWake(s, renderPos(s, now), dt);
    drawGroundParticles();
    for (const [id, s] of ships) {
      if (s.info.d) continue;
      const isTarget = id === me?.target;
      if (isTarget || id === state.hoverId) drawSelection(renderPos(s, now), isTarget, now, sizeOf(s.info));
    }
    drawGroundEffects(now);
    ctx.restore();
    // --- objetos em pé, de trás para a frente ---
    const vw = canvas.width / 2 / cam.zoom + 500, vh = canvas.height / proj.K / 2 / cam.zoom + 500;
    const near = (x: number, y: number) => Math.abs(x - cam.x) < vw && Math.abs(y - cam.y) < vh;
    drawDecor(now, near);
    drawPatches(now);
    const list: { y: number; draw: () => void }[] = [];
    for (const g of state.passages) if (near(g.x, g.y)) list.push({ y: g.y, draw: () => drawPassage(g, now) });
    if (harbor && near(harbor.x, harbor.y)) list.push({ y: harbor.y, draw: () => drawStatic('harbor', harbor.x, harbor.y, harborFallback) });
    for (const f of islandFallbacks) {
      const is = state.islands[f.i]!;
      if (near(is.x, is.y)) list.push({ y: is.y, draw: () => drawStatic(islandKey(f.i), is.x, is.y, f) });
      // vulcão ativo: fumaça subindo da cratera
      if (near(is.x, is.y) && MAPS[state.mapKey]?.biome === 'vulcanico' && settings.gfx.particles && Math.random() < 0.08) emit({ type: 'smoke', x: is.x + rnd(-6, 6), y: is.y + rnd(-6, 6), z: 20, vz: rnd(35, 60), vx: rnd(4, 14), vy: rnd(-4, 4), life: rnd(3, 4.5), size: is.r * 0.14, grow: is.r * 0.4 });
    }
    for (const [id, s] of ships) {
      if (s.info.d) continue;
      const pos = renderPos(s, now);
      list.push({ y: pos.y, draw: () => drawShip(s, pos, id === state.myId, now) });
    }
    for (let i = sinking.length - 1; i >= 0; i--) if (now - sinking[i]!.t0 > SINK_MS) sinking.splice(i, 1);
    for (const o of sinking) list.push({ y: o.y, draw: () => drawSinking(o, now) });
    if (harbor && near(harbor.x, harbor.y)) list.push({ y: harbor.y + 1, draw: () => drawMissionMark(now) });
    for (const m of state.mines) if (near(m[1], m[2])) list.push({ y: m[2], draw: () => drawMine(m, now) });
    for (const c of leagueState.chests) if (near(c[1], c[2])) list.push({ y: c[2], draw: () => drawChest(c, now) });
    for (const g of state.glints) if (near(g[1], g[2])) list.push({ y: g[2], draw: () => drawGlint(g, now) });
    for (const w of state.wrecks) if (near(w[1], w[2])) list.push({ y: w[2], draw: () => drawWreck(w, now) });
    const rg = state.me?.rg; // boias da regata (só quem está correndo vê)
    if (rg) rg.pts.forEach((b, i) => { if (i >= rg.i && i < rg.pts.length - 1 && near(b.x, b.y)) list.push({ y: b.y, draw: () => drawBuoy(b.x, b.y, i, i === rg.i, now) }); });
    list.sort((a, b) => a.y - b.y).forEach((o) => o.draw());
    // --- no ar ---
    drawAirParticles();
    drawAirEffects(now);
  }
  ctx.restore();
  if (world) {
    if (settings.gfx.weather) { // cinzas e tempestade (podem ser desligadas nas opções)
      if (state.mapKey === 'cinzas' || state.mapKey === 'fenda') drawAsh(now, state.mapKey === 'fenda');
      if (state.mapKey === 'tormenta') drawStorm(now);
      // temporada do calendário: neve, sol ou fogos sobre os mares abertos
      const ss = leagueState.events.season?.active;
      if (ss && MAPS[state.mapKey].persistent) drawSeason(SEASONS[ss.key].weather, now);
    }
    if (mine) drawFog(renderPos(mine, now), now);
    ctx.drawImage(vignette, 0, 0);
    drawMinimap();
  }
  requestAnimationFrame(frame);
}
