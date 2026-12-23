// Visual dos navios piratas e almirantes (arte própria do jogo). O casco vem de SHIP_SPECS, em bake.js,
// conforme `sprite` de MONSTERS; aqui ficam madeira, velas, emblema e enfeites de cada frota.
import * as THREE from 'three';
import { V, curvo, liso, luz, peca, pedra, ponta, rnd } from './criaturas.js';

const TAU = Math.PI * 2, { sin, cos, PI } = Math;
const ACIMA = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];

// ===== Emblemas: desenhos simples no centro da vela (g centrado, raio ~50) =====
export const EMBLEMAS = {
  ganchos(g) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 34, -38); g.lineTo(-s * 12, 14); g.arc(-s * 24, 20, 15, s > 0 ? 0 : PI, s > 0 ? PI : 0, false); g.stroke(); } },
  garras(g) { for (const x of [-30, 0, 30]) { g.beginPath(); g.moveTo(x + 14, -44); g.quadraticCurveTo(x + 9, 6, x - 14, 46); g.quadraticCurveTo(x - 6, 0, x + 3, -42); g.fill(); } },
  elos(g) { for (const [x, y] of [[-27, 0], [0, 0], [27, 0]]) { g.beginPath(); g.ellipse(x, y, 19, 11, 0, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(0, 14); g.lineTo(0, 44); g.moveTo(-18, 30); g.quadraticCurveTo(0, 52, 18, 30); g.stroke(); },
  mira(g) { for (const r of [14, 36]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); } for (let i = 0; i < 4; i++) { g.rotate(PI / 2); g.beginPath(); g.moveTo(24, 0); g.lineTo(52, 0); g.stroke(); } },
  chama(g) { g.beginPath(); g.moveTo(0, -52); g.bezierCurveTo(12, -24, 38, -10, 28, 22); g.bezierCurveTo(22, 48, -22, 48, -28, 22); g.bezierCurveTo(-34, 2, -14, -8, -16, -30); g.bezierCurveTo(-4, -20, 2, -30, 0, -52); g.fill(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(0, 24, 10, 15, 0, 0, TAU); g.fill(); },
  folha(g) { for (const a of [-0.75, 0, 0.75]) { g.save(); g.translate(0, 42); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(22, -40, 0, -88); g.quadraticCurveTo(-22, -40, 0, 0); g.fill(); g.restore(); } },
  cauda(g) { g.beginPath(); g.moveTo(0, 46); g.quadraticCurveTo(-7, 0, -52, -26); g.quadraticCurveTo(-20, -36, 0, -12); g.quadraticCurveTo(20, -36, 52, -26); g.quadraticCurveTo(7, 0, 0, 46); g.fill(); },
  punho(g) { g.fillRect(-20, -30, 40, 34); for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-15 + i * 10, -30, 6.5, 0, TAU); g.fill(); } g.fillRect(-14, 4, 28, 40); g.fillRect(-30, -14, 14, 12); },
  espadas(g) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 42, -42); g.lineTo(-s * 28, 28); g.moveTo(-s * 34, 12); g.lineTo(-s * 12, 34); g.moveTo(-s * 28, 28); g.lineTo(-s * 40, 40); g.stroke(); } },
  gota(g) { g.beginPath(); g.moveTo(0, -48); g.bezierCurveTo(10, -14, 34, 0, 30, 22); g.arc(0, 20, 30, 0.1, PI - 0.1); g.bezierCurveTo(-34, 0, -10, -14, 0, -48); g.fill(); },
  duna(g) { g.beginPath(); g.arc(0, -8, 22, 0, TAU); g.fill(); for (const y of [26, 42]) { g.beginPath(); g.moveTo(-50, y); g.quadraticCurveTo(-24, y - 20, 0, y); g.quadraticCurveTo(24, y + 14, 50, y - 6); g.stroke(); } },
  asas(g) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(s * 3, -12 + i * 12); g.quadraticCurveTo(s * 34, -44 + i * 13, s * (62 - i * 11), -22 + i * 18); g.quadraticCurveTo(s * 28, -14 + i * 13, s * 3, 4 + i * 11); g.fill(); } g.beginPath(); g.ellipse(0, 4, 7, 26, 0, 0, TAU); g.fill(); },
  onda(g) { g.beginPath(); for (let a = 0; a < 11; a += 0.2) { const r = 4 + a * 4.2; g.lineTo(cos(a) * r, sin(a) * r); } g.stroke(); },
  raio(g) { g.beginPath(); g.moveTo(14, -52); g.lineTo(-26, 6); g.lineTo(-3, 6); g.lineTo(-14, 52); g.lineTo(28, -12); g.lineTo(5, -12); g.closePath(); g.fill(); },
  coroa(g) { g.beginPath(); g.moveTo(-42, 28); g.lineTo(-46, -26); g.lineTo(-20, 0); g.lineTo(-6, -38); g.lineTo(4, -4); g.lineTo(12, 28); g.closePath(); g.fill(); g.beginPath(); g.moveTo(22, 34); g.lineTo(13, 0); g.lineTo(26, -4); g.lineTo(50, -20); g.lineTo(48, 34); g.closePath(); g.fill(); },
  sol(g) { g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill(); for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.beginPath(); g.moveTo(-6, -27); g.lineTo(0, -52); g.lineTo(6, -27); g.fill(); } },
  eclipse(g) { g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.arc(8, -4, 31, 0, TAU, true); g.fill('evenodd'); for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.fillRect(45, -2, 9, 4); } },
};
const cache = new Map(), guarda = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

