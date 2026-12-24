// Barra de baixo: medidores (Couraça, casco, canhões e experiência), atalhos 1 a 0 em várias
// páginas, fileira de comandos e os menus suspensos (munição, arpão, itens...) que abrem acima dela.
import { play } from './audio.ts';
import { BONUS_MAPS, HARPOON, MAX_LEVEL, PASSIVE_KEYS, SHIP_MODELS, reloadOf, bonusName, openTest, testProgress, MAPS, passageAt, seaBlock, seaName, testGoalText, xpAt, type AmmoKey, type PassiveKey } from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';
import { seaMastery, xpPart } from './missions.ts';
import { $live, live } from './dom.ts';
import { icon } from './icons.ts';
import { keyLabel, settings, type KeyAction } from './settings.ts';
import { AMMO_LOOK, ICON, ITEMS, PASSIVE_LOOK, byId, hunting, present, shortOf, stateOf, type ItemDef, type Pop, myBattery, inStock } from './itens.ts';
import { openWindow } from './ui.ts';
import { t } from './i18n.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- atalhos ----------
/** Páginas de atalhos; cada uma tem 10 espaços, usados pelas teclas 1 a 0. */
const PAGES = 4, SLOTS = 10, ALL_SLOTS = PAGES * SLOTS;
// só munição e itens: os comandos já têm botão e tecla próprios logo abaixo
const DEFAULT_QUICK = ['ammo:ferro', 'ammo:corrente', 'ammo:brasa', 'item:kit', 'item:escudo', 'item:mina', 'item:foguete', 'item:amuleto', 'item:fumaca', 'item:gelo'];
const pad = (list: (string | null)[]) => Array.from({ length: ALL_SLOTS }, (_, i) => list[i] ?? null);
let quick: (string | null)[] = pad(DEFAULT_QUICK);
let page = 0;
const quickKey = () => `seawar.quickbar.${state.myName.toLowerCase()}`;
const saveQuick = () => { try { localStorage.setItem(quickKey(), JSON.stringify(quick)); } catch { /* sem espaço: vale só nesta visita */ } };

function loadQuick() {
  page = 0;
  quick = pad(DEFAULT_QUICK);
  try {
    const saved = JSON.parse(localStorage.getItem(quickKey()) ?? 'null') as unknown;
    // barras salvas antes das páginas tinham 10 ou 20 espaços: viram a primeira e a segunda página
    if (Array.isArray(saved) && saved.length >= SLOTS && saved.length % SLOTS === 0) quick = pad(saved.map((id) => (typeof id === 'string' && byId.has(id) ? id : null)));
  } catch { /* usa o padrão */ }
}

/** Troca {ação} pela tecla configurada. */
const withKeys = (s: string) => s.replace(/\{(\w+)\}/g, (_, a: string) => a in settings.keys ? keyLabel(settings.keys[a as KeyAction]) : a);
const tooltip = (it: ItemDef) => `${it.name}\n${withKeys(it.desc)}`;
const face = (ico: string) => `<span class="slot-ico">${ico}</span><span class="qty"></span><span class="cdmask"></span>`;

/** Com o cadeado fechado nada se arrasta; o aviso explica por quê. */
function mayDrag(e: DragEvent) {
  if (!settings.ui.locked) return true;
  e.preventDefault();
  toast('Barra travada: abra o cadeado ao lado dela para arrastar.');
  return false;
}
function dragItem(el: HTMLElement, id: string) {
  el.draggable = true;
  el.ondragstart = (e) => { if (!mayDrag(e)) return; e.dataTransfer!.setData('text/plain', `item:${id}`); e.dataTransfer!.effectAllowed = 'copy'; };
}

