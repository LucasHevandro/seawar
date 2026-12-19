// Ferramenta de desenvolvimento: gera sprites provisórios renderizando modelos 3D simples.
// Abra com o jogo rodando (npm run dev): http://localhost:5173/tools/bake.html
import * as THREE from 'three';
import { HARBOR as harbor, ISLANDS as islands } from '@seawar/shared';

// ===== Convenções (as mesmas do ASSETS.md) =====
const ELEVATION = 45;                                // inclinação da câmera, em graus
const K = Math.sin(ELEVATION * Math.PI / 180);       // achatamento do plano do mar na tela
const TAU = Math.PI * 2;

const statusEl = document.getElementById('status');
const say = (t) => statusEl.textContent += t + '\n';

// ===== Renderer / cena base =====
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const WATER = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)]; // corta tudo abaixo da linha d'água

function makeScene(shadowExtent) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdff1ff, 0x2a5566, 1.3));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.position.set(-260, 420, -200);          // sol vindo do alto, à esquerda e ao fundo
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent, near: 1, far: 1600 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.6;
  scene.add(sun);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.32 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.05; catcher.receiveShadow = true;
  catcher.userData.shadowCatcher = true;
  scene.add(catcher);
  return scene;
}

// Câmera ortográfica: 1 unidade do mundo = 1 pixel na horizontal; âncora = origem do mundo
function makeCamera(w, h, ax, ay) {
  const cam = new THREE.OrthographicCamera(-ax, w - ax, ay, -(h - ay), 1, 4000);
  const e = ELEVATION * Math.PI / 180;
  cam.position.set(0, Math.sin(e) * 1500, Math.cos(e) * 1500);
  cam.lookAt(0, 0, 0);
  return cam;
}

