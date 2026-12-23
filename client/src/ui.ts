// Interface HTML: painel do capitão, alvo, chat e janelas. A barra inferior fica em hud.ts.
import { ELEMENTS, elementMul, BONUS_MAPS, COINS, COIN_KEYS } from '@seawar/shared';
import { initProgress, openProgress, renderProgress } from './progress.ts';
import { initCastelo, openCastelo, renderCastelo } from './castelo.ts';
import { initTaverna, openTaverna, renderTaverna } from './taverna.ts';
import { renderCareer } from './career.ts';
import { openMarket, renderMarket } from './market.ts';
import { openCauldron, renderCauldron } from './cauldron.ts';
import { renderOficina } from './oficina.ts';
import { initNavio, openNavio, renderNavio, shipPinned } from './navio.ts';
import { portrait } from './retratos.ts';
import { clanRel, clanState, renderClan, updateClanInviteButton, updateClanWindow } from './clan.ts';
import { send } from './net.ts';
import type { Focus, MissionKey } from '@seawar/shared';
import { leagueState, openLeague, renderLeague, updateEventBar } from './league.ts';
import { CASTLE, DAILY, PASS, fmtRace, EVENTS, PERKS, PETS, bonusText, type PerkKey } from '@seawar/shared';
import { keyLabel, onSettings, settings, saveSettings, type ChatShowKey, type KeyAction } from './settings.ts';
import { renderOptions } from './options.ts';
import { $live, live, esc } from './dom.ts';
import { t } from './i18n.ts';
import { DIVISIONS, type ChatChannel } from '@seawar/shared';
import { canAttack, monsterOf } from './render.ts';
import { PETS as PET_DEFS } from '@seawar/shared';
import { petPic } from './navios.ts';
import { OVERLOAD, TOWERS } from '@seawar/shared';
import { MAPS, PVP, isBeast, SHIP_MODELS, type AmmoKey } from '@seawar/shared';
import { brief, toast, updateBonusCountdown, updateEdge, updateDock } from './hud.ts';
import { initTutor, updateTutor } from './tutor.ts';
import { initMissions, openMissions, renderMissions, updateMissionTracker } from './missions.ts';
import { renderShop, refreshShop } from './shop.ts';
import { cam, state, renderPos } from './state.ts';
import { boardable } from './itens.ts';
import { openWorldMap } from './worldmap.ts';
import { isMate, renderParty, updateInviteButton } from './party.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const AMMO_INFO: Record<AmmoKey, { label: string; icon: string; desc: string }> = {
  ferro:    { label: 'Ferro', icon: 'ball-iron', desc: 'Bala sólida. Dano alto.' },
  corrente: { label: 'Corrente', icon: 'ball-chain', desc: 'Rasga velas: deixa o alvo lento.' },
  brasa:    { label: 'Brasa', icon: 'ball-fire', desc: 'Incendeia o alvo por alguns segundos.' },
  peconha:  { label: 'Peçonha', icon: 'ball-poison', desc: 'Elite: envenena o alvo.' },
  sangria:  { label: 'Sangradora', icon: 'ball-blood', desc: 'Elite: parte do dano volta como casco.' },
  presa:    { label: 'Presa', icon: 'ball-fang', desc: 'Elite: dano extra em criaturas.' },
  geada:    { label: 'Geada', icon: 'ball-frost', desc: 'Gelo: forte contra fogo.' },
  cinza:    { label: 'Cinza viva', icon: 'ball-ash', desc: 'Elite: forte contra almirantes e Couraça.' },
  centelha: { label: 'Centelha', icon: 'ball-spark', desc: 'Raio: forte contra terra.' },
  lastro:   { label: 'Lastro', icon: 'ball-stone', desc: 'Terra: forte contra raio.' },
};

