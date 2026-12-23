// Modelos 3D das ilhas de cada mar e das ilhas de clã, com as torres (arte própria do jogo). Usado por bake.js.
// Convenções: Y para cima, água em y = 0, centro na origem, 1 unidade = 1 pixel no jogo.
// Tudo sai de um sorteio fixo (semente): gerar de novo dá o mesmo desenho.
import * as THREE from 'three';
import { V, curvo, liso, luz, peca } from './criaturas.js';

const TAU = Math.PI * 2, { sin, cos, max, min, abs, hypot, floor, PI } = Math;
const cor = (c) => new THREE.Color(c);
const suave = (u) => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const mistura = (a, b, t) => a.clone().lerp(b, max(0, min(1, t)));
const sorteio = (s) => { let n = (abs(floor(s)) % 2147483646) + 1; for (let i = 0; i < 4; i++) n = n * 16807 % 2147483647; return () => (n = n * 16807 % 2147483647) / 2147483647; };
const ACIMA = [new THREE.Plane(V(0, 1, 0), 0)];
const chao = (flat) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, flatShading: flat, clippingPlanes: ACIMA });
const dupla = (c, r = 0.9) => { const m = liso(c, r).clone(); m.side = THREE.DoubleSide; return m; };
/** Pedra e gelo lascados: cada face pega uma luz. */
const lascas = new Map();
const lasca = (c, r = 0.95) => { const k = c + r; if (!lascas.has(k)) { const m = liso(c, r).clone(); m.flatShading = true; lascas.set(k, m); } return lascas.get(k); };

/** Ruído suave (0 a 1) num ponto do chão. */
function ruido(sem) {
  const h = (x, z) => { const s = sin(x * 127.1 + z * 311.7 + sem * 74.7) * 43758.5453; return s - floor(s); };
  const n = (x, z) => { const i = floor(x), j = floor(z), u = suave(x - i), v = suave(z - j); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  return (x, z) => n(x, z) * 0.55 + n(x * 2.1 + 9, z * 2.1) * 0.3 + n(x * 4.3, z * 4.3 + 5) * 0.15;
}

// ----- peças soltas -----
const cil = (r1, r2, h, mat, seg = 10) => peca(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
const cubo = (w, h, d, mat) => peca(new THREE.BoxGeometry(w, h, d), mat);
/** Apoia a peça no chão: `y` é a base dela. */
const em = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; return m; };
function viga(a, b, r, mat, seg = 6) {
  const v = b.clone().sub(a), m = cil(r, r, v.length(), mat, seg);
  m.position.copy(a).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize()); return m;
}
/** Pedregulho irregular. */
function rocha(s, r, mat, alto = 0.75) {
  const g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position, q = new Map();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); if (!q.has(k)) q.set(k, 0.72 + r() * 0.45); const f = q.get(k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * alto, p.getZ(i) * f); }
  g.computeVertexNormals(); const m = peca(g, mat); m.rotation.y = r() * TAU; return m;
}
/** Agulha de pedra (ou de gelo, ou de cristal), torta e facetada. */
function agulha(raio, alto, r, mat, lados = 6) {
  const g = new THREE.CylinderGeometry(raio * 0.12, raio, alto, lados, 4), p = g.attributes.position, tx = (r() - 0.5) * raio * 0.9, tz = (r() - 0.5) * raio * 0.9, q = new Map();
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) / alto + 0.5, k = `${p.getX(i).toFixed(1)},${p.getY(i).toFixed(1)},${p.getZ(i).toFixed(1)}`; if (!q.has(k)) q.set(k, 0.8 + r() * 0.4); const f = q.get(k);
    p.setXYZ(i, p.getX(i) * f + tx * u, p.getY(i) + alto / 2, p.getZ(i) * f + tz * u);
  }
  g.computeVertexNormals(); return peca(g, mat);
}
function palmeira(r, s, tronco, folha) {
  const g = new THREE.Group(), topo = V((r() - 0.5) * 12 * s, 24 * s, (r() - 0.5) * 12 * s), meio = topo.clone().multiplyScalar(0.5).add(V(topo.x * -0.25, 0, topo.z * -0.25));
  g.add(viga(V(0, -2, 0), meio, 1.3 * s, tronco), viga(meio, topo, 1 * s, tronco));
  for (let j = 0; j < 8; j++) {
    const a = j / 8 * TAU + r() * 0.5, L = (13 + r() * 5) * s, pos = [], idx = [], N = 5;
    for (let i = 0; i <= N; i++) { const u = i / N, w = sin(PI * min(1, u * 0.9 + 0.1)) * 2.6 * s, y = topo.y + 3.4 * s * sin(u * 2.1) - 8.5 * s * u * u, x = topo.x + cos(a) * L * u, z = topo.z + sin(a) * L * u; pos.push(x - sin(a) * w, y - w * 0.4, z + cos(a) * w, x, y, z, x + sin(a) * w, y - w * 0.4, z - cos(a) * w); if (i < N) { const k = i * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); } }
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setIndex(idx); f.computeVertexNormals(); g.add(peca(f, folha));
  }
  return g;
}
function pinheiro(r, s, verde, neve) {
  const g = new THREE.Group(); g.add(em(cil(1.1 * s, 1.5 * s, 8 * s, liso('#3a2c20', 0.95), 6), 0, 3 * s, 0));
  for (let i = 0; i < 4; i++) { const w = (8 - i * 1.7) * s, y = (8 + i * 5.2) * s, c = peca(new THREE.ConeGeometry(w, 8.5 * s, 8), verde, 0, y, 0); c.rotation.y = r() * 3; g.add(c); if (neve) { const n = peca(new THREE.ConeGeometry(w * 0.72, 5 * s, 8), neve, 0, y + 2.3 * s, 0); n.rotation.y = c.rotation.y; g.add(n); } }
  return g;
}
/** Árvore seca, de galhos tortos. */
function seca(r, s, mat) {
  const g = new THREE.Group(), ramo = (a, dir, len, w, n) => { const b = a.clone().addScaledVector(dir, len); g.add(viga(a, b, w, mat, 5)); if (n) for (let i = 0; i < 2 + (r() > 0.6); i++) ramo(b, dir.clone().add(V((r() - 0.5) * 1.6, r() * 0.5, (r() - 0.5) * 1.6)).normalize(), len * 0.66, w * 0.62, n - 1); };
  ramo(V(0, -1, 0), V((r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4).normalize(), 11 * s, 1.5 * s, 3); return g;
}
function arbusto(r, s, mat) { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const m = rocha((2.6 + r() * 2) * s, r, mat, 0.8); m.position.set((r() - 0.5) * 6 * s, 1.5 * s, (r() - 0.5) * 6 * s); g.add(m); } return g; }
/** Coluna antiga, inteira (com capitel) ou partida. */
function coluna(r, s, mat, inteira) {
  const g = new THREE.Group(), h = (inteira ? 30 : 8 + r() * 14) * s;
  g.add(em(cubo(9 * s, 3 * s, 9 * s, mat), 0, 1.5 * s, 0), em(cil(2.7 * s, 3.2 * s, h, mat, 10), 0, 3 * s + h / 2, 0));
  if (inteira) g.add(em(cubo(8.4 * s, 2.6 * s, 8.4 * s, mat), 0, 4 * s + h, 0));
  else { const t = rocha(2.9 * s, r, mat, 0.5); t.position.y = 3 * s + h; g.add(t); }
  return g;
}
function cabana(s, parede, teto) {
  const g = new THREE.Group(); for (const x of [-5, 5]) for (const z of [-4, 4]) g.add(em(cil(0.7 * s, 0.7 * s, 6 * s, parede, 5), x * s, 2 * s, z * s));
  g.add(em(cubo(13 * s, 7 * s, 10 * s, parede), 0, 8 * s, 0), em(cubo(3 * s, 5 * s, 0.6 * s, liso('#1c140e', 1)), 0, 7.4 * s, 5.1 * s));
  const t = peca(new THREE.ConeGeometry(11.5 * s, 8.5 * s, 4), teto, 0, 15.6 * s, 0); t.rotation.y = PI / 4; t.scale.z = 0.86; g.add(t); return g;
}
function barril(s) { const g = new THREE.Group(); g.add(em(cil(2 * s, 2 * s, 5 * s, liso('#5b4028', 0.9), 10), 0, 2.5 * s, 0)); for (const y of [1.2, 3.8]) g.add(em(cil(2.15 * s, 2.15 * s, 0.6 * s, liso('#2c2a28', 0.5), 10), 0, y * s, 0)); return g; }
const caixote = (s) => em(cubo(4.5 * s, 4.5 * s, 4.5 * s, liso('#6b4c2e', 0.95)), 0, 2.2 * s, 0);
/** Costelas e quilha de um casco apodrecendo, com o tabuado de um lado. */
function carcaca(r, L, mat, tabua) {
  const g = new THREE.Group(), N = 11, meia = (u) => L * 0.2 * Math.pow(sin(PI * min(0.97, max(0.06, u * 0.92 + 0.05))), 0.6);
  g.add(viga(V(-L / 2, 1, 0), V(L / 2, 1, 0), L * 0.018, mat), viga(V(L / 2, 1, 0), V(L * 0.62, L * 0.2, 0), L * 0.017, mat));
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), x = -L / 2 + L * u, w = meia(u), h = L * (0.17 + 0.05 * abs(u - 0.45));
    for (const z of [-1, 1]) { const alto = h * (z > 0 ? 0.35 + r() * 0.5 : 0.8 + r() * 0.3); g.add(viga(V(x, 1, 0), V(x, alto * 0.35, z * w * 0.85), L * 0.012, mat), viga(V(x, alto * 0.35, z * w * 0.85), V(x, alto, z * w), L * 0.011, mat)); }
  }
  for (let k = 0; k < 6; k++) for (let i = 0; i < N - 1; i++) {
    if (r() < 0.22 + k * 0.05) continue;
    const u = i / (N - 1), v = (i + 1) / (N - 1), y = L * (0.05 + k * 0.026), t = 0.72 + k * 0.05, a = V(-L / 2 + L * u, y, -meia(u) * t), b = V(-L / 2 + L * v, y, -meia(v) * t), m = cubo(a.distanceTo(b) * 1.05, L * 0.024, L * 0.01, tabua);
    m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(V(1, 0, 0), b.sub(a).normalize()); g.add(m);
  }
  return g;
}

