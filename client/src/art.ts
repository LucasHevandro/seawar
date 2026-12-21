// Arte procedural (vista de cima): usada só como fallback quando falta um sprite.
import type { Circle, Biome } from '@seawar/shared';

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
export interface StaticSprite { canvas: HTMLCanvasElement; ox: number; oy: number }

export const TAU = Math.PI * 2;
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export function seeded(seed: number): () => number { let s = seed % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
export function shade(hex: string, f: number) { // clareia (f>0) ou escurece (f<0) uma cor hex
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = f < 0 ? 0 : 255, p = Math.abs(f);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return `rgb(${r},${g},${b})`;
}
export function offscreen(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }
export function ctx2d(c: HTMLCanvasElement): Ctx { const g = c.getContext('2d'); if (!g) throw new Error('canvas 2d indisponível'); return g; }

function coastline(is: Circle, extra: number, r: () => number, n = 48): Pt[] {
  const pts: Pt[] = [];
  const k1 = r() * TAU, k2 = r() * TAU, k3 = r() * TAU;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    const m = 1 + 0.13 * Math.sin(a * 3 + k1) + 0.07 * Math.sin(a * 5 + k2) + 0.04 * Math.sin(a * 9 + k3);
    pts.push([Math.cos(a) * (is.r * m + extra), Math.sin(a) * (is.r * m + extra)]);
  }
  return pts;
}
function pathPts(g: Ctx, pts: Pt[], cx: number, cy: number) {
  g.beginPath();
  for (let i = 0; i <= pts.length; i++) {
    const p = pts[i % pts.length]!, q = pts[(i + 1) % pts.length]!;
    const mx = (p[0] + q[0]) / 2 + cx, my = (p[1] + q[1]) / 2 + cy;
    if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p[0] + cx, p[1] + cy, mx, my);
  }
  g.closePath();
}
function drawPalm(g: Ctx, x: number, y: number, s: number, r: () => number) {
  g.save(); g.translate(x, y);
  // sombra
  g.fillStyle = 'rgba(0,30,0,0.28)';
  g.beginPath(); g.ellipse(9 * s, 9 * s, 20 * s, 11 * s, 0.5, 0, TAU); g.fill();
  const rot = r() * TAU;
  for (let i = 0; i < 7; i++) {
    const a = rot + i / 7 * TAU;
    g.save(); g.rotate(a);
    const grd = g.createLinearGradient(0, 0, 22 * s, 0);
    grd.addColorStop(0, '#2f6b2a'); grd.addColorStop(1, '#5fae45');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(12 * s, -7 * s, 24 * s, 1 * s); g.quadraticCurveTo(12 * s, 3 * s, 0, 0); g.fill();
    g.strokeStyle = 'rgba(20,60,20,0.5)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(12 * s, -2 * s, 23 * s, 1 * s); g.stroke();
    g.restore();
  }
  g.fillStyle = '#7a5530'; g.beginPath(); g.arc(0, 0, 3 * s, 0, TAU); g.fill();
  g.restore();
}
/** Ilha de um bioma: rochedo nevado com plataforma de gelo (polar) ou atol com coral (tropical). */
/** Tom rústico: tira a saturação, escurece e puxa para o terroso (ilhas, porto e enfeites procedurais). */
export const WEATHER = 'saturate(0.5) brightness(0.82) sepia(0.18) contrast(1.05)';
export function weathered(sp: StaticSprite): StaticSprite {
  const c = offscreen(sp.canvas.width, sp.canvas.height), g = ctx2d(c);
  g.filter = WEATHER; g.drawImage(sp.canvas, 0, 0);
  return { canvas: c, ox: sp.ox, oy: sp.oy };
}
export function makeIslandSprite(is: Circle, biome?: Biome): StaticSprite { return weathered(makeIslandRaw(is, biome)); }
function makeIslandRaw(is: Circle, biome?: Biome): StaticSprite {
  if (biome === 'polar') return makePolarIsland(is);
  if (biome === 'vulcanico') return makeVolcanicIsland(is);
  if (biome === 'deserto') return makeDesertIsland(is);
  if (biome === 'ruinas') return makeRuinIsland(is);
  const out = makePalmIsland(is);
  if (biome === 'tropical') { // manchas de coral na água rasa em volta
    const g = ctx2d(out.canvas), r = seeded(Math.round(is.x * 3 + is.y * 5)), cols = ['#ff7a8a', '#ffa36b', '#e06bd0', '#ffd36b'];
    for (let i = 0; i < Math.round(is.r / 9); i++) {
      const a = r() * TAU, d = is.r * (1.08 + r() * 0.22), x = out.ox + Math.cos(a) * d, y = out.oy + Math.sin(a) * d;
      g.globalAlpha = 0.55; g.fillStyle = cols[Math.floor(r() * cols.length)]!;
      for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * 12, y + (r() - 0.5) * 10, 2 + r() * 3.5, 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;
  }
  return out;
}
/** Base comum: canvas do tamanho da ilha, centro e o sorteio fixo dela. */
function islandCanvas(is: Circle) {
  const pad = 70, size = Math.ceil((is.r * 1.3 + pad) * 2), c = offscreen(size, size), g = ctx2d(c);
  return { c, g, cx: size / 2, cy: size / 2, r: seeded(Math.round(is.x * 7 + is.y * 13)) };
}
/** Vulcânica: basalto negro, cone fumegando com cratera de lava e rios incandescentes descendo. */
function makeVolcanicIsland(is: Circle): StaticSprite {
  const { c, g, cx, cy, r } = islandCanvas(is);
  const rock = coastline(is, 6, r), cone = coastline(is, -is.r * 0.45, seeded(is.x + is.y));
  // água turva e reflexo alaranjado em volta
  let grd = g.createRadialGradient(cx, cy, is.r * 0.7, cx, cy, is.r * 1.3 + 40);
  grd.addColorStop(0, 'rgba(255,120,40,0.35)'); grd.addColorStop(0.6, 'rgba(70,90,50,0.35)'); grd.addColorStop(1, 'rgba(40,50,30,0)');
  g.fillStyle = grd; pathPts(g, coastline(is, 40, r), cx, cy); g.fill();
  grd = g.createRadialGradient(cx - is.r * 0.2, cy - is.r * 0.2, is.r * 0.2, cx, cy, is.r * 1.05);
  grd.addColorStop(0, '#4a4440'); grd.addColorStop(1, '#1c1816');
  g.fillStyle = grd; pathPts(g, rock, cx, cy); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2.5; pathPts(g, coastline(is, 10, r), cx, cy); g.stroke();
  // rios de lava
  for (let i = 0; i < 4; i++) {
    const a = r() * TAU;
    g.strokeStyle = '#ff7a2e'; g.lineWidth = 3 + r() * 2; g.shadowColor = '#ff5a00'; g.shadowBlur = 8;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * is.r * 0.2, cy + Math.sin(a) * is.r * 0.2);
    g.quadraticCurveTo(cx + Math.cos(a + 0.4) * is.r * 0.6, cy + Math.sin(a + 0.4) * is.r * 0.6, cx + Math.cos(a + 0.2) * is.r * 0.95, cy + Math.sin(a + 0.2) * is.r * 0.95);
    g.stroke();
  }
  g.shadowBlur = 0;
  // cone e cratera
  grd = g.createRadialGradient(cx, cy, 2, cx, cy, is.r * 0.55);
  grd.addColorStop(0, '#2a2220'); grd.addColorStop(1, '#5a4c44');
  g.fillStyle = grd; pathPts(g, cone, cx, cy); g.fill();
  grd = g.createRadialGradient(cx, cy, 1, cx, cy, is.r * 0.18);
  grd.addColorStop(0, '#fff2a0'); grd.addColorStop(0.4, '#ff8a2e'); grd.addColorStop(1, '#7a1a00');
  g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, is.r * 0.16, 0, TAU); g.fill();
  return { canvas: c, ox: cx, oy: cy };
}
/** Desértica: ilhota de areia dourada com dunas, um oásis de palmeiras e cúpulas brancas. */
function makeDesertIsland(is: Circle): StaticSprite {
  const { c, g, cx, cy, r } = islandCanvas(is);
  let grd = g.createRadialGradient(cx, cy, is.r * 0.6, cx, cy, is.r * 1.3 + 40);
  grd.addColorStop(0, 'rgba(110,220,200,0.7)'); grd.addColorStop(1, 'rgba(60,170,180,0)');
  g.fillStyle = grd; pathPts(g, coastline(is, 40, r), cx, cy); g.fill();
  grd = g.createRadialGradient(cx - is.r * 0.25, cy - is.r * 0.25, is.r * 0.2, cx, cy, is.r * 1.05);
  grd.addColorStop(0, '#f8e2a4'); grd.addColorStop(1, '#c9a058');
  g.fillStyle = grd; pathPts(g, coastline(is, 6, seeded(is.x + is.y)), cx, cy); g.fill();
  // dunas: arcos de sombra
  g.strokeStyle = 'rgba(150,100,40,0.35)'; g.lineWidth = 3;
  for (let i = 0; i < Math.round(is.r / 18); i++) {
    const x = cx + (r() - 0.5) * is.r * 1.2, y = cy + (r() - 0.5) * is.r * 1.1, w = 12 + r() * 18;
    g.beginPath(); g.arc(x, y, w, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  }
  // oásis
  const ox = cx + is.r * 0.25, oy = cy + is.r * 0.15;
  g.fillStyle = '#3aa0a0'; g.beginPath(); g.ellipse(ox, oy, is.r * 0.18, is.r * 0.12, 0.3, 0, TAU); g.fill();
  g.fillStyle = '#6cc04a'; g.beginPath(); g.ellipse(ox, oy, is.r * 0.26, is.r * 0.19, 0.3, 0, TAU); g.globalAlpha = 0.5; g.fill(); g.globalAlpha = 1;
  for (let i = 0; i < 3; i++) drawPalm(g, ox + (r() - 0.5) * is.r * 0.35, oy + (r() - 0.5) * is.r * 0.25, 0.7 + r() * 0.3, r);
  // casas de cúpula
  for (let i = 0; i < Math.max(2, Math.round(is.r / 30)); i++) {
    const a = r() * TAU, d = is.r * (0.2 + r() * 0.5), x = cx - is.r * 0.15 + Math.cos(a) * d * 0.6, y = cy - is.r * 0.1 + Math.sin(a) * d * 0.6, w = 7 + r() * 4;
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x - w + 3, y + 2, w * 2, w);
    g.fillStyle = '#efe6d2'; g.fillRect(x - w, y - w * 0.3, w * 2, w * 1.1);
    g.fillStyle = r() < 0.5 ? '#3a8ab0' : '#f4f0e4'; g.beginPath(); g.arc(x, y - w * 0.3, w * 0.9, Math.PI, 0); g.fill();
  }
  return { canvas: c, ox: cx, oy: cy };
}
/** Ruínas: rochedo de pedra clara com colunas quebradas, escadarias e um arco de templo afundado. */
function makeRuinIsland(is: Circle): StaticSprite {
  const { c, g, cx, cy, r } = islandCanvas(is);
  let grd = g.createRadialGradient(cx, cy, is.r * 0.6, cx, cy, is.r * 1.3 + 40);
  grd.addColorStop(0, 'rgba(140,110,200,0.45)'); grd.addColorStop(1, 'rgba(60,40,110,0)');
  g.fillStyle = grd; pathPts(g, coastline(is, 40, r), cx, cy); g.fill();
  grd = g.createRadialGradient(cx - is.r * 0.2, cy - is.r * 0.2, is.r * 0.2, cx, cy, is.r * 1.05);
  grd.addColorStop(0, '#8a8478'); grd.addColorStop(1, '#4a463e');
  g.fillStyle = grd; pathPts(g, coastline(is, 4, seeded(is.x + is.y)), cx, cy); g.fill();
  // musgo
  g.fillStyle = 'rgba(70,110,70,0.45)'; pathPts(g, coastline(is, -is.r * 0.25, seeded(is.x * 3 + is.y)), cx, cy); g.fill();
  // piso de lajes
  g.strokeStyle = 'rgba(30,26,20,0.35)'; g.lineWidth = 1;
  const pw = is.r * 0.8;
  g.fillStyle = '#b8b0a0'; g.fillRect(cx - pw / 2, cy - pw / 3, pw, pw / 1.5);
  for (let x = cx - pw / 2; x < cx + pw / 2; x += 12) { g.beginPath(); g.moveTo(x, cy - pw / 3); g.lineTo(x, cy + pw / 3); g.stroke(); }
  // colunas (algumas quebradas)
  for (let i = 0; i < 6; i++) {
    const x = cx - pw / 2 + 8 + i * (pw - 16) / 5, top = i % 2 ? cy - pw / 3 - 4 : cy - pw / 3 - 18 - r() * 8, y0 = cy - pw / 3 + 6;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 3, top + 4, 6, y0 - top);
    g.fillStyle = '#e4dccb'; g.fillRect(x - 3, top, 7, y0 - top);
    g.fillStyle = '#c8bea8'; g.fillRect(x - 4, top - 2, 9, 3);
  }
  // pedras soltas e uma estátua tombada
  for (let i = 0; i < 6; i++) { const a = r() * TAU, d = is.r * (0.55 + r() * 0.35); g.fillStyle = '#9a9282'; g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 5 + r() * 5, 4 + r() * 4); }
  g.fillStyle = '#d0c6b0'; g.beginPath(); g.ellipse(cx + is.r * 0.1, cy + is.r * 0.45, is.r * 0.16, is.r * 0.05, -0.3, 0, TAU); g.fill();
  return { canvas: c, ox: cx, oy: cy };
}
function makePolarIsland(is: Circle): StaticSprite {
  const pad = 70, size = Math.ceil((is.r * 1.3 + pad) * 2), c = offscreen(size, size), g = ctx2d(c);
  const cx = size / 2, cy = size / 2, r = seeded(Math.round(is.x * 7 + is.y * 13));
  const shelf = coastline(is, 34, r), rock = coastline(is, 0, seeded(is.x + is.y)), snow = coastline(is, -18, seeded(is.x * 2 + is.y));
  // plataforma de gelo rachado em volta
  let grd = g.createRadialGradient(cx, cy, is.r * 0.7, cx, cy, is.r * 1.3 + 34);
  grd.addColorStop(0, 'rgba(225,245,255,0.9)'); grd.addColorStop(0.8, 'rgba(180,220,240,0.6)'); grd.addColorStop(1, 'rgba(150,200,230,0)');
  g.fillStyle = grd; pathPts(g, shelf, cx, cy); g.fill();
  g.strokeStyle = 'rgba(120,170,200,0.5)'; g.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d0 = is.r * 0.95, d1 = is.r * (1.15 + r() * 0.15); g.beginPath(); g.moveTo(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0); g.lineTo(cx + Math.cos(a + 0.08) * d1, cy + Math.sin(a + 0.08) * d1); g.stroke(); }
  // rocha escura
  grd = g.createRadialGradient(cx - is.r * 0.2, cy - is.r * 0.2, is.r * 0.2, cx, cy, is.r * 1.05);
  grd.addColorStop(0, '#6d7884'); grd.addColorStop(1, '#3b444f');
  g.fillStyle = grd; pathPts(g, rock, cx, cy); g.fill();
  // neve no topo
  grd = g.createRadialGradient(cx - is.r * 0.25, cy - is.r * 0.3, 6, cx, cy, is.r * 0.95);
  grd.addColorStop(0, '#ece4d0'); grd.addColorStop(0.7, '#e6f2fb'); grd.addColorStop(1, '#bcd6ea');
  g.fillStyle = grd; pathPts(g, snow, cx, cy); g.fill();
  // pinheiros nevados
  for (let i = 0; i < Math.round(is.r / 22); i++) {
    const a = r() * TAU, d = is.r * (0.1 + r() * 0.55), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, h = 10 + r() * 8;
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.ellipse(x + 4, y + 3, h * 0.45, h * 0.2, 0, 0, TAU); g.fill();
    g.fillStyle = '#2e5a4a'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x - h * 0.45, y); g.lineTo(x + h * 0.45, y); g.closePath(); g.fill();
    g.fillStyle = '#f4fbff'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x - h * 0.22, y - h * 0.5); g.lineTo(x + h * 0.22, y - h * 0.5); g.closePath(); g.fill();
  }
  return { canvas: c, ox: cx, oy: cy };
}
function makePalmIsland(is: Circle): StaticSprite {
  const pad = 70, size = Math.ceil((is.r * 1.3 + pad) * 2), c = offscreen(size, size), g = ctx2d(c);
  const cx = size / 2, cy = size / 2, r = seeded(Math.round(is.x * 7 + is.y * 13));
  const shallow = coastline(is, 46, r), sand = coastline(is, 8, seeded(is.x + is.y)), grass = coastline(is, -22, seeded(is.x + is.y));
  // água rasa (turquesa)
  let grd = g.createRadialGradient(cx, cy, is.r * 0.6, cx, cy, is.r * 1.3 + 46);
  grd.addColorStop(0, 'rgba(90,220,210,0.75)'); grd.addColorStop(0.7, 'rgba(60,190,200,0.45)'); grd.addColorStop(1, 'rgba(40,150,190,0)');
  g.fillStyle = grd; pathPts(g, shallow, cx, cy); g.fill();
  // espuma na beira
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4; pathPts(g, coastline(is, 13, seeded(is.x + is.y)), cx, cy); g.stroke();
  // areia
  grd = g.createRadialGradient(cx - is.r * 0.2, cy - is.r * 0.2, is.r * 0.3, cx, cy, is.r * 1.1);
  grd.addColorStop(0, '#f5e3b0'); grd.addColorStop(1, '#d9b977');
  g.fillStyle = grd; pathPts(g, sand, cx, cy); g.fill();
  // vegetação
  grd = g.createRadialGradient(cx - is.r * 0.25, cy - is.r * 0.3, 10, cx, cy, is.r);
  grd.addColorStop(0, '#7cc25a'); grd.addColorStop(0.6, '#4f9a3e'); grd.addColorStop(1, '#357a30');
  g.fillStyle = grd; pathPts(g, grass, cx, cy); g.fill();
  g.strokeStyle = 'rgba(40,80,20,0.5)'; g.lineWidth = 3; g.stroke();
  // morro central com sombreado
  grd = g.createRadialGradient(cx - is.r * 0.15, cy - is.r * 0.2, 4, cx, cy, is.r * 0.55);
  grd.addColorStop(0, 'rgba(160,210,110,0.6)'); grd.addColorStop(1, 'rgba(30,80,30,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, is.r * 0.55, 0, TAU); g.fill();
  // pedras na areia
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU, d = is.r * (0.92 + r() * 0.1), s = 4 + r() * 6;
    g.fillStyle = '#8c8a80'; g.beginPath(); g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, s * 0.7, a, 0, TAU); g.fill();
    g.fillStyle = '#b3b0a4'; g.beginPath(); g.ellipse(cx + Math.cos(a) * d - 1.5, cy + Math.sin(a) * d - 1.5, s * 0.55, s * 0.35, a, 0, TAU); g.fill();
  }
  // palmeiras
  const nPalms = Math.round(is.r / 14);
  for (let i = 0; i < nPalms; i++) {
    const a = r() * TAU, d = is.r * (0.15 + r() * 0.7);
    drawPalm(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.8 + r() * 0.6, r);
  }
  return { canvas: c, ox: cx, oy: cy };
}

