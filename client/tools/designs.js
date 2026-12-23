// Visual dos designs de navio e das figuras de proa (arte própria do jogo). Cada design veste os cinco
// cascos de SHIP_SPECS (bake.js): madeira, velas pintadas e enfeites. As figuras de proa saem numa folha à
// parte, já recortadas pelo casco que as esconde, e o jogo as desenha por cima de qualquer navio.
import * as THREE from 'three';
import { V, curvo, liso, luz, peca, ponta, rnd } from './criaturas.js';
import { EMBLEMAS } from './piratas.js';

const TAU = Math.PI * 2, { sin, cos, PI } = Math;

const NOVOS = {
  leme(g) { g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill(); for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -48); g.stroke(); } },
  estrela(g) { g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 17 : i % 4 ? 34 : 54, a = i / 16 * TAU; g.lineTo(sin(a) * r, -cos(a) * r); } g.fill(); },
  floco(g) { for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -50); g.moveTo(-14, -42); g.lineTo(0, -28); g.lineTo(14, -42); g.stroke(); } },
  lua(g) { g.beginPath(); g.arc(-4, 0, 40, 0.75, TAU - 0.75); g.quadraticCurveTo(-14, 0, 25, 27); g.fill(); g.save(); g.translate(26, 0); g.scale(0.34, 0.34); NOVOS.estrela(g); g.restore(); },
  engrenagem(g) { g.beginPath(); g.arc(0, 0, 25, 0, TAU); g.stroke(); for (let i = 0; i < 9; i++) { g.rotate(TAU / 9); g.fillRect(-7, -44, 14, 16); } },
  ancora(g) { g.beginPath(); g.arc(0, -36, 9, 0, TAU); g.moveTo(0, -27); g.lineTo(0, 42); g.moveTo(-22, -14); g.lineTo(22, -14); g.moveTo(-36, 12); g.quadraticCurveTo(-30, 42, 0, 42); g.quadraticCurveTo(30, 42, 36, 12); g.stroke(); },
};

const cache = new Map();
/** Vela pintada do design: degradê, listras ou padrão, costura, debrum e emblema. */
export function velaDesign(o, grande, n = 0) {
  const id = `${o.nome}${grande}${n % 3}`;
  if (cache.has(id)) return cache.get(id);
  const c = document.createElement('canvas'), W = c.width = 256, H = c.height = 144, g = c.getContext('2d'), l = g.createLinearGradient(0, 0, o.deitado ? W : 0, H), q = n % 3 + (grande ? 5 : 0);
  l.addColorStop(0, o.vela); l.addColorStop(1, o.vela2 ?? o.vela); g.fillStyle = l; g.fillRect(0, 0, W, H);
  if (o.listras) { g.fillStyle = o.listras; for (let i = 1; i < 8; i += 2) g.fillRect(i * W / 8, 0, W / 8, H); }
  if (o.escamas) for (let y = 0; y < 9; y++) for (let x = -1; x < 14; x++) { g.fillStyle = `rgba(${(x + y) % 3 ? '90,190,235' : '20,40,90'},0.4)`; g.strokeStyle = 'rgba(150,230,255,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x * 20 + (y % 2) * 10, y * 17, 12, 0, PI); g.fill(); g.stroke(); }
  if (o.aurora) for (const [i, k] of ['#5affb0', '#4ad8ff', '#b070ff'].entries()) { g.fillStyle = k; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(0, 22 + i * 40); for (let x = 0; x <= W; x += 8) g.lineTo(x, 22 + i * 40 + 13 * sin(x / 26 + i * 2 + q)); for (let x = W; x >= 0; x -= 8) g.lineTo(x, 46 + i * 40 + 13 * sin(x / 30 + i * 2 + q)); g.fill(); g.globalAlpha = 1; }
  if (o.estrelas) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(220,232,255,${0.4 + 0.6 * rnd(i + q)})`; g.beginPath(); g.arc(rnd(i * 3 + q) * W, rnd(i * 5 + q) * H, 1.2 + 2 * rnd(i), 0, TAU); g.fill(); }
  for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(${i % 2 ? '0,0,0' : '255,245,220'},0.06)`; g.beginPath(); g.arc(rnd(i + q * 31) * W, rnd(i * 3 + q) * H, 10 + 24 * rnd(i), 0, TAU); g.fill(); }
  if (o.remendos) for (let i = 0; i < 6; i++) { g.save(); g.translate(20 + rnd(i * 5 + q) * 210, 18 + rnd(i * 7 + q) * 104); g.rotate(rnd(i) - 0.5); g.fillStyle = o.remendos[i % o.remendos.length]; g.fillRect(-15, -12, 30, 24); g.restore(); }
  g.strokeStyle = o.costura ?? 'rgba(0,0,0,0.2)'; g.lineWidth = o.costura ? 3 : 2; if (o.costura) g.setLineDash([9, 5]);
  for (let x = 32; x < W; x += o.costura ? 48 : 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  g.setLineDash([]);
  if (o.debrum) { g.strokeStyle = o.debrum; g.lineWidth = 12; g.strokeRect(3, 3, W - 6, H - 6); }
  if (grande && o.emblema) { const [k, tom] = o.emblema; g.save(); g.translate(W / 2, H / 2); g.scale(1.25, 1.15); g.fillStyle = g.strokeStyle = tom; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; (NOVOS[k] ?? EMBLEMAS[k])(g); g.restore(); }
  if (o.rasgo) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, H + 2); for (let x = 0; x <= W; x += 11) g.lineTo(x, H - o.rasgo * 40 * rnd(x + q * 17) * (x / 11 % 2 ? 1 : 0.25)); g.lineTo(W, H + 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: o.brilho ?? 0.24 });
  cache.set(id, m);
  return m;
}

