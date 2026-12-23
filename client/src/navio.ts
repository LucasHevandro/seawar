// Janela do navio: predefinições à esquerda e quatro abas (Vista geral, Equipamento naval, Depósito
// e Propulsor). O servidor decide tudo; aqui se mostra o que está em `state.me` e se pede a mudança.
import {
  AVATARS, AVATAR_KEYS, BONUS_KEYS, BONUS_MAPS, COINS, COIN_KEYS, DESIGNS, DESIGN_KEYS, DIVISIONS, EQUIP_CATS, EQUIP_KEYS, EXTENSIONS, EXTRA_SLOTS, EXT_KEYS, GEM, GEMS,
  PETS, PLAIN, PRESET_MAX, PRESET_NAME_MAX, RENAME_WAIT, TESTS, SHIP_KEYS, SHIP_MODELS, SHOP_ITEMS, STOCK_KEYS, WARD, AMMO, CANNONS, CANNON_KEYS, HARPOON, HARPOONS, achDef,
  bonusOf, cannonAt, cannonSlots, plainSalvo, reloadOf, salvoDmg, spareCannons, bonusText, eliteLevel, extSlots, extraSlotCost, gemName, gemStat, GEM_SLOTS, parseGem, playerCombat, presetsOf, shipStats, addPrice, countExt, RIGS, RIG_KEYS, isRigSlot, rigStats, extBonus, extKinds, extName, extStats, parseExt, spareExt, EXT_IDS, EXT_MAX_LEVEL, type Price,
  type AmmoKey, type AvatarKey, type Bonus, type BonusKey, type DesignKey, type EquipCat, type GemId, type ShipModelKey, type StockKey,
} from '@seawar/shared';
import { TAU, drawShipBody } from './art.ts';
import { extraBonus, showCareer } from './career.ts';
import { esc } from './dom.ts';
import { brief, toast } from './hud.ts';
import { t } from './i18n.ts';
import { AMMO_LOOK, HARPOON_LOOK, byId, myBattery } from './itens.ts';
import { send } from './net.ts';
import { showOptions } from './options.ts';
import { portrait } from './retratos.ts';
import { canPay, lackText, payOk, priceHtml } from './carteira.ts';
import { designIcon, drawCaptainShip, petPic } from './navios.ts';
import type { RigKey } from '@seawar/shared';
import { state } from './state.ts';
import { openWindow } from './ui.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const pct = (v: number) => `${Math.round(v * 100)}%`;
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const bonuses = (b: Partial<Bonus>) => (Object.entries(b) as [BonusKey, number][]).map(([k, v]) => bonusText(k, v)).join(', ');

type Tab = 'navio' | 'equipamento' | 'deposito' | 'propulsor';
const HELP: Record<Tab, string> = {
  navio: 'Seu retrato, seu nome e o design do navio. Cada design guarda as próprias gemas: ao trocar de design, as gemas dele passam a valer.',
  equipamento: 'Clique numa peça da armazenagem para pôr no navio, e numa equipada para guardar. Figura de proa, velas e núcleo têm um encaixe cada: a peça nova troca de lugar com a outra. As setas enchem ou esvaziam a categoria. Os valores mudam na hora. Só fora de combate.',
  deposito: 'Tudo o que é seu, guardado ou em uso. Procure pelo nome, filtre por tipo e ordene como quiser.',
  propulsor: 'De onde vem a velocidade do navio e como aumentá-la: extensões, velas, talentos e a escolha do casco.',
};
const HELP_PRE = 'Predefinições: cada uma guarda navio, canhões, peças, mascote e design. O que você muda no navio vale para a predefinição ativa. As gemas são do design: valem em toda predefinição que o usa.';

// ---------- o que a janela lembra ----------
const prefs = { slots: true, pin: false, ...(() => { try { return JSON.parse(localStorage.getItem('seawar.navio') ?? '{}') as object; } catch { return {}; } })() };
const savePrefs = () => { try { localStorage.setItem('seawar.navio', JSON.stringify(prefs)); } catch { /* sem armazenamento: vale só agora */ } };
export const shipPinned = () => prefs.pin;
let lastKey = '';
let help = false, presetMenu = false, avatarMenu = false, designList = false;
let nameDraft: string | null = null;
let designSort = 'recentes', designFind = '';
/** categoria escolhida: a mesma nas duas listas */
let selected: EquipCat = 'extensoes';
let valueTab: 'valores' | 'slots' = 'valores';
const want = { gun: 0, ext: 0 };
/** quantos canhões um clique equipa ou guarda */
let gunStep = 1;
let depFind = '', depFilter = 'todos', depSort = 'alfabetico';
let before: Record<string, number> = {};

const btn = (cls: string, data: string, label: string, off = false) => `<button class="shop-btn nv-btn ${cls}" ${data} ${off ? 'disabled' : ''}>${label}</button>`;
const options = (list: [string, string][], on: string) => list.map(([k, n]) => `<option value="${k}" ${k === on ? 'selected' : ''}>${n}</option>`).join('');
const findBox = (id: string, v: string, hint: string) => `<label class="nv-find">🔍<input id="${id}" maxlength="30" value="${esc(v)}" placeholder="${hint}" autocomplete="off"><button data-clear="${id}" title="Limpar a busca">✕</button></label>`;
const gemDot = (id: GemId) => { const g = parseGem(id)!; return `<span class="gem" style="background:${GEMS[g.k].color}"><i>${g.lvl}</i></span>`; };
const gemInfo = (id: GemId) => { const g = parseGem(id)!; const b = gemStat(id); return `${bonusText(b.stat, b.v)} · ${GEM_SLOTS[GEMS[g.k].slot]}`; };
const cur = () => ($('win-navio').dataset.tab ?? 'navio') as Tab;