// ----- terreno -----
/**
 * Relevo da ilha. `perfil(t, a, n, x, z)`: altura do chão (t = 0 no centro, 1 na costa; n = ruído de 0 a 1);
 * `pinta({ h, t, ny, n, x, z })`: cor (ny perto de 1 = chão plano). `recorte`: quanto a costa ondula; `praia`: largura da faixa baixa.
 */
function terreno(R, sem, { perfil, pinta, recorte = 1, praia = 0.14, flat = false, escala = 0.05 }) {
  const r = sorteio(sem), k = [r() * TAU, r() * TAU, r() * TAU], n = ruido(sem % 997), NA = 150, NR = 44;
  const costa = (a) => 1 + recorte * (0.11 * sin(a * 2 + k[2]) + 0.08 * sin(a * 3 + k[0]) + 0.05 * sin(a * 5 + k[1]) + 0.03 * sin(a * 11 + k[2]));
  const altura = (a, t) => {
    const x = cos(a) * R * costa(a) * t, z = sin(a) * R * costa(a) * t;
    if (t >= 1) return 0.8 - (t - 1) * 70;
    const h = perfil(t, a, n(x * escala, z * escala), x, z);
    return praia ? min(h, 0.8 + 3 * suave((1 - t) / praia)) + max(0, h - 3.8) * suave((1 - t - praia) / 0.12) : 0.8 + h * suave((1 - t) / 0.06);
  };
  const pos = [0, altura(0, 0), 0], idx = [];
  for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) { const t = i / NR * 1.15, a = j / NA * TAU, q = R * costa(a) * t; pos.push(cos(a) * q, altura(a, t), sin(a) * q); }
  for (let j = 0; j < NA; j++) idx.push(0, 1 + (j + 1) % NA, 1 + j);
  for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) { const a = 1 + (i - 1) * NA + j, b = 1 + (i - 1) * NA + (j + 1) % NA; idx.push(a, b, a + NA, b, b + NA, a + NA); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, col = [];
  for (let i = 0; i < N.count; i++) { const x = pos[i * 3], h = pos[i * 3 + 1], z = pos[i * 3 + 2], t = i ? (floor((i - 1) / NA) + 1) / NR * 1.15 : 0, c = pinta({ h, t, ny: N.getY(i), n: n(x * escala * 1.7 + 40, z * escala * 1.7), x, z }); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const root = new THREE.Group(); root.add(peca(g, chao(flat)));
  /** Um ponto do chão: ângulo e distância (0 a 1). */
  const ponto = (a, t) => { const q = R * costa(a) * t; return V(cos(a) * q, altura(a, t), sin(a) * q); };
  const poe = (m, a, t, afunda = 0) => { const p = ponto(a, t); m.position.set(p.x, p.y - afunda, p.z); root.add(m); return m; };
  return { root, r, R, ponto, poe, costa, sem };
}
/** Água rasa em volta e a linha de espuma na costa. */
function beira(T, rasa, op = 0.6, espuma = 0.5) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), q = cor(rasa), rgb = [q.r, q.g, q.b].map((v) => Math.round(Math.pow(v, 1 / 2.2) * 255)).join();
  const d = g.createRadialGradient(128, 128, 70, 128, 128, 128); d.addColorStop(0, `rgba(${rgb},${op})`); d.addColorStop(0.6, `rgba(${rgb},${op * 0.55})`); d.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = d; g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(T.R * 1.42, 64), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); m.rotation.x = -PI / 2; m.position.y = 0.1; m.renderOrder = -1; T.root.add(m);
  for (const [f, w, o] of [[1.03, 1.5, espuma], [1.09, 0.8, espuma * 0.45]]) {
    const pts = []; for (let i = 0; i < 90; i++) { const a = i / 90 * TAU, s = T.R * T.costa(a) * f * (1 + 0.008 * sin(a * 17 + T.sem)); pts.push(V(cos(a) * s, 0.4, sin(a) * s)); }
    const e = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 180, w, 4, true), new THREE.MeshBasicMaterial({ color: '#d6d6cc', transparent: true, opacity: o })); e.scale.y = 0.2; T.root.add(e);
  }
}
/** Espalha `n` peças entre duas distâncias do centro. */
function espalha(T, n, t0, t1, faz, afunda = 0) { for (let i = 0; i < n; i++) { const a = T.r() * TAU, t = t0 + (t1 - t0) * Math.sqrt(T.r()); T.poe(faz(i), a, t, afunda); } }
/** Pedras saindo da água em volta da costa. */
const recife = (T, n, mat, s0 = 3, s1 = 6, f0 = 1, f1 = 1.22) => { for (let i = 0; i < n; i++) { const a = T.r() * TAU, q = T.R * T.costa(a) * (f0 + T.r() * (f1 - f0)), m = rocha(s0 + T.r() * (s1 - s0), T.r, mat, 0.8); m.position.set(cos(a) * q, 0.5, sin(a) * q); T.root.add(m); } };

// ----- as ilhas de cada mar -----
const TINTA = Object.fromEntries(Object.entries({
  areia: '#b5a383', molhada: '#76674e', grama: '#5f6b40', mata: '#38462c', pedra: '#6d695f', limo: '#535c42', breu: '#33353a', neve: '#ccd3d6', gelo: '#a9c2cc', fundo: '#6f98a8',
  basalto: '#2e2926', cinza: '#57504a', lava: '#ff7a2a', duna: '#bd9a63', duna2: '#94733f', roxo: '#474154', roxo2: '#2c2836', abissal: '#37434c', abissal2: '#1f292f', alga: '#4d5a2f',
}).map(([k, v]) => [k, cor(v)]));
const P = TINTA;
/** Grama no plano, pedra no íngreme, areia embaixo. */
const verdejante = (grama, mata, pedra, areia = P.areia) => ({ h, ny, n }) => (h < 1.4 ? P.molhada : h < 4.4 ? areia : ny < 0.72 ? mistura(pedra, P.breu, n * 0.5) : mistura(grama, mata, n * 1.5 - 0.2));
const lampiao = (c) => luz(c, 2.6);

