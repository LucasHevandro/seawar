// Carta náutica do canto: pergaminho desenhado a tinta. O que não muda (papel, ilhas,
// moldura) fica numa folha pronta; por cima vão, a cada quadro, navios, marcas e o campo da câmera.
import { CENTER, FORTS, FORT_KEYS, MAPS, MONSTERS, passageSide, seaBlock, seaName, type Biome, type Circle, type MapDef, type MapKey, type MonsterKey } from '@seawar/shared';
import { TAU, ctx2d, offscreen, seeded } from './art.ts';
import { clanState } from './clan.ts';
import { t } from './i18n.ts';
import { leagueState } from './league.ts';
import { visitSpots } from './missions.ts';
import { isMate } from './party.ts';
import { cam, canvas, proj, state } from './state.ts';

const mini = document.getElementById('mini') as HTMLCanvasElement;
const miniCtx = ctx2d(mini);
let g = miniCtx;
/** Medida do desenho e largura da moldura graduada; a tela tem o dobro dos pontos, para o traço sair fino. */
const W = 200, PAD = 6, IN = W - PAD * 2, DPR = 2;
mini.width = mini.height = W * DPR;

const INK = '#3a2614', RED = '#a02818', GREEN = '#3f6a34';
const kx = () => IN / state.world!.w, ky = () => IN / state.world!.h;
const X = (x: number) => PAD + x * kx(), Y = (y: number) => PAD + y * ky();

/** Ponto do mar sob o mouse. */
export function miniToWorld(clientX: number, clientY: number, c = mini) {
  const w = state.world!, r = c.getBoundingClientRect();
  const at = (v: number, size: number) => Math.min(1, Math.max(0, (v / size * W - PAD) / IN));
  return { x: at(clientX - r.left, r.width) * w.w, y: at(clientY - r.top, r.height) * w.h };
}

/** Contorno irregular de uma ilha (sempre o mesmo para a mesma ilha). */
function coastAt(cx: number, cy: number, base: number, seed: number) {
  const r = seeded(seed * 97 + 11), n = 14, pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, d = base * (0.84 + r() * 0.32);
    pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]);
  }
  const p = new Path2D(), mid = (i: number) => { const a = pts[i % n]!, b = pts[(i + 1) % n]!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const; };
  p.moveTo(...mid(n - 1));
  for (let i = 0; i < n; i++) p.quadraticCurveTo(...pts[i]!, ...mid(i));
  p.closePath();
  return p;
}

const coast = (is: Circle, seed: number, grow: number) => coastAt(X(is.x), Y(is.y), Math.max(3.5, is.r * kx() * 1.25) + 0.8 + grow, seed);
const LAND: Partial<Record<Biome, string>> = { polar: '#e4e2d4', vulcanico: '#6a5344', deserto: '#c79c58' };
const landOf = (m: MapDef) => LAND[m.biome!] ?? '#8a8a55';

const seals = new Map<MapKey, string>();
/** Selo redondo de um mar (para o mapa-múndi): a cor e as ilhas dele. */
export function seaSeal(k: MapKey): string {
  const old = seals.get(k);
  if (old) return old;
  const S = 144, m = MAPS[k], c = offscreen(S, S), s = ctx2d(c), R = S / 2;
  s.beginPath(); s.arc(R, R, R - 4, 0, TAU); s.save(); s.clip();
  const w = s.createRadialGradient(R, R, 8, R, R, R); w.addColorStop(0, m.chart[0]); w.addColorStop(1, m.chart[1]);
  s.fillStyle = w; s.fillRect(0, 0, S, S);
  s.strokeStyle = 'rgba(255,240,205,0.12)'; s.lineWidth = 1;
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; s.beginPath(); s.moveTo(R, R); s.lineTo(R + Math.cos(a) * R, R + Math.sin(a) * R); s.stroke(); }
  m.islands.forEach((is, i) => {
    const land = (grow: number) => coastAt(R + (is.x / m.w - 0.5) * S * 0.92, R + (is.y / m.h - 0.5) * S * 0.92, Math.max(5, is.r / m.w * S * 1.9) + grow, i);
    s.strokeStyle = 'rgba(255,240,205,0.25)'; s.lineWidth = 1; s.stroke(land(4));
    s.fillStyle = landOf(m); const p = land(0); s.fill(p); s.strokeStyle = '#1c120a'; s.lineWidth = 1.6; s.stroke(p);
  });
  s.restore(); s.strokeStyle = INK; s.lineWidth = 4; s.beginPath(); s.arc(R, R, R - 4, 0, TAU); s.stroke();
  const url = c.toDataURL(); seals.set(k, url);
  return url;
}

