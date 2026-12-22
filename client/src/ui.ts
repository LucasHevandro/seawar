// Interface HTML: painel do capitão, alvo, chat e janelas. A barra inferior fica em hud.ts.
import { ELEMENTS, elementMul, BONUS_MAPS, BONUS_KEYS, BONUS_RULES, COINS, COIN_KEYS, piecesNeeded, bonusOf, skillPoints, spentPoints } from '@seawar/shared';
import { openProgress, renderProgress } from './progress.ts';
import { extraBonus, renderCareer } from './career.ts';
import { openMarket, renderMarket } from './market.ts';
import { openCauldron, renderCauldron } from './cauldron.ts';
import { renderOficina } from './oficina.ts';
import { clanRel, clanState, renderClan, updateClanInviteButton, updateClanWindow } from './clan.ts';
import { send } from './net.ts';
import { leagueState, openLeague, renderLeague, updateEventBar } from './league.ts';
import { fmtRace, EVENTS, HIRES, PERKS, PETS, bonusText, type HireKey, type PerkKey } from '@seawar/shared';
import { keyLabel, onSettings, settings, saveSettings, type ChatShowKey, type KeyAction } from './settings.ts';
import { renderOptions } from './options.ts';
import { t } from './i18n.ts';
import { DIVISIONS, divisionOf, type ChatChannel } from '@seawar/shared';
import { canAttack, monsterOf } from './render.ts';
import { BOARD, PETS as PET_DEFS } from '@seawar/shared';
import { FORTS, FORT_KEYS, TOWERS } from '@seawar/shared';
import { PATCH, ADMIRAL, MAPS, SEA_KEYS, MONSTER_KEYS, missionDef, seaBlock, MONSTERS, PVP, WEAPONS, ammoFor, isBeast, SHIP_MODELS, ZONES, inPvp, pvpBlock, shipStats, playerCombat, WARD, isMonsterKey, zoneAt, type AmmoKey, type ZoneKey } from '@seawar/shared';
import { toast, updateBonusCountdown, updateEdge, updateDock } from './hud.ts';
import { openMissions, renderMissions, updateMissionTracker } from './missions.ts';
import { renderShop, updateShop } from './shop.ts';
import { cam, state, renderPos } from './state.ts';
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
  centelha: { label: 'Centelha', icon: 'ball-spark', desc: 'Raio: forte contra terra.' },
  lastro:   { label: 'Lastro', icon: 'ball-stone', desc: 'Terra: forte contra raio.' },
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const bar = (el: HTMLElement, frac: number) => { el.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; };

let lastZone: ZoneKey | null = null;

/** Zona onde o capitão está; avisa ao cruzar para outra. */
function updateZone(x: number, y: number, level: number) {
  if (state.mapKey !== 'principal') {
    const m = MAPS[state.mapKey], el = $('zone'), pvp = m.pvp && level >= PVP.minLevel;
    el.textContent = m.name + (pvp ? ' ⚔' : '');
    el.style.color = m.persistent ? '#9ff5d6' : '#c9b8ff';
    el.title = !m.persistent ? 'Mar de instância: só você e seu grupo.' : pvp ? 'Combate entre capitães liberado fora do porto.' : `Protegido de outros capitães até o nível ${PVP.minLevel}.`;
    lastZone = null;
    return;
  }
  const z = zoneAt(x, y), def = ZONES[z], el = $('zone'), pvp = inPvp({ x, y, level });
  el.textContent = def.name + (pvp ? ' ⚔' : ''); el.style.color = def.color;
  el.title = `Nível sugerido: ${def.level}` + (pvp ? '\nCombate entre capitães liberado.' : z === PVP.safeZone ? '\nSem combate entre capitães.' : `\nProtegido de outros capitães até o nível ${PVP.minLevel}.`);
  if (lastZone && lastZone !== z) {
    const deeper = def.from > ZONES[lastZone].from;
    const rule = z === PVP.safeZone ? ' Sem combate entre capitães.'
      : lastZone !== PVP.safeZone ? ''
      : level >= PVP.minLevel ? ' Cuidado: outros capitães podem atacar você.' : ` Você está protegido de outros capitães até o nível ${PVP.minLevel}.`;
    const text = (deeper ? `Você entrou no ${def.name} (nível sugerido ${def.level}).` : `De volta: ${def.name}.`) + rule;
    sys(text, deeper ? 'bad' : 'good'); toast(text, deeper ? 'bad' : 'good');
  }
  lastZone = z;
}