export const ILHAS = {
  /** Mar das Brumas: rochedos com limo, faróis em ruína e árvores secas. */
  brumas(R, sem, v) {
    const alto = R * 0.4, T = terreno(R, sem, { praia: 0.05, flat: true, perfil: (t, a, n) => alto * Math.pow(1 - t, 0.55) * (0.35 + n * 1.1) + 4, pinta: ({ h, ny, n }) => (h < 2 ? cor('#4a463c') : ny < 0.75 ? mistura(P.pedra, P.breu, n) : mistura(P.limo, cor('#6f7560'), n)) });
    const pedra = liso('#a59d88', 0.95), escura = lasca('#4d4b46');
    if (v === 1 || R > 100) { // farol partido, com a lanterna ainda acesa
      const f = new THREE.Group(), s = R / 66, h = 46 * s;
      f.add(em(cil(8 * s, 11 * s, h, pedra, 16), 0, h / 2, 0), em(cil(11.5 * s, 12.5 * s, 5 * s, lasca('#5c5850'), 12), 0, 2 * s, 0));
      for (const y of [0.3, 0.62]) f.add(em(cil((10.3 - y * 3) * s, (10.6 - y * 3) * s, 6 * s, liso('#6e3a30', 0.95), 16), 0, h * y, 0));
      for (let i = 0; i < 7; i++) f.add(em(cubo(4 * s, (3 + T.r() * 9) * s, 3 * s, pedra), cos(i * 0.62) * 6.5 * s, h + 2 * s, sin(i * 0.62) * 6.5 * s, -i * 0.62));
      f.add(em(cil(2.4 * s, 2.4 * s, 5 * s, lampiao('#ffd27a'), 8), 0, h + 3 * s, 0), em(cubo(4 * s, 7 * s, 1 * s, liso('#1b1713', 1)), 0, 5 * s, 11.2 * s)); f.rotation.z = -0.05; T.poe(f, 1.1, 0.16, 3);
    }
    if (v === 2) { const s = R / 80, arco = new THREE.Group(); for (const x of [-9, 9]) arco.add(em(cubo(6 * s, 28 * s, 7 * s, pedra), x * s, 14 * s, 0)); arco.add(em(cubo(27 * s, 5 * s, 8 * s, pedra), 0, 29 * s, 0)); arco.rotation.y = 0.35; T.poe(arco, 0.9, 0.3, 4); }
    if (v === 3) espalha(T, 3, 0.05, 0.45, () => agulha(R * 0.13, R * (0.4 + T.r() * 0.35), T.r, escura), 3);
    espalha(T, Math.round(R / 20), 0.3, 0.8, () => seca(T.r, 0.7 + T.r() * 0.4, liso('#4a4138', 1)));
    espalha(T, Math.round(R / 9), 0.3, 0.95, () => arbusto(T.r, 0.7, lasca('#4c5638'))); espalha(T, 6, 0.5, 0.9, () => cubo(4 + T.r() * 4, 4, 4, pedra));
    recife(T, Math.round(R / 7), escura); beira(T, '#6c7c78', 0.5, 0.42); return T.root;
  },
  /** Mar das Correntes: bancos de areia compridos, coqueiros, coral e pescadores. */
  correntes(R, sem, v) {
    const T = terreno(R, sem, { recorte: 1.5, praia: 0.32, perfil: (t, a, n) => R * 0.17 * (1 - t * t) * (0.5 + n) + 4, pinta: verdejante(P.grama, P.mata, P.pedra) });
    const tronco = liso('#5b4a35', 0.95), folha = [dupla('#4d6034'), dupla('#5b6a37'), dupla('#435630')];
    espalha(T, Math.round(R / 5.5), 0.12, 0.72, (i) => palmeira(T.r, 0.75 + T.r() * 0.45, tronco, folha[i % 3])); espalha(T, Math.round(R / 5), 0.05, 0.66, () => arbusto(T.r, 1, lasca('#46552f')));
    if (R > 70) { const a = 0.8 + v; for (let i = 0; i < (R > 100 ? 3 : 1); i++) { const c = cabana(0.95, liso('#7a6040', 0.95), lasca('#8a7446')); T.poe(c, a + i * 0.33, 0.68); c.rotation.y = 0.3 * i - 0.2; }
      const p = T.ponto(a, 0.93); for (let i = 0; i < 6; i++) { const d = R * 0.06 * i; T.root.add(em(cubo(R * 0.065, 1, 6, liso('#6d5638', 1)), p.x + cos(a) * d, 4, p.z + sin(a) * d, -a)); if (i % 2) for (const s of [-1, 1]) T.root.add(em(cil(0.6, 0.6, 7, tronco, 5), p.x + cos(a) * d - sin(a) * 3 * s, 2.5, p.z + sin(a) * d + cos(a) * 3 * s)); } }
    if (v === 2) { const c = carcaca(T.r, R * 0.42, liso('#4a3827', 1), liso('#6a5236', 1)); T.poe(c, 2.3, 0.82, 1); c.rotation.set(0.35, 0.6, 0); }
    const coral = ['#8c5650', '#94714c', '#75566e', '#8b8450'].map((c) => lasca(c));
    for (let i = 0; i < R / 5; i++) { const a = T.r() * TAU, q = R * T.costa(a) * (1.08 + T.r() * 0.2), m = rocha(2 + T.r() * 3.2, T.r, coral[i % 4], 0.4); m.position.set(cos(a) * q, 0, sin(a) * q); T.root.add(m); }
    recife(T, 5, lasca('#66625a'), 2.5, 5, 0.95, 1.08); beira(T, '#7fa595', 0.75); return T.root;
  },
  /** Mar da Tormenta: agulhas de rocha negra, neve nas pontas e mar batendo. */
  tormenta(R, sem, v) {
    const T = terreno(R, sem, { recorte: 1.3, praia: 0, flat: true, escala: 0.065, perfil: (t, a, n) => R * 0.42 * Math.pow(1 - t, 0.6) * (0.25 + n * 1.3) + 5, pinta: ({ h, ny, n }) => (h > 13 && ny > 0.62 + n * 0.12 ? mistura(P.neve, P.cinza, n * 0.4) : mistura(P.breu, cor('#50545a'), n)) });
    const negra = lasca('#3b3e44'), neve = lasca('#c4ccd0');
    const N = R > 100 ? 7 : R > 70 ? 5 : 3;
    for (let i = 0; i < N; i++) { const a = i / N * TAU + T.r(), t = i ? 0.25 + T.r() * 0.4 : 0.05, h = R * (0.45 + T.r() * 0.4) * (v === 2 && !i ? 1.35 : 1), w = R * (0.13 + T.r() * 0.07), g = new THREE.Group(), s1 = sem + i * 77; g.add(agulha(w, h, sorteio(s1), negra)); const p = agulha(w * 0.52, h * 0.46, sorteio(s1), neve); p.position.y = h * 0.57; g.add(p); T.poe(g, a, t, 5); }
    if (v === 1) { const s = R / 88, g = new THREE.Group(); for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) g.add(viga(V(x * s, 0, z * s), V(x * 0.5 * s, 34 * s, z * 0.5 * s), 0.9 * s, liso('#4a3a2a', 1))); for (const y of [12, 24]) g.add(em(cubo(9 * s, 1.2 * s, 9 * s, liso('#4a3a2a', 1)), 0, y * s, 0)); g.add(em(cubo(8 * s, 1.4 * s, 8 * s, liso('#5b4732', 1)), 0, 34 * s, 0), em(cil(2 * s, 2 * s, 4 * s, lampiao('#ffb45a'), 8), 0, 37 * s, 0), em(peca(new THREE.ConeGeometry(4.4 * s, 4 * s, 6), liso('#2b2b2e', 0.6)), 0, 41 * s, 0)); T.poe(g, 1.25, 0.62, 2); }
    espalha(T, Math.round(R / 13), 0.4, 0.85, () => pinheiro(T.r, 0.6 + T.r() * 0.35, lasca('#2f3d33'), neve), 1);
    recife(T, Math.round(R / 5), negra, 3, 8, 0.98, 1.25); beira(T, '#8a979c', 0.55, 0.72); return T.root;
  },
  /** Mar do Sargaço: atóis baixos com lagoa, mangue e algas em volta. */
  sargaco(R, sem, v) {
    const anel = v === 3 ? 0.35 : 0.55, T = terreno(R, sem, { recorte: 1.1, praia: 0.12, perfil: (t, a, n) => 7 * Math.exp(-Math.pow((t - 0.72) / 0.17, 2)) * (0.6 + n) + (t < anel ? -4 + n * 3 : 1.5), pinta: ({ h, ny, n, t }) => (t < anel && h < 1.2 ? mistura(cor('#54705a'), cor('#3e5a48'), n) : h < 1.6 ? P.molhada : h < 3.4 ? mistura(P.areia, P.alga, 0.25) : mistura(P.grama, P.alga, n)) });
    const lagoa = new THREE.Mesh(new THREE.CircleGeometry(R * 0.6, 40), new THREE.MeshStandardMaterial({ color: '#55706a', transparent: true, opacity: 0.66, roughness: 0.25 })); lagoa.rotation.x = -PI / 2; lagoa.position.y = 1.5; T.root.add(lagoa);
    const tronco = liso('#55462f', 0.95), folha = [dupla('#56662f'), dupla('#68713a')];
    espalha(T, Math.round(R / 6), 0.62, 0.84, (i) => palmeira(T.r, 0.65 + T.r() * 0.4, tronco, folha[i % 2])); espalha(T, Math.round(R / 3.2), 0.6, 0.86, () => arbusto(T.r, 0.95, lasca('#48552b')));
    for (let i = 0; i < R / 9; i++) { const g = new THREE.Group(), a = T.r() * TAU; for (let j = 0; j < 5; j++) g.add(viga(V(cos(j * 1.26) * 4, -1, sin(j * 1.26) * 4), V(0, 7, 0), 0.5, tronco, 4)); const c = arbusto(T.r, 1.2, lasca('#3f4c28')); c.position.y = 7; g.add(c); T.poe(g, a, 0.96); }
    if (v === 1 && R > 70) { const c = cabana(0.95, liso('#75603f', 0.95), lasca('#7c7a45')); T.poe(c, 1.2, 0.72, 1); c.rotation.y = 0.3; }
    if (v === 2) for (let i = 0; i < 3; i++) T.poe(barril(1.1), 0.9 + i * 0.12, 0.88);
    const alga = [dupla('#5c6630'), dupla('#75702f'), dupla('#47552b')];
    for (let i = 0; i < R / 2; i++) { const a = T.r() * TAU, q = R * T.costa(a) * (1.05 + T.r() * 0.32), m = peca(new THREE.CircleGeometry(2 + T.r() * 4.5, 7), alga[i % 3], cos(a) * q, 0.5 + T.r() * 0.3, sin(a) * q); m.rotation.set(-PI / 2, 0, T.r() * 3); m.scale.y = 0.6; m.castShadow = false; T.root.add(m); }
    beira(T, '#7a9270', 0.65, 0.35); return T.root;
  },
  /** Mar do Degelo: geleiras partidas, icebergs e placas soltas. */
  degelo(R, sem, v) {
    const T = terreno(R, sem, { recorte: 1.4, praia: 0, flat: true, escala: v === 2 ? 0.03 : 0.045, perfil: (t, a, n) => { const h = R * 0.4 * Math.pow(1 - t, 0.4) * (0.3 + n); return (v === 3 ? floor(h / 8) * 8 : h) + 9; }, pinta: ({ h, ny, n }) => (h < 2.5 ? P.fundo : ny > 0.8 ? mistura(P.neve, P.gelo, n * 0.7) : mistura(P.gelo, P.fundo, 0.25 + n * 0.8)) });
    const gelo = lasca('#a5c1cc', 0.35), azul = lasca('#7ba3b4', 0.3), branco = lasca('#ccd6da', 0.6), N = R > 100 ? 6 : R > 70 ? 4 : 2;
    for (let i = 0; i < N; i++) T.poe(agulha(R * (0.12 + T.r() * 0.1), R * (0.4 + T.r() * 0.45), T.r, i % 2 ? azul : gelo, 5), i / N * TAU + T.r(), i ? 0.2 + T.r() * 0.45 : 0.05, 6);
    espalha(T, Math.round(R / 7), 0.2, 0.9, () => rocha(2.5 + T.r() * 4, T.r, branco, 0.6));
    if (v === 1) { const c = carcaca(T.r, R * 0.5, liso('#3d3026', 1), liso('#5a4836', 1)); T.poe(c, 1.35, 0.72, 4); c.rotation.set(0.25, 0.4, 0.12); }
    if (v === 2) espalha(T, 4, 0.5, 0.8, () => pinheiro(T.r, 0.6, lasca('#38483f'), branco), 1);
    for (let i = 0; i < R / 5; i++) { const a = T.r() * TAU, q = R * T.costa(a) * (1.06 + T.r() * 0.32), m = peca(new THREE.CylinderGeometry(1, 1.12, 2.4, 5 + floor(T.r() * 3)), branco, cos(a) * q, 0.9, sin(a) * q), s = 3 + T.r() * 8; m.scale.set(s, 1, s * (0.6 + T.r() * 0.5)); m.rotation.y = T.r() * 3; T.root.add(m); }
    beira(T, '#94b6c0', 0.7, 0.55); return T.root;
  },
  /** Mar das Cinzas: vulcões de basalto com lava viva e colunas de seis lados na costa. */
  cinzas: (R, sem, v) => vulcao(R, sem, { alto: R * (v === 2 ? 0.42 : 0.56), boca: v === 3 ? 0.24 : 0.17, rios: v === 2 ? 5 : 3, colunas: true }),
  /** Fenda Vulcânica: cones íngremes, rachados de brasa, com lascas de obsidiana. */
  fenda: (R, sem, v) => vulcao(R, sem, { alto: R * (v === 1 ? 0.85 : 0.7), boca: 0.14, rios: 7, obsidiana: true }),
  /** Mar das Miragens: dunas, oásis e ruínas de arenito. */
  miragens(R, sem, v) {
    const oasis = v === 1, T = terreno(R, sem, { recorte: 1.2, praia: 0.1, perfil: (t, a, n, x, z) => { const crista = abs(sin(x * 0.035 + z * 0.06 + n * 2.6)); let h = R * 0.2 * (1 - t * t) * (0.35 + Math.pow(1 - crista, 1.5) * 1.1) + 5; if (oasis) h = mistN(3, h, suave((t - 0.22) / 0.2)); return h; }, pinta: ({ h, n, ny, t }) => (h < 1.4 ? cor('#80683f') : oasis && t < 0.4 && ny > 0.8 ? mistura(P.grama, P.duna, t * 2) : mistura(P.duna, P.duna2, (1 - ny) * 3 + n * 0.35)) });
    const arenito = liso('#a3834f', 0.95), claro = liso('#b59865', 0.95), s = R / 88;
    if (oasis) {
      const agua = new THREE.Mesh(new THREE.CircleGeometry(R * 0.24, 32), new THREE.MeshStandardMaterial({ color: '#4f8a86', roughness: 0.15 })); agua.rotation.x = -PI / 2; agua.position.y = 4.6; agua.scale.y = 0.8; T.root.add(agua);
      espalha(T, Math.round(R / 7), 0.28, 0.46, () => palmeira(T.r, 0.8 + T.r() * 0.4, liso('#6b5334', 0.95), dupla('#5d6b38')));
      for (const [i, c] of ['#8a3b2e', '#c0a46a'].entries()) { const t = peca(new THREE.ConeGeometry(8 * s, 11 * s, 6), lasca(c), 0, 5 * s, 0), g = new THREE.Group(); g.add(t); T.poe(g, 1 + i * 0.5, 0.6); }
    } else if (v === 2) {
      const g = new THREE.Group(), s = R / 68; g.add(em(cubo(34 * s, 15 * s, 26 * s, arenito), 0, 7 * s, 0), em(cubo(37 * s, 2 * s, 29 * s, claro), 0, 15 * s, 0));
      const d = peca(new THREE.SphereGeometry(10 * s, 20, 12, 0, TAU, 0, PI / 2), liso('#4f7d78', 0.6), 0, 16 * s, 0); d.scale.y = 1.15; g.add(d, em(cil(0.4 * s, 0.4 * s, 6 * s, liso('#c9a04a', 0.4), 6), 0, 30 * s, 0));
      for (const x of [-1, 1]) g.add(em(cil(2.4 * s, 3 * s, 32 * s, claro, 10), x * 16 * s, 16 * s, 11 * s), em(peca(new THREE.ConeGeometry(3.4 * s, 6 * s, 10), liso('#4f7d78', 0.6)), x * 16 * s, 35 * s, 11 * s)); g.add(em(cubo(6 * s, 9 * s, 1 * s, liso('#2b1f12', 1)), 0, 5 * s, 13.2 * s)); g.rotation.y = 0.25; T.poe(g, 1.4, 0.18, 3);
    } else { // obeliscos e colunas meio cobertos de areia
      for (const [a, t, h] of [[1, 0.15, 40], [2.6, 0.35, 28]]) { const g = new THREE.Group(); g.add(em(peca(new THREE.CylinderGeometry(2.2 * s, 4.4 * s, h * s, 4), claro), 0, h * s / 2, 0, PI / 4), em(peca(new THREE.ConeGeometry(3 * s, 4 * s, 4), liso('#c9a04a', 0.4)), 0, (h + 2) * s, 0, PI / 4)); g.rotation.z = (T.r() - 0.5) * 0.16; T.poe(g, a, t, 2); }
      for (let i = 0; i < 5; i++) T.poe(coluna(T.r, 0.8 * s, arenito, i < 2), 0.4 + i * 0.38, 0.55, 3);
    }
    espalha(T, Math.round(R / 12), 0.5, 0.9, () => rocha(2 + T.r() * 3, T.r, lasca('#8a6d42'))); recife(T, 7, lasca('#7d643f')); beira(T, '#a09a70', 0.6, 0.45); return T.root;
  },
  /** Mar do Eclipse: terraços, colunas e pirâmides de um império afundado. */
  eclipse(R, sem, v) {
    const T = terreno(R, sem, { recorte: 0.8, praia: 0.06, flat: true, perfil: (t, a, n) => 7 + floor(max(0, 1 - t * 1.25) * 3.2 + n * 0.8) * R * 0.045, pinta: ({ h, ny, n }) => (h < 2 ? P.roxo2 : ny < 0.7 ? mistura(P.roxo2, P.roxo, n) : mistura(P.roxo, cor('#6d6a68'), n)) });
    const pedra = liso('#8d8599', 0.92), escura = liso('#625b70', 0.95), brilho = luz('#a78be0', 2.2), s = R / 74;
    if (v === 1 || R > 100 && v === 3) { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(em(cubo((44 - i * 8.4) * s, 7 * s, (44 - i * 8.4) * s, i % 2 ? pedra : escura), 0, (3 + i * 7) * s, 0)); g.add(em(cubo(7 * s, 36 * s, 4 * s, pedra), 0, 13 * s, 14 * s)); g.children.at(-1).rotation.x = -0.62; g.add(em(peca(new THREE.OctahedronGeometry(4 * s), brilho), 0, 42 * s, 0)); g.rotation.y = 0.35; T.poe(g, 0, 0, 4); }
    if (v === 2) { const g = new THREE.Group(), N = 9; for (let i = 0; i < N; i++) { const a = i / N * TAU, c = coluna(T.r, 0.95 * s, pedra, i % 3 !== 1); c.position.set(cos(a) * 25 * s, 0, sin(a) * 25 * s); g.add(c); } const lua = peca(new THREE.TorusGeometry(9 * s, 1.7 * s, 8, 28, 4.6), brilho, 0, 16 * s, 0); lua.rotation.set(0, 0.3, 0.9); g.add(lua, em(cil(12 * s, 13 * s, 4 * s, escura, 16), 0, 2 * s, 0)); T.poe(g, 0, 0, 3); }
    if (v === 3 && R <= 100) { const g = new THREE.Group(); for (const x of [-10, 10]) g.add(em(cubo(7 * s, 34 * s, 8 * s, pedra), x * s, 17 * s, 0), em(cubo(1.4 * s, 18 * s, 0.6 * s, brilho), x * s, 17 * s, 4.2 * s)); g.add(em(cubo(32 * s, 6 * s, 10 * s, escura), 0, 36 * s, 0)); g.rotation.y = 0.3; T.poe(g, 1, 0.1, 3); }
    for (let i = 0; i < R / 11; i++) T.poe(coluna(T.r, 0.75 * s, i % 2 ? pedra : escura, T.r() > 0.6), i * 1.1 + T.r() * 0.4, 0.72, 2); espalha(T, 6, 0.4, 0.9, () => cubo(5 * s, 4 * s, 4 * s, pedra)); espalha(T, 4, 0.5, 0.9, () => seca(T.r, 0.6, liso('#2f2a38', 1)));
    recife(T, 8, lasca('#3e3a49')); beira(T, '#6d6880', 0.55, 0.4); return T.root;
  },
  /** Baía do Motim: covil pirata, com paliçada, vigia e lanternas. */
  motim(R, sem, v) {
    const T = terreno(R, sem, { recorte: 1.2, praia: 0.16, perfil: (t, a, n) => R * 0.32 * Math.pow(1 - t, 0.8) * (0.4 + n) + 5, pinta: verdejante(cor('#5a5f3a'), cor('#3a3f28'), cor('#67604f'), cor('#9a8863')) });
    const pau = liso('#4b3825', 1), tabua = liso('#64492e', 1), s = max(0.72, R / 100), a0 = 0.35, a1 = 2.5;
    for (let i = 0; i < R / 3.2; i++) { const a = a0 + (a1 - a0) * i / (R / 3.2), p = T.ponto(a, 0.74), h = (11 + T.r() * 4) * s; if (abs(a - 1.5) < 0.16) continue; T.root.add(em(cil(1.3 * s, 1.5 * s, h, pau, 6), p.x, p.y + h / 2 - 1, p.z), em(peca(new THREE.ConeGeometry(1.4 * s, 3.4 * s, 6), pau), p.x, p.y + h, p.z)); }
    for (const a of [1.32, 1.68]) { const p = T.ponto(a, 0.76); T.root.add(em(cil(0.5 * s, 0.5 * s, 16 * s, pau, 5), p.x, p.y + 7 * s, p.z), em(peca(new THREE.SphereGeometry(2 * s, 8, 6), lampiao('#ffb04a')), p.x, p.y + 16 * s, p.z)); }
    const g = new THREE.Group(); for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) g.add(viga(V(x * s, 0, z * s), V(x * 0.7 * s, 30 * s, z * 0.7 * s), 1 * s, pau)); g.add(em(cubo(12 * s, 1.5 * s, 12 * s, tabua), 0, 30 * s, 0), em(cubo(12 * s, 4 * s, 0.8 * s, tabua), 0, 33 * s, 6 * s), em(cubo(0.8 * s, 4 * s, 12 * s, tabua), 6 * s, 33 * s, 0), em(cil(0.6 * s, 0.6 * s, 26 * s, pau, 5), 0, 43 * s, 0));
    const pano = new THREE.PlaneGeometry(17 * s, 10 * s, 8, 2), pp = pano.attributes.position; for (let i = 0; i < pp.count; i++) pp.setZ(i, sin(pp.getX(i) * 0.4) * 1.4); pano.computeVertexNormals(); g.add(peca(pano, dupla('#1f1a18'), 8.5 * s, 50 * s, 0), peca(new THREE.CircleGeometry(2.4 * s, 12), dupla('#cfc6ae'), 8.5 * s, 50.6 * s, 1.8)); T.poe(g, v === 1 ? 4.6 : 5.4, 0.22, 2);
    for (let i = 0; i < (R > 90 ? 4 : 2); i++) { const c = cabana(0.85 * s, tabua, lasca(i % 2 ? '#5f5036' : '#6d3a2c')); T.poe(c, 0.8 + i * 0.5, 0.45, 1); c.rotation.y = 0.2 * i - 0.3; }
    for (let i = 0; i < 7; i++) T.poe(i % 2 ? barril(1.1 * s) : caixote(s), 1.15 + i * 0.1, 0.86 + (i % 3) * 0.02); espalha(T, Math.round(R / 11), 0.3, 0.8, () => palmeira(T.r, 0.8, liso('#54452f', 0.95), dupla('#4d5a30')));
    recife(T, 9, lasca('#56514a')); beira(T, '#7f8f78', 0.6, 0.45); return T.root;
  },
  /** Coração das Brumas: rochedos com menires de runas acesas. */
  coracao(R, sem, v) {
    const T = terreno(R, sem, { praia: 0.04, flat: true, perfil: (t, a, n) => R * 0.34 * Math.pow(1 - t, 0.6) * (0.3 + n) + 5, pinta: ({ h, ny, n }) => (h < 2 ? cor('#3b3d40') : ny < 0.75 ? mistura(cor('#55565c'), P.breu, n) : mistura(cor('#4f5a50'), cor('#6a6f6c'), n)) });
    const pedra = lasca('#8b8c92'), runa = luz('#7fe0d0', 2.4), s = R / 58, N = v === 1 ? 6 : 4;
    for (let i = 0; i < N; i++) { const a = i / N * TAU + 0.5, g = new THREE.Group(), h = (22 + T.r() * 12) * s; g.add(em(cubo(7.5 * s, h, 4.5 * s, pedra), 0, h / 2, 0)); for (let k = 0; k < 3; k++) { const m = cubo((1.2 + k % 2 * 2) * s, 2.6 * s, 0.5 * s, runa); m.position.set(((k % 2) - 0.5) * 2 * s, h * (0.42 + k * 0.18), 2.4 * s); g.add(m); } T.poe(g, a, v === 1 ? 0.45 : 0.36, 3); g.rotation.set((T.r() - 0.5) * 0.2, (T.r() - 0.5) * 0.9, (T.r() - 0.5) * 0.24); }
    if (v === 1) T.poe(em(cil(8 * s, 10 * s, 6 * s, pedra, 8), 0, 0, 0), 0, 0); else T.poe(agulha(R * 0.2, R * 0.7, T.r, lasca('#4b4c52')), 0.4, 0.06, 4);
    espalha(T, 5, 0.4, 0.85, () => seca(T.r, 0.7, liso('#3c3835', 1))); recife(T, Math.round(R / 6), lasca('#46474c')); beira(T, '#7a8c92', 0.55, 0.42); return T.root;
  },
  /** Cemitério de Naufrágios: bancos de areia com cascos encalhados. */
  naufragios(R, sem, v) {
    const T = terreno(R, sem, { recorte: 1.3, praia: 0.4, perfil: (t, a, n) => 5 + n * 6 * (1 - t), pinta: ({ h, n }) => (h < 1.6 ? cor('#4f4a3a') : mistura(cor('#7e7760'), cor('#565c43'), n * 1.3 - 0.2)) });
    const pau = liso('#54463a', 1), tabua = liso('#7b6a54', 1), c = carcaca(T.r, R * 1.35, pau, tabua); c.rotation.set(v === 1 ? 0.3 : -0.12, v === 1 ? 0.35 : -0.5, 0.06); c.position.set(0, 3, 0); T.root.add(c);
    for (let i = 0; i < (R > 70 ? 2 : 1); i++) { const m = viga(V((i - 0.5) * R * 0.5, 2, 0), V((i - 0.5) * R * 0.5 + R * 0.12, R * (0.8 - i * 0.25), -R * 0.1), R * 0.018, pau); T.root.add(m, viga(V((i - 0.5) * R * 0.5 - R * 0.12, R * (0.5 - i * 0.14), R * 0.1), V((i - 0.5) * R * 0.5 + R * 0.28, R * (0.46 - i * 0.14), -R * 0.24), R * 0.012, pau)); const t = new THREE.PlaneGeometry(R * 0.3, R * 0.24, 6, 5), p = t.attributes.position; for (let k = 0; k < p.count; k++) { p.setZ(k, sin(p.getX(k) * 0.3) * 2); if (p.getY(k) < -R * 0.1) p.setY(k, p.getY(k) + T.r() * R * 0.14); } t.computeVertexNormals(); const q = peca(t, dupla('#8b8570'), (i - 0.5) * R * 0.5 + R * 0.08, R * (0.36 - i * 0.12), 0); q.rotation.y = 0.55; T.root.add(q); }
    for (let i = 0; i < 6; i++) T.poe(i % 2 ? barril(1.2) : caixote(1), T.r() * TAU, 0.72); espalha(T, 6, 0.5, 0.95, () => arbusto(T.r, 0.7, lasca('#525c3a')));
    for (let i = 0; i < 7; i++) { const a = T.r() * TAU, q = R * T.costa(a) * (1.05 + T.r() * 0.22), m = cubo(9 + T.r() * 9, 1, 2.2, tabua); m.position.set(cos(a) * q, 0.7, sin(a) * q); m.rotation.y = T.r() * 3; T.root.add(m); }
    beira(T, '#76877a', 0.6, 0.4); return T.root;
  },
  /** Garganta Abissal: paredões escuros com ossada e corais que brilham. */
  abismo(R, sem, v) {
    const T = terreno(R, sem, { recorte: 1.2, praia: 0, flat: true, perfil: (t, a, n) => R * 0.14 + floor((1 - t) * 3 + n * 1.6) * R * 0.13, pinta: ({ h, ny, n }) => (h < 3 ? P.abissal2 : ny < 0.7 ? mistura(P.abissal2, P.abissal, n) : mistura(P.abissal, cor('#51605f'), n)) });
    const osso = liso('#a9a58f', 0.8), brilho = [luz('#58c8e0', 2.2), luz('#8a7ae8', 2.2)];
    for (let i = 0; i < 3; i++) T.poe(agulha(R * 0.16, R * (0.5 + T.r() * 0.35), T.r, lasca('#2f3b43')), i * 2.1 + v, 0.35, 4);
    const base = R * 0.42; for (let i = 0; i < 6; i++) { const x = (i - 2.5) * R * 0.13, h = R * (0.42 - abs(i - 2.5) * 0.05); for (const z of [-1, 1]) T.root.add(curvo([V(x, base, z * R * 0.03 + R * 0.2), V(x, base + h * 0.7, z * R * 0.2 + R * 0.2), V(x + 2, base + h, z * R * 0.12 + R * 0.2), V(x + 3, base + h * 0.96, z * R * 0.04 + R * 0.2)], R * 0.022, R * 0.008, osso)); } T.root.add(viga(V(-R * 0.45, base + 1, R * 0.2), V(R * 0.45, base + 1, R * 0.2), R * 0.03, osso));
    for (let i = 0; i < R / 5; i++) { const g = new THREE.Group(); for (let j = 0; j < 4; j++) g.add(viga(V(0, 0, 0), V((T.r() - 0.5) * 8, 4 + T.r() * 6, (T.r() - 0.5) * 8), 0.7, brilho[i % 2], 5)); T.poe(g, T.r() * TAU, 0.3 + T.r() * 0.66); }
    recife(T, 10, lasca('#2a353c')); beira(T, '#4d6a78', 0.55, 0.4); return T.root;
  },
};
const mistN = (a, b, t) => a + (b - a) * t;
function vulcao(R, sem, { alto, boca, rios, colunas, obsidiana }) {
  const r = sorteio(sem + 5), veio = Array.from({ length: rios }, (_, i) => i / rios * TAU + r() * 0.8 + 0.6);
  const dist = (a, t) => min(...veio.map((q, i) => { let d = a - (q + 0.28 * sin(t * 7 + i * 2)); d = abs(((d + PI) % TAU + TAU) % TAU - PI); return d * t; }));
  const T = terreno(R, sem, { recorte: 1.1, praia: 0, flat: true, escala: 0.07, perfil: (t, a, n) => { const cone = alto * Math.pow(1 - t, 1.25) / Math.pow(1 - boca, 1.25), d = dist(a, t); return (t < boca ? alto * (0.72 + 0.28 * Math.pow(t / boca, 2)) : cone * (0.86 + n * 0.28)) + 5 - (t > boca && d < 0.045 ? 2 : 0); },
    pinta: ({ h, t, n, x, z }) => { const a = Math.atan2(z, x), d = dist((a + TAU) % TAU, t); if (t < boca * 0.92 || (t > boca * 0.8 && t < 0.99 && d < 0.02 + 0.014 * n)) return mistura(P.lava, cor('#8c2410'), n * 0.7 + t * 0.55); return h < 2 ? cor('#1f1b19') : mistura(P.basalto, P.cinza, n * 0.9 + (d < 0.08 ? -0.4 : 0)); } });
  // brilho da lava: o mesmo desenho por cima, só onde é brasa
  const m = T.root.children[0], cores = m.geometry.attributes.color, em1 = new Float32Array(cores.count * 3); for (let i = 0; i < cores.count; i++) if (cores.getX(i) > 0.4 && cores.getZ(i) < 0.1) { em1[i * 3] = cores.getX(i); em1[i * 3 + 1] = cores.getY(i) * 0.9; em1[i * 3 + 2] = cores.getZ(i); }
  const g = m.geometry.clone(); g.setAttribute('color', new THREE.BufferAttribute(em1, 3)); const b = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.75, depthWrite: false, clippingPlanes: ACIMA, polygonOffset: true, polygonOffsetFactor: -1 })); T.root.add(b);
  const negra = lasca('#2b2725');
  if (colunas) for (let k = 0; k < 3; k++) { const a0 = 0.6 + k * 2.1 + r(); for (let i = 0; i < R / 5; i++) { const a = a0 + (r() - 0.5) * 0.55, t = 0.84 + r() * 0.2, p = T.ponto(a, min(0.98, t)), h = 6 + r() * R * 0.16, c = cil(3.4, 3.4, h, lasca('#3a3532'), 6); c.position.set(p.x, p.y + h / 2 - 4, p.z); T.root.add(c); } }
  if (obsidiana) espalha(T, Math.round(R / 8), 0.55, 0.95, () => agulha(3 + r() * 3, 12 + r() * 14, r, lasca('#1b181c', 0.2), 5), 2);
  espalha(T, Math.round(R / 7), 0.5, 0.95, () => rocha(2 + r() * 4, r, negra)); if (colunas) espalha(T, 4, 0.6, 0.85, () => seca(r, 0.6, liso('#1e1a18', 1)));
  recife(T, Math.round(R / 7), negra); beira(T, '#7a5a48', 0.5, 0.35); return T.root;
}

