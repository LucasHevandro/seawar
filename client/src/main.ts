// Ponto de entrada do cliente: login → conexão → loop de render.
// O cliente só desenha e envia intenções; quem decide tudo é o servidor.
import { SHIP_MODELS, isShipKey, type ServerMsg } from '@seawar/shared';
import { rnd } from './art.ts';
import { initCareer } from './career.ts';
import { initOficina } from './oficina.ts';
import { clearToken, getToken, logout, showLogin } from './auth.ts';
import { blastFx, effects, emit, impact, muzzle, sinkFx } from './fx.ts';
import { connect, disconnect, send } from './net.ts';
import { BODY_LIFT, frame, prepareWorldArt, resize } from './render.ts';
import { Sprites } from './sprites.ts';
import { cam, canvas, proj, renderPos, state, toScreen, toWorld } from './state.ts';
import { closeTray, handleDockKey, initDock, toast } from './hud.ts';
import { chatLine, chatTarget, clearChat, closeTopWindow, initUi, openWindow, sys, updateHud } from './ui.ts';
import { initParty, showInvite } from './party.ts';
import { initClan, setClan, setClanList, showClanInvite } from './clan.ts';
import { leagueState, setEvents, setLeague } from './league.ts';
import './style.css';

const emitSmokeAt = (x: number, y: number) =>
  emit({ type: 'smoke', x, y, z: 18, vz: rnd(8, 20), vx: rnd(-30, 30), vy: rnd(-30, 30), life: rnd(0.8, 1.3), size: rnd(5, 9), grow: 16 });

const chatInput = document.getElementById('chatInput') as HTMLInputElement;