function renderQuick() {
  const bar = $('quickbar');
  bar.innerHTML = '';
  $('quickPage').textContent = String(page + 1);
  for (let j = 0; j < SLOTS; j++) {
    const i = page * SLOTS + j, id = quick[i], it = id ? byId.get(id) : undefined;
    const b = document.createElement('button');
    b.className = 'qslot' + (it ? '' : ' empty');
    if (it) { b.dataset.item = it.id; b.title = tooltip(it); }
    const key = settings.keys[`slot${j + 1}` as KeyAction], own = i >= SLOTS && i < SLOTS * 2 ? settings.keys[`slot${i + 1}` as KeyAction] : '';
    b.innerHTML = `${own ? `<span class="own">${keyLabel(own)}</span>` : ''}<span class="key">${key ? keyLabel(key) : ''}</span>${it ? face(it.icon) : ''}`;
    b.onclick = () => it?.use();
    b.oncontextmenu = (e) => { e.preventDefault(); if (it && !settings.ui.locked) { quick[i] = null; saveQuick(); renderQuick(); } };
    b.draggable = !!it;
    b.ondragstart = (e) => { if (!it || !mayDrag(e)) return; e.dataTransfer!.setData('text/plain', `slot:${i}`); e.dataTransfer!.effectAllowed = 'move'; };
    // arrastou um atalho para fora da barra: remove
    b.ondragend = (e) => { if (!settings.ui.locked && e.dataTransfer!.dropEffect === 'none' && !bar.matches(':hover')) { quick[i] = null; saveQuick(); renderQuick(); } };
    b.ondragover = (e) => { if (settings.ui.locked) return; e.preventDefault(); b.classList.add('drop'); };
    b.ondragleave = () => b.classList.remove('drop');
    b.ondrop = (e) => {
      e.preventDefault(); b.classList.remove('drop');
      if (settings.ui.locked) return;
      const data = e.dataTransfer!.getData('text/plain');
      if (data.startsWith('slot:')) {
        const from = Number(data.slice(5));
        if (!(from >= 0 && from < ALL_SLOTS)) return;
        [quick[from], quick[i]] = [quick[i]!, quick[from]!];
      } else if (data.startsWith('item:') && byId.has(data.slice(5))) {
        const id = data.slice(5), was = quick.indexOf(id, page * SLOTS);
        if (was >= 0 && was < (page + 1) * SLOTS) quick[was] = quick[i]!; // já estava nesta página: troca de lugar
        quick[i] = id;
      } else return;
      saveQuick(); renderQuick(); updateDock();
    };
    bar.appendChild(b);
  }
}
function turnQuick(by: number) { page = (page + by + PAGES) % PAGES; renderQuick(); updateDock(); }

// ---------- conjuntos (munição e passivos salvos) ----------
interface GearSet { ammo: AmmoKey; pv: PassiveKey[] }
const SETS = 4, ROMAN = ['I', 'II', 'III', 'IV'];
let sets: (GearSet | null)[] = Array(SETS).fill(null);
const setsKey = () => `seawar.conjuntos.${state.myName.toLowerCase()}`;
function loadSets() {
  try {
    const saved = JSON.parse(localStorage.getItem(setsKey()) ?? 'null') as unknown;
    sets = Array.isArray(saved) && saved.length === SETS ? saved.map((x) => (x && typeof x === 'object' ? x as GearSet : null)) : Array(SETS).fill(null);
  } catch { sets = Array(SETS).fill(null); }
}
const setText = (g: GearSet) => `${AMMO_LOOK[g.ammo].name}${g.pv.length ? ' · ' + g.pv.map((k) => PASSIVE_LOOK[k].name).join(', ') : ''}`;
/** Guarda no conjunto o que está em uso agora. */
export function saveSet(i: number) {
  const me = state.me;
  if (!me) return;
  sets[i] = { ammo: me.ammo, pv: [...me.pv] };
  localStorage.setItem(setsKey(), JSON.stringify(sets));
  toast(`Conjunto ${ROMAN[i]} salvo: ${setText(sets[i]!)}.`, 'good');
  refreshQuickKeys();
}
/** Troca para a munição e os passivos do conjunto. */
export function applySet(i: number) {
  const me = state.me, g = sets[i];
  if (!me) return;
  if (!g) { toast(`Conjunto ${ROMAN[i]} vazio: botão direito (ou Shift + clique) guarda o que você está usando.`); return; }
  if (me.ammo !== g.ammo) send({ type: 'ammo', ammo: g.ammo });
  for (const k of PASSIVE_KEYS) if (me.pv.includes(k) !== g.pv.includes(k)) send({ type: 'passive', item: k, on: g.pv.includes(k) });
  toast(`Conjunto ${ROMAN[i]}: ${setText(g)}.`);
}

const setTitle = (i: number) => { const g = sets[i], key = settings.keys[`set${i + 1}` as KeyAction];
  return `${g ? `Conjunto ${ROMAN[i]}: ${setText(g)}` : `Conjunto ${ROMAN[i]} vazio`}\nClique: usar · botão direito ou Shift + clique: guardar o atual${key ? ` · tecla ${keyLabel(key)}` : ''}`; };
