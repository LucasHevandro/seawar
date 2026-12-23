// Modelos 3D das criaturas (arte própria do jogo). Usado pelo gerador de sprites (bake.js).
// Convenções: cabeça em +X, Y para cima, água em y = 0, ~110 unidades de comprimento no tamanho 1.
// `f` é a fase da animação (0 a 1) e tudo precisa fechar em loop: use só múltiplos inteiros de f.
import * as THREE from 'three';

const TAU = Math.PI * 2, { sin, cos, max, min, abs, PI } = Math;
const ACIMA = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)], ABAIXO = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)];
const V = (x, y, z) => new THREE.Vector3(x, y, z), cor = (c) => new THREE.Color(c);
const suave = (u) => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); };
const rnd = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ----- materiais -----
const cache = new Map();
const guarda = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const pele = (rough = 0.55, flat = false) => guarda(`p${rough}${flat}`, () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0.04, flatShading: flat, side: THREE.DoubleSide, clippingPlanes: ACIMA }));
const liso = (c, rough = 0.6) => guarda(`l${c}${rough}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: rough, side: THREE.DoubleSide, clippingPlanes: ACIMA }));
const luz = (c, i = 1.3) => guarda(`g${c}${i}`, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i * 0.42, roughness: 0.5, clippingPlanes: ACIMA }));
const vidro = (c, o) => guarda(`v${c}${o}`, () => new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: o, roughness: 0.25, side: THREE.DoubleSide, clippingPlanes: ACIMA }));
const FUNDO = new THREE.MeshBasicMaterial({ color: 0x0b2a30, transparent: true, opacity: 0.3, clippingPlanes: ABAIXO });

// ----- peças -----
const peca = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
/** Peça de corpo: ganha uma cópia escura e translúcida embaixo d'água. */
function corpo(g, m) { g.add(m); const s = new THREE.Mesh(m.geometry, FUNDO); s.position.copy(m.position); s.quaternion.copy(m.quaternion); s.scale.copy(m.scale); g.add(s); return m; }

/** Eixos locais num ponto do caminho. `ref`: direção aproximada do lado do corpo. */
function eixos(path, t, ref) {
  const a = path(max(0, t - 0.004)), b = path(min(1, t + 0.004)), T = b.sub(a).normalize();
  const S = ref.clone().addScaledVector(T, -ref.dot(T)).normalize();
  return { p: path(t), T, S, U: new THREE.Vector3().crossVectors(S, T) };
}
const Z = V(0, 0, 1);
/** Corpo comprido: caminho, raio [altura, largura] e cor por (t, dorso de -1 a 1, ângulo). */
function tubo(path, raio, pinta, { N = 56, M = 16, ref = Z, mat = pele() } = {}) {
  const pos = [], col = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, { p, S, U } = eixos(path, t, ref), r = raio(t), [ry, rz] = Array.isArray(r) ? r : [r, r];
    for (let j = 0; j <= M; j++) {
      const a = -PI + j / M * TAU, q = p.clone().addScaledVector(U, cos(a) * ry).addScaledVector(S, sin(a) * rz), c = pinta(t, cos(a), a);
      pos.push(q.x, q.y, q.z); col.push(c.r, c.g, c.b);
      if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return peca(g, mat);
}
/** Fita ao longo do dorso (nadadeira contínua), com raios mais escuros. */
function fita(path, raio, alto, c1, c2, t0 = 0, t1 = 1, N = 64, ref = Z) {
  const pos = [], col = [], idx = [], a = cor(c1), b = cor(c2);
  for (let i = 0; i <= N; i++) {
    const t = t0 + (t1 - t0) * i / N, { p, U, T } = eixos(path, t, ref), r = raio(t), ry = Array.isArray(r) ? r[0] : r, h = alto((i / N), i);
    const x = p.clone().addScaledVector(U, ry * 0.8), y = p.clone().addScaledVector(U, ry + h).addScaledVector(T, -h * 0.45), k = i % 4 === 0 ? b : a;
    pos.push(x.x, x.y, x.z, y.x, y.y, y.z); for (const c of [b, k]) col.push(c.r, c.g, c.b);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return peca(g, pele(0.7));
}
/** Elipsoide pintado: dorso, ventre e manchas. */
function bola(rx, ry, rz, topo, base, { corte = 0, manchas = 0, tom = topo, seed = 1, seg = 26, rough = 0.55 } = {}) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), p = g.attributes.position, col = [], a = cor(topo), b = cor(base), m = cor(tom);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), c = b.clone().lerp(a, suave((y - corte) * 3 + 0.5));
    if (manchas && sin(x * 7 + seed) * sin(z * 8 + seed * 2) * sin(y * 6 + seed) > 1 - manchas) c.lerp(m, 0.8);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.scale(rx, ry, rz);
  return peca(g, pele(rough));
}
/** Pedra facetada. */
function pedra(rx, ry, rz, c1, c2, seed = 1) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, col = [], a = cor(c1), b = cor(c2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.28 * rnd(Math.round(x * 40) + Math.round(y * 40) * 3 + Math.round(z * 40) * 7 + seed);
    p.setXYZ(i, x * k * rx, y * k * ry, z * k * rz);
    const f = Math.floor(i / 3), c = a.clone().lerp(b, rnd(f + seed * 9)); col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return peca(g, pele(0.85, true));
}
/** Chifre, espinho ou garra: cone com a base em `a`, apontando para `d`. */
function ponta(a, d, len, r, mat, seg = 7) {
  const n = d.clone().normalize(), m = peca(new THREE.ConeGeometry(r, len, seg), mat); m.position.copy(a).addScaledVector(n, len / 2 - r * 0.3);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), n); return m;
}
/** Chifre curvo: lista de pontos e raio na base. */
const curvo = (pts, r, c1, c2) => { const k = new THREE.CatmullRomCurve3(pts), a = cor(c1), b = cor(c2); return tubo((t) => k.getPoint(t), (t) => r * (1 - t * 0.93), (t) => a.clone().lerp(b, t), { N: 14, M: 8, ref: V(0.31, 0.2, 0.93) }); };
/** Lâmina plana (barbatana) por pontos [x, y], no plano XY. */
function lamina(pts, mat) { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) s.lineTo(...pts[i]); return peca(new THREE.ShapeGeometry(s), mat); }
const olho = (g, x, y, z, r, c) => { g.add(peca(new THREE.SphereGeometry(r, 10, 8), luz(c), x, y, z)); };
const listra = (a, b, c) => { const A = cor(a), B = cor(b), C = cor(c); return (n, w) => (t, up) => B.clone().lerp(A, suave(up * 1.6 + 0.75)).lerp(C, up > -0.1 && sin(t * n * TAU) > w ? 0.6 : 0); };

// ===== Serpes: pescoço erguido e o corpo entrando e saindo da água =====
function cabecaSerpe(o, abre) {
  const g = new THREE.Group(), s = o.cab ?? 1;
  const cr = bola(9, 6, 6.6, o.dorso, o.ventre, { corte: -0.35 }); g.add(cr);
  const fo = bola(9.5, 3.8, 4.8, o.dorso, o.ventre, { corte: -0.4 }); fo.position.set(9, -0.6, 0); g.add(fo);
  const q = new THREE.Group(); q.position.set(-1, -3, 0); q.rotation.z = -0.16 - abre; const mx = bola(9.5, 2.2, 4, o.ventre, o.ventre); mx.position.set(9, 0, 0); q.add(mx); g.add(q);
  const bo = bola(8, 1.6, 3.4, '#5a1c1c', '#3a1010'); bo.position.set(8, -3.2, 0); g.add(bo);
  for (const z of [-1, 1]) {
    olho(g, 5, 3.2, z * 4.7, 1.9, o.olho);
    const sb = bola(4.5, 1.4, 1.8, o.barba, o.barba); sb.position.set(4.6, 5, z * 4.4); sb.rotation.z = -0.25; g.add(sb);
    for (let i = 0; i < 3; i++) g.add(ponta(V(10 + i * 3, -2.6, z * 3.4), V(0.1, -1, 0), 3.4, 0.8, liso('#e6dcc0')));
    const n = o.chifres ?? 1;
    for (let i = 0; i < n; i++) g.add(curvo([V(-3 - i * 3, 4 - i * 2, z * (3.6 + i)), V(-10 - i * 4, 10 - i * 5, z * (6 + i * 3)), V(-20 - i * 2, (o.chifreAlto ?? 11) - i * 7, z * (6 + i * 4))], 2 - i * 0.3, o.barba, o.chifre ?? '#d8cba8'));
    if (o.leque) { // guelras em leque
      const l = lamina([[0, 0], [-7, 11], [-11, 6], [-15, 5], [-13, 0], [-15, -5], [-9, -5], [-5, -8]], liso(o.barba)); l.position.set(-3, 0, z * 5); l.rotation.y = z * 0.75; g.add(l);
    }
  }
  if (o.antena) { g.add(curvo([V(2, 5, 0), V(5, 17, 0), V(15, 17, 0)], 0.9, o.dorso, o.dorso)); g.add(peca(new THREE.SphereGeometry(2.4, 12, 10), luz(o.antena, 1.8), 15.5, 16, 0)); }
  g.scale.setScalar(s); return g;
}
function serpe(o) {
  return (f) => {
    const g = new THREE.Group(), H = o.alto ?? 40, L = o.voltas ?? 1.7, A = o.amp ?? 13, R = o.r ?? 8;
    const path = (t) => {
      const u = min(1, t / 0.68), n = max(0, (t - 0.68) / 0.32), y0 = sin(TAU * (L * u + f)) * A * (0.45 + 0.55 * u) * (1 - 0.6 * suave(n)) - 1;
      const bal = sin(TAU * f) * 2.5;
      return V(-64 + 76 * u + 30 * n - 15 * sin(PI * n), y0 * (1 - suave(n)) + (H + bal) * suave(n), sin(TAU * (t * 1.3 + f)) * 7 * (1 - t) + sin(TAU * f) * 1.5 * n);
    };
    const raio = (t) => R * min(1, 0.12 + t * 2.6) * (1 - 0.32 * suave((t - 0.7) / 0.3)), pinta = listra(o.dorso, o.ventre, o.listra ?? o.dorso)(o.aneis ?? 9, o.larg ?? 0.55);
    corpo(g, tubo(path, raio, pinta, { N: 84, M: 16 }));
    if (o.crista === 'vela') g.add(fita(path, raio, (u, i) => (o.cristaAlt ?? 9) * sin(PI * min(1, u * 1.05)) ** 0.6 * (i % 4 === 0 ? 1.15 : 0.85), o.nada, o.barba, 0.08, 0.95, 72));
    else for (let i = 0; i < (o.crista === 'placas' ? 13 : 20); i++) {
      const t = 0.07 + i / (o.crista === 'placas' ? 13 : 20) * 0.87, e = eixos(path, t, Z), b = e.p.clone().addScaledVector(e.U, raio(t) * 0.9), k = (0.55 + 0.45 * sin(PI * t)) * (o.cristaAlt ?? 9);
      if (o.crista === 'placas') { const m = ponta(b, e.U.clone().addScaledVector(e.T, -0.35), k * 1.25, k * 0.5, liso(o.nada, 0.8), 4); g.add(m); }
      else if (o.crista === 'coral') for (const q of [-0.7, 0, 0.7]) g.add(ponta(b, e.U.clone().addScaledVector(e.S, q).addScaledVector(e.T, rnd(i + q) - 0.5), k * (0.7 + rnd(i * 3 + q) * 0.6), 1.5, liso(i % 2 ? o.nada : o.barba)));
      else g.add(ponta(b, e.U.clone().addScaledVector(e.T, -0.7), k, 1.7, liso(o.nada)));
    }
    if (o.brilho) for (let i = 0; i < 15; i++) for (const s of [-1, 1]) { const t = 0.1 + i / 15 * 0.84, e = eixos(path, t, Z), r = raio(t); g.add(peca(new THREE.SphereGeometry(1.5, 8, 6), luz(o.brilho, 1.6), ...e.p.clone().addScaledVector(e.S, s * r * 0.86).addScaledVector(e.U, r * 0.45).toArray())); }
    for (const s of [-1, 1]) { // nadadeiras do peito
      const n = lamina([[0, 0], [-6, 13], [-17, 19], [-14, 10], [-19, 7], [-12, 0]], liso(o.nada)); n.position.set(10, 3, s * 6); n.rotation.set(s * (1.15 + 0.22 * sin(TAU * f)), s * 0.2, 0); g.add(n);
    }
    const c = cabecaSerpe(o, 0.1 + 0.1 * sin(TAU * f)); c.position.copy(path(1)).add(V(4, 1, 0)); c.rotation.z = -0.14 + 0.05 * sin(TAU * f); g.add(c);
    // cauda em leque
    const cd = lamina([[0, 0], [-10, 9], [-19, 11], [-14, 0], [-19, -11], [-10, -9]], liso(o.nada)); cd.position.copy(path(0.01)); cd.rotation.x = PI / 2.6; g.add(cd);
    return g;
  };
}

// ===== Enguia: comprida, baixa, uma nadadeira só do começo ao fim =====
const enguia = (o) => (f) => {
  const g = new THREE.Group(), path = (t) => V(-68 + 122 * t, 2.5 + 2.5 * sin(TAU * (t * 1.5 + f)) + 4 * suave((t - 0.8) * 5), sin(TAU * (t * 1.55 + f)) * 15 * (1.05 - t * 0.75));
  const raio = (t) => { const k = min(1, 0.1 + t * 3) * (1 - 0.25 * suave((t - 0.9) * 10)); return [7.5 * k, 6.2 * k]; };
  corpo(g, tubo(path, raio, listra(o.dorso, o.ventre, o.listra)(14, 0.5), { N: 80 }));
  g.add(fita(path, raio, (u) => 7 * sin(PI * min(1, u + 0.03)) ** 0.5, o.nada, o.dorso, 0.02, 0.86, 80));
  const c = new THREE.Group(), a = bola(12, 5.6, 6.2, o.dorso, o.ventre, { corte: -0.3 }), m = bola(11, 2, 4.8, o.ventre, o.ventre); a.position.x = 5; m.position.set(7, -4.5, 0); m.rotation.z = -0.18 - 0.08 * sin(TAU * f); c.add(a, m);
  for (const s of [-1, 1]) { olho(c, 9, 3, s * 4, 1.8, o.olho); for (let i = 0; i < 4; i++) c.add(ponta(V(8 + i * 2.2, -2, s * 3.6), V(0, -1, 0), 2.6, 0.6, liso('#f0e8d0'))); }
  c.position.copy(path(1)); g.add(c);
  for (let i = 0; i < 12; i++) { const t = 0.12 + i * 0.07, e = eixos(path, t, Z), r = raio(t); for (const s of [-1, 1]) g.add(peca(new THREE.SphereGeometry(i % 3 === Math.floor(f * 3) % 3 ? 1.9 : 1.2, 8, 6), luz(o.brilho, 1.8), ...e.p.clone().addScaledVector(e.S, s * r[1] * 0.85).addScaledVector(e.U, r[0] * 0.45).toArray())); }
  return g;
};

// ===== Hidra: um corpo e vários pescoços =====
const hidra = (o) => (f) => {
  const g = new THREE.Group(), b = bola(36, 15, 23, o.dorso, o.ventre, { corte: -0.2, manchas: 0.55, tom: o.listra }); b.position.set(-16, 0, 0); corpo(g, b);
  for (let i = 0; i < 9; i++) g.add(ponta(V(-44 + i * 6.5, 6 + 9 * sin(PI * (i + 1) / 10), 0), V(-0.4, 1, 0), 9, 3.2, liso(o.nada), 4));
  const rabo = (t) => V(-46 - 26 * t, 3 + 5 * sin(TAU * (t + f)), 9 * sin(TAU * (t * 0.8 + f))); corpo(g, tubo(rabo, (t) => 9 * (1 - t * 0.9), listra(o.dorso, o.ventre, o.listra)(5, 0.4), { N: 20, ref: V(0, 0, -1) }));
  const n = o.cabecas;
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) * 2 - 1, fz = f + i * 0.37, H = 46 - abs(k) * 15, ex = 34 - abs(k) * 12;
    const path = (t) => V(2 + (ex - 2) * t - 15 * sin(PI * t), 4 + H * suave(t) + sin(TAU * fz) * 3 * t, k * (9 + 27 * t) + sin(TAU * fz) * 3 * t);
    corpo(g, tubo(path, (t) => 7.5 - 3.4 * t, listra(o.dorso, o.ventre, o.listra)(7, 0.45), { N: 30, M: 12 }));
    for (let j = 1; j < 8; j++) { const e = eixos(path, j / 8, Z); g.add(ponta(e.p.clone().addScaledVector(e.U, 5), e.U.clone().addScaledVector(e.T, -0.5), 6, 1.4, liso(o.nada))); }
    const c = cabecaSerpe({ ...o, cab: 0.72 }, 0.12 + 0.12 * sin(TAU * fz)); c.position.copy(path(1)); c.rotation.y = -k * 0.4; c.rotation.z = -0.15; g.add(c);
  }
  return g;
};

// ===== Devoradora: peixe das profundezas, só boca e dentes =====
const devoradora = (o) => (f) => {
  const g = new THREE.Group(), y = 5 + 2 * sin(TAU * f), ab = 0.32 + 0.12 * sin(TAU * f);
  const b = bola(38, 23, 25, o.dorso, o.ventre, { corte: -0.35, manchas: 0.6, tom: o.listra }); b.position.set(-8, y, 0); corpo(g, b);
  const goela = bola(15, 13, 19, '#6e1f24', '#2a0a0e'); goela.position.set(22, y - 1, 0); g.add(goela);
  for (const cima of [1, -1]) { // lábios com dentes
    const q = new THREE.Group(); q.position.set(4, y, 0); q.rotation.z = cima > 0 ? ab : -ab * 0.55;
    q.add(tubo((t) => { const a = -PI / 2 + PI * t; return V(6 + 29 * cos(a), cima * 3, 23 * sin(a)); }, () => 4, () => cor(o.dorso), { N: 24, M: 10, ref: V(0, 1, 0) }));
    for (let i = 0; i < 13; i++) { const a = -PI / 2 + PI * (i + 0.5) / 13; q.add(ponta(V(6 + 29 * cos(a), cima * 1.5, 22 * sin(a)), V(-0.15, -cima, 0), 8 + 5 * rnd(i + cima), 1.7, liso('#ece2c4', 0.4))); }
    g.add(q);
  }
  for (const s of [-1, 1]) { olho(g, 12, y + 17, s * 14, 3.2, o.olho); const n = lamina([[0, 0], [-8, 16], [-20, 20], [-18, 8], [-22, 0], [-10, -4]], liso(o.nada)); n.position.set(-12, y, s * 22); n.rotation.set(s * (0.9 + 0.25 * sin(TAU * f)), s * -0.3, 0); g.add(n); }
  for (let i = 0; i < 8; i++) g.add(ponta(V(-34 + i * 5, y + 11 + 11 * sin(PI * (i + 2) / 10), 0), V(-0.6, 1, 0), 12, 2, liso(o.nada)));
  const cd = lamina([[0, 5], [-24, 22], [-17, 0], [-24, -16], [0, -5]], liso(o.nada)); cd.position.set(-42, y, 0); cd.rotation.y = 0.45 * sin(TAU * f); g.add(cd);
  const bx = 46 + 2 * sin(TAU * f), by = y + 30 + 3 * cos(TAU * f); // a isca
  g.add(curvo([V(4, y + 21, 0), V(16, y + 42, 0), V(36, y + 44, 0), V(bx, by, 0)], 1.8, o.dorso, o.dorso)); g.add(peca(new THREE.SphereGeometry(4.4, 14, 12), luz(o.brilho, 1.9), bx, by - 2, 0));
  return g;
};

// ===== Água-viva: cúpula translúcida e franja =====
const medusa = (o) => (f) => {
  const g = new THREE.Group(), p = 1 + 0.07 * sin(TAU * f), h = 27 / p;
  const nucleo = bola(17, 13, 17, o.brilho, o.ventre); nucleo.position.y = 9; g.add(nucleo);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5; g.add(peca(new THREE.TorusGeometry(5, 1.6, 8, 16), luz(o.brilho, 1), 9 * cos(a), 20, 9 * sin(a))); g.children.at(-1).rotation.x = PI / 2; }
  const c = peca(new THREE.SphereGeometry(1, 36, 18, 0, TAU, 0, PI / 2), vidro(o.dorso, 0.72)); c.scale.set(34 * p, h, 34 * p); c.position.y = 3; g.add(c);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, m = tubo((t) => { const w = t * PI / 2; return V(34.4 * p * sin(w) * cos(a), 3 + h * 1.015 * cos(w), 34.4 * p * sin(w) * sin(a)); }, () => 0.8, () => cor(o.listra), { N: 14, M: 6, ref: V(-sin(a), 0, cos(a)) }); g.add(m); }
  for (let i = 0; i < 20; i++) { // franja boiando em volta
    const a = i / 20 * TAU, l = 15 + 11 * rnd(i), k = V(cos(a), 0, sin(a)), l2 = V(-sin(a), 0, cos(a));
    g.add(tubo((t) => k.clone().multiplyScalar(33 * p + l * t).addScaledVector(l2, 4 * sin(TAU * (t + f + i / 5)) * t).add(V(0, 3 * (1 - t) + 0.9, 0)), (t) => 2.1 * (1 - t * 0.7), () => cor(i % 2 ? o.listra : o.nada), { N: 14, M: 6, ref: l2 }));
    g.add(peca(new THREE.SphereGeometry(1.7, 8, 6), luz(o.brilho, 1.4), 34 * p * cos(a), 4, 34 * p * sin(a)));
  }
  return g;
};

// ===== Tartaruga =====
const tartaruga = (o) => (f) => {
  const g = new THREE.Group(), y = 1.5 * sin(TAU * f), saia = bola(41, 7, 33, o.borda, o.ventre); saia.position.set(-4, 3 + y, 0); corpo(g, saia);
  const casco = bola(37, 25, 29, o.dorso, o.dorso, { seg: 34, rough: 0.5 }); casco.position.set(-4, 4 + y, 0); g.add(casco);
  const noCasco = (u, v) => { const r = Math.hypot(u, v); return V(-4 + 37 * u, 4 + y + 25 * Math.sqrt(max(0, 1 - r * r)), 29 * v); };
  const placas = [[0, 0, 0.24], ...Array.from({ length: 6 }, (_, i) => [0.45 * cos(i * PI / 3), 0.45 * sin(i * PI / 3), 0.21]), ...Array.from({ length: 11 }, (_, i) => [0.8 * cos(i * TAU / 11 + 0.2), 0.8 * sin(i * TAU / 11 + 0.2), 0.15])];
  placas.forEach(([u, v, r], i) => { const p = noCasco(u, v), n = V(u / 37, Math.sqrt(max(0.02, 1 - u * u - v * v)) / 25, v / 29).normalize(), m = peca(new THREE.CylinderGeometry(r * 25, r * 37, 6.5, 6), liso(i % 2 ? o.placa : o.placa2, 0.55)); m.position.copy(p); m.quaternion.setFromUnitVectors(V(0, 1, 0), n); g.add(m); if (o.espinho && i < 7) g.add(ponta(p, n, 13, 3.4, liso(o.espinho), 6)); });
  const pesc = (t) => V(28 + 19 * t, 5 + y + 6 * t + sin(TAU * f) * 1.5 * t, 0); corpo(g, tubo(pesc, (t) => 7.5 - 1.5 * t, listra(o.pele, o.ventre, o.listra)(4, 0.2), { N: 12 }));
  const c = bola(10, 7.5, 7.6, o.pele, o.ventre, { corte: -0.3, manchas: 0.5, tom: o.listra }); c.position.set(51, 12 + y, 0); g.add(c); g.add(ponta(V(57, 11 + y, 0), V(1, -0.6, 0), 8, 3.8, liso(o.borda))); for (const s of [-1, 1]) olho(g, 55, 15 + y, s * 5.2, 1.7, o.olho);
  for (const s of [-1, 1]) {
    const n = bola(12, 2.6, 25, o.pele, o.ventre, { manchas: 0.6, tom: o.listra }); n.position.set(16, 3 + y, s * 40); n.rotation.set(s * 0.3 * sin(TAU * f), s * (0.45 + 0.3 * cos(TAU * f)), 0); corpo(g, n);
    const t = bola(13, 2.2, 7, o.pele, o.ventre); t.position.set(-42, 2, s * 19); t.rotation.y = s * (0.6 + 0.2 * sin(TAU * f)); corpo(g, t);
  }
  if (o.brilho) for (let i = 0; i < 9; i++) { const p = noCasco(0.62 * cos(i * TAU / 9), 0.62 * sin(i * TAU / 9)); g.add(peca(new THREE.SphereGeometry(2.3, 10, 8), luz(o.brilho, 1.4), p.x, p.y + 1.5, p.z)); }
  return g;
};

// ===== Cetáceos: orca, narval e a baleia das lanternas =====
const cetaceo = (o) => (f) => {
  const g = new THREE.Group(), W = o.gordo ?? 1, path = (t) => V(-60 + 116 * t, (o.nado ?? 4) + 3 * sin(TAU * f + t * 3) - 5 * (1 - t) ** 2, 0);
  const raio = (t) => { const k = 0.1 + 0.9 * sin(PI * min(1, t * 0.97 + 0.03) ** 0.72) ** 0.75; return [16 * k * W, 14.5 * k * W]; };
  const D = cor(o.dorso), B = cor(o.ventre), L = cor(o.listra);
  corpo(g, tubo(path, raio, (t, up, a) => {
    const c = B.clone().lerp(D, suave((up + 0.18 + 0.25 * sin(t * 9)) * 5));
    if (o.pintas && up > 0 && sin(t * 60 + a * 3) * sin(a * 9 + t * 22) > 0.45) c.lerp(L, 0.75);
    if (o.sela && up > 0.25 && up < 0.85 && t > 0.36 && t < 0.47) c.lerp(L, 0.8);
    return c;
  }, { N: 60, M: 26 }));
  const alt = o.vela ?? 0; if (alt) { const n = lamina([[9, -4], [3, alt * 0.6], [-6, alt], [-6, alt * 0.45], [-9, -4]], liso(o.dorso)); const m = path(0.48); n.position.set(m.x, m.y + 15 * W, 0); g.add(n); }
  const cd = path(0), bat = 0.3 * sin(TAU * f); for (const s of [-1, 1]) { const n = lamina([[4, 0], [-7, 13], [-17, 23], [-13, 9], [-9, 0]], liso(o.dorso)); n.position.set(cd.x, max(2.5, cd.y + 5), 0); n.rotation.set(s * PI / 2, 0, bat); g.add(n); }
  for (const s of [-1, 1]) {
    const n = bola(9, 2, 17, o.dorso, o.ventre); n.position.set(20, 1.5, s * 20 * W); n.rotation.y = s * 0.55; n.rotation.x = s * 0.2 * sin(TAU * f); corpo(g, n);
    const e = path(0.87), r = raio(0.87); olho(g, e.x, e.y + r[0] * 0.25, s * r[1] * 0.96, 1.6, o.olho);
    if (o.mancha) { const m = bola(6.5, 3, 1.6, o.ventre, o.ventre); m.position.set(e.x - 6, e.y + r[0] * 0.62, s * r[1] * 0.86); m.rotation.x = s * -0.5; g.add(m); }
  }
  if (o.presa) { // presa em espiral
    const b = path(0.985), k = cor('#efe4c6'), q = cor('#a8946a'); g.add(tubo((t) => V(b.x - 2 + 46 * t, b.y + 3 + 7 * t, 0), (t) => 2.6 * (1 - t * 0.9), (t, up, a) => (sin(t * 60 + a) > 0.35 ? q : k).clone(), { N: 60, M: 10 }));
  }
  if (o.lanternas) {
    const alto = (t) => { const p = path(t), r = raio(t); return p.y + r[0]; };
    [0.24, 0.38, 0.52, 0.66, 0.8].forEach((t, i) => { const x = path(t).x, y = alto(t), h = 17 + 4 * sin(PI * i / 4); g.add(peca(new THREE.CylinderGeometry(0.9, 1.3, h, 6), liso('#4a3424'), x, y + h / 2 - 2, 0)); const w = 2.5 * sin(TAU * (f + i / 5));
      g.add(peca(new THREE.SphereGeometry(4.6, 12, 10), luz(o.lanternas[i % o.lanternas.length], 1.5), x + w, y + h, 0)); for (const d of [-4.4, 4.4]) g.add(peca(new THREE.CylinderGeometry(2.4, 2.4, 1.4, 8), liso('#3a281a'), x + w, y + h + d, 0)); });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const t = 0.2 + i * 0.075, p = path(t), r = raio(t); g.add(peca(new THREE.SphereGeometry(1.9, 8, 6), luz(o.lanternas[(i + 1) % o.lanternas.length], 1.5), p.x, p.y + r[0] * 0.66 - 2 * sin(i * PI / 2) ** 2, s * r[1] * 0.8)); }
  }
  return g;
};

// ===== Cefalópodes: kraken e o polvo de festa =====
const polvo = (o) => (f) => {
  const g = new THREE.Group(), b = 1 + 0.03 * sin(TAU * f), D = o.dorso, m = bola(24 * b, o.manto ?? 32, 22 * b, D, o.ventre, { corte: -0.75, manchas: 0.55, tom: o.listra, seg: 32 }); m.position.set(-6, 13, 0); m.rotation.z = 0.28; corpo(g, m);
  const testa = bola(17, 13, 19, D, o.ventre, { corte: -0.6 }); testa.position.set(9, 9, 0); corpo(g, testa);
  for (const s of [-1, 1]) { const p = bola(5.6, 5, 5, D, D); p.position.set(18, 16, s * 11); g.add(p); olho(g, 21, 17.500, s * 13, 3.4, o.olho); g.add(peca(new THREE.BoxGeometry(1.4, 4.6, 1.2), liso('#120c0c'), 24, 17.5, s * 14)); }
  const N = o.bracos ?? 8;
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) / N * TAU, k = V(cos(a), 0, sin(a)), l = V(-sin(a), 0, cos(a)), ergue = (o.ergue ?? 0) * (i % 2 ? 1 : 0.55), fz = f + i * 0.31, len = o.longo ?? 44;
    const path = (t) => k.clone().multiplyScalar(14 + len * t - ergue * 0.34 * t * t).addScaledVector(l, 9 * sin(TAU * (t * 0.85 + fz)) * t).add(V(0, 2 + ergue * suave(t * 1.1) + 5 * sin(PI * t) * (ergue ? 1 : 1.3) + 3 * sin(TAU * (fz + t)) * t, 0)), raio = (t) => 6.4 * (1 - t * 0.86);
    corpo(g, tubo(path, raio, (t, up) => cor(up < -0.2 ? o.ventre : D).lerp(cor(o.listra), up > -0.2 && sin(t * 40) > 0.6 ? 0.5 : 0), { N: 34, M: 10, ref: l }));
    if (o.ergue) for (let j = 2; j < 11; j++) { const e = eixos(path, j / 12, l), r = raio(j / 12); g.add(peca(new THREE.SphereGeometry(r * 0.34, 6, 5), liso(o.ventosa ?? o.ventre), ...e.p.clone().addScaledVector(e.U, -r * 0.9).toArray())); }
    if (o.festa) { const e = path(0.97); g.add(peca(new THREE.SphereGeometry(3.4, 10, 8), luz(o.festa[i % o.festa.length], 1.3), e.x, e.y + 2.5, e.z)); }
  }
  if (o.festa) { // chapéu de festa
    const h = new THREE.Group(); h.position.set(-14, 42, 0); h.rotation.z = 0.32; h.add(tubo((t) => V(0, 22 * t, 0), (t) => 9.5 * (1 - t) + 0.3, (t, u, a) => cor(sin(t * 16 + a * 2) > 0 ? '#c9442f' : '#e8c867'), { N: 24, M: 24 })); h.add(peca(new THREE.SphereGeometry(3, 10, 8), luz('#ffe08a', 1.2), 0, 23, 0)); h.add(peca(new THREE.TorusGeometry(9.500, 1.5, 8, 24), liso('#f0e6cc'))); h.children.at(-1).rotation.x = PI / 2; g.add(h);
  } else if (o.espinho) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.add(ponta(V(-13 + 12 * cos(a), 37, 12 * sin(a)), V(cos(a) * 0.7 - 0.3, 1, sin(a) * 0.7), 10, 2.2, liso(o.espinho))); }
  return g;
};

// ===== Escaravelho =====
const escaravelho = (o) => (f) => {
  const g = new THREE.Group(), y = 5 + sin(TAU * f), ab = bola(31, 19, 24, o.dorso, o.ventre, { corte: -0.45, rough: 0.28, seg: 32 }); ab.position.set(-13, y, 0); corpo(g, ab);
  g.add(tubo((t) => { const w = 0.1 + t * (PI - 0.2); return V(-13 - 31.3 * cos(w), y + 19.5 * sin(w), 0); }, () => 0.9, () => cor(o.ventre), { N: 24, M: 6 }));
  for (const s of [-1, 1]) for (let i = 1; i < 4; i++) g.add(tubo((t) => { const w = 0.35 + t * (PI - 0.7), k = i * 0.23; return V(-13 - 31.2 * cos(w) * Math.sqrt(1 - k * k), y + 19.3 * sin(w) * Math.sqrt(1 - k * k), s * 24.4 * k); }, () => 0.7, () => cor(o.listra), { N: 20, M: 6 }));
  const tx = bola(14, 14, 20, o.listra, o.ventre, { corte: -0.4, rough: 0.3 }); tx.position.set(20, y, 0); corpo(g, tx);
  const c = bola(10, 8, 11, o.dorso, o.ventre, { rough: 0.3 }); c.position.set(35, y + 1, 0); g.add(c);
  g.add(curvo([V(38, y + 7, 0), V(50, y + 17, 0), V(57, y + 31, 0)], 3.2, o.dorso, o.chifre)); g.add(curvo([V(20, y + 13, 0), V(29, y + 24, 0), V(42, y + 27, 0)], 2.8, o.listra, o.chifre));
  for (const s of [-1, 1]) {
    olho(g, 41, y + 4, s * 7.5, 2, o.olho); g.add(curvo([V(42, y - 1, s * 5), V(53, y - 1, s * 8), V(57, y, s * 1.5)], 2.4, o.dorso, o.chifre));
    for (let i = 0; i < 3; i++) { const x = 19 - i * 17, r = sin(TAU * (f + i / 3 + (s > 0 ? 0.5 : 0))) * 6; g.add(curvo([V(x, y + 2, s * 18), V(x + r * 0.5 + 3 - i * 4, y + 12, s * 33), V(x + r + 5 - i * 7, 0, s * 45)], 3.2, o.ventre, o.dorso)); }
  }
  return g;
};

// ===== Fera vulcânica: réptil baixo com placas de basalto e fendas de lava =====
const fera = (o) => (f) => {
  const g = new THREE.Group(), path = (t) => V(-66 + 92 * t, 4 + 1.5 * sin(TAU * f), sin(TAU * (t * 0.9 + f)) * 13 * (1 - t) ** 1.2), raio = (t) => { const k = (0.1 + 0.9 * sin(PI * min(1, t * 0.62 + 0.02)) ** 0.8) * (1 - 0.6 * suave((t - 0.8) * 5)); return [13 * k, 18 * k]; };
  corpo(g, tubo(path, raio, (t, up, a) => cor(up > 0 && (abs(sin(t * 46 + sin(a * 3) * 1.4)) < 0.17) ? o.lava : o.dorso).lerp(cor(o.ventre), up < -0.1 ? 0.5 : 0), { N: 90, M: 22, mat: pele(0.8) }));
  for (let i = 0; i < 12; i++) { const t = 0.1 + i * 0.075, e = eixos(path, t, Z), r = raio(t); for (const s of [-0.45, 0.45]) { const h = 5 + 9 * sin(PI * t); g.add(ponta(e.p.clone().addScaledVector(e.U, r[0] * 0.8).addScaledVector(e.S, r[1] * s), V(-0.5, 1, s * 0.7), h, h * 0.38, liso(o.nada, 0.9), 4)); } }
  for (let i = 0; i < 7; i++) { const t = 0.3 + i * 0.09, p = path(t), r = raio(t); g.add(peca(new THREE.SphereGeometry(2.6, 8, 6), luz(o.lava, 1.6), p.x, p.y + r[0] * 0.95, p.z)); }
  const c = new THREE.Group(), cr = pedra(16, 9, 13, o.dorso, o.nada, 3), fo = pedra(17, 5, 9, o.dorso, o.nada, 5), q = pedra(17, 3.4, 8, o.nada, o.dorso, 8), ab = 0.16 + 0.1 * sin(TAU * f); fo.position.set(17, 1, 0); q.position.set(15, -5, 0); q.rotation.z = -ab;
  const goela = peca(new THREE.SphereGeometry(1, 12, 8), luz(o.lava, 1.1), 14, -2, 0); goela.scale.set(13, 2.6, 6); c.add(cr, fo, q, goela);
  for (const s of [-1, 1]) { olho(c, 9, 7, s * 8, 2.3, o.olho); c.add(curvo([V(-5, 6, s * 8), V(-13, 15, s * 13), V(-9, 26, s * 14)], 3.2, o.nada, '#c8b494')); for (let i = 0; i < 4; i++) c.add(ponta(V(14 + i * 5, -1, s * (7 - i * 0.8)), V(0, -1, 0), 4.5, 1.2, liso('#e6d8b8')));
    const pt = bola(11, 6, 8, o.dorso, o.ventre); pt.position.set(8, 2, s * 24); pt.rotation.y = s * (0.4 + 0.25 * sin(TAU * f)); corpo(g, pt); }
  c.position.copy(path(1)).add(V(7, 6, 0)); g.add(c); return g;
};

// ===== Colossos: gigantes de pedra que saem do mar até a cintura =====
const colosso = (o) => (f) => {
  const g = new THREE.Group(), y = 2 * sin(TAU * f), P = (rx, ry, rz, x, yy, z, s) => { const m = pedra(rx, ry, rz, o.pedra, o.pedra2, s); m.position.set(x, yy + y, z); return m; };
  corpo(g, P(17, 17, 22, 0, 4, 0, 1)); g.add(P(20, 18, 29, 1, 27, 0, 2), P(9, 8, 9, 5, 46, 0, 3));
  const c = P(11, 12, 10.5, 10, 56, 0, 4); g.add(c); g.add(P(7, 3.4, 10.5, 16, 61, 0, 5)); g.add(P(7, 4, 8, 15, 48.5, 0, 6));
  for (const s of [-1, 1]) {
    olho(g, 20.5, 56.500 + y, s * 4.2, 2.3, o.brilho); const w = sin(TAU * f + (s > 0 ? PI : 0)), om = V(1, 38 + y, s * 32), cot = V(14 + w * 3, 23 + y, s * 47), mao = V(38 + w * 5, 12 + y + w * 4, s * 36);
    g.add(P(14, 13, 13, 1, 39, s * 31, 7 + s)); const br = (a, b, r, sd) => { const d = b.clone().sub(a), m = pedra(r, d.length() / 2 + r * 0.5, r, o.pedra, o.pedra2, sd); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; };
    corpo(g, br(om, cot, 8.5, 11 + s)); corpo(g, br(cot, mao, 9, 14 + s)); const m = pedra(11, 10, 10.5, o.pedra2, o.pedra, 17 + s); m.position.copy(mao); corpo(g, m);
    for (let i = 0; i < 3; i++) g.add(ponta(V(-4 - i * 3, 47 - i * 6 + y, s * (30 + i * 2)), V(-0.4, 1, s * 0.6), 15 - i * 3, 4, liso(o.espinho), 5));
  }
  for (let i = 0; i < 9; i++) { // rachaduras acesas no peito
    const a = -1.1 + i * 0.275, yy = 24 + 9 * sin(i * 2.2), m = peca(new THREE.BoxGeometry(1.8, 8 + 4 * rnd(i), 2), luz(o.brilho, 1.7), 2 + 19.5 * cos(a), yy + y, 27 * sin(a)); m.rotation.set(rnd(i) * 2 - 1, -a, 0); g.add(m);
  }
  if (o.coroa) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.add(ponta(V(9 + 8 * cos(a), 64 + y, 8 * sin(a)), V(cos(a) * 0.35, 1, sin(a) * 0.35), 15, 2.6, i % 2 ? liso(o.coroa) : luz(o.brilho, 1.3), 5)); }
  if (o.raios) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.floor(f * 4) * 0.9, p = [V(26 * cos(a), 48 + y, 34 * sin(a))]; for (let j = 1; j < 5; j++) p.push(p[j - 1].clone().add(V(6 * (rnd(i * 5 + j + Math.floor(f * 8)) - 0.5), -8, 8 * (rnd(i * 7 + j) - 0.5)))); for (let j = 1; j < 5; j++) { const d = p[j].clone().sub(p[j - 1]), m = peca(new THREE.CylinderGeometry(0.8, 0.8, d.length(), 5), luz(o.brilho, 2), ...p[j].clone().add(p[j - 1]).multiplyScalar(0.5).toArray()); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.castShadow = false; g.add(m); } }
  return g;
};

// ===== Espírito das dunas: redemoinho com máscara =====
const espirito = (o) => (f) => {
  const g = new THREE.Group(), larg = (h) => 7 + 14 * h ** 1.3;
  for (let i = 0; i < 9; i++) for (const q of [0, PI]) { // faixas de areia girando
    const h0 = i / 9; g.add(tubo((t) => { const a = q + t * 3.6 + i * 0.9 + TAU * f, h = h0 + t * 0.09, r = larg(h); return V(r * cos(a) + 5 * sin(TAU * (h + f)), 2 + 62 * h, r * sin(a)); }, (t) => 4.6 * sin(PI * t) + 0.4, () => cor(i % 2 ? o.dorso : o.listra), { N: 26, M: 8, ref: V(0, 1, 0) }));
  }
  const nu = bola(9, 27, 9, o.ventre, o.brilho); nu.position.y = 32; g.add(nu);
  const x = 5 * sin(TAU * f) * 0.5, m = bola(9, 15, 12.5, o.mascara, o.mascara2, { rough: 0.35 }); m.position.set(16 + x, 72, 0); m.rotation.z = -0.12; g.add(m);
  for (const s of [-1, 1]) { const e = peca(new THREE.SphereGeometry(1, 10, 8), luz(o.brilho, 2), 24 + x, 74, s * 5); e.scale.set(1.6, 1.8, 3.2); e.rotation.x = s * 0.35; g.add(e); g.add(curvo([V(14 + x, 81, s * 8), V(8, 92, s * 17), V(16, 103, s * 15)], 3, o.mascara2, o.mascara));
    g.add(curvo([V(4, 50, s * 16), V(20, 42 + 4 * sin(TAU * f), s * 42), V(41, 38 - 4 * sin(TAU * f), s * 31)], 6, o.dorso, o.listra)); }
  const l = peca(new THREE.BoxGeometry(2, 9, 2), luz(o.brilho, 1.4), 24.5 + x, 64, 0); g.add(l);
  for (let i = 0; i < 16; i++) { const a = i * 2.4 + TAU * f, r = 36 + 9 * rnd(i); g.add(peca(new THREE.SphereGeometry(1 + 1.3 * rnd(i + 5), 6, 5), liso(o.listra), r * cos(a), 6 + 56 * rnd(i + 9), r * sin(a))); }
  return g;
};

// ===== Soberanos: manto de tentáculos, coroa e arma =====
const soberano = (o) => (f) => {
  const g = new THREE.Group(), b = 1.6 * sin(TAU * f), M = cor(o.manto), M2 = cor(o.manto2);
  for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, k = V(cos(a), 0, sin(a)), l = V(-sin(a), 0, cos(a)), fz = f + i * 0.27;
    corpo(g, tubo((t) => k.clone().multiplyScalar(11 + 37 * t ** 1.6).addScaledVector(l, 8 * sin(TAU * (t * 0.8 + fz)) * t).add(V(0, 27 * (1 - t) ** 1.5 + 2 + 5 * max(0, sin(TAU * (fz + t))) * t, 0)), (t) => 8 * (1 - t * 0.85), (t, up) => cor(up < -0.2 ? o.ventre : i % 2 ? o.manto : o.manto2), { N: 26, M: 10, ref: l })); }
  g.add(tubo((t) => V(0, 18 + 34 * t + b, 0), (t) => [15 - 3 * sin(PI * t * 0.9) + 3 * t, 17 - 3 * sin(PI * t) + 6 * t], (t, up) => M.clone().lerp(M2, sin(t * 26) > 0.2 ? 0.7 : 0.1), { N: 26, M: 20 }));
  for (let i = 0; i < 6; i++) { const w = V(15.5 - i * 0.5, 23 + i * 5 + b, 0); g.add(peca(new THREE.OctahedronGeometry(2.3), luz(o.brilho, 1.4), w.x, w.y, 0)); }
  const cap = tubo((t) => { const a = 0.75 + t * (TAU - 1.5); return V(-1 + 14 * cos(a), 51 + b, 18 * sin(a)); }, (t) => [2.2, 5 + 7 * sin(PI * t)], () => cor(o.gola), { N: 28, M: 10, ref: V(0, 1, 0) }); g.add(cap);
  const c = bola(9, 11.5, 8.6, o.pele, o.pele); c.position.set(4, 66 + b, 0); g.add(c); const cap2 = bola(10, 12, 10, o.gola, o.gola); cap2.position.set(0, 67.5 + b, 0); g.add(cap2);
  for (const s of [-1, 1]) { olho(g, 11.8, 67 + b, s * 3.6, 1.7, o.brilho); const w = 3 * sin(TAU * f + s);
    g.add(curvo([V(0, 50 + b, s * 17), V(9, 38 + b, s * 31), V(27, 42 + b + w, s * 31)], 6.4, o.manto2, o.pele)); g.add(bola(4.4, 4.4, 4.4, o.pele, o.pele)); g.children.at(-1).position.set(27, 42 + b + w, s * 31); }
  if (o.barba) for (let i = -2; i <= 2; i++) g.add(curvo([V(10, 60 + b, i * 2.6), V(17, 49 + b, i * 4 + 2 * sin(TAU * f + i)), V(15, 40 + b, i * 5)], 2.6, o.barba, o.barba));
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, k = i === 0 ? 1.5 : i % 2 ? 0.8 : 1.15; g.add(ponta(V(2 + 9.5 * cos(a), 74 + b, 9.5 * sin(a)), V(cos(a) * 0.4, 1, sin(a) * 0.4), 14 * k, 2.4, liso(o.coroa, 0.35), 5)); }
  g.add(peca(new THREE.TorusGeometry(9.8, 1.9, 8, 24), liso(o.coroa, 0.35), 2, 75 + b, 0)); g.children.at(-1).rotation.x = PI / 2;
  const w = 3 * sin(TAU * f + 1), arma = new THREE.Group(); arma.position.set(27, 42 + b + w, 31); arma.rotation.z = -0.12; // lança ou tridente na mão da frente
  arma.add(peca(new THREE.CylinderGeometry(1.5, 1.5, 74, 8), liso(o.cabo), 0, 4, 0)); for (const s of o.tridente ? [-1, 0, 1] : [0]) { arma.add(ponta(V(0, 40, s * 7), V(0, 1, 0), s ? 15 : 22, o.tridente ? 2.4 : 4.5, luz(o.brilho, 0.9), 5)); } if (o.tridente) arma.add(peca(new THREE.BoxGeometry(2.6, 2.6, 17), liso(o.coroa), 0, 40, 0)); g.add(arma);
  return g;
};

// ===== O elenco: uma arte por criatura de MONSTERS (shared/src/monsters.ts) =====
export const CRIATURAS = {
  serpe: serpe({ dorso: '#c2553f', ventre: '#ecd3a6', listra: '#7d2a28', nada: '#e8a04e', barba: '#a53a30', olho: '#ffe37a', crista: 'vela', chifres: 0, leque: true, alto: 34 }),
  abissal: serpe({ dorso: '#22405e', ventre: '#7f9fae', listra: '#122338', nada: '#2f7f94', barba: '#1a3450', olho: '#8ff2ff', crista: 'espinhos', chifres: 0, antena: '#8ff2ff', brilho: '#5fd8ee', alto: 34 }),
  neblina: serpe({ dorso: '#b9c6c4', ventre: '#eef2ea', listra: '#8397a0', nada: '#dfe9e6', barba: '#8fa4ac', olho: '#7fd0ff', crista: 'vela', cristaAlt: 14, chifres: 1, chifreAlto: 3, r: 7, alto: 46, voltas: 1.4 }),
  brasa: serpe({ dorso: '#33262a', ventre: '#d9662a', listra: '#e0561f', nada: '#f08a2c', barba: '#2a1a1c', olho: '#ffcf4a', crista: 'placas', cristaAlt: 12, chifres: 2, brilho: '#ff7a1f', aneis: 13, larg: 0.72 }),
  leviata: serpe({ dorso: '#2f5a4c', ventre: '#c8c79a', listra: '#1c3a33', nada: '#a08a4a', barba: '#3f4a34', olho: '#ffb03a', crista: 'placas', cristaAlt: 15, chifres: 3, r: 11, amp: 15, cab: 1.45, alto: 45, leque: true }),
  guardiao: serpe({ dorso: '#8fa9a4', ventre: '#e8e4cc', listra: '#d2b25a', nada: '#d9bc62', barba: '#6f8a88', olho: '#a6fff0', crista: 'espinhos', cristaAlt: 14, chifres: 3, chifre: '#e8cf78', brilho: '#a6fff0', r: 9.5, cab: 1.3, alto: 48 }),
  recifal: serpe({ dorso: '#2f8f7c', ventre: '#f0d8b0', listra: '#e07a5a', nada: '#ee7f63', barba: '#f2b25c', olho: '#fff08a', crista: 'coral', cristaAlt: 10, chifres: 1, chifre: '#f2a07a', alto: 36 }),
  trovao: serpe({ dorso: '#3b3f78', ventre: '#c5c8e6', listra: '#f0d850', nada: '#f0d850', barba: '#2a2c58', olho: '#fff6a0', crista: 'placas', cristaAlt: 13, chifres: 2, chifre: '#f6e680', brilho: '#ffe95a', aneis: 7, larg: 0.8, alto: 42 }),
  cinzenta: serpe({ dorso: '#7d7872', ventre: '#c9c1b2', listra: '#4c4845', nada: '#544e4a', barba: '#3f3a38', olho: '#ff8a3a', crista: 'espinhos', cristaAlt: 12, chifres: 2, chifre: '#2f2b2a', amp: 11, alto: 38 }),
  miragem: serpe({ dorso: '#d9ab5a', ventre: '#f6e6bc', listra: '#a8703a', nada: '#5fb7ae', barba: '#b98240', olho: '#4fe6d6', crista: 'vela', cristaAlt: 13, chifres: 1, chifre: '#5fb7ae', leque: true, aneis: 11, larg: 0.4, alto: 42 }),
  sombra: serpe({ dorso: '#1c1628', ventre: '#46385e', listra: '#0f0b18', nada: '#5a3f8a', barba: '#2a2040', olho: '#d28cff', crista: 'espinhos', cristaAlt: 16, chifres: 2, chifre: '#6a4fa0', brilho: '#b06cff', alto: 44 }),
  leviata_eclipse: serpe({ dorso: '#241a30', ventre: '#c98a3a', listra: '#100a18', nada: '#e0a040', barba: '#3a2a48', olho: '#ffd76a', crista: 'placas', cristaAlt: 17, chifres: 3, chifre: '#ffce6a', brilho: '#ffb63a', r: 11, amp: 15, cab: 1.5, alto: 48, leque: true }),
  enguia: enguia({ dorso: '#2b6a78', ventre: '#d8dfae', listra: '#15404c', nada: '#e6c84e', olho: '#fff07a', brilho: '#9dfbff' }),
  hidra: hidra({ cabecas: 3, dorso: '#5f7d3a', ventre: '#dcd19a', listra: '#36502a', nada: '#b5532f', barba: '#43582c', olho: '#ffd24a', chifres: 1 }),
  devoradora: devoradora({ dorso: '#2a2030', ventre: '#5a4456', listra: '#140e1a', nada: '#7a3040', olho: '#ff5a4a', brilho: '#a8ff8a' }),
  medusa: medusa({ dorso: '#c56a9e', ventre: '#f2c9d8', listra: '#8f3f7c', nada: '#e8a9c4', brilho: '#ffb8e0' }),
  couracada: tartaruga({ dorso: '#3f4a34', borda: '#6d6a48', placa: '#5d6b42', placa2: '#74784e', pele: '#7f8a5a', ventre: '#c6bd8c', listra: '#4a5636', olho: '#ffd86a', espinho: '#b8a878' }),
  tartaruga_dourada: tartaruga({ dorso: '#a8741f', borda: '#e0b040', placa: '#e6b93f', placa2: '#f4d774', pele: '#4f9a86', ventre: '#d9e6b8', listra: '#f0cf60', olho: '#fff3a8', brilho: '#fff0a0' }),
  orca: cetaceo({ dorso: '#1a222b', ventre: '#eef2f0', listra: '#8fa3ad', olho: '#bfe8ff', sela: true, mancha: true, vela: 26 }),
  narval: cetaceo({ dorso: '#7f939c', ventre: '#e6e8de', listra: '#3f5058', olho: '#20303a', pintas: true, presa: true, vela: 5, gordo: 0.95 }),
  baleia_lanternas: cetaceo({ dorso: '#35556e', ventre: '#d6dcc8', listra: '#5f86a0', olho: '#ffe9a0', pintas: true, gordo: 1.35, lanternas: ['#ff9a3a', '#ffd84a', '#ff6a4a', '#8fe06a'] }),
  polvo_festa: polvo({ dorso: '#8a4fa0', ventre: '#f0c4d8', listra: '#5f2f7a', olho: '#fff0a0', festa: ['#ff6a5a', '#ffd84a', '#6ae0a0', '#6ab8ff'], longo: 42 }),
  kraken: polvo({ dorso: '#7c2f35', ventre: '#d89a86', listra: '#4a171f', olho: '#ffd23a', ergue: 58, longo: 52, bracos: 10, manto: 36, espinho: '#c9a07a', ventosa: '#f0cdb8' }),
  escaravelho: escaravelho({ dorso: '#2f7f7a', ventre: '#5a3f22', listra: '#d0a23c', olho: '#ff7a4a', chifre: '#f0d890' }),
  vulcanica: fera({ dorso: '#3a3032', ventre: '#5f4238', nada: '#241d20', lava: '#ff6a1a', olho: '#ffd84a' }),
  colosso: colosso({ pedra: '#59646e', pedra2: '#38434e', espinho: '#8f9ba4', brilho: '#ffee7a', raios: true }),
  tita: colosso({ pedra: '#2c2536', pedra2: '#15111d', espinho: '#5a4a72', brilho: '#c56aff', coroa: '#4a3c60' }),
  senhor_fenda: colosso({ pedra: '#4a2c26', pedra2: '#251614', espinho: '#1c1210', brilho: '#ff5a1a', coroa: '#2a1816' }),
  espirito: espirito({ dorso: '#d6a65c', listra: '#a8773c', ventre: '#f2dca4', brilho: '#6ff5e0', mascara: '#efe0b8', mascara2: '#b8803a' }),
  rei_motim: soberano({ manto: '#24323c', manto2: '#3c5058', ventre: '#8a9a94', gola: '#1a2229', pele: '#7f9a94', barba: '#4f6a62', coroa: '#c9a040', brilho: '#7affc8', cabo: '#3a2a1c', tridente: true }),
  rainha_abismo: soberano({ manto: '#2a3f86', manto2: '#5f8fc6', ventre: '#c6e0ec', gola: '#dff2f6', pele: '#a8cede', coroa: '#e6f6ff', brilho: '#9ae6ff', cabo: '#7fa8c0' }),
};

// peças usadas também nos navios piratas (piratas.js) e nos mascotes (mascotes.js)
export { V, bola, corpo, curvo, eixos, lamina, liso, luz, olho, peca, pedra, pele, ponta, rnd, suave, tubo };