const bar = (el: HTMLElement, frac: number) => live(el).css('width', (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%');

/** Nome do mar em cima da carta, com a regra de combate dele. */
function updateSea() {
  const m = MAPS[state.mapKey], el = $live('zone');
  el.textContent = m.name + (m.pvp ? ' ⚔' : '');
  el.css('color', state.mapKey === 'principal' ? '#8fd3a8' : m.persistent ? '#9ff5d6' : '#c9b8ff');
  el.title = !m.persistent ? 'Mar de instância: só você e seu grupo.' : m.pvp ? 'Combate livre entre capitães.' : 'Mar de paz: capitães não se enfrentam.';
}

let lastLeagueDraw = 0;
export function updateHud() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  $live('capName').textContent = clanState.clan ? `[${clanState.clan.tag}] ${mine.n}` : mine.n;
  $live('capFlag').css('background', mine.c ?? '#888');
  const fmt = (n: number) => n.toLocaleString('pt-BR');
  $live('gold').textContent = fmt(me.gold); $live('kills').textContent = String(me.kills);
  $live('pearls').textContent = fmt(me.pearls);
  $live('dobroes').textContent = fmt(me.co.dobrao);
  // moedas regionais que o capitão tem (cada uma com a sua cor)
  $live('resCoins').innerHTML = COIN_KEYS.filter((k) => k !== 'dobrao' && me.co[k] > 0).map((k) => `<span title="${COINS[k].name[1]}"><span class="obsidian coin-${k}"></span> <b>${fmt(me.co[k])}</b></span>`).join('');
  const pcs = Object.values(me.pc).reduce((a, b) => a + b, 0);
  $live('resPieces').innerHTML = pcs ? `🗺️ <b>${pcs}</b>` : '';
  updateBuffs(mine);
  renderProgress();
  renderTaverna();
  renderCastelo();
  $live('portrait').innerHTML = portrait(me.dsn.av);
  const div = DIVISIONS[me.lg.div];
  $live('lgPts').innerHTML = me.lp ? `${div.icon} <b>${fmt(me.lp)}</b>` : '';
  $live('capDiv').innerHTML = `<span class="div-badge" style="--dc:${div.color}">${div.icon} ${div.name}</span>`;
  { // velocidade: a máxima vem do servidor; a de agora, do deslocamento do navio na tela
    const p = renderPos(state.ships.get(state.myId!)!, performance.now()), now = performance.now();
    if (lastSpd && now - lastSpd.t > 250) { curSpd = Math.hypot(p.x - lastSpd.x, p.y - lastSpd.y) / ((now - lastSpd.t) / 1000); lastSpd = { x: p.x, y: p.y, t: now }; }
    else if (!lastSpd) lastSpd = { x: p.x, y: p.y, t: now };
    $live('capSpeed').textContent = `⛵ ${Math.min(Math.round(curSpd / 10), Math.round(me.spd / 10))} / ${Math.round(me.spd / 10)} ${t('nós')}`;
  }
  updateEventBar();
  if (performance.now() - lastLeagueDraw > 1000) { lastLeagueDraw = performance.now(); renderLeague(); }
  const at = state.ships.get(state.myId!)?.next ?? cam; // o navio, não a câmera (que para na borda)
  $live('coords').textContent = `${Math.round(at.x / 10)} : ${Math.round(at.y / 10)}`;
  updateSea();
  updateEdge();
  updateMissionTracker();
  updateTutor();
  updateRun();
  updateBonusCountdown();
  renderMissions();
  $live('online').textContent = `${state.online} ${t('no mar')}`; $live('online').title = t('Capitães neste jogo agora');
  const target = me.target != null ? state.ships.get(me.target)?.info : undefined;
  $live('targetFrame').hidden = !target;
  updateInviteButton(me.target, target?.k === 0);
  updateClanInviteButton(target);
  updateClanWindow();
  renderCareer();
  renderOficina();
  renderParty();
  if (target) {
    const rel = clanRel(target.ci);
    // sigla do clã na cor da diplomacia, como no mar
    const tagCls = rel === 'mesmo' || rel === 'alianca' ? 'ally' : rel === 'guerra' ? 'war' : '';
    const nameHtml = (target.cl && !target.fo ? `<span class="t-tag ${tagCls}">[${esc(target.cl)}]</span> ` : '') + esc(target.n) + (target.ti ? ` <span class="t-title">«${esc(target.ti)}»</span>` : '');
    $live('tName').innerHTML = nameHtml;
    $live('tKind').textContent = target.fo
      ? `Torre de ilha de clã · Nível ${target.twl ?? 1} · ${target.cl ? `dono [${target.cl}]${rel === 'mesmo' ? ' (seu clã)' : rel === 'alianca' ? ' (aliado)' : rel === 'guerra' ? ' (em guerra)' : ''}` : 'dos piratas'}${target.sh ? ' · em trégua' : ''}`
      : target.k === 1
      ? `${monsterOf(target)?.admiral ? 'Almirante pirata' : monsterOf(target)?.pirate ? 'Navio pirata' : target.b ? 'Chefão' : 'Monstro marinho'} · Nível ${target.lv ?? 1} · ${MAPS[state.mapKey].name}${monsterOf(target) ? isBeast(monsterOf(target)!) ? ' · só arpão, não revida' : ' · só canhão, revida' : ''}`
      : `Capitão · Nível ${target.lv ?? 1}${isMate(target.id) ? ' · do seu grupo' : rel === 'mesmo' ? ' · do seu clã' : rel === 'alianca' ? ' · clã aliado' : `${rel === 'guerra' ? ' · clã em guerra' : ''}${pvpLabel(target)}`}`;
    bar($('tHp'), target.hp / target.mhp); $live('tHpText').textContent = `${brief(target.hp)} / ${brief(target.mhp)}`;
    $live('tWardBar').hidden = !target.mwd;
    if (target.mwd) { bar($('tWard'), (target.wd ?? 0) / target.mwd); $live('tWardText').textContent = `Couraça ${brief(target.wd ?? 0)} / ${brief(target.mwd)}`; }
    const tEl = target.k === 1 ? monsterOf(target)?.element : undefined;
    const elMul = tEl ? elementMul(state.ammo[me.ammo]?.element, tEl) : 1;
    $live('tFx').textContent = [tEl && `${ELEMENTS[tEl].icon} ${ELEMENTS[tEl].name}, fraca a ${ELEMENTS[ELEMENTS[tEl].opposite].icon} ${ELEMENTS[ELEMENTS[tEl].opposite].name.toLowerCase()}${elMul > 1 ? ' (sua munição: forte!)' : elMul < 1 ? ' (sua munição: fraca)' : ''}`,
      target.sh && '🛡️ escudo', target.sm && '🌫️ fumaça', target.rp && '🔨 reparando', target.sl && '⛓ lento', target.br && '🔥 em chamas',
      target.pz && '☠ envenenado', target.fz && '❄ preso no gelo'].filter(Boolean).join(' · ');
    const mon = monsterOf(target), friendly = isMate(target.id) || rel === 'mesmo' || rel === 'alianca';
    $live('tAttack').textContent = me.att ? '⏹ Parar' : mon && isBeast(mon) ? '🔱 Arpoar' : '⚔ Atacar';
    $live('tAttack').hidden = friendly && !me.att;
    const frac = boardable(target), strong = target.hp >= target.mhp * frac;
    $live('tBoard').hidden = !frac;
    $live('tBoard').disabled = strong;
    $live('tBoard').title = strong ? `Só com menos de ${Math.round(frac * 100)}% do casco` : 'Abordar o navio';
    if (!$('tInfo').hidden) renderInspect(target);
  } else $live('tInfo').hidden = true;
  if (target) {
  }
  updateDock();
  $live('dead').css('display', me.respawn ? 'flex' : 'none');
  $live('deadTimer').textContent = me.respawn ? String(me.respawn) : '';
  renderNavio();
  if (!$('win-ranking').hidden) renderRanking();
  refreshShop();
  renderMarketThrottled();
}

// ---------- inspecionar o alvo ----------
const fmt = (n: number) => n.toLocaleString('pt-BR');
function renderInspect(t: NonNullable<ReturnType<typeof state.ships.get>>['info']) {
  const me = state.me, mine = me ? state.ships.get(me.id)?.info : undefined, sv = state.ships.get(t.id);
  const dist = mine && sv ? Math.round(Math.hypot(sv.next.x - state.ships.get(me!.id)!.next.x, sv.next.y - state.ships.get(me!.id)!.next.y)) : null;
  const rows: [string, string][] = [];
  const mon = monsterOf(t);
  if (t.fo) {
    rows.push(['Torre', t.tw ? `${TOWERS[t.tw].icon} ${TOWERS[t.tw].name}` : 'nenhuma']);
  } else if (mon) {
    rows.push(['Tipo', mon.boss ? 'Chefão' : mon.pirate ? 'Navio pirata' : 'Monstro marinho']);
    if (isBeast(mon)) rows.push(['Como caçar', 'só arpão · não revida']);
    else rows.push(['Salva', `${fmt(mon.dmg)} a cada ${mon.cooldown}s · alcance ${mon.range}`]);
    rows.push(['Ouro', `${fmt(mon.gold[0])}–${fmt(mon.gold[1])}`]);
    if (mon.pearls) rows.push(['Pérolas', `${fmt(mon.pearls[0])}–${fmt(mon.pearls[1])}`]);
    rows.push(['XP', `${fmt(mon.xp[0])}–${fmt(mon.xp[1])}`]);
    if (mon.burns && !isBeast(mon)) rows.push(['Cuidado', 'a salva incendeia']);
  } else {
    const model = (SHIP_MODELS as Record<string, { name: string } | undefined>)[t.m];
    rows.push(['Navio', model?.name ?? t.m]);
    if (t.cl) rows.push(['Clã', `[${esc(t.cl)}]`]);
    if (t.ti) rows.push(['Título', esc(t.ti)]);
    if (t.pe) rows.push(['Mascote', `${petPic(t.pe)} ${PET_DEFS[t.pe].name}`]);
  }
  if (dist != null) rows.push(['Distância', String(dist)]);
  const html = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  if ($('tInfo').innerHTML !== html) $('tInfo').innerHTML = html;
}

// ---------- buffs ativos ----------
let lastBuffs = '';
const leftTxt = (ms: number) => { const m = Math.max(0, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m}min`; };
/** Fileira acima do painel do navio: mascote, passivos, clã, evento, escudo e males. */
function updateBuffs(mine: { sh?: 1; sm?: 1; sl: 0 | 1; br: 0 | 1; pz?: 1; fz?: 1 }) {
  const me = state.me!, now = Date.now(), out: { i: string; t: string; c?: string; bad?: boolean }[] = [];
  if (me.ws.on) out.push({ i: petPic(me.ws.on), t: `${PETS[me.ws.on].name} a bordo` });
  for (const k of me.pv) out.push({ i: k === 'polvora' ? '⚫' : '🔩', t: k === 'polvora' ? 'Pólvora fina ligada' : 'Placas de blindagem ligadas', c: String(me.stock[k]) });
  if (me.ov != null) out.push(me.ov >= OVERLOAD.every ? { i: '👑', t: 'Sobrecarga pronta: a próxima salva de elite sai mais forte', c: '⚡' } : { i: '👑', t: 'Sobrecarga: salvas de elite até a próxima salva mais forte', c: `${me.ov}/${OVERLOAD.every}` });
  const perks = clanState.clan ? (Object.entries(clanState.clan.perks) as [PerkKey, number][]).filter(([, n]) => n > 0) : [];
  if (perks.length) out.push({ i: '🏴', t: 'Benefícios do clã: ' + perks.map(([k, n]) => `${PERKS[k].name} (${bonusText(PERKS[k].stat, PERKS[k].per * n)})`).join(', ') });
  const ev = leagueState.events.active;
  if (ev) out.push({ i: EVENTS[ev.key].icon, t: EVENTS[ev.key].name, c: leftTxt(ev.end - now) });
  if (me.safe) out.push({ i: '⚓', t: 'Protegido depois de renascer: ninguém fere seu navio até você atacar', c: `${Math.ceil(me.safe)}s` });
  if (mine.sh) out.push({ i: '🛡️', t: 'Escudo' });
  if (mine.sm) out.push({ i: '🌫️', t: 'Fumaça: mais esquiva' });
  if (mine.sl) out.push({ i: '⛓', t: 'Velas rasgadas: lento', bad: true });
  if (mine.br) out.push({ i: '🔥', t: 'Em chamas', bad: true });
  if (mine.pz) out.push({ i: '☠', t: 'Envenenado', bad: true });
  if (mine.fz) out.push({ i: '❄', t: 'Preso no gelo', bad: true });
  const html = out.map((b) => `<span class="buff${b.bad ? ' bad' : ''}" title="${esc(b.t)}">${b.i}${b.c ? `<small>${b.c}</small>` : ''}</span>`).join('');
  if (html !== lastBuffs) { $('buffs').innerHTML = html; lastBuffs = html; }
}

// ---------- chat ----------
let chatTab = 'todos';
/** A aba Todos não mostra o log de combate (só a aba Combate). */
const applyFilter = (d: HTMLElement) => { d.hidden = chatTab === 'todos' ? !settings.chat.show[(d.dataset.tab ?? 'geral') as ChatShowKey] : d.dataset.tab !== chatTab; };
/** Os filtros mudaram nas opções: reaplica no histórico. */
export function refilterChat() { for (const d of $('chatLog').children) applyFilter(d as HTMLElement); }
/** último capitão que falou com você no privado (para /r e para a aba Privado) */
let lastWhisper = '';
/** Canais destacados em janelas próprias (dois cliques na aba). */
const floats = new Map<string, HTMLElement>();
function openChatFloat(tab: string, label: string) {
  if (floats.has(tab) || tab === 'todos') return;
  const w = document.createElement('div');
  w.className = 'panel ui chat-float'; w.dataset.tab = tab;
  w.style.left = `${380 + floats.size * 30}px`; w.style.bottom = `${250 + floats.size * 30}px`;
  w.innerHTML = `<div class="cf-head"><b>${esc(label)}</b><button title="Devolver ao chat">✕</button></div><div class="cf-log"></div>`;
  const log = w.querySelector<HTMLElement>('.cf-log')!;
  for (const d of $('chatLog').children) if ((d as HTMLElement).dataset.tab === tab) log.appendChild(d.cloneNode(true));
  w.querySelector('button')!.onclick = () => { w.remove(); floats.delete(tab); };
  // arrastar pelo título
  w.querySelector<HTMLElement>('.cf-head')!.onmousedown = (e) => {
    if ((e.target as HTMLElement).tagName === 'BUTTON' || settings.ui.locked) return;
    const r = w.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    const move = (ev: MouseEvent) => { w.style.left = `${Math.max(0, ev.clientX - ox)}px`; w.style.top = `${Math.max(0, ev.clientY - oy)}px`; w.style.bottom = 'auto'; };
    const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  };
  document.body.appendChild(w); floats.set(tab, w);
  log.scrollTop = log.scrollHeight;
}
function chatAppend(node: HTMLElement) {
  for (const [tab, w] of floats) {
    if ((node.dataset.tab ?? 'geral') !== tab) continue;
    const log = w.querySelector<HTMLElement>('.cf-log')!;
    log.appendChild(node.cloneNode(true));
    while (log.children.length > 120) log.firstChild!.remove();
    log.scrollTop = log.scrollHeight;
  }
  const log = $('chatLog');
  applyFilter(node);
  log.appendChild(node);
  while (log.children.length > 120) log.firstChild!.remove();
  if (chatPinned) log.scrollTop = log.scrollHeight;
}
/** O chat acompanha as mensagens novas até o jogador rolar para cima; mudar o tamanho da janela não conta como rolar. */
let chatPinned = true;
function followChat() {
  const log = $('chatLog');
  let width = log.clientWidth, height = log.clientHeight;
  log.addEventListener('scroll', () => {
    if (log.clientWidth === width && log.clientHeight === height) chatPinned = log.scrollTop + log.clientHeight >= log.scrollHeight - 24;
  });
  new ResizeObserver(() => { width = log.clientWidth; height = log.clientHeight; if (chatPinned) log.scrollTop = log.scrollHeight; }).observe(log);
}
/** Canal para onde vai o que o jogador digita: a aba Grupo fala com o grupo; "/g texto" também. */
export function chatTarget(raw: string): { text: string; ch?: ChatChannel; to?: string } {
  // ignorar e voltar a ouvir um capitão (só no seu navegador)
  const ig = /^\/(ignorar|designorar)\s+(\S+)/i.exec(raw);
  if (ig) {
    const name = ig[2]!.toLowerCase(), list = settings.chat.ignore;
    if (ig[1]!.toLowerCase() === 'ignorar') { if (!list.includes(name)) list.push(name); sys(`Você não vê mais as mensagens de ${ig[2]}. Para voltar: /designorar ${ig[2]}`); }
    else { settings.chat.ignore = list.filter((n) => n !== name); sys(`Você voltou a ver as mensagens de ${ig[2]}.`); }
    saveSettings();
    return { text: '' };
  }
  const m = /^\/g(?:rupo)?\s+(.*)$/i.exec(raw);
  if (m) return { text: m[1]!, ch: 'grupo' };
  const c = /^\/c(?:la|lã)?\s+(.*)$/i.exec(raw);
  if (c) return { text: c[1]!, ch: 'cla' };
  const mp = /^\/m(?:apa)?\s+(.*)$/i.exec(raw);
  if (mp) return { text: mp[1]!, ch: 'mapa' };
  const p = /^\/(?:p|w|privado)\s+(\S+)\s+(.*)$/i.exec(raw);
  if (p) return { text: p[2]!, ch: 'privado', to: p[1]! };
  const r = /^\/r\s+(.*)$/i.exec(raw);
  if (r) { if (!lastWhisper) { sys('Ninguém falou com você no privado ainda. Use /p Nome mensagem.', 'bad'); return { text: '' }; } return { text: r[1]!, ch: 'privado', to: lastWhisper }; }
  if (chatTab === 'privado') { if (!lastWhisper) { sys('Na aba Privado, escreva /p Nome mensagem (ou responda com /r).', 'bad'); return { text: '' }; } return { text: raw, ch: 'privado', to: lastWhisper }; }
  return chatTab === 'grupo' || chatTab === 'cla' || chatTab === 'mapa' ? { text: raw, ch: chatTab } : { text: raw };
}
const CH_LABEL: Record<ChatChannel, string> = { grupo: '[Grupo] ', cla: '[Clã] ', mapa: '[Mapa] ', privado: '' };
export function chatLine(from: string, text: string, color?: string, ch?: ChatChannel, to?: string) {
  const mine = from.toLowerCase() === state.myName.toLowerCase();
  if (!mine && settings.chat.ignore.includes(from.toLowerCase())) return;
  if (ch === 'privado') {
    lastWhisper = mine ? to ?? lastWhisper : from;
    if (!mine && settings.prefs.alertPrivate) {
      toast(`Mensagem privada de ${from}.`);
      const tab = document.querySelector<HTMLElement>('#chatTabs [data-tab="privado"]');
      if (tab && !tab.classList.contains('on')) tab.classList.add('ping');
    }
  }
  const d = document.createElement('div'); d.className = 'msg' + (ch === 'grupo' ? ' party' : ch === 'cla' ? ' clan' : ch === 'mapa' ? ' map' : ch === 'privado' ? ' whisper' : ''); d.dataset.tab = ch ?? 'geral';
  const n = document.createElement('b');
  n.textContent = ch === 'privado' ? (mine ? `Para ${to}: ` : `De ${from}: `) : (ch ? CH_LABEL[ch] : '') + from + ': ';
  n.style.color = ch === 'privado' ? '#f0a8ff' : color || '#ffd98a';
  d.append(n, document.createTextNode(text));
  // alguém escreveu o seu nome: destaca a linha e avisa
  const myName = state.myName.toLowerCase();
  if (settings.prefs.alertMention && myName && from.toLowerCase() !== myName && text.toLowerCase().includes(myName)) {
    d.classList.add('mention');
    toast(`${from} citou você no chat.`);
    const tab = document.querySelector<HTMLElement>(`#chatTabs [data-tab="${ch ?? 'geral'}"]`);
    if (tab && !tab.classList.contains('on')) tab.classList.add('ping');
  }
  chatAppend(d);
}

