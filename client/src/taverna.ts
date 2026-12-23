// Janela Taverna: a tripulação de abordagem que embarca, o mascote a bordo e os oficiais da conta.
// O servidor decide tudo; aqui se mostra o que está em `state.me` e se pede a mudança.
import {
  BOARD, CAPTAINS, CAPTAIN_KEYS, CREW, EXPEDITIONS, EXPEDITION_KEYS, PETS, PET_KEYS, SHIP_MODELS, boardChance, boardDefense, bonusOf, crewAboard, presetsOf, tripHours,
  type CaptainKey, type ExpeditionKey, type PetKey,
} from '@seawar/shared';
import { canPay, lackText, payOk, priceHtml } from './carteira.ts';
import { extraBonus } from './career.ts';
import { cena } from './cenas.ts';
import { esc } from './dom.ts';
import { t } from './i18n.ts';
import { petPic } from './navios.ts';
import { send } from './net.ts';
import { officer, portrait } from './retratos.ts';
import { showShelf } from './shop.ts';
import { state } from './state.ts';
import { openWindow } from './ui.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const pct = (v: number) => `${Math.round(v * 100)}%`;
type Pirate = 'marujo' | 'sabre';
const PIRATES: Record<Pirate, { name: string; desc: string; icon: () => string }> = {
  marujo: { name: 'Marujos', desc: 'Lutam no convés: cada um soma 1 ao valor de abordagem.', icon: () => portrait('contramestre') },
  sabre: { name: 'Sabres', desc: 'Armam os marujos: marujo com sabre luta por dois. Sobem a bordo só até o número de marujos.', icon: () => '🗡️' },
};
let lastKey = '';
/** quantos piratas um clique embarca ou desembarca */
let step = 1;
let pet: PetKey | null = null, cap: CaptainKey | null = null;