export function makeHarborSprite(h: Circle): StaticSprite { return weathered(makeHarborRaw(h)); }
function makeHarborRaw(h: Circle): StaticSprite {
  const size = h.r * 2 + 120, c = offscreen(size, size), g = ctx2d(c), cx = size / 2, cy = size / 2;
  // água calma
  let grd = g.createRadialGradient(cx, cy, 0, cx, cy, h.r + 40);
  grd.addColorStop(0, 'rgba(110,210,230,0.35)'); grd.addColorStop(1, 'rgba(110,210,230,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, h.r + 40, 0, TAU); g.fill();
  // boias ao redor
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, x = cx + Math.cos(a) * h.r, y = cy + Math.sin(a) * h.r;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x + 2, y + 3, 6, 0, TAU); g.fill();
    g.fillStyle = i % 2 ? '#e94f37' : '#f6f7eb'; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(x - 2, y - 2, 2, 0, TAU); g.fill();
  }
  // píeres de madeira em cruz
  const plank = (x: number, y: number, w: number, hgt: number) => {
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 4, y + 5, w, hgt);
    grd = g.createLinearGradient(x, y, x, y + hgt); grd.addColorStop(0, '#a77b4f'); grd.addColorStop(1, '#7b5634');
    g.fillStyle = grd; g.fillRect(x, y, w, hgt);
    g.strokeStyle = 'rgba(60,35,15,0.5)'; g.lineWidth = 1;
    if (w > hgt) for (let i = x; i < x + w; i += 9) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + hgt); g.stroke(); }
    else for (let i = y; i < y + hgt; i += 9) { g.beginPath(); g.moveTo(x, i); g.lineTo(x + w, i); g.stroke(); }
  };
  plank(cx - 34, cy - 34, 68, 68);
  plank(cx - 120, cy - 9, 86, 18); plank(cx + 34, cy - 9, 86, 18);
  plank(cx - 9, cy - 120, 18, 86); plank(cx - 9, cy + 34, 18, 86);
  // farol no centro
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(cx + 6, cy + 8, 20, 0, TAU); g.fill();
  grd = g.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 20);
  grd.addColorStop(0, '#fff'); grd.addColorStop(0.5, '#e9e2d0'); grd.addColorStop(1, '#b8ad95');
  g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, 18, 0, TAU); g.fill();
  g.strokeStyle = '#c0392b'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 12, 0, TAU); g.stroke();
  g.fillStyle = '#ffd166'; g.beginPath(); g.arc(cx, cy, 6, 0, TAU); g.fill();
  return { canvas: c, ox: cx, oy: cy };
}