/** Aviso de ataque: borda vermelha pulsando quando o navio começa a levar tiros. */
let lastAlert = 0;
export function underAttack() {
  const now = Date.now();
  const fresh = now - lastAlert >= 10000; // avisa só no começo de cada combate
  lastAlert = now;
  if (!settings.prefs.alertAttack || !fresh) return;
  const el = $('alertEdge');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  toast('Você está sob ataque!', 'bad');
}
export function sys(text: string, kind?: 'bad' | 'good') {
  const d = document.createElement('div'); d.className = 'msg sys' + (kind ? ' ' + kind : ''); d.dataset.tab = 'sistema';
  d.textContent = '⚓ ' + text;
  chatAppend(d);
}
export function clearChat() { $('chatLog').innerHTML = ''; }
/** Linha no log de combate (aba Combate): danos, esquivas, saques e afundamentos. */
export function combatLog(text: string, kind?: 'bad' | 'good') {
  if (!settings.prefs.combatLog) return;
  const d = document.createElement('div'); d.className = 'msg cb' + (kind ? ' ' + kind : ''); d.dataset.tab = 'combate';
  const t = new Date();
  d.textContent = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')} ${text}`;
  chatAppend(d);
}

// ---------- janelas ----------
const pinned = (w: HTMLElement) => w.id === 'win-navio' && shipPinned();
/** A janela da frente (a do navio, quando fixada, fica atrás das outras). */
const topWindow = () => { const open = [...document.querySelectorAll<HTMLElement>('.window')].filter((w) => !w.hidden); return open.find((w) => !pinned(w)) ?? open[0]; };
export function closeTopWindow() {
  const open = topWindow();
  if (open && !pinned(open)) { open.hidden = true; return true; }
  return false;
}
/** Assuntos do menu: cada um junta as janelas parentes, que aparecem como abas no cabeçalho. */
const GROUPS: Record<string, [name: string, label: string][]> = {
  navio: [['navio', 'Vista geral'], ['equipamento', 'Equipamento naval'], ['deposito', 'Depósito'], ['propulsor', 'Propulsor'], ['castelo', 'Castelos']],
  oficio: [['navio', '‹ Navio'], ['oficina', 'Oficina']],
  missoes: [['missoes', 'Missões'], ['diarias', 'Do dia'], ['temporada', 'Temporada'], ['historico', 'Histórico']],
  taverna: [['taverna', 'Tripulação'], ['mascotes', 'Mascotes'], ['oficiais', 'Oficiais']],
  progresso: [['progresso', 'Talentos'], ['dano', 'Dano'], ['defensivo', 'Defensivo'], ['financeiro', 'Financeiro']],
  loja: [['loja', 'Comprar'], ['mercado', 'Mercado dos capitães'], ['caldeirao', 'Caldeirão das Marés']],
  carreira: [['carreira', 'Minha carreira'], ['liga', 'Liga e eventos'], ['ranking', 'Ranking']],
};
/** Abas que dividem a mesma janela. */
const SHARED: Record<string, string> = { equipamento: 'navio', deposito: 'navio', propulsor: 'navio', diarias: 'missoes', temporada: 'missoes', historico: 'missoes', mascotes: 'taverna', oficiais: 'taverna', dano: 'progresso', defensivo: 'progresso', financeiro: 'progresso' };
/** Abas que só aparecem a partir de um nível: antes disso, nem se fala nelas. */
const TAB_LEVEL: Record<string, number> = { diarias: DAILY.minLevel, temporada: PASS.minLevel, castelo: CASTLE.level };
const groupOf = (name: string) => Object.keys(GROUPS).find((g) => GROUPS[g]!.some(([n]) => n === name)) ?? name;
/** Marca no menu o assunto aberto. */
function markMenu() {
  const w = topWindow(), g = w ? groupOf(w.dataset.tab ?? '').replace('oficio', 'navio') : '';
  document.querySelectorAll<HTMLElement>('#menu button').forEach((b) => b.classList.toggle('on', b.dataset.open === g));
}
/** Abas do assunto, no cabeçalho da janela. */
function renderWinTabs(w: HTMLElement, name: string) {
  const tabs = GROUPS[groupOf(name)]?.filter(([n]) => (state.me?.lvl ?? 1) >= (TAB_LEVEL[n] ?? 1));
  if (!tabs) return;
  const head = w.querySelector('header')!;
  let nav = head.querySelector<HTMLElement>('.win-tabs');
  if (!nav) { nav = document.createElement('nav'); nav.className = 'win-tabs'; head.append(nav); }
  nav.innerHTML = tabs.map(([n, label]) => `<button data-wtab="${n}" class="${n === name ? 'on' : ''}">${t(label)}</button>`).join('');
  nav.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onclick = () => { if (b.dataset.wtab !== name) openWindow(b.dataset.wtab!); }; });
}
export function openWindow(name: string) {
  const w = $('win-' + (SHARED[name] ?? name));
  const wasOpen = !w.hidden && w.dataset.tab === name;
  document.querySelectorAll<HTMLElement>('.window').forEach((x) => { if (wasOpen ? x === w : !pinned(x)) x.hidden = true; });
  if (wasOpen) return;
  w.hidden = false;
  w.dataset.tab = name;
  w.scrollTop = 0;
  renderWinTabs(w, name);
  if (w.id === 'win-navio') openNavio();
  if (name === 'ranking') renderRanking();
  if (name === 'loja') renderShop();
  if (name === 'mercado') openMarket();
  if (name === 'caldeirao') openCauldron();
  if (w.id === 'win-missoes') openMissions();
  if (w.id === 'win-taverna') openTaverna();
  if (name === 'mundo') openWorldMap();
  if (w.id === 'win-progresso') openProgress();
  if (name === 'castelo') openCastelo();
  if (name === 'liga') openLeague();
  if (name === 'cla') { renderClan(); send({ type: 'clan', action: 'list' }); }
  if (name === 'carreira') renderCareer(true);
  if (name === 'oficina') renderOficina(true);
  if (name === 'opcoes') renderOptions();
}