const btn = (cls: string, data: string, label: string, off = false, title = '') => `<button class="shop-btn nv-btn ${cls}" ${data} ${off ? 'disabled' : ''} title="${title}">${label}</button>`;
const row = (n: string, v: string, tip = '') => `<div class="stat"${tip ? ` title="${tip}"` : ''}><span>${n}</span><b>${v}</b></div>`;
const left = (end: number) => { const min = Math.max(0, Math.ceil((end - Date.now()) / 60000)); return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`; };

/** Predefinição do navio: tripulação e mascote fazem parte dela. */
function asideHtml() {
  const me = state.me!, list = presetsOf(me.ps), on = me.ps.on ?? 0;
  return `<aside class="nv-pre"><h4>Predefinição</h4><select id="tvPreset" aria-label="Predefinição" title="Cada predefinição guarda a tripulação e o mascote dela" ${me.combat > 0 ? 'disabled' : ''}>${list.map((p, i) => `<option value="${i}" ${i === on ? 'selected' : ''} ${/^Predefinição \d+$/.test(p.n) ? '' : 'data-raw'}>${esc(p.n)}</option>`).join('')}</select>${cena('taverna')}</aside>`;
}

// ---------- tripulação ----------
function crewHtml() {
  const me = state.me!, fight = me.combat > 0, max = SHIP_MODELS[me.model].crew, on = crewAboard(me.gear.crew?.[me.model], me.stock, max), aboard: Record<Pirate, number> = { marujo: on.crew, sabre: on.sabres };
  const b = bonusOf(me.sk, me.model, me.gear, extraBonus()), odds = boardChance(me.bp, boardDefense(me.lvl), b.board), keys = Object.keys(PIRATES) as Pirate[];
  const tile = (k: Pirate, n: number, act: 'in' | 'out', off: boolean) => n > 0 ? `<button class="nv-item tv-pir" data-${act}="${k}" title="${PIRATES[k].name}\n${PIRATES[k].desc}" ${off || fight ? 'aria-disabled="true"' : ''}><span>${PIRATES[k].icon()}</span><i>${n}</i></button>` : '';
  const stored = keys.map((k) => tile(k, me.stock[k] - aboard[k], 'in', k === 'marujo' ? aboard.marujo >= max : aboard.sabre >= aboard.marujo)).join(''), worn = keys.map((k) => tile(k, aboard[k], 'out', false)).join('');
  return `<div class="nv-strip tv-strip"><span title="Marujos a bordo e o limite do navio">👥 <b>${aboard.marujo}/${max}</b></span><span title="Marujos com sabre">🗡️ <b>${aboard.sabre}/${aboard.marujo}</b></span><span title="Valor de abordagem">🪝 <b>${me.bp}</b></span></div>
    <div class="nv-qty"><span>Por clique</span>${[1, 5, 999].map((n) => `<button data-step="${n}" class="${n === step ? 'on' : ''}">${n > 99 ? 'todos' : n}</button>`).join('')}</div>
    <div class="nv-cols"><section><h4>Na armazenagem</h4><div class="nv-bar"><span class="nv-note">Clique para embarcar</span><button class="nv-all" data-crewall="fill" title="Embarcar todos os que couberem" ${fight ? 'disabled' : ''}>≫|</button></div>
        <div class="nv-grid">${stored || `<p class="nv-note">${me.stock.marujo ? 'Todos os piratas estão a bordo.' : 'Nenhum pirata na conta. Contrate na Loja.'}</p>`}</div></section>
      <section><h4>A bordo</h4><div class="nv-bar"><span class="nv-note">Clique para desembarcar</span><button class="nv-all" data-crewall="clear" title="Desembarcar todos" ${fight || !aboard.marujo ? 'disabled' : ''}>|≪</button></div>
        <div class="nv-grid">${worn || '<p class="nv-note">Ninguém a bordo: só a força do seu nível luta.</p>'}</div>${btn('red wide', 'data-crewall="clear"', 'Desembarcar todos', fight || !aboard.marujo)}</section>
      <section><h4>Valores</h4><div class="nv-values">${row('Valor de abordagem', String(me.bp), 'Nível, marujos e sabres')}${row('Força do nível', `+${me.bp - on.crew - on.sabres}`)}${row('Marujos', `+${on.crew}`)}${row('Sabres', `+${on.sabres}`)}${row('Limite do navio', String(max), SHIP_MODELS[me.model].name)}
        ${row('Bônus de abordagem', `+${pct(b.board)}`, 'Peças do navio, conquistas e clã')}${row('Chance contra pirata do seu nível', pct(odds))}
        <h5>Baixas</h5>${row('Ao vencer', String(Math.ceil(on.crew * BOARD.winLoss)))}${row('Ao ser repelido', String(Math.ceil(on.crew * BOARD.failLoss)))}<p class="nv-note">Quem cai é reposto pelos piratas da armazenagem.</p></div>${btn('blue wide', 'data-shelf="tripulacao"', 'Loja')}</section></div>
    <p class="nv-tip">${fight ? 'Em combate não dá para mexer na tripulação.' : 'Levar menos marujos arrisca menos gente, mas baixa a chance de tomar o navio.'}</p>`;
}
/** Quantos ficam a bordo depois do clique; null = todos os que couberem, inclusive os que você contratar depois. */
function embark(k: Pirate, dir: 1 | -1) {
  const me = state.me!, max = SHIP_MODELS[me.model].crew, on = crewAboard(me.gear.crew?.[me.model], me.stock, max), have = k === 'marujo' ? on.crew : on.sabres, room = k === 'marujo' ? max : on.crew;
  const n = Math.max(0, Math.min(room, me.stock[k], have + dir * step));
  send({ type: 'equip', action: 'crew', id: k, n: dir > 0 && n >= Math.min(max, me.stock[k]) ? null : n });
}

// ---------- mascotes ----------
function petsHtml() {
  const me = state.me!, w = me.ws, mine = w.pets.filter((k) => k !== w.on), sale = PET_KEYS.filter((k) => !w.pets.includes(k));
  if (!pet) pet = w.on ?? w.pets[0] ?? PET_KEYS[0]!;
  const tile = (k: PetKey, cls = '') => `<button class="nv-item tv-pet${pet === k ? ' on' : ''}${cls}" data-pet="${k}" title="${PETS[k].name}"><span>${petPic(k)}</span></button>`;
  const d = PETS[pet], has = w.pets.includes(pet), on = w.on === pet, price = { pearls: d.pearls };
  return `<div class="nv-strip tv-strip"><span title="Mascote a bordo">🦜 <b>${w.on ? 1 : 0}/1</b></span><span title="Mascotes na coleção">🐾 <b>${w.pets.length}/${PET_KEYS.length}</b></span></div>
    <div class="nv-cols"><section><h4>Na armazenagem</h4><div class="tv-pets">${mine.map((k) => tile(k)).join('') || '<p class="nv-note">Nenhum mascote guardado.</p>'}</div>
        ${sale.length ? `<h4>À venda</h4><div class="tv-pets">${sale.map((k) => tile(k, ' off')).join('')}</div>` : ''}</section>
      <section><h4>A bordo</h4><div class="tv-pets">${w.on ? tile(w.on) : '<p class="nv-note">Nenhum mascote no convés.</p>'}</div><span class="tv-gap"></span>${btn('red wide', 'data-petoff="1"', 'Desembarcar mascote', !w.on)}</section>
      <section><h4>Valores</h4><div class="tv-face">${petPic(pet)}</div><h3 class="tv-name">${d.name}</h3><p class="ms-desc">${d.desc}</p><p class="nv-note">Mascotes são só companhia: não mudam os atributos do navio.</p><span class="tv-gap"></span>
        ${on ? '<p class="ms-shut">✔ <span>A bordo</span></p>' : has ? btn('go wide', `data-petuse="${pet}"`, 'Levar a bordo') : `${me.lvl < d.level ? `<p class="ms-shut">🔒 <span>Requer nível ${d.level}</span></p>` : ''}${btn('go wide', `data-petbuy="${pet}"`, `Comprar<span>${priceHtml(price)}</span>`, me.lvl < d.level || !canPay(price), lackText(price))}`}</section></div>`;
}

// ---------- oficiais ----------
function officersHtml() {
  const me = state.me!, cw = me.cw ?? {}, mine = CAPTAIN_KEYS.filter((k) => cw[k]), rest = CAPTAIN_KEYS.filter((k) => !cw[k]);
  if (!cap) cap = mine[0] ?? rest[0]!;
  const doing = (k: CaptainKey) => { const m = cw[k], trip = m?.trip; return !m ? `Nível ${CAPTAINS[k].level}` : !trip ? 'Disponível' : trip.end <= Date.now() ? '✔ voltou: receba' : `volta em ${left(trip.end)}`; };
  const card = (k: CaptainKey) => `<button class="ms-row tv-off${cap === k ? ' on' : ''}${cw[k] ? (cw[k]!.trip && cw[k]!.trip!.end <= Date.now() ? ' ready' : '') : ' locked'}" data-cap="${k}"><span class="tv-pic">${officer(k)}</span><span class="ms-txt"><b>${CAPTAINS[k].name}</b><small>${cw[k] ? `Oficial nível ${cw[k]!.lvl}` : 'Para contratar'}</small><small>${doing(k)}</small></span></button>`;
  const d = CAPTAINS[cap], m = cw[cap], trip = m?.trip, price = d.gold ? { gold: d.gold } : { pearls: d.pearls ?? 0 }, back = !!trip && trip.end <= Date.now();
  const exps = m && !trip ? EXPEDITION_KEYS.filter((e) => me.lvl >= EXPEDITIONS[e].level && m.lvl >= EXPEDITIONS[e].capLevel) : [];
  return `<div class="nv-strip tv-strip"><span title="Oficiais na sua conta">⚓ <b>${mine.length}/${CAPTAIN_KEYS.length}</b></span><span title="Em expedição">🧭 <b>${mine.filter((k) => cw[k]!.trip).length}</b></span></div>
    <div class="nv-cols tv-two"><section><h4>Na sua conta</h4><div class="ms-rows" data-keep="off">${mine.map(card).join('') || '<p class="nv-note">Nenhum oficial contratado ainda.</p>'}${rest.length ? `<h4>Para contratar</h4>${rest.map(card).join('')}` : ''}</div></section>
      <section><h4>Ficha do oficial</h4><div class="ms-scroll"><div class="tv-face">${officer(cap)}</div><h3 class="tv-name">${d.name}</h3><p class="ms-desc">${d.desc}</p>
        ${m ? `${row('Nível', `${m.lvl} / ${CREW.maxLevel}`)}${row('Experiência', m.lvl >= CREW.maxLevel ? 'nível máximo' : `${m.xp} / ${CREW.xpPerLevel}`)}${row('Recompensa a mais', `+${Math.round((m.lvl - 1) * CREW.perLevel * 100)}%`, 'Cresce a cada nível do oficial')}` : row('Requer nível', String(d.level))}
        <p class="nv-note">Oficiais viajam sozinhos, mesmo com você fora do jogo, e voltam com ouro, pérolas, moedas e peças.</p></div>
        ${!m ? btn('go wide', `data-crew="recruit"`, `Contratar<span>${priceHtml(price)}</span>`, me.lvl < d.level || !canPay(price), lackText(price))
          : trip ? (back ? btn('go wide', 'data-crew="collect"', 'Receber') : `<p class="ms-shut">${EXPEDITIONS[trip.exp].icon} <span>${EXPEDITIONS[trip.exp].name}</span>: <span>volta em ${left(trip.end)}</span></p>`)
          : `<select id="tvExp" aria-label="Expedição">${exps.map((e) => `<option value="${e}">${t(EXPEDITIONS[e].name)} (${tripHours(cap!, e)} h)</option>`).join('')}</select>${btn('go wide', 'data-crew="send"', 'Enviar em expedição')}`}</section></div>`;
}

export function renderTaverna(force = false) {
  const me = state.me, win = $('win-taverna');
  if (!me || win.hidden) return;
  const tab = win.dataset.tab, key = JSON.stringify([tab, me.ws.pets, me.ws.on, me.cw, me.ps, me.gear, me.sk, me.stock.marujo, me.stock.sabre, me.model, me.bp, me.lvl, me.combat > 0, me.gold, me.pearls, Math.floor(Date.now() / 30000)]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const body = $('tavernaBody'), top = body.querySelector('[data-keep]')?.scrollTop ?? 0, exp = (document.getElementById('tvExp') as HTMLSelectElement | null)?.value;
  if (!force && document.activeElement?.closest('#tavernaBody select')) { lastKey = ''; return; } // não fecha a lista aberta na cara do capitão
  body.innerHTML = `<div class="nv">${asideHtml()}<div class="nv-main">${tab === 'mascotes' ? petsHtml() : tab === 'oficiais' ? officersHtml() : crewHtml()}</div></div>`;
  const list = body.querySelector('[data-keep]'), sel = document.getElementById('tvExp') as HTMLSelectElement | null;
  if (list) list.scrollTop = top;
  if (sel && exp && [...sel.options].some((o) => o.value === exp)) sel.value = exp;
}
export function openTaverna() { pet = cap = null; renderTaverna(true); }

export function initTaverna() {
  const body = $('tavernaBody');
  body.addEventListener('change', (e) => {
    const el = e.target as HTMLSelectElement;
    if (el.id === 'tvPreset') { el.blur(); send({ type: 'preset', action: 'use', slot: Number(el.value) }); }
  });
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'), d = b?.dataset;
    if (!b || !d || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    if (d.step) step = Number(d.step);
    else if (d.in) return embark(d.in as Pirate, 1);
    else if (d.out) return embark(d.out as Pirate, -1);
    else if (d.crewall) { for (const id of ['marujo', 'sabre'] as const) send({ type: 'equip', action: 'crew', id, n: d.crewall === 'fill' ? null : 0 }); return; }
    else if (d.shelf) { showShelf(d.shelf); openWindow('loja'); return; }
    else if (d.pet) pet = d.pet as PetKey;
    else if (d.petuse) return send({ type: 'oficina', action: 'petUse', pet: d.petuse as PetKey });
    else if (d.petoff) return send({ type: 'oficina', action: 'petOff' });
    else if (d.petbuy) { const p = PETS[d.petbuy as PetKey]; if (payOk({ pearls: p.pearls }, t(p.name))) send({ type: 'oficina', action: 'petBuy', pet: d.petbuy as PetKey }); return; }
    else if (d.cap) cap = d.cap as CaptainKey;
    else if (d.crew && cap) {
      if (d.crew === 'send') { const exp = (document.getElementById('tvExp') as HTMLSelectElement | null)?.value as ExpeditionKey | undefined; if (exp) send({ type: 'crew', action: 'send', key: cap, exp }); return; }
      if (d.crew === 'recruit' && !payOk({ pearls: CAPTAINS[cap].pearls }, t(CAPTAINS[cap].name))) return;
      return send({ type: 'crew', action: d.crew as 'recruit' | 'collect', key: cap });
    } else return;
    renderTaverna(true);
  });
}