/** Material da vela: cor em degradê, costuras, remendos, rasgos (furos de verdade) e o emblema. */
export function velaPirata(o, grande, n = 0) {
  return guarda(`${o.nome}${grande}${n % 3}`, () => {
    const c = document.createElement('canvas'), W = c.width = 256, H = c.height = 144, g = c.getContext('2d'), q = n % 3 + (grande ? 5 : 0), l = g.createLinearGradient(0, 0, 0, H);
    l.addColorStop(0, o.vela); l.addColorStop(1, o.vela2 ?? o.vela); g.fillStyle = l; g.fillRect(0, 0, W, H);
    if (o.listras) { g.fillStyle = o.listras; for (let i = 1; i < 8; i += 2) g.fillRect(i * W / 8, 0, W / 8, H); }
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 2; for (let x = 32; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let i = 0; i < 16; i++) { const x = rnd(i + q * 31) * W, y = rnd(i * 3 + q) * H; g.fillStyle = `rgba(${i % 2 ? '0,0,0' : '255,240,210'},0.08)`; g.beginPath(); g.arc(x, y, 8 + 26 * rnd(i + 7), 0, TAU); g.fill(); }
    if (o.remendo) for (let i = 0; i < 5; i++) { g.save(); g.translate(20 + rnd(i * 5 + q) * 210, 18 + rnd(i * 7 + q) * 100); g.rotate(rnd(i) - 0.5); g.fillStyle = o.remendo; g.fillRect(-16, -12, 32, 24); g.strokeStyle = 'rgba(20,14,8,0.7)'; g.setLineDash([4, 3]); g.strokeRect(-16, -12, 32, 24); g.restore(); }
    if (grande && o.emblema) { const e = document.createElement('canvas'); e.width = e.height = 128; const x = e.getContext('2d'); x.translate(64, 64); x.fillStyle = x.strokeStyle = o.emblema[1]; x.lineWidth = 9; x.lineCap = x.lineJoin = 'round'; EMBLEMAS[o.emblema[0]](x); g.drawImage(e, W / 2 - 74, H / 2 - 66, 148, 132); }
    if (o.rasgo) { // furos e barra em farrapos
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      for (let i = 0; i < o.rasgo * 9; i++) { const x = rnd(i * 11 + q) * W, y = rnd(i * 13 + q * 3) * H; if (grande && Math.hypot(x - W / 2, y - H / 2) < 56) continue; g.beginPath(); for (let j = 0; j < 7; j++) { const a = j / 7 * TAU, r = (6 + 15 * rnd(i + j * 5)) * (0.7 + o.rasgo * 0.5); g.lineTo(x + cos(a) * r * 0.7, y + sin(a) * r * 1.3); } g.fill(); }
      g.beginPath(); g.moveTo(0, H + 2); for (let x = 0; x <= W; x += 11) g.lineTo(x, H - o.rasgo * 44 * rnd(x + q * 17) * (x / 11 % 2 ? 1 : 0.25)); g.lineTo(W, H + 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: o.fantasma ? 0.75 : 0.2, clippingPlanes: ACIMA });
  });
}