// ===== Texturas procedurais =====
function canvasTex(w, h, paint, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  return t;
}
const planks = (base, dark, rows) => canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < 60; i++) { // veios da madeira
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`;
      g.fillRect(Math.random() * w, r * rh + Math.random() * rh, 20 + Math.random() * 80, 1);
    }
    g.fillStyle = dark; g.fillRect(0, r * rh, w, 1.5);
    const off = (r * 137) % 160;
    for (let x = off; x < w; x += 160) g.fillRect(x, r * rh, 1.5, rh);
  }
});
const TEX = {
  hull: planks('#6d4325', 'rgba(25,12,4,0.85)', 9),
  deck: planks('#c79a62', 'rgba(70,40,15,0.6)', 10),
  light: planks('#e9e4da', 'rgba(0,0,0,0.12)', 4),
  canvas: canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#f3ead3'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,95,60,0.25)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  }),
  stripes: canvasTex(64, 256, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f2efe8' : '#c3332b'; g.fillRect(0, i * h / 8, w, h / 8); }
  }),
};

const std = (opts) => new THREE.MeshStandardMaterial({ clippingPlanes: WATER, roughness: 0.75, metalness: 0, ...opts });
// Materiais "pintáveis" recebem a cor do jogador; no render principal ficam claros/neutros
const paintable = (opts = {}) => { const m = std({ color: 0xf2f0ec, ...opts }); m.userData.paintable = true; return m; };

function mesh(geo, mat, cast = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }
function cyl(r1, r2, h, mat, seg = 10) { return mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); }
function between(a, b, r, mat) { // cilindro ligando dois pontos
  const v = new THREE.Vector3().subVectors(b, a), m = cyl(r, r, v.length(), mat, 8);
  m.position.copy(a).addScaledVector(v, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
  return m;
}

// ===== Navio (proa em +X) =====
function hullSections() {
  const out = [];
  for (let i = 0; i <= 44; i++) {
    const u = i / 44, x = -56 + u * 122;
    let halfW = u < 0.2 ? 13 + (u / 0.2) * 5 : u < 0.55 ? 18 : 18 * Math.pow(Math.cos((u - 0.55) / 0.45 * Math.PI / 2), 0.75);
    halfW = Math.max(halfW, 0.3);
    const deckY = 14 + 7 * Math.max(0, (0.16 - u) / 0.16) + 5 * Math.pow(Math.max(0, (u - 0.78) / 0.22), 2);
    const keelY = -10 + 14 * Math.max(0, (u - 0.86) / 0.14);
    out.push({ x, halfW, deckY, keelY });
  }
  return out;
}
function loft(sections, thetas, scale = 1, yLift = 0) {
  const pos = [], uv = [], idx = [], n = sections.length, m = thetas.length;
  sections.forEach((s, i) => thetas.forEach((th, j) => {
    const c = Math.abs(Math.cos(th));
    pos.push(s.x, s.keelY + (s.deckY - s.keelY) * (1 - c) + yLift, s.halfW * Math.sin(th) * scale);
    uv.push(i / (n - 1) * 4, j / (m - 1));
  }));
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + m;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const range = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

function sailGeo(width, height, bulge, rowsStripe) {
  const ws = 12, hs = 10, g = new THREE.PlaneGeometry(width, height, ws, hs), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i);
    const u = px / width + 0.5, v = py / height + 0.5;
    const b = bulge * Math.sin(Math.PI * u) * (0.55 + 0.45 * Math.sin(Math.PI * v));
    p.setXYZ(i, b, py, px);
  }
  g.computeVertexNormals();
  g.clearGroups();
  for (let iy = 0; iy < hs; iy++) g.addGroup(iy * ws * 6, ws * 6, rowsStripe.includes(iy) ? 1 : 0);
  return g;
}

function buildShip(phase) {
  const P = phase * TAU;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.rotation.z = Math.sin(P) * 0.025;           // arfagem
  body.rotation.x = Math.sin(P + 1.3) * 0.035;     // balanço lateral
  body.position.y = Math.sin(P * 2) * 0.6;

  const S = hullSections();
  const hullMat = std({ map: TEX.hull, side: THREE.DoubleSide, roughness: 0.85 });
  body.add(mesh(loft(S, range(-Math.PI / 2, Math.PI / 2, 18)), hullMat));
  // faixa pintável logo abaixo da amurada (dos dois lados)
  const band = paintable({ map: TEX.light, side: THREE.DoubleSide });
  body.add(mesh(loft(S, range(-Math.PI / 2, -1.2, 3), 1.015, 0.2), band, false));
  body.add(mesh(loft(S, range(1.2, Math.PI / 2, 3), 1.015, 0.2), band, false));
  // painel de popa
  const s0 = S[0], tr = new THREE.Shape();
  range(-Math.PI / 2, Math.PI / 2, 12).forEach((th, i) => {
    const c = Math.abs(Math.cos(th)), z = s0.halfW * Math.sin(th), y = s0.keelY + (s0.deckY - s0.keelY) * (1 - c);
    i ? tr.lineTo(z, y) : tr.moveTo(z, y);
  });
  const transom = mesh(new THREE.ShapeGeometry(tr), std({ map: TEX.hull, side: THREE.DoubleSide }));
  transom.rotation.y = -Math.PI / 2; transom.position.x = s0.x;
  body.add(transom);
  const top = new THREE.Group(); top.position.y = 5; body.add(top);
  // convés
  const deckShape = new THREE.Shape();
  S.forEach((s, i) => i ? deckShape.lineTo(s.x, s.halfW * 0.93) : deckShape.moveTo(s.x, s.halfW * 0.93));
  [...S].reverse().forEach((s) => deckShape.lineTo(s.x, -s.halfW * 0.93));
  const deck = mesh(new THREE.ShapeGeometry(deckShape), std({ map: TEX.deck }));
  deck.rotation.x = -Math.PI / 2; deck.position.y = 7.2;
  top.add(deck);
  // castelo de popa com janelas
  const castle = mesh(new THREE.BoxGeometry(17, 8.5, 24), std({ map: TEX.hull }));
  castle.position.set(-46, 11.2, 0); top.add(castle);
  const castleTop = mesh(new THREE.BoxGeometry(18, 1, 25.5), std({ map: TEX.deck }));
  castleTop.position.set(-46, 15.8, 0); top.add(castleTop);
  const glow = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb347, emissiveIntensity: 1.2, clippingPlanes: WATER });
  for (const z of [-7, 0, 7]) { const w = mesh(new THREE.BoxGeometry(0.6, 3, 3.5), glow, false); w.position.set(-55.2, 11.5, z); top.add(w); }
  // canhões
  const iron = std({ color: 0x1c1c1c, metalness: 0.6, roughness: 0.4 });
  for (const x of [-22, -8, 6, 20]) for (const side of [-1, 1]) {
    const c = cyl(1.3, 1.6, 7, iron, 8); c.rotation.x = Math.PI / 2;
    c.position.set(x, 8.3, side * 18.2); top.add(c);
  }
  // mastros, vergas e velas
  const wood = std({ color: 0x5a3a1f, roughness: 0.8 });
  const sailMat = [std({ map: TEX.canvas, side: THREE.DoubleSide, roughness: 0.95, emissive: 0x4a4434, emissiveIntensity: 0.9 }), paintable({ side: THREE.DoubleSide, roughness: 0.95, emissive: 0x3a3a3a, emissiveIntensity: 0.9 })];
  const billow = 1 + Math.sin(P) * 0.08;
  const masts = [
    { x: -36, h: 62, sails: [[26, 17, 22], [20, 13, 42]] },
    { x: -6,  h: 96, sails: [[46, 27, 30], [36, 21, 58], [26, 14, 80]] },
    { x: 26,  h: 80, sails: [[40, 23, 27], [31, 18, 51], [22, 12, 70]] },
  ];
  for (const m of masts) {
    const mast = cyl(1.0, 1.8, m.h, wood); mast.position.set(m.x, 7 + m.h / 2, 0); top.add(mast);
    m.sails.forEach(([w, h, y], k) => {
      const yard = cyl(0.7, 0.7, w + 5, wood, 6); yard.rotation.x = Math.PI / 2; yard.position.set(m.x + 1.2, 7 + y + h / 2, 0); top.add(yard);
      const stripeRows = k === 0 ? [5, 6] : [];
      const sail = mesh(sailGeo(w, h, 6.5 * billow, stripeRows), sailMat);
      sail.position.set(m.x + 1.4, 7 + y, 0); top.add(sail);
    });
  }
  const nest = cyl(4, 3.4, 3, wood, 12); nest.position.set(-6, 7 + 70, 0); top.add(nest);
  // gurupés e bujarrona
  const bsA = new THREE.Vector3(60, 12, 0), bsB = new THREE.Vector3(86, 22, 0);
  top.add(between(bsA, bsB, 1.1, wood));
  const jib = new THREE.BufferGeometry();
  jib.setAttribute('position', new THREE.Float32BufferAttribute([84, 21, 0, 27, 70, 0, 40, 16, 0], 3));
  jib.computeVertexNormals();
  top.add(mesh(jib, sailMat[0]));
  // cordame
  const rope = new THREE.LineBasicMaterial({ color: 0x2b1d12, transparent: true, opacity: 0.7, clippingPlanes: WATER });
  const pts = [];
  for (const m of masts) for (const side of [-1, 1]) for (const dx of [-8, 0, 8]) {
    pts.push(m.x, 7 + m.h * 0.92, 0, m.x + dx, 10, side * 17);
  }
  pts.push(-6, 7 + 96, 0, 26, 7 + 80, 0, 26, 7 + 80, 0, 86, 22, 0, -6, 7 + 96, 0, -36, 7 + 62, 0, -36, 7 + 62, 0, -54, 16, 0);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  top.add(new THREE.LineSegments(rg, rope));
  // bandeira tremulando no mastro principal (pintável)
  const fg = new THREE.PlaneGeometry(18, 11, 10, 4), fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i) - 9; // 0 no mastro, -18 na ponta
    fp.setZ(i, Math.sin(x * 0.45 + P * 2) * 2.2 * (-x / 18));
    fp.setX(i, x);
  }
  fg.computeVertexNormals();
  const flag = mesh(fg, paintable({ side: THREE.DoubleSide, roughness: 0.9 }), true);
  flag.position.set(-6, 7 + 96 + 3, 0); top.add(flag);
  return root;
}

// ===== Serpente (cabeça em +X) =====
function buildSerpent(phase) {
  const P = phase * TAU, root = new THREE.Group();
  const skin = std({ color: 0x2bb39a, roughness: 0.35, metalness: 0.15 });
  const belly = std({ color: 0x9be3c9, roughness: 0.5 });
  const fin = std({ color: 0x147563, roughness: 0.5, side: THREE.DoubleSide });
  const N = 14;
  for (let i = 0; i < N; i++) {
    const x = 34 - i * 6.2, z = Math.sin(P - i * 0.6) * (1.5 + i * 0.9);
    const y = Math.sin(P - i * 0.85) * 7 + 1 - i * 0.15;   // ondula entrando e saindo da água
    const r = 10.5 - i * 0.55;
    const seg = mesh(new THREE.SphereGeometry(r, 18, 12), i % 2 ? skin : skin); seg.position.set(x, y, z); root.add(seg);
    if (i > 0 && i < N - 2) {
      const spike = mesh(new THREE.ConeGeometry(2.2, 8, 6), fin); spike.position.set(x, y + r + 2, z); spike.rotation.z = 0.5; root.add(spike);
    }
  }
  // cabeça
  const hy = Math.sin(P) * 7 + 9, hz = Math.sin(P) * 1.5;
  const head = mesh(new THREE.SphereGeometry(11, 20, 14), skin); head.scale.set(1.55, 0.85, 1); head.position.set(44, hy, hz); root.add(head);
  const jaw = mesh(new THREE.SphereGeometry(8, 16, 10), belly); jaw.scale.set(1.6, 0.6, 0.9); jaw.position.set(46, hy - 5, hz); root.add(jaw);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xfff36b, emissive: 0xffe14a, emissiveIntensity: 2, clippingPlanes: WATER });
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(2.4, 10, 8), eyeMat, false); eye.position.set(52, hy + 4, hz + s * 6.5); root.add(eye);
    const horn = mesh(new THREE.ConeGeometry(2, 11, 6), fin); horn.position.set(38, hy + 9, hz + s * 5); horn.rotation.set(s * 0.4, 0, 1.0); root.add(horn);
    const side = mesh(new THREE.ConeGeometry(4, 16, 3), fin); side.position.set(30, 4, Math.sin(P) * 1.5 + s * 13); side.rotation.set(s * 1.3, 0, 0.3 + Math.sin(P * 2) * 0.2); root.add(side);
  }
  // anéis na água
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.35 * (1 - phase), depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(26 + phase * 22, 28.5 + phase * 22, 48), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.set(10, 0.2, 0); ring.scale.set(1.5, 1, 1); root.add(ring);
  return root;
}

// ===== Ilha =====
function seeded(seed) { let s = Math.abs(Math.round(seed)) % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
function buildIsland(is) {
  const r = seeded(is.x * 7 + is.y * 13), root = new THREE.Group();
  const k = [r() * TAU, r() * TAU, r() * TAU];
  const coast = (a) => 1 + 0.13 * Math.sin(a * 3 + k[0]) + 0.07 * Math.sin(a * 5 + k[1]) + 0.04 * Math.sin(a * 9 + k[2]);
  const peak = Math.min(70, is.r * 0.28);
  const NA = 120, NR = 30, pos = [], col = [], idx = [];
  const sand = new THREE.Color('#e9d39a'), wet = new THREE.Color('#bfa36b'), grassA = new THREE.Color('#6fb84f'), grassB = new THREE.Color('#2f7a2c'), rock = new THREE.Color('#8b8576');
  pos.push(0, peak, 0); col.push(grassB.r, grassB.g, grassB.b);
  for (let ir = 1; ir <= NR; ir++) {
    const t = ir / NR * 1.18;
    for (let ia = 0; ia < NA; ia++) {
      const a = ia / NA * TAU, rad = is.r * coast(a) * t;
      const n = Math.sin(a * 7 + ir) * 0.5 + Math.sin(a * 13 - ir * 0.7) * 0.5;
      let h = t < 1 ? peak * Math.pow(1 - t * t, 1.4) * (0.85 + 0.15 * n) + 2.5 : -12 * (t - 1) / 0.18 + 2.5 * (1 - (t - 1) / 0.18);
      if (t > 0.86 && t < 1) h = Math.min(h, 3 * (1 - (t - 0.86) / 0.14) + 0.6); // praia
      pos.push(Math.cos(a) * rad, h, Math.sin(a) * rad);
      let c;
      if (h < 1.2) c = wet; else if (h < 4.2) c = sand;
      else { c = grassA.clone().lerp(grassB, Math.min(1, h / peak + n * 0.15)); if (h > peak * 0.72 && n > 0.2) c = c.lerp(rock, 0.6); }
      col.push(c.r, c.g, c.b);
    }
  }
  for (let ia = 0; ia < NA; ia++) idx.push(0, 1 + ((ia + 1) % NA), 1 + ia);
  for (let ir = 1; ir < NR; ir++) for (let ia = 0; ia < NA; ia++) {
    const a = 1 + (ir - 1) * NA + ia, b = 1 + (ir - 1) * NA + (ia + 1) % NA, c = a + NA, d = b + NA;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  root.add(mesh(g, std({ vertexColors: true, roughness: 0.95, flatShading: false })));
  // água rasa turquesa e espuma
  const shallow = canvasTex(256, 256, (c, w, h) => {
    const grd = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(110,235,220,0.85)'); grd.addColorStop(0.75, 'rgba(60,200,210,0.45)'); grd.addColorStop(1, 'rgba(40,150,190,0)');
    c.fillStyle = grd; c.fillRect(0, 0, w, h);
  });
  shallow.wrapS = shallow.wrapT = THREE.ClampToEdgeWrapping;
  const sh = new THREE.Mesh(new THREE.CircleGeometry(is.r * 1.5, 64), new THREE.MeshBasicMaterial({ map: shallow, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.1; sh.renderOrder = -1; root.add(sh);
  const foamPts = [];
  for (let ia = 0; ia <= NA; ia++) { const a = ia / NA * TAU, rr = is.r * coast(a) * 1.02; foamPts.push(new THREE.Vector3(Math.cos(a) * rr, 0.4, Math.sin(a) * rr)); }
  const foam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(foamPts, true), 200, 1.6, 4, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
  foam.scale.y = 0.2; root.add(foam);
  // terreno: altura num ponto (para apoiar palmeiras e pedras)
  const heightAt = (a, t) => t < 0.86 ? peak * Math.pow(1 - t * t, 1.4) : 2;
  // palmeiras
  const trunkMat = std({ color: 0x7a5530, roughness: 0.9 }), leafMat = std({ color: 0x3f9a3a, roughness: 0.8, side: THREE.DoubleSide });
  const nPalms = Math.round(is.r / 11);
  for (let i = 0; i < nPalms; i++) {
    const a = r() * TAU, t = 0.2 + r() * 0.65, rad = is.r * coast(a) * t, s = 0.8 + r() * 0.6;
    const base = new THREE.Vector3(Math.cos(a) * rad, heightAt(a, t) - 1, Math.sin(a) * rad);
    const top = base.clone().add(new THREE.Vector3((r() - 0.5) * 10, 26 * s, (r() - 0.5) * 10));
    root.add(between(base, top, 1.4 * s, trunkMat));
    for (let j = 0; j < 7; j++) {
      const la = j / 7 * TAU + r(), leaf = new THREE.Shape();
      leaf.moveTo(0, 0); leaf.quadraticCurveTo(8 * s, 3.5 * s, 18 * s, 0); leaf.quadraticCurveTo(8 * s, -3.5 * s, 0, 0);
      const lm = mesh(new THREE.ShapeGeometry(leaf), leafMat);
      lm.position.copy(top); lm.rotation.set(-Math.PI / 2, 0, 0);
      const pivot = new THREE.Group(); pivot.position.copy(top); lm.position.set(0, 0, 0);
      lm.rotation.set(-Math.PI / 2 + 0.55, 0, 0); // folhas caídas
      pivot.add(lm); pivot.rotation.y = la; root.add(pivot);
    }
  }
  // pedras na praia
  const rockMat = std({ color: 0x8f8a7d, roughness: 1, flatShading: true });
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU, rad = is.r * coast(a) * (0.93 + r() * 0.1), s = 3 + r() * 5;
    const rk = mesh(new THREE.DodecahedronGeometry(s, 0), rockMat); rk.scale.y = 0.6;
    rk.position.set(Math.cos(a) * rad, 1, Math.sin(a) * rad); rk.rotation.set(r() * 3, r() * 3, 0); root.add(rk);
  }
  return { root, peak };
}

// ===== Porto =====
function buildHarbor(h) {
  const outer = new THREE.Group(), root = new THREE.Group();
  root.scale.setScalar(1.5); outer.add(root);
  const plankMat = std({ map: TEX.deck, roughness: 0.9 }), postMat = std({ color: 0x4a2f18 });
  const pier = (x, z, w, d) => {
    const p = mesh(new THREE.BoxGeometry(w, 2, d), plankMat); p.position.set(x, 5, z); root.add(p);
    for (let px = x - w / 2 + 3; px <= x + w / 2 - 3; px += 14) for (const pz of [z - d / 2 + 2, z + d / 2 - 2]) {
      const post = cyl(1.3, 1.3, 9, postMat, 6); post.position.set(px, 2, pz); root.add(post);
    }
  };
  pier(0, 0, 68, 68);
  pier(-77, 0, 86, 18); pier(77, 0, 86, 18); pier(0, -77, 18, 86); pier(0, 77, 18, 86);
  // farol
  const tower = cyl(10, 15, 64, std({ map: TEX.stripes, roughness: 0.6 }), 24); tower.position.set(0, 6 + 32, 0); root.add(tower);
  const balcony = cyl(14, 14, 2, std({ color: 0x333333, metalness: 0.5 }), 24); balcony.position.set(0, 71, 0); root.add(balcony);
  const lamp = cyl(7, 7, 9, new THREE.MeshStandardMaterial({ color: 0xffe6a0, emissive: 0xffc94a, emissiveIntensity: 2.2, clippingPlanes: WATER }), 16);
  lamp.position.set(0, 76.5, 0); root.add(lamp);
  const cap = mesh(new THREE.ConeGeometry(10, 10, 16), std({ color: 0xb3261e })); cap.position.set(0, 86, 0); root.add(cap);
  // caixotes e barris
  const crate = std({ map: TEX.hull, color: 0xc89a60 }), barrel = std({ color: 0x7b4a22 });
  [[22, 20], [26, 14], [-24, 22], [20, -24]].forEach(([x, z], i) => { const c = mesh(new THREE.BoxGeometry(7, 7, 7), crate); c.position.set(x, 9.5, z); c.rotation.y = i; root.add(c); });
  [[-22, -20], [-26, -14], [-18, -26], [96, 4], [-100, -4]].forEach(([x, z]) => { const b = cyl(3.2, 3.2, 8, barrel, 12); b.position.set(x, 10, z); root.add(b); });
  // boias
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, b = mesh(new THREE.SphereGeometry(6, 14, 10), std({ color: i % 2 ? 0xe94f37 : 0xf6f7eb, roughness: 0.4 }));
    b.position.set(Math.cos(a) * h.r, 1.5, Math.sin(a) * h.r); outer.add(b);
  }
  return outer;
}

// ===== Render de folhas =====
function grab(scene, cam, w, h) {
  renderer.setSize(w, h, false);
  renderer.render(scene, cam);
  return renderer.domElement;
}
// Passada da máscara: pintável = branco, resto = preto (oclusão), sem sombras
function maskMode(root, on) {
  root.traverse((o) => {
    if (!o.material) return;
    if (on) {
      o.userData.mat = o.material;
      const conv = (m) => new THREE.MeshBasicMaterial({ color: m.userData?.paintable ? 0xffffff : 0x000000, side: m.side, clippingPlanes: WATER });
      if (o.isLineSegments) o.material = new THREE.LineBasicMaterial({ color: 0x000000, clippingPlanes: WATER });
      else o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    } else o.material = o.userData.mat;
  });
}
function lumToAlpha(canvas) {
  const g = canvas.getContext('2d'), d = g.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const a = d.data[i] * d.data[i + 3] / 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = a;
  }
  g.putImageData(d, 0, 0);
  return canvas;
}

async function bakeDirectional({ build, frameW, frameH, anchorX, anchorY, directions, frames, mask, shadowExtent }) {
  const sheet = document.createElement('canvas'); sheet.width = frameW * frames; sheet.height = frameH * directions;
  const sg = sheet.getContext('2d');
  let mSheet, mg;
  if (mask) { mSheet = document.createElement('canvas'); mSheet.width = sheet.width; mSheet.height = sheet.height; mg = mSheet.getContext('2d'); }
  const scene = makeScene(shadowExtent), cam = makeCamera(frameW, frameH, anchorX, anchorY);
  const catcher = scene.children.find((o) => o.userData.shadowCatcher);
  for (let f = 0; f < frames; f++) {
    const model = build(f / frames);
    scene.add(model);
    for (let d = 0; d < directions; d++) {
      model.rotation.y = -d / directions * TAU;     // direção d: proa girando no sentido horário da tela
      sg.drawImage(grab(scene, cam, frameW, frameH), f * frameW, d * frameH);
      if (mask) {
        maskMode(model, true); catcher.visible = false;
        mg.drawImage(grab(scene, cam, frameW, frameH), f * frameW, d * frameH);
        maskMode(model, false); catcher.visible = true;
      }
    }
    scene.remove(model);
    model.traverse((o) => { o.geometry?.dispose(); });
    await new Promise((r) => setTimeout(r)); // deixa a página respirar
  }
  return { sheet, mask: mask ? lumToAlpha(mSheet) : null };
}
function bakeStatic(root, w, h, ax, ay, shadowExtent) {
  const scene = makeScene(shadowExtent); scene.add(root);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(grab(scene, makeCamera(w, h, ax, ay), w, h), 0, 0);
  return c;
}

// ===== Salvar =====
const toBlob = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));
async function save(name, body) {
  const r = await fetch('/dev/save-asset?name=' + encodeURIComponent(name), { method: 'POST', body });
  if (!r.ok) throw new Error(`${name}: ${r.status} ${await r.text()}`);
  say(`✔ ${name}${body.size ? ` (${(body.size / 1024).toFixed(0)} KB)` : ''}`);
}
function preview(label, c, cropW, cropH) {
  const d = document.createElement('div'); d.className = 'sheet';
  const v = document.createElement('canvas'); v.width = cropW || c.width; v.height = cropH || c.height;
  v.getContext('2d').drawImage(c, 0, 0);
  const s = document.createElement('small'); s.textContent = `${label} — ${c.width}×${c.height}`;
  d.append(v, s); document.getElementById('previews').append(d);
}

document.getElementById('go').onclick = async (e) => {
  e.target.disabled = true; statusEl.textContent = ''; document.getElementById('previews').innerHTML = '';
  try {
    const sprites = {};

    say('Renderizando navio (32 direções × 8 quadros + máscara)…');
    const ship = { frameW: 224, frameH: 216, anchorX: 112, anchorY: 128, directions: 32, frames: 8 };
    const s = await bakeDirectional({ ...ship, build: buildShip, mask: true, shadowExtent: 160 });
    await save('sloop.png', await toBlob(s.sheet)); await save('sloop_mask.png', await toBlob(s.mask));
    preview('sloop.png (recorte)', s.sheet, ship.frameW * 4, ship.frameH * 8);
    preview('sloop_mask.png (recorte)', s.mask, ship.frameW * 4, ship.frameH * 8);
    sprites.sloop = { type: 'directional', image: 'sloop.png', mask: 'sloop_mask.png', ...ship, fps: 6, scale: 1 };

    say('Renderizando serpente (32 direções × 12 quadros)…');
    const serp = { frameW: 176, frameH: 144, anchorX: 88, anchorY: 84, directions: 32, frames: 12 };
    const sp = await bakeDirectional({ ...serp, build: buildSerpent, shadowExtent: 120 });
    await save('serpent.png', await toBlob(sp.sheet));
    preview('serpent.png (recorte)', sp.sheet, serp.frameW * 4, serp.frameH * 6);
    sprites.serpent = { type: 'directional', image: 'serpent.png', ...serp, fps: 10, scale: 1 };

    say('Renderizando ilhas e porto…');
    for (let i = 0; i < islands.length; i++) {
      const is = islands[i], { root, peak } = buildIsland(is);
      const R = is.r * 1.5, w = Math.ceil(R * 2 + 20), top = Math.ceil(R * K + (peak + 40) * Math.cos(ELEVATION * Math.PI / 180) + 20);
      const h = Math.ceil(top + R * K + 20);
      const c = bakeStatic(root, w, h, w / 2, top, R + 60);
      await save(`island_${i}.png`, await toBlob(c));
      sprites[`island_${i}`] = { type: 'static', image: `island_${i}.png`, anchorX: w / 2, anchorY: top, scale: 1 };
      if (i === 1) preview(`island_${i}.png`, c);
    }
    const HR = harbor.r + 30, hw = Math.ceil(HR * 2), htop = Math.ceil(HR * K + 140 * Math.cos(ELEVATION * Math.PI / 180) + 20), hh = Math.ceil(htop + HR * K + 20);
    const hc = bakeStatic(buildHarbor(harbor), hw, hh, hw / 2, htop, HR + 40);
    await save('harbor.png', await toBlob(hc));
    sprites.harbor = { type: 'static', image: 'harbor.png', anchorX: hw / 2, anchorY: htop, scale: 1 };
    preview('harbor.png', hc);

    const manifest = { version: Date.now(), projection: { elevation: ELEVATION },
      note: 'Gerado por tools/bake.html — substitua os PNGs pela arte final (veja ASSETS.md).', sprites };
    await save('manifest.json', new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }));
    say('\nPronto. Recarregue o jogo para ver os sprites em uso.');
  } catch (err) { say('✘ ' + err.message); console.error(err); }
  e.target.disabled = false;
};