/** Placar da expedição num mapa bônus (dentro da carta náutica). */
function updateRun() {
  const r = state.me?.run, el = $('runPanel'), rg = state.me?.rg;
  live(el).hidden = !r && !rg;
  live(document.body).cls('in-run', !!r || !!rg); // o placar toma o lugar das missões
  if (!r && rg) { // Regata das Boias
    const n = rg.pts.length - 1, left = Math.max(0, rg.lim - rg.t);
    live(el).innerHTML = `<div class="run-head"><span>🚩 Regata das Boias</span><span title="Tempo corrido">⏱ ${fmtRace(rg.t * 1000)}</span></div>
      <div class="run-line">${rg.i < n ? `Próxima: <b>boia ${rg.i + 1}</b> de ${n}` : '<b>Volte ao farol!</b>'} · limite em ${Math.ceil(left)}s</div>
      <div class="run-pips">${Array.from({ length: n + 1 }, (_, i) => `<i class="${i < rg.i ? 'done' : i === rg.i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="shop-btn" data-rgstop>Desistir</button>`;
    el.querySelector<HTMLButtonElement>('[data-rgstop]')!.onclick = () => send({ type: 'regatta', action: 'stop' });
    return;
  }
  if (!r) return;
  const mmss = `${Math.floor(r.t / 60)}:${String(r.t % 60).padStart(2, '0')}`;
  const line = r.st === 'vitoria' ? `<b class="win">Vitória!</b> Voltando ao mar em ${r.next}s.`
    : r.st === 'derrota' ? `<b class="lose">Expedição perdida.</b> Voltando em ${r.next}s.`
    : r.st === 'pausa' ? `Próxima onda em <b>${r.next}s</b>`
    : `Criaturas restantes: <b>${r.left}</b>`;
  live(el).innerHTML = `<div class="run-head"><span>${BONUS_MAPS[r.k].icon} Onda ${r.wave}/${r.waves}</span><span title="Tempo restante">⏳ ${mmss}</span></div>
    <div class="run-name">${r.wave ? esc(r.name) : 'O mar se agita…'}</div><div class="run-line">${line}</div>
    <div class="run-pips">${Array.from({ length: r.waves }, (_, i) => `<i class="${i < r.wave - (r.st === 'onda' ? 1 : 0) ? 'done' : i === r.wave - 1 && r.st === 'onda' ? 'on' : ''}"></i>`).join('')}</div>`;
}