/** O conjunto é igual ao que está em uso? */
const setOn = (g: GearSet | null) => { const me = state.me; return !!g && !!me && g.ammo === me.ammo && PASSIVE_KEYS.every((k) => me.pv.includes(k) === g.pv.includes(k)); };

// ---------- fileira de comandos ----------
interface Cmd { /** nome curto embaixo do ícone */ tag?: string; label: string; icon: string; title?: string; key?: KeyAction; item?: string; pop?: Pop; win?: string; set?: number; use?: () => void }
const act = (id: string, key?: KeyAction): Cmd => { const it = byId.get(id)!; return { label: it.name, icon: it.icon, title: tooltip(it), key, item: id, use: it.use }; };
const POPS: Record<Pop, { tag?: string; label: string; title: string; icon: string }> = {
  municao: { label: 'Munição', title: 'Escolher munição', icon: '' },
  arpao: { label: 'Arpão', title: 'Escolher arpão', icon: icon('tridente') },
  outros: { tag: 'No alvo', label: 'Nos outros', title: 'Usar item em outros', icon: icon('alvo') },
  voce: { tag: 'Em mim', label: 'Em você', title: 'Usar item em você', icon: icon('escudo') },
  diversos: { tag: 'Viagem', label: 'Outros itens', title: 'Usar outros itens', icon: icon('caixa') },
};
const menu = (p: Pop, item?: string): Cmd => ({ tag: POPS[p].tag, label: POPS[p].label, icon: POPS[p].icon, title: POPS[p].title, pop: p, item });
const win = (name: string, label: string, ico: string, key?: KeyAction): Cmd => ({ label, icon: icon(ico), title: label, key, win: name, item: `win:${name}`, use: () => openWindow(name) });
const cmdPages = (): Cmd[][] => [
  [act('act:attack', 'attack'), { ...act('act:stop'), tag: 'Parar' }, act('act:board', 'board'), menu('municao', `ammo:${state.me?.ammo ?? 'ferro'}`), menu('arpao', `arp:${state.me?.harp ?? 'arpao'}`), menu('outros'), menu('voce'), menu('diversos'),
    win('caldeirao', 'Caldeirão', 'frasco'), act('act:repair', 'repair')],
  [win('equipamento', 'Canhões', 'canhao'), ...ROMAN.map((r, i): Cmd => ({ label: `Conjunto ${r}`, icon: `<b class="roman">${r}</b>`, tag: `Conj. ${r}`, title: setTitle(i), key: `set${i + 1}` as KeyAction, set: i })),
    win('loja', 'Loja', 'balanca', 'shop'), win('missoes', 'Missões', 'pergaminho', 'missions'), win('taverna', 'Taverna', 'barril', 'tavern'), win('oficina', 'Oficina', 'martelo', 'workshop'), { ...win('mundo', 'Mapa', 'globo', 'world') }, win('progresso', 'Talentos', 'estrela', 'skills')],
];
let cmdPage = 0;
function renderMainbar() {
  const bar = $('mainbar'), pages = cmdPages();
  bar.innerHTML = '';
  $('cmdPage').textContent = String(cmdPage + 1);
  for (const c of pages[cmdPage]!) {
    const b = document.createElement('button'), key = c.key && settings.keys[c.key];
    b.className = 'mbtn';
    b.title = c.title ?? c.label;
    b.setAttribute('aria-label', c.label);
    b.innerHTML = `${key ? `<span class="key">${keyLabel(key)}</span>` : ''}${face(c.icon)}<span class="tag">${c.tag ?? c.label}</span><span class="wait"></span>${c.pop ? '<span class="caret">▲</span>' : ''}`;
    if (c.item) b.dataset.item = c.item;
    if (c.pop) { b.dataset.pop = c.pop; b.onclick = () => togglePop(c.pop!); }
    else if (c.set != null) {
      const i = c.set;
      b.dataset.set = String(i);
      b.onclick = (e) => (e.shiftKey ? saveSet(i) : applySet(i));
      b.oncontextmenu = (e) => { e.preventDefault(); saveSet(i); };
    } else b.onclick = () => c.use?.();
    if (c.item && !c.pop && byId.has(c.item)) dragItem(b, c.item);
    bar.appendChild(b);
  }
}
function turnCmds(by: number) {
  const n = cmdPages().length;
  cmdPage = (cmdPage + by + n) % n;
  closeLoose(); renderMainbar(); updateDock();
}

