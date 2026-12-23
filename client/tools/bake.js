// Ferramenta de desenvolvimento: gera sprites provisórios renderizando modelos 3D simples.
// Abra com o jogo rodando (npm run dev): http://localhost:5173/tools/bake.html
import * as THREE from 'three';
import { FORT, ISLANDS as islands, MONSTERS } from '@seawar/shared';
import { CRIATURAS } from './criaturas.js';
import { MASCOTES, PET_SIZE } from './mascotes.js';
import { PIRATAS, enfeites, velaPirata } from './piratas.js';
import { ILHAS, forte, fortaleza, ilhaDeCla } from './lugares.js';
import { DESIGN_LOOKS, FIGURA_KEYS, enfeitesDesign, figuraDeProa, velaDesign } from './designs.js';
import { FORT_ART_KEYS, ISLAND_KEYS, ISLAND_SIZES } from '../src/ilhas.ts';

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
renderer.toneMappingExposure = 0.95; // luz de mar fechado: menos estourada

const WATER = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)]; // corta tudo abaixo da linha d'água

function makeScene(shadowExtent, fill = 0) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xc9ccc4, 0x2a3330, 1.15)); // céu nublado, reflexo do mar escuro
  const sun = new THREE.DirectionalLight(0xeedcbc, 2.3);
  sun.position.set(-260, 420, -200);          // sol vindo do alto, à esquerda e ao fundo
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent, near: 1, far: 1600 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.6;
  scene.add(sun);
  if (fill) { const l = new THREE.DirectionalLight(0xdfe8ea, fill); l.position.set(120, 260, 380); scene.add(l); } // criaturas: luz fraca de frente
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
    for (let i = 0; i < 6; i++) { // manchas de sal, limo e piche: madeira gasta
      const x = Math.random() * w, y = r * rh + Math.random() * rh, rad = 6 + Math.random() * 22;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad), tone = Math.random() < 0.5 ? '20,14,8' : Math.random() < 0.5 ? '200,196,180' : '60,72,40';
      grd.addColorStop(0, `rgba(${tone},${0.08 + Math.random() * 0.12})`); grd.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    const off = (r * 137) % 160;
    for (let x = off; x < w; x += 160) g.fillRect(x, r * rh, 1.5, rh);
  }
});
const TEX = {
  hull: planks('#4a3424', 'rgba(15,9,4,0.9)', 9),
  deck: planks('#8f7656', 'rgba(40,26,12,0.65)', 10),
  light: planks('#dcd6c8', 'rgba(0,0,0,0.16)', 4),
  canvas: canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#d6ccb2'; g.fillRect(0, 0, w, h); // lona crua, encardida
    g.strokeStyle = 'rgba(90,70,45,0.35)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let i = 0; i < 14; i++) { const x = Math.random() * w, y = Math.random() * h, r = 4 + Math.random() * 14; g.fillStyle = `rgba(80,62,40,${0.06 + Math.random() * 0.1})`; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(70,55,35,0.25)'; g.fillRect(w * 0.6, h * 0.55, 18, 14); // remendo
  }),
  stripes: canvasTex(64, 256, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d6d0c2' : '#7e2e24'; g.fillRect(0, i * h / 8, w, h / 8); }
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
// Cada modelo é uma especificação: comprimento/largura do casco, mastros, canhões e castelo.
// A chalupa usa exatamente as medidas originais (len 1, wid 1).
const SAILS_SLOOP = {
  fore: [[26, 17, 22], [20, 13, 42]],
  main: [[46, 27, 30], [36, 21, 58], [26, 14, 80]],
  mizzen: [[40, 23, 27], [31, 18, 51], [22, 12, 70]],
};
/** Velas empilhadas automaticamente pela altura do mastro (de baixo para cima). */
function autoSails(h, baseW) {
  const n = h > 112 ? 4 : h > 78 ? 3 : 2;
  const weights = [27, 21, 14, 10].slice(0, n), widths = [1, 0.78, 0.57, 0.42];
  const start = h * 0.31, avail = h * 0.97 - start, total = weights.reduce((a, b) => a + b, 0) + n;
  const out = []; let y = start;
  weights.forEach((w, k) => { const sh = avail * w / total; out.push([baseW * widths[k], sh, y]); y += sh + avail / total; });
  return out;
}
const SHIP_SPECS = {
  sloop: { len: 1, wid: 1, castle: 1, cannons: [-22, -8, 6, 20], rows: 1,
    masts: [{ x: -36, h: 62, sails: SAILS_SLOOP.fore }, { x: -6, h: 96, sails: SAILS_SLOOP.main }, { x: 26, h: 80, sails: SAILS_SLOOP.mizzen }] },
  escuna: { len: 0.9, wid: 0.8, castle: 0.75, cannons: [-14, 6], rows: 1,
    masts: [{ x: -22, h: 84, sails: autoSails(84, 34) }, { x: 18, h: 74, sails: autoSails(74, 30) }] },
  bergantim: { len: 1.12, wid: 1.12, castle: 1.1, cannons: [-30, -16, -2, 12, 26], rows: 1,
    masts: [{ x: -16, h: 104, sails: autoSails(104, 50) }, { x: 30, h: 94, sails: autoSails(94, 44) }] },
  fragata: { len: 1.32, wid: 1.15, castle: 1.2, cannons: [-44, -30, -16, -2, 12, 26, 40], rows: 1,
    masts: [{ x: -48, h: 84, sails: autoSails(84, 40) }, { x: -6, h: 118, sails: autoSails(118, 54) }, { x: 36, h: 102, sails: autoSails(102, 48) }] },
  galeao: { len: 1.48, wid: 1.34, castle: 1.6, cannons: [-40, -26, -12, 2, 16, 30], rows: 2,
    masts: [{ x: -66, h: 72, sails: autoSails(72, 34) }, { x: -32, h: 104, sails: autoSails(104, 52) },
            { x: 8, h: 126, sails: autoSails(126, 60) }, { x: 48, h: 108, sails: autoSails(108, 52) }] },
};
/** Tamanho do quadro do sprite de cada modelo, relativo à chalupa. */
const SHIP_FRAME = { sloop: 1, escuna: 1, bergantim: 1.15, fragata: 1.32, galeao: 1.52 };

function hullSections(len = 1, wid = 1) {
  const out = [];
  for (let i = 0; i <= 44; i++) {
    const u = i / 44, x = (-56 + u * 122) * len;
    let halfW = u < 0.2 ? 13 + (u / 0.2) * 5 : u < 0.55 ? 18 : 18 * Math.pow(Math.cos((u - 0.55) / 0.45 * Math.PI / 2), 0.75);
    halfW = Math.max(halfW * wid, 0.3);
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

/** Piratas braceiam as vergas conforme o rumo `a`: a cor e o emblema aparecem também de lado. */
function turn(model, a) {
  model.rotation.y = -a;
  model.traverse((o) => { if (o.userData.rig) o.rotation.y = -0.75 * Math.cos(a); });
}
/** Madeira tingida de cada frota pirata (uma textura por cor). */
const tinted = new Map();
const hullTex = (c) => { if (!tinted.has(c)) tinted.set(c, planks(c, 'rgba(8,5,3,0.9)', 9)); return tinted.get(c); };
/** Vela de junco: retângulo com ripas e a borda de trás em leque. */
function junkBattens(top, x, y, w, h, wood) { for (let i = 0; i <= 4; i++) { const b = cyl(0.55, 0.55, w + 2, wood, 5); b.rotation.x = Math.PI / 2; b.position.set(x + 4.6 * Math.sin(Math.PI * i / 4) + 0.6, y - h / 2 + h * i / 4, 0); top.add(b); } }

/** `look`: visual pirata (piratas.js); sem ele, o navio do jogador, com as partes pintáveis. */
function buildShip(phase, spec = SHIP_SPECS.sloop, look = null, figura = null) {
  const P = phase * TAU, L = spec.len, W = spec.wid, C = spec.castle;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.rotation.z = Math.sin(P) * 0.025;           // arfagem
  body.rotation.x = Math.sin(P + 1.3) * 0.035;     // balanço lateral
  body.position.y = Math.sin(P * 2) * 0.6;

  const S = hullSections(L, W);
  const stern = S[0].x, bow = S[S.length - 1].x;
  const hullMap = look ? hullTex(look.casco) : TEX.hull;
  const hullMat = std({ map: hullMap, side: THREE.DoubleSide, roughness: 0.85 });
  body.add(mesh(loft(S, range(-Math.PI / 2, Math.PI / 2, 18)), hullMat));
  // faixa pintável logo abaixo da amurada (dos dois lados)
  const band = look ? std({ map: TEX.light, color: look.faixa, side: THREE.DoubleSide }) : paintable({ map: TEX.light, side: THREE.DoubleSide });
  body.add(mesh(loft(S, range(-Math.PI / 2, -1.2, 3), 1.015, 0.2), band, false));
  body.add(mesh(loft(S, range(1.2, Math.PI / 2, 3), 1.015, 0.2), band, false));
  // painel de popa
  const s0 = S[0], tr = new THREE.Shape();
  range(-Math.PI / 2, Math.PI / 2, 12).forEach((th, i) => {
    const c = Math.abs(Math.cos(th)), z = s0.halfW * Math.sin(th), y = s0.keelY + (s0.deckY - s0.keelY) * (1 - c);
    i ? tr.lineTo(z, y) : tr.moveTo(z, y);
  });
  const transom = mesh(new THREE.ShapeGeometry(tr), std({ map: hullMap, side: THREE.DoubleSide }));
  transom.rotation.y = -Math.PI / 2; transom.position.x = s0.x;
  body.add(transom);
  const top = new THREE.Group(); top.position.y = 5; body.add(top);
  // convés
  const deckShape = new THREE.Shape();
  S.forEach((s, i) => i ? deckShape.lineTo(s.x, s.halfW * 0.93) : deckShape.moveTo(s.x, s.halfW * 0.93));
  [...S].reverse().forEach((s) => deckShape.lineTo(s.x, -s.halfW * 0.93));
  const deck = mesh(new THREE.ShapeGeometry(deckShape), std({ map: TEX.deck, color: look ? 0x9a8a78 : 0xffffff }));
  deck.rotation.x = -Math.PI / 2; deck.position.y = 7.2;
  top.add(deck);
  // castelo de popa com janelas (mais alto nos navios grandes)
  const cLen = 17 * Math.max(1, C * 0.9), cH = 8.5 * C, cx = stern + 1.5 + cLen / 2;
  const castle = mesh(new THREE.BoxGeometry(cLen, cH, 24 * W), std({ map: hullMap }));
  castle.position.set(cx, 7 + cH / 2, 0); top.add(castle);
  const castleTop = mesh(new THREE.BoxGeometry(cLen + 1, 1, 25.5 * W), std({ map: TEX.deck, color: look ? 0x9a8a78 : 0xffffff }));
  castleTop.position.set(cx, 7 + cH + 0.3, 0); top.add(castleTop);
  const glow = new THREE.MeshStandardMaterial({ color: look?.luzes ?? 0xb89a62, emissive: look?.luzes ?? 0x9a6a2a, emissiveIntensity: 0.6, clippingPlanes: WATER }); // lampião fraco
  const winRows = C > 1.3 ? [0.45, 0.8] : [0.55];
  for (const r of winRows) for (const z of [-7, 0, 7]) {
    const w = mesh(new THREE.BoxGeometry(0.6, 3, 3.5), glow, false); w.position.set(stern + 0.8, 7 + cH * r, z * W); top.add(w);
  }
  // canhões (uma ou duas fileiras por bordo)
  const iron = std({ color: 0x1c1c1c, metalness: 0.6, roughness: 0.4 });
  for (let row = 0; row < spec.rows; row++) for (const x of spec.cannons) for (const side of [-1, 1]) {
    const c = cyl(1.3, 1.6, 7, iron, 8); c.rotation.x = Math.PI / 2;
    c.position.set(x * L, 8.3 - row * 5.5, side * (18.2 * W - row * 0.6)); top.add(c);
  }
  // mastros, vergas e velas
  const wood = std({ color: 0x3e2c1e, roughness: 0.9 });
  const sailMat = [std({ map: TEX.canvas, side: THREE.DoubleSide, roughness: 0.95, emissive: 0x3a3428, emissiveIntensity: 0.55 }), paintable({ side: THREE.DoubleSide, roughness: 0.95, emissive: 0x2e2e2e, emissiveIntensity: 0.55 })];
  const billow = 1 + Math.sin(P) * 0.08;
  // `quebra`: mastro partido ao meio, sem as velas de cima
  const masts = [...spec.masts].sort((a, b) => a.x - b.x).map((m, i) => look?.quebra !== i ? { ...m } : { ...m, h: m.h * 0.45, sails: m.sails.slice(0, 1).map(([w, h, y]) => [w * 0.8, h * 0.8, y * 0.8]) });
  for (const [mi, m] of masts.entries()) {
    const mast = cyl(1.0, 1.8, m.h, wood); mast.position.set(m.x, 7 + m.h / 2, 0); top.add(mast);
    const rig = new THREE.Group(); rig.position.x = m.x; rig.userData.rig = !!look; top.add(rig); m.rig = rig;
    m.sails.forEach(([w, h, y], k) => {
      const yard = cyl(0.7, 0.7, w + 5, wood, 6); yard.rotation.x = Math.PI / 2; yard.position.set(1.2, 7 + y + h / 2, 0); rig.add(yard);
      const stripeRows = k === 0 ? [5, 6] : [];
      const junk = look?.estilo === 'junco';
      if (junk) junkBattens(rig, 1.4, 7 + y, w, h, wood);
      const sail = mesh(sailGeo(w, h, 6.5 * billow, stripeRows), look ? Array(2).fill((look.design ? velaDesign : velaPirata)(look, k < 2, mi + k)) : sailMat);
      sail.position.set(1.4, 7 + y, 0); rig.add(sail);
    });
  }
  const tallest = masts.reduce((a, b) => (b.h > a.h ? b : a)), fore = masts[masts.length - 1], aft = masts[0];
  const nest = cyl(4, 3.4, 3, wood, 12); nest.position.set(tallest.x, 7 + tallest.h * 0.73, 0); top.add(nest);
  // gurupés e bujarrona
  const bsA = new THREE.Vector3(bow - 6 * L, 12, 0), bsB = new THREE.Vector3(bow + 20 * L, 22, 0);
  top.add(between(bsA, bsB, 1.1, wood));
  const jib = new THREE.BufferGeometry();
  jib.setAttribute('position', new THREE.Float32BufferAttribute([bsB.x - 2, 21, 0, fore.x + 1, 7 + fore.h * 0.79, 0, fore.x + 14, 16, 0], 3));
  jib.computeVertexNormals();
  top.add(mesh(jib, look ? std({ color: look.vela, side: THREE.DoubleSide, roughness: 0.95 }) : sailMat[0]));
  // cordame: brandais dos mastros até a amurada e estais ligando os topos
  const rope = new THREE.LineBasicMaterial({ color: 0x2b1d12, transparent: true, opacity: 0.7, clippingPlanes: WATER });
  const pts = [];
  for (const m of masts) for (const side of [-1, 1]) for (const dx of [-8, 0, 8]) {
    pts.push(m.x, 7 + m.h * 0.92, 0, m.x + dx, 10, side * 17 * W);
  }
  for (let i = 0; i < masts.length - 1; i++) pts.push(masts[i].x, 7 + masts[i].h, 0, masts[i + 1].x, 7 + masts[i + 1].h, 0);
  pts.push(fore.x, 7 + fore.h, 0, bsB.x, bsB.y, 0, aft.x, 7 + aft.h, 0, stern + 2, 16, 0);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  top.add(new THREE.LineSegments(rg, rope));
  // bandeira tremulando no mastro mais alto (pintável)
  const fg = new THREE.PlaneGeometry(18, 11, 10, 4), fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i) - 9; // 0 no mastro, -18 na ponta
    fp.setZ(i, Math.sin(x * 0.45 + P * 2) * 2.2 * (-x / 18));
    fp.setX(i, x);
  }
  fg.computeVertexNormals();
  const flag = mesh(fg, look ? std({ color: look.bandeira, side: THREE.DoubleSide, roughness: 0.9 }) : paintable({ side: THREE.DoubleSide, roughness: 0.9 }), true);
  flag.position.set(tallest.x, 7 + tallest.h + 3, 0); top.add(flag);
  if (look) enfeites(top, look, phase, { bow, stern, W, L, masts, cx, cLen, cH });
  if (look?.design) enfeitesDesign(top, look, phase, { bow, stern, W, L, masts });
  if (figura) top.add(figuraDeProa(figura, { bow, W }));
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
  const sand = new THREE.Color('#b8a684'), wet = new THREE.Color('#7e6e52'), grassA = new THREE.Color('#5e6e3e'), grassB = new THREE.Color('#34442a'), rock = new THREE.Color('#6e6a60');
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
    grd.addColorStop(0, 'rgba(110,140,125,0.7)'); grd.addColorStop(0.75, 'rgba(80,110,100,0.38)'); grd.addColorStop(1, 'rgba(60,85,80,0)'); // água rasa barrenta
    c.fillStyle = grd; c.fillRect(0, 0, w, h);
  });
  shallow.wrapS = shallow.wrapT = THREE.ClampToEdgeWrapping;
  const sh = new THREE.Mesh(new THREE.CircleGeometry(is.r * 1.5, 64), new THREE.MeshBasicMaterial({ map: shallow, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.1; sh.renderOrder = -1; root.add(sh);
  const foamPts = [];
  for (let ia = 0; ia <= NA; ia++) { const a = ia / NA * TAU, rr = is.r * coast(a) * 1.02; foamPts.push(new THREE.Vector3(Math.cos(a) * rr, 0.4, Math.sin(a) * rr)); }
  const foam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(foamPts, true), 200, 1.6, 4, true),
    new THREE.MeshBasicMaterial({ color: 0xd8d6cc, transparent: true, opacity: 0.5 }));
  foam.scale.y = 0.2; root.add(foam);
  // terreno: altura num ponto (para apoiar palmeiras e pedras)
  const heightAt = (a, t) => t < 0.86 ? peak * Math.pow(1 - t * t, 1.4) : 2;
  // palmeiras
  const trunkMat = std({ color: 0x4e3e2c, roughness: 0.95 }), leafMat = std({ color: 0x3e5230, roughness: 0.9, side: THREE.DoubleSide });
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
  const rockMat = std({ color: 0x5e5a52, roughness: 1, flatShading: true });
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU, rad = is.r * coast(a) * (0.93 + r() * 0.1), s = 3 + r() * 5;
    const rk = mesh(new THREE.DodecahedronGeometry(s, 0), rockMat); rk.scale.y = 0.6;
    rk.position.set(Math.cos(a) * rad, 1, Math.sin(a) * rad); rk.rotation.set(r() * 3, r() * 3, 0); root.add(rk);
  }
  return { root, peak };
}

