// Interface HTML: painel do capitão, alvo, barra de ações, chat e janelas.
import type { AmmoKey } from '@seawar/shared';
import { send } from './net.ts';
import { cam, state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const AMMO_INFO: Record<AmmoKey, { label: string; icon: string; desc: string }> = {
  ferro:    { label: 'Ferro', icon: 'ball-iron', desc: 'Bala sólida. Dano alto.' },
  corrente: { label: 'Corrente', icon: 'ball-chain', desc: 'Rasga velas: deixa o alvo lento.' },
  brasa:    { label: 'Brasa', icon: 'ball-fire', desc: 'Incendeia o alvo por alguns segundos.' },
};
const LOCKED: [string, string][] = [['🛠', 'Kit de reparo'], ['💣', 'Mina'], ['🚀', 'Foguete'], ['🧭', 'Teleporte'], ['🛡', 'Escudo'], ['⚓', 'Âncora'], ['🍖', 'Ração']];

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const bar = (el: HTMLElement, frac: number) => { el.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; };

export function buildActionBar() {
  const el = $('actions'); el.innerHTML = '';
  const keys = Object.keys(state.ammo) as AmmoKey[];
  keys.forEach((k, i) => {
    const a = state.ammo[k], info = AMMO_INFO[k];
    const b = document.createElement('button');
    b.className = 'slot'; b.dataset.ammo = k;
    b.title = `${info.label} — ${info.desc}\nDano ${a.dmg} · alcance ${a.range} · recarga ${a.cooldown}s`;
    b.innerHTML = `<span class="key">${i + 1}</span><span class="ball ${info.icon}"></span><span class="lbl">${info.label}</span><span class="cd"></span>`;
    b.onclick = () => send({ type: 'ammo', ammo: k });
    el.appendChild(b);
  });
  LOCKED.forEach(([icon, label], j) => {
    const b = document.createElement('button');
    b.className = 'slot locked'; b.title = `${label} — em breve`;
    b.innerHTML = `<span class="key">${(keys.length + j + 1) % 10}</span><span class="emoji">${icon}</span><span class="lbl">${label}</span><span class="lock">🔒</span>`;
    el.appendChild(b);
  });
}

export function updateHud() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  $('capName').textContent = mine.n;
  $('capFlag').style.background = mine.c ?? '#888';
  bar($('hpFill'), mine.hp / mine.mhp); $('hpText').textContent = `${mine.hp} / ${mine.mhp}`;
  $('gold').textContent = String(me.gold); $('kills').textContent = String(me.kills);
  $('coords').textContent = `${Math.round(cam.x / 10)} : ${Math.round(cam.y / 10)}`;
  $('online').textContent = `${state.online} capitão(ães) no mar`;
  const target = me.target != null ? state.ships.get(me.target)?.info : undefined;
  $('targetFrame').hidden = !target;
  if (target) {
    $('tName').textContent = target.n;
    $('tKind').textContent = target.k === 1 ? 'Criatura marinha' : 'Capitão';
    bar($('tHp'), target.hp / target.mhp); $('tHpText').textContent = `${target.hp} / ${target.mhp}`;
    $('tFx').textContent = (target.sl ? '⛓ lento ' : '') + (target.br ? '🔥 em chamas' : '');
  }
  const cur = state.ammo[me.ammo];
  for (const b of $('actions').querySelectorAll<HTMLElement>('[data-ammo]')) {
    const on = b.dataset.ammo === me.ammo;
    b.classList.toggle('on', on);
    b.querySelector<HTMLElement>('.cd')!.style.transform = `scaleY(${on && cur ? Math.min(1, me.cd / cur.cooldown) : 0})`;
  }
  $('dead').style.display = me.respawn ? 'flex' : 'none';
  $('deadTimer').textContent = me.respawn ? String(me.respawn) : '';
  if (!$('win-navio').hidden) renderShipWindow();
  if (!$('win-ranking').hidden) renderRanking();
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
export function sys(text: string, kind?: 'bad') {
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
function openWindow(name: string) {
  const w = $('win-' + name);
  const wasOpen = !w.hidden;
  document.querySelectorAll<HTMLElement>('.window').forEach((x) => { x.hidden = true; });
  if (wasOpen) return;
  w.hidden = false;
  if (name === 'navio') renderShipWindow();
  if (name === 'ranking') renderRanking();
}
function renderShipWindow() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  const rows = (Object.keys(state.ammo) as AmmoKey[]).map((k) => {
    const a = state.ammo[k];
    return `<tr${k === me.ammo ? ' class="on"' : ''}><td><span class="ball mini ${AMMO_INFO[k].icon}"></span> ${AMMO_INFO[k].label}</td><td>${a.dmg}</td><td>${a.range}</td><td>${a.cooldown}s</td></tr>`;
  }).join('');
  $('shipBody').innerHTML = `
    <div class="ship-head"><span class="flag" style="background:${escapeHtml(mine.c ?? '#888')}"></span><div><b>Chalupa</b><br><small>Navio inicial</small></div></div>
    <div class="stat"><span>Casco</span><b>${mine.hp} / ${mine.mhp}</b></div>
    <div class="stat"><span>Velocidade</span><b>170 nós</b></div>
    <div class="stat"><span>Canhões</span><b>8 (4 por bordo)</b></div>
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