// ---------- menus suspensos ----------
/** Acima disto o menu ganha a segunda coluna; e a busca. */
const ONE_COL = 5, SEARCH_FROM = 7;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pops = new Map<Pop, { el: HTMLElement; pinned: boolean; ids: string }>();
const itemsOf = (p: Pop) => ITEMS.filter((i) => i.pop === p && present(i.id) && inStock(i.id));

function togglePop(p: Pop) {
  if (pops.has(p)) { closePop(p); return; }
  closeLoose();
  const el = document.createElement('section');
  el.className = 'pop panel';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', POPS[p].title);
  el.innerHTML = `<header><b>${POPS[p].title}</b><button class="pin"></button><button class="x" title="Fechar">✕</button></header>
    <label class="pop-search">${icon('lupa')}<input type="text" maxlength="30" placeholder="Buscar…" aria-label="Buscar"><button title="Limpar a busca" hidden>✕</button></label>
    <div class="pop-items"></div>`;
  const me = { el, pinned: false, ids: '-' };
  pops.set(p, me);
  $('pops').appendChild(el);
  el.querySelector<HTMLButtonElement>('.x')!.onclick = () => closePop(p);
  const pin = el.querySelector<HTMLButtonElement>('.pin')!;
  const showPin = () => { pin.innerHTML = icon(me.pinned ? 'cadeado' : 'aberto'); pin.classList.toggle('on', me.pinned); pin.title = me.pinned ? 'Fixado: continua aberto. Clique para soltar.' : 'Fixar: continua aberto ao clicar fora ou usar um item.'; };
  pin.onclick = () => { me.pinned = !me.pinned; showPin(); };
  showPin();
  const input = el.querySelector('input')!, clear = el.querySelector<HTMLButtonElement>('.pop-search button')!;
  input.oninput = () => { clear.hidden = !input.value; filterPop(el); };
  clear.onclick = () => { input.value = ''; clear.hidden = true; filterPop(el); input.focus(); };
  input.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); if (input.value) clear.click(); else closePop(p); } };
  fillPop(p); placePops(); updateDock();
}
/** Cartões do menu: miniatura, nome, efeito e quantidade. */
function fillPop(p: Pop) {
  const me = pops.get(p)!, list = itemsOf(p), box = me.el.querySelector<HTMLElement>('.pop-items')!;
  me.ids = list.map((i) => i.id).join();
  me.el.classList.toggle('two', list.length > ONE_COL);
  me.el.querySelector<HTMLElement>('.pop-search')!.hidden = list.length < SEARCH_FROM;
  box.innerHTML = '';
  for (const it of list) {
    const b = document.createElement('button');
    b.className = 'card'; b.dataset.item = it.id; b.title = tooltip(it);
    b.innerHTML = `<span class="thumb"><span class="slot-ico">${it.icon}</span><span class="cdmask"></span></span><span class="txt"><b>${it.name}</b><small></small></span><span class="qty"></span>`;
    b.onclick = () => { it.use(); if (!me.pinned) closePop(p); };
    dragItem(b, it.id);
    box.appendChild(b);
  }
  if (!list.length) {
    box.innerHTML = `<div class="pop-empty"><p>${p === 'diversos' ? 'Nada em estoque. Bilhetes e pedaços de mapa vêm da caça e da Loja.' : 'Nada em estoque.'}</p><button>Ir para a Loja</button></div>`;
    box.querySelector('button')!.onclick = () => { closePop(p); openWindow('loja'); };
  }
  box.insertAdjacentHTML('beforeend', '<p class="pop-none" hidden>Nada encontrado.</p>');
  filterPop(me.el);
}
/** Filtra pelo nome e pela descrição, no idioma em uso e sem ligar para acentos. */
function filterPop(el: HTMLElement) {
  const q = plain(el.querySelector('input')!.value.trim());
  let n = 0;
  el.querySelectorAll<HTMLElement>('.card').forEach((c) => {
    const it = byId.get(c.dataset.item!)!, hit = !q || plain(t(`${it.name}\n${it.desc}`)).includes(q);
    c.hidden = !hit; if (hit) n++;
  });
  el.querySelector<HTMLElement>('.pop-none')!.hidden = n > 0 || !q;
}
function closePop(p: Pop) { pops.get(p)?.el.remove(); pops.delete(p); placePops(); updateDock(); }
/** Fecha os que não estão fixados. */
function closeLoose() { let any = false; for (const [p, m] of [...pops]) if (!m.pinned) { any = true; closePop(p); } return any; }
/** Esc: fecha os soltos; sem nenhum, os fixados. */
export function closeTray() {
  if (closeLoose()) return true;
  const any = pops.size > 0;
  for (const p of [...pops.keys()]) closePop(p);
  return any;
}
/** Um menu só: em cima do botão dele. Vários: lado a lado, no meio da barra. */
function placePops() {
  const box = $('pops'), dock = $('dock'), W = dock.offsetWidth;
  document.body.classList.toggle('pop-open', pops.size > 0);
  if (!pops.size) return;
  const w = box.offsetWidth, only = pops.size === 1 ? document.querySelector<HTMLElement>(`#mainbar [data-pop="${[...pops.keys()][0]}"]`) : null;
  const left = only ? Math.max(0, Math.min(W - w, only.offsetLeft + only.offsetWidth / 2 - w / 2)) : (W - w) / 2;
  box.style.left = `${Math.round(left)}px`;
  box.classList.toggle('down', dock.getBoundingClientRect().top < innerHeight * 0.45); // barra movida para o alto: abre para baixo
}