/** " · protegido" quando eu não posso atacar este capitão agora. */
function pvpLabel(target: { id: number }) {
  const them = state.ships.get(target.id);
  if (!state.me || !them) return '';
  return canAttack(them, them.next) ? ' · ⚔ pode atacar' : ' · protegido';
}

let rankMode: 'caca' | 'pvp' | 'clas' = 'caca';
let lastSpd: { x: number; y: number; t: number } | null = null, curSpd = 0;
/** a lista de clãs é pedida no máximo a cada 15 s (o ranking redesenha sempre) */
let clanListAt = 0;
function renderRanking() {
  const pvp = rankMode === 'pvp';
  const tabs = `<div class="rank-tabs"><button data-rank="caca"${rankMode === 'caca' ? ' class="on"' : ''}>Afundados</button><button data-rank="pvp"${pvp ? ' class="on"' : ''}>⚔ PvP</button><button data-rank="clas"${rankMode === 'clas' ? ' class="on"' : ''}>🏴 Clãs</button></div>`;
  if (rankMode === 'clas') {
    const mine = clanState.clan?.id;
    $live('rankBody').innerHTML = `${tabs}<table><tr><th>#</th><th>Clã</th><th>Nível</th><th>Ilhas</th><th>Membros</th></tr>${
      clanState.list.map((c, i) => `<tr${c.id === mine ? ' class="on"' : ''}><td>${i + 1}</td><td><span class="flag sm" style="background:${esc(c.color)}"></span> <b>[${esc(c.tag)}]</b> ${esc(c.name)}</td><td>${c.lvl}</td><td>${c.forts}</td><td>${c.members}</td></tr>`).join('')}</table>
      <p class="shop-note">Todos os clãs do servidor: primeiro quem tem mais ilhas, depois a experiência do clã.</p>`;
    if (Date.now() - clanListAt > 15000) { clanListAt = Date.now(); send({ type: 'clan', action: 'list' }); }
  } else {
  const list = [...state.rank].sort((a, b) => (pvp ? b.pk - a.pk || b.k - a.k : b.k - a.k));
  $live('rankBody').innerHTML = `${tabs}
    <table><tr><th>#</th><th>Capitão</th><th>Nível</th><th>${pvp ? 'Capitães' : 'Afundados'}</th></tr>${
    list.map((p, i) => `<tr${p.id === state.myId ? ' class="on"' : ''}><td>${i + 1}</td><td><span class="flag sm" style="background:${esc(p.c)}"></span> ${esc(p.n)}</td><td>${p.lv}</td><td>${pvp ? p.pk : p.k}</td></tr>`).join('')}</table>
    <p class="shop-note">${pvp ? `Conta só abates com recompensa: do Mar das Correntes em diante, o mesmo adversário uma vez a cada ${PVP.repeatCooldown / 60} min.` : 'Criaturas e capitães afundados. Mostra quem está no mar agora.'}</p>`;
  }
  $('rankBody').querySelectorAll<HTMLButtonElement>('[data-rank]').forEach((b) => {
    b.onclick = () => { rankMode = b.dataset.rank as typeof rankMode; renderRanking(); };
  });
}