// ---------- mensagens do servidor ----------
function handle(m: ServerMsg) {
  const now = performance.now();
  switch (m.type) {
    case 'welcome':
      Object.assign(state, { myId: m.id, myName: m.name, world: m.world, islands: m.islands, harbor: m.harbor, ammo: m.ammo, mapKey: 'principal', mapName: '', passages: m.passages });
      state.ships.clear();
      prepareWorldArt();
      initDock();
      document.body.classList.add('playing');
      sys(`Bem-vindo a bordo, capitão ${m.name}. Boa caçada!`);
      break;
    case 'map': // o navio passou para outro mar
      Object.assign(state, { world: m.world, islands: m.islands, harbor: m.harbor, mapKey: m.key, mapName: m.name, passages: m.passages });
      state.ships.clear(); state.mines = []; state.mini = []; state.boss = null;
      effects.length = 0;
      prepareWorldArt();
      sys(`Você está no ${m.name}.`, m.key === 'principal' ? 'good' : 'bad');
      toast(m.name, m.key === 'principal' ? 'good' : 'bad');
      break;
    case 'snap': {
      state.me = m.me;
      state.mines = m.mines;
      leagueState.chests = m.chests ?? [];
      state.glints = m.glints ?? [];
      if (m.mini) { state.mini = m.mini; state.online = m.online ?? m.mini.length; state.boss = m.boss ?? null; }
      const seen = new Set<number>();
      for (const s of m.ships) {
        seen.add(s.id);
        const cur = state.ships.get(s.id), snap = { x: s.x, y: s.y, a: s.a, t: now };
        if (!cur) state.ships.set(s.id, { prev: snap, next: snap, info: s, wakeT: 0, seed: Math.random() * 10 });
        else { cur.prev = cur.next; cur.next = snap; cur.info = s; }
      }
      for (const id of state.ships.keys()) if (!seen.has(id)) state.ships.delete(id);
      updateHud();
      break;
    }
    case 'shot': {
      const shooter = state.ships.get(m.from);
      let sx = m.x1, sy = m.y1;
      if (shooter && shooter.info.k === 0) { // dispara pela lateral voltada ao alvo
        const a = shooter.next.a, dx = m.x2 - m.x1, dy = m.y2 - m.y1;
        const side = Math.cos(a) * dy - Math.sin(a) * dx > 0 ? 1 : -1;
        sx += Math.cos(a + side * Math.PI / 2) * 20; sy += Math.sin(a + side * Math.PI / 2) * 20;
      }
      const npc = shooter?.info.k === 1;
      effects.push({ kind: 'ball', x1: sx, y1: sy, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000, ammo: m.ammo, npc, ...(m.splash ? { lob: m.splash } : {}) });
      // salva: navios com mais canhões soltam mais balas (só visual; o servidor rola cada uma)
      const guns = !npc && shooter && isShipKey(shooter.info.m) ? SHIP_MODELS[shooter.info.m].cannons : 1;
      for (let i = 1; i < Math.min(4, Math.ceil(guns / 5)) && !m.splash; i++) {
        const ox = rnd(-22, 22), oy = rnd(-22, 22), lag = rnd(40, 160);
        effects.push({ kind: 'ball', x1: sx + ox * 0.4, y1: sy + oy * 0.4, x2: m.x2 + ox, y2: m.y2 + oy, t0: now + lag, dur: m.flight * 1000, ammo: m.ammo, npc });
      }
      muzzle(sx, sy, Math.atan2(m.y2 - sy, m.x2 - sx), npc);
      break;
    }
    case 'hit': {
      const s = state.ships.get(m.id);
      if (!s) break;
      const color = m.ammo === 'brasa' || m.ammo === 'mina' ? '#ff8c42' : m.ammo === 'corrente' ? '#9ad1ff' : m.ammo === 'foguete' ? '#ffe36a' : m.ammo === 'arpao' ? '#e9eef2' : '#ffd166';
      if (m.miss) { // a salva toda caiu na água
        effects.push({ kind: 'dmg', x: s.next.x + rnd(-14, 14), y: s.next.y, z: 120, text: 'Errou', t0: now, dur: 900, color: '#c9d6e2', small: true });
        break;
      }
      effects.push({ kind: 'dmg', x: s.next.x + rnd(-14, 14), y: s.next.y, z: 120, text: '-' + m.dmg + (m.crit ? '!' : ''), t0: now, dur: m.crit ? 1400 : 1100,
        color: m.crit ? '#ffef5a' : color, ...(m.crit ? { big: true } : {}) });
      if (m.ammo !== 'mina') impact(s.next.x + rnd(-10, 10), s.next.y + rnd(-8, 8), m.ammo === 'foguete' ? 'brasa' : m.ammo === 'arpao' ? 'ferro' : m.ammo);
      if (m.id === state.myId) cam.shake = Math.min(10, cam.shake + 5);
      break;
    }
    case 'harpoon': {
      effects.push({ kind: 'harpoon', from: m.from, x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000 * 2.2 });
      break;
    }
    case 'rocket': {
      effects.push({ kind: 'rocket', x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000 });
      for (let i = 0; i < 8; i++) emitSmokeAt(m.x1, m.y1);
      break;
    }
    case 'fx': { // efeitos de item
      const s = state.ships.get(m.id);
      if (!s) break;
      const { x, y } = s.next;
      if (m.kind === 'amuleto') for (let i = 0; i < 26; i++) {
        const a = rnd(0, Math.PI * 2), r = rnd(20, 60);
        emit({ type: 'spark', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.6, z: rnd(10, 60), vz: rnd(30, 70), vx: 0, vy: 0, life: rnd(0.6, 1.1), size: rnd(2, 3.5), color: i % 2 ? '#5fb8ff' : '#dff2ff' });
      }
      if (m.kind === 'fumaca') for (let i = 0; i < 30; i++)
        emit({ type: 'smoke', x: x + rnd(-40, 40), y: y + rnd(-30, 30), z: rnd(5, 30), vz: rnd(6, 20), vx: rnd(-40, 40), vy: rnd(-30, 30), life: rnd(1.5, 2.5), size: rnd(14, 24), grow: 26 });
      if (m.kind === 'gelo') {
        for (let i = 0; i < 24; i++) {
          const a = rnd(0, Math.PI * 2), v = rnd(40, 120);
          emit({ type: 'spark', x, y, z: 20, vz: rnd(30, 90), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.5, 0.9), size: rnd(2, 3.5), color: i % 2 ? '#bfe8ff' : '#ffffff', grav: 200 });
        }
        if (m.id === state.myId) toast('Seu navio está preso no gelo!', 'bad');
      }
      break;
    }
    case 'blast': {
      blastFx(m.x, m.y, m.r);
      const me = state.myId != null ? state.ships.get(state.myId) : undefined;
      if (me && Math.hypot(me.next.x - m.x, me.next.y - m.y) < 400) cam.shake = Math.min(14, cam.shake + 9);
      break;
    }
    case 'sunk': {
      const s = state.ships.get(m.id);
      if (s) sinkFx(s.next.x, s.next.y, s.info.k === 1);
      if (m.id === state.myId) sys(`Seu navio afundou${m.by ? ' (por ' + m.by + ')' : ''}.`, 'bad');
      else if (m.by && s) sys(`${s.info.n} afundou por ${m.by}.`);
      break;
    }
    case 'chat': chatLine(m.from, m.text, m.color, m.ch); break;
    case 'clan': setClan(m.clan); updateHud(); break;
    case 'clans': setClanList(m.list, m.forts); break;
    case 'league': setLeague(m.league); break;
    case 'events': setEvents(m.events); break;
    case 'clanInvite': showClanInvite(m.clan, m.tag, m.from); sys(`${m.from} convidou você para o clã [${m.tag}] ${m.clan}.`, 'good'); break;
    case 'partyInvite': showInvite(m.from, m.name); sys(`${m.name} convidou você para um grupo de caça.`, 'good'); break;
    case 'notice': sys(m.text, m.kind); toast(m.text, m.kind); break;
    case 'announce': sys(m.text, m.kind === 'boss' ? 'bad' : 'good'); toast(m.text, m.kind === 'boss' ? 'bad' : 'good'); break;
    case 'auth_error': clearToken(); kickedReason = m.reason; break;
    case 'kicked': kickedReason = m.reason; break;
  }
}