const bandeirinha = (() => { const s = new THREE.Shape(); s.moveTo(-3.2, 0); s.lineTo(3.2, 0); s.lineTo(0, -7.5); const g = new THREE.ShapeGeometry(s); return (c, x, y, z, r) => { const m = peca(g, liso(c, 0.9), x, y, z); m.rotation.y = r; return m; }; })();
/** Enfeites próprios dos designs, além dos que os piratas já usam (enfeites, em piratas.js). */
export function enfeitesDesign(top, o, f, d) {
  const { bow, stern, W, L, masts } = d, meia = 18.5 * W, add = (m) => { top.add(m); return m; };
  const bordo = (fn, n, x0 = stern + 6, x1 = bow - 30 * L) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) fn(x0 + (x1 - x0) * i / (n - 1), s, i); };
  // varal entre os topos: lampiões ou bandeirolas, com uma barriga no cabo
  if (o.varal) {
    const nos = [V(stern + 4, 24, 0), ...masts.map((m) => V(m.x, 5 + m.h, 0)), V(bow + 16 * L, 24, 0)];
    for (let k = 0; k < nos.length - 1; k++) {
      const a = nos[k], b = nos[k + 1], n = Math.max(3, Math.round(a.distanceTo(b) / (o.varal.tipo === 'luz' ? 13 : 8)));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, p = a.clone().lerp(b, t); p.y -= 9 * sin(PI * t); p.z += 1.2 * sin(TAU * (f + i / 5));
        const c = o.varal.cores[(i + k) % o.varal.cores.length];
        if (o.varal.tipo === 'luz') { const m = add(peca(new THREE.SphereGeometry(2.7, 10, 8), luz(c, 1.7), p.x, p.y, p.z)); m.scale.y = 1.25; m.castShadow = false; }
        else add(bandeirinha(c, p.x, p.y, p.z, 0.5 * sin(TAU * (f + i / 4))));
      }
    }
  }
  if (o.gelo) { bordo((x, s, i) => add(ponta(V(x, 9, s * (meia + 0.4)), V(0, -1, 0), 4 + 5 * rnd(i + s * 3), 1.5, liso('#dff2ff', 0.2), 5)), 15); for (const m of masts) for (const [w, h, y] of m.sails) for (let i = 0; i < 5; i++) m.rig.add(ponta(V(2, 7 + y + h / 2, (i / 4 - 0.5) * w), V(0, -1, 0), 4 + 4 * rnd(i + y), 1.1, liso('#dff2ff', 0.2), 5)); }
  if (o.pontos) bordo((x, s, i) => { const m = add(peca(new THREE.SphereGeometry(1.3 + rnd(i * 3 + s), 8, 6), luz(o.pontos, 1.2 + 0.5 * sin(TAU * (f + i / 6))), x, 2 + 5 * rnd(i * 7 + s), s * (meia + 0.2))); m.castShadow = false; }, 12);
  if (o.chapas) bordo((x, s, i) => { for (const y of [0, 5]) { const m = add(peca(new THREE.BoxGeometry(8.4 * L, 4.4, 0.9), liso(['#c8743a', '#a85a28', '#e0935a'][(i + (y ? 1 : 0)) % 3], 0.32), x, y, s * (meia + 0.2))); m.castShadow = false; } }, 10);
  if (o.espuma) bordo((x, s, i) => { const m = add(peca(new THREE.SphereGeometry(4 + 4 * rnd(i * 3 + s), 10, 8), liso('#dff6f0', 0.8), x + 5 * rnd(i + s * 5), -4.6 + 0.9 * sin(TAU * (f + rnd(i))), s * (meia - 0.5 + 3 * rnd(i * 7 + s)))); m.scale.set(1.5, 0.28, 0.7); m.castShadow = false; }, 26, stern, bow - 18 * L);
  if (o.galhardetes) for (const m of masts) { const k = new THREE.PlaneGeometry(30, 4.6, 14, 1), p = k.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) - 15, t = -x / 30; p.setXYZ(i, x, p.getY(i) * (1 - 0.85 * t), 3 * t * sin(TAU * (f - t))); } k.computeVertexNormals(); add(peca(k, liso(o.galhardetes, 0.9), m.x, 5 + m.h - 2, 0)); }
}

