// Ponto de entrada do cliente: login → conexão → loop de render.
// O cliente só desenha e envia intenções; quem decide tudo é o servidor.
import { HARPOONS, OPTIONAL_ME, SHIP_MODELS, isShipKey, joinShip, seaName, type MeSnap, type ServerMsg } from '@seawar/shared';
import { rnd } from './art.ts';
import { initCareer } from './career.ts';
import { initMarket, setMarket } from './market.ts';
import { cauldronResult } from './cauldron.ts';
import { initAudio, play, setScene, setSea } from './audio.ts';
import { announceSound, hitSound, moodOf, noticeSound, shotSound, sinkSound } from './ouvido.ts';
import { onPhone, showPhoneNotice } from './celular.ts';
import { applyLang, t } from './i18n.ts';
initAudio();
startEngrave(); // emojis viram ícones gravados em latão; antes do idioma, que traduz o texto já sem eles
applyLang();
import { initOficina } from './oficina.ts';
import { clearToken, getToken, logout, showLogin } from './auth.ts';
import { blastFx, buffRings, effects, emit, impact, muzzle, sinkFx, telePillar, missSplash, wardBubble } from './fx.ts';
import { connect, disconnect, send } from './net.ts';
import { hideWaiting, initUpdate, justUpdated, showWaiting, updateTo } from './update.ts';
import { cancelLeave, checkLeave, initLeave, requestLeave, showLeft } from './leave.ts';
import { BODY_LIFT, frame, prepareWorldArt, resize, sinking, sizeOf } from './render.ts';
import { combatLog, underAttack } from './ui.ts';
import { miniToWorld } from './minimap.ts';
import { Sprites } from './sprites.ts';
import { cam, camHeld, canvas, proj, renderPos, setZoom, state, toScreen, toWorld, unzoom, resetClock, syncClock } from './state.ts';
import { ZOOM, settings } from './settings.ts';
import { closeTray, dockAction, initDock, refreshQuickKeys, toast } from './hud.ts';
import { initLayout, toggleHudLock, toggleMute } from './layout.ts';
import { initOptions, isCapturingKey, renderOptions } from './options.ts';
import { actionOf, CAM_KEYS, keyLabel, onSettings, saveSettings, type CamKey, type KeyAction } from './settings.ts';
import { nameChanged } from './navio.ts';
import { chatLine, chatTarget, clearChat, closeTopWindow, initUi, openWindow, sys, updateHud } from './ui.ts';
import { initParty, showInvite } from './party.ts';
import { resetTutor } from './tutor.ts';
import { initClan, setClan, setClanList, showClanInvite } from './clan.ts';
import { leagueState, setEvents, setLeague } from './league.ts';
import './style.css';
import { startEngrave } from './engrave.ts';

let lastHud = 0;
/** Remendo no casco: faíscas verdes subindo. */
const mendSparks = (x: number, y: number) => {
  for (let i = 0; i < 18; i++) emit({ type: 'spark', x: x + rnd(-30, 30), y: y + rnd(-20, 20), z: rnd(10, 40), vz: rnd(30, 70), vx: 0, vy: 0, life: rnd(0.6, 1), size: rnd(2, 3.5), color: i % 2 ? '#7dff8a' : '#e6ffd9' });
};
const emitSmokeAt = (x: number, y: number) =>
  emit({ type: 'smoke', x, y, z: 18, vz: rnd(8, 20), vx: rnd(-30, 30), vy: rnd(-30, 30), life: rnd(0.8, 1.3), size: rnd(5, 9), grow: 16 });

const chatInput = document.getElementById('chatInput') as HTMLInputElement;
/** reparo acumulado por navio, para mostrar um número só a cada instante */
const heals = new Map<number, { n: number; t: number }>();