function drawSail(g: Ctx, x: number, halfW: number, bulge: number, trim: string) {
  // vela vista de cima: arco inflado pelo vento
  const grd = g.createLinearGradient(x - 4, 0, x + bulge + 4, 0);
  grd.addColorStop(0, shade('#f3ead2', -0.25)); grd.addColorStop(0.6, '#f7f0dc'); grd.addColorStop(1, '#fffaf0');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(x, -halfW);
  g.quadraticCurveTo(x + bulge, 0, x, halfW);
  g.quadraticCurveTo(x + bulge * 0.45, 0, x, -halfW);
  g.fill();
  g.strokeStyle = 'rgba(90,70,40,0.5)'; g.lineWidth = 0.8; g.stroke();
  // faixa na cor do jogador
  g.strokeStyle = trim; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x + 1, -halfW * 0.55); g.quadraticCurveTo(x + bulge * 0.85, 0, x + 1, halfW * 0.55); g.stroke();
  // verga
  g.strokeStyle = '#4a2f18'; g.lineWidth = 2.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, -halfW - 2); g.lineTo(x, halfW + 2); g.stroke();
}

export function drawShipBody(g: Ctx, info: { c?: string }, now: number, seed: number, phase?: number | null) {
  const color = info.c || '#c0392b';
  const P = phase == null ? null : phase * TAU;
  const bob = (P == null ? Math.sin(now / 600 + seed) : Math.sin(P)) * 0.04; // leve balanço
  g.rotate(bob);
  // sombra na água
  g.fillStyle = 'rgba(0,20,40,0.35)';
  g.beginPath(); g.ellipse(5, 7, 38, 15, 0, 0, TAU); g.fill();
  // casco
  const hull = new Path2D();
  hull.moveTo(38, 0);
  hull.bezierCurveTo(26, -15, 2, -17, -26, -14);
  hull.quadraticCurveTo(-34, -12, -34, 0);
  hull.quadraticCurveTo(-34, 12, -26, 14);
  hull.bezierCurveTo(2, 17, 26, 15, 38, 0);
  let grd = g.createLinearGradient(0, -17, 0, 17);
  grd.addColorStop(0, '#3b2412'); grd.addColorStop(0.25, '#6e4524'); grd.addColorStop(0.5, '#8a5a31'); grd.addColorStop(0.75, '#6e4524'); grd.addColorStop(1, '#2e1b0c');
  g.fillStyle = grd; g.fill(hull);
  g.strokeStyle = '#24150a'; g.lineWidth = 2; g.stroke(hull);
  // faixa colorida no casco
  g.save(); g.clip(hull);
  g.strokeStyle = color; g.lineWidth = 2.5; g.globalAlpha = 0.9; g.stroke(hull);
  g.restore();
  // convés
  const deck = new Path2D();
  deck.moveTo(31, 0);
  deck.bezierCurveTo(22, -11, 2, -12.5, -24, -10.5);
  deck.lineTo(-24, 10.5);
  deck.bezierCurveTo(2, 12.5, 22, 11, 31, 0);
  grd = g.createLinearGradient(0, -12, 0, 12);
  grd.addColorStop(0, '#b88a57'); grd.addColorStop(0.5, '#d6aa72'); grd.addColorStop(1, '#a87a49');
  g.fillStyle = grd; g.fill(deck);
  g.save(); g.clip(deck);
  g.strokeStyle = 'rgba(90,55,25,0.35)'; g.lineWidth = 0.8;
  for (let y = -10; y <= 10; y += 3.2) { g.beginPath(); g.moveTo(-26, y); g.lineTo(34, y); g.stroke(); }
  g.restore();
  // canhões nas laterais
  g.fillStyle = '#1d1d1d';
  for (const cx of [-12, 0, 12]) for (const side of [-1, 1]) {
    g.fillRect(cx - 2.5, side * 13 - (side > 0 ? 0 : 5), 5, 5);
  }
  // castelo de popa
  grd = g.createLinearGradient(-30, 0, -16, 0);
  grd.addColorStop(0, '#5a3a1e'); grd.addColorStop(1, '#7d5530');
  g.fillStyle = grd;
  g.beginPath(); g.roundRect(-30, -10, 13, 20, 3); g.fill();
  g.strokeStyle = '#2e1b0c'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#c9a866'; g.fillRect(-28, -6, 2, 3); g.fillRect(-28, 3, 2, 3); // janelinhas
  // gurupés
  g.strokeStyle = '#4a2f18'; g.lineWidth = 2.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(34, 0); g.lineTo(50, 0); g.stroke();
  g.strokeStyle = 'rgba(40,25,10,0.6)'; g.lineWidth = 0.7;
  g.beginPath(); g.moveTo(50, 0); g.lineTo(18, -18); g.moveTo(50, 0); g.lineTo(18, 18); g.stroke();
  // velas (vento enche para a frente)
  const breathe = (P == null ? Math.sin(now / 500 + seed) : Math.sin(P)) * 1.2;
  drawSail(g, -8, 22, 10 + breathe, color);
  drawSail(g, 14, 19, 9 + breathe, color);
  // vela triangular de proa
  g.fillStyle = '#efe5c8';
  g.beginPath(); g.moveTo(48, 0); g.quadraticCurveTo(36, -5, 26, -1); g.lineTo(26, 1); g.quadraticCurveTo(36, 5, 48, 0); g.fill();
  // cestos da gávea
  for (const mx of [-8, 14]) {
    g.fillStyle = '#3d2614'; g.beginPath(); g.arc(mx, 0, 3.2, 0, TAU); g.fill();
  }
  // bandeira tremulando na popa
  const wave = P == null ? Math.sin(now / 120 + seed) : Math.sin(P * 2);
  g.fillStyle = color;
  g.beginPath(); g.moveTo(-34, 0);
  g.quadraticCurveTo(-41, -3 + wave * 2, -48, 0 + wave * 3);
  g.lineTo(-48, 6 + wave * 3); g.quadraticCurveTo(-41, 3 + wave * 2, -34, 6); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.8; g.stroke();
}

