// Servidor autoritativo do protótipo naval.
// - Serve os arquivos estáticos de /public
// - Roda a simulação a 20 ticks/s
// - Clientes só enviam intenções (mover, mirar, trocar munição)

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const TICK_RATE = 20;
const DT = 1 / TICK_RATE;
const WORLD = { w: 4000, h: 4000 };
const VIEW_RADIUS = 1100; // interest management: só envia o que está perto
const HARBOR = { x: 2000, y: 2000, r: 260 }; // zona segura

// Munições: dano, alcance, efeito
const AMMO = {
  ferro:    { dmg: 12, range: 380, cooldown: 1.4, speed: 650 },
  corrente: { dmg: 6,  range: 300, cooldown: 1.8, speed: 550, slow: 2.5 },
  brasa:    { dmg: 8,  range: 340, cooldown: 1.6, speed: 600, burn: 3 },
};

// Ilhas fixas (bloqueiam navegação)
const ISLANDS = [
  { x: 1300, y: 1200, r: 180 }, { x: 2900, y: 1100, r: 230 },
  { x: 900,  y: 2700, r: 260 }, { x: 3100, y: 3000, r: 200 },
  { x: 2100, y: 3300, r: 150 }, { x: 600,  y: 700,  r: 140 },
  { x: 3500, y: 2000, r: 170 }, { x: 1700, y: 2500, r: 110 },
];

let nextId = 1;
const ships = new Map();   // id -> navio (jogadores e NPCs)
const pendingHits = [];    // projéteis em voo (dano aplicado ao chegar)
const clients = new Map(); // ws -> id

// ---------- helpers ----------
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);
const inHarbor = (s) => dist(s, HARBOR) < HARBOR.r;
// nasce entre os píeres (diagonais), nunca em cima deles
function harborSpawn() {
  const a = Math.PI / 4 + Math.floor(Math.random() * 4) * Math.PI / 2 + rand(-0.25, 0.25), d = rand(130, 190);
  return { x: HARBOR.x + Math.cos(a) * d, y: HARBOR.y + Math.sin(a) * d, angle: a };
}

function freeSpot() {
  for (let i = 0; i < 100; i++) {
    const p = { x: rand(200, WORLD.w - 200), y: rand(200, WORLD.h - 200) };
    if (dist(p, HARBOR) < HARBOR.r + 400) continue;
    if (ISLANDS.some(is => dist(p, is) < is.r + 80)) continue;
    return p;
  }
  return { x: 300, y: 300 };
}

function makeShip(props) {
  const s = {
    id: nextId++, x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    hp: 100, maxHp: 100, speed: 170,
    destX: null, destY: null, targetId: null,
    ammo: 'ferro', cooldown: 0, slowT: 0, burnT: 0,
    dead: false, respawnT: 0, gold: 0, kills: 0,
    ...props,
  };
  ships.set(s.id, s);
  return s;
}

function spawnNpc() {
  const p = freeSpot();
  return makeShip({
    kind: 'npc', model: 'serpent', name: 'Serpe Coralina', x: p.x, y: p.y,
    hp: 60, maxHp: 60, speed: 110, home: { ...p },
    wanderT: 0, aggroRange: 320, npcRange: 220, npcDmg: 7, npcCd: 2,
  });
}
for (let i = 0; i < 18; i++) spawnNpc();

// ---------- simulação ----------
function moveShip(s) {
  if (s.destX == null) { s.vx *= 0.9; s.vy *= 0.9; }
  else {
    const dx = s.destX - s.x, dy = s.destY - s.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) { s.destX = s.destY = null; }
    else {
      // Gira gradualmente em direção ao destino (sensação de navio)
      const want = Math.atan2(dy, dx);
      let diff = want - s.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      s.angle += clamp(diff, -3 * DT, 3 * DT);
      const sp = s.speed * (s.slowT > 0 ? 0.45 : 1) * (Math.abs(diff) > 1.2 ? 0.4 : 1);
      s.vx = Math.cos(s.angle) * sp;
      s.vy = Math.sin(s.angle) * sp;
    }
  }
  s.x = clamp(s.x + s.vx * DT, 40, WORLD.w - 40);
  s.y = clamp(s.y + s.vy * DT, 40, WORLD.h - 40);
  // colisão com ilhas: empurra para fora
  for (const is of ISLANDS) {
    const d = dist(s, is), min = is.r + 30;
    if (d < min && d > 0) {
      s.x = is.x + (s.x - is.x) / d * min;
      s.y = is.y + (s.y - is.y) / d * min;
    }
  }
}

function fire(shooter, target, ammoKey, dmgOverride) {
  const a = AMMO[ammoKey] || AMMO.ferro;
  const d = dist(shooter, target);
  pendingHits.push({
    t: d / a.speed, shooterId: shooter.id, targetId: target.id,
    dmg: dmgOverride ?? a.dmg, ammo: ammoKey,
  });
  broadcastNear(shooter, {
    type: 'shot', from: shooter.id, to: target.id,
    x1: shooter.x, y1: shooter.y, x2: target.x, y2: target.y,
    flight: d / a.speed, ammo: ammoKey,
  });
}

