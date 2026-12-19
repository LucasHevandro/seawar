// Cliente: só desenha e envia intenções. Quem decide tudo é o servidor.
//
// Projeção: o servidor simula um mar plano (x, y). A tela mostra esse plano visto
// por uma câmera inclinada (padrão 45°): o eixo y do mar é achatado por K = sin(inclinação)
// e alturas (mastros, fumaça, balas no ar) sobem na tela por H = cos(inclinação).
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const miniCanvas = document.getElementById('mini');
const mctx = miniCanvas.getContext('2d');
const $ = (id) => document.getElementById(id);

let ELEV = 45, K = Math.sin(ELEV * Math.PI / 180), H = Math.cos(ELEV * Math.PI / 180);
const SHIP_SCALE = 1.35;   // escala da arte procedural (fallback sem sprites)

let ws, myId = null, myName = '', world, islands = [], harbor, AMMO = {};
let me = {};
const ships = new Map();        // id -> { prev, next, info, wakeT, seed }
let mini = [], online = 0;
const effects = [];
const particles = [];
const cam = { x: 2000, y: 2000, shake: 0, sx: 0, sy: 0 };
let vignette = null;
let islandSprites = [], harborSprite = null;

function resize() { canvas.width = innerWidth; canvas.height = innerHeight; vignette = makeVignette(); }
addEventListener('resize', resize);

// ---------- projeção ----------
const toScreen = (x, y, z = 0) => ({ x: x - cam.x + canvas.width / 2, y: (y - cam.y) * K + canvas.height / 2 - z * H });
const toWorld = (sx, sy) => ({ x: sx - canvas.width / 2 + cam.x, y: (sy - canvas.height / 2) / K + cam.y });
function groundBegin() { // desenha no plano do mar com coordenadas do mundo
  ctx.save();
  ctx.translate(canvas.width / 2 + cam.sx, canvas.height / 2 + cam.sy);
  ctx.scale(1, K);
  ctx.translate(-cam.x, -cam.y);
}

// ---------- texturas ----------
function makeWaterTile(size, seed, light) {
  const c = offscreen(size, size), g = c.getContext('2d'), r = seeded(seed);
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
let patDark, patLight;
const glints = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 10, s: 0.6 + Math.random() }));

function makeVignette() {
  const c = offscreen(canvas.width, canvas.height), g = c.getContext('2d');
  const grd = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75);
  grd.addColorStop(0, 'rgba(0,8,20,0)'); grd.addColorStop(1, 'rgba(0,8,20,0.6)');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  // névoa leve no "horizonte" (topo da tela) reforça a perspectiva
  const fog = g.createLinearGradient(0, 0, 0, c.height * 0.35);
  fog.addColorStop(0, 'rgba(140,190,215,0.22)'); fog.addColorStop(1, 'rgba(140,190,215,0)');
  g.fillStyle = fog; g.fillRect(0, 0, c.width, c.height * 0.35);
  return c;
}

// ---------- conexão ----------
$('loginForm').onsubmit = (e) => {
  e.preventDefault();
  myName = $('name').value.trim() || 'Capitão';
  $('login').style.display = 'none';
  document.body.classList.add('playing');
  connect(myName);
};
function connect(name) {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ type: 'join', name }));
  ws.onclose = () => sys('Conexão perdida. Recarregue a página.');
  ws.onmessage = (ev) => handle(JSON.parse(ev.data));
}
const sendMsg = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));