// ===== Os designs (nomes e origem em shared/src/trophies.ts) =====
const LISTA = {
  motim: { casco: '#231a13', faixa: '#c79a3a', vela: '#1b1a1f', vela2: '#0d0c10', costura: '#d8a83a', debrum: '#a87c26', emblema: ['leme', '#e6b84a'], luzes: '#ffcf5a', bandeira: '#141216' },
  abismo: { casco: '#173a52', faixa: '#2f9ac4', vela: '#2360a0', vela2: '#0f2850', escamas: true, luzes: '#5ad0ff', bandeira: '#123a70', pontos: '#5ae0ff' },
  festa: { casco: '#6a4230', faixa: '#e0508a', vela: '#f6ead4', vela2: '#f0d8c0', listras: 'rgba(224,80,138,0.75)', luzes: '#ffd27a', bandeira: '#e0508a', varal: { tipo: 'luz', cores: ['#ff5a5a', '#ffd24a', '#5ae08a', '#5ab8ff', '#e07aff'] } },
  liga: { casco: '#2c4060', faixa: '#e0b040', vela: '#2a68bc', vela2: '#17427e', debrum: '#e0b040', emblema: ['estrela', '#ffd968'], luzes: '#ffe09a', bandeira: '#1f5aa8', escudos: ['#1f5aa8', '#e0b040'], galhardetes: '#e0b040' },
  brasa: { casco: '#2a1612', faixa: '#e0601a', vela: '#b03a14', vela2: '#3a100a', emblema: ['chama', '#ffb03a'], luzes: '#ff7a2e', bandeira: '#e0561a', lava: '#ff6a1a' },
  lanternas_geladas: { casco: '#b8c8d2', faixa: '#7ab8e0', vela: '#f2f8fc', vela2: '#bcd8ea', emblema: ['floco', '#4a94cc'], luzes: '#8ad0ff', bandeira: '#5aa0d8', gelo: true, varal: { tipo: 'luz', cores: ['#6ac0ff', '#a8e0ff'] } },
  vela_solar: { casco: '#9a6430', faixa: '#f4c844', vela: '#ffd758', vela2: '#f29a2c', emblema: ['sol', '#fff6cc'], luzes: '#ffe066', bandeira: '#f0a020', brilho: 0.42 },
  bandeirolas: { casco: '#74462c', faixa: '#3a9a8a', vela: '#f8efd8', vela2: '#eadcb8', remendos: ['#e0483a', '#3a8ac8', '#f0b42a', '#4aa860'], luzes: '#ffc46a', bandeira: '#e0306a', varal: { tipo: 'pano', cores: ['#e0383a', '#f4b82a', '#3a9ad8', '#4ab060', '#e060a8'] } },
  casco_afogado: { casco: '#2e4e3a', faixa: '#6a9a6a', vela: '#6c9070', vela2: '#38583f', rasgo: 0.9, emblema: ['ancora', '#20382a'], luzes: '#7aff9a', bandeira: '#2a5a3a', cracas: '#b09a78', algas: '#4a7a3a' },
  espuma_mares: { casco: '#2a8480', faixa: '#e4f6f2', vela: '#aaeee2', vela2: '#3cb0a6', emblema: ['onda', '#f6fffc'], luzes: '#d0fff4', bandeira: '#2aa89c', espuma: true },
  elite_cobre: { casco: '#6e3e24', faixa: '#e8965a', vela: '#ecd4b0', vela2: '#c08a58', emblema: ['engrenagem', '#a04e1e'], luzes: '#ffb070', bandeira: '#b5622a', chapas: true },
  elite_marfim: { casco: '#c4b492', faixa: '#dcb24c', vela: '#fcf6e6', vela2: '#ece0c0', debrum: '#d8a83c', emblema: ['ancora', '#cc9a34'], luzes: '#fff0c0', bandeira: '#f2e6c4', galhardetes: '#dcb24c' },
  elite_noturno: { casco: '#182038', faixa: '#5a78d0', vela: '#263668', vela2: '#0f1730', estrelas: true, emblema: ['lua', '#dce6ff'], luzes: '#a0b8ff', bandeira: '#2a3c80', pontos: '#8aa4ff' },
  elite_aurora: { casco: '#30284e', faixa: '#6ae8b8', vela: '#1d6a78', vela2: '#46248c', deitado: true, aurora: true, luzes: '#9affd0', bandeira: '#8a4ae0', brilho: 0.5, pontos: '#8affd0' },
  capitania: { casco: '#1e1212', faixa: '#b81c1c', vela: '#b01a1a', vela2: '#5c0c0c', listras: 'rgba(16,8,8,0.82)', emblema: ['espadas', '#f4dcae'], luzes: '#ff6a4a', bandeira: '#8a1010', galhardetes: '#b81c1c' },
};
export const DESIGN_LOOKS = Object.fromEntries(Object.entries(LISTA).map(([k, o]) => [k, { nome: `dz_${k}`, design: true, ...o }]));