// ---------- sessão ----------
let kickedReason = '';
let retry = 0;
async function start(message = '') {
  let token = getToken();
  if (!token || message) token = await showLogin(message);
  kickedReason = '';
  clearChat();
  connect(token, {
    onMessage: (m) => { if (m.type === 'welcome') retry = 0; handle(m); },
    onClose: (code) => {
      state.myId = null; state.me = null; state.ships.clear();
      document.body.classList.remove('playing');
      if (code === 4003 || code === 4004 || kickedReason) { start(kickedReason || 'Sessão encerrada.'); return; }
      // queda de rede: tenta voltar sozinho algumas vezes
      if (++retry <= 5) { setTimeout(() => start(), 1000 * retry); return; }
      retry = 0; start('Não foi possível conectar ao servidor.');
    },
  });
}

// ---------- entrada ----------
function pickShip(sx: number, sy: number) {
  let best: number | null = null, bestD = 60;
  for (const [id, s] of state.ships) {
    if (id === state.myId || s.info.d) continue;
    const pos = renderPos(s, performance.now()), sc = toScreen(pos.x, pos.y, BODY_LIFT);
    const d = Math.hypot(sc.x - sx, (sc.y - sy) * 1.2);
    if (d < bestD) { best = id; bestD = d; }
  }
  return best;
}
canvas.addEventListener('mousemove', (e) => {
  if (state.myId == null) return;
  state.hoverId = pickShip(e.clientX, e.clientY);
  canvas.style.cursor = state.hoverId ? 'pointer' : 'crosshair';
});
canvas.addEventListener('mousedown', (e) => {
  if (state.myId == null || e.button !== 0) return;
  chatInput.blur();
  const best = pickShip(e.clientX, e.clientY);
  if (best != null) send({ type: 'target', id: best });
  else {
    const p = toWorld(e.clientX, e.clientY);
    send({ type: 'move', x: p.x, y: p.y });
    effects.push({ kind: 'marker', x: p.x, y: p.y, t0: performance.now(), dur: 700 });
  }
});
addEventListener('keydown', (e) => {
  if (state.myId == null) return;
  if (document.activeElement === chatInput) {
    if (e.key === 'Enter') {
      const t = chatInput.value.trim();
      if (t) { const c = chatTarget(t); if (c.text) send({ type: 'chat', ...c }); }
      chatInput.value = ''; chatInput.blur();
    }
    if (e.key === 'Escape') chatInput.blur();
    return;
  }
  if (e.key === 'Enter') { chatInput.focus(); e.preventDefault(); return; }
  if (e.repeat) return;
  if (handleDockKey(e)) { e.preventDefault(); return; }
  if (e.key === 'l' || e.key === 'L') { openWindow('loja'); return; }
  if (e.key === 'm' || e.key === 'M') { openWindow('mundo'); return; }
  if (e.key === 't' || e.key === 'T') { openWindow('progresso'); return; }
  if (e.key === 'l' || e.key === 'L') { openWindow('liga'); return; }
  if (e.key === 'Escape' && !closeTray() && !closeTopWindow()) send({ type: 'target', id: null });
  if (e.key === 'Tab') { e.preventDefault(); targetNearest(); }
});

/** Tab: seleciona a criatura mais próxima; apertar de novo passa para a seguinte. */
function targetNearest() {
  const mine = state.myId != null ? state.ships.get(state.myId) : undefined;
  if (!mine) return;
  const list = [...state.ships.values()]
    .filter((s) => s.info.k === 1 && !s.info.d)
    .map((s) => ({ id: s.info.id, d: Math.hypot(s.next.x - mine.next.x, s.next.y - mine.next.y) }))
    .filter((s) => s.d < 1100)
    .sort((a, b) => a.d - b.d);
  if (!list.length) return;
  const i = list.findIndex((s) => s.id === state.me?.target);
  send({ type: 'target', id: list[(i + 1) % list.length]!.id });
}
addEventListener('resize', resize);

// ---------- início ----------
initUi(async () => { await logout(); disconnect(); });
initParty();
initClan();
initCareer();
initOficina();
resize();
requestAnimationFrame(frame);
Sprites.load().then(() => {
  if (Sprites.projection?.elevation) { proj.setElevation(Sprites.projection.elevation); resize(); }
}).finally(() => start());
