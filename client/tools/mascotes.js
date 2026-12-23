// Modelos 3D dos mascotes (arte própria do jogo). Usado pelo gerador de sprites (bake.js).
// Convenções iguais às das criaturas: cabeça em +X, Y para cima, água em y = 0, `f` é a fase da animação (0 a 1).
// Os modelos têm ~110 unidades de comprimento; o gerador os reduz ao tamanho do mar (PET_SIZE).
import * as THREE from 'three';
import { V, bola, corpo, curvo, lamina, liso, luz, olho, peca, pele, ponta, rnd, suave, tubo } from './criaturas.js';

const TAU = Math.PI * 2, { sin, cos, max, abs, PI } = Math, cor = (c) => new THREE.Color(c);
const em = (m, x, y, z) => { m.position.set(x, y, z); return m; };
/** Membro: tubo por pontos, com raio do começo ao fim. */
const membro = (pts, r0, r1, c1, c2 = c1) => { const k = new THREE.CatmullRomCurve3(pts), a = cor(c1), b = cor(c2); return tubo((t) => k.getPoint(t), (t) => r0 + (r1 - r0) * t, (t) => a.clone().lerp(b, suave((t - 0.6) * 3)), { N: 16, M: 10, ref: V(0.31, 0.2, 0.93) }); };

// ----- embarcações -----
/** Botezinho de tábuas trincadas, aberto em cima. */
function bote(c1, c2, borda) {
  const g = new THREE.Group(), N = 26, M = 14, pos = [], col = [], idx = [], a = cor(c1), b = cor(c2);
  const larg = (t) => 25 * Math.pow(max(0, 1 - Math.pow(abs(t * 1.06 - 0.44) / 0.63, 2.6)), 0.6) + 0.4, topo = (t) => 15 + 9 * suave((t - 0.55) / 0.45) + 3 * suave((0.2 - t) / 0.2);
  const casco = (t, u) => V(-50 + 104 * t, 1.2 + (topo(t) - 1.2) * Math.pow(abs(u), 2.2), larg(t) * Math.sign(u) * Math.pow(abs(u), 0.75));
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const p = casco(i / N, j / M * 2 - 1), c = a.clone().lerp(b, j % 2 ? 0.75 : 0.1 * rnd(i + j)); pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b);
    if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  g.add(peca(geo, pele(0.8)));
  for (const s of [-1, 1]) g.add(tubo((t) => casco(t, s), () => 1.9, () => cor(borda), { N: 30, M: 8 }));
  for (const x of [-26, 20]) g.add(peca(new THREE.BoxGeometry(9, 2, 44), liso(borda, 0.8), x, 11, 0));
  g.add(peca(new THREE.CylinderGeometry(1.8, 1.8, 12, 8), liso(borda), 48, 24, 0)); // onde a corda prende
  return g;
}
/** Tina: meia barrica com aros de ferro. */
function tina(c1, c2, aro) {
  const g = new THREE.Group(), n = 18;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, m = peca(new THREE.BoxGeometry(3, 25, 11.4), liso(i % 2 ? c1 : c2, 0.8), 33 * cos(a), 12, 33 * sin(a)); m.rotation.order = 'YZX'; m.rotation.y = -a; m.rotation.z = -0.13; g.add(m); }
  for (const [y, r] of [[6, 34.4], [19, 36]]) { const m = peca(new THREE.TorusGeometry(r, 1.4, 6, 40), liso(aro, 0.4), 0, y, 0); m.rotation.x = PI / 2; g.add(m); }
  g.add(peca(new THREE.CylinderGeometry(33, 33, 1.5, 30), liso('#6a3f34', 0.9), 0, 12, 0)); // manta no fundo
  return g;
}