// ===== Porto =====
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

async function bakeDirectional({ build, frameW, frameH, anchorX, anchorY, directions, frames, mask, shadowExtent, fill, semSombra }) {
  const sheet = document.createElement('canvas'); sheet.width = frameW * frames; sheet.height = frameH * directions;
  const sg = sheet.getContext('2d');
  let mSheet, mg;
  if (mask) { mSheet = document.createElement('canvas'); mSheet.width = sheet.width; mSheet.height = sheet.height; mg = mSheet.getContext('2d'); }
  const scene = makeScene(shadowExtent, fill), cam = makeCamera(frameW, frameH, anchorX, anchorY);
  const catcher = scene.children.find((o) => o.userData.shadowCatcher); if (semSombra) catcher.visible = false;
  for (let f = 0; f < frames; f++) {
    const model = build(f / frames);
    scene.add(model);
    for (let d = 0; d < directions; d++) {
      turn(model, d / directions * TAU);     // direção d: proa girando no sentido horário da tela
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
/** Recorta um quadro da folha no contorno do que não é transparente (com margem). */
function cropToContent(sheet, sx, sy, w, h, pad) {
  const d = sheet.getContext('2d').getImageData(sx, sy, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] < 24) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
  c.getContext('2d').drawImage(sheet, sx + x0, sy + y0, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}
function bakeStatic(root, w, h, ax, ay, shadowExtent, fill = 0) {
  const scene = makeScene(shadowExtent, fill); scene.add(root);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(grab(scene, makeCamera(w, h, ax, ay), w, h), 0, 0);
  return c;
}

// ===== Salvar =====
// WebP: 4 a 5 vezes menor que PNG. Qualidade 1 no canvas é sem perda (máscaras de cor).
const toBlob = (c, lossless = false, q = 0.9) => new Promise((ok) => c.toBlob(ok, 'image/webp', lossless ? 1 : q));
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

// ===== Criaturas =====
/** Acima deste tamanho a folha é ampliada pelo jogo, para não pesar na memória. */
const MAX_BAKE = 1.6;
/** Força da luz de frente, para o rosto não sumir na sombra. */
const CREATURE_FILL = 1.7;
/** Medidas do quadro: o modelo inteiro, em qualquer direção, com a sombra. */
function creatureFrame(build, s, minR = 50) {
  let R = 0, H = 0;
  for (let f = 0; f < 8; f++) build(f / 8).traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    o.updateWorldMatrix(true, false); const p = o.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.y >= 0) { R = Math.max(R, Math.hypot(v.x, v.z)); H = Math.max(H, v.y); } }
  });
  const half = Math.ceil((Math.max(R, minR) + H * 0.62) * s) + 4, top = Math.ceil((R + H) * K * s) + 4, bottom = Math.ceil((Math.max(R, minR) + H * 0.48) * K * s) + 4;
  return { frameW: half * 2, frameH: top + bottom, anchorX: half, anchorY: top };
}
/** Menos degraus de transparência: a folha cai pela metade e a borda continua macia. */
function poucaTransparencia(c) {
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < d.data.length; i += 4) { const v = d.data[i]; d.data[i] = v > 239 ? 255 : Math.round(v / 20) * 20; }
  g.putImageData(d, 0, 0); return c;
}
/** Modelo de um inimigo, com 1 = tamanho da chalupa. O casco pirata vem de `sprite` em MONSTERS. */
function enemyModel(key) {
  if (CRIATURAS[key]) return CRIATURAS[key];
  const spec = SHIP_SPECS[MONSTERS[key].sprite];
  return (f) => { const ship = buildShip(f, spec, PIRATAS[key]), root = new THREE.Group(); ship.scale.setScalar(1 / spec.len); root.add(ship); return root; };
}
const ENEMIES = [...Object.keys(CRIATURAS), ...Object.keys(PIRATAS)];
async function bakeCreatures(sprites, only = ENEMIES) {
  for (const key of only) {
    const size = MONSTERS[key].scale ?? 1, s = Math.min(size, MAX_BAKE), model = enemyModel(key), ship = !CRIATURAS[key];
    const build = (f) => { const g = model(f), root = new THREE.Group(); g.scale.setScalar(s); root.add(g); return root; };
    const def = { ...creatureFrame(model, s), directions: 24, frames: ship ? 6 : 8 };
    const r = await bakeDirectional({ ...def, build, shadowExtent: def.frameW * 0.75, fill: CREATURE_FILL });
    await save(`${key}.webp`, await toBlob(poucaTransparencia(r.sheet), false, 0.76));
    preview(`${key}.webp (recorte)`, r.sheet, def.frameW * 2, def.frameH * 2);
    sprites[key] = { type: 'directional', image: `${key}.webp`, ...def, fps: ship ? 5 : 8, scale: +(size / s).toFixed(3), lazy: true };
  }
}
/** Só para olhar: uma tela com cada criatura em quatro direções, sem gravar nada. */
window.provaCriaturas = async (keys = ENEMIES, s = 1.3, dirs = [0, 3, 6, 15], f = 0.15) => {
  const cw = 300, ch = 250, cols = Math.max(1, Math.floor(1560 / (cw * dirs.length))), c = document.createElement('canvas');
  c.width = cw * dirs.length * cols; c.height = ch * Math.ceil(keys.length / cols); const g = c.getContext('2d'); g.fillStyle = '#2c5560'; g.fillRect(0, 0, c.width, c.height);
  keys.forEach((k, n) => {
    const x = n % cols * cw * dirs.length, y = Math.floor(n / cols) * ch, scene = makeScene(220, CREATURE_FILL), m = enemyModel(k)(f); m.scale.setScalar(s); scene.add(m);
    dirs.forEach((d, i) => { turn(m, d / 24 * TAU); g.drawImage(grab(scene, makeCamera(cw, ch, cw / 2, ch * 0.62), cw, ch), x + i * cw, y); });
    g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.fillText(k, x + 8, y + 18);
  });
  c.id = 'prova'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:9;width:' + Math.min(1600, c.width) + 'px'; document.getElementById('prova')?.remove(); document.body.append(c); return [c.width, c.height];
};
// ===== Mascotes =====
/** A folha sai maior que no jogo, para a câmera de perto não borrar. */
const PET_BAKE = 1.5;
async function bakePets(sprites, only = Object.keys(MASCOTES)) {
  for (const key of only) {
    const s = PET_SIZE * PET_BAKE, nome = `pet_${key}`, voa = key === 'papagaio'; // a sombra de quem voa é do jogo
    const build = (f) => { const g = MASCOTES[key](f), root = new THREE.Group(); g.scale.setScalar(s); root.add(g); return root; };
    const def = { ...creatureFrame(MASCOTES[key], s, 20), directions: 24, frames: 8 };
    const r = await bakeDirectional({ ...def, build, shadowExtent: def.frameW, fill: CREATURE_FILL, semSombra: voa });
    await save(`${nome}.webp`, await toBlob(poucaTransparencia(r.sheet), false, 0.82));
    const icon = await bakeDirectional({ ...creatureFrame(MASCOTES[key], 1.1, 20), build: (f) => { const g = MASCOTES[key](voa ? 0.2 : f), root = new THREE.Group(); g.scale.setScalar(1.1); root.add(g); return root; }, directions: 24, frames: 1, shadowExtent: 160, fill: CREATURE_FILL, semSombra: true });
    const fr = creatureFrame(MASCOTES[key], 1.1, 20), c = cropToContent(icon.sheet, 0, 3 * fr.frameH, fr.frameW, fr.frameH, 2), m = document.createElement('canvas'), e = Math.min(1, 112 / Math.max(c.width, c.height)); // miniatura quadrada
    m.width = m.height = 112; m.getContext('2d').drawImage(c, (112 - c.width * e) / 2, (112 - c.height * e) / 2, c.width * e, c.height * e);
    await save(`${nome}_icon.webp`, await toBlob(m, false, 0.88));
    preview(`${nome}.webp (recorte)`, r.sheet, def.frameW * 4, def.frameH * 3); preview(`${nome}_icon.webp`, m);
    sprites[nome] = { type: 'directional', image: `${nome}.webp`, ...def, fps: voa ? 14 : 7, scale: +(1 / PET_BAKE).toFixed(3), lazy: true };
  }
}
/** Só para olhar: cada mascote em algumas direções, sem gravar nada. */
window.provaMascotes = (s = 1.9, dirs = [0, 3, 6, 10, 17], f = 0.2, keys = Object.keys(MASCOTES)) => {
  const cw = 270, ch = 235, c = document.createElement('canvas'); c.width = cw * dirs.length; c.height = ch * keys.length;
  const g = c.getContext('2d'); g.fillStyle = '#2c5560'; g.fillRect(0, 0, c.width, c.height);
  keys.forEach((k, n) => { const scene = makeScene(260, CREATURE_FILL), m = MASCOTES[k](f); m.scale.setScalar(s); scene.add(m); dirs.forEach((d, i) => { turn(m, d / 24 * TAU); g.drawImage(grab(scene, makeCamera(cw, ch, cw / 2, ch * 0.7), cw, ch), i * cw, n * ch); }); });
  c.id = 'prova'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:9'; document.getElementById('prova')?.remove(); document.body.append(c); return [c.width, c.height];
};
document.getElementById('mascotes').onclick = async (e) => {
  e.target.disabled = true; statusEl.textContent = '';
  try {
    const m = await (await fetch('/assets/manifest.json', { cache: 'no-store' })).json();
    await bakePets(m.sprites, new URLSearchParams(location.search).get('so')?.split(',')); m.version = Date.now();
    await save('manifest.json', new Blob([JSON.stringify(m, null, 2)], { type: 'application/json' }));
    say('\nPronto. Recarregue o jogo para ver os mascotes.');
  } catch (err) { say('✘ ' + err.message); console.error(err); }
  e.target.disabled = false;
};
// ===== Designs e figuras de proa =====
const DESIGN_KEYS = Object.keys(DESIGN_LOOKS), HULLS = Object.keys(SHIP_SPECS);
/** Casco que só tapa: some da imagem, mas esconde o que está atrás dele. */
const TAPA = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, clippingPlanes: WATER });
/** Só a figura de proa, recortada pelo próprio navio. */
function soFigura(f, spec, key, look) {
  const root = buildShip(f, spec, look, key), dentro = new Set();
  root.traverse((o) => { if (o.userData.figura) o.traverse((x) => dentro.add(x)); });
  root.traverse((o) => { if (dentro.has(o)) return; if (o.isLineSegments) o.visible = false; else if (o.isMesh) { o.material = o.geometry.groups.length ? [TAPA, TAPA] : TAPA; o.castShadow = false; } });
  return root;
}
async function bakeFiguras(sprites) {
  for (const hull of HULLS) for (const key of FIGURA_KEYS) for (const sufixo of ['', '_d']) { // _d: navio com design (24 direções e velas braceadas)
    const spec = SHIP_SPECS[hull], look = sufixo ? DESIGN_LOOKS.elite_marfim : null, nome = `proa_${key}_${hull}${sufixo}`, F = SHIP_FRAME[hull];
    const def = { frameW: Math.round(224 * F), frameH: Math.round(216 * F), anchorX: Math.round(112 * F), anchorY: Math.round(128 * F), directions: sufixo ? 24 : 32, frames: 4 };
    const r = await bakeDirectional({ ...def, build: (f) => soFigura(f, spec, key, look), shadowExtent: 160 * F, fill: CREATURE_FILL, semSombra: true });
    await save(`${nome}.webp`, await toBlob(poucaTransparencia(r.sheet), false, 0.8));
    sprites[nome] = { type: 'directional', image: `${nome}.webp`, ...def, fps: 3, scale: 1, lazy: true };
  }
}
async function bakeDesigns(sprites, only = DESIGN_KEYS) {
  for (const k of only) for (const hull of HULLS) {
    const spec = SHIP_SPECS[hull], build = (f) => buildShip(f, spec, DESIGN_LOOKS[k]), nome = `dz_${k}_${hull}`;
    const def = { ...creatureFrame(build, 1), directions: 24, frames: 4 };
    const r = await bakeDirectional({ ...def, build, shadowExtent: def.frameW * 0.75, fill: 1.1 });
    await save(`${nome}.webp`, await toBlob(poucaTransparencia(r.sheet), false, 0.74));
    const c = cropToContent(r.sheet, 0, 2 * def.frameH, def.frameW, def.frameH, 2), m = document.createElement('canvas'), e = Math.min(1, 150 / c.width); m.width = Math.round(c.width * e); m.height = Math.round(c.height * e);
    m.getContext('2d').drawImage(c, 0, 0, m.width, m.height); await save(`${nome}_icon.webp`, await toBlob(m, false, 0.85));
    sprites[nome] = { type: 'directional', image: `${nome}.webp`, ...def, fps: 3, scale: 1, lazy: true };
  }
}
/** Só para olhar: designs (e a figura de proa) num casco, em algumas direções. */
window.provaDesigns = (keys = DESIGN_KEYS, hull = 'sloop', dirs = [2, 8, 20], s = 1, figura = null) => {
  const spec = SHIP_SPECS[hull], cw = Math.round(200 * spec.len * s), ch = Math.round(185 * spec.len * s), cols = Math.max(1, Math.floor(1560 / (cw * dirs.length))), c = document.createElement('canvas');
  c.width = cw * dirs.length * cols; c.height = ch * Math.ceil(keys.length / cols); const g = c.getContext('2d'); g.fillStyle = '#2c5560'; g.fillRect(0, 0, c.width, c.height);
  keys.forEach((k, n) => {
    const x = n % cols * cw * dirs.length, y = Math.floor(n / cols) * ch, scene = makeScene(260, 1.1), m = buildShip(0.15, spec, DESIGN_LOOKS[k] ?? null, DESIGN_LOOKS[k] ? figura : k); m.scale.setScalar(s); scene.add(m);
    dirs.forEach((d, i) => { turn(m, d / 24 * TAU); g.drawImage(grab(scene, makeCamera(cw, ch, cw / 2, ch * 0.68), cw, ch), x + i * cw, y); });
    g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(k, x + 6, y + 16);
  });
  c.id = 'prova'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:9;width:' + c.width + 'px'; document.getElementById('prova')?.remove(); document.body.append(c); return [c.width, c.height];
};
document.getElementById('designs').onclick = async (e) => {
  e.target.disabled = true; statusEl.textContent = '';
  try {
    const m = await (await fetch('/assets/manifest.json', { cache: 'no-store' })).json(), so = new URLSearchParams(location.search).get('so')?.split(',');
    if (!so || so.includes('proa')) await bakeFiguras(m.sprites);
    await bakeDesigns(m.sprites, so?.filter((k) => k !== 'proa')); m.version = Date.now();
    await save('manifest.json', new Blob([JSON.stringify(m, null, 2)], { type: 'application/json' }));
    say('\nPronto. Recarregue o jogo para ver os designs.');
  } catch (err) { say('✘ ' + err.message); console.error(err); }
  e.target.disabled = false;
};
// ===== Ilhas dos outros mares e fortes =====
/** Modelo de um lugar pela chave: ilha_<mar>_<tamanho><n>, fortaleza_<mar> (a ilha de clã), fortaleza (a do meio dela) ou forte_<torre>_<nível>. `f`: fase da bandeira. */
function placeModel(key, f = 0) {
  const pano = () => paintable({ side: THREE.DoubleSide, roughness: 0.9 });
  if (key === 'fortaleza') return fortaleza(f, pano());
  if (key.startsWith('fortaleza_')) return ilhaDeCla(key.split('_')[1], FORT);
  if (key.startsWith('forte')) { const [, tipo, nv] = key.split('_'); return forte(tipo, Number(nv), f, pano()); }
  const [, sea, v] = key.split('_'), n = Number(v[1]);
  return ILHAS[sea](ISLAND_SIZES[v[0]], [...key].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7), n);
}
const PLACES = [...ISLAND_KEYS, ...FORT_ART_KEYS];
/** Torres e fortaleza saem um pouco maiores que no jogo, para aguentar o zoom. */
const FORT_BAKE = 1.4, comBandeira = (k) => k === 'fortaleza' || k.startsWith('forte_');
/** Luz de frente das ilhas, para troncos, colunas e cascos não virarem silhueta. */
const ISLAND_FILL = 1.1;
async function bakePlaces(sprites, only = PLACES) {
  for (const key of only) {
    if (comBandeira(key)) {
      const build = (f) => { const g = placeModel(key, f), root = new THREE.Group(); g.scale.setScalar(FORT_BAKE); root.add(g); return root; };
      const def = { ...creatureFrame((f) => placeModel(key, f), FORT_BAKE), directions: 1, frames: 6 };
      const r = await bakeDirectional({ ...def, build, mask: true, shadowExtent: def.frameW * 0.6, fill: 1.6 });
      await save(`${key}.webp`, await toBlob(poucaTransparencia(r.sheet), false, 0.8)); await save(`${key}_mask.webp`, await toBlob(r.mask, true));
      sprites[key] = { type: 'directional', image: `${key}.webp`, mask: `${key}_mask.webp`, ...def, fps: 6, scale: +(1 / FORT_BAKE).toFixed(4), lazy: true };
      continue;
    }
    const root = placeModel(key), R = key.startsWith('fortaleza_') ? FORT.radius * 1.3 : ISLAND_SIZES[key.split('_')[2][0]] * 1.45, H = new THREE.Box3().setFromObject(root).max.y;
    const w = Math.ceil(R * 2 + 24), top = Math.ceil(Math.max(R, R * 0.45 + H) * K + 12), h = Math.ceil(top + R * K + 14);
    const c = bakeStatic(root, w, h, w / 2, top, R + 60, ISLAND_FILL);
    await save(`${key}.webp`, await toBlob(poucaTransparencia(c), false, 0.8));
    sprites[key] = { type: 'static', image: `${key}.webp`, anchorX: w / 2, anchorY: top, scale: 1, lazy: true };
    await new Promise((r) => setTimeout(r));
  }
}
/** Só para olhar ilhas e fortes, sem gravar. */
window.provaLugares = (keys = PLACES, s = 1, cw = 340, ch = 300) => {
  const cols = Math.floor(1560 / cw), c = document.createElement('canvas'); c.width = cw * cols; c.height = ch * Math.ceil(keys.length / cols); const g = c.getContext('2d'); g.fillStyle = '#2a4446'; g.fillRect(0, 0, c.width, c.height);
  keys.forEach((k, n) => { const x = n % cols * cw, y = Math.floor(n / cols) * ch, scene = makeScene(240, comBandeira(k) ? 1.6 : ISLAND_FILL), m = placeModel(k, 0.2), q = new THREE.Group(); q.add(m); q.scale.setScalar(s); scene.add(q); g.drawImage(grab(scene, makeCamera(cw, ch, cw / 2, ch * 0.58), cw, ch), x, y); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(k, x + 8, y + 18); });
  c.id = 'prova'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:9;width:' + c.width + 'px'; document.getElementById('prova')?.remove(); document.body.append(c); return [c.width, c.height];
};
document.getElementById('lugares').onclick = async (e) => {
  e.target.disabled = true; statusEl.textContent = '';
  try {
    const m = await (await fetch('/assets/manifest.json', { cache: 'no-store' })).json();
    await bakePlaces(m.sprites, new URLSearchParams(location.search).get('so')?.split(',')); m.version = Date.now();
    await save('manifest.json', new Blob([JSON.stringify(m, null, 2)], { type: 'application/json' }));
    say('\nPronto. Recarregue o jogo para ver as ilhas e as torres.');
  } catch (err) { say('✘ ' + err.message); console.error(err); }
  e.target.disabled = false;
};
document.getElementById('bichos').onclick = async (e) => {
  e.target.disabled = true; statusEl.textContent = ''; document.getElementById('previews').innerHTML = '';
  try {
    const m = await (await fetch('/assets/manifest.json', { cache: 'no-store' })).json(); // as outras artes ficam como estão
    delete m.sprites.serpent;
    // bake.html?so=kraken,orca refaz só essas
    await bakeCreatures(m.sprites, new URLSearchParams(location.search).get('so')?.split(',')); m.version = Date.now();
    await save('manifest.json', new Blob([JSON.stringify(m, null, 2)], { type: 'application/json' }));
    say('\nPronto. Recarregue o jogo para ver as criaturas.');
  } catch (err) { say('✘ ' + err.message); console.error(err); }
  e.target.disabled = false;
};