function handle(m) {
  const now = performance.now();
  if (m.type === 'welcome') {
    myId = m.id; world = m.world; islands = m.islands; harbor = m.harbor; AMMO = m.ammo;
    islandSprites = islands.map((is, i) => ({ is, i, ...makeIslandSprite(is) }));
    harborSprite = makeHarborSprite(harbor);
    buildActionBar();
    sys('Você zarpou do Porto Seguro. Boa caçada!');
  } else if (m.type === 'snap') {
    me = m.me;
    if (m.mini) { mini = m.mini; online = m.online; if (!$('win-ranking').hidden) renderRanking(); }
    const seen = new Set();
    for (const s of m.ships) {
      seen.add(s.id);
      const cur = ships.get(s.id), snap = { x: s.x, y: s.y, a: s.a, t: now };
      if (!cur) ships.set(s.id, { prev: snap, next: snap, info: s, wakeT: 0, seed: Math.random() * 10 });
      else { cur.prev = cur.next; cur.next = snap; cur.info = s; }
    }
    for (const id of ships.keys()) if (!seen.has(id)) ships.delete(id);
    updateHud();
  } else if (m.type === 'shot') {
    const shooter = ships.get(m.from);
    let sx = m.x1, sy = m.y1;
    if (shooter && shooter.info.k === 0) { // dispara pela lateral voltada ao alvo
      const a = shooter.next.a, dx = m.x2 - m.x1, dy = m.y2 - m.y1;
      const side = Math.cos(a) * dy - Math.sin(a) * dx > 0 ? 1 : -1;
      sx += Math.cos(a + side * Math.PI / 2) * 20; sy += Math.sin(a + side * Math.PI / 2) * 20;
    }
    const npc = shooter?.info.k === 1;
    effects.push({ kind: 'ball', x1: sx, y1: sy, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000, ammo: m.ammo, npc });
    muzzle(sx, sy, Math.atan2(m.y2 - sy, m.x2 - sx), npc);
  } else if (m.type === 'hit') {
    const s = ships.get(m.id);
    if (s) {
      const color = m.ammo === 'brasa' ? '#ff8c42' : m.ammo === 'corrente' ? '#9ad1ff' : '#ffd166';
      effects.push({ kind: 'dmg', x: s.next.x + rnd(-14, 14), y: s.next.y, z: 120, text: '-' + m.dmg, t0: now, dur: 1100, color });
      impact(s.next.x + rnd(-10, 10), s.next.y + rnd(-8, 8), m.ammo);
      if (m.id === myId) cam.shake = Math.min(10, cam.shake + 5);
    }
  } else if (m.type === 'sunk') {
    const s = ships.get(m.id);
    if (s) sinkFx(s.next.x, s.next.y, s.info.k === 1);
    if (m.id === myId) sys(`Seu navio afundou${m.by ? ' (por ' + m.by + ')' : ''}.`, 'bad');
    else if (m.by && s) sys(`${s.info.n} afundou por ${m.by}.`);
  } else if (m.type === 'chat') {
    chatLine(m.from, m.text, m.color);
  }
}