// ---------- avisos sobre o mar ----------
/** Quantos cabem empilhados; o mais novo fica embaixo. */
const TOASTS = 4;
export function toast(text: string, kind?: 'good' | 'bad') {
  const box = $('toasts'), same = [...box.children].find((x) => (x as HTMLElement).dataset.text === text);
  same?.remove(); // o mesmo aviso de novo só renova o tempo
  const el = document.createElement('div');
  el.className = `toast ${kind ?? ''}`;
  el.dataset.text = el.textContent = text;
  box.append(el);
  while (box.children.length > TOASTS) box.firstElementChild!.remove();
  // texto comprido fica mais tempo
  setTimeout(() => el.remove(), Math.min(8000, 3200 + text.length * 35));
}

// ---------- atualização a cada snapshot ----------
const bar = (id: string, frac: number) => $live(id).css('width', (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%');
/** 950 · 12,5k · 3,2M */
export function brief(n: number) {
  const f = (v: number, u: string) => (v >= 100 ? String(Math.floor(v)) : (Math.floor(v * 10) / 10).toString().replace('.', ',')) + u;
  return n >= 1e6 ? f(n / 1e6, 'M') : n >= 1e4 ? f(n / 1e3, 'k') : String(Math.round(n));
}
let lastLvl = 0;

export function updateDock() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;

  const wd = mine.wd ?? 0, mwd = mine.mwd ?? 0;
  bar('dWard', mwd ? wd / mwd : 0);
  $live('dWardText').textContent = mwd ? `${brief(wd)} / ${brief(mwd)}` : 'sem Couraça';
  live($('dWard').parentElement!).title = `Couraça ${wd} / ${mwd}: segura parte de cada dano antes do casco e se recupera fora de combate`;
  bar('dHp', mine.hp / mine.mhp);
  $live('dHpText').textContent = `${brief(mine.hp)} / ${brief(mine.mhp)}`;
  live($('dHp').parentElement!).title = `Casco ${mine.hp} / ${mine.mhp}`;

  const test = openTest(me.xp, me.ms.tests), ended = me.lvl >= MAX_LEVEL, from = xpAt(me.lvl), to = xpAt(me.lvl + 1);
  const mast = seaMastery(me); // no nível 40, a barra mostra a maestria do mar
  bar('dXp', mast?.need ? mast.have / mast.need : xpPart(me));
  $live('dLvl').textContent = `Nível ${me.lvl}`;
  $live('dXpText').textContent = mast ? (mast.need ? `Maestria ${mast.rank} · ${mast.have} / ${mast.need}` : `Maestria ${mast.rank}`) : ended ? 'Nível máximo' : test ? 'Teste de Ascensão' : `${brief(me.xp - from)} / ${brief(to - from)}`;
  const xp = $('dXp').parentElement!;
  live(xp).title = ended ? `Experiência: ${me.xp}` : test ? `Barra cheia. Teste de Ascensão do nível ${test.level}: ${test.goals.map(testGoalText).join(' · ')}` : `Experiência no nível ${me.lvl}: ${me.xp - from} de ${to - from}`;
  live(xp).cls('capped', !!test);
  $live('capLvl').textContent = String(me.lvl);
  if (lastLvl && me.lvl > lastLvl) { xp.classList.remove('up'); void xp.offsetWidth; xp.classList.add('up'); play('nivel'); }
  lastLvl = me.lvl;

  // caçando monstro, o medidor é o do arpão
  const hunt = hunting(), cd = hunt ? me.hcd : me.cd, full = hunt ? HARPOON.cooldown : Math.max(reloadOf(myBattery()), me.cd);
  bar('dCd', 1 - Math.min(1, cd / full));
  $live('dCdName').textContent = hunt ? 'Arpão' : 'Canhões';
  $live('dCdText').textContent = cd > 0 ? `${cd.toFixed(1)}s` : me.att ? 'Disparando' : 'Pronto';
  live($('dCd').parentElement!).cls('ready', cd <= 0);

  // botão da munição: sempre a que está em uso, com a quantidade do porão
  const ab = document.querySelector<HTMLElement>('#mainbar [data-pop="municao"]'), aid = `ammo:${me.ammo}`;
  if (ab && ab.dataset.ico !== aid) { ab.dataset.item = ab.dataset.ico = aid; ab.querySelector('.slot-ico')!.innerHTML = byId.get(aid)!.icon; ab.title = `${POPS.municao.title}\nEm uso: ${AMMO_LOOK[me.ammo].name}`; }
  const hb = document.querySelector<HTMLElement>('#mainbar [data-pop="arpao"]'), hid = `arp:${me.harp}`;
  if (hb && hb.dataset.ico !== hid) { hb.dataset.item = hb.dataset.ico = hid; hb.querySelector('.slot-ico')!.innerHTML = byId.get(hid)!.icon; hb.title = `${POPS.arpao.title}\nEm uso: ${byId.get(hid)!.name}`; }
  const kb = document.querySelector<HTMLElement>('#mainbar [data-item="act:attack"]'), look = hunt ? 'arpao' : 'canhao';
  if (kb && kb.dataset.ico !== look) { kb.dataset.ico = look; kb.querySelector('.slot-ico')!.innerHTML = hunt ? icon('tridente') : ICON.attack; }
  const bb = document.querySelector<HTMLElement>('#mainbar [data-item="act:board"]'), crew = SHIP_MODELS[me.model].crew;
  if (bb) live(bb).title = `Abordar (${keyLabel(settings.keys.board)}) · valor de abordagem ${me.bp}: ${me.rk} do nível + ${Math.min(me.stock.marujo, crew)} marujos (de ${crew}) + ${Math.min(me.stock.sabre, me.stock.marujo, crew)} sabres`;

  for (const [p, m] of pops) if (itemsOf(p).map((i) => i.id).join() !== m.ids) { fillPop(p); placePops(); }
  // atalhos, comandos e cartões: tudo sai do mesmo estado
  const seen = new Map<string, ReturnType<typeof stateOf>>();
  document.querySelectorAll<HTMLElement>('#dock [data-item]').forEach((el) => {
    const id = el.dataset.item!;
    let s = seen.get(id);
    if (!s) seen.set(id, s = stateOf(id));
    const l = live(el), q = el.querySelector<HTMLElement>('.qty'), mask = el.querySelector<HTMLElement>('.cdmask'), wait = el.querySelector<HTMLElement>('.wait');
    if (q) live(q).textContent = s.qty;
    if (mask) live(mask).css('transform', `scaleY(${s.cd.toFixed(3)})`);
    if (wait) live(wait).textContent = s.wait > 0 ? String(Math.ceil(s.wait)) : '';
    l.cls('off', s.off);
    if (!el.dataset.pop) l.cls('on', s.on);
    if (el.classList.contains('card')) live(el.querySelector<HTMLElement>('small')!).textContent = shortOf(byId.get(id)!);
  });
  document.querySelectorAll<HTMLElement>('#mainbar [data-pop]').forEach((b) => live(b).cls('on', pops.has(b.dataset.pop as Pop)));
  document.querySelectorAll<HTMLElement>('#mainbar [data-set]').forEach((b) => { const g = sets[Number(b.dataset.set)]!; live(b).cls('on', setOn(g)); live(b).cls('off', !g); });
}

/** Encostado na borda que leva a outro mar: botão de viajar (com o motivo, quando não dá). */
export function updateEdge() {
  const me = state.me, s = state.myId != null ? state.ships.get(state.myId) : undefined, el = $('edgeGo') as HTMLButtonElement;
  const g = me && s && !s.info.d && state.world ? passageAt({ ...state.world, passages: state.passages }, s.next) : null;
  live(el).hidden = !g;
  if (!g || !me) return;
  const test = openTest(me.xp, me.ms.tests), prog = test ? testProgress(test, me.ms) : [];
  // experiência cheia: o que falta é o teste, e não mais um nível
  const gate = test && test.level >= MAPS[g.to].minLevel ? ['Falta vencer o Teste de Ascensão', ...test.goals.map((o, i) => `${testGoalText(o)} (${prog[i]}/${o.count})`)].join('</small><small>') : null;
  const why = (seaBlock(g.to, me.lvl) && gate) ?? seaBlock(g.to, me.lvl) ?? (me.combat > 0 ? `Em combate: espere ${Math.ceil(me.combat)}s` : null), key = settings.keys.cross;
  const html = `<b>Viajar para ${seaName(g.to, 'o')}</b><small>${why ?? (key ? `tecla ${keyLabel(key)}` : 'clique para partir')}</small>`;
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  live(el).disabled = !!why;
}
$('edgeGo').addEventListener('click', () => { send({ type: 'cross' }); $('edgeGo').blur(); });

/** Contagem para partir para um mapa bônus ou sair dele. */
export function updateBonusCountdown() {
  const c = state.me?.bc, el = $('bonusCd');
  live(el).hidden = !c;
  if (!c) return;
  const what = c.k === 'entrar' ? `Partida para ${bonusName(c.m)}` : `Deixando ${bonusName(c.m)}`;
  const text = `${BONUS_MAPS[c.m].icon} ${what} em <b>${c.t}s</b>${c.k === 'entrar' ? ' · fique fora de combate' : ''}`;
  if (el.dataset.text !== text) { el.dataset.text = text; el.innerHTML = `<span>${text}</span><button id="bonusCdX" title="Cancelar">✕</button>`; }
}

/** Ações de combate da barra (pelas teclas configuradas nas opções). */
export function dockAction(a: KeyAction) {
  switch (a) {
    case 'attack': send({ type: 'attack', on: !state.me?.att }); return true;
    case 'repair': send({ type: 'repair' }); return true;
    case 'kit': send({ type: 'use', item: 'kit' }); return true;
    case 'cross': if (!$('edgeGo').hidden) send({ type: 'cross' }); return true;
    case 'board': send({ type: 'board' }); return true;
  }
  const set = /^set(\d)$/.exec(a);
  if (set) { applySet(Number(set[1]) - 1); return true; }
  const slot = /^slot(\d+)$/.exec(a);
  if (slot) { // 1 a 10: a página à mostra; 11 a 20: teclas próprias da segunda página
    const n = Number(slot[1]) - 1, id = quick[n < SLOTS ? page * SLOTS + n : n];
    if (id) byId.get(id)?.use();
    return true;
  }
  return false;
}
/** Redesenha a barra (as teclas ou os conjuntos mudaram). */
export function refreshQuickKeys() { if (state.myId != null) { renderQuick(); renderMainbar(); updateDock(); } }

/** Chamado a cada entrada no jogo (o nome do capitão define os atalhos salvos). */
// o clique não deixa o botão com o foco: senão a barra de espaço o apertaria de novo em vez de atacar
document.getElementById('dock')!.addEventListener('click', () => { const el = document.activeElement; if (el instanceof HTMLButtonElement) el.blur(); });

export function initDock() {
  loadQuick();
  loadSets();
  cmdPage = 0;
  for (const p of [...pops.keys()]) closePop(p);
  renderQuick();
  renderMainbar();
  lastLvl = 0;
}

for (const [id, turn] of [['quickPager', turnQuick], ['cmdPager', turnCmds]] as const) {
  $(id).querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onclick = () => { turn(Number(b.dataset.by)); b.blur(); }; });
  $(id).parentElement!.addEventListener('wheel', (e) => { e.preventDefault(); if (e.deltaY) turn(Math.sign(e.deltaY)); }, { passive: false });
}
// clicar fora fecha os menus que não estão fixados
document.addEventListener('mousedown', (e) => { if (pops.size && !(e.target as HTMLElement).closest('#pops, #mainbar, #quickbar, #barLock')) closeLoose(); });

// cancelar a contagem do mapa bônus
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#bonusCdX')) send({ type: 'bonus', action: 'cancel' });
});