const passageOpen = () => state.passages.map((p) => !!state.me && !seaBlock(p.to, state.me.lvl));

let sheet: HTMLCanvasElement | null = null, sheetKey = '', sheetIslands: readonly Circle[] | null = null;
function drawSheet(open: boolean[], dpr = DPR) {
  const c = offscreen(W * dpr, W * dpr), s = ctx2d(c), map = MAPS[state.mapKey], r = seeded(41);
  s.scale(dpr, dpr); s.lineJoin = 'round';
  // papel: cor de cada mar por baixo de um pergaminho gasto
  s.fillStyle = '#d6bd8a'; s.fillRect(0, 0, W, W);
  s.globalAlpha = 0.14; s.fillStyle = map.chart[0]; s.fillRect(0, 0, W, W); s.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = r() * W, q = 10 + r() * 34, m = s.createRadialGradient(x, y, 0, x, y, q);
    m.addColorStop(0, i % 2 ? 'rgba(90,60,25,0.09)' : 'rgba(255,240,200,0.10)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = m; s.fillRect(x - q, y - q, q * 2, q * 2);
  }
  s.save(); s.beginPath(); s.rect(PAD, PAD, IN, IN); s.clip();
  // rosa dos ventos e linhas de rumo
  const rx = W - 34, ry = W - 34;
  s.strokeStyle = 'rgba(58,38,20,0.13)'; s.lineWidth = 0.6;
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; s.beginPath(); s.moveTo(rx, ry); s.lineTo(rx + Math.cos(a) * 300, ry + Math.sin(a) * 300); s.stroke(); }
  s.globalAlpha = 0.5;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU - Math.PI / 2, len = i % 2 ? 8 : 14;
    for (const side of [-1, 1]) {
      s.beginPath(); s.moveTo(rx, ry); s.lineTo(rx + Math.cos(a) * len, ry + Math.sin(a) * len);
      s.lineTo(rx + Math.cos(a + side * 0.5) * 4, ry + Math.sin(a + side * 0.5) * 4); s.closePath();
      s.fillStyle = side > 0 ? INK : '#d9c79c'; s.fill(); s.strokeStyle = INK; s.lineWidth = 0.4; s.stroke();
    }
  }
  s.globalAlpha = 1;
  for (const p of map.patches ?? []) { // algas e correntes de degelo: pontilhado
    s.fillStyle = p.kind === 'algas' ? 'rgba(60,85,35,0.6)' : 'rgba(240,248,248,0.8)';
    const q = p.r * kx(), n = Math.round(q * q / 5);
    for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * q; s.fillRect(X(p.x) + Math.cos(a) * d, Y(p.y) + Math.sin(a) * d, 1.1, 1.1); }
  }
  // ilhas: linhas de profundidade em volta, terra e costa a tinta
  state.islands.forEach((is, i) => {
    s.strokeStyle = INK;
    s.globalAlpha = 0.16; s.lineWidth = 0.6; s.stroke(coast(is, i, 5));
    s.globalAlpha = 0.32; s.stroke(coast(is, i, 2.6));
    s.globalAlpha = 1; const land = coast(is, i, 0);
    s.fillStyle = landOf(map);
    s.fill(land); s.lineWidth = 1.1; s.stroke(land);
  });
  s.restore();
  // moldura graduada
  const step = IN / 10;
  s.fillStyle = '#d9c79c'; s.beginPath(); s.rect(0, 0, W, W); s.rect(PAD, PAD, IN, IN); s.fill('evenodd');
  s.fillStyle = INK;
  for (let i = 0; i < 10; i += 2) for (const o of [0, 1]) {
    const a = PAD + (i + o) * step, side = o ? W - 4.5 : 1.5;
    s.fillRect(a, side, step, 3); s.fillRect(side, a, 3, step);
  }
  s.strokeStyle = INK; s.lineWidth = 0.8; s.strokeRect(PAD, PAD, IN, IN); s.strokeRect(0.4, 0.4, W - 0.8, W - 0.8);
  // saídas para os outros mares: a borda inteira serve; a seta mostra para que lado
  state.passages.forEach((p, i) => {
    const sd = passageSide(state.world!, p), a = { norte: -Math.PI / 2, sul: Math.PI / 2, leste: 0, oeste: Math.PI }[sd];
    const cx = sd === 'leste' ? W - PAD : sd === 'oeste' ? PAD : X(p.x), cy = sd === 'sul' ? W - PAD : sd === 'norte' ? PAD : Y(p.y);
    s.strokeStyle = s.fillStyle = open[i] ? GREEN : '#77705f'; s.lineWidth = 2.2;
    s.beginPath();
    if (sd === 'norte' || sd === 'sul') { s.moveTo(PAD, cy); s.lineTo(W - PAD, cy); } else { s.moveTo(cx, PAD); s.lineTo(cx, W - PAD); }
    s.stroke();
    s.save(); s.translate(cx, cy); s.rotate(a);
    s.beginPath(); s.moveTo(5.5, 0); s.lineTo(-5, -7); s.lineTo(-5, 7); s.closePath(); s.fill();
    s.strokeStyle = '#f0e2bc'; s.lineWidth = 1; s.stroke(); s.restore();
  });
  return c;
}