// ---------- partículas (x, y no mar; z = altura) ----------
function emit(p) { if (particles.length < 1000) particles.push({ age: 0, z: 0, vz: 0, ...p }); }
function muzzle(x, y, ang, npc) {
  if (npc) {
    for (let i = 0; i < 8; i++) emit({ type: 'foam', x, y, z: 6, vz: rnd(20, 50), vx: Math.cos(ang) * rnd(40, 90), vy: Math.sin(ang) * rnd(40, 90), life: 0.6, size: rnd(2, 4), air: true });
    return;
  }
  effects.push({ kind: 'flash', x, y, z: 16, ang, t0: performance.now(), dur: 130 });
  for (let i = 0; i < 10; i++) {
    const a = ang + rnd(-0.5, 0.5), v = rnd(20, 70);
    emit({ type: 'smoke', x, y, z: 16, vz: rnd(6, 18), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1, 1.8), size: rnd(5, 10), grow: 16 });
  }
}
function impact(x, y, ammo) {
  effects.push({ kind: 'boom', x, y, z: 18, t0: performance.now(), dur: 380, ammo });
  const col = ammo === 'brasa' ? ['#ffb347', '#ff5e1a'] : ammo === 'corrente' ? ['#dfefff', '#9ad1ff'] : ['#ffe29a', '#ff9f1c'];
  for (let i = 0; i < 14; i++) {
    const a = rnd(0, TAU), v = rnd(60, 180);
    emit({ type: 'spark', x, y, z: 18, vz: rnd(30, 120), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.6), size: rnd(1.5, 3), color: col[i % 2], grav: 300 });
  }
  for (let i = 0; i < 5; i++) {
    const a = rnd(0, TAU), v = rnd(30, 80);
    emit({ type: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1.5, 2.5), size: rnd(3, 6), rot: rnd(0, TAU), vr: rnd(-6, 6) });
  }
  for (let i = 0; i < 6; i++) emit({ type: 'smoke', x, y, z: 18, vz: rnd(10, 25), vx: rnd(-20, 20), vy: rnd(-20, 20), life: rnd(0.9, 1.5), size: rnd(6, 10), grow: 20, dark: true });
  // coluna d'água ao lado
  for (let i = 0; i < 6; i++) emit({ type: 'foam', x: x + rnd(-12, 12), y: y + rnd(-8, 8), z: 2, vz: rnd(50, 110), vx: rnd(-15, 15), vy: rnd(-15, 15), life: 0.7, size: rnd(2, 4), air: true, grav: 260 });
}
function sinkFx(x, y, npc) {
  effects.push({ kind: 'sinkRing', x, y, t0: performance.now(), dur: 2000 });
  for (let i = 0; i < 36; i++) {
    const a = rnd(0, TAU), v = rnd(20, 130);
    emit({ type: 'foam', x, y, z: 2, vz: rnd(20, 90), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.8, 1.6), size: rnd(2, 5), air: true, grav: 200 });
  }
  if (!npc) for (let i = 0; i < 16; i++) {
    const a = rnd(0, TAU), v = rnd(15, 60);
    emit({ type: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(4, 7), size: rnd(4, 9), rot: rnd(0, TAU), vr: rnd(-2, 2) });
  }
  for (let i = 0; i < 12; i++) emit({ type: 'smoke', x, y, z: 10, vz: rnd(10, 30), vx: rnd(-25, 25), vy: rnd(-25, 25), life: rnd(1.5, 2.8), size: rnd(10, 16), grow: 24, dark: true });
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    const drag = p.type === 'spark' ? 0.92 : p.type === 'wake' ? 0.96 : 0.94;
    p.vx *= Math.pow(drag, dt * 60); p.vy *= Math.pow(drag, dt * 60);
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.grav) p.vz -= p.grav * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    if (p.vr) p.rot += p.vr * dt;
  }
}
function drawGroundParticles() { // dentro de groundBegin()
  for (const p of particles) {
    if (p.air || !(p.type === 'wake' || p.type === 'foam' || p.type === 'debris')) continue;
    const k = p.age / p.life;
    if (p.type === 'debris') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = '#6b4a2b'; ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
      ctx.restore(); ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = `rgba(230,248,255,${(1 - k) * (p.type === 'wake' ? 0.5 : 0.75)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + k * (p.type === 'wake' ? 2.4 : 0.6)), 0, TAU); ctx.fill();
    }
  }
}
function drawAirParticles() { // em coordenadas de tela
  for (const p of particles) {
    if (!(p.air || p.type === 'smoke' || p.type === 'spark')) continue;
    const k = p.age / p.life, s = toScreen(p.x, p.y, p.z);
    if (p.type === 'smoke') {
      const c = p.dark ? '55,50,46' : '228,228,222';
      ctx.fillStyle = `rgba(${c},${(1 - k) * 0.5})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, p.size + p.grow * k, 0, TAU); ctx.fill();
    } else if (p.type === 'spark') {
      ctx.fillStyle = p.color; ctx.globalAlpha = 1 - k;
      ctx.fillRect(s.x - p.size / 2, s.y - p.size / 2, p.size, p.size); ctx.globalAlpha = 1;
    } else { // respingos no ar
      ctx.fillStyle = `rgba(235,250,255,${(1 - k) * 0.85})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, p.size, 0, TAU); ctx.fill();
    }
  }
}

// ---------- entrada ----------
let hoverId = null;
const BODY_LIFT = 34; // centro visual do navio fica acima da linha d'água
function pickShip(sx, sy) {
  let best = null, bestD = 60;
  for (const [id, s] of ships) {
    if (id === myId || s.info.d) continue;
    const pos = renderPos(s, performance.now()), sc = toScreen(pos.x, pos.y, BODY_LIFT);
    const d = Math.hypot(sc.x - sx, (sc.y - sy) * 1.2);
    if (d < bestD) { best = id; bestD = d; }
  }
  return best;
}
canvas.addEventListener('mousemove', (e) => {
  if (!myId) return;
  hoverId = pickShip(e.clientX, e.clientY);
  canvas.style.cursor = hoverId ? 'pointer' : 'crosshair';
});
canvas.addEventListener('mousedown', (e) => {
  if (!myId || e.button !== 0) return;
  $('chatInput').blur();
  const best = pickShip(e.clientX, e.clientY);
  if (best) sendMsg({ type: 'target', id: best });
  else {
    const p = toWorld(e.clientX, e.clientY);
    sendMsg({ type: 'move', x: p.x, y: p.y });
    effects.push({ kind: 'marker', x: p.x, y: p.y, t0: performance.now(), dur: 700 });
  }
});
addEventListener('keydown', (e) => {
  if (!myId) return;
  if (document.activeElement === $('chatInput')) {
    if (e.key === 'Enter') { const t = $('chatInput').value.trim(); if (t) sendMsg({ type: 'chat', text: t }); $('chatInput').value = ''; $('chatInput').blur(); }
    if (e.key === 'Escape') $('chatInput').blur();
    return;
  }
  if (e.key === 'Enter') { $('chatInput').focus(); e.preventDefault(); return; }
  const keys = Object.keys(AMMO), n = e.key === '0' ? 10 : +e.key;
  if (n >= 1 && n <= keys.length) sendMsg({ type: 'ammo', ammo: keys[n - 1] });
  if (e.key === 'Escape') { if (!closeTopWindow()) sendMsg({ type: 'target', id: null }); }
});

// ---------- interface ----------
const AMMO_INFO = {
  ferro:    { label: 'Ferro', icon: 'ball-iron', desc: 'Bala sólida. Dano alto.' },
  corrente: { label: 'Corrente', icon: 'ball-chain', desc: 'Rasga velas: deixa o alvo lento.' },
  brasa:    { label: 'Brasa', icon: 'ball-fire', desc: 'Incendeia o alvo por alguns segundos.' },
};
const LOCKED = [['🛠', 'Kit de reparo'], ['💣', 'Mina'], ['🚀', 'Foguete'], ['🧭', 'Teleporte'], ['🛡', 'Escudo'], ['⚓', 'Âncora'], ['🍖', 'Ração']];
function buildActionBar() {
  const bar = $('actions'); bar.innerHTML = '';
  Object.keys(AMMO).forEach((k, i) => {
    const b = document.createElement('button');
    b.className = 'slot'; b.dataset.ammo = k;
    b.title = `${AMMO_INFO[k]?.label || k} — ${AMMO_INFO[k]?.desc || ''}\nDano ${AMMO[k].dmg} · alcance ${AMMO[k].range} · recarga ${AMMO[k].cooldown}s`;
    b.innerHTML = `<span class="key">${i + 1}</span><span class="ball ${AMMO_INFO[k]?.icon || ''}"></span><span class="lbl">${AMMO_INFO[k]?.label || k}</span><span class="cd"></span>`;
    b.onclick = () => sendMsg({ type: 'ammo', ammo: k });
    bar.appendChild(b);
  });
  LOCKED.forEach(([icon, label], j) => {
    const b = document.createElement('button');
    b.className = 'slot locked'; b.title = `${label} — em breve`;
    b.innerHTML = `<span class="key">${(Object.keys(AMMO).length + j + 1) % 10}</span><span class="emoji">${icon}</span><span class="lbl">${label}</span><span class="lock">🔒</span>`;
    bar.appendChild(b);
  });
}
function bar(el, frac) { el.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; }
function updateHud() {
  const mine = ships.get(myId)?.info;
  if (!mine) return;
  $('capName').textContent = mine.n;
  $('capFlag').style.background = mine.c;
  bar($('hpFill'), mine.hp / mine.mhp); $('hpText').textContent = `${mine.hp} / ${mine.mhp}`;
  $('gold').textContent = me.gold; $('kills').textContent = me.kills;
  $('coords').textContent = `${Math.round(cam.x / 10)} : ${Math.round(cam.y / 10)}`;
  $('online').textContent = `${online} capitão(ães) no mar`;
  const target = me.target && ships.get(me.target)?.info;
  $('targetFrame').hidden = !target;
  if (target) {
    $('tName').textContent = target.n;
    $('tKind').textContent = target.k === 1 ? 'Criatura marinha' : 'Capitão';
    bar($('tHp'), target.hp / target.mhp); $('tHpText').textContent = `${target.hp} / ${target.mhp}`;
    $('tFx').textContent = (target.sl ? '⛓ lento ' : '') + (target.br ? '🔥 em chamas' : '');
  }
  for (const b of $('actions').querySelectorAll('[data-ammo]')) {
    const on = b.dataset.ammo === me.ammo;
    b.classList.toggle('on', on);
    b.querySelector('.cd').style.transform = `scaleY(${on && AMMO[me.ammo] ? Math.min(1, me.cd / AMMO[me.ammo].cooldown) : 0})`;
  }
  $('dead').style.display = me.respawn ? 'flex' : 'none';
  $('deadTimer').textContent = me.respawn || '';
  if (!$('win-navio').hidden) renderShipWindow();
}

// chat + mensagens do sistema
function chatAppend(node) {
  const log = $('chatLog'), stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 8;
  log.appendChild(node);
  while (log.children.length > 120) log.firstChild.remove();
  if (stick) log.scrollTop = log.scrollHeight;
}
function chatLine(from, text, color) {
  const d = document.createElement('div'); d.className = 'msg';
  const n = document.createElement('b'); n.textContent = from + ': '; n.style.color = color || '#ffd98a';
  d.append(n, document.createTextNode(text));
  d.dataset.tab = 'geral'; applyChatFilter(d); chatAppend(d);
}
function sys(text, kind) {
  const d = document.createElement('div'); d.className = 'msg sys' + (kind ? ' ' + kind : '');
  d.textContent = '⚓ ' + text; d.dataset.tab = 'sistema'; applyChatFilter(d); chatAppend(d);
}
let chatTab = 'todos';
function applyChatFilter(d) { d.hidden = chatTab !== 'todos' && d.dataset.tab !== chatTab; }
document.querySelectorAll('#chatTabs button').forEach((b) => b.onclick = () => {
  chatTab = b.dataset.tab;
  document.querySelectorAll('#chatTabs button').forEach((x) => x.classList.toggle('on', x === b));
  for (const d of $('chatLog').children) applyChatFilter(d);
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
});

// janelas do menu
const windowStack = [];
function openWindow(name) {
  const w = $('win-' + name);
  if (!w.hidden) { w.hidden = true; return; }
  document.querySelectorAll('.window').forEach((x) => { if (x !== w) x.hidden = true; });
  w.hidden = false; windowStack.push(w);
  if (name === 'navio') renderShipWindow();
  if (name === 'ranking') renderRanking();
}
function closeTopWindow() {
  const open = [...document.querySelectorAll('.window')].find((w) => !w.hidden);
  if (open) { open.hidden = true; return true; }
  return false;
}
document.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => openWindow(b.dataset.open));
document.querySelectorAll('.window .close').forEach((b) => b.onclick = () => b.closest('.window').hidden = true);

function renderShipWindow() {
  const mine = ships.get(myId)?.info;
  if (!mine) return;
  const rows = Object.keys(AMMO).map((k) => `<tr${k === me.ammo ? ' class="on"' : ''}><td><span class="ball mini ${AMMO_INFO[k]?.icon}"></span> ${AMMO_INFO[k]?.label || k}</td><td>${AMMO[k].dmg}</td><td>${AMMO[k].range}</td><td>${AMMO[k].cooldown}s</td></tr>`).join('');
  $('shipBody').innerHTML = `
    <div class="ship-head"><span class="flag" style="background:${mine.c}"></span><div><b>Chalupa</b><br><small>Navio inicial</small></div></div>
    <div class="stat"><span>Casco</span><b>${mine.hp} / ${mine.mhp}</b></div>
    <div class="stat"><span>Velocidade</span><b>170 nós</b></div>
    <div class="stat"><span>Canhões</span><b>8 (4 por bordo)</b></div>
    <h4>Munições</h4>
    <table><tr><th></th><th>Dano</th><th>Alcance</th><th>Recarga</th></tr>${rows}</table>`;
}
function renderRanking() {
  const list = [...mini].sort((a, b) => (b.k || 0) - (a.k || 0));
  $('rankBody').innerHTML = `<table><tr><th>#</th><th>Capitão</th><th>Afundados</th></tr>${
    list.map((p, i) => `<tr${p.id === myId ? ' class="on"' : ''}><td>${i + 1}</td><td><span class="flag sm" style="background:${p.c}"></span> ${escapeHtml(p.n || '?')}</td><td>${p.k || 0}</td></tr>`).join('')}</table>`;
}
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- render ----------
function lerpAngle(a, b, t) { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + d * t; }
function renderPos(s, now) {
  const span = s.next.t - s.prev.t;
  const k = span > 0 ? Math.min(1, Math.max(0, (now - s.next.t) / span)) : 1;
  return { x: s.prev.x + (s.next.x - s.prev.x) * k, y: s.prev.y + (s.next.y - s.prev.y) * k, a: lerpAngle(s.prev.a, s.next.a, k) };
}

function drawWater(now) {
  const grd = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grd.addColorStop(0, '#0d4f73'); grd.addColorStop(0.5, '#0a4265'); grd.addColorStop(1, '#073453');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, canvas.width, canvas.height);
  patDark ||= ctx.createPattern(waterDark, 'repeat');
  patLight ||= ctx.createPattern(waterLight, 'repeat');
  const t = now / 1000;
  // as texturas ficam no plano do mar: achatadas pela perspectiva
  groundBegin();
  const x0 = cam.x - canvas.width / 2 - 600, y0 = cam.y - canvas.height / K / 2 - 600, w = canvas.width + 1200, h = canvas.height / K + 1200;
  ctx.save(); ctx.translate(t * 6, t * 4); ctx.fillStyle = patDark; ctx.fillRect(x0 - t * 6, y0 - t * 4, w, h); ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.7 + Math.sin(t * 0.7) * 0.15; ctx.translate(-t * 14, t * 9);
  ctx.fillStyle = patLight; ctx.fillRect(x0 + t * 14, y0 - t * 9, w, h); ctx.restore();
  ctx.restore();
  // brilhos do sol na água
  for (const g of glints) {
    const a = Math.max(0, Math.sin(t * 2.2 * g.s + g.p));
    if (a < 0.6) continue;
    const sx = ((g.x * 1600 - cam.x * 0.98) % 1600 + 1600) % 1600 - 200, sy = ((g.y * 1100 - cam.y * K * 0.98) % 1100 + 1100) % 1100 - 100;
    ctx.fillStyle = `rgba(255,250,225,${(a - 0.6) * 1.6})`;
    ctx.fillRect(sx, sy, 3 * g.s, 1.2);
  }
}

function drawWake(s, pos, dt) {
  const vx = s.next.x - s.prev.x, vy = s.next.y - s.prev.y;
  if (Math.hypot(vx, vy) < 1.5 || s.info.d) return;
  s.wakeT -= dt;
  if (s.wakeT > 0) return;
  s.wakeT = 0.035;
  const a = pos.a, npc = s.info.k === 1, back = npc ? -45 : -58, half = npc ? 8 : 14;
  const bx = pos.x + Math.cos(a) * back, by = pos.y + Math.sin(a) * back;
  for (const side of [-1, 1]) {
    emit({ type: 'wake', x: bx + Math.cos(a + Math.PI / 2) * side * half, y: by + Math.sin(a + Math.PI / 2) * side * half,
           vx: Math.cos(a + side * 2.4) * 26, vy: Math.sin(a + side * 2.4) * 26, life: 1.8, size: rnd(2.5, 4) });
  }
  const fx = pos.x + Math.cos(a) * (npc ? 50 : 66), fy = pos.y + Math.sin(a) * (npc ? 50 : 66);
  for (const side of [-1, 1]) emit({ type: 'foam', x: fx, y: fy, vx: Math.cos(a + side * 1.9) * 40, vy: Math.sin(a + side * 1.9) * 40, life: 0.6, size: rnd(1.5, 3) });
}

function drawSelection(pos, isTarget, now) { // dentro de groundBegin()
  ctx.save(); ctx.translate(pos.x, pos.y);
  ctx.strokeStyle = isTarget ? '#ff3b3b' : 'rgba(255,255,255,0.65)';
  ctx.lineWidth = isTarget ? 4 : 2.5;
  ctx.shadowColor = isTarget ? '#ff2020' : '#fff'; ctx.shadowBlur = isTarget ? 12 : 0;
  for (let i = 0; i < 4; i++) { const a = now / 600 + i * Math.PI / 2; ctx.beginPath(); ctx.arc(0, 0, 72, a, a + 0.95); ctx.stroke(); }
  ctx.restore();
}

function drawShipSprite(s, pos, isMe, now) {
  const info = s.info, sc = toScreen(pos.x, pos.y);
  sc.x += cam.sx; sc.y += cam.sy;
  const model = info.m || (info.k === 1 ? 'serpent' : 'sloop');
  if (Sprites.draw(ctx, model, sc.x, sc.y, { angle: pos.a, time: now, tint: info.c, phase: s.seed % 1 })) {
    if (info.br) {
      const c = toScreen(pos.x, pos.y, 30), grd = ctx.createRadialGradient(c.x + cam.sx, c.y + cam.sy, 4, c.x + cam.sx, c.y + cam.sy, 55);
      grd.addColorStop(0, `rgba(255,120,30,${0.35 + Math.sin(now / 70) * 0.12})`); grd.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(c.x + cam.sx, c.y + cam.sy, 55, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    }
  } else { // sem sprite: arte procedural deitada no plano do mar
    groundBegin(); ctx.translate(pos.x, pos.y); ctx.rotate(pos.a); ctx.scale(SHIP_SCALE * 1.4, SHIP_SCALE * 1.4);
    if (info.k === 1) drawSerpent(ctx, info, now, s.seed); else drawShipBody(ctx, info, now, s.seed);
    ctx.restore();
  }
  // placa com nome e vida
  const p = toScreen(pos.x, pos.y, info.k === 1 ? 92 : 150);
  const x = p.x + cam.sx, y = p.y + cam.sy;
  ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
  const w = Math.max(64, ctx.measureText(info.n).width + 16);
  ctx.fillStyle = 'rgba(8,16,24,0.62)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 13, w, 24, 5); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(info.n, x, y);
  ctx.fillStyle = isMe ? '#ffe08a' : info.k === 1 ? '#a8f0dc' : '#ffffff'; ctx.fillText(info.n, x, y);
  const bw = w - 10, frac = Math.max(0, info.hp / info.mhp);
  ctx.fillStyle = '#1a0d0d'; ctx.fillRect(x - bw / 2, y + 4, bw, 4);
  const col = frac > 0.5 ? ['#9bf08a', '#3fae3a'] : frac > 0.25 ? ['#ffe27a', '#d8a10f'] : ['#ff8a8a', '#c4203a'];
  const grd = ctx.createLinearGradient(0, y + 4, 0, y + 8); grd.addColorStop(0, col[0]); grd.addColorStop(1, col[1]);
  ctx.fillStyle = grd; ctx.fillRect(x - bw / 2, y + 4, bw * frac, 4);
  let ix = x + w / 2 + 9; ctx.font = '13px system-ui';
  if (info.sl) { ctx.fillText('⛓', ix, y + 4); ix += 16; }
  if (info.br) ctx.fillText('🔥', ix, y + 4);
}

function drawStatic(key, x, y, fallback) {
  const sc = toScreen(x, y);
  if (Sprites.draw(ctx, key, sc.x + cam.sx, sc.y + cam.sy)) return;
  groundBegin(); ctx.drawImage(fallback.canvas, x - fallback.ox, y - fallback.oy); ctx.restore();
}

function drawEffects(now, layer) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i], p = (now - e.t0) / e.dur;
    if (p >= 1) { if (layer === 'air') effects.splice(i, 1); continue; }
    if (layer === 'ground') {
      if (e.kind === 'sinkRing') {
        for (let r = 0; r < 4; r++) {
          const q = Math.min(1, p * 1.2 + r * 0.08);
          ctx.strokeStyle = `rgba(235,250,255,${(1 - q) * 0.8})`; ctx.lineWidth = 3.5 - r * 0.6;
          ctx.beginPath(); ctx.arc(e.x, e.y, 20 + q * 110 + r * 12, 0, TAU); ctx.stroke();
        }
        const grd = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, 60);
        grd.addColorStop(0, `rgba(0,15,35,${(1 - p) * 0.55})`); grd.addColorStop(1, 'rgba(0,15,35,0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(e.x, e.y, 60, 0, TAU); ctx.fill();
      } else if (e.kind === 'marker') {
        ctx.strokeStyle = `rgba(255,235,160,${1 - p})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x, e.y, 10 + p * 26, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(e.x, e.y, 4 + p * 10, 0, TAU); ctx.stroke();
      } else if (e.kind === 'ball') { // sombra da bala no mar
        const x = e.x1 + (e.x2 - e.x1) * p, y = e.y1 + (e.y2 - e.y1) * p;
        ctx.fillStyle = 'rgba(0,15,35,0.35)'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
      }
      continue;
    }
    // camada "air": coordenadas de tela
    const S = (x, y, z) => { const s = toScreen(x, y, z); s.x += cam.sx; s.y += cam.sy; return s; };
    if (e.kind === 'ball') {
      const x = e.x1 + (e.x2 - e.x1) * p, y = e.y1 + (e.y2 - e.y1) * p, z = 16 + Math.sin(p * Math.PI) * 45;
      const s = S(x, y, z);
      if (e.npc) {
        ctx.fillStyle = 'rgba(200,250,255,0.9)'; ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, TAU); ctx.fill();
        emit({ type: 'foam', x, y, z, vz: 0, vx: 0, vy: 0, life: 0.3, size: 2, air: true });
      } else if (e.ammo === 'brasa') {
        ctx.fillStyle = '#ffb347'; ctx.shadowColor = '#ff6a00'; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
        emit({ type: 'spark', x, y, z, vz: rnd(-10, 10), vx: rnd(-15, 15), vy: rnd(-15, 15), life: 0.3, size: 2, color: '#ff8c42' });
      } else if (e.ammo === 'corrente') {
        const ang = now / 50;
        const a1 = { x: s.x + Math.cos(ang) * 8, y: s.y + Math.sin(ang) * 4 }, a2 = { x: s.x - Math.cos(ang) * 8, y: s.y - Math.sin(ang) * 4 };
        ctx.strokeStyle = '#d8e6f0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke();
        ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(a1.x, a1.y, 3.2, 0, TAU); ctx.arc(a2.x, a2.y, 3.2, 0, TAU); ctx.fill();
      } else {
        const grd = ctx.createRadialGradient(s.x - 1.5, s.y - 1.5, 0.5, s.x, s.y, 5);
        grd.addColorStop(0, '#999'); grd.addColorStop(1, '#111');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, TAU); ctx.fill();
      }
    } else if (e.kind === 'flash') {
      const s = S(e.x, e.y, e.z);
      const grd = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 22);
      grd.addColorStop(0, `rgba(255,255,225,${1 - p})`); grd.addColorStop(0.4, `rgba(255,190,60,${(1 - p) * 0.9})`); grd.addColorStop(1, 'rgba(255,120,0,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.x, s.y, 22, 0, TAU); ctx.fill();
    } else if (e.kind === 'boom') {
      const s = S(e.x, e.y, e.z), r = 8 + p * 30;
      const c = e.ammo === 'corrente' ? '200,230,255' : '255,200,90';
      const grd = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
      grd.addColorStop(0, `rgba(255,255,230,${1 - p})`); grd.addColorStop(0.45, `rgba(${c},${(1 - p) * 0.85})`); grd.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.fill();
    } else if (e.kind === 'dmg') {
      const s = S(e.x, e.y, e.z + p * 40), scale = p < 0.15 ? 1 + (0.15 - p) * 4 : 1;
      ctx.save(); ctx.translate(s.x, s.y); ctx.scale(scale, scale);
      ctx.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      ctx.font = 'bold 19px Georgia, serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#2a0a00'; ctx.strokeText(e.text, 0, 0);
      ctx.fillStyle = e.color; ctx.fillText(e.text, 0, 0);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
}