// ----- mascotes -----
const papagaio = (f) => {
  const g = new THREE.Group(), w = TAU * f, y = 46 + 3 * sin(w + 1.2), bate = 0.12 + 0.68 * sin(w);
  const V1 = '#c23a2a', V2 = '#8f2320', AM = '#e8b23c', AZ = '#2f6fa8', AZ2 = '#1d4670';
  const k = new THREE.CatmullRomCurve3([V(-26, -1, 0), V(-10, -1, 0), V(10, 2, 0), V(26, 8, 0)]);
  const c = new THREE.Group(); c.position.y = y; g.add(c);
  c.add(tubo((t) => k.getPoint(t), (t) => 2 + 9.5 * Math.pow(sin(PI * (0.08 + t * 0.8)), 0.8), (t, up) => cor(V1).lerp(cor(V2), suave(-up * 0.8)), { N: 28, M: 16 }));
  const cab = em(bola(11, 10, 9.6, V1, V1), 30, 12, 0); c.add(cab);
  c.add(curvo([V(38, 14, 0), V(46, 13, 0), V(48, 4, 0)], 5, '#efe6cc', '#b9a988'), curvo([V(37, 8, 0), V(42, 6, 0), V(43, 3, 0)], 3, '#2a2320', '#2a2320'));
  for (const s of [-1, 1]) {
    c.add(em(bola(5, 5, 2, '#f4ead4', '#f4ead4'), 33, 13.5, s * 7.8)); olho(c, 34.5, 14.5, s * 9.6, 1.7, '#15100c');
    for (const [k2, esc, c1, dy, dx] of [[0, 1, AZ2, -0.7, -5], [1, 0.86, AZ, 0, -3], [2, 0.6, AM, 0.8, 0], [3, 0.38, V1, 1.6, 2]]) { // penas em camadas
      const m = lamina([[12, 0], [15, 24], [11, 44], [5, 60], [0, 53], [-4, 57], [-8, 47], [-12, 49], [-14, 38], [-18, 38], [-18, 25], [-21, 22], [-17, 0]].map(([x, z]) => [x + dx, z * esc]), liso(c1, 0.75));
      m.position.set(2, 6 + dy, s * 5); m.rotation.set(s * (PI / 2 - bate), s * 0.1, 0); c.add(m); m.renderOrder = k2;
    }
  }
  for (const [i, c1] of [[-1, AZ], [0, V1], [1, AZ], [-0.5, AM], [0.5, AM]]) { // cauda comprida
    const m = lamina([[0, -3.5], [-22, -4.5], [-46 + abs(i) * 14, 0], [-22, 4.5], [0, 3.5]], liso(c1, 0.75)); m.position.set(-20, -1 - abs(i), i * 3); m.rotation.set(PI / 2, 0, i * 0.16); m.rotation.y = 0.12 + 0.07 * sin(w + 2); c.add(m);
  }
  for (const s of [-1, 1]) c.add(membro([V(-8, -8, s * 4), V(-15, -11, s * 4), V(-20, -11, s * 4)], 1.8, 1.2, '#4a433c'));
  return g;
};