// ---------- marcas por cima do pergaminho ----------
let u = 1; // tamanho das marcas: na carta grande elas crescem menos que o papel
function dot(x: number, y: number, r: number, fill: string, edge = '#f3e6c4') {
  g.beginPath(); g.arc(X(x), Y(y), r * u, 0, TAU); g.fillStyle = fill; g.fill();
  g.strokeStyle = edge; g.lineWidth = 0.9 * u; g.stroke();
}
/** Desenha em volta de um ponto do mar, na escala das marcas. */
function mark(x: number, y: number, draw: () => void, turn = 0) { g.save(); g.translate(X(x), Y(y)); g.scale(u, u); if (turn) g.rotate(turn); draw(); g.restore(); }
const BEAST = '#1d6670', PIRATE = '#1a1310';
/** Criaturas e piratas no campo de visão do navio; o que está fora dele não aparece em carta nenhuma. */
export const inSight = () => [...state.ships.values()].filter((s) => s.info.k === 1 && !s.info.d && !s.info.fo && !s.info.mc && Object.hasOwn(MONSTERS, s.info.m)).map((s) => ({ ...s, def: MONSTERS[s.info.m as MonsterKey] }));

function drawChart(paper: HTMLCanvasElement, size: number) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(paper, 0, 0);
  g.setTransform(size / W, 0, 0, size / W, 0, 0);
  g.lineCap = g.lineJoin = 'round';
  const now = performance.now();
  g.save(); g.beginPath(); g.rect(PAD, PAD, IN, IN); g.clip();
  if (state.mapKey === 'principal') mark(CENTER.x, CENTER.y, () => { // boia da largada da Regata
    g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, -5); g.lineTo(5, -3); g.lineTo(0, -1); g.stroke();
  });
  // campo da câmera: só os cantos, para não cobrir a carta
  const vw = canvas.width / cam.zoom * kx(), vh = canvas.height / proj.K / cam.zoom * ky(), x0 = X(cam.x) - vw / 2, y0 = Y(cam.y) - vh / 2, q = Math.min(8, vw / 3, vh / 3);
  g.fillStyle = 'rgba(255,246,214,0.16)'; g.fillRect(x0, y0, vw, vh);
  g.strokeStyle = INK; g.lineWidth = 1.3 * u; g.beginPath();
  for (const [cx, cy, dx, dy] of [[x0, y0, q, q], [x0 + vw, y0, -q, q], [x0, y0 + vh, q, -q], [x0 + vw, y0 + vh, -q, -q]] as const) { g.moveTo(cx + dx, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy); }
  g.stroke();
  for (const p of visitSpots()) mark(p.x, p.y, () => { // lugar da história: um X a tinta vermelha
    const r = 4.5 + Math.sin(now / 260);
    g.strokeStyle = RED; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-r, -r); g.lineTo(r, r); g.moveTo(r, -r); g.lineTo(-r, r); g.stroke();
  });
  const me = state.myId != null ? state.ships.get(state.myId)?.next : undefined;
  if (state.dest && me) { // para onde o navio vai: linha pontilhada e um alvo
    const d = state.dest;
    g.strokeStyle = '#12304a'; g.lineWidth = u; g.setLineDash([2.5 * u, 3 * u]); g.beginPath(); g.moveTo(X(me.x), Y(me.y)); g.lineTo(X(d.x), Y(d.y)); g.stroke(); g.setLineDash([]);
    mark(d.x, d.y, () => { g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.stroke(); });
  }
  const rg = state.me?.rg; // regata: linha até a próxima boia e as que faltam
  if (rg) {
    g.strokeStyle = RED; g.lineWidth = u; g.setLineDash([3, 3]); g.beginPath();
    rg.pts.slice(rg.i).forEach((b, j) => (j ? g.lineTo(X(b.x), Y(b.y)) : g.moveTo(X(b.x), Y(b.y)))); g.stroke(); g.setLineDash([]);
    rg.pts.forEach((b, i) => { if (i >= rg.i) dot(b.x, b.y, i === rg.i ? 3.4 : 2.3, i === rg.i ? '#d08a1c' : RED); });
  }
  for (const [, x, y] of state.wrecks) mark(x, y, () => { g.fillStyle = '#5e3a1a'; g.fillRect(-1.7, -1.7, 3.4, 3.4); }); // destroços por perto
  for (const [, x, y] of state.glints) dot(x, y, 1.9, '#d08a1c', INK); // brilhos por perto
  for (const [, x, y] of leagueState.chests) dot(x, y, 2.2, '#fffaf0', INK); // baús por perto
  for (const fk of FORT_KEYS) { // ilha de clã deste mar: torre na cor do dono
    const f = FORTS[fk];
    if (f.sea === state.mapKey) mark(f.at.x, f.at.y, () => tower(clanState.forts[fk]?.color ?? '#e6dcc0'));
  }
  for (const s of inSight()) mark(s.next.x, s.next.y, () => foe(!!s.def.pirate, s.info.id === state.me?.target));
  for (const [id, x, y, clan] of state.mini) if (!isMate(id)) dot(x, y, 2.7, clan ? GREEN : RED);
  // companheiros de grupo: verdes e maiores, sempre atualizados (vêm em todo snapshot)
  for (const m of state.me?.pt ?? []) if (m.id !== state.myId && !m.d) dot(m.x, m.y, 3.4, GREEN);
  if (state.boss) mark(state.boss[0], state.boss[1], () => skull(7.5 + Math.sin(now / 180) * 1.5)); // chefão: caveira pulsando
  if (me) mark(me.x, me.y, arrow, me.a); // o seu navio: seta apontando o rumo
  g.restore();
}
function tower(color: string) {
  g.beginPath(); g.moveTo(-4, 4.5); g.lineTo(-4, -4.5);
  for (const [px, py] of [[-1.8, -4.5], [-1.8, -2.4], [1.8, -2.4], [1.8, -4.5], [4, -4.5], [4, 4.5]] as const) g.lineTo(px, py);
  g.closePath(); g.fillStyle = color; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
}
/** Pirata: losango preto. Criatura: bolinha azul-petróleo. O alvo ganha um aro vermelho. */
function foe(pirate: boolean, target: boolean) {
  g.beginPath(); if (pirate) { g.moveTo(0, -3.4); g.lineTo(3, 0); g.lineTo(0, 3.4); g.lineTo(-3, 0); g.closePath(); } else g.arc(0, 0, 2.3, 0, TAU);
  g.fillStyle = pirate ? PIRATE : BEAST; g.fill(); g.strokeStyle = '#f3e6c4'; g.lineWidth = 0.8; g.stroke();
  if (target) { g.beginPath(); g.arc(0, 0, 5.4, 0, TAU); g.strokeStyle = RED; g.lineWidth = 1.2; g.stroke(); }
}
function skull(pulse: number) {
  g.fillStyle = 'rgba(160,40,24,0.35)'; g.beginPath(); g.arc(0, 0, pulse + 2, 0, TAU); g.fill();
  g.fillStyle = RED; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.fill();
  g.font = '10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('☠', 0, 0.5);
}
function arrow() {
  g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -4.6); g.lineTo(-2.6, 0); g.lineTo(-5, 4.6); g.closePath();
  g.strokeStyle = '#fff6da'; g.lineWidth = 2.6; g.stroke(); g.fillStyle = '#12304a'; g.fill();
}