export function drawSerpent(g: Ctx, info: { br?: number }, now: number, seed: number, phase?: number | null) {
  const t = phase == null ? now / 260 + seed : phase * TAU;
  const swim = phase == null ? 0.8 : 1; // em loop, a ondulação precisa ter o mesmo período
  const segs = 9, base = info.br ? '#e8743b' : '#2bb39a', dark = info.br ? '#8c3a16' : '#13695c';
  // ondulação na água ao redor
  g.strokeStyle = 'rgba(220,255,250,0.25)'; g.lineWidth = 2;
  const rp = phase == null ? (now / 1400 + seed) % 1 : phase;
  g.beginPath(); g.ellipse(0, 0, 30 + rp * 25, 18 + rp * 14, 0, 0, TAU);
  g.globalAlpha = 1 - rp; g.stroke(); g.globalAlpha = 1;
  const pts: Pt[] = [];
  for (let i = 0; i < segs; i++) pts.push([22 - i * 7.5, Math.sin(t - i * 0.7) * (2 + i * 0.9)]);
  // sombra
  g.fillStyle = 'rgba(0,25,30,0.3)';
  for (let i = segs - 1; i >= 0; i--) { g.beginPath(); g.arc(pts[i]![0] + 4, pts[i]![1] + 6, 11 - i * 0.9, 0, TAU); g.fill(); }
  // corpo (de trás pra frente)
  for (let i = segs - 1; i >= 0; i--) {
    const [x, y] = pts[i]!, r = 11 - i * 0.9;
    // parte submersa alternada dá ideia de "nadar"
    const sub = (Math.sin(t * swim - i * 1.1) + 1) / 2;
    const grd = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 1, x, y, r);
    grd.addColorStop(0, shade(base, 0.35)); grd.addColorStop(0.6, base); grd.addColorStop(1, dark);
    g.globalAlpha = 0.55 + sub * 0.45;
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    // espinhos dorsais
    if (i > 0 && i < segs - 1) {
      g.fillStyle = shade(base, 0.5);
      g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y - 2); g.lineTo(x + 3, y + 2); g.fill();
    }
  }
  g.globalAlpha = 1;
  // nadadeiras
  g.fillStyle = shade(base, -0.2);
  for (const side of [-1, 1]) {
    g.beginPath(); g.moveTo(14, side * 7);
    g.quadraticCurveTo(8, side * (20 + Math.sin(t) * 3), -2, side * 9); g.fill();
  }
  // cabeça
  const [hx, hy] = pts[0]!;
  const grd = g.createRadialGradient(hx + 4, hy - 3, 1, hx + 4, hy, 13);
  grd.addColorStop(0, shade(base, 0.4)); grd.addColorStop(1, dark);
  g.fillStyle = grd;
  g.beginPath(); g.ellipse(hx + 5, hy, 13, 9, 0, 0, TAU); g.fill();
  // olhos brilhantes
  g.fillStyle = '#fff36b'; g.shadowColor = '#fff36b'; g.shadowBlur = 8;
  g.beginPath(); g.arc(hx + 11, hy - 4.5, 2.2, 0, TAU); g.arc(hx + 11, hy + 4.5, 2.2, 0, TAU); g.fill();
  g.shadowBlur = 0;
  g.fillStyle = '#111'; g.fillRect(hx + 11, hy - 5.5, 1, 2); g.fillRect(hx + 11, hy + 3.5, 1, 2);
}