/** Enfeites sobre o casco. `d`: medidas do navio (bow, stern, W, L, masts, cx, cH: castelo). */
export function enfeites(top, o, f, d) {
  const { bow, stern, W, L } = d, meia = 18.5 * W, add = (m) => { top.add(m); return m; }, castelo = 7 + d.cH + 1, ferro = liso('#23262a', 0.4), ouro = liso(o.metal ?? '#b8913a', 0.35), tremula = (k) => 0.75 + 0.25 * sin(TAU * (f * 2 + k));
  const mastros = d.masts, alto = mastros.reduce((a, b) => (b.h > a.h ? b : a));
  const bordo = (fn, n, x0 = stern + 14, x1 = bow - 34 * L) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) fn(x0 + (x1 - x0) * (n > 1 ? i / (n - 1) : 0.5), s, i); };
  // lampiões da popa: a marca de cada frota à distância
  if (o.luzes) for (const z of o.almirante ? [-9 * W, 0, 9 * W] : [-8 * W, 8 * W]) { add(peca(new THREE.CylinderGeometry(0.7, 0.9, 9, 6), ferro, stern + 2, castelo + 4, z)); add(peca(new THREE.SphereGeometry(o.almirante ? 3.4 : 2.6, 10, 8), luz(o.luzes, 1.7), stern + 2, castelo + 9.5, z)); }
  if (o.braseiros) bordo((x, s, i) => { add(peca(new THREE.CylinderGeometry(3.4, 2, 4, 8), ferro, x, 10, s * meia * 0.72)); const h = 11 * tremula(i * 0.37 + s); add(ponta(V(x, 11, s * meia * 0.72), V(-0.25, 1, 0), h, 3, luz('#ff7a1f', 1.9))); add(ponta(V(x, 11, s * meia * 0.72), V(-0.2, 1, 0), h * 0.6, 1.8, luz('#ffd05a', 2.2))); }, o.braseiros);
  if (o.escudos) bordo((x, s, i) => { const m = add(peca(new THREE.CylinderGeometry(4.6, 4.6, 1.2, 14), liso(o.escudos[i % o.escudos.length]), x, 6, s * (meia + 0.6))); m.rotation.x = PI / 2; add(peca(new THREE.SphereGeometry(1.5, 8, 6), ouro, x, 6, s * (meia + 1.4))); }, 7);
  if (o.correntes) bordo((x, s) => { const p = bow - 34 * L - (stern + 14); for (let j = 0; j < 6; j++) { const t = j / 6, m = add(peca(new THREE.TorusGeometry(1.7, 0.6, 5, 9), liso(o.correntes, 0.4), x + t * p / 4, 7 - 6 * sin(PI * t), s * (meia + 1))); m.rotation.set(j % 2 ? PI / 2 : 0, 0, 0.4); } }, 4, stern + 14, bow - 34 * L - (bow - 34 * L - stern - 14) / 4);
  if (o.algas) { // fiapos pendurados nas vergas e na amurada
    for (const m of mastros) for (const [w, h, y] of m.sails) for (let i = 0; i < 6; i++) { const z = (i / 5 - 0.5) * w, c = 6 + 9 * rnd(i + y); m.rig.add(curvo([V(2, 7 + y + h / 2, z), V(5, 7 + y + h / 2 - c * 0.6, z + 1), V(4 + 2 * sin(TAU * (f + i / 6)), 7 + y + h / 2 - c, z)], 1.3, o.algas, '#2a3a1c')); }
    bordo((x, s, i) => add(curvo([V(x, 9, s * meia), V(x + 2, 3, s * (meia + 2)), V(x + 3 * sin(TAU * (f + i / 7)), -3, s * (meia + 1))], 1.8, o.algas, '#22301a')), 9);
  }
  if (o.cracas) bordo((x, s, i) => { for (let j = 0; j < 3; j++) add(ponta(V(x + 5 * rnd(i + j * 3), 1 + 6 * rnd(i * 5 + j), s * (meia + 0.3 - j)), V(0, 0.4, s), 3.5 + 3 * rnd(i + j), 2, liso(j % 2 ? o.cracas : '#cfc6ae', 0.9), 6)); }, 8);
  if (o.lava) bordo((x, s, i) => { const m = add(peca(new THREE.BoxGeometry(9, 1.1, 1), luz(o.lava, 1.7 * tremula(i * 0.2)), x, 3 + 4 * rnd(i + s), s * (meia + 0.2))); m.rotation.z = rnd(i * 3 + s) * 1.4 - 0.7; }, 8);
  if (o.espinhos) bordo((x, s) => add(ponta(V(x, 7, s * meia), V(0.35, 0.35, s), 12, 1.9, liso(o.espinhos, 0.5))), 7);
  // proa
  if (o.esporao === 'lamina') { for (const y of [4, 9]) add(ponta(V(bow - 8, y, 0), V(1, 0.12, 0), 28, 3.6, liso(o.metal ?? '#4a4f55', 0.35), 4)); }
  if (o.esporao === 'costelas') for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(curvo([V(bow - 4 - i * 9, 6, s * (6 + i * 3.5)), V(bow + 6 - i * 9, 18, s * (12 + i * 4)), V(bow + 9 - i * 9, 34, s * (3 + i))], 2.5, '#e8e0cc', '#c8bda0'));
  if (o.esporao === 'chifres') for (const s of [-1, 1]) add(curvo([V(bow - 10, 12, s * 5), V(bow + 8, 14, s * 15), V(bow + 24, 26, s * 9)], 3.6, o.metal ?? '#d8cba8', '#f0e8d0'));
  if (o.esporao === 'onda') { add(curvo([V(bow - 12, 4, 0), V(bow + 14, 8, 0), V(bow + 20, 28, 0), V(bow + 6, 36, 0), V(bow + 2, 27, 0)], 5, o.faixa, o.metal ?? '#c9a040')); for (const s of [-1, 1]) add(curvo([V(bow - 16, 6, s * 7), V(bow + 6, 9, s * 13), V(bow + 10, 21, s * 11)], 3.4, o.faixa, o.metal ?? '#c9a040')); }
  if (o.esporao === 'asas') for (const s of [-1, 1]) for (let i = 0; i < 5; i++) add(ponta(V(bow - 14 - i * 4, 11, s * (7 + i * 1.6)), V(0.25 - i * 0.32, 0.75, s * 0.8), 34 - i * 4, 3, liso(i % 2 ? '#15171c' : '#2a2d36', 0.5), 4));
  if (o.arpoes) bordo((x, s) => { add(peca(new THREE.CylinderGeometry(1.6, 2.2, 5, 8), ferro, x, 10, s * meia * 0.7)); const a = V(x - 4, 13, s * meia * 0.6), dir = V(0.75, 0.12, s * 0.7); add(ponta(a, dir, 32, 1.2, liso('#6a5238'))); add(ponta(a.clone().addScaledVector(dir.clone().normalize(), 27), dir, 9, 2.6, liso('#c6ccd0', 0.3), 4)); }, 3);
  if (o.pararaios) for (const m of mastros) { add(ponta(V(m.x, 5 + m.h, 0), V(0, 1, 0), 17, 1.4, ouro)); const y = 7 + m.h, k = Math.floor(f * 6); add(peca(new THREE.SphereGeometry(2.8 * tremula(m.x), 10, 8), luz(o.pararaios, 2), m.x, y + 11, 0));
    for (let i = 0; i < 2; i++) { let a = V(m.x, y + 10, 0); for (let j = 0; j < 5; j++) { const b = a.clone().add(V(9 * (rnd(k * 7 + i * 3 + j) - 0.5), -m.h * 0.14, (i ? 1 : -1) * 6 * rnd(k + j * 5))), v = b.clone().sub(a), s = peca(new THREE.CylinderGeometry(0.6, 0.6, v.length(), 5), luz(o.pararaios, 2)); s.position.copy(a).addScaledVector(v, 0.5); s.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize()); s.castShadow = false; add(s); a = b; } } }
  if (o.disco) { // grande símbolo atrás da popa
    const y = castelo + 25, x = stern - 1, aro = add(peca(new THREE.TorusGeometry(17, 2.6, 8, 32), o.disco === 'eclipse' ? luz(o.luzes, 1.2) : ouro, x, y, 0)); aro.rotation.y = PI / 2; add(peca(new THREE.CylinderGeometry(1.6, 2.2, 16, 8), ferro, x, castelo + 3, 0));
    const m = add(peca(new THREE.CylinderGeometry(o.disco === 'eclipse' ? 14.5 : 11, o.disco === 'eclipse' ? 14.5 : 11, 1.5, 28), o.disco === 'eclipse' ? liso('#0c0914') : luz(o.luzes, 1.1), x, y, 0)); m.rotation.z = PI / 2;
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; add(ponta(V(x, y + 18 * sin(a), 18 * cos(a)), V(0, sin(a), cos(a)), i % 2 ? 7 : 12, 2.4, o.disco === 'eclipse' ? liso('#3a2c58') : ouro, 4)); }
  }
  if (o.barricada) bordo((x, s, i) => { const m = add(peca(new THREE.BoxGeometry(9, 9, 1.6), liso(['#6d5233', '#8a6a3e', '#4d3822'][i % 3]), x, 12, s * (meia - 1))); m.rotation.z = (rnd(i + s) - 0.5) * 0.5; add(ponta(V(x, 15, s * (meia - 1)), V(0, 1, 0.1 * s), 8, 1.4, liso('#8a7048'))); }, 7);
  if (o.pedras) bordo((x, s, i) => { const m = add(pedra(5, 3.5, 4, o.pedras, '#1c1a1a', i + 3)); m.position.set(x, 3, s * (meia - 1)); }, 6);
  // almirante: galhardetes compridos, friso dourado e coroa de pontas no castelo
  if (o.almirante) {
    for (const m of mastros) { const k = new THREE.PlaneGeometry(34, 5, 16, 1), p = k.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) - 17, t = -x / 34; p.setXYZ(i, x, p.getY(i) * (1 - t * 0.75) - 5 * t, sin(x * 0.28 + TAU * f * 2) * 3.4 * t); } k.computeVertexNormals(); add(peca(k, liso(m === alto ? o.bandeira : o.faixa, 0.9), m.x, 7 + m.h * 0.96, 0)); }
    for (const s of [-1, 1]) { const b = add(peca(new THREE.BoxGeometry(d.cLen + 2, 1.4, 1.4), ouro, d.cx, castelo, s * 12.6 * W)); b.castShadow = false; for (let i = 0; i < 4; i++) add(ponta(V(d.cx - d.cLen / 2 + 2 + i * d.cLen / 4, castelo, s * 12.6 * W), V(0, 1, s * 0.3), 8, 1.6, ouro, 5)); }
  }
}