export function drawMinimap() {
  if (!state.world) return;
  const open = passageOpen(), key = `${state.mapKey}|${open.join()}|${state.world.w}`;
  if (!sheet || key !== sheetKey || sheetIslands !== state.islands) { sheet = drawSheet(open); sheetKey = key; sheetIslands = state.islands; bigSheet = null; }
  g = miniCtx; u = 1;
  drawChart(sheet, W * DPR);
}

// ---------- carta grande (janela Mapa, aba Este mar) ----------
const BIG = 5; // pontos por unidade do desenho
let bigSheet: HTMLCanvasElement | null = null;
export function drawBigChart(c: HTMLCanvasElement) {
  if (!state.world) return;
  if (c.width !== W * BIG) c.width = c.height = W * BIG;
  bigSheet ??= drawSheet(passageOpen(), BIG);
  g = ctx2d(c); u = 0.72;
  drawChart(bigSheet, W * BIG);
  // nomes escritos na carta: saídas, ilha de clã, chefão e o lugar da história
  g.setTransform(BIG, 0, 0, BIG, 0, 0);
  g.font = '5.6px "Alegreya SC", Georgia, serif'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const taken: [number, number, number][] = []; // [x, y, meia largura] do que já foi escrito
  for (const m of chartMarks()) {
    if (!m.label) continue;
    const wide = g.measureText(m.label).width / 2 + 3, x = Math.max(PAD + wide, Math.min(W - PAD - wide, X(m.x))), up = Y(m.y) - 8, down = Y(m.y) + 8.5;
    const free = (y: number) => taken.every(([tx, ty, tw]) => Math.abs(ty - y) > 6 || Math.abs(tx - x) > tw + wide);
    const y = down > W - 15.5 || (!free(down) && free(up)) ? up : down;
    taken.push([x, y, wide]);
    g.textAlign = 'center'; g.strokeStyle = '#ead9ae'; g.lineWidth = 2; g.strokeText(m.label, x, y); g.fillStyle = INK; g.fillText(m.label, x, y);
  }
  g = miniCtx; u = 1;
}

