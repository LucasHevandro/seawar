// Janela Castelos: os seis castelos do navio com três nichos cada, os módulos que cabem neles e a compra de níveis.
// O servidor decide tudo; aqui se mostra o que está em `state.me` e se pede a mudança.
import {
  CASTLE, CASTLES, CASTLE_KEYS, MODULES, MODULE_KEYS, bonusText, castleBonus, moduleCost, moduleWorks, newCastle, openSlots, presetsOf, slotLevel, slotOpenCost, slotUpCost,
  type BonusKey, type CastleKey, type ModuleKey, type Price,
} from '@seawar/shared';
import { canPay, lackText, payOk, priceHtml, walletHtml } from './carteira.ts';
import { cena } from './cenas.ts';
import { esc } from './dom.ts';
import { t } from './i18n.ts';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
/** nicho escolhido, e a caixa de compra aberta sobre a janela */
let pick: { k: CastleKey; i: number } = { k: 'proa', i: 0 };
let ask: { up: boolean; to: number } | null = null;
let lastKey = '';

const mine = () => state.me!.gear.castle ?? newCastle();
const buyBtn = (data: string, label: string, p: Price, off = false) => `<button class="shop-btn nv-btn go wide" ${data} ${off || !canPay(p) ? 'disabled' : ''} title="${lackText(p)}"><b>${label}</b><span>${priceHtml(p)}</span></button>`;

function askHtml() {
  if (!ask) return '';
  const c = mine(), lvl = slotLevel(c, pick.k, pick.i), name = `<p class="ca-where">${CASTLES[pick.k].name} · <span>Nicho ${pick.i + 1}</span></p>`;
  const box = (title: string, body: string) => `<div class="ca-veil"><div class="ca-dlg" role="dialog" aria-label="${title}"><h4>${title}</h4>${name}${body}<button class="shop-btn nv-btn wide" data-cano="1">Cancelar</button></div></div>`;
  if (!ask.up) return box('Abrir nicho', `<p class="nv-note">Cada nicho aberto deixa o próximo mais caro, em qualquer castelo.</p>${buyBtn('data-caopen="1"', 'Abrir', slotOpenCost(openSlots(c)))}`);
  const to = ask.to;
  return box('Melhorar nicho', `<p class="nv-note">O nível do nicho é o limite do módulo que está nele.</p><div class="ca-to"><button class="shop-btn" data-cato="${to - 1}" ${to - 1 <= lvl ? 'disabled' : ''} aria-label="Menos">−</button><b>${lvl} ➜ ${to}</b><button class="shop-btn" data-cato="${to + 1}" ${to >= CASTLE.max ? 'disabled' : ''} aria-label="Mais">+</button></div>${buyBtn(`data-caup="${to}"`, 'Melhorar', slotUpCost(lvl, to))}`);
}