// ----- torres das ilhas de clã -----
// Medidas no tamanho 1 (base de ~90 de diâmetro). `pano`: material que recebe a cor do clã.
const PEDRA = { 1: ['#7d776a', '#676155'], 2: ['#8a8475', '#6e6859'], 3: ['#918b7c', '#736d60'], 4: ['#96907f', '#77705f'], 5: ['#a29b88', '#7c7564'] };
/** Alvenaria: fiadas de blocos marcadas na textura. */
const alv = new Map();
function alvenaria(c, u = 4, v = 3) {
  const k = c + u + v; if (alv.has(k)) return alv.get(k);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'), r = sorteio(77); g.fillStyle = c; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 6; x++) { const px = x * 48 + (y % 2) * 24, f = r(); g.fillStyle = f < 0.5 ? `rgba(20,16,10,${f * 0.36})` : `rgba(255,248,225,${(f - 0.5) * 0.26})`; g.fillRect(px + 1, y * 32 + 1, 46, 30); g.strokeStyle = 'rgba(20,15,10,0.6)'; g.lineWidth = 2.4; g.strokeRect(px, y * 32, 48, 32); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(u, v); t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.93, clippingPlanes: ACIMA }); alv.set(k, m); return m;
}
const FERRO = () => { const m = liso('#26262a', 0.42).clone(); m.metalness = 0.55; return m; }, OURO = () => { const m = liso('#c89a3c', 0.32).clone(); m.metalness = 0.55; return m; };
const LAJE = () => alvenaria('#857e6e', 1, 1);
/** Torre redonda com ameias. `faixa`: material das cintas (ferro ou ouro). */
function torre(raio, h, mat, topo, faixa, dentes = 9) {
  const g = new THREE.Group(); g.add(em(cil(raio, raio * 1.14, h, mat, 22), 0, h / 2, 0), em(cil(raio * 1.16, raio * 1.04, h * 0.09 + 1.5, [topo, LAJE(), LAJE()], 22), 0, h, 0));
  for (let i = 0; i < dentes; i++) { const a = i / dentes * TAU; g.add(em(cubo(raio * 0.34, 4.2, raio * 0.42, topo), cos(a) * raio * 1.02, h + 4, sin(a) * raio * 1.02, -a)); }
  if (faixa) for (const y of [0.24, 0.74]) g.add(em(cil(raio * (1.17 - y * 0.12), raio * (1.18 - y * 0.12), 1.7, faixa, 22), 0, h * y, 0));
  return g;
}
/** Canhão de muralha, apontado para +X. */
function canhao(s, ferro, base) { const g = new THREE.Group(), c = cil(1.5 * s, 2.1 * s, 12 * s, ferro, 10); c.rotation.z = -PI / 2; c.position.set(5 * s, 0, 0); const b = cil(2.2 * s, 2.2 * s, 1.4 * s, ferro, 10); b.rotation.z = -PI / 2; b.position.set(10.6 * s, 0, 0); g.add(c, b); if (base) g.add(em(cubo(7 * s, 2.4 * s, 4.4 * s, base), 0, -1.8 * s, 0)); return g; }
const seteira = (m, x, y, z, ry) => em(cubo(0.8, 5, 2, m), x, y, z, ry);
/** Bandeira do clã tremulando (cor pintada no jogo) e o mastro. */
function bandeira(x, y, z, s, f, pano, topo) {
  const g = new THREE.Group(), w = 23 * s, h = 14 * s; g.add(em(cil(0.7 * s, 0.9 * s, 27 * s, liso('#3b2a1c', 0.9), 6), 0, 13 * s, 0), em(peca(new THREE.SphereGeometry(1.5 * s, 8, 6), topo), 0, 27 * s, 0));
  const p = new THREE.PlaneGeometry(w, h, 12, 4), q = p.attributes.position; for (let i = 0; i < q.count; i++) { const u = q.getX(i) / w + 0.5; q.setXYZ(i, u * w, q.getY(i) - u * u * 1.6 * s, sin(u * 6.5 - f * TAU) * 2.6 * s * u); } p.computeVertexNormals();
  const m = peca(p, pano, 0.6 * s, 18.6 * s, 0); m.rotation.y = -0.25; g.add(m); g.position.set(x, y, z); return g;
}
/** Estandarte comprido pendurado na parede (cor do clã). */
const estandarte = (w, h, pano) => { const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, -h); s.lineTo(0, -h * 0.82); s.lineTo(-w / 2, -h); g.add(peca(new THREE.ShapeGeometry(s), pano)); const b = cil(0.5, 0.5, w + 2, liso('#3b2a1c', 0.9), 6); b.rotation.z = PI / 2; g.add(b); return g; };