/** Tudo o que tem nome na carta; `label` é o que a carta grande escreve. */
interface Named { x: number; y: number; name: string; label?: string }
function chartMarks(): Named[] {
  const out: Named[] = [], me = state.me;
  const mine = state.ships.get(state.myId ?? -1)?.next;
  if (mine) out.push({ x: mine.x, y: mine.y, name: 'Seu navio' });
  if (state.boss) {
    const at = state.boss, near = inSight().find((s) => (s.def.boss || s.def.admiral || s.def.event) && Math.hypot(s.next.x - at[0], s.next.y - at[1]) < 300), name = near?.info.n ?? 'Chefão';
    out.push({ x: at[0], y: at[1], name, label: name });
  }
  for (const m of me?.pt ?? []) if (m.id !== state.myId && !m.d) out.push({ x: m.x, y: m.y, name: `${m.n}, do seu grupo` });
  for (const [id, x, y, clan] of state.mini) if (!isMate(id)) { const n = state.rank.find((r) => r.id === id)?.n; if (n) out.push({ x, y, name: clan ? `${n}, aliado` : `Capitão ${n}` }); }
  for (const s of inSight()) out.push({ x: s.next.x, y: s.next.y, name: `${s.info.n} · Nível ${s.info.lv ?? s.def.power}` });
  for (const p of visitSpots()) out.push({ x: p.x, y: p.y, name: 'Lugar da história', label: 'Lugar da história' });
  for (const fk of FORT_KEYS) {
    const f = FORTS[fk], o = clanState.forts[fk];
    if (f.sea === state.mapKey) out.push({ x: f.at.x, y: f.at.y, name: o ? `${f.name}, do clã [${o.tag}]` : `${f.name}, dos piratas`, label: f.name });
  }
  for (const [, x, y] of leagueState.chests) out.push({ x, y, name: 'Baú: chegue perto para abrir' });
  for (const [, x, y] of state.glints) out.push({ x, y, name: 'Brilho dourado: chegue perto para recolher' });
  for (const [, x, y] of state.wrecks) out.push({ x, y, name: 'Destroços: chegue perto para recolher' });
  if (state.mapKey === 'principal') out.push({ x: CENTER.x, y: CENTER.y, name: 'Boia de largada da Regata' });
  if (state.dest) out.push({ x: state.dest.x, y: state.dest.y, name: 'Seu destino' });
  for (const p of state.passages) out.push({ x: p.x, y: p.y, name: gateName(p.to), label: MAPS[p.to].name });
  return out;
}
const gateName = (to: MapKey) => `Saída para ${seaName(to, 'o')} · nível ${MAPS[to].minLevel}`;