function drawMinimap() {
  const W = miniCanvas.width, k = W / world.w;
  const grd = mctx.createRadialGradient(W / 2, W / 2, 10, W / 2, W / 2, W * 0.7);
  grd.addColorStop(0, '#1d6f94'); grd.addColorStop(1, '#0b3f5c');
  mctx.fillStyle = grd; mctx.fillRect(0, 0, W, W);
  mctx.strokeStyle = 'rgba(255,255,255,0.07)'; mctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) { const p = i * W / 8; mctx.beginPath(); mctx.moveTo(p, 0); mctx.lineTo(p, W); mctx.moveTo(0, p); mctx.lineTo(W, p); mctx.stroke(); }
  for (const is of islands) {
    mctx.fillStyle = '#e7d29b'; mctx.beginPath(); mctx.arc(is.x * k, is.y * k, Math.max(3, is.r * k + 1.5), 0, TAU); mctx.fill();
    mctx.fillStyle = '#4f9a3e'; mctx.beginPath(); mctx.arc(is.x * k, is.y * k, Math.max(2, is.r * k - 1), 0, TAU); mctx.fill();
  }
  mctx.strokeStyle = '#ffd166'; mctx.setLineDash([3, 2]);
  mctx.beginPath(); mctx.arc(harbor.x * k, harbor.y * k, harbor.r * k, 0, TAU); mctx.stroke(); mctx.setLineDash([]);
  mctx.strokeStyle = 'rgba(255,255,255,0.5)';
  mctx.strokeRect((cam.x - canvas.width / 2) * k, (cam.y - canvas.height / K / 2) * k, canvas.width * k, canvas.height / K * k);
  for (const p of mini) {
    if (p.id === myId) continue;
    mctx.fillStyle = '#ff6b6b'; mctx.beginPath(); mctx.arc(p.x * k, p.y * k, 2.5, 0, TAU); mctx.fill();
  }
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000';
  mctx.beginPath(); mctx.arc(cam.x * k, cam.y * k, 3.5, 0, TAU); mctx.fill(); mctx.stroke();
}