function damage(target, amount, shooterId, ammoKey) {
  if (target.dead || inHarbor(target)) return;
  target.hp -= amount;
  const a = AMMO[ammoKey];
  if (a?.slow) target.slowT = a.slow;
  if (a?.burn) target.burnT = a.burn, target.burnBy = shooterId;
  if (ammoKey) broadcastNear(target, { type: 'hit', id: target.id, dmg: Math.round(amount), ammo: ammoKey });
  if (target.hp <= 0) sink(target, shooterId);
}

function sink(s, killerId) {
  s.dead = true; s.hp = 0; s.targetId = null; s.destX = s.destY = null;
  const killer = ships.get(killerId);
  if (killer && killer.kind === 'player') {
    killer.kills++;
    killer.gold += s.kind === 'npc' ? Math.floor(rand(15, 35)) : 50;
    if (killer.targetId === s.id) killer.targetId = null;
  }
  for (const o of ships.values()) if (o.targetId === s.id) o.targetId = null;
  broadcastNear(s, { type: 'sunk', id: s.id, by: killer?.name });
  s.respawnT = s.kind === 'npc' ? 15 : 5;
}

function respawn(s) {
  s.dead = false; s.hp = s.maxHp; s.slowT = s.burnT = 0;
  if (s.kind === 'player') {
    Object.assign(s, harborSpawn());
  } else {
    const p = freeSpot(); s.x = p.x; s.y = p.y; s.home = p;
  }
}

function npcThink(s) {
  // procura jogador próximo
  let target = ships.get(s.targetId);
  if (!target || target.dead || inHarbor(target) || dist(s, target) > s.aggroRange * 1.8) {
    target = null; s.targetId = null;
    for (const o of ships.values()) {
      if (o.kind !== 'player' || o.dead || inHarbor(o)) continue;
      if (dist(s, o) < s.aggroRange) { target = o; s.targetId = o.id; break; }
    }
  }
  if (target) {
    const d = dist(s, target);
    if (d > s.npcRange * 0.8) { s.destX = target.x; s.destY = target.y; }
    else s.destX = s.destY = null;
    if (d < s.npcRange && s.cooldown <= 0) {
      fire(s, target, 'ferro', s.npcDmg);
      s.cooldown = s.npcCd;
    }
  } else {
    s.wanderT -= DT;
    if (s.wanderT <= 0) {
      s.wanderT = rand(3, 7);
      s.destX = clamp(s.home.x + rand(-300, 300), 100, WORLD.w - 100);
      s.destY = clamp(s.home.y + rand(-300, 300), 100, WORLD.h - 100);
    }
  }
}

function tick() {
  for (const s of ships.values()) {
    if (s.dead) {
      s.respawnT -= DT;
      if (s.respawnT <= 0) respawn(s);
      continue;
    }
    s.cooldown -= DT;
    if (s.slowT > 0) s.slowT -= DT;
    if (s.burnT > 0) { s.burnT -= DT; damage(s, 2.5 * DT, s.burnBy, null); if (s.dead) continue; }
    if (s.kind === 'npc') npcThink(s);
    else {
      // regenera devagar no porto
      if (inHarbor(s)) s.hp = Math.min(s.maxHp, s.hp + 15 * DT);
      // canhões disparam sozinhos quando o alvo está no alcance
      const t = ships.get(s.targetId);
      if (t && !t.dead) {
        const a = AMMO[s.ammo];
        // perseguição automática até entrar no alcance (cancelada ao clicar no mar)
        if (s.chase) {
          if (dist(s, t) > a.range * 0.85) { s.destX = t.x; s.destY = t.y; }
          else s.destX = s.destY = null;
        }
        if (!inHarbor(s) && dist(s, t) <= a.range && s.cooldown <= 0) { fire(s, t, s.ammo); s.cooldown = a.cooldown; }
      }
    }
    moveShip(s);
  }
  // projéteis
  for (let i = pendingHits.length - 1; i >= 0; i--) {
    const h = pendingHits[i];
    h.t -= DT;
    if (h.t <= 0) {
      pendingHits.splice(i, 1);
      const t = ships.get(h.targetId);
      if (t && !t.dead) damage(t, h.dmg, h.shooterId, h.ammo);
    }
  }
  sendSnapshots();
}

// ---------- rede ----------
function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }

function broadcastNear(pos, msg) {
  const data = JSON.stringify(msg);
  for (const [ws, id] of clients) {
    const me = ships.get(id);
    if (me && dist(me, pos) < VIEW_RADIUS + 200 && ws.readyState === 1) ws.send(data);
  }
}

function pack(s) {
  return {
    id: s.id, k: s.kind === 'npc' ? 1 : 0, m: s.model, n: s.name,
    x: Math.round(s.x), y: Math.round(s.y), a: +s.angle.toFixed(2),
    hp: Math.ceil(s.hp), mhp: s.maxHp, d: s.dead ? 1 : 0,
    sl: s.slowT > 0 ? 1 : 0, br: s.burnT > 0 ? 1 : 0, c: s.color,
  };
}