document.getElementById('go').onclick = async (e) => {
  e.target.disabled = true; statusEl.textContent = ''; document.getElementById('previews').innerHTML = '';
  try {
    const sprites = {};

    for (const [key, spec] of Object.entries(SHIP_SPECS)) {
      say(`Renderizando navio ${key} (32 direções × 8 quadros + máscara)…`);
      const f = SHIP_FRAME[key];
      const ship = { frameW: Math.round(224 * f), frameH: Math.round(216 * f), anchorX: Math.round(112 * f), anchorY: Math.round(128 * f), directions: 32, frames: 8 };
      const s = await bakeDirectional({ ...ship, build: (ph) => buildShip(ph, spec), mask: true, shadowExtent: 160 * f });
      await save(`${key}.webp`, await toBlob(s.sheet)); await save(`${key}_mask.webp`, await toBlob(s.mask, true));
      preview(`${key}.webp (recorte)`, s.sheet, ship.frameW * 4, ship.frameH * 2);
      // miniatura do estaleiro: primeiro quadro, proa para a direita da tela
      const icon = cropToContent(s.sheet, 0, 0, ship.frameW, ship.frameH, 4);
      await save(`${key}_icon.webp`, await toBlob(icon));
      // só a chalupa (navio inicial) vem no carregamento; os outros baixam quando aparecem
      sprites[key] = { type: 'directional', image: `${key}.webp`, mask: `${key}_mask.webp`, ...ship, fps: 6, scale: 1, ...(key === 'sloop' ? {} : { lazy: true }) };
    }

    await bakeCreatures(sprites);

    await bakePlaces(sprites);
    await bakeFiguras(sprites); await bakeDesigns(sprites);

    say('Renderizando as ilhas do Mar do Farol…');
    for (let i = 0; i < islands.length; i++) {
      const is = islands[i], { root, peak } = buildIsland(is);
      const R = is.r * 1.5, w = Math.ceil(R * 2 + 20), top = Math.ceil(R * K + (peak + 40) * Math.cos(ELEVATION * Math.PI / 180) + 20);
      const h = Math.ceil(top + R * K + 20);
      const c = bakeStatic(root, w, h, w / 2, top, R + 60);
      await save(`island_${i}.webp`, await toBlob(c));
      sprites[`island_${i}`] = { type: 'static', image: `island_${i}.webp`, anchorX: w / 2, anchorY: top, scale: 1 };
      if (i === 1) preview(`island_${i}.webp`, c);
    }

    const manifest = { version: Date.now(), projection: { elevation: ELEVATION },
      note: 'Gerado por tools/bake.html — substitua os PNGs pela arte final (veja ASSETS.md).', sprites };
    await save('manifest.json', new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }));
    say('\nPronto. Recarregue o jogo para ver os sprites em uso.');
  } catch (err) { say('✘ ' + err.message); console.error(err); }
  e.target.disabled = false;
};