const macaco = (f) => {
  const g = new THREE.Group(), w = TAU * f, P1 = '#7a4b2a', P2 = '#5c351c', CL = '#dcb287', bal = 0.05 * sin(w);
  const b = new THREE.Group(); b.rotation.x = 0.035 * sin(w); b.add(bote('#a26d3d', '#6f4524', '#4f3018')); g.add(b);
  const m = new THREE.Group(); m.position.set(-8, 11, 0); m.rotation.z = bal; b.add(m);
  m.add(em(bola(11.5, 15, 12, P1, P2), 0, 14, 0), em(bola(7, 11, 8.500, CL, CL), 6.4, 13, 0));
  m.add(membro([V(-9, 5, 0), V(-24, 6, 4), V(-33, 20, 8 + 3 * sin(w)), V(-26, 34, 9 + 4 * sin(w)), V(-19, 28, 8)], 2.8, 1.8, P2)); // rabo
  for (const s of [-1, 1]) { m.add(membro([V(2, 5, s * 7), V(15, 9, s * 12), V(20, 0, s * 10)], 4.6, 3.6, P1, CL)); m.add(em(bola(5.5, 2.6, 3.8, CL, CL), 23, 0, s * 10)); }
  const aceno = sin(w * 2) * 5; // um braço acena, o outro segura o chapéu
  m.add(membro([V(1, 22, 10), V(6, 26, 23), V(9, 43, 27 + aceno)], 4, 3, P1, CL), em(bola(4, 4, 4, CL, CL), 9.500, 45, 27.500 + aceno));
  m.add(membro([V(1, 22, -10), V(3, 33, -23), V(4, 48, -15)], 4, 3, P1, CL), em(bola(4, 4, 4, CL, CL), 4, 50, -14));
  const c = new THREE.Group(); c.position.set(2, 38, 0); c.rotation.x = 0.07 * sin(w); m.add(c);
  c.add(em(bola(12, 11.5, 12, P1, P1), 0, 0, 0), em(bola(6, 8, 9.500, CL, CL), 7.500, 0.5, 0), em(bola(6.5, 5, 7, '#e8c49c', '#d3a478'), 10, -4, 0));
  for (const s of [-1, 1]) { c.add(em(bola(3, 5.5, 5, P1, P1), -1, 1, s * 13), em(bola(2.4, 3.6, 3.4, CL, CL), 0.6, 1, s * 13.4)); olho(c, 12.6, 2.6, s * 3.9, 1.9, '#120c08'); c.add(em(bola(0.8, 0.8, 0.8, '#ffffff', '#ffffff'), 14.2, 3.5, s * 3.6)); }
  c.add(curvo([V(15, -6, -3), V(16.500, -7.500, 0), V(15, -6, 3)], 0.8, '#5a2a1c', '#5a2a1c'));
  // chapéu de três pontas, grande demais
  const h = new THREE.Group(); h.position.set(-1, 9, 0); h.rotation.z = 0.12; c.add(h);
  h.add(em(bola(10.5, 9, 10.5, '#2b2531', '#2b2531'), 0, 3, 0));
  const aba = (t) => { const a = t * TAU, r = 17 + 3.5 * cos(3 * a); return V(r * cos(a), 5.5 - 5 * cos(3 * a), r * sin(a)); };
  const n = 48, pos = [], idx = []; for (let i = 0; i <= n; i++) { const p = aba(i / n), a = i / n * TAU; pos.push(9 * cos(a), 1, 9 * sin(a), p.x, p.y, p.z); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const ab = new THREE.BufferGeometry(); ab.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ab.setIndex(idx); ab.computeVertexNormals();
  h.add(peca(ab, liso('#352d3c', 0.8)), tubo(aba, () => 1.1, () => cor('#d9ad4a'), { N: 60, M: 6, ref: V(0, 1, 0) }));
  return g;
};

const gato = (f) => {
  const g = new THREE.Group(), w = TAU * f, L1 = '#d98a3d', L2 = '#a95a22', BR = '#f3e6cf';
  const b = new THREE.Group(); b.rotation.set(0.04 * sin(w), 0, 0.04 * cos(w)); b.add(tina('#9a6a3c', '#7d5230', '#4b4a48')); g.add(b);
  const listrado = (n) => (t, up) => cor(L1).lerp(cor(L2), sin(t * n * TAU) > 0.35 ? 0.9 : 0).lerp(cor(BR), up < -0.55 ? 0.8 : 0);
  const m = new THREE.Group(); m.position.set(-4, 12, 0); b.add(m);
  const tr = new THREE.CatmullRomCurve3([V(-13, 6, 0), V(-7, 17, 0), V(2, 28, 0), V(7, 36, 0)]);
  m.add(tubo((t) => tr.getPoint(t), (t) => (13.5 - 5 * t) * (1 + 0.03 * sin(w)) * Math.min(1, 0.35 + t * 6), listrado(4), { N: 28, M: 18 }));
  m.add(em(bola(6.5, 10, 6.5, BR, BR), 7.500, 20, 0));
  for (const s of [-1, 1]) { m.add(membro([V(8, 20, s * 5), V(13, 10, s * 5.5), V(13, 1, s * 5.5)], 4, 3.3, L1, BR), em(bola(5, 2.6, 3.6, BR, BR), 15.500, 1.500, s * 5.5), em(bola(10, 9, 5.5, L1, L2), -6, 7, s * 9.500)); }
  const rb = (t) => V(-18 - 13 * sin(PI * t * 0.8), 5 + 42 * t, 13 * t * sin(w + t * 2.4)); m.add(tubo(rb, (t) => 3.6 - 1.1 * t, listrado(6), { N: 28, M: 10 })); m.add(em(bola(3, 3.4, 3, BR, BR), ...rb(1).toArray()));
  const c = new THREE.Group(); c.position.set(11, 44, 0); c.rotation.set(0.1 * sin(w), 0.28 * sin(w), 0); m.add(c);
  c.add(em(bola(11.500, 10.500, 12.500, L1, L1, { manchas: 0.6, tom: L2, seed: 4 }), 0, 0, 0), em(bola(5.5, 4.4, 7, BR, BR), 8.500, -3.400, 0), em(bola(1.500, 1.200, 1.700, '#c96a5a', '#c96a5a'), 13.800, -1.600, 0));
  for (const s of [-1, 1]) {
    c.add(ponta(V(-1, 7, s * 7.500), V(0, 1, s * 0.35), 11.500, 5.200, liso(L2), 4), ponta(V(1.400, 7, s * 7.400), V(0.05, 1, s * 0.35), 8, 3.200, liso('#e2a08a'), 4));
    c.add(em(bola(1.800, 2.900, 2.700, '#b7d65a', '#b7d65a'), 9.800, 2.200, s * 5), em(bola(1, 2.300, 0.900, '#120c08', '#120c08'), 11.300, 2.200, s * 5.100));
    for (const d of [-1.500, 0.5]) c.add(membro([V(11, -3, s * 4), V(11.500, -3 + d, s * 11), V(10, -3 + d * 2, s * 17)], 0.45, 0.3, '#fbf5e6'));
  }
  const lenco = peca(new THREE.TorusGeometry(8.500, 2.300, 8, 22), liso('#9a2f2a', 0.8), 7.500, 34, 0); lenco.rotation.set(PI / 2, 0.25, 0); m.add(lenco, ponta(V(15, 34, 0), V(0.35, -1, 0), 11, 4.500, liso('#9a2f2a', 0.8), 4));
  // o almoço: rabo de peixe na borda
  b.add(em(bola(4.500, 11, 3, '#8fb0b8', '#dfe8e4'), 6, 23, 29)); const cd = lamina([[0, 0], [-7, 10], [0, 7], [7, 10]], liso('#6f929c')); cd.position.set(6, 32, 29); b.add(cd);
  return g;
};

const tartaruga = (f) => {
  const g = new THREE.Group(), w = TAU * f, y = 1.5 * sin(w), PE = '#8b9a62', PE2 = '#5f6e42', MU = '#5f8a3a';
  corpo(g, em(bola(38, 7, 31, '#8a6a3c', '#c9b57e'), -6, 4 + y, 0));
  g.add(em(bola(34, 25, 27, '#6d5430', '#6d5430', { rough: 0.7 }), -6, 5 + y, 0));
  const no = (u, v) => V(-6 + 34 * u, 5 + y + 25 * Math.sqrt(max(0, 1 - u * u - v * v)), 27 * v);
  [[0, 0, 0.25], ...Array.from({ length: 6 }, (_, i) => [0.47 * cos(i * PI / 3), 0.47 * sin(i * PI / 3), 0.21]), ...Array.from({ length: 10 }, (_, i) => [0.8 * cos(i * TAU / 10 + 0.2), 0.8 * sin(i * TAU / 10 + 0.2), 0.15])].forEach(([u, v, r], i) => {
    const n = V(u / 34, Math.sqrt(max(0.02, 1 - u * u - v * v)) / 25, v / 27).normalize(), m = peca(new THREE.CylinderGeometry(r * 22, r * 34, 5, 6), liso(['#a98a4e', '#94743f', '#7f6334'][i % 3], 0.7)); m.position.copy(no(u, v)); m.quaternion.setFromUnitVectors(V(0, 1, 0), n); g.add(m);
  });
  for (let i = 0; i < 26; i++) { const u = -0.75 + 0.9 * rnd(i), v = -0.65 + 1.3 * rnd(i + 40), h = Math.hypot(u, v); if (h > 0.9) continue; const m = bola(4 + 3 * rnd(i + 9), 2.600, 4 + 3 * rnd(i + 3), i % 3 ? MU : '#7fa64a', '#3f5f2a', { seg: 10 }); m.position.copy(no(u, v)).add(V(0, 1.500, 0)); g.add(m); } // musgo
  // lampião num mastrinho
  g.add(membro([V(-10, 28 + y, 0), V(-11, 46 + y, 0), V(-3, 54 + y, 0), V(4, 50 + y, 0)], 1.500, 1.200, '#4a3018')); const la = new THREE.Group(); la.position.set(4, 43 + y, 0); la.rotation.z = 0.14 * sin(w + 1); g.add(la);
  la.add(peca(new THREE.CylinderGeometry(3.400, 3.400, 8, 8), luz('#ffd27a', 2)), peca(new THREE.ConeGeometry(5, 4.500, 8), liso('#3b3430'), 0, 6, 0), peca(new THREE.CylinderGeometry(4.400, 4.400, 1.500, 8), liso('#3b3430'), 0, -4.500, 0));
  corpo(g, membro([V(22, 6 + y, 0), V(36, 11 + y, 0), V(46, 18 + y + sin(w), 0)], 8.500, 7, PE2, PE));
  const c = new THREE.Group(); c.position.set(51, 21 + y + sin(w), 0); c.rotation.z = 0.05 * sin(w); g.add(c);
  c.add(em(bola(12, 10, 10, PE, '#c2c48e', { corte: -0.35, manchas: 0.5, tom: PE2 }), 0, 0, 0), em(bola(6, 4.500, 6.500, '#a9ad74', '#c2c48e'), 9, -3, 0));
  for (const s of [-1, 1]) {
    c.add(em(bola(2.200, 3, 2.800, '#f4eedc', '#f4eedc'), 8, 3.500, s * 6)); olho(c, 9.800, 3.300, s * 6.400, 1.600, '#1a140c'); // óculos de leitura
    const o = peca(new THREE.TorusGeometry(4.200, 0.7, 6, 20), liso('#d9ad4a', 0.35), 10.800, 3.300, s * 5.500); o.rotation.y = PI / 2 - s * 0.35; c.add(o);
    c.add(em(bola(4, 1.200, 2.600, '#efe9d8', '#efe9d8'), 6.500, 8.600, s * 5));
  }
  for (let i = -2; i <= 2; i++) c.add(ponta(V(8 - abs(i), -7, i * 2.200), V(0.1, -1, i * 0.08), 11 - abs(i) * 2, 1.900, liso('#efe9d8', 0.9), 6)); // barba
  for (const s of [-1, 1]) { // nadadeiras remando
    const r = sin(w) * 0.35, a = lamina([[8, 0], [7, 14], [1, 27], [-7, 32], [-11, 30], [-11, 18], [-9, 0]], liso('#76854f', 0.7)); a.position.set(18, 4 + y, s * 22); a.rotation.set(s * (PI / 2 - 0.06 - 0.12 * sin(w)), 0, 0); a.rotation.z = s * r; g.add(a);
    const p = lamina([[5, 0], [2, 14], [-8, 22], [-12, 12], [-8, 0]], liso(PE2, 0.7)); p.position.set(-32, 3.500 + y, s * 17); p.rotation.set(s * (PI / 2 - 0.1), 0, s * -r); g.add(p);
  }
  g.add(ponta(V(-42, 5 + y, 0), V(-1, 0.05, 0), 12, 3.200, liso(PE2)));
  return g;
};

/** Tamanho no mar: 1 unidade do modelo = 0,5 do mundo (~55 de comprimento; a chalupa tem ~120). */
export const PET_SIZE = 0.5;
export const MASCOTES = { papagaio, macaco, gato, tartaruga };