// ---------- peças por categoria ----------
interface Piece { id: string; name: string; desc: string; icon: string; stored: number; worn: number }
function pieces(cat: EquipCat): Piece[] {
  const me = state.me!, w = me.ws, count = (list: readonly (string | null)[] | undefined, k: string) => (list ?? []).filter((x) => x === k).length;
  switch (cat) {
    case 'canhoes': return CANNON_KEYS.filter((k) => me.gear.cn.own[k]).map((k) => { const d = CANNONS[k], a = cannonAt(k, me.gear.wl[k] ?? 0); return { id: k, name: d.name, desc: `Nível ${me.gear.wl[k] ?? 0}: dano ${a.dmg}, recarga ${String(a.cooldown).replace('.', ',')}s, crítico ${pct(a.crit)}`, icon: d.icon, worn: me.gear.cn.fit[me.model]?.[k] ?? 0, stored: spareCannons(me.gear.cn, me.model, k) }; });
    case 'extensoes': return EXT_IDS.filter((id) => me.gear.ext.owned[id]).map((id) => { const p = parseExt(id)!, s = extStats(p.k, p.lvl); return { id, name: extName(id), desc: `${[bonuses(s.flat), `na média: ${bonuses(s.pct)}`].filter(Boolean).join(' · ')}`, icon: `${EXTENSIONS[p.k].icon}<sup>${p.lvl}</sup>`, worn: me.gear.ext.fit[me.model]?.[id] ?? 0, stored: spareExt(me.gear, me.model, id) }; });
    case 'proa': case 'velas': case 'nucleo': return RIG_KEYS.filter((k) => RIGS[k].slot === cat && me.gear.rig.own[k]).map((k) => { const lvl = me.gear.rig.own[k]!, on = me.gear.rig.fit[me.model]?.[cat] === k; return { id: k, name: `${RIGS[k].name} nível ${lvl}`, desc: bonuses(rigStats(k, lvl)), icon: `${RIGS[k].icon}<sup>${lvl}</sup>`, worn: on ? 1 : 0, stored: on ? 0 : 1 }; });
    case 'gemas': return [...new Set([...Object.keys(w.bag), ...w.ship.filter(Boolean)])].filter((id) => parseGem(id)).sort((a, b) => { const x = parseGem(a)!, y = parseGem(b)!; return x.k.localeCompare(y.k) || x.lvl - y.lvl; }).map((id) => ({ id: id!, name: gemName(id as GemId), desc: gemInfo(id as GemId), icon: gemDot(id as GemId), worn: count(w.ship, id!), stored: w.bag[id as GemId] ?? 0 }));
    case 'mascote': return w.pets.map((k) => ({ id: k, name: PETS[k].name, desc: PETS[k].desc, icon: petPic(k), worn: w.on === k ? 1 : 0, stored: w.on === k ? 0 : 1 }));
  }
}
/** Usados e máximo da categoria neste navio. */
function capacity(cat: EquipCat): [number, number] {
  const me = state.me!, worn = pieces(cat).reduce((n, p) => n + p.worn, 0);
  return [worn, cat === 'canhoes' ? cannonSlots(me.gear.cn, me.model) : cat === 'extensoes' ? extSlots(me.gear, me.model) : cat === 'gemas' ? GEM.slots.length : 1];
}
const CAT_ICON: Record<EquipCat, string> = { canhoes: '💥', extensoes: '⛓', proa: '🗿', velas: '🪂', nucleo: '⚛', gemas: '💎', mascote: '🦜' };