let lastLeagueDraw = 0;
export function updateHud() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  $('capName').textContent = clanState.clan ? `[${clanState.clan.tag}] ${mine.n}` : mine.n;
  $('capFlag').style.background = mine.c ?? '#888';
  const fmt = (n: number) => n.toLocaleString('pt-BR');
  $('gold').textContent = fmt(me.gold); $('kills').textContent = String(me.kills);
  $('pearls').textContent = fmt(me.pearls);
  $('crystals').textContent = fmt(me.cr);
  // moedas regionais que o capitão tem (cada uma com a sua cor)
  $('resCoins').innerHTML = COIN_KEYS.filter((k) => me.co[k] > 0).map((k) => `<span title="${COINS[k].name[1]}"><span class="obsidian coin-${k}"></span> <b>${fmt(me.co[k])}</b></span>`).join('');
  const pcs = Object.values(me.pc).reduce((a, b) => a + b, 0);
  $('resPieces').innerHTML = pcs ? `🗺️ <b>${pcs}</b>` : '';
  updateBuffs(mine);
  const freePts = skillPoints(me.lvl, me.gear.forged) - spentPoints(me.sk.ranks);
  $('skPts').textContent = freePts > 0 ? `📖 ${freePts}` : '';
  $('skillBtn').classList.toggle('glow', freePts > 0);
  renderProgress();
  const div = divisionOf(me.lp);
  $('lgPts').innerHTML = me.lp ? `${div ? DIVISIONS[div].icon : '🏅'} <b>${me.lp}</b>` : '';
  $('capDiv').innerHTML = div ? `<span class="div-badge" style="--dc:${DIVISIONS[div].color}">${DIVISIONS[div].icon} ${DIVISIONS[div].name}</span>` : '';
  { // velocidade: a máxima vem do servidor; a de agora, do deslocamento do navio na tela
    const p = renderPos(state.ships.get(state.myId!)!, performance.now()), now = performance.now();
    if (lastSpd && now - lastSpd.t > 250) { curSpd = Math.hypot(p.x - lastSpd.x, p.y - lastSpd.y) / ((now - lastSpd.t) / 1000); lastSpd = { x: p.x, y: p.y, t: now }; }
    else if (!lastSpd) lastSpd = { x: p.x, y: p.y, t: now };
    $('capSpeed').textContent = `⛵ ${Math.min(Math.round(curSpd / 10), Math.round(me.spd / 10))} / ${Math.round(me.spd / 10)} ${t('nós')}`;
  }
  updateEventBar();
  if (performance.now() - lastLeagueDraw > 1000) { lastLeagueDraw = performance.now(); renderLeague(); }
  const at = state.ships.get(state.myId!)?.next ?? cam; // o navio, não a câmera (que para na borda)
  $('coords').textContent = `${Math.round(at.x / 10)} : ${Math.round(at.y / 10)}`;
  updateZone(at.x, at.y, me.lvl);
  updateEdge();
  updateMissionTracker();
  updateRun();
  updateBonusCountdown();
  renderMissions();
  $('online').textContent = `${state.online} ${t('no mar')}`; $('online').title = t('Capitães neste jogo agora');
  const target = me.target != null ? state.ships.get(me.target)?.info : undefined;
  $('targetFrame').hidden = !target;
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
    const nameHtml = (target.cl && !target.fo ? `<span class="t-tag ${tagCls}">[${escapeHtml(target.cl)}]</span> ` : '') + escapeHtml(target.n) + (target.ti ? ` <span class="t-title">«${escapeHtml(target.ti)}»</span>` : '');
    if ($('tName').innerHTML !== nameHtml) $('tName').innerHTML = nameHtml;
    $('tKind').textContent = target.fo
      ? `Forte de clã · Nível ${target.lv ?? 1} · ${target.cl ? `dono [${target.cl}]${rel === 'mesmo' ? ' (seu clã)' : rel === 'alianca' ? ' (aliado)' : rel === 'guerra' ? ' (em guerra)' : ''}` : 'sem dono'}${target.sh ? ' · em trégua' : ''}`
      : target.k === 1
      ? `${monsterOf(target)?.admiral ? 'Almirante pirata' : monsterOf(target)?.pirate ? 'Navio pirata' : target.b ? 'Chefão' : 'Monstro marinho'} · Nível ${target.lv ?? 1}${state.mapKey !== 'principal' ? ` · ${state.mapName}` : isMonsterKey(target.m) ? ` · ${ZONES[MONSTERS[target.m].zone].name}` : ''}${monsterOf(target) ? isBeast(monsterOf(target)!) ? ' · só arpão, não revida' : ' · só canhão, revida' : ''}`
      : `Capitão · Nível ${target.lv ?? 1}${isMate(target.id) ? ' · do seu grupo' : rel === 'mesmo' ? ' · do seu clã' : rel === 'alianca' ? ' · clã aliado' : `${rel === 'guerra' ? ' · clã em guerra' : ''}${pvpLabel(target)}`}`;
    bar($('tHp'), target.hp / target.mhp); $('tHpText').textContent = `${target.hp} / ${target.mhp}`;
    $('tWardBar').hidden = !target.mwd;
    if (target.mwd) { bar($('tWard'), (target.wd ?? 0) / target.mwd); $('tWardText').textContent = `Couraça ${target.wd ?? 0} / ${target.mwd}`; }
    const tEl = target.k === 1 ? monsterOf(target)?.element : undefined;
    const elMul = tEl ? elementMul(state.ammo[me.ammo]?.element, tEl) : 1;
    $('tFx').textContent = [tEl && `${ELEMENTS[tEl].icon} ${ELEMENTS[tEl].name}, fraca a ${ELEMENTS[ELEMENTS[tEl].opposite].icon} ${ELEMENTS[ELEMENTS[tEl].opposite].name.toLowerCase()}${elMul > 1 ? ' (sua munição: forte!)' : elMul < 1 ? ' (sua munição: fraca)' : ''}`,
      target.sh && '🛡️ escudo', target.sm && '🌫️ fumaça', target.rp && '🔨 reparando', target.sl && '⛓ lento', target.br && '🔥 em chamas',
      target.pz && '☠ envenenado', target.fz && '❄ preso no gelo'].filter(Boolean).join(' · ');
    const mon = monsterOf(target), friendly = isMate(target.id) || rel === 'mesmo' || rel === 'alianca';
    $('tAttack').textContent = me.att ? '⏹ Parar' : mon && isBeast(mon) ? '🔱 Arpoar' : '⚔ Atacar';
    $('tAttack').hidden = friendly && !me.att;
    $('tBoard').hidden = !(mon?.pirate && !mon.admiral);
    ($('tBoard') as HTMLButtonElement).disabled = target.hp >= target.mhp * BOARD.hpFrac;
    $('tBoard').title = target.hp >= target.mhp * BOARD.hpFrac ? `Só com menos de ${Math.round(BOARD.hpFrac * 100)}% do casco` : 'Abordar o navio pirata';
    if (!$('tInfo').hidden) renderInspect(target);
  } else $('tInfo').hidden = true;
  if (target) {
  }
  updateDock();
  $('dead').style.display = me.respawn ? 'flex' : 'none';
  $('deadTimer').textContent = me.respawn ? String(me.respawn) : '';
  if (!$('win-navio').hidden) renderShipWindow();
  if (!$('win-ranking').hidden) renderRanking();
  updateShop();
  renderMarketThrottled();
  $('shopBtn').classList.toggle('glow', me.port === 1);
}