let snapshotCounter = 0;
function sendSnapshots() {
  snapshotCounter++;
  const players = [...ships.values()].filter(s => s.kind === 'player');
  for (const [ws, id] of clients) {
    const me = ships.get(id);
    if (!me) continue;
    const visible = [];
    for (const s of ships.values()) if (dist(me, s) < VIEW_RADIUS) visible.push(pack(s));
    const msg = {
      type: 'snap', t: Date.now(), ships: visible,
      me: { id: me.id, gold: me.gold, kills: me.kills, ammo: me.ammo, target: me.targetId,
            cd: Math.max(0, me.cooldown), respawn: me.dead ? Math.ceil(me.respawnT) : 0 },
    };
    // minimapa: posição de todos os jogadores, 2x por segundo
    if (snapshotCounter % 10 === 0) {
      msg.mini = players.map(p => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), n: p.name, k: p.kills, c: p.color }));
      msg.online = players.length;
    }
    send(ws, msg);
  }
}

const COLORS = ['#e4572e', '#29335c', '#f3a712', '#a8c686', '#669bbc', '#9b5de5', '#f15bb5', '#00bbf9'];

// Ferramenta de desenvolvimento: tools/bake.html salva sprites em public/assets.
// Só aceita conexões da própria máquina e fica desligada em produção.
const ASSETS_DIR = path.join(__dirname, 'public', 'assets');
function devSaveAsset(req, res) {
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
  if (process.env.NODE_ENV === 'production' || !local) { res.writeHead(403); return res.end('proibido'); }
  if (!/^[a-z0-9_-]+\.(png|json)$/.test(name)) { res.writeHead(400); return res.end('nome inválido'); }
  const chunks = []; let size = 0;
  req.on('data', (c) => { size += c.length; if (size > 32 * 1024 * 1024) req.destroy(); else chunks.push(c); });
  req.on('end', () => {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
    fs.writeFile(path.join(ASSETS_DIR, name), Buffer.concat(chunks), (err) => {
      res.writeHead(err ? 500 : 200); res.end(err ? 'erro' : 'ok');
    });
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/dev/save-asset')) return devSaveAsset(req, res);
  if (req.url === '/world.json') { // dados públicos do mapa (usados pela ferramenta de sprites)
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ world: WORLD, islands: ISLANDS, harbor: HARBOR }));
  }
  const url = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  // /vendor/three/* serve o three.js instalado via npm (usado pela ferramenta de sprites 3D)
  const isVendor = url.startsWith('/vendor/three/');
  const root = isVendor ? path.join(__dirname, 'node_modules', 'three') : path.join(__dirname, 'public');
  const rel = isVendor ? url.slice('/vendor/three'.length) : url;
  const file = path.join(root, path.normalize(rel).replace(/^(\.\.[\/\\])+/, ''));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    const ext = path.extname(file);
    const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
                    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
wss.on('connection', (ws) => {
  let lastMsg = 0, burst = 0;
  ws.on('message', (raw) => {
    // rate limit simples
    const now = Date.now();
    if (now - lastMsg < 1000) { if (++burst > 30) return; } else { burst = 0; lastMsg = now; }
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    const id = clients.get(ws);
    const me = id && ships.get(id);

    if (msg.type === 'join' && !id) {
      const name = String(msg.name || 'Capitão').replace(/[<>]/g, '').slice(0, 16) || 'Capitão';
      const s = makeShip({
        kind: 'player', model: 'sloop', name, ...harborSpawn(),
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      });
      clients.set(ws, s.id);
      send(ws, { type: 'welcome', id: s.id, world: WORLD, islands: ISLANDS, harbor: HARBOR, ammo: AMMO });
      return;
    }
    if (msg.type === 'chat' && me) {
      const text = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!text || now - (ws.lastChat || 0) < 700) return;
      ws.lastChat = now;
      const data = JSON.stringify({ type: 'chat', from: me.name, color: me.color, text });
      for (const c of clients.keys()) if (c.readyState === 1) c.send(data);
      return;
    }
    if (!me || me.dead) return;
    if (msg.type === 'move' && Number.isFinite(msg.x) && Number.isFinite(msg.y)) {
      me.destX = clamp(msg.x, 0, WORLD.w); me.destY = clamp(msg.y, 0, WORLD.h);
      me.chase = false;
    } else if (msg.type === 'target') {
      const t = ships.get(msg.id);
      me.targetId = t && t.id !== me.id && !t.dead ? t.id : null;
      me.chase = !!me.targetId;
    } else if (msg.type === 'ammo' && AMMO[msg.ammo]) {
      me.ammo = msg.ammo;
    }
  });
  ws.on('close', () => {
    const id = clients.get(ws);
    clients.delete(ws);
    if (id) {
      ships.delete(id);
      for (const o of ships.values()) if (o.targetId === id) o.targetId = null;
    }
  });
});

setInterval(tick, 1000 / TICK_RATE);
server.listen(PORT, () => console.log(`Servidor rodando em http://localhost:${PORT}`));