// ---------- quadro ----------
export function renderNavio(force = false) {
  const me = state.me, win = $('win-navio');
  if (!me || win.hidden) return;
  const tab = cur(), combat = me.combat > 0;
  const key = JSON.stringify([tab, me.ps, me.gear, me.ws, me.dsn, me.model, me.co.dobrao, me.co.sucata, me.rx, gunStep, me.rk, me.sk, me.lvl, combat, me.gold, me.pearls, state.myName, state.acc, help, presetMenu, avatarMenu, designList, designSort, selected, valueTab, want, depFilter, depSort, prefs,
    tab === 'navio' ? [me.xp, me.lp, me.bp, me.ach.title] : tab === 'deposito' ? [me.stock, me.co, me.pc] : [me.ach.done, me.lg, state.mapKey, me.fleet, me.ammo]]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const pin = $('navioPin');
  pin.classList.toggle('on', prefs.pin); pin.setAttribute('aria-pressed', String(prefs.pin));
  // quem está escrevendo num campo continua nele
  const a = document.activeElement as HTMLInputElement | null, at = a?.id && win.contains(a) && a.tagName === 'INPUT' && a.type !== 'checkbox' ? { id: a.id, from: a.selectionStart, to: a.selectionEnd } : null;
  const scroll = [...win.querySelectorAll<HTMLElement>('[data-keep]')].map((el) => [el.dataset.keep!, el.scrollTop] as const);
  $('shipBody').innerHTML = `<div class="nv">${presetsHtml()}<div class="nv-main">${help ? `<p class="nv-help">${HELP[tab]} ${HELP_PRE}</p>` : ''}
    ${tab === 'navio' ? overviewHtml() : tab === 'equipamento' ? equipHtml(combat) : tab === 'deposito' ? depotHtml() : speedHtml(combat)}</div></div>`;
  for (const [k, y] of scroll) { const el = win.querySelector<HTMLElement>(`[data-keep="${k}"]`); if (el) el.scrollTop = y; }
  if (at) { const el = document.getElementById(at.id) as HTMLInputElement | null; el?.focus(); el?.setSelectionRange(at.from, at.to); }
  applyFind();
  thumbs();
  if (!playing) { playing = true; requestAnimationFrame(play); }
}

function presetsHtml() {
  const m = state.me!.ps, list = presetsOf(m), on = m.on ?? 0;
  const name = (n: string) => `<b ${/^Predefinição \d+$/.test(n) ? '' : 'data-raw'}>${esc(n)}</b>`;
  return `<aside class="nv-pre"><h4>Predefinições</h4>
    <div class="nv-pick"><button class="nv-cur" data-act="presets" aria-expanded="${presetMenu}" title="Trocar ou organizar as predefinições">⛵ ${name(list[on]!.n)}<i>▼</i></button>
      <button class="nv-add" data-act="presetNew" title="Criar outra predefinição com o navio como está" ${list.length >= PRESET_MAX ? 'disabled' : ''}>+</button></div>
    ${presetMenu ? `<div class="nv-menu" data-keep="pre">${list.map((p, i) => `<div class="nv-row${i === on ? ' on' : ''}"><button data-preset="${i}" ${i === on || state.me!.combat > 0 ? 'disabled' : ''} title="${p.ship && i !== on ? SHIP_MODELS[p.ship].name : ''}">${name(p.n)}</button>
      <button data-presetname="${i}" title="Mudar o nome">✎</button><button data-presetdel="${i}" title="Excluir" ${i === on ? 'disabled' : ''}>✕</button></div>`).join('')}</div>` : ''}
    <canvas class="nv-scene" id="nvScene" aria-hidden="true"></canvas>
    <div class="nv-links"><button data-go="progresso">Talentos</button><button data-go="oficina">Oficina</button></div></aside>`;
}

// ---------- vista geral ----------
function overviewHtml() {
  const me = state.me!, dsn = me.dsn, acc = state.acc, wait = Math.max(0, (acc?.rename ?? 0) - Date.now()), div = DIVISIONS[me.lg.div];
  const profile = `<section><h4>Editar perfil</h4>
    <div class="nv-face">${portrait(dsn.av)}<button data-act="avatar" aria-expanded="${avatarMenu}">Editar</button></div>
    ${avatarMenu ? `<div class="nv-faces">${AVATAR_KEYS.map((k) => `<button data-avatar="${k}" class="${(dsn.av ?? 'tapaolho') === k ? 'on' : ''}" title="${AVATARS[k]}">${portrait(k)}</button>`).join('')}</div>` : ''}
    <label class="nv-name"><input id="nvName" maxlength="16" value="${esc(nameDraft ?? state.myName)}" autocomplete="off" spellcheck="false" aria-label="Nome do capitão" ${wait ? 'disabled' : ''}>
      <i title="${wait ? `Dá para trocar de novo em ${Math.ceil(wait / 86_400_000)} dias.` : `É também o nome para entrar no jogo. Depois de trocar, só dá para mudar de novo em ${RENAME_WAIT / 86_400_000} dias.`}">i</i></label>
    ${btn('wide', 'data-act="rename"', 'Guardar', !!wait)}
    <label class="nv-check"><input type="checkbox" id="nvSlots" ${prefs.slots ? 'checked' : ''}> <span title="Mostra os encaixes de gema em cada design">Slots</span></label>
    <div class="nv-pills"><button data-career="conquistas">Títulos</button></div></section>`;
  const design = designList ? designsHtml() : `<section class="nv-design"><h4>Navio e design</h4><canvas id="nvDesign" aria-hidden="true"></canvas>
    <b class="nv-dname">${SHIP_MODELS[me.model].name}</b><b class="nv-dname sub">${dsn.on ? DESIGNS[dsn.on].name : 'Original'}</b>${prefs.slots ? gemRow(dsn.on) : ''}${btn('go wide', 'data-act="designs"', 'Trocar navio ou design')}</section>`;
  const row = (n: string, v: string, raw = false) => `<div class="stat"><span>${n}</span><b ${raw ? 'data-raw' : ''}>${v}</b></div>`;
  if (designList) return `<div class="nv-cols">${profile}${fleetHtml()}${design}</div>`;
  return `<div class="nv-cols">${profile}${design}<section><h4>Informação</h4><div class="nv-info">
    ${row('Número do capitão', acc ? String(acc.id) : '—', true)}${row('Capitão desde', acc ? new Date(acc.since).toLocaleDateString('pt-BR') : '—', true)}
    ${row('Nível', String(me.lvl))}${row('Testes de Ascensão', `${me.ms.tests ?? 0}/${TESTS.length}`)}${row('Experiência', fmt(me.xp))}${row('Liga', div.name)}${row('Pontos de elite no mês', fmt(me.lp))}${row('Nível de Elite', String(eliteLevel(me.lg.elite)))}
    ${row('Valor de abordagem', fmt(me.bp))}${row('Afundados', fmt(me.kills))}${row('Capitães vencidos', fmt(me.pk))}${row('Título', me.ach.title ? achDef(me.ach.title).title ?? '—' : 'sem título')}</div>
    ${btn('blue wide', 'data-act="access"', 'Editar dados de acesso')}</section></div>`;
}
const gemsOf = (k: DesignKey | null) => { const me = state.me!; return k === me.dsn.on ? me.ws.ship : me.dsn.gems?.[k ?? PLAIN] ?? []; };
const gemRow = (k: DesignKey | null) => `<span class="nv-gems">${GEM.slots.map((slot, i) => { const id = gemsOf(k)[i]; return id ? `<i style="--g:${GEMS[parseGem(id)!.k].color}" title="${gemName(id)}: ${gemInfo(id)}"></i>` : `<i title="Encaixe vazio: ${GEM_SLOTS[slot]}"></i>`; }).join('')}</span>`;
/** Os navios que o capitão já tem, com o design em uso: clicar troca o navio no comando. */
function fleetHtml() {
  const me = state.me!, combat = me.combat > 0, mine = SHIP_KEYS.filter((k) => me.fleet.includes(k));
  return `<section class="nv-design"><h4>Seus navios</h4>
    <div class="nv-cards" data-keep="mine">${mine.map((k) => `<div class="nv-card${k === me.model ? ' on' : ''}"><button class="nv-pickd row" data-ship="${k}" title="${k === me.model ? 'No comando' : combat ? 'Só fora de combate' : 'Comandar este navio'}" ${combat || k === me.model ? 'disabled' : ''}>
      <canvas width="120" height="96" data-dz="${me.dsn.on ?? ''}" data-model="${k}"></canvas><span><b>${SHIP_MODELS[k].name}</b><small>${k === me.model ? 'No comando' : 'Comandar'}</small></span></button></div>`).join('')}</div>
    <small class="nv-note">${combat ? 'Trocar de navio, só fora de combate.' : `${mine.length} de ${SHIP_KEYS.length} navios`}</small>${btn('blue wide', 'data-go="loja"', 'Loja')}</section>`;
}
function designsHtml() {
  const me = state.me!, d = me.dsn, fav = d.fav ?? [], name = (k: DesignKey | null) => (k ? DESIGNS[k].name : 'Original');
  let list: (DesignKey | null)[] = [...[...d.owned].reverse(), null];
  if (designSort === 'alfabetico') list = list.sort((a, b) => name(a).localeCompare(name(b)));
  if (designSort === 'favoritos') list = list.sort((a, b) => Number(!!b && fav.includes(b)) - Number(!!a && fav.includes(a)));
  return `<section class="nv-design"><h4>Design</h4><select id="nvDesignSort" aria-label="Ordem dos designs">${options([['recentes', 'Mais recentes primeiro'], ['alfabetico', 'Ordem alfabética'], ['favoritos', 'Favoritos primeiro']], designSort)}</select>
    ${findBox('nvDesignFind', designFind, 'Procurar design')}
    <div class="nv-cards" data-keep="dsn">${list.map((k) => `<div class="nv-card${k === d.on ? ' on' : ''}" data-find="${esc(plain(`${name(k)} ${t(name(k))}`))}">
      ${k ? `<button class="nv-fav${fav.includes(k) ? ' on' : ''}" data-fav="${k}" title="${fav.includes(k) ? 'Tirar dos favoritos' : 'Marcar como favorito'}">${fav.includes(k) ? '★' : '☆'}</button>` : ''}
      <button class="nv-pickd" data-design="${k ?? ''}" title="${k === d.on ? 'Em uso' : 'Usar este design'}" ${me.combat > 0 ? 'disabled' : ''}><canvas width="120" height="96" data-dz="${k ?? ''}"></canvas><b>${name(k)}</b>${prefs.slots ? gemRow(k) : ''}</button></div>`).join('')}</div>
    <small class="nv-note">${d.owned.length} de ${DESIGN_KEYS.length} na coleção</small>${btn('red wide', 'data-act="designs"', 'Voltar')}</section>`;
}

// ---------- equipamento naval ----------
function equipHtml(combat: boolean) {
  const all = pieces(selected), load = EQUIP_CATS[selected].loadout, stored = all.filter((p) => p.stored > 0), worn = all.filter((p) => p.worn > 0), [used, max] = capacity(selected);
  const tile = (p: Piece, n: number, act: 'put' | 'take') => `<button class="nv-item" data-${act}="${p.id}" data-tip="${esc(`${t(p.name)}: ${t(p.desc)}`)}" title="${p.name}\n${p.desc}" ${combat || (act === 'take' && !load) ? 'aria-disabled="true"' : ''}><span>${p.icon}</span><i>${n}</i></button>`;
  const drop = (id: string, side: 'stored' | 'worn') => `<select id="${id}" data-cat aria-label="Categoria">${EQUIP_KEYS.map((c) => `<option value="${c}" ${c === selected ? 'selected' : ''}>${t(EQUIP_CATS[c].name)} (${pieces(c).reduce((n, p) => n + p[side], 0)})</option>`).join('')}</select>`;
  return `<div class="nv-strip">${EQUIP_KEYS.map((c) => { const [n, m] = capacity(c); return `<button data-pickcat="${c}" class="${c === selected ? 'on' : ''}${n >= m ? ' full' : ''}" title="${EQUIP_CATS[c].name}: ${n} de ${m}">${CAT_ICON[c]}<b>${n}/${m}</b></button>`; }).join('')}</div>
    ${mixHtml()}${selected === 'canhoes' || selected === 'extensoes' ? `<div class="nv-qty"><span>Por clique</span>${[1, 10, 999].map((n) => `<button data-gunstep="${n}" class="${n === gunStep ? 'on' : ''}">${n > 99 ? 'todos' : n}</button>`).join('')}</div>` : ''}
    <div class="nv-cols"><section><h4>Na armazenagem</h4><div class="nv-bar">${drop('nvStored', 'stored')}<button class="nv-all" data-equip="fill" title="Equipar tudo o que couber" ${!load || combat || !stored.length || (used >= max && selected !== 'canhoes') ? 'disabled' : ''}>≫|</button></div>
      <div class="nv-grid" data-keep="sto">${stored.map((p) => tile(p, p.stored, 'put')).join('') || `<p class="nv-note">${worn.length ? 'Tudo desta categoria está no navio.' : 'Nada guardado nesta categoria.'}</p>`}</div></section>
    <section><h4>Equipado</h4><div class="nv-bar">${drop('nvWorn', 'worn')}<button class="nv-all" data-equip="clear" title="Guardar tudo desta categoria" ${!load || combat || !worn.length ? 'disabled' : ''}>|≪</button></div>
      <div class="nv-grid" data-keep="eq">${worn.map((p) => tile(p, p.worn, 'take')).join('') || (load && max > used ? '' : '<p class="nv-note">Nada equipado.</p>')}${load ? '<span class="nv-hole"></span>'.repeat(Math.min(40, Math.max(0, max - used))) : ''}</div>
      ${btn('red wide', 'data-act="clearAll"', 'Limpar equipamento', combat || !EQUIP_KEYS.some((c) => EQUIP_CATS[c].loadout && capacity(c)[0] > 0))}</section>
    <section><h4>Valores</h4><div class="nv-sub"><button data-vtab="valores" class="${valueTab === 'valores' ? 'on' : ''}" title="Atributos do navio">👁</button><button data-vtab="slots" class="${valueTab === 'slots' ? 'on' : ''}" title="Comprar mais slots">☰</button></div>
      ${valueTab === 'valores' ? valuesHtml() : slotsHtml()}${btn('blue wide', 'data-go="loja"', 'Loja')}</section></div>
    <p class="nv-tip" id="nvTip">${combat ? 'Em combate não dá para mexer no equipamento.' : 'Passe o mouse numa peça para ver o que ela faz.'}</p>`;
}
/** Aviso de extensões misturadas: mostra o quanto a média caiu e o que fazer. */
function mixHtml() {
  const me = state.me!, c = me.gear.ext.fit[me.model], kinds = extKinds(c);
  if (kinds.length < 2) return '';
  const now = extBonus(c), n = (k: string) => EXT_IDS.reduce((a, id) => a + (parseExt(id)!.k === k ? c![id] ?? 0 : 0), 0), main = [...kinds].sort((a, b) => n(b) - n(a))[0]!;
  const pure = extBonus(Object.fromEntries(EXT_IDS.filter((id) => parseExt(id)!.k === main && c![id]).map((id) => [id, c![id]!]))), k = (Object.keys(extStats(main, 1).pct) as BonusKey[])[0]!;
  return `<p class="nv-mix" role="alert">⚠ <b>Extensões misturadas:</b> a média de ${countExt(c)} peças dilui os percentuais. Só com ${EXTENSIONS[main].name}, em vez de ${bonusText(k, now[k] ?? 0)} você teria ${bonusText(k, pure[k] ?? 0)}.</p>`;
}
function valuesHtml() {
  const me = state.me!, model = SHIP_MODELS[me.model], b = bonusOf(me.sk, me.model, me.gear, extraBonus()), st = shipStats(model, b), bat = myBattery(), cb = playerCombat(bat, b);
  const am = AMMO[me.ammo], salvoOf = (a: typeof am) => salvoDmg(bat, a) + (a.elite ? b.elite : 0), salvo = salvoOf(am), now: Record<string, number> = {};
  const row = (n: string, v: number, text: string, tip = '', low = false) => {
    now[n] = v;
    const old = before[n], d = old == null || Math.abs(old - v) < 1e-6 ? '' : (v > old) !== low ? ' up' : ' down';
    return `<div class="stat${d}"${tip ? ` title="${tip}"` : ''}><span>${n}</span><b>${text}</b></div>`;
  };
  const cd = reloadOf(bat, b.cooldown), mul = 1 + cb.dmg, harpoon = HARPOON.salvos * HARPOONS[me.harp].dmg * plainSalvo(bat) * (1 + b.harpoon) * mul, html = `<div class="nv-values" data-keep="val">
    ${row('Recarga', cd, `${cd.toFixed(1).replace('.', ',')} s`, `Com ${AMMO_LOOK[me.ammo].name}`, true)}${row('Alcance', am.range + me.rx, String(am.range + me.rx), 'Munição, canhões e o talento Vista da gávea')}${row('Velocidade', st.speed, String(st.speed))}
    ${row('Canhões', bat.n, `${bat.n}/${cannonSlots(me.gear.cn, me.model)}`, 'Canhões equipados e slots do navio')}${row('Dano por salva', salvo * mul, brief(salvo * mul), `Com ${AMMO_LOOK[me.ammo].name}, se todos os canhões acertarem`)}${row('Dano extra', cb.dmg, `+${pct(cb.dmg)}`, 'Talentos, peças do navio, gemas e conquistas; menos a prevenção do alvo')}${row('Dano do arpão', harpoon, brief(harpoon), `Com ${HARPOON_LOOK[me.harp].name}`)}
    ${row('Impedimento de dano', cb.dr, pct(cb.dr), 'Parte de todo dano recebido que o casco ignora')}${row('Casco', st.maxHp, fmt(st.maxHp))}${row('Couraça', st.maxWard, fmt(st.maxWard), `Segura ${pct(WARD.absorb)} de cada dano enquanto durar; volta sozinha fora de combate`)}
    ${row('Acerto', cb.acc, pct(cb.acc), 'Chance de cada bala acertar, antes da esquiva do alvo')}${row('Esquiva', cb.dodge, pct(cb.dodge), 'Chance de uma bala inimiga errar você')}${row('Crítico', cb.crit, `${pct(cb.crit)} · +${pct(cb.critMul - 1)}`, 'Chance de cada bala que acerta ser crítica, e quanto ela multiplica')}
    ${(['repair', 'board', 'gold', 'pearls', 'xp', 'loot'] as const).filter((k) => b[k] > 0 || before[k]).map((k) => row(t(bonusText(k, 0)).replace(/^\S+\s/, ''), b[k], `+${pct(b[k])}`)).join('')}
    <h5>Munições</h5><table><tr><th></th><th>Salva</th><th>Alc.</th><th>Por bala</th></tr>${(Object.keys(state.ammo) as AmmoKey[]).map((k) => { const a = AMMO[k]; return `<tr class="${k === me.ammo ? 'on' : ''}" title="${AMMO_LOOK[k].name}"><td><span class="ball mini ${AMMO_LOOK[k].ball}"></span></td><td>${brief(salvoOf(a) * mul)}</td><td>${a.range + me.rx}</td><td>${a.dmg}</td></tr>`; }).join('')}</table></div>`;
  before = now;
  return html;
}
/** Preço de todos os encaixes escolhidos. */
function slotsPrice(): Price {
  const me = state.me!;
  return [extraSlotCost('gun', me.gear.cn.x ?? 0, want.gun), extraSlotCost('ext', me.gear.ext.x ?? 0, want.ext)].reduce(addPrice);
}
function slotsHtml() {
  const me = state.me!, have = { gun: me.gear.cn.x ?? 0, ext: me.gear.ext.x ?? 0 };
  const rows = (['gun', 'ext'] as const).map((k) => {
    const d = EXTRA_SLOTS[k], max = d.cost.length;
    want[k] = Math.max(0, Math.min(want[k], max - have[k]));
    return `<div class="nv-buy"><b>${d.name}</b><div class="nv-prog" title="Comprados e máximo"><i style="width:${(have[k] / max) * 100}%"></i><u style="width:${(want[k] / max) * 100}%"></u><span>${have[k]}/${max}</span></div>
      <div class="nv-step"><button data-step="${k}" data-by="-1" title="Um a menos" ${want[k] ? '' : 'disabled'}>−</button><b>${want[k]}</b><button data-step="${k}" data-by="1" title="Um a mais" ${want[k] < max - have[k] ? '' : 'disabled'}>+</button><button data-step="${k}" data-by="10" title="Dez a mais" ${want[k] < max - have[k] ? '' : 'disabled'}>+10</button></div></div>`;
  }).join('');
  const price = slotsPrice();
  const lent = [me.gear.cn.l ? `+${me.gear.cn.l} de canhão` : '', me.gear.ext.l ? `+${me.gear.ext.l} de extensão` : ''].filter(Boolean).join(' · ');
  return `<div class="nv-values"><h5>Comprar mais slots</h5>${rows}${lent ? `<div class="stat" title="Conquistas e bônus do mês da liga"><span>De conquistas e liga</span><b>${lent}</b></div>` : ''}<div class="stat"><span>Preço</span><b>${priceHtml(price)}</b></div>
    <p class="nv-note">${lackText(price) || 'Valem em todos os seus navios.'}</p>${btn('blue wide', 'data-act="buySlots"', 'Comprar slots', !(want.gun + want.ext) || !canPay(price))}</div>`;
}

// ---------- depósito ----------
interface Thing { kind: string; name: string; desc: string; icon: string; n: number }
const KINDS: [string, string][] = [['todos', 'Todos'], ['municao', 'Munição'], ['itens', 'Itens'], ['canhoes', 'Canhões'], ['extensoes', 'Extensões'], ['aparelho', 'Aparelho do navio'], ['gemas', 'Gemas'], ['mascote', 'Mascotes'], ['designs', 'Designs'], ['moedas', 'Moedas e peças de mapa']];
const EXTRA_ICON: Partial<Record<StockKey, string>> = { marujo: '👥', sabre: '🗡', medalhao: '🏅', bilhete: '🎫' };
function things(): Thing[] {
  const me = state.me!, out: Thing[] = [];
  for (const k of STOCK_KEYS) {
    const n = me.stock[k], shop = SHOP_ITEMS.find((i) => i.key === k), it = byId.get(`ammo:${k}`) ?? byId.get(`arp:${k}`) ?? byId.get(`item:${k}`) ?? byId.get(`pas:${k}`);
    if (n > 0) out.push({ kind: k in AMMO_LOOK || k in HARPOONS ? 'municao' : 'itens', name: shop?.name ?? it?.name ?? k, desc: shop?.desc ?? it?.short ?? '', icon: it?.icon ?? EXTRA_ICON[k] ?? '📦', n });
  }
  for (const c of EQUIP_KEYS) for (const p of pieces(c)) out.push({ kind: isRigSlot(c) ? 'aparelho' : c, name: p.name, desc: p.desc, icon: p.icon, n: p.stored + p.worn });
  for (const k of me.dsn.owned) out.push({ kind: 'designs', name: DESIGNS[k].name, desc: DESIGNS[k].desc, icon: `<img class="design-pic" src="${designIcon(k, me.model)}" alt="">`, n: 1 });
  for (const k of COIN_KEYS) if (me.co[k] > 0) out.push({ kind: 'moedas', name: COINS[k].name[1].replace(/^./, (c) => c.toUpperCase()), desc: COINS[k].desc, icon: `<span class="obsidian coin-${k}"></span>`, n: me.co[k] });
  for (const k of BONUS_KEYS) if ((me.pc[k] ?? 0) > 0) out.push({ kind: 'moedas', name: BONUS_MAPS[k].solo ? 'Cartas náuticas' : `Peças de mapa: ${BONUS_MAPS[k].name}`, desc: BONUS_MAPS[k].solo ? 'Abrem pela barra o Cemitério de Naufrágios (15) e a Fenda Vulcânica (30).' : 'Junte todas para abrir o mapa pela barra.', icon: BONUS_MAPS[k].icon, n: me.pc[k]! });
  return out;
}
function depotHtml() {
  const list = things().filter((x) => depFilter === 'todos' || x.kind === depFilter), order = (a: Thing, b: Thing) => t(a.name).localeCompare(t(b.name));
  list.sort(depSort === 'quantidade' ? (a, b) => b.n - a.n || order(a, b) : depSort === 'tipo' ? (a, b) => KINDS.findIndex(([k]) => k === a.kind) - KINDS.findIndex(([k]) => k === b.kind) || order(a, b) : order);
  return `<div class="nv-depot"><p class="nv-lead">Aqui você encontra todos os objetos guardados e ativos.</p>
    <div class="nv-tools">${findBox('nvFind', depFind, 'Procurar objeto')}<label>Filtro <select id="nvFilter">${options(KINDS, depFilter)}</select></label><label>Classificação <select id="nvSort">${options([['alfabetico', 'Alfabético'], ['quantidade', 'Maior quantidade'], ['tipo', 'Por tipo']], depSort)}</select></label></div>
    <div class="nv-things" data-keep="dep">${list.map((x) => `<div class="nv-thing" data-find="${esc(plain(`${x.name} ${t(x.name)}`))}" title="${x.name}\n${x.desc}"><span class="nv-th">${x.icon}</span><div><b>${x.name}</b><em>Quantidade: ${fmt(x.n)}</em><small>${x.desc}</small></div></div>`).join('')}
      <p class="nv-note" id="nvNone" ${list.length ? 'hidden' : ''}>Nada encontrado.</p></div>${btn('blue', 'data-go="loja"', 'Loja')}</div>`;
}

// ---------- propulsor ----------
function speedHtml(combat: boolean) {
  const me = state.me!, m = SHIP_MODELS[me.model], ex = extraBonus(), b = bonusOf(me.sk, me.model, me.gear, ex), st = shipStats(m, b), max = Math.max(...SHIP_KEYS.map((k) => SHIP_MODELS[k].speed)) * 1.6;
  const row = (n: string, v: number, tip: string) => `<div class="stat" title="${tip}"><span>${n}</span><b>${v < 0 ? '−' : '+'}${Math.round(Math.abs(m.speed * v))} <small>(${(v * 100).toFixed(1).replace('.0', '')}%)</small></b></div>`;
  const better = [...EXT_KEYS.filter((k) => EXTENSIONS[k].flat.knots).map((k) => ({ ...EXTENSIONS[k], gives: `${bonusText('knots', extStats(k, 1).flat.knots!)} a ${bonusText('knots', extStats(k, EXT_MAX_LEVEL).flat.knots!)}` })),
    ...RIG_KEYS.filter((k) => RIGS[k].stats.knots).map((k) => ({ ...RIGS[k], gives: `${bonusText('knots', rigStats(k, 1).knots!)} a ${bonusText('knots', rigStats(k, 5).knots!)}` }))];
  return `<div class="nv-cols two"><section><h4>Força das velas</h4><div class="nv-speed"><b>${st.speed}</b><small>de velocidade</small></div><div class="nv-prog"><i style="width:${Math.min(100, (st.speed / max) * 100)}%"></i></div>
      <div class="stat"><span>Casco: ${m.name}</span><b>${m.speed}</b></div><div class="stat" title="Extensões, velas e o talento Vento em popa"><span>Peças e talentos</span><b>+${+b.knots.toFixed(1)}</b></div>${row('Outros bônus', b.speed, 'Fortes do clã neste mar e benefícios do clã')}
      <h5>Peças que dão velocidade</h5><div class="nv-list">${better.map((d) => `<div title="${d.desc}"><span>${d.icon}</span> <b>${d.name}</b> <small>${d.gives}</small></div>`).join('')}</div>${btn('wide', 'data-go="equipamento"', 'Abrir equipamento naval')}</section>
    <section><h4>Trocar de casco</h4><div class="nv-fleet" data-keep="fl">${SHIP_KEYS.map((k: ShipModelKey) => {
      const d = SHIP_MODELS[k], has = me.fleet.includes(k), on = k === me.model, sp = shipStats(d, bonusOf(me.sk, k, me.gear, ex)).speed;
      return `<div class="nv-ship${on ? ' on' : ''}${has ? '' : ' locked'}"><canvas width="112" height="90" data-dz="${me.dsn.on ?? ''}" data-model="${k}"></canvas><div><b>${d.name}</b><small>Velocidade ${sp}</small><div class="nv-prog"><i style="width:${Math.min(100, (sp / max) * 100)}%"></i></div></div>
        ${on ? '<small>no comando</small>' : has ? btn('', `data-ship="${k}"`, 'Comandar', combat) : btn('blue', 'data-go="loja"', 'Loja')}</div>`;
    }).join('')}</div></section></div>`;
}

/** Busca: esconde o que não bate, sem redesenhar (o campo não perde o foco). */
function applyFind() {
  const hide = (sel: string, text: string) => { const q = plain(text.trim()); let n = 0; document.querySelectorAll<HTMLElement>(sel).forEach((el) => { el.hidden = !!q && !el.dataset.find!.includes(q); if (!el.hidden) n++; }); return n; };
  hide('.nv-card[data-find]', designFind);
  const none = document.getElementById('nvNone');
  if (none) none.hidden = hide('.nv-thing', depFind) > 0;
}

// ---------- desenhos ----------
/** Navio parado num quadro, com o design. `size`: largura que ele deve ocupar. */
function drawShip(g: CanvasRenderingContext2D, model: ShipModelKey, dz: DesignKey | null, x: number, y: number, size: number, time: number, angle = 0.55, pr: RigKey | null = state.me?.gear.rig.fit[model]?.proa ?? null) {
  const d = dz ? DESIGNS[dz] : null, color = state.ships.get(state.myId ?? -1)?.info.c ?? '#c0392b', scale = size / (190 * SHIP_MODELS[model].scale);
  if (d) {
    const glow = g.createRadialGradient(x, y, 4, x, y, size * 0.5);
    glow.addColorStop(0, d.glow + '77'); glow.addColorStop(1, d.glow + '00');
    g.fillStyle = glow; g.beginPath(); g.ellipse(x, y, size * 0.52, size * 0.3, 0, 0, TAU); g.fill();
  }
  if (drawCaptainShip(g, { m: model, dz, pr, c: color }, x, y, { angle, time, scale })) return true;
  g.save(); g.translate(x, y); g.scale(size / 95, size / 95); g.rotate(angle); if (d) g.filter = d.filter;
  drawShipBody(g, { c: d?.tint ?? color }, time, 0); g.restore();
  return false;
}
let undone = 0;
const icons = new Map<string, HTMLImageElement>();
/** Miniaturas: pintadas uma vez; as que esperam a arte chegar são refeitas. */
function thumbs() {
  undone = 0;
  document.querySelectorAll<HTMLCanvasElement>('#shipBody canvas[data-dz]').forEach((c) => {
    const g = c.getContext('2d')!, model = (c.dataset.model ?? state.me!.model) as ShipModelKey, dz = (c.dataset.dz || null) as DesignKey | null; g.clearRect(0, 0, c.width, c.height);
    if (dz) { // miniatura pronta: abrir a coleção não baixa as folhas inteiras
      const src = designIcon(dz, model), img = icons.get(src) ?? Object.assign(new Image(), { src }); icons.set(src, img);
      if (!img.complete || !img.naturalWidth) { undone++; return; }
      const e = Math.min(c.width * 0.94 / img.naturalWidth, c.height * 0.94 / img.naturalHeight), w = img.naturalWidth * e, h = img.naturalHeight * e;
      g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h); return;
    }
    if (!drawShip(g, model, null, c.width / 2, c.height * 0.62, c.width * 0.86, 0)) undone++;
  });
}
const fit = (c: HTMLCanvasElement) => { const w = c.clientWidth, h = c.clientHeight, r = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0); return { g, w, h }; };
/** O navio navegando ao entardecer, na coluna das predefinições. */
function scene(c: HTMLCanvasElement, now: number) {
  const { g, w, h } = fit(c), sea = h * 0.46;
  if (!w || !h) return;
  let f = g.createLinearGradient(0, 0, 0, sea); f.addColorStop(0, '#27343a'); f.addColorStop(0.6, '#8a5f3c'); f.addColorStop(1, '#d9a457'); g.fillStyle = f; g.fillRect(0, 0, w, sea);
  g.fillStyle = '#f3d58a'; g.beginPath(); g.arc(w * 0.68, sea - 12, w * 0.15, 0, TAU); g.fill();
  g.fillStyle = '#4b3f34'; g.beginPath(); g.moveTo(0, sea); g.lineTo(0, sea - 16); g.lineTo(w * 0.12, sea - 26); g.lineTo(w * 0.24, sea - 10); g.lineTo(w * 0.4, sea); g.fill();
  f = g.createLinearGradient(0, sea, 0, h); f.addColorStop(0, '#5d7466'); f.addColorStop(0.35, '#2b5352'); f.addColorStop(1, '#122a2d'); g.fillStyle = f; g.fillRect(0, sea, w, h - sea);
  const wave = (y: number, amp: number, len: number, v: number, style: string) => { g.strokeStyle = style; g.lineWidth = 1.4; g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, y + Math.sin(x / len + now / v) * amp); g.stroke(); };
  for (let i = 0; i < 4; i++) wave(sea + 8 + i * 9, 1.5 + i * 0.4, 13 + i * 3, 900 - i * 90, `rgba(243,213,138,${0.3 - i * 0.05})`);
  drawShip(g, state.me!.model, state.me!.dsn.on, w / 2, h * 0.68 + Math.sin(now / 900) * 3, Math.min(w * 1.02, h * 0.62), now);
  for (let i = 0; i < 4; i++) wave(h * 0.82 + i * h * 0.05, 3 + i, 20 + i * 5, 700 - i * 60, `rgba(214,236,226,${0.28 - i * 0.04})`);
}
let playing = false, frameAt = 0;
function play(now: number) {
  if ($('win-navio').hidden || !state.me) { playing = false; return; }
  requestAnimationFrame(play);
  if (now - frameAt < 60) return; // uns 16 quadros por segundo bastam
  frameAt = now;
  const s = document.getElementById('nvScene') as HTMLCanvasElement | null, d = document.getElementById('nvDesign') as HTMLCanvasElement | null;
  if (s) scene(s, now);
  if (d) { const { g, w, h } = fit(d); g.clearRect(0, 0, w, h); if (w) drawShip(g, state.me.model, state.me.dsn.on, w / 2, h * 0.6 + Math.sin(now / 900) * 3, Math.min(w, h * 1.1), now, now / 4000); }
  if (undone) thumbs();
}