// ---------- mensagens do servidor ----------
function handle(m: ServerMsg) {
  const now = performance.now();
  switch (m.type) {
    case 'welcome':
      Object.assign(state, { myId: m.id, myName: m.name, acc: m.acc, world: m.world, islands: m.islands, ammo: m.ammo, mapKey: 'principal', mapName: '', passages: m.passages });
      setSea('principal');
      state.ships.clear(); state.me = null; state.dest = state.hoverName = null; cam.look = null; resetClock(); resetTutor();
      prepareWorldArt();
      initDock();
      document.body.classList.add('playing');
      sys(`Bem-vindo a bordo, capitão ${m.name}. Boa caçada!`);
      break;
    case 'map': // o navio passou para outro mar
      Object.assign(state, { world: m.world, islands: m.islands, mapKey: m.key, mapName: m.name, passages: m.passages });
      setSea(m.key); play('sino');
      state.ships.clear(); state.mines = []; state.mini = []; state.boss = null; state.dest = state.hoverName = null; cam.look = null;
      effects.length = 0;
      prepareWorldArt();
      sys(`Você está ${seaName(m.key, 'no')}.`, m.key === 'principal' ? 'good' : 'bad');
      toast(m.name, m.key === 'principal' ? 'good' : 'bad');
      break;
    case 'snap': {
      syncClock(m.t, now);
      state.me = { ...state.me, ...m.me } as MeSnap; // só vem o que mudou
      for (const k of OPTIONAL_ME) if (!(k in m.me)) delete state.me[k];
      checkLeave();
      state.mines = m.mines;
      leagueState.chests = m.chests ?? [];
      state.glints = m.glints ?? [];
      state.wrecks = m.wrecks ?? [];
      if (m.rank) state.rank = m.rank;
      if (m.mini) { state.mini = m.mini; state.online = m.online ?? state.rank.length; state.boss = m.boss ?? null; }
      const seen = new Set<number>();
      for (const w of m.ships) {
        const cur = state.ships.get(typeof w === 'number' ? w : w.id), s = joinShip(w, cur?.info);
        if (!s) continue;
        seen.add(s.id);
        const snap = { x: s.x, y: s.y, a: s.a, t: m.t };
        if (!cur) state.ships.set(s.id, { buf: [snap], prev: snap, next: snap, info: s, wakeT: 0, seed: Math.random() * 10 });
        else {
          // casco subindo (reparo, kit, sangradora): número verde, somado a cada ~0,8 s
          if (!s.d && !cur.info.d && s.mhp === cur.info.mhp && s.hp > cur.info.hp) {
            const h = heals.get(s.id) ?? { n: 0, t: now };
            h.n += s.hp - cur.info.hp; heals.set(s.id, h);
            if (now - h.t > 800 && h.n >= 1) {
              effects.push({ kind: 'dmg', x: s.x + rnd(-10, 10), y: s.y, z: 110, text: '+' + Math.round(h.n), t0: now, dur: 1000, color: '#7dff8a', small: true });
              heals.set(s.id, { n: 0, t: now });
            }
          }
          cur.prev = cur.next; cur.next = snap; cur.info = s;
          if (cur.buf.push(snap) > 12) cur.buf.shift();
        }
      }
      for (const id of state.ships.keys()) if (!seen.has(id)) state.ships.delete(id);
      checkDest(now);
      hearShip(now);
      if (now - lastHud >= 90) { lastHud = now; updateHud(); } // 10x por segundo basta para ler números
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
      effects.push({ kind: 'ball', x1: sx, y1: sy, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000, ammo: m.ammo, npc });
      // salva: navios com mais canhões soltam mais balas (só visual; o servidor rola cada uma)
      const guns = !npc && shooter && isShipKey(shooter.info.m) ? SHIP_MODELS[shooter.info.m].cannons / 7 : 1;
      for (let i = 1; i < Math.min(4, Math.ceil(guns / 5)); i++) {
        const ox = rnd(-22, 22), oy = rnd(-22, 22), lag = rnd(40, 160);
        effects.push({ kind: 'ball', x1: sx + ox * 0.4, y1: sy + oy * 0.4, x2: m.x2 + ox, y2: m.y2 + oy, t0: now + lag, dur: m.flight * 1000, ammo: m.ammo, npc });
      }
      const [snd, voice] = shotSound(shooter?.info, m.ammo);
      play(snd, sx, sy, voice);
      muzzle(sx, sy, Math.atan2(m.y2 - sy, m.x2 - sx), npc);
      break;
    }
    case 'hit': {
      const s = state.ships.get(m.id);
      if (!s) break;
      const color = m.ammo === 'brasa' || m.ammo === 'mina' ? '#ff8c42' : m.ammo === 'corrente' ? '#9ad1ff' : m.ammo === 'foguete' ? '#ffe36a' : m.ammo === 'arpao' ? '#e9eef2' : '#ffd166';
      const snd = hitSound(m, s.info);
      if (snd) play(snd[0], s.next.x, s.next.y, snd[1]);
      const mineHit = m.id === state.myId, onTarget = m.id === state.me?.target;
      if (m.miss) { // a salva toda caiu na água (ou o alvo desviou)
        effects.push({ kind: 'dmg', x: s.next.x + rnd(-14, 14), y: s.next.y, z: 120, text: m.dg ? 'Esquivou' : 'Errou', t0: now, dur: 900, color: m.dg ? '#9fe8ff' : '#c9d6e2', small: true });
        if (!m.dg && m.ammo !== 'arpao' && m.ammo !== 'mina') missSplash(s.next.x, s.next.y);
        if (mineHit && m.dg) combatLog('Você esquivou de uma salva.', 'good');
        else if (onTarget) combatLog(`Sua salva ${m.dg ? 'foi esquivada por' : 'errou'} ${s.info.n}.`);
        break;
      }
      const hull = m.dmg - (m.wd ?? 0);
      if (hull > 0 || !m.wd) effects.push({ kind: 'dmg', x: s.next.x + rnd(-14, 14), y: s.next.y, z: 120, text: '-' + hull + (m.crit ? '!' : ''), t0: now, dur: m.crit ? 1400 : 1100,
        color: m.crit ? '#ffef5a' : color, ...(m.crit ? { big: true } : {}) });
      if (m.wd) wardBubble(s.next.x, s.next.y, 90 * sizeOf(s.info));
      if (m.wd) effects.push({ kind: 'dmg', x: s.next.x + rnd(18, 30), y: s.next.y, z: 100, text: '-' + m.wd, t0: now + 60, dur: 1000, color: '#7fb4ff', small: true });
      if (mineHit) underAttack();
      if (mineHit) combatLog(`Você levou ${m.dmg} de dano${m.wd ? ` (${m.wd} na Couraça)` : ''}${m.crit ? ', crítico' : ''}.`, 'bad');
      else if (onTarget) combatLog(`${s.info.n} levou ${m.dmg} de dano${m.crit ? ' (crítico!)' : ''}.`);
      if (m.ammo !== 'mina') impact(s.next.x + rnd(-10, 10), s.next.y + rnd(-8, 8), m.ammo === 'foguete' ? 'brasa' : m.ammo === 'arpao' ? 'ferro' : m.ammo);
      if (m.id === state.myId) cam.shake = Math.min(10, cam.shake + 5);
      break;
    }
    case 'harpoon': {
      play('arpao', m.x1, m.y1);
      effects.push({ kind: 'harpoon', color: HARPOONS[m.key].color, from: m.from, x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000 * 2.2 });
      break;
    }
    case 'mend': {
      effects.push({ kind: 'harpoon', color: '#7dff8a', from: m.from, x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000 * 2.2 });
      setTimeout(() => { const s = state.ships.get(m.to); if (s) { mendSparks(s.next.x, s.next.y); play('remendo', s.next.x, s.next.y); } }, m.flight * 1000);
      break;
    }
    case 'rocket': {
      play('foguete', m.x1, m.y1);
      effects.push({ kind: 'rocket', x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, t0: now, dur: m.flight * 1000 });
      for (let i = 0; i < 8; i++) emitSmokeAt(m.x1, m.y1);
      break;
    }
    case 'fx': { // efeitos de item
      const s = state.ships.get(m.id);
      if (!s) break;
      const { x, y } = s.next;
      play(m.kind === 'kit' ? 'remendo' : m.kind, x, y);
      buffRings(x, y, m.kind === 'kit' ? '#7dff8a' : m.kind === 'escudo' ? '#b58cff' : m.kind === 'amuleto' ? '#5fb8ff' : m.kind === 'fumaca' ? '#d8d8d8' : '#bfe8ff', m.kind === 'gelo' ? 50 : 75);
      if (m.kind === 'kit') mendSparks(x, y);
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
    case 'tele': telePillar(m.x, m.y); break;
    case 'blast': {
      blastFx(m.x, m.y, m.r);
      const me = state.myId != null ? state.ships.get(state.myId) : undefined;
      if (me && Math.hypot(me.next.x - m.x, me.next.y - m.y) < 400) cam.shake = Math.min(14, cam.shake + 9);
      break;
    }
    case 'sunk': {
      const s = state.ships.get(m.id);
      if (s) {
        const [snd, voice] = sinkSound(s.info);
        play(snd, s.next.x, s.next.y, voice);
        sinkFx(s.next.x, s.next.y, s.info.k === 1);
        sinking.push({ info: { ...s.info, br: 0, sh: undefined }, x: s.next.x, y: s.next.y, a: s.next.a, t0: now, seed: s.seed });
        if (m.id === state.me?.target || m.by === state.myName) combatLog(`${s.info.n} afundou${m.by ? ` (por ${m.by})` : ''}.`, 'good');
      }
      if (m.id === state.myId) sys(`Seu navio afundou${m.by ? ' (por ' + m.by + ')' : ''}.`, 'bad');
      else if (m.by && s) sys(`${s.info.n} afundou por ${m.by}.`);
      break;
    }
    case 'chat': chatLine(m.from, m.text, m.color, m.ch, m.to); break;
    case 'clan': setClan(m.clan); updateHud(); break;
    case 'clans': setClanList(m.list, m.forts); break;
    case 'league': setLeague(m.league); break;
    case 'market': setMarket(m.market); break;
    case 'cauldron': play('caldeirao'); cauldronResult(m.prizes); break;
    case 'events': setEvents(m.events); break;
    case 'clanInvite': showClanInvite(m.clan, m.tag, m.from); sys(`${m.from} convidou você para o clã [${m.tag}] ${m.clan}.`, 'good'); break;
    case 'partyInvite': showInvite(m.from, m.name); sys(`${m.name} convidou você para um grupo de caça.`, 'good'); break;
    case 'notice': {
      sys(m.text, m.kind); toast(m.text, m.kind);
      const snd = noticeSound(m.text, m.kind);
      if (snd) play(snd);
      if (/^(Saque|Porão tomado|Parte do grupo)|Baú:|Conquista/.test(m.text)) combatLog(m.text, 'good');
      break;
    }
    case 'announce': play(announceSound(m.text, m.kind)); sys(m.text, m.kind === 'boss' ? 'bad' : 'good'); toast(m.text, m.kind === 'boss' ? 'bad' : 'good'); break;
    case 'auth_error': clearToken(); kickedReason = m.reason; break;
    case 'kicked': if (m.build) { outdated = m.build; break; } kickedReason = m.reason; break;
    case 'restart': restarting = true; showWaiting(true); break;
    case 'renamed': { // a barra e os conjuntos ficam guardados pelo nome do capitão
      for (const k of ['quickbar', 'conjuntos']) { const v = localStorage.getItem(`seawar.${k}.${state.myName.toLowerCase()}`); if (v != null) localStorage.setItem(`seawar.${k}.${m.name.toLowerCase()}`, v); }
      Object.assign(state, { myName: m.name, acc: m.acc }); nameChanged(); break;
    }
  }
}

/** O que o próprio navio faz soar: água na proa, martelos no reparo, fogo a bordo e a música da luta. */
let hearAt = 0, hearFrom: { x: number; y: number; t: number } | null = null, workAt = 0, fireAt = 0;
function hearShip(now: number) {
  if (now - hearAt < 400) return;
  hearAt = now;
  const s = state.ships.get(state.myId ?? -1), me = state.me;
  if (!s || !me || s.info.d) { hearFrom = null; setScene(0, 0); return; }
  const { x, y } = s.next, v = hearFrom ? Math.hypot(x - hearFrom.x, y - hearFrom.y) / ((now - hearFrom.t) / 1000) : 0;
  hearFrom = { x, y, t: now };
  setScene(Math.min(1, v / Math.max(60, me.spd)), moodOf(me.combat, state.ships.values()));
  if (s.info.rp && now > workAt) { workAt = now + rnd(900, 1500); play('martelo', x, y); }
  if (s.info.br && now > fireAt) { fireAt = now + 900; play('queimando', x, y); }
}

// ---------- sessão ----------
let kickedReason = '';
let retry = 0, lostAt = 0;
/** o servidor avisou que vai reiniciar, e a versão publicada quando ela não é a desta página */
let restarting = false, outdated = '';
/** por quanto tempo tentar voltar sozinho (uma publicação leva um ou dois minutos) */
const GIVE_UP = 5 * 60_000;
/** saiu pelo botão: não reconecta sozinho, mostra a janela final */
let parted = false;
function entered() {
  retry = lostAt = 0; restarting = false;
  const v = justUpdated();
  if (v) { const text = `Jogo atualizado para a versão ${v}.`; toast(text, 'good'); sys(text, 'good'); }
}
async function start(message = '') {
  let token = getToken();
  if (!token || message) token = await showLogin(message);
  kickedReason = '';
  parted = false;
  clearChat();
  connect(token, {
    onMessage: (m) => { handle(m); if (m.type === 'welcome') entered(); },
    onClose: (code) => {
      state.myId = null; state.me = null; state.ships.clear();
      document.body.classList.remove('playing');
      cancelLeave(); // caiu no meio da contagem
      if (outdated) { updateTo(outdated); return; }
      if (parted) { retry = lostAt = 0; restarting = false; hideWaiting(); showLeft(); return; }
      if (code === 4003 || code === 4004 || kickedReason) { retry = lostAt = 0; restarting = false; hideWaiting(); start(kickedReason || 'Sessão encerrada.'); return; }
      // queda de rede ou atualização: tenta voltar sozinho, sem todos baterem na porta no mesmo instante
      lostAt ||= Date.now(); retry++;
      if (Date.now() - lostAt < GIVE_UP) { showWaiting(restarting); setTimeout(() => start(), Math.min(1000 * retry, 4000) + Math.random() * 1000); return; }
      retry = lostAt = 0; restarting = false; hideWaiting(); start('Não foi possível conectar ao servidor.');
    },
  });
}

// ---------- entrada ----------
function pickShip(mx: number, my: number) {
  const { x: sx, y: sy } = unzoom(mx, my);
  let best: number | null = null, bestD = 60 / cam.zoom;
  for (const [id, s] of state.ships) {
    if (id === state.myId || s.info.d) continue;
    const pos = renderPos(s, performance.now()), sc = toScreen(pos.x, pos.y, BODY_LIFT);
    const d = Math.hypot(sc.x - sx, (sc.y - sy) * 1.2);
    if (d < bestD) { best = id; bestD = d; }
  }
  return best;
}
/** O que boia perto do mouse, com o nome e o que fazer com ele. */
function pickThing(mx: number, my: number) {
  const p = toWorld(mx, my), r = 40;
  const list: [number, number, string][] = [
    ...leagueState.chests.map(([, x, y]): [number, number, string] => [x, y, 'Baú: chegue perto para abrir']),
    ...state.glints.map(([, x, y]): [number, number, string] => [x, y, 'Brilho dourado: chegue perto para recolher']),
    ...state.wrecks.map(([, x, y]): [number, number, string] => [x, y, 'Destroços: chegue perto para recolher']),
    ...state.mines.map(([, x, y, own]): [number, number, string] => [x, y, own ? 'Mina sua' : 'Mina: passe longe']),
  ];
  const hit = list.find(([x, y]) => Math.hypot(x - p.x, y - p.y) < r);
  return hit ? { x: hit[0], y: hit[1], text: hit[2] } : null;
}
canvas.addEventListener('mousemove', (e) => {
  if (state.myId == null) return;
  state.hoverId = pickShip(e.clientX, e.clientY);
  state.hoverName = state.hoverId ? null : pickThing(e.clientX, e.clientY);
  canvas.style.cursor = state.hoverId || state.hoverName ? 'pointer' : 'crosshair';
});
/** Apaga a marca do destino quando o navio chega, afunda ou fica parado (encostou numa ilha, foi abordado…). */
let movedAt = 0;
function checkDest(now: number) {
  const s = state.ships.get(state.myId ?? -1), d = state.dest;
  if (!s || !d) return;
  if (s.next.x !== s.prev.x || s.next.y !== s.prev.y) movedAt = now;
  if (s.info.d || Math.hypot(s.next.x - d.x, s.next.y - d.y) < 50 || (now - d.t > 2000 && now - movedAt > 2000)) state.dest = null;
}
/** Manda o navio navegar; quem estava saindo do jogo desistiu. */
function sailTo(x: number, y: number) {
  send({ type: 'move', x, y });
  state.dest = { x, y, t: performance.now() };
  if (cancelLeave()) toast(t('Saída cancelada: você voltou a navegar.'));
}
canvas.addEventListener('mousedown', (e) => {
  if (state.myId == null || e.button !== 0) return;
  chatInput.blur();
  const best = pickShip(e.clientX, e.clientY);
  if (best != null) send({ type: 'target', id: best });
  else {
    const p = toWorld(e.clientX, e.clientY);
    sailTo(p.x, p.y);
    if (settings.prefs.autoCenter && !settings.prefs.camFree) centerCamera();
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
  if (isCapturingKey()) return;
  if (e.key === 'Enter') { chatInput.focus(); e.preventDefault(); return; }
  if (e.key === 'Escape') { if (!e.repeat && !cancelLeave() && !closeTray() && !closeTopWindow()) openWindow('opcoes'); return; } // fecha o que estiver aberto; sem nada aberto, abre as opções
  if (document.activeElement?.matches('input:not([type=checkbox]), textarea, select')) return; // digitando ou num controle
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  const act = actionOf(e.key);
  if (!act) return;
  e.preventDefault();
  if (isCamKey(act)) { camHeld.add(act); document.body.classList.add('cam-free'); return; } // anda enquanto a tecla estiver apertada
  runAction(act);
});
const isCamKey = (a: KeyAction): a is CamKey => (CAM_KEYS as readonly string[]).includes(a);
addEventListener('keyup', (e) => { const act = actionOf(e.key); if (act && isCamKey(act)) camHeld.delete(act); });
addEventListener('blur', () => camHeld.clear());

/** Solta a câmera (não segue mais o navio) ou a prende de volta. */
function toggleCamFree() {
  settings.prefs.camFree = !settings.prefs.camFree;
  saveSettings();
  const keys = CAM_KEYS.map((a) => settings.keys[a] ? keyLabel(settings.keys[a]) : '—').join(' ');
  toast(settings.prefs.camFree ? `Câmera solta: mova com ${keys}${settings.keys.center ? ` · ${keyLabel(settings.keys.center)} volta ao navio` : ''}` : 'Câmera presa ao navio.');
}
/** O modo mudou (tecla, botão ou opções): presa, volta ao navio. */
let wasFree = settings.prefs.camFree;
const syncCamMode = () => {
  document.getElementById('camFreeBtn')?.classList.toggle('on', settings.prefs.camFree);
  if (wasFree && !settings.prefs.camFree) centerCamera();
  wasFree = settings.prefs.camFree;
};
onSettings(syncCamMode);

/** Ação de uma tecla (as teclas ficam nas opções, aba Atalhos). */
function runAction(a: KeyAction) {
  if (dockAction(a)) return;
  const windows: Partial<Record<KeyAction, string>> = { shop: 'loja', world: 'mundo', skills: 'progresso', league: 'liga', career: 'carreira', workshop: 'oficina', tavern: 'taverna', ship: 'navio', missions: 'missoes', clan: 'cla', equip: 'equipamento' };
  if (windows[a]) { openWindow(windows[a]!); return; }
  if (a === 'target') targetNearest();
  if (a === 'untarget') send({ type: 'target', id: null });
  if (a === 'center') centerCamera();
  if (a === 'camFree') toggleCamFree();
  if (a === 'zoomIn') setZoom(cam.zoom * ZOOM.step);
  if (a === 'zoomOut') setZoom(cam.zoom / ZOOM.step);
  if (a === 'hud') toggleHudLock();
  if (a === 'mute') toggleMute();
}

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
canvas.addEventListener('wheel', (e) => {
  if (state.myId == null) return;
  e.preventDefault();
  setZoom(cam.zoom * (e.deltaY < 0 ? ZOOM.step : 1 / ZOOM.step));
}, { passive: false });
// carta náutica: clicar olha aquele ponto do mar; o botão ⌖ (ou a tecla de centralizar) volta ao navio
const mini = document.getElementById('mini') as HTMLCanvasElement;
mini.addEventListener('mousedown', (e) => {
  const w = state.world;
  if (!w || e.button !== 0) return;
  const p = miniToWorld(e.clientX, e.clientY);
  // clique: navega até lá; Shift + clique: só leva a câmera para espiar
  if (e.shiftKey) { cam.look = p; document.body.classList.add('cam-free'); return; }
  sailTo(Math.round(p.x), Math.round(p.y));
  effects.push({ kind: 'marker', x: p.x, y: p.y, t0: performance.now(), dur: 700 });
});
// carta grande da janela Mapa: clicar também navega
document.getElementById('worldBody')!.addEventListener('mousedown', (e) => {
  const c = e.target as HTMLElement;
  if (e.button !== 0 || c.id !== 'seaChart' || !state.world) return;
  const p = miniToWorld(e.clientX, e.clientY, c as HTMLCanvasElement);
  sailTo(Math.round(p.x), Math.round(p.y));
});
export function centerCamera() { cam.look = null; document.body.classList.remove('cam-free'); }
for (const id of ['centerBtn', 'dockCenter']) document.getElementById(id)?.addEventListener('click', centerCamera);
document.getElementById('camFreeBtn')?.addEventListener('click', (e) => { toggleCamFree(); (e.currentTarget as HTMLElement).blur(); });
syncCamMode();
document.getElementById('zoomInBtn')?.addEventListener('click', () => setZoom(cam.zoom * ZOOM.step));
document.getElementById('zoomOutBtn')?.addEventListener('click', () => setZoom(cam.zoom / ZOOM.step));
onSettings(() => { refreshQuickKeys(); renderOptions(); });

// ---------- início ----------
initUi(() => requestLeave('conta'));
initLeave({
  leave: async (kind) => {
    // sai do mar antes de encerrar o login: senão o servidor derrubaria a conexão como sessão perdida
    if (kind === 'sair') parted = true; else kickedReason = 'Você saiu da conta.';
    disconnect();
    await logout();
  },
  reconnect: () => void start(),
});
initUpdate();
initParty();
initClan();
initCareer();
initMarket();
initOficina();
initLayout();
initOptions();
resize();
if (onPhone()) showPhoneNotice();
else {
  requestAnimationFrame(frame);
  Sprites.load().then(() => {
    if (Sprites.projection?.elevation) { proj.setElevation(Sprites.projection.elevation); resize(); }
  }).finally(() => start());
}
