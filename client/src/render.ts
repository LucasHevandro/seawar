// Desenho do mundo: mar, objetos em pé (ordenados por profundidade), efeitos e minimapa.
import {
  TAU, ctx2d, drawSerpent, drawShipBody, makeHarborSprite, makeIslandSprite, offscreen, rnd, seeded, type StaticSprite,
} from './art.ts';
import {
  drawAirEffects, drawAirParticles, drawGroundEffects, drawGroundParticles, emit, updateParticles,
} from './fx.ts';
import { BOARD, FORTS, FORT_KEYS, TOWERS, PETS, MAPS, seaBlock, type Passage, MONSTERS, SHIP_MODELS, ammoFor, ZONES, ZONE_KEYS, isMonsterKey, isShipKey, monsterIgnores, pvpBlock, type MineSnap, type MonsterDef } from '@seawar/shared';
import { Sprites } from './sprites.ts';
import { cam, canvas, ctx, groundBegin, proj, renderPos, state, toScreen, type ShipView } from './state.ts';
import { isMate } from './party.ts';
import { clanRel, clanState } from './clan.ts';
import { leagueState } from './league.ts';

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
      grd.addColorStop(0, light ? `rgba(170,225,255,${a})` : `rgba(0,15,40,${a})`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  if (light) {
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const x = r() * size, y = r() * size, w = 8 + r() * 26;
      g.strokeStyle = `rgba(210,240,255,${0.1 + r() * 0.18})`; g.lineWidth = 1 + r() * 2;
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
  grd.addColorStop(0, 'rgba(0,8,20,0)'); grd.addColorStop(1, 'rgba(0,8,20,0.6)');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  const fog = g.createLinearGradient(0, 0, 0, c.height * 0.35); // névoa no topo reforça a perspectiva
  fog.addColorStop(0, 'rgba(140,190,215,0.22)'); fog.addColorStop(1, 'rgba(140,190,215,0)');
  g.fillStyle = fog; g.fillRect(0, 0, c.width, c.height * 0.35);
  return c;
}
export function resize() { canvas.width = innerWidth; canvas.height = innerHeight; vignette = makeVignette(); }

// ---------- fallbacks procedurais das peças estáticas ----------
let islandFallbacks: (StaticSprite & { i: number })[] = [];
let harborFallback: StaticSprite | null = null;
export function prepareWorldArt() {
  islandFallbacks = state.islands.map((is, i) => ({ i, ...makeIslandSprite(is) }));
  harborFallback = state.harbor ? makeHarborSprite(state.harbor) : null;
}
/** Chave do sprite da ilha: os mares de instância têm arte própria (ou o desenho procedural). */
const islandKey = (i: number) => state.mapKey === 'principal' ? `island_${i}` : `${state.mapKey}_island_${i}`;

// ---------- mar ----------
function drawWater(now: number) {
  const grd = ctx.createLinearGradient(0, 0, 0, canvas.height);
  const [w0, w1, w2] = MAPS[state.mapKey].water;
  grd.addColorStop(0, w0); grd.addColorStop(0.5, w1); grd.addColorStop(1, w2);
  ctx.fillStyle = grd; ctx.fillRect(0, 0, canvas.width, canvas.height);
  patDark ??= ctx.createPattern(waterDark, 'repeat');
  patLight ??= ctx.createPattern(waterLight, 'repeat');
  const t = now / 1000, K = proj.K;
  groundBegin(); // texturas no plano do mar: achatadas pela perspectiva
  const x0 = cam.x - canvas.width / 2 - 600, y0 = cam.y - canvas.height / K / 2 - 600, w = canvas.width + 1200, h = canvas.height / K + 1200;
  if (patDark) { ctx.save(); ctx.translate(t * 6, t * 4); ctx.fillStyle = patDark; ctx.fillRect(x0 - t * 6, y0 - t * 4, w, h); ctx.restore(); }
  if (patLight) {
    ctx.save(); ctx.globalAlpha = 0.7 + Math.sin(t * 0.7) * 0.15; ctx.translate(-t * 14, t * 9);
    ctx.fillStyle = patLight; ctx.fillRect(x0 + t * 14, y0 - t * 9, w, h); ctx.restore();
  }
  ctx.restore();
  for (const g of glints) { // brilhos do sol
    const a = Math.max(0, Math.sin(t * 2.2 * g.s + g.p));
    if (a < 0.6) continue;
    const sx = ((g.x * 1600 - cam.x * 0.98) % 1600 + 1600) % 1600 - 200, sy = ((g.y * 1100 - cam.y * K * 0.98) % 1100 + 1100) % 1100 - 100;
    ctx.fillStyle = `rgba(255,250,225,${(a - 0.6) * 1.6})`;
    ctx.fillRect(sx, sy, 3 * g.s, 1.2);
  }
}

function spawnWake(s: ShipView, pos: { x: number; y: number; a: number }, dt: number) {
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

function drawShip(s: ShipView, pos: { x: number; y: number; a: number }, isMe: boolean, now: number) {
  const info = s.info, sc = toScreen(pos.x, pos.y);
  if (info.fo) { drawFort(s, pos, now); drawPlate(s, pos, isMe, now); return; }
  const mon = monsterOf(info), size = sizeOf(info);
  // criatura sem arte própria: usa o sprite base com outra cor e tamanho
  const own = Sprites.has(info.m);
  const model = own ? info.m : mon ? mon.sprite : 'sloop';
  // pirata sem arte própria: casco escurecido; criatura: outra cor
  const filter = own ? undefined : mon?.pirate ? 'brightness(0.62) saturate(0.7) contrast(1.15)' : mon?.hue ? `hue-rotate(${mon.hue}deg) saturate(1.3)` : undefined;
  // pirata: usa o sprite do modelo de navio, já no tamanho dele
  const scale = own || (mon?.pirate && Sprites.has(mon.sprite)) ? 1 : size;
  if (Sprites.draw(ctx, model, sc.x, sc.y, { angle: pos.a, time: now, tint: info.c, phase: s.seed % 1, scale, filter })) {
    if (info.br) { // em chamas: brilho alaranjado tremulando
      const c = toScreen(pos.x, pos.y, 30), grd = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 55);
      grd.addColorStop(0, `rgba(255,120,30,${0.35 + Math.sin(now / 70) * 0.12})`); grd.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(c.x, c.y, 55, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    }
  } else {
    groundBegin(); ctx.translate(pos.x, pos.y); ctx.rotate(pos.a); ctx.scale(SHIP_SCALE * scale, SHIP_SCALE * scale);
    if (filter) ctx.filter = filter;
    if (info.k === 1 && !mon?.pirate) drawSerpent(ctx, info, now, s.seed); else drawShipBody(ctx, info, now, s.seed);
    ctx.restore();
  }
  if (info.sh) drawShield(pos, size, now);
  if (info.fz) drawFrost(pos, size, now);
  if (info.sm && Math.random() < 0.7) // fumaça: nuvem cinza em volta do navio
    emit({ type: 'smoke', x: pos.x + rnd(-55, 55), y: pos.y + rnd(-40, 40), z: rnd(10, 40), vz: rnd(4, 14), vx: rnd(-12, 12), vy: rnd(-12, 12), life: rnd(1.2, 2), size: rnd(12, 20), grow: 22 });
  if (info.pz && Math.random() < 0.25) // veneno: bolhas verdes subindo
    emit({ type: 'spark', x: pos.x + rnd(-30, 30), y: pos.y + rnd(-20, 20), z: 30, vz: rnd(20, 40), vx: 0, vy: 0, life: 0.8, size: 2.5, color: '#7dff6a' });
  drawPlate(s, pos, isMe, now);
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
  const rel = clanRel(info.ci);
  const mate = !isMe && ((info.k === 0 && isMate(info.id)) || rel === 'mesmo' || rel === 'alianca');
  const enemy = !isMe && rel === 'guerra';
  const hostile = !isMe && !mate && info.k === 0 && canAttack(s, pos);
  // criatura que deixa você em paz (nível bem abaixo do seu): placa com 💤
  const calm = info.k === 1 && isMonsterKey(info.m) && !!state.me && state.mapKey === 'principal' && monsterIgnores(MONSTERS[info.m], state.me.lvl);
  // pirata comum com pouco casco: dá para abordar
  const boardable = !!mon?.pirate && !mon.admiral && info.hp > 0 && info.hp < info.mhp * BOARD.hpFrac;
  const tag = info.cl && !info.fo ? `[${info.cl}] ` : '';
  const owner = info.fo ? (info.cl ? ` · [${info.cl}]${info.tw ? ` ${TOWERS[info.tw].icon}` : ''}` : ' · sem dono') : '';
  const label = info.lv ? `${hostile ? '⚔ ' : ''}${mate && info.k === 0 ? '⚓ ' : ''}${calm ? '💤 ' : ''}${mon?.pirate ? '☠ ' : ''}${info.fo ? '🏰 ' : ''}${info.pe ? `${PETS[info.pe].icon} ` : ''}${tag}${info.n}${info.ti ? ` «${info.ti}»` : ''} · Nv ${info.lv}${owner}${boardable ? ' · abordar (B)' : ''}` : info.n;
  ctx.font = `bold ${info.b ? 14 : 12}px Georgia, serif`; ctx.textAlign = 'center';
  const w = Math.max(info.b ? 160 : 64, ctx.measureText(label).width + 16);
  ctx.fillStyle = info.b ? 'rgba(40,8,4,0.75)' : 'rgba(8,16,24,0.62)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 13, w, 24, 5); ctx.fill();
  if (info.b) { ctx.strokeStyle = '#e6b65c'; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(label, x, y);
  ctx.fillStyle = isMe ? '#ffe08a' : mate ? '#9ff08a' : enemy ? '#ff5a4a' : info.b ? '#ffd76a' : hostile ? '#ff8a7a' : info.k === 0 ? '#ffffff' : info.lv ? levelColor(info.lv) : '#ffffff'; ctx.fillText(label, x, y);
  const bw = w - 10, frac = Math.max(0, info.hp / info.mhp);
  ctx.fillStyle = '#1a0d0d'; ctx.fillRect(x - bw / 2, y + 4, bw, 4);
  const col = frac > 0.5 ? ['#9bf08a', '#3fae3a'] : frac > 0.25 ? ['#ffe27a', '#d8a10f'] : ['#ff8a8a', '#c4203a'];
  const grd = ctx.createLinearGradient(0, y + 4, 0, y + 8); grd.addColorStop(0, col[0]!); grd.addColorStop(1, col[1]!);
  ctx.fillStyle = grd; ctx.fillRect(x - bw / 2, y + 4, bw * frac, 4);
  if (info.mwd) { // Couraça logo abaixo do casco
    ctx.fillStyle = '#5fb8ff'; ctx.fillRect(x - bw / 2, y + 8, bw * Math.max(0, Math.min(1, (info.wd ?? 0) / info.mwd)), 2);
  }
  let ix = x + w / 2 + 9; ctx.font = '13px system-ui';
  if (info.sl) { ctx.fillText('⛓', ix, y + 4); ix += 16; }
  if (info.br) { ctx.fillText('🔥', ix, y + 4); ix += 16; }
  if (info.pz) { ctx.fillStyle = '#7dff6a'; ctx.beginPath(); ctx.arc(ix, y, 5, 0, TAU); ctx.fill(); ix += 16; }
  if (info.fz) { ctx.fillStyle = '#bfe8ff'; ctx.fillText('❄', ix, y + 4); ix += 16; }
  if (info.sh) ctx.fillText('🛡️', ix, y + 4);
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
  ctx.strokeStyle = '#e6b65c'; ctx.lineWidth = 2; ctx.strokeRect(s.x - 12, s.y - 6, 24, 14);
  ctx.beginPath(); ctx.moveTo(s.x, s.y - 12); ctx.lineTo(s.x, s.y + 8); ctx.stroke();
  ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(s.x + 6, s.y - 9, 3, 0, TAU); ctx.fill();
}

/** Brilho com peça de mapa: um faiscar dourado na água que gira devagar. */
function drawGlint([id, x, y]: [number, number, number], now: number) {
  const s = toScreen(x, y, 4), pulse = 0.6 + Math.sin(now / 260 + id) * 0.4, rot = now / 1400 + id;
  const glow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, 30);
  glow.addColorStop(0, `rgba(255,226,140,${0.55 * pulse})`); glow.addColorStop(1, 'rgba(255,226,140,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(s.x, s.y, 30, 0, TAU); ctx.fill();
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
  ctx.fillStyle = mine ? (on ? '#7dff8a' : '#2d6b33') : (on ? '#ff4a3a' : '#6b2018');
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

/** Passagem para outro mar: redemoinho na água, boias e placa com o destino. */
function drawPassage(g: Passage, now: number) {
  const open = !!state.me && !seaBlock(g.to, state.me.lvl, state.me.ms.done), to = MAPS[g.to];
  groundBegin();
  ctx.translate(g.x, g.y);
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
  ctx.fillStyle = open ? '#9ff5d6' : '#c4c4cf'; ctx.fillText(label, p.x, p.y);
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

/** Névoa do Mar das Brumas: véu arroxeado que respira, mais denso nas bordas. */
function drawMist(now: number, [r, g, b] = [70, 60, 105], [r2, g2, b2] = [190, 185, 220]) {
  const W = canvas.width, H = canvas.height, pulse = 0.5 + Math.sin(now / 2400) * 0.5;
  ctx.fillStyle = `rgba(${r},${g},${b},${0.16 + 0.05 * pulse})`; ctx.fillRect(0, 0, W, H);
  const grd = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75);
  grd.addColorStop(0, `rgba(${r2},${g2},${b2},0)`); grd.addColorStop(1, `rgba(${r2},${g2},${b2},${0.35 + 0.08 * pulse})`);
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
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
  for (const is of state.islands) {
    mctx.fillStyle = '#e7d29b'; mctx.beginPath(); mctx.arc(is.x * k, is.y * k, Math.max(3, is.r * k + 1.5), 0, TAU); mctx.fill();
    mctx.fillStyle = '#4f9a3e'; mctx.beginPath(); mctx.arc(is.x * k, is.y * k, Math.max(2, is.r * k - 1), 0, TAU); mctx.fill();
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
    mctx.fillStyle = open ? '#7ff0c8' : '#9a9aa8';
    mctx.beginPath(); mctx.arc(g.x * k, g.y * k, 4.5, 0, TAU); mctx.fill();
    mctx.strokeStyle = '#0008'; mctx.lineWidth = 1; mctx.stroke();
  }
  mctx.strokeStyle = 'rgba(255,255,255,0.5)';
  mctx.strokeRect((cam.x - canvas.width / 2) * k, (cam.y - canvas.height / proj.K / 2) * k, canvas.width * k, canvas.height / proj.K * k);
  for (const p of state.mini) {
    if (p.id === state.myId || isMate(p.id)) continue;
    mctx.fillStyle = '#ff6b6b'; mctx.beginPath(); mctx.arc(p.x * k, p.y * k, 2.5, 0, TAU); mctx.fill();
  }
  // companheiros de grupo: verdes e maiores, sempre atualizados (vêm em todo snapshot)
  for (const m of state.me?.pt ?? []) {
    if (m.id === state.myId || m.d) continue;
    mctx.fillStyle = '#7dff8a'; mctx.strokeStyle = '#0b2a10'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.arc(m.x * k, m.y * k, 3.6, 0, TAU); mctx.fill(); mctx.stroke();
  }
  for (const [, x, y] of state.glints) { // brilhos por perto
    mctx.fillStyle = '#ffd86a'; mctx.beginPath(); mctx.arc(x * k, y * k, 2, 0, TAU); mctx.fill();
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
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000';
  mctx.beginPath(); mctx.arc(cam.x * k, cam.y * k, 3.5, 0, TAU); mctx.fill(); mctx.stroke();
}

// ---------- quadro ----------
let lastFrame = performance.now();
export function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
  const { ships, me, world, harbor } = state;
  const mine = state.myId != null ? ships.get(state.myId) : undefined;
  if (mine) { const p = renderPos(mine, now); cam.x = p.x; cam.y = p.y; }
  cam.shake *= 0.88; cam.sx = Math.round(rnd(-cam.shake, cam.shake)); cam.sy = Math.round(rnd(-cam.shake, cam.shake));
  updateParticles(dt);
  drawWater(now);
  if (world) {
    // --- plano do mar ---
    groundBegin();
    ctx.strokeStyle = 'rgba(0,10,25,0.6)'; ctx.lineWidth = 80; ctx.strokeRect(-40, -40, world.w + 80, world.h + 80);
    const ammo = me && state.ammo[me.ammo] ? ammoFor(me.ammo, me.wpn) : undefined;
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
    const vw = canvas.width / 2 + 500, vh = canvas.height / proj.K / 2 + 500;
    const near = (x: number, y: number) => Math.abs(x - cam.x) < vw && Math.abs(y - cam.y) < vh;
    const list: { y: number; draw: () => void }[] = [];
    for (const g of state.passages) if (near(g.x, g.y)) list.push({ y: g.y, draw: () => drawPassage(g, now) });
    if (harbor && near(harbor.x, harbor.y)) list.push({ y: harbor.y, draw: () => drawStatic('harbor', harbor.x, harbor.y, harborFallback) });
    for (const f of islandFallbacks) {
      const is = state.islands[f.i]!;
      if (near(is.x, is.y)) list.push({ y: is.y, draw: () => drawStatic(islandKey(f.i), is.x, is.y, f) });
    }
    for (const [id, s] of ships) {
      if (s.info.d) continue;
      const pos = renderPos(s, now);
      list.push({ y: pos.y, draw: () => drawShip(s, pos, id === state.myId, now) });
    }
    for (const m of state.mines) if (near(m[1], m[2])) list.push({ y: m[2], draw: () => drawMine(m, now) });
    for (const c of leagueState.chests) if (near(c[1], c[2])) list.push({ y: c[2], draw: () => drawChest(c, now) });
    for (const g of state.glints) if (near(g[1], g[2])) list.push({ y: g[2], draw: () => drawGlint(g, now) });
    list.sort((a, b) => a.y - b.y).forEach((o) => o.draw());
    // --- no ar ---
    drawAirParticles();
    drawAirEffects(now);
    if (state.mapKey === 'brumas') drawMist(now);
    if (state.mapKey === 'naufragios') drawMist(now, [40, 80, 76], [150, 190, 175]);
    if (state.mapKey === 'cinzas' || state.mapKey === 'fenda') drawAsh(now, state.mapKey === 'fenda');
    if (state.mapKey === 'tormenta') drawStorm(now);
    ctx.drawImage(vignette, 0, 0);
    drawMinimap();
  }
  requestAnimationFrame(frame);
}