export function renderCastelo(force = false) {
  const me = state.me;
  if (!me || $('win-castelo').hidden) return;
  const fight = me.combat > 0, key = JSON.stringify([me.gear.castle, me.gold, me.pearls, me.ps, me.lvl, fight]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const body = $('casteloBody');
  if (!force && document.activeElement?.closest('#casteloBody select')) { lastKey = ''; return; } // não fecha a lista aberta na cara do capitão
  const top = body.querySelector('.ca-mods')?.scrollTop ?? 0;
  const c = mine(), list = presetsOf(me.ps), on = me.ps.on ?? 0, { k, i } = pick, lvl = slotLevel(c, k, i), here = c.fit[k]?.[i] ?? null, sum = Object.entries(castleBonus(c)) as [BonusKey, number][];
  const slot = (ck: CastleKey, x: number) => {
    const l = slotLevel(c, ck, x), m = c.fit[ck]?.[x], w = moduleWorks(c, ck, x), sel = ck === k && x === i;
    return `<button class="ca-slot${sel ? ' on' : ''}${l ? '' : ' shut'}" data-caslot="${ck}:${x}" title="${l ? m ? `${MODULES[m].name}\n${bonusText(MODULES[m].stat, MODULES[m].per * w)}` : 'Nicho vazio' : 'Nicho fechado'}"><span>${l ? m ? MODULES[m].icon : '' : '🔒'}</span><i>${l}/${CASTLE.max}</i></button>`;
  };
  const mod = (m: ModuleKey) => {
    const d = MODULES[m], n = c.mods[m] ?? 0, worn = c.fit[k]?.includes(m), p = moduleCost(n);
    return `<div class="ca-mod${here === m ? ' on' : ''}"><span class="ca-ico">${d.icon}</span><span class="ca-txt"><b>${d.name}</b><small>${n ? bonusText(d.stat, d.per * n) : `${bonusText(d.stat, d.per)} <span>por nível</span>`}</small></span><i>${n}/${CASTLE.max}</i>
      <span class="ca-act">${n ? `<button class="shop-btn nv-btn" data-cafit="${here === m ? '' : m}" ${!lvl || fight ? 'disabled' : ''} title="${fight ? 'Só fora de combate' : lvl ? '' : 'Abra este nicho primeiro.'}">${here === m ? 'Tirar' : worn ? 'Trazer' : 'Pôr'}</button>` : ''}
      ${n >= CASTLE.max ? '<em>Nível máximo</em>' : `<button class="shop-btn nv-btn go" data-camod="${m}" ${canPay(p) ? '' : 'disabled'} title="${lackText(p)}"><b>${n ? 'Melhorar' : 'Comprar'}</b> ${priceHtml(p)}</button>`}</span></div>`;
  };
  body.innerHTML = me.lvl < CASTLE.level ? `<p class="ms-shut">🔒 <span>Os castelos abrem no nível ${CASTLE.level}.</span></p>` : `<div class="nv"><aside class="nv-pre"><h4>Predefinição</h4><select id="caPreset" aria-label="Predefinição" title="Cada predefinição guarda os módulos dela" ${fight ? 'disabled' : ''}>${list.map((p, x) => `<option value="${x}" ${x === on ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select>${cena('castelo')}</aside>
    <div class="nv-main"><div class="nv-strip tv-strip"><span title="Nichos abertos no navio">🏰 <b>${openSlots(c)}/${CASTLE_KEYS.length * CASTLE.slots}</b></span><span class="tl-wallet">${walletHtml()}</span></div>
    <div class="ca-cols"><section class="ca-list">${CASTLE_KEYS.map((ck) => `<div class="ca-row${ck === k ? ' on' : ''}"><div title="${CASTLES[ck].desc}"><b>${CASTLES[ck].name}</b></div><span class="ca-slots">${[0, 1, 2].map((x) => slot(ck, x)).join('')}</span></div>`).join('')}</section>
      <section><h4>${CASTLES[k].name}</h4><p class="nv-note">${CASTLES[k].desc}</p><div class="nv-bar"><span class="nv-note">Nicho ${i + 1}</span><button class="nv-all" data-cafill="1" title="Encher com os melhores módulos" ${fight || !(c.slots[k] ?? []).some(Boolean) ? 'disabled' : ''}>≫|</button></div>
        ${lvl ? lvl < CASTLE.max ? '<button class="shop-btn nv-btn wide" data-caask="up">Melhorar nicho</button>' : '' : '<button class="shop-btn nv-btn wide" data-caask="open">Abrir nicho</button>'}
        <div class="ca-mods">${MODULE_KEYS.filter((m) => MODULES[m].castle === k).map(mod).join('')}
        <h5>Bônus somados</h5><p class="ca-sum">${sum.length ? sum.map(([s, v]) => `<span>${bonusText(s, v)}</span>`).join('') : 'Nenhum módulo em uso.'}</p></div></section></div>
    <p class="nv-tip">${fight ? 'Em combate não dá para trocar módulos.' : 'Os castelos valem em todos os seus navios.'}</p></div></div>${askHtml()}`;
  const mods = body.querySelector('.ca-mods');
  if (mods) mods.scrollTop = top;
}

export function initCastelo() {
  const body = $('casteloBody');
  body.addEventListener('change', (e) => { const s = e.target as HTMLSelectElement; if (s.id === 'caPreset') { s.blur(); send({ type: 'preset', action: 'use', slot: Number(s.value) }); } });
  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement, b = el.closest<HTMLButtonElement>('button');
    if (el.classList.contains('ca-veil')) { ask = null; return renderCastelo(true); }
    if (!b || b.disabled) return;
    const d = b.dataset, c = mine(), { k, i } = pick, lvl = slotLevel(c, k, i);
    if (d.caslot) { const [ck, x] = d.caslot.split(':'); pick = { k: ck as CastleKey, i: Number(x) }; ask = slotLevel(c, pick.k, pick.i) ? null : { up: false, to: 1 }; }
    else if (d.caask) ask = d.caask === 'up' ? { up: true, to: lvl + 1 } : { up: false, to: 1 };
    else if (d.cato) ask = { up: true, to: Number(d.cato) };
    else if (d.cano) ask = null;
    else if (d.caopen) { ask = null; if (payOk(slotOpenCost(openSlots(c)), t('Abrir nicho'))) send({ type: 'castle', action: 'open', castle: k, slot: i }); }
    else if (d.caup) { ask = null; const to = Number(d.caup); if (payOk(slotUpCost(lvl, to), t('Melhorar nicho'))) send({ type: 'castle', action: 'up', castle: k, slot: i, to }); }
    else if (d.camod) return send({ type: 'castle', action: 'mod', mod: d.camod as ModuleKey });
    else if (d.cafit !== undefined) return send({ type: 'castle', action: 'fit', castle: k, slot: i, mod: (d.cafit || null) as ModuleKey | null });
    else if (d.cafill) return send({ type: 'castle', action: 'fill', castle: k });
    else return;
    renderCastelo(true);
  });
}
/** Ao abrir a janela. */
export function openCastelo() { ask = null; renderCastelo(true); }