// ---------- inspecionar o alvo ----------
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
    else rows.push(['Salva', `${mon.dmg} a cada ${mon.cooldown}s · alcance ${mon.range}`]);
    rows.push(['Ouro', `${mon.gold[0]}–${mon.gold[1]}`]);
    rows.push(['XP', `${mon.xp[0]}–${mon.xp[1]}`]);
    if (mon.burns && !isBeast(mon)) rows.push(['Cuidado', 'a salva incendeia']);
  } else {
    const model = (SHIP_MODELS as Record<string, { name: string } | undefined>)[t.m];
    rows.push(['Navio', model?.name ?? t.m]);
    if (t.cl) rows.push(['Clã', `[${escapeHtml(t.cl)}]`]);
    if (t.ti) rows.push(['Título', escapeHtml(t.ti)]);
    if (t.pe) rows.push(['Mascote', `${PET_DEFS[t.pe].icon} ${PET_DEFS[t.pe].name}`]);
  }
  if (dist != null) rows.push(['Distância', String(dist)]);
  const html = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  if ($('tInfo').innerHTML !== html) $('tInfo').innerHTML = html;
}

// ---------- buffs ativos ----------
let lastBuffs = '';
const leftTxt = (ms: number) => { const m = Math.max(0, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m}min`; };
/** Fileira acima do painel do navio: oficiais (com tempo), mascote, passivos, clã, evento, escudo e males. */
function updateBuffs(mine: { sh?: 1; sm?: 1; sl: 0 | 1; br: 0 | 1; pz?: 1; fz?: 1 }) {
  const me = state.me!, now = Date.now(), out: { i: string; t: string; c?: string; bad?: boolean }[] = [];
  for (const [k, end] of Object.entries(me.hi) as [HireKey, number][]) if (end > now) out.push({ i: HIRES[k].icon, t: HIRES[k].name, c: leftTxt(end - now) });
  if (me.ws.on) out.push({ i: PETS[me.ws.on].icon, t: `${PETS[me.ws.on].name} a bordo` });
  for (const k of me.pv) out.push({ i: k === 'polvora' ? '⚫' : '🔩', t: k === 'polvora' ? 'Pólvora fina ligada' : 'Placas de blindagem ligadas', c: String(me.stock[k]) });
  const perks = clanState.clan ? (Object.entries(clanState.clan.perks) as [PerkKey, number][]).filter(([, n]) => n > 0) : [];
  if (perks.length) out.push({ i: '🏴', t: 'Benefícios do clã: ' + perks.map(([k, n]) => `${PERKS[k].name} (${bonusText(PERKS[k].stat, PERKS[k].per * n)})`).join(', ') });
  const ev = leagueState.events.active;
  if (ev) out.push({ i: EVENTS[ev.key].icon, t: EVENTS[ev.key].name, c: leftTxt(ev.end - now) });
  if (me.rl != null) out.push({ i: '🚩', t: `Carga do estandarte: ${me.rl}% (enche com munição de elite)`, c: `${me.rl}%` });
  if (me.ryt) out.push({ i: '📯', t: 'Grito de Guerra: mais dano e acerto', c: `${me.ryt}s` });
  if (me.sgt) out.push({ i: '🏯', t: 'Postura de cerco: menos dano recebido', c: `${me.sgt}s` });
  if (mine.sh) out.push({ i: '🛡️', t: 'Escudo' });
  if (mine.sm) out.push({ i: '🌫️', t: 'Fumaça: mais esquiva' });
  if (mine.sl) out.push({ i: '⛓', t: 'Velas rasgadas: lento', bad: true });
  if (mine.br) out.push({ i: '🔥', t: 'Em chamas', bad: true });
  if (mine.pz) out.push({ i: '☠', t: 'Envenenado', bad: true });
  if (mine.fz) out.push({ i: '❄', t: 'Preso no gelo', bad: true });
  const html = out.map((b) => `<span class="buff${b.bad ? ' bad' : ''}" title="${escapeHtml(b.t)}">${b.i}${b.c ? `<small>${b.c}</small>` : ''}</span>`).join('');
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
  w.innerHTML = `<div class="cf-head"><b>${escapeHtml(label)}</b><button title="Devolver ao chat">✕</button></div><div class="cf-log"></div>`;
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
  const log = $('chatLog'), stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 8;
  applyFilter(node);
  log.appendChild(node);
  while (log.children.length > 120) log.firstChild!.remove();
  if (stick) log.scrollTop = log.scrollHeight;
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
export function closeTopWindow() {
  const open = [...document.querySelectorAll<HTMLElement>('.window')].find((w) => !w.hidden);
  if (open) { open.hidden = true; return true; }
  return false;
}
/** Assuntos do menu: cada um junta as janelas parentes, que aparecem como abas no cabeçalho. */
const GROUPS: Record<string, [name: string, label: string][]> = {
  navio: [['navio', 'Resumo'], ['progresso', 'Habilidades'], ['equipamento', 'Equipamento'], ['oficina', 'Oficina']],
  loja: [['loja', 'Comprar'], ['mercado', 'Mercado dos capitães'], ['caldeirao', 'Caldeirão das Marés']],
  carreira: [['carreira', 'Minha carreira'], ['liga', 'Liga e eventos'], ['ranking', 'Ranking']],
};
/** Abas que dividem a mesma janela: Equipamento é a outra metade de Habilidades. */
const SHARED: Record<string, string> = { equipamento: 'progresso' };
const groupOf = (name: string) => Object.keys(GROUPS).find((g) => GROUPS[g]!.some(([n]) => n === name)) ?? name;
/** Marca no menu o assunto aberto. */
function markMenu() {
  const w = [...document.querySelectorAll<HTMLElement>('.window')].find((x) => !x.hidden), g = w ? groupOf(w.dataset.tab ?? '') : '';
  document.querySelectorAll<HTMLElement>('#menu button').forEach((b) => b.classList.toggle('on', b.dataset.open === g));
}
/** Abas do assunto, no cabeçalho da janela. */
function renderWinTabs(w: HTMLElement, name: string) {
  const tabs = GROUPS[groupOf(name)];
  if (!tabs) return;
  const head = w.querySelector('header')!;
  let nav = head.querySelector<HTMLElement>('.win-tabs');
  if (!nav) { nav = document.createElement('nav'); nav.className = 'win-tabs'; head.append(nav); }
  const me = state.me, free = me ? skillPoints(me.lvl, me.gear.forged) - spentPoints(me.sk.ranks) : 0;
  nav.innerHTML = tabs.map(([n, label]) => `<button data-wtab="${n}" class="${n === name ? 'on' : ''}">${t(label)}${n === 'progresso' && free > 0 ? ` <i title="${t('Pontos de habilidade livres')}">${free}</i>` : ''}</button>`).join('');
  nav.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onclick = () => { if (b.dataset.wtab !== name) openWindow(b.dataset.wtab!); }; });
}
export function openWindow(name: string) {
  const w = $('win-' + (SHARED[name] ?? name));
  const wasOpen = !w.hidden && w.dataset.tab === name;
  document.querySelectorAll<HTMLElement>('.window').forEach((x) => { x.hidden = true; });
  if (wasOpen) return;
  w.hidden = false;
  w.dataset.tab = name;
  w.scrollTop = 0;
  renderWinTabs(w, name);
  if (name === 'navio') renderShipWindow();
  if (name === 'ranking') renderRanking();
  if (name === 'loja') renderShop();
  if (name === 'mercado') openMarket();
  if (name === 'caldeirao') openCauldron();
  if (name === 'missoes') openMissions();
  if (name === 'mundo') renderWorldMap();
  if (name === 'progresso' || name === 'equipamento') openProgress();
  if (name === 'liga') openLeague();
  if (name === 'cla') { renderClan(); send({ type: 'clan', action: 'list' }); }
  if (name === 'carreira') renderCareer(true);
  if (name === 'oficina') renderOficina(true);
  if (name === 'opcoes') renderOptions();
}

/** Mapa-múndi: os mares em sequência, onde você está e o que falta para cada um. */
function renderWorldMap() {
  const me = state.me;
  if (!me) return;
  const keys = SEA_KEYS.filter((k) => MAPS[k].grid); // a Baía do Motim (raide) não entra na carta
  const cols = Math.max(...keys.map((k) => MAPS[k].grid![0])) + 1;
  const cards = keys.map((k) => {
    const m = MAPS[k], here = k === state.mapKey, why = seaBlock(k, me.lvl, me.ms.done);
    const live = MONSTER_KEYS.filter((t) => (MONSTERS[t].sea ?? 'principal') === k);
    const fauna = live.filter((t) => MONSTERS[t].count > 0) // chefões e almirantes vêm por evento; o guardião só nas Brumas
      .map((t) => `${MONSTERS[t].pirate ? '☠ ' : ''}${MONSTERS[t].name} <small>Nv ${MONSTERS[t].level}</small>`)
      .concat(live.filter((t) => MONSTERS[t].admiral).map((t) => `<span class="wm-adm">⚑ ${MONSTERS[t].name} <small>Nv ${MONSTERS[t].level} · após ${ADMIRAL.quota} piratas afundados</small></span>`))
      .join('<br>');
    const fortLine = FORT_KEYS.filter((f) => FORTS[f].sea === k).map((fk) => {
      const owner = clanState.forts[fk];
      return `<div class="wm-fort">🏰 ${FORTS[fk].name}: ${owner ? `<span class="flag sm" style="background:${escapeHtml(owner.color)}"></span> [${escapeHtml(owner.tag)}]${owner.tower ? ` ${TOWERS[owner.tower].icon}` : ''}` : 'sem dono'}</div>`;
    }).join('');
    const status = here ? '<b class="wm-here">⚓ Você está aqui</b>' : why ? `<span class="wm-lock">🔒 ${escapeHtml(why)}</span>` : '<span class="wm-open">Liberado: encoste na borda e viaje</span>';
    return `<div class="wm-sea${here ? ' here' : ''}${why ? ' locked' : ''}" style="grid-column:${m.grid![0] + 1};grid-row:${m.grid![1] + 1};background:linear-gradient(160deg, ${m.chart[0]}, ${m.chart[1]})">
      <h4>${m.name}</h4><div class="wm-lv">Nível ${m.minLevel}+${m.prova ? ` · ${escapeHtml(missionDef(m.prova).name)}` : ''}</div>
      <div class="wm-fauna">${fauna}</div>${m.patches?.length ? `<div class="wm-coin">${m.patches[0]!.kind === 'algas' ? '🌿' : '❄'} ${PATCH[m.patches[0]!.kind].name}: ${m.patches[0]!.kind === 'algas' ? 'prendem o casco (-40% de velocidade)' : 'empurram o navio (+35% de velocidade)'}</div>` : ''}${m.coin ? `<div class="wm-coin"><span class="obsidian coin-${m.coin}"></span> ${COINS[m.coin].name[1]}: moeda do Mercado do porto</div>` : ''}${fortLine}${status}</div>`;
  });
  $('worldBody').innerHTML = `<div class="wm-grid" style="grid-template-columns:repeat(${cols}, 1fr)">${cards.join('')}</div>
    <h4 class="wm-h">Mapas bônus</h4>
    <div class="wm-bonus">${BONUS_KEYS.map((k) => {
      const d = BONUS_MAPS[k], need = piecesNeeded(k), m = MAPS[k];
      const cost = 'ticket' in d.cost ? `Bilhete das Brumas (você tem ${me.stock.bilhete})` : `Mapa de ${need} peças: você tem <b>${me.pc[k]}/${need}</b>`;
      return `<div class="wm-bmap${me.lvl < d.minLevel ? ' locked' : ''}" style="background:linear-gradient(160deg, ${m.chart[0]}, ${m.chart[1]})">
        <b>${d.icon} ${d.name}</b><div class="wm-lv">Nível ${d.minLevel}+ · ${d.waves.length} ondas · ${d.timeLimit / 60} min</div><small>${cost}</small></div>`;
    }).join('')}</div>
    <p class="wm-note">Peças de mapa vêm dos brilhos dourados no mar (pontos amarelos na carta náutica). Com o mapa completo, abra em Itens › Mapas bônus, no porto: a partida leva ${BONUS_RULES.countdown}s, e sair também.</p>
    <p class="wm-note">Para mudar de mar, encoste na borda marcada na carta náutica e aperte o botão Viajar. Não dá para viajar em combate.</p>`;
}
let shipMore = false; // detalhes do resumo abertos
function renderShipWindow() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  const model = SHIP_MODELS[me.model], b = bonusOf(me.sk, me.mods, me.model, me.gear, me.wpn, extraBonus()), st = shipStats(model, me.lvl, me.up, b), cb = playerCombat(model, me.up, me.wpn, b);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const rows = (Object.keys(state.ammo) as AmmoKey[]).map((k) => {
    const a = ammoFor(k, me.wpn);
    return `<tr${k === me.ammo ? ' class="on"' : ''}><td><span class="ball mini ${AMMO_INFO[k].icon}"></span> ${AMMO_INFO[k].label}</td><td>${a.dmg}</td><td>${a.range}</td><td>${a.cooldown}s</td></tr>`;
  }).join('');
  const line = (n: string, v: string | number, tip = '') => `<div class="stat"${tip ? ` title="${tip}"` : ''}><span>${n}</span><b>${v}</b></div>`;
  $('shipBody').innerHTML = `
    <div class="ship-head"><span class="flag" style="background:${escapeHtml(mine.c ?? '#888')}"></span><div><b>${model.name}</b><br><small>${model.desc}</small></div></div>
    <div class="ship-cols"><div>
      ${line('Casco', `${mine.hp} / ${mine.mhp}`)}
      ${line('Couraça', `${mine.wd ?? 0} / ${mine.mwd ?? 0}`, `Segura ${pct(WARD.absorb)} de cada dano enquanto durar; volta sozinha fora de combate`)}
      ${line('Velocidade', `${st.speed} nós`)}
    </div><div>
      ${line('Canhões', `${model.cannons} · ${WEAPONS[me.wpn].name}`, `${model.cannons / 2} por bordo`)}
      ${line('Dano', pct(st.dmgMul))}
      ${line('Inimigos afundados', me.kills)}
    </div></div>
    <button class="ship-more" data-shipmore>${shipMore ? 'Menos detalhes' : 'Mais detalhes'}</button>
    ${shipMore ? `<div class="ship-cols"><div>
      <h4>Combate</h4>
      ${line('Acerto', pct(cb.acc), 'Chance de cada bala acertar, antes da esquiva do alvo')}
      ${line('Esquiva', pct(cb.dodge), 'Chance de uma bala inimiga errar você')}
      ${line('Crítico', `${pct(cb.crit)} · ×${cb.critMul}`, 'Chance de cada bala que acerta ser crítica, e quanto ela multiplica')}
      ${line('Redução de dano', pct(cb.dr), 'Parte de todo dano recebido que o casco ignora')}
      <h4>Capitão</h4>
      ${line('Experiência', me.xp)}
      ${line('Frota', me.fleet.map((k) => SHIP_MODELS[k].name).join(', '))}
      ${line('Melhorias', `casco ${me.up.casco} · canhões ${me.up.canhoes} · velas ${me.up.velas} · luneta ${me.up.mira} · couraça ${me.up.couraca}`)}
    </div><div>
      <h4>Munições</h4>
      <table><tr><th></th><th>Dano</th><th>Alcance</th><th>Recarga</th></tr>${rows}</table>
    </div></div>` : ''}`;
}
/** Placar da expedição num mapa bônus (dentro da carta náutica). */
function updateRun() {
  const r = state.me?.run, el = $('runPanel'), rg = state.me?.rg;
  el.hidden = !r && !rg;
  document.body.classList.toggle('in-run', !!r || !!rg); // o placar toma o lugar das missões
  if (!r && rg) { // Regata das Boias
    const n = rg.pts.length - 1, left = Math.max(0, rg.lim - rg.t);
    el.innerHTML = `<div class="run-head"><span>🚩 Regata das Boias</span><span title="Tempo corrido">⏱ ${fmtRace(rg.t * 1000)}</span></div>
      <div class="run-line">${rg.i < n ? `Próxima: <b>boia ${rg.i + 1}</b> de ${n}` : '<b>Volte ao farol!</b>'} · limite em ${Math.ceil(left)}s</div>
      <div class="run-pips">${Array.from({ length: n + 1 }, (_, i) => `<i class="${i < rg.i ? 'done' : i === rg.i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="shop-btn" data-rgstop>Desistir</button>`;
    el.querySelector<HTMLButtonElement>('[data-rgstop]')!.onclick = () => send({ type: 'regatta', action: 'stop' });
    return;
  }
  if (!r) return;
  const mmss = `${Math.floor(r.t / 60)}:${String(r.t % 60).padStart(2, '0')}`;
  const line = r.st === 'vitoria' ? `<b class="win">Vitória!</b> Voltando ao porto em ${r.next}s.`
    : r.st === 'derrota' ? `<b class="lose">Expedição perdida.</b> Voltando em ${r.next}s.`
    : r.st === 'pausa' ? `Próxima onda em <b>${r.next}s</b>`
    : `Criaturas restantes: <b>${r.left}</b>`;
  el.innerHTML = `<div class="run-head"><span>${BONUS_MAPS[r.k].icon} Onda ${r.wave}/${r.waves}</span><span title="Tempo restante">⏳ ${mmss}</span></div>
    <div class="run-name">${r.wave ? escapeHtml(r.name) : 'O mar se agita…'}</div><div class="run-line">${line}</div>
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
    $('rankBody').innerHTML = `${tabs}<table><tr><th>#</th><th>Clã</th><th>Nível</th><th>Fortes</th><th>Membros</th></tr>${
      clanState.list.map((c, i) => `<tr${c.id === mine ? ' class="on"' : ''}><td>${i + 1}</td><td><span class="flag sm" style="background:${escapeHtml(c.color)}"></span> <b>[${escapeHtml(c.tag)}]</b> ${escapeHtml(c.name)}</td><td>${c.lvl}</td><td>${c.forts}</td><td>${c.members}</td></tr>`).join('')}</table>
      <p class="shop-note">Todos os clãs do servidor: primeiro quem tem mais fortes, depois a experiência do clã.</p>`;
    if (Date.now() - clanListAt > 15000) { clanListAt = Date.now(); send({ type: 'clan', action: 'list' }); }
  } else {
  const list = [...state.mini].sort((a, b) => (pvp ? b.pk - a.pk || b.k - a.k : b.k - a.k));
  $('rankBody').innerHTML = `${tabs}
    <table><tr><th>#</th><th>Capitão</th><th>Nível</th><th>${pvp ? 'Capitães' : 'Afundados'}</th></tr>${
    list.map((p, i) => `<tr${p.id === state.myId ? ' class="on"' : ''}><td>${i + 1}</td><td><span class="flag sm" style="background:${escapeHtml(p.c)}"></span> ${escapeHtml(p.n)}</td><td>${p.lv}</td><td>${pvp ? p.pk : p.k}</td></tr>`).join('')}</table>
    <p class="shop-note">${pvp ? `Conta só abates com recompensa: fora das Águas Calmas, a partir do nível ${PVP.minLevel}, o mesmo adversário uma vez a cada ${PVP.repeatCooldown / 60} min.` : 'Criaturas e capitães afundados. Mostra quem está no mar agora.'}</p>`;
  }
  $('rankBody').querySelectorAll<HTMLButtonElement>('[data-rank]').forEach((b) => {
    b.onclick = () => { rankMode = b.dataset.rank as typeof rankMode; renderRanking(); };
  });
}

export function initUi(onLogout: () => void) {
  $('missionTracker').onclick = () => openWindow('missoes');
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
      $('chatLog').scrollTop = $('chatLog').scrollHeight;
    };
  });
  $('logoutBtn').onclick = onLogout;
  // a janela se redesenha a cada snapshot: o toque vale já no apertar
  $('shipBody').addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('[data-shipmore]')) { shipMore = !shipMore; renderShipWindow(); }
  });
  $('shipBody').addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).closest('[data-shipmore]')) { e.preventDefault(); e.stopPropagation(); shipMore = !shipMore; renderShipWindow(); }
  });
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