/** Torre de uma ilha de clã: `tipo` 'vigia', 'defensiva', 'ofensiva' ou 'bastiao'; `nv` de 1 a 5; `f`: fase da bandeira. */
export function forte(tipo, nv, f, pano) {
  const root = new THREE.Group(), r = sorteio(40 + tipo.length), [c1, c2] = PEDRA[nv], muro = alvenaria(c1), muroB = alvenaria(c1, 7, 1), topo = alvenaria(c2, 6, 1), laje = alvenaria(c2, 1.5, 1.5), rch = lasca('#5b564c'), pau = liso('#533c27', 0.95), ferro = FERRO(), nobre = nv >= 5 ? OURO() : ferro, preto = liso('#15110d', 1), cinta = nv >= 3 ? (nv >= 5 ? nobre : ferro) : null;
  // embasamento: a torre fica em terra firme, no anel da ilha
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * 0.4, m = rocha(5 + r() * 3, r, rch, 0.6); m.position.set(cos(a) * 41, 0.5, sin(a) * 41); root.add(m); }
  root.add(em(cil(37, 41, 10, muroB, 28), 0, 4, 0), em(cil(37.6, 37.6, 1.4, [topo, laje, laje], 28), 0, 9.4, 0));
  const y0 = 10;
  const portao = (x, z) => root.add(em(cubo(8, 11, 1.4, preto), x, y0 + 5, z), em(cubo(10.4, 1.8, 2, topo), x, y0 + 11.4, z));
  if (tipo === 'vigia') { // paliçada redonda e guarita de madeira sobre pernas, que sobe com o nível
    const tabua = liso('#6b4d30', 1), escuro = liso('#46331f', 1), palha = lasca(nv >= 4 ? '#5d4a3a' : '#7a6640'), H = 30 + nv * 5, n = 30;
    for (let i = 0; i < n; i++) { const a = i / n * TAU; if (abs(a - PI / 2) < 0.2) continue; const h = 13 + nv * 1.6 + r() * 3; root.add(em(cil(2.6, 3, h, i % 3 ? pau : escuro, 6), cos(a) * 31, y0 + h / 2 - 1, sin(a) * 31), em(peca(new THREE.ConeGeometry(2.7, 5, 6), i % 3 ? pau : escuro), cos(a) * 31, y0 + h + 1.4, sin(a) * 31)); }
    const p = [[-1, -1], [1, -1], [-1, 1], [1, 1]], K = 15 + nv * 0.5;
    for (const [x, z] of p) root.add(viga(V(x * K, y0, z * K), V(x * K * 0.72, y0 + H, z * K * 0.72), 1.9, escuro));
    for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) for (const [u, v] of [[0.05, 0.5], [0.5, 0.95]]) { const q = (i, t) => V(p[i][0] * K * (1 - 0.28 * t), y0 + H * t, p[i][1] * K * (1 - 0.28 * t)); root.add(viga(q(a, u), q(b, v), 0.9, tabua), viga(q(b, u), q(a, v), 0.9, tabua)); }
    const W = K * 1.95; root.add(em(cubo(W, 2.2, W, tabua), 0, y0 + H, 0));
    for (const [x, z, w, d] of [[0, W / 2, W, 1.6], [0, -W / 2, W, 1.6], [W / 2, 0, 1.6, W], [-W / 2, 0, 1.6, W]]) root.add(em(cubo(w, 7, d, nv >= 3 ? escuro : tabua), x, y0 + H + 4, z));
    for (const [x, z] of p) root.add(em(cil(1.1, 1.1, 17, escuro, 6), x * W * 0.45, y0 + H + 8, z * W * 0.45));
    const t = peca(new THREE.ConeGeometry(W * 0.86, 13 + nv, 4), palha, 0, y0 + H + 22, 0); t.rotation.y = PI / 4; root.add(t);
    for (let i = 0; i < 2 + (nv >= 3); i++) { const c = canhao(1.25, ferro, pau), a = [1.1, 2.4, 0][i]; c.position.set(cos(a) * W * 0.42, y0 + H + 5.4, sin(a) * W * 0.42); c.rotation.y = -a; root.add(c); }
    if (nv >= 3) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, m = peca(new THREE.ConeGeometry(1.2, 11, 5), escuro, cos(a) * 38, 8, sin(a) * 38); m.rotation.set(sin(a) * 0.9, 0, -cos(a) * 0.9); root.add(m); }
    if (nv >= 5) for (const x of [-1, 1]) root.add(em(peca(new THREE.SphereGeometry(2, 8, 6), lampiao('#ffb04a')), x * W * 0.5, y0 + H + 13, W * 0.52));
    root.add(bandeira(0, y0 + H + 27 + nv, 0, 0.95, f, pano, nobre)); return root;
  }
  if (tipo === 'ofensiva') { // bateria: anéis de canhões que se empilham com o nível
    const andares = nv >= 4 ? 3 : nv >= 2 ? 2 : 1, raios = [28, 20.5, 13.5], altos = [15, 15, 14]; let y = y0;
    for (let k = 0; k < andares; k++) {
      root.add(em(torre(raios[k], altos[k], muroB, topo, cinta, 0), 0, y, 0)); const n = [9, 8, 6][k] + (nv >= 3 ? 2 : 0) - (nv === 1 ? 2 : 0), s = 1 + nv * 0.05 - k * 0.12;
      for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.35 + k * 0.3, c = canhao(s, nv >= 5 ? (k ? ferro : nobre) : ferro); c.position.set(cos(a) * raios[k] * 0.93, y + altos[k] * 0.55, sin(a) * raios[k] * 0.93); c.rotation.y = -a; root.add(c); root.add(em(cubo(4.6, 5.4, raios[k] * 0.3, topo), cos(a + PI / n) * raios[k] * 1.03, y + altos[k] + 2.4, sin(a + PI / n) * raios[k] * 1.03, -a - PI / n)); }
      y += altos[k];
    }
    if (nv < 4) { const m = canhao(1.7 + nv * 0.15, ferro, pau); m.position.set(0, y + 6, 4); m.rotation.y = -1.1; root.add(m); } else root.add(em(peca(new THREE.ConeGeometry(12, 13, 16), nv >= 5 ? nobre : lasca('#4a3a34')), 0, y + 8, 0));
    for (let i = 0; i < 3 + nv; i++) { const g = new THREE.Group(); for (const [x, yy, z] of [[0, 0, 0], [2.6, 0, 0], [1.3, 0, 2.2], [1.3, 2.1, 0.8]]) g.add(em(peca(new THREE.SphereGeometry(1.4, 8, 6), ferro), x, yy + 1.4, z)); const a = 0.5 + i * 0.72; g.position.set(cos(a) * 33, y0, sin(a) * 33); root.add(g); }
    root.add(bandeira(nv < 4 ? -8 : 0, nv < 4 ? y : y + 12, nv < 4 ? -6 : 0, 1 + nv * 0.03, f, pano, nobre)); return root;
  }
  if (tipo === 'defensiva') { // muralha quadrada e cantoneiras que crescem
    const h = 17 + nv * 3.4, L = 22, R1 = 8 + nv * 0.35;
    for (const [x, z, w, d] of [[0, L, L * 2, 8], [0, -L, L * 2, 8], [L, 0, 8, L * 2], [-L, 0, 8, L * 2]]) { root.add(em(cubo(w, h, d, muroB), x, y0 + h / 2, z), em(cubo(w, 1.8, d + 2, topo), x, y0 + h, z)); for (let i = -2; i <= 2; i++) root.add(em(cubo(4, 4, 3, topo), w > d ? i * 8 : x + Math.sign(x) * 3.4, y0 + h + 2.6, w > d ? z + Math.sign(z) * 3.4 : i * 8, w > d ? 0 : PI / 2)); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const t = torre(R1, h + 7 + nv, muro, topo, cinta, 7); t.position.set(x * L, y0, z * L); root.add(t); if (nv >= 4) root.add(em(peca(new THREE.ConeGeometry(R1 * 1.28, 11, 14), nv >= 5 ? nobre : lasca('#474a50')), x * L, y0 + h + 16 + nv, z * L)); for (const a of [0.4, 1.5]) root.add(seteira(preto, x * L + cos(a) * R1 * 1.06, y0 + h * 0.62, z * L + sin(a) * R1 * 1.06, -a)); }
    const hk = nv >= 2 ? h + 8 + nv * 3 : h * 0.6, W = nv >= 2 ? 21 : 18; root.add(em(cubo(W, hk, W, muro), 0, y0 + hk / 2, -2), em(cubo(W + 3, 2.4, W + 3, topo), 0, y0 + hk, -2)); for (let i = 0; i < 12; i++) { const s = floor(i / 3), u = (i % 3 - 1) * W * 0.42, k = W * 0.52, [x, z] = [[u, k], [u, -k], [k, u], [-k, u]][s]; root.add(em(cubo(3.6, 4, 3.6, topo), x, y0 + hk + 3, z - 2)); }
    portao(0, L + 4.3); root.add(em(cubo(7, 10, 0.8, ferro), 0, y0 + 5, L + 4.8)); if (nv >= 3) for (const x of [-12, 12]) { const e = estandarte(5.4, 13, pano); e.position.set(x, y0 + h - 2.5, L + 4.6); root.add(e); }
    if (nv >= 4) for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, m = peca(new THREE.ConeGeometry(1.3, 9, 5), ferro, cos(a) * 39, 8, sin(a) * 39); m.rotation.set(sin(a) * 0.9, 0, -cos(a) * 0.9); root.add(m); }
    root.add(bandeira(0, y0 + hk, -2, 1.05 + nv * 0.03, f, pano, nobre)); return root;
  }
  // bastião real: baluarte de oito lados, torreão alto e quatro torrinhas de telhado
  const telha = lasca(['#5a4038', '#64403a', '#703c36', '#7c3a30', '#3f5a6a'][nv - 1]), h1 = 17 + nv * 1.5, hk = 40 + nv * 6, Rk = 13 + nv * 0.6;
  const base = peca(new THREE.CylinderGeometry(31, 35, h1, 8), muroB, 0, y0 + h1 / 2, 0); base.rotation.y = PI / 8; root.add(base);
  const aba = peca(new THREE.CylinderGeometry(33, 31.5, 3, 8), [topo, laje, laje], 0, y0 + h1, 0); aba.rotation.y = PI / 8; root.add(aba);
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; root.add(em(cubo(3.4, 4.4, 4.6, topo), cos(a) * 31, y0 + h1 + 3.4, sin(a) * 31, -a)); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = canhao(1.25 + nv * 0.05, nv >= 5 ? nobre : ferro); c.position.set(cos(a) * 29, y0 + h1 * 0.55, sin(a) * 29); c.rotation.y = -a; root.add(c); }
  for (let i = 0; i < 4; i++) { const a = PI / 4 + i / 4 * TAU, t = torre(6.4, h1 + 13 + nv, muro, topo, cinta, 0); t.position.set(cos(a) * 27, y0, sin(a) * 27); root.add(t, em(peca(new THREE.ConeGeometry(8.6, 13, 12), telha), cos(a) * 27, y0 + h1 + 20 + nv, sin(a) * 27), em(peca(new THREE.SphereGeometry(1.2, 8, 6), nobre), cos(a) * 27, y0 + h1 + 27 + nv, sin(a) * 27)); }
  root.add(em(torre(Rk, hk, muro, topo, cinta ?? ferro, 9), 0, y0, 0)); for (const a of [0.9, 1.57, 2.3]) for (const u of [0.62, 0.84]) root.add(seteira(preto, cos(a) * Rk * 1.05, y0 + hk * u, sin(a) * Rk * 1.05, -a));
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, c = canhao(1.2, ferro); c.position.set(cos(a) * Rk * 0.9, y0 + hk + 3, sin(a) * Rk * 0.9); c.rotation.y = -a; root.add(c); }
  portao(0, 31.5); for (const x of [-9.5, 9.5]) { const e = estandarte(5.6, 12 + nv, pano); e.position.set(x, y0 + h1 - 1, 31.6); root.add(e); }
  if (nv >= 3) root.add(em(peca(new THREE.ConeGeometry(Rk * 0.72, 13, 14), telha), 0, y0 + hk + 9, 0));
  root.add(bandeira(0, y0 + hk + (nv >= 3 ? 14 : 2), 0, 1.1 + nv * 0.03, f, pano, nobre)); return root;
}