// ---------- cliques ----------
function click(b: HTMLElement) {
  const d = b.dataset, me = state.me;
  if (!me) return;
  const locked = b.getAttribute('aria-disabled') === 'true';
  if (d.go) return openWindow(d.go);
  if (d.career) { showCareer(d.career); openWindow('carreira'); return; }
  if (d.preset) { presetMenu = false; send({ type: 'preset', action: 'use', slot: Number(d.preset) }); }
  else if (d.presetname) { const i = Number(d.presetname), n = prompt(t('Nome da predefinição:'), presetsOf(me.ps)[i]?.n ?? '')?.trim(); if (n) send({ type: 'preset', action: 'rename', slot: i, name: n.slice(0, PRESET_NAME_MAX) }); }
  else if (d.presetdel) { const i = Number(d.presetdel); if (confirm(`${t('Excluir esta predefinição?')} ${presetsOf(me.ps)[i]?.n ?? ''}`)) send({ type: 'preset', action: 'delete', slot: i }); }
  else if (d.avatar) { send({ type: 'profile', avatar: d.avatar as AvatarKey }); avatarMenu = false; }
  else if (d.fav) send({ type: 'profile', fav: d.fav as DesignKey });
  else if (d.design != null) { send({ type: 'design', key: (d.design || null) as DesignKey | null }); }
  else if (d.pickcat) selected = d.pickcat as EquipCat;
  else if (d.vtab) valueTab = d.vtab as typeof valueTab;
  else if (d.put) { if (!locked) send({ type: 'equip', action: 'add', cat: selected, id: d.put, n: gunStep }); }
  else if (d.take) { if (!locked) send({ type: 'equip', action: 'remove', cat: selected, id: d.take, n: gunStep }); }
  else if (d.equip) send({ type: 'equip', action: d.equip as 'fill' | 'clear', cat: selected });
  else if (d.gunstep) gunStep = Number(d.gunstep);
  else if (d.step) want[d.step as keyof typeof want] += Number(d.by); // o quadro corta no que ainda dá para comprar
  else if (d.ship) send({ type: 'switchShip', model: d.ship as ShipModelKey });
  else if (d.clear) { if (d.clear === 'nvFind') depFind = ''; else designFind = ''; renderNavio(true); $(d.clear).focus(); return; }
  else switch (d.act) {
    case 'presets': presetMenu = !presetMenu; break;
    case 'presetNew': presetMenu = false; send({ type: 'preset', action: 'new' }); break;
    case 'avatar': avatarMenu = !avatarMenu; break;
    case 'designs': designList = !designList; break;
    case 'clearAll': send({ type: 'equip', action: 'clearAll' }); break;
    case 'access': showOptions('conta'); openWindow('opcoes'); return;
    case 'rename': {
      const n = $<HTMLInputElement>('nvName').value.trim();
      if (!n || n === state.myName) toast('Escreva o nome novo primeiro.', 'bad');
      else if (confirm(`${t('Trocar o seu nome? Você passa a entrar no jogo com ele, e só dá para trocar de novo em 30 dias. Nome novo:')} ${n}`)) send({ type: 'rename', name: n });
      return;
    }
    case 'buySlots': {
      if (!payOk(slotsPrice(), t('encaixes extras'))) return;
      send({ type: 'equip', action: 'slots', ...want }); want.gun = want.ext = 0;
    }
  }
  renderNavio();
}