// ===== Figuras de proa: sentadas no talha-mar, sob o gurupés =====
const FIGURAS = {
  leao(g) {
    const pelo = liso('#c98a34', 0.36), juba = liso('#8a5218', 0.5), claro = liso('#e8b45c', 0.32);
    const tronco = peca(new THREE.SphereGeometry(6, 16, 12), pelo, -3, -4, 0); tronco.scale.set(1.35, 1, 0.9); g.add(tronco);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.add(ponta(V(3, 3 + 5 * sin(a), 5 * cos(a)), V(-0.55, sin(a), cos(a)), 8, 3, juba, 6)); }
    g.add(peca(new THREE.SphereGeometry(5.4, 16, 12), pelo, 5, 3, 0)); const f = peca(new THREE.SphereGeometry(3.1, 12, 10), claro, 9.4, 1.4, 0); f.scale.set(1.2, 0.85, 1); g.add(f);
    for (const s of [-1, 1]) { g.add(peca(new THREE.SphereGeometry(1.7, 8, 8), juba, 4, 8.2, s * 3.8)); g.add(peca(new THREE.SphereGeometry(0.9, 8, 6), liso('#241408'), 9, 4.6, s * 2.2)); g.add(curvo([V(-2, -3, s * 5), V(6, -4, s * 6), V(13, -1, s * 4)], 2.9, '#c98a34', '#f0c878')); }
  },
  serpente(g) {
    const pts = [V(-8, -8, 0), V(3, -8, 0), V(11, -1, 0), V(7, 9, 0), V(12, 17, 0), V(20, 17, 0)], k = new THREE.CatmullRomCurve3(pts);
    const c = peca(new THREE.TubeGeometry(k, 40, 3.5, 12), liso('#3f8f62', 0.4)); g.add(c);
    const ventre = peca(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(V(1.6, -0.8, 0)))), 40, 2.6, 10), liso('#d8c078', 0.5)); g.add(ventre);
    const h = peca(new THREE.SphereGeometry(4.6, 14, 12), liso('#4aa874', 0.4), 19, 17.5, 0); h.scale.set(1.5, 0.85, 1.05); g.add(h);
    for (let i = 0; i < 7; i++) { const p = k.getPoint(0.2 + i * 0.1); g.add(ponta(p.clone().add(V(-2.4, 1.6, 0)), V(-1, 0.6, 0), 5, 1.6, liso('#d8483a', 0.5), 5)); }
    for (const s of [-1, 1]) { g.add(peca(new THREE.SphereGeometry(1.1, 8, 6), luz('#ffd23a', 1.8), 22, 19.6, s * 3)); g.add(ponta(V(23, 15, s * 1.8), V(0.3, -1, 0), 4, 0.9, liso('#fff6e0', 0.3), 5)); g.add(ponta(V(15, 20, s * 2.6), V(-0.8, 0.8, s * 0.5), 8, 1.5, liso('#e8d8a0', 0.4), 6)); }
  },
  fortuna(g) {
    const pano = liso('#f0ead8', 0.6), ouro = liso('#e0b040', 0.3), pele = liso('#d8a07a', 0.6), corpo = new THREE.Group();
    const saia = peca(new THREE.CylinderGeometry(2.8, 6, 16, 14), pano, 0, -5, 0); corpo.add(saia); corpo.add(peca(new THREE.TorusGeometry(3.1, 0.9, 8, 16).rotateX(PI / 2), ouro, 0, 2.6, 0));
    const busto = peca(new THREE.SphereGeometry(3.5, 12, 10), pano, 0, 6, 0); busto.scale.set(0.95, 1.2, 1.1); corpo.add(busto, peca(new THREE.SphereGeometry(2.9, 14, 12), pele, 0.6, 12.6, 0));
    corpo.add(peca(new THREE.TorusGeometry(2.8, 0.8, 6, 16).rotateX(PI / 2), ouro, 0.4, 14.6, 0));
    for (const s of [-1, 1]) { corpo.add(curvo([V(-1, 14, s * 2), V(-4, 9, s * 4), V(-6, 1, s * 4.6), V(-10, -6, s * 6)], 2.4, '#a8461c', '#d87a34')); corpo.add(curvo([V(0, 8, s * 3), V(5, 6, s * 6), V(10, 9, s * 3)], 1.7, '#d8a07a', '#e8b890')); }
    corpo.add(curvo([V(10, 7, 0), V(13, 12, 0), V(10, 18, 0)], 3, '#f0c850', '#fff0a8')); corpo.add(peca(new THREE.SphereGeometry(2.4, 10, 8), luz('#ffd84a', 1.3), 10.5, 9.5, 0));
    corpo.rotation.z = -0.55; g.add(corpo);
  },
};
export const FIGURA_KEYS = Object.keys(FIGURAS);
/** A figura presa na proa deste casco (`bow`: ponta do casco; `W`: largura relativa). */
export function figuraDeProa(key, { bow, W }) { const g = new THREE.Group(); FIGURAS[key](g); g.position.set(bow - 1, key === 'serpente' ? 7 : 10, 0); g.scale.setScalar(0.95 + 0.25 * W); g.userData.figura = true; return g; }
