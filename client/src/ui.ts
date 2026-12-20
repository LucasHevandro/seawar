// Interface HTML: painel do capitão, alvo, chat e janelas. A barra inferior fica em hud.ts.
import { MONSTERS, SHIP_MODELS, ZONES, shipStats, isMonsterKey, zoneAt, type AmmoKey, type ZoneKey } from '@seawar/shared';
import { toast, updateDock } from './hud.ts';
import { renderMissions, updateMissionTracker } from './missions.ts';
import { renderShop, updateShop } from './shop.ts';
import { cam, state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const AMMO_INFO: Record<AmmoKey, { label: string; icon: string; desc: string }> = {
  ferro:    { label: 'Ferro', icon: 'ball-iron', desc: 'Bala sólida. Dano alto.' },
  corrente: { label: 'Corrente', icon: 'ball-chain', desc: 'Rasga velas: deixa o alvo lento.' },
  brasa:    { label: 'Brasa', icon: 'ball-fire', desc: 'Incendeia o alvo por alguns segundos.' },
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const bar = (el: HTMLElement, frac: number) => { el.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; };

let lastZone: ZoneKey | null = null;

/** Zona onde o capitão está; avisa ao cruzar para outra. */
function updateZone(x: number, y: number) {
  const z = zoneAt(x, y), def = ZONES[z], el = $('zone');
  el.textContent = def.name; el.style.color = def.color;
  el.title = `Nível sugerido: ${def.level}`;
  if (lastZone && lastZone !== z) {
    const deeper = def.from > ZONES[lastZone].from;
    const text = deeper ? `Você entrou no ${def.name} (nível sugerido ${def.level}).` : `De volta: ${def.name}.`;
    sys(text, deeper ? 'bad' : 'good'); toast(text, deeper ? 'bad' : 'good');
  }
  lastZone = z;
}

export function updateHud() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  $('capName').textContent = mine.n;
  $('capFlag').style.background = mine.c ?? '#888';
  $('gold').textContent = String(me.gold); $('kills').textContent = String(me.kills);
  $('coords').textContent = `${Math.round(cam.x / 10)} : ${Math.round(cam.y / 10)}`;
  updateZone(cam.x, cam.y);
  updateMissionTracker();
  renderMissions();
  $('online').textContent = `${state.online} capitão(ães) no mar`;
  const target = me.target != null ? state.ships.get(me.target)?.info : undefined;
  $('targetFrame').hidden = !target;
  if (target) {
    $('tName').textContent = target.n;
    $('tKind').textContent = target.k === 1
      ? `${target.b ? 'Chefão' : 'Criatura marinha'} · Nível ${target.lv ?? 1}${isMonsterKey(target.m) ? ` · ${ZONES[MONSTERS[target.m].zone].name}` : ''}`
      : 'Capitão';
    bar($('tHp'), target.hp / target.mhp); $('tHpText').textContent = `${target.hp} / ${target.mhp}`;
    $('tFx').textContent = (target.sl ? '⛓ lento ' : '') + (target.br ? '🔥 em chamas' : '');
  }
  updateDock();
  $('dead').style.display = me.respawn ? 'flex' : 'none';
  $('deadTimer').textContent = me.respawn ? String(me.respawn) : '';
  if (!$('win-navio').hidden) renderShipWindow();
  if (!$('win-ranking').hidden) renderRanking();
  updateShop();
  $('shopBtn').classList.toggle('glow', me.port === 1);
}

// ---------- chat ----------
let chatTab = 'todos';
const applyFilter = (d: HTMLElement) => { d.hidden = chatTab !== 'todos' && d.dataset.tab !== chatTab; };
function chatAppend(node: HTMLElement) {
  const log = $('chatLog'), stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 8;
  applyFilter(node);
  log.appendChild(node);
  while (log.children.length > 120) log.firstChild!.remove();
  if (stick) log.scrollTop = log.scrollHeight;
}
export function chatLine(from: string, text: string, color?: string) {
  const d = document.createElement('div'); d.className = 'msg'; d.dataset.tab = 'geral';
  const n = document.createElement('b'); n.textContent = from + ': '; n.style.color = color || '#ffd98a';
  d.append(n, document.createTextNode(text));
  chatAppend(d);
}
export function sys(text: string, kind?: 'bad' | 'good') {
  const d = document.createElement('div'); d.className = 'msg sys' + (kind ? ' ' + kind : ''); d.dataset.tab = 'sistema';
  d.textContent = '⚓ ' + text;
  chatAppend(d);
}
export function clearChat() { $('chatLog').innerHTML = ''; }

// ---------- janelas ----------
export function closeTopWindow() {
  const open = [...document.querySelectorAll<HTMLElement>('.window')].find((w) => !w.hidden);
  if (open) { open.hidden = true; return true; }
  return false;
}
export function openWindow(name: string) {
  const w = $('win-' + name);
  const wasOpen = !w.hidden;
  document.querySelectorAll<HTMLElement>('.window').forEach((x) => { x.hidden = true; });
  if (wasOpen) return;
  w.hidden = false;
  if (name === 'navio') renderShipWindow();
  if (name === 'ranking') renderRanking();
  if (name === 'loja') renderShop();
  if (name === 'missoes') renderMissions(true);
}
function renderShipWindow() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  const model = SHIP_MODELS[me.model], st = shipStats(model, me.lvl, me.up);
  const rows = (Object.keys(state.ammo) as AmmoKey[]).map((k) => {
    const a = state.ammo[k];
    return `<tr${k === me.ammo ? ' class="on"' : ''}><td><span class="ball mini ${AMMO_INFO[k].icon}"></span> ${AMMO_INFO[k].label}</td><td>${a.dmg}</td><td>${a.range}</td><td>${a.cooldown}s</td></tr>`;
  }).join('');
  $('shipBody').innerHTML = `
    <div class="ship-head"><span class="flag" style="background:${escapeHtml(mine.c ?? '#888')}"></span><div><b>${model.name}</b><br><small>${model.desc}</small></div></div>
    <div class="stat"><span>Casco</span><b>${mine.hp} / ${mine.mhp}</b></div>
    <div class="stat"><span>Velocidade</span><b>${st.speed} nós</b></div>
    <div class="stat"><span>Dano dos canhões</span><b>${Math.round(st.dmgMul * 100)}%</b></div>
    <div class="stat"><span>Canhões</span><b>${model.cannons} (${model.cannons / 2} por bordo)</b></div>
    <div class="stat"><span>Frota</span><b>${me.fleet.map((k) => SHIP_MODELS[k].name).join(', ')}</b></div>
    <div class="stat"><span>Melhorias</span><b>casco ${me.up.casco} · canhões ${me.up.canhoes} · velas ${me.up.velas}</b></div>
    <div class="stat"><span>Nível</span><b>${me.lvl} (${me.xp} XP)</b></div>
    <div class="stat"><span>Inimigos afundados</span><b>${me.kills}</b></div>
    <h4>Munições</h4>
    <table><tr><th></th><th>Dano</th><th>Alcance</th><th>Recarga</th></tr>${rows}</table>`;
}
function renderRanking() {
  const list = [...state.mini].sort((a, b) => b.k - a.k);
  $('rankBody').innerHTML = `<table><tr><th>#</th><th>Capitão</th><th>Afundados</th></tr>${
    list.map((p, i) => `<tr${p.id === state.myId ? ' class="on"' : ''}><td>${i + 1}</td><td><span class="flag sm" style="background:${escapeHtml(p.c)}"></span> ${escapeHtml(p.n)}</td><td>${p.k}</td></tr>`).join('')}</table>`;
}

export function initUi(onLogout: () => void) {
  $('missionTracker').onclick = () => openWindow('missoes');
  document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => { b.onclick = () => openWindow(b.dataset.open!); });
  document.querySelectorAll<HTMLElement>('.window .close').forEach((b) => { b.onclick = () => { b.closest<HTMLElement>('.window')!.hidden = true; }; });
  document.querySelectorAll<HTMLButtonElement>('#chatTabs button').forEach((b) => {
    b.onclick = () => {
      chatTab = b.dataset.tab!;
      document.querySelectorAll('#chatTabs button').forEach((x) => x.classList.toggle('on', x === b));
      for (const d of $('chatLog').children) applyFilter(d as HTMLElement);
      $('chatLog').scrollTop = $('chatLog').scrollHeight;
    };
  });
  $('logoutBtn').onclick = onLogout;
}