export function openNavio() { before = {}; presetMenu = avatarMenu = designList = false; nameDraft = null; renderNavio(true); }
/** O servidor aceitou o nome novo. */
export function nameChanged() { nameDraft = null; renderNavio(true); }

export function initNavio() {
  const win = $('win-navio'), body = $('shipBody');
  body.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (b && !b.disabled) click(b); });
  body.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    if (el.dataset.cat != null) selected = el.value as EquipCat;
    else if (el.id === 'nvSlots') { prefs.slots = el.checked; savePrefs(); }
    else if (el.id === 'nvDesignSort') designSort = el.value;
    else if (el.id === 'nvFilter') depFilter = el.value;
    else if (el.id === 'nvSort') depSort = el.value;
    else return;
    renderNavio();
  });
  body.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'nvName') nameDraft = el.value;
    if (el.id === 'nvFind') { depFind = el.value; applyFind(); }
    if (el.id === 'nvDesignFind') { designFind = el.value; applyFind(); }
  });
  for (const ev of ['mouseover', 'focusin']) body.addEventListener(ev, (e) => { const tip = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]')?.dataset.tip, out = document.getElementById('nvTip'); if (tip && out) out.textContent = tip; });
  $('navioPin').onclick = () => { prefs.pin = !prefs.pin; savePrefs(); renderNavio(); };
  $('navioHelp').onclick = () => { help = !help; renderNavio(); };
}