// ===== As frotas: uma linha por navio pirata de MONSTERS (shared/src/monsters.ts) =====
const NAVIOS = {
  // frotas comuns
  corsario: { casco: '#2c2622', faixa: '#8a7a5c', vela: '#4a4a4c', vela2: '#2f3033', rasgo: 0.5, remendo: '#7a6a50', emblema: ['ganchos', '#d8cfb8'], luzes: '#ffb860', bandeira: '#1c1c1e', esporao: 'lamina' },
  saqueador: { casco: '#3a1c18', faixa: '#a8322a', vela: '#a3271f', vela2: '#6b1512', rasgo: 0.8, emblema: ['garras', '#f0e0c8'], luzes: '#ff6a4a', bandeira: '#7a1616', espinhos: '#8a8f94' },
  bucaneiro: { casco: '#33403c', faixa: '#c49a3a', vela: '#2f827a', vela2: '#1c5550', rasgo: 0.25, emblema: ['elos', '#f0d890'], luzes: '#8ff0dc', bandeira: '#14524f', correntes: '#8a8d8c', esporao: 'lamina' },
  cacador: { casco: '#2e2430', faixa: '#8a62a8', vela: '#5b3d78', vela2: '#3a2450', emblema: ['mira', '#f0e4c8'], luzes: '#ffd27a', bandeira: '#3d2650', arpoes: true, escudos: ['#5b3d78', '#c0a860'] },
  incendiario: { casco: '#1f1a1a', faixa: '#c4501c', vela: '#2a2020', vela2: '#c8561e', rasgo: 0.75, emblema: ['chama', '#ffb03a'], luzes: '#ff8a2a', bandeira: '#d0561a', braseiros: 3 },
  naufrago: { casco: '#3c4a40', faixa: '#6d7f66', vela: '#7d8a78', vela2: '#4c5a4e', rasgo: 1.2, luzes: '#8affb0', bandeira: '#27423d', cracas: '#8f9a80', algas: '#4f6a3c', quebra: 0, pedras: '#4a4543' },
  corsario_algas: { casco: '#4a4a2c', faixa: '#7f9a3e', vela: '#6f8a3a', vela2: '#46602a', rasgo: 0.4, emblema: ['folha', '#e2e8b0'], luzes: '#c8ff7a', bandeira: '#2f5a2a', algas: '#5f7f34' },
  baleeiro: { casco: '#56646e', faixa: '#dfe8ea', vela: '#d6dde0', vela2: '#9fb2bd', remendo: '#8597a2', emblema: ['cauda', '#2f4a5c'], luzes: '#bfeaff', bandeira: '#5a6a78', esporao: 'costelas', arpoes: true },
  amotinado: { casco: '#5a4028', faixa: '#a87830', vela: '#c09a58', vela2: '#8a6632', rasgo: 0.4, remendo: '#7a3a24', emblema: ['punho', '#4a2010'], luzes: '#ffc060', bandeira: '#6a4a1a', barricada: true },
  mercenario: { casco: '#3a3d40', faixa: '#9aa0a4', vela: '#8c9094', vela2: '#5c6064', emblema: ['espadas', '#1f2224'], luzes: '#f0f0e0', bandeira: '#5a5a5a', escudos: ['#a03028', '#b8bcc0', '#3a4a5c'], esporao: 'lamina' },
  corsario_dunas: { casco: '#8a6238', faixa: '#3aa096', vela: '#e8cc8a', vela2: '#d0a050', listras: 'rgba(58,150,142,0.75)', emblema: ['duna', '#8a3a1c'], luzes: '#6ff5e0', bandeira: '#3aa096', estilo: 'junco', esporao: 'chifres' },
  espectral: { casco: '#26283a', faixa: '#7a7ab8', vela: '#aab4e8', vela2: '#5a5a9c', rasgo: 1.1, luzes: '#a8b8ff', bandeira: '#8a94e0', fantasma: true },
  galeao_afogado: { casco: '#2f4434', faixa: '#5f8a5a', vela: '#5c7a58', vela2: '#33503a', rasgo: 1.2, luzes: '#9affa0', bandeira: '#2a4a30', cracas: '#b0785a', algas: '#3f6a34', quebra: 3 },
  afogado: { casco: '#1f3838', faixa: '#3f8a84', vela: '#3c6a6a', vela2: '#1c3c40', rasgo: 0.9, emblema: ['gota', '#a8fff0'], luzes: '#7affe6', bandeira: '#1d3a3a', cracas: '#c86a5a', algas: '#2f5a4a', esporao: 'chifres', metal: '#8fb0a4', almirante: true },
  // almirantes
  alm_farol: { almirante: true, casco: '#17181c', faixa: '#4a4f5c', vela: '#23252c', vela2: '#0e0f13', rasgo: 0.35, emblema: ['asas', '#d8dce4'], luzes: '#ffd27a', bandeira: '#8a1c1c', esporao: 'asas', metal: '#9aa0ac' },
  alm_correntes: { almirante: true, casco: '#1c3a3c', faixa: '#1f8f88', vela: '#0f5f5c', vela2: '#0a3a3c', emblema: ['onda', '#f2d07a'], luzes: '#7ffff0', bandeira: '#e0b850', esporao: 'onda', correntes: '#c9a040' },
  alm_tormenta: { almirante: true, casco: '#241a30', faixa: '#7a4fb0', vela: '#4a2a6c', vela2: '#22103a', rasgo: 0.3, emblema: ['raio', '#ffe95a'], luzes: '#d8b0ff', bandeira: '#ffe95a', pararaios: '#e8d8ff', esporao: 'lamina', metal: '#c8a850' },
  alm_cinzas: { almirante: true, casco: '#1a1414', faixa: '#7a2a16', vela: '#5a1810', vela2: '#1c0c0a', rasgo: 0.6, emblema: ['chama', '#ff8a2a'], luzes: '#ff5a1a', bandeira: '#ff7a2a', lava: '#ff5a14', braseiros: 3, esporao: 'chifres', metal: '#5a4a44' },
  alm_motim: { almirante: true, casco: '#3a2814', faixa: '#c08a2c', vela: '#7a4a1c', vela2: '#3f240c', remendo: '#a8843e', emblema: ['coroa', '#f2cc6a'], luzes: '#ffb84a', bandeira: '#a02818', barricada: true, esporao: 'lamina' },
  alm_miragens: { almirante: true, casco: '#6e3f1c', faixa: '#e0a83a', vela: '#f0b83e', vela2: '#c4481e', emblema: ['sol', '#fff0b8'], luzes: '#ffd25a', bandeira: '#c4481e', estilo: 'junco', disco: 'sol', esporao: 'chifres', metal: '#e0b040' },
  alm_eclipse: { almirante: true, casco: '#100d1a', faixa: '#4a3a80', vela: '#1c1630', vela2: '#0a0714', rasgo: 0.3, emblema: ['eclipse', '#ffd890'], luzes: '#c890ff', bandeira: '#7a4fc0', disco: 'eclipse', espinhos: '#5a4a88', metal: '#b89ae0' },
};
export const PIRATAS = Object.fromEntries(Object.entries(NAVIOS).map(([nome, o]) => [nome, { nome, ...o }]));