/** Nome do que está sob o mouse numa das cartas (null = só água). */
function nameAt(c: HTMLCanvasElement, clientX: number, clientY: number): string | null {
  if (!state.world) return null;
  const r = c.getBoundingClientRect(), mx = (clientX - r.left) / r.width * W, my = (clientY - r.top) / r.height * W;
  let best: string | null = null, bd = c === mini ? 7 : 5;
  for (const m of chartMarks()) { const d = Math.hypot(X(m.x) - mx, Y(m.y) - my); if (d < bd) { bd = d; best = m.name; } }
  if (best) return best;
  // a borda inteira leva ao outro mar, não só a seta
  const near = 9, side = W - mx < near ? 'leste' : mx < near ? 'oeste' : W - my < near ? 'sul' : my < near ? 'norte' : null, p = side && state.passages.find((q) => passageSide(state.world!, q) === side);
  return p ? gateName(p.to) : null;
}
/** Liga a legenda que acompanha o mouse. */
export function nameOnHover(c: HTMLCanvasElement) {
  const tip = document.getElementById('chartTip')!, help = c.title;
  c.addEventListener('mousemove', (e) => {
    const name = nameAt(c, e.clientX, e.clientY);
    c.title = name ? '' : help;
    tip.hidden = !name;
    if (!name) return;
    if (tip.textContent !== t(name)) tip.textContent = name;
    const w = tip.offsetWidth;
    tip.style.transform = `translate(${Math.round(Math.max(4, Math.min(innerWidth - w - 4, e.clientX - w / 2)))}px, ${Math.round(e.clientY + 20)}px)`;
  });
  c.addEventListener('mouseleave', () => { tip.hidden = true; });
}
nameOnHover(mini);