// ----- ilhas de clã -----
/** Chão de cada mar na ilha de clã: cores [baixo, beira, plano, plano 2, íngreme], água da lagoa, espuma e o que cresce nela. */
const CHAO = {
  brumas: { c: ['#4a463c', '#6b6654', '#5b6148', '#74785f', '#55524a'], agua: '#5b6c69', beira: '#6c7c78', pedra: '#4d4b46', flora: (r) => (r() < 0.4 ? seca(r, 0.8, liso('#4a4138', 1)) : arbusto(r, 0.9, lasca('#4c5638'))) },
  correntes: { c: ['#76674e', '#b5a383', '#66723f', '#4c5a32', '#6d695f'], agua: '#5f9188', beira: '#7fa595', pedra: '#66625a', flora: (r) => (r() < 0.6 ? palmeira(r, 0.95, liso('#5b4a35', 0.95), dupla(r() < 0.5 ? '#4d6034' : '#5b6a37')) : arbusto(r, 1.1, lasca('#46552f'))) },
  tormenta: { c: ['#2c2f34', '#44474d', '#5a5e64', '#c4ccd0', '#33353a'], agua: '#50636b', beira: '#8a979c', pedra: '#3b3e44', flora: (r) => (r() < 0.6 ? pinheiro(r, 0.85, lasca('#2f3d33'), lasca('#c4ccd0')) : agulha(6, 22, r, lasca('#3b3e44'))) },
  cinzas: { c: ['#1f1b19', '#38322e', '#4a433d', '#5c544c', '#2b2725'], agua: '#d8571c', lava: true, beira: '#7a5a48', pedra: '#2b2725', flora: (r) => (r() < 0.4 ? seca(r, 0.8, liso('#1e1a18', 1)) : agulha(5, 18, r, lasca('#2b2725'))) },
  sargaco: { c: ['#6a6146', '#a39a70', '#5b6638', '#4a5930', '#66614e'], agua: '#5b7a5e', beira: '#7a9270', pedra: '#5d5a48', flora: (r) => (r() < 0.45 ? palmeira(r, 0.85, liso('#55462f', 0.95), dupla(r() < 0.5 ? '#56662f' : '#68713a')) : arbusto(r, 1.3, lasca('#48552b'))) },
  degelo: { c: ['#6f98a8', '#a9c2cc', '#ccd3d6', '#b7cbd3', '#86aab8'], agua: '#6d9db0', beira: '#94b6c0', pedra: '#ccd6da', flora: (r) => (r() < 0.45 ? pinheiro(r, 0.85, lasca('#38483f'), lasca('#ccd6da', 0.6)) : agulha(7, 26, r, lasca(r() < 0.5 ? '#a5c1cc' : '#7ba3b4', 0.35), 5)) },
  miragens: { c: ['#80683f', '#a8854f', '#bd9a63', '#a98650', '#94733f'], agua: '#4f8a86', beira: '#a09a70', pedra: '#8a6d42', flora: (r) => (r() < 0.55 ? palmeira(r, 0.95, liso('#6b5334', 0.95), dupla('#5d6b38')) : coluna(r, 0.8, liso('#a3834f', 0.95), r() < 0.4)) },
  eclipse: { c: ['#2c2836', '#3d384a', '#544e61', '#6d6a68', '#332f3e'], agua: '#4a4168', beira: '#6d6880', pedra: '#3e3a49', flora: (r) => (r() < 0.55 ? coluna(r, 0.85, liso(r() < 0.5 ? '#8d8599' : '#625b70', 0.92), r() < 0.45) : seca(r, 0.8, liso('#2f2a38', 1))) },
};
/** Lava com placas de crosta escura boiando. */
function crosta() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), n = ruido(5), d = g.createImageData(512, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const v = abs(n(x / 22, y / 22) - 0.5) * 2, w = suave((v - 0.05) / 0.2), i = (y * 512 + x) * 4; d.data[i] = 235 - w * 185; d.data[i + 1] = 104 - w * 76; d.data[i + 2] = 26 - w * 2; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/**
 * Ilha de clã: um anel de terra com muralha baixa e oito terreiros para as torres, uma lagoa e, no meio, o ilhéu da fortaleza, ligado por duas pontes.
 * Raio, anel e posições vêm das regras do jogo (FORT). As torres e a fortaleza são folhas à parte.
 */
export function ilhaDeCla(sea, { radius: R, ring, slots }) {
  const D = CHAO[sea], [baixo, borda, plano, plano2, forte1] = D.c.map(cor), aro = ring / R;
  const T = terreno(R, 31 + sea.length * 7, { recorte: 0.3, praia: 0.07, flat: true, escala: 0.03, perfil: (t, a, n) => (t < 0.3 ? 9 + n * 2 : t < 0.36 ? 9 - (t - 0.3) / 0.06 * 15 : t < 0.52 ? -6 : t < 0.58 ? -6 + (t - 0.52) / 0.06 * 15 : 8.5 + n * 3),
    pinta: ({ h, ny, n, t }) => (h < 2 ? baixo : t > 0.93 || h < 5 ? borda : ny < 0.72 ? forte1 : mistura(plano, plano2, n * 1.6 - 0.3)) });
  const lagoa = new THREE.Mesh(new THREE.RingGeometry(R * 0.28, R * 0.6, 72), D.lava ? new THREE.MeshBasicMaterial({ map: crosta() }) : new THREE.MeshStandardMaterial({ color: D.agua, transparent: true, opacity: 0.82, roughness: 0.25 })); lagoa.rotation.x = -PI / 2; lagoa.position.y = 1.6; T.root.add(lagoa);
  const muro = alvenaria('#857e6e', 5, 1), topo = alvenaria('#6b6457', 6, 1), laje = alvenaria('#7d7667', 3, 3), rch = lasca(D.pedra), tabua = liso('#6d5638', 1), pau = liso('#4a3827', 1);
  const vaga = (i) => (i + 0.5) / slots * TAU - PI / 2, terreiro = 46;
  for (let i = 0; i < slots; i++) {
    const a = vaga(i), b = a + TAU / slots, x = cos(a) * ring, z = sin(a) * ring;
    T.root.add(em(cil(terreiro, terreiro + 4, 9, muro, 30), x, 8, z), em(cil(terreiro + 1, terreiro + 1, 1.6, [topo, laje, laje], 30), x, 12.4, z)); // terreiro da torre
    const m = (a + b) / 2, portao = i === 3 || i === 7, L = 2 * ring * sin(PI / slots) - terreiro * 1.75, q = ring * cos(PI / slots), g = new THREE.Group();
    for (const [w, x0] of portao ? [[L * 0.36, -L * 0.32], [L * 0.36, L * 0.32]] : [[L, 0]]) { // muralha entre os terreiros
      g.add(em(cubo(w, 15, 9, muro), x0, 14, 0), em(cubo(w, 1.8, 11, topo), x0, 22, 0)); for (let k = 0; k * 8 < w - 3; k++) g.add(em(cubo(4.4, 4, 3, topo), x0 - w / 2 + 4 + k * 8, 24.8, 4));
    }
    g.position.set(cos(m) * q, 0, sin(m) * q); g.rotation.y = PI / 2 - m; T.root.add(g);
  }
  for (const s of [-1, 1]) { // pontes da lagoa, na frente e atrás
    for (let i = 0; i < 13; i++) T.root.add(em(cubo(24, 1.6, 6.6, tabua), 0, 11 + sin(i / 12 * PI) * 5, s * (R * 0.29 + i * 7.4)));
    for (const x of [-12, 12]) for (let i = 0; i < 5; i++) T.root.add(em(cil(1.2, 1.2, 20, pau, 5), x, 9 + sin(i / 4 * PI) * 5, s * (R * 0.3 + i * 21)));
  }
  T.root.add(em(cil(76, 80, 8, muro, 40), 0, 8, 0), em(cil(77, 77, 1.6, [topo, laje, laje], 40), 0, 12, 0)); // praça da fortaleza
  // o que cresce e o que se guarda no anel, longe dos terreiros
  const livre = (a, t) => { const x = cos(a) * R * t, z = sin(a) * R * t; for (let i = 0; i < slots; i++) if (hypot(x - cos(vaga(i)) * ring, z - sin(vaga(i)) * ring) < terreiro + 9) return false; return abs(t - aro * cos(PI / slots)) > 0.05; };
  for (let i = 0, k = 0; i < 400 && k < 46; i++) { const a = T.r() * TAU, t = 0.6 + T.r() * 0.34; if (!livre(a, t)) continue; const alto = D.flora(T.r); if (t < 0.72 && sin(a) > 0.3) alto.scale.multiplyScalar(0.8); T.poe(alto, a, t, 1.5); k++; }
  for (let i = 0, k = 0; i < 200 && k < 16; i++) { const a = T.r() * TAU, t = 0.6 + T.r() * 0.12; if (!livre(a, t)) continue; T.poe(k % 3 ? barril(1.2) : caixote(1.3), a, t); k++; }
  // cais de madeira, na frente
  for (let i = 0; i < 9; i++) T.root.add(em(cubo(26, 1.6, 8, tabua), 0, 6, R * 0.95 + i * 8.4)); for (const x of [-14, 14]) for (let i = 0; i < 4; i++) T.root.add(em(cil(1.6, 1.6, 17, pau, 6), x, 4, R * 0.97 + i * 21));
  recife(T, 34, rch, 5, 12, 0.98, 1.1); beira(T, D.beira, 0.6, 0.5); return T.root;
}
/** Fortaleza do meio da ilha: três andares de muralha, quatro torres e a bandeira do dono. `f`: fase da bandeira. */
export function fortaleza(f, pano) {
  const root = new THREE.Group(), muro = alvenaria('#958e7d'), muroB = alvenaria('#8b8474', 9, 1), topo = alvenaria('#716a5d', 6, 1), laje = alvenaria('#7d7667', 1.5, 1.5), ferro = FERRO(), ouro = OURO(), preto = liso('#15110d', 1), telha = lasca('#5a3d36'), y0 = 12;
  const bloco = (w, h, y) => { root.add(em(cubo(w, h, w, muroB), 0, y + h / 2, 0), em(cubo(w + 5, 2.6, w + 5, [topo, topo, laje, laje, topo, topo]), 0, y + h, 0)); const n = floor(w / 10); for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * w, k = w / 2 + 1; root.add(em(cubo(5, 5, 5, topo), sx ? sx * k : u, y + h + 3.6, sx ? u : sz * k)); } };
  bloco(96, 24, y0); bloco(62, 26, y0 + 24); bloco(36, 34, y0 + 50);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const t = torre(13, 46, muro, topo, ferro, 9); t.position.set(x * 48, y0, z * 48); root.add(t, em(peca(new THREE.ConeGeometry(15, 21, 16), telha), x * 48, y0 + 60, z * 48), em(peca(new THREE.SphereGeometry(2, 8, 6), ouro), x * 48, y0 + 71, z * 48)); for (const a of [0.5, 1.4]) root.add(seteira(preto, x * 48 + cos(a) * 14, y0 + 28, z * 48 + sin(a) * 14, -a)); }
  root.add(em(cubo(20, 18, 2, preto), 0, y0 + 9, 48.4), em(cubo(25, 3, 4, topo), 0, y0 + 19, 48.6)); for (let i = -2; i <= 2; i++) root.add(em(cil(0.6, 0.6, 18, ferro, 5), i * 4, y0 + 9, 49.8));
  for (const x of [-24, 24]) { const e = estandarte(10, 19, pano); e.position.set(x, y0 + 22, 49.6); root.add(e); } const e = estandarte(13, 24, pano); e.position.set(0, y0 + 46, 32.8); root.add(e);
  for (const x of [-9, 9]) for (const y of [62, 74]) root.add(em(cubo(3.4, 6, 1, lampiao('#ffcf7a')), x, y0 + y, 18.4));
  for (const x of [-34, -18, 18, 34]) { const c = canhao(1.7, ferro); c.position.set(x, y0 + 29, 46); c.rotation.y = -PI / 2; root.add(c); }
  root.add(em(torre(12, 26, muro, topo, ferro, 8), 0, y0 + 84, 0)); root.add(bandeira(0, y0 + 112, 0, 1.9, f, pano, ouro)); return root;
}