let lastFrame = performance.now();
function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
  const mine = ships.get(myId);
  if (mine) { const p = renderPos(mine, now); cam.x = p.x; cam.y = p.y; }
  cam.shake *= 0.88; cam.sx = Math.round(rnd(-cam.shake, cam.shake)); cam.sy = Math.round(rnd(-cam.shake, cam.shake));
  updateParticles(dt);
  drawWater(now);
  if (world) {
    // --- camada do mar ---
    groundBegin();
    ctx.strokeStyle = 'rgba(0,10,25,0.6)'; ctx.lineWidth = 80; ctx.strokeRect(-40, -40, world.w + 80, world.h + 80);
    if (mine && !mine.info.d && AMMO[me.ammo]) {
      const p = renderPos(mine, now);
      ctx.strokeStyle = 'rgba(255,230,170,0.25)'; ctx.lineWidth = 2; ctx.setLineDash([6, 12]); ctx.lineDashOffset = -now / 60;
      ctx.beginPath(); ctx.arc(p.x, p.y, AMMO[me.ammo].range, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const [, s] of ships) drawWake(s, renderPos(s, now), dt);
    drawGroundParticles();
    for (const [id, s] of ships) {
      if (s.info.d) continue;
      if (id === me.target || (id === hoverId && id !== me.target)) drawSelection(renderPos(s, now), id === me.target, now);
    }
    drawEffects(now, 'ground');
    ctx.restore();
    // --- objetos em pé, ordenados por profundidade (y) ---
    const vw = canvas.width / 2 + 500, vh = canvas.height / K / 2 + 500;
    const list = [];
    if (Math.abs(harbor.x - cam.x) < vw && Math.abs(harbor.y - cam.y) < vh) list.push({ y: harbor.y, draw: () => drawStatic('harbor', harbor.x, harbor.y, harborSprite) });
    for (const sp of islandSprites) {
      if (Math.abs(sp.is.x - cam.x) > vw || Math.abs(sp.is.y - cam.y) > vh) continue;
      list.push({ y: sp.is.y, draw: () => drawStatic(`island_${sp.i}`, sp.is.x, sp.is.y, sp) });
    }
    for (const [id, s] of ships) {
      if (s.info.d) continue;
      const pos = renderPos(s, now);
      list.push({ y: pos.y, draw: () => drawShipSprite(s, pos, id === myId, now) });
    }
    list.sort((a, b) => a.y - b.y).forEach((o) => o.draw());
    // --- ar: balas, explosões, fumaça, textos ---
    drawAirParticles();
    drawEffects(now, 'air');
    ctx.drawImage(vignette, 0, 0);
    drawMinimap();
  }
  requestAnimationFrame(frame);
}

resize();
requestAnimationFrame(frame);
const zarpar = document.querySelector('#loginForm button');
zarpar.disabled = true; zarpar.textContent = 'CARREGANDO…';
Sprites.load().then(() => {
  if (Sprites.projection?.elevation) {
    ELEV = Sprites.projection.elevation; K = Math.sin(ELEV * Math.PI / 180); H = Math.cos(ELEV * Math.PI / 180); resize();
  }
}).finally(() => { zarpar.disabled = false; zarpar.textContent = 'ZARPAR'; });