export function initUi(onLogout: () => void) {
  followChat();
  initTutor();
  // clicar numa missão a põe em destaque; no resto, abre a janela
  $('missionTracker').onclick = (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-take], [data-focus]');
    if (el?.dataset.take) send({ type: 'mission', action: 'accept', id: el.dataset.take as MissionKey });
    else if (el?.dataset.focus && !el.classList.contains('focus')) send({ type: 'focus', id: el.dataset.focus as Focus });
    else openWindow('missoes');
  };
  $('tAttack').onclick = () => send({ type: 'attack', on: !state.me?.att });
  $('tBoard').onclick = () => send({ type: 'board' });
  $('tInspect').onclick = () => { $('tInfo').hidden = !$('tInfo').hidden; $('tInspect').classList.toggle('on', !$('tInfo').hidden); updateHud(); };
  document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => {
    // no menu, o botão do assunto já aberto (em qualquer aba) fecha a janela
    b.onclick = () => { if (b.classList.contains('on')) closeTopWindow(); else openWindow(b.dataset.open!); };
  });
  const showKeys = () => document.querySelectorAll<HTMLElement>('#menu [data-key]').forEach((b) => {
    const k = settings.keys[b.dataset.key as KeyAction];
    if (k) b.dataset.hint = keyLabel(k); else delete b.dataset.hint;
  });
  showKeys(); onSettings(showKeys);
  const seen = new MutationObserver(markMenu);
  document.querySelectorAll('.window').forEach((w) => seen.observe(w, { attributes: true, attributeFilter: ['hidden', 'data-tab'] }));
  document.querySelectorAll<HTMLElement>('.window .close').forEach((b) => { b.onclick = () => { b.closest<HTMLElement>('.window')!.hidden = true; }; });
  document.querySelectorAll<HTMLButtonElement>('#chatTabs button').forEach((b) => {
    b.ondblclick = () => openChatFloat(b.dataset.tab!, b.textContent ?? '');
    b.onclick = () => {
      chatTab = b.dataset.tab!;
      document.querySelectorAll('#chatTabs button').forEach((x) => { x.classList.toggle('on', x === b); if (x === b) x.classList.remove('ping'); });
      for (const d of $('chatLog').children) applyFilter(d as HTMLElement);
      chatPinned = true; $('chatLog').scrollTop = $('chatLog').scrollHeight;
    };
  });
  $('logoutBtn').onclick = onLogout;
  initNavio();
  initMissions(); initTaverna(); initProgress(); initCastelo();
}

/** O mercado redesenha no máximo a cada segundo (os campos de venda não perdem o que foi digitado). */
let marketAt = 0, cauldronAt = 0;
/** Caldeirão aberto: refaz os botões (pérolas mudaram) no máximo a cada segundo. */
function renderCauldronSoon() {
  const p = state.me?.pearls ?? 0;
  if (document.getElementById('win-caldeirao')!.hidden || p === cauldronAt) return; // só quando as pérolas mudam
  cauldronAt = p; renderCauldron();
}
function renderMarketThrottled() {
  renderCauldronSoon();
  if (document.getElementById('win-mercado')!.hidden || Date.now() - marketAt < 1000) return;
  const a = document.activeElement;
  if (a && (a.id === 'mkQty' || a.id === 'mkPrice' || a.id === 'mkItem')) return;
  marketAt = Date.now();
  renderMarket();
}
