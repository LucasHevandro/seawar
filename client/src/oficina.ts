// Janela Oficina: conveses do navio (encaixes e peças), gemas (navio e mascote, fusão) e mascotes.
// O servidor confere tudo (ouro, cristais, pérolas); aqui só mostramos e pedimos.
import {
  DECK, DECKS, DECK_KEYS, GEM, GEMS, GEM_KEYS, PETS, PET_KEYS, PIECES, bonusText, gemName, parseGem, pieceEffective,
  pieceUpCost, piecesOf, slotUpCost,
  DESIGNS, DESIGN_KEYS, type DesignKey,
  type DeckKey, type GemId, type GemKey, type PetKey, type PieceKey, type Workshop,
} from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';
import { pearlOk } from './settings.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const coin = (n: number) => `<span class="coin"></span> ${fmt(n)}`;
const pearl = (n: number) => `<span class="pearl"></span> ${fmt(n)}`;
const crystal = (n: number) => `<span class="crystal"></span> ${fmt(n)}`;
const gemDot = (id: GemId) => { const g = parseGem(id)!; return `<span class="gem" style="background:${GEMS[g.k].color}"><i>${g.lvl}</i></span>`; };
const gemText = (id: GemId) => { const g = parseGem(id)!; return bonusText(GEMS[g.k].stat, GEMS[g.k].per * GEM.mul[g.lvl]!); };

type Tab = 'conveses' | 'gemas' | 'mascotes' | 'designs';
let tab: Tab = 'conveses';
let lastKey = '';

export function renderOficina(force = false) {
  const me = state.me;
  if (!me || $('win-oficina').hidden) return;
  const key = JSON.stringify([tab, me.ws, me.gold, me.pearls, me.cr, me.lvl, me.dsn]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const tabs: [Tab, string][] = [['conveses', 'Conveses'], ['gemas', 'Gemas'], ['mascotes', 'Mascotes'], ['designs', 'Designs']];
  $('oficinaBody').innerHTML = `<div class="cl-tabs">${tabs.map(([k, n]) => `<button data-otab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="of-wallet">${coin(me.gold)} · ${pearl(me.pearls)} · ${crystal(me.cr)}</div>
    ${tab === 'conveses' ? decksHtml(me.ws) : tab === 'gemas' ? gemsHtml(me.ws) : tab === 'designs' ? designsHtml() : petsHtml(me.ws)}`;
}

function decksHtml(w: Workshop) {
  const me = state.me!;
  return `<p class="shop-note">Cada convés tem ${DECK.slots} encaixes. Abra e suba o encaixe (até o nível ${DECK.max}), compre as peças daquele convés e encaixe. A peça rende pelo menor nível entre ela e o encaixe. Vale para todos os seus navios.</p>
  ${DECK_KEYS.map((d: DeckKey) => {
    const slots = w.slots[d].map((lvl, i) => {
      const c = slotUpCost(lvl), k = w.fit[d][i], eff = pieceEffective(w, d, i);
      const opts = piecesOf(d).filter((p) => w.pieces[p]).map((p) => `<option value="${p}" ${p === k ? 'selected' : ''}>${PIECES[p].name} (${w.pieces[p]})</option>`).join('');
      return `<div class="of-slot${lvl ? '' : ' closed'}"><b>Encaixe ${i + 1}</b> <small>${lvl ? `nível ${lvl}` : 'fechado'}</small>
        ${lvl ? `<select data-fit="${d}" data-slot="${i}"><option value="">— vazio —</option>${opts}</select>
          ${k ? `<small>${bonusText(PIECES[k].stat, PIECES[k].per * eff)}${eff < (w.pieces[k] ?? 0) ? ' (limitada pelo encaixe)' : ''}</small>` : ''}` : ''}
        ${c ? `<button class="shop-btn" data-slotup="${d}" data-slot="${i}" ${me.lvl >= c.level && me.gold >= c.gold && me.cr >= c.crystals ? '' : 'disabled'} title="${me.lvl < c.level ? `Pede nível ${c.level}` : ''}">${lvl ? 'Subir' : 'Abrir'}<span>${coin(c.gold)}${c.crystals ? ` ${crystal(c.crystals)}` : ''}</span></button>${me.lvl < c.level ? `<small class="cl-need">nível ${c.level}</small>` : ''}` : '<small>máximo</small>'}</div>`;
    }).join('');
    const pieces = piecesOf(d).map((p: PieceKey) => {
      const l = w.pieces[p] ?? 0, c = pieceUpCost(l);
      const btn = !l ? `<button class="shop-btn" data-piecebuy="${p}" ${me.gold >= DECK.pieceGold ? '' : 'disabled'}>Comprar<span>${coin(DECK.pieceGold)}</span></button>`
        : c ? `<button class="shop-btn" data-pieceup="${p}" ${me.gold >= c.gold && me.cr >= c.crystals ? '' : 'disabled'}>Nível ${l + 1}<span>${coin(c.gold)} ${crystal(c.crystals)}</span></button>` : '<small>máximo</small>';
      return `<div class="of-piece"><b>${PIECES[p].name}</b> <small>${bonusText(PIECES[p].stat, PIECES[p].per)} por nível${l ? ` · nível ${l}` : ''}</small>${btn}</div>`;
    }).join('');
    return `<div class="cl-fort"><b>${DECKS[d].icon} ${DECKS[d].name}</b> <small>${DECKS[d].desc}</small><div class="of-slots">${slots}</div><div class="of-pieces">${pieces}</div></div>`;
  }).join('')}`;
}

function gemsHtml(w: Workshop) {
  const me = state.me!;
  const slot = (where: 'ship' | 'pet', id: GemId | null, i: number) => `<div class="of-gem">${id ? `${gemDot(id)} <b>${gemName(id)}</b><small>${gemText(id)}</small>
    <button class="shop-btn" data-gemunfit="${where}" data-slot="${i}" >Tirar</button>` : '<small>vazio</small>'}</div>`;
  const free = (arr: (GemId | null)[]) => arr.findIndex((x) => !x);
  const bag = (Object.entries(w.bag) as [GemId, number][]).filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b)).map(([id, n]) => {
    const g = parseGem(id)!, shut = g.lvl >= GEM.highLevel && me.lvl < GEM.highPlayer, fuse = g.lvl < GEM.maxLevel && n >= GEM.fuse && !shut;
    return `<div class="shop-row"><div class="shop-ico">${gemDot(id)}</div><div class="shop-info"><b>${gemName(id)} ×${n}</b><small>${gemText(id)}</small></div>
      <div class="shop-buy">
        <button class="shop-btn" data-gemfit="ship" data-id="${id}" ${free(w.ship) >= 0 ? '' : 'disabled'}>No navio</button>
        <button class="shop-btn" data-gemfit="pet" data-id="${id}" ${free(w.pet) >= 0 ? '' : 'disabled'}>No mascote</button>
        <button class="shop-btn" data-gemfuse="${id}" ${fuse && me.gold >= GEM.fuseGold(g.lvl) ? '' : 'disabled'} title="${shut ? `Pede capitão nível ${GEM.highPlayer}` : `${GEM.fuse} viram 1 do nível ${g.lvl + 1}`}">Fundir<span>${coin(GEM.fuseGold(g.lvl))}</span></button>
      </div></div>`;
  }).join('');
  return `<p class="shop-note">Gemas caem de criaturas e piratas (às vezes), de chefões, almirantes e baús dos mapas bônus. ${GEM.fuse} gemas iguais se fundem numa do nível seguinte (até ${GEM.maxLevel}; acima do ${GEM.highLevel}, só a partir do nível ${GEM.highPlayer} de capitão). As do mascote só valem com ele a bordo.</p>
    <h4>No design em uso (${me.dsn.on ? DESIGNS[me.dsn.on].name : 'Original'})</h4><div class="of-gems">${w.ship.map((id, i) => slot('ship', id, i)).join('')}</div>
    <h4>No mascote${w.on ? ` (${PETS[w.on].icon} ${PETS[w.on].name})` : ' (nenhum a bordo)'}</h4><div class="of-gems">${w.pet.map((id, i) => slot('pet', id, i)).join('')}</div>
    <h4>Guardadas</h4>${bag || '<p class="shop-note">Nenhuma gema guardada.</p>'}
    <h4>Joalheiro</h4><div class="of-buy">${GEM_KEYS.map((k: GemKey) => `<button class="shop-btn" data-gembuy="${k}" ${me.pearls >= GEM.pearls ? '' : 'disabled'} title="${bonusText(GEMS[k].stat, GEMS[k].per)}">${gemDot(`${k}:1`)} ${GEMS[k].name}<span>${pearl(GEM.pearls)}</span></button>`).join('')}</div>`;
}

function designsHtml() {
  const me = state.me!, dsn = me.dsn ?? { owned: [], on: null };
  return `<p class="shop-note">Designs mudam o visual do navio (todos os modelos), e cada um guarda as próprias gemas. Saem de chefes, baús de mapas bônus e lojas de moeda. Trocar, só fora de combate.</p>
  <div class="shop-row${dsn.on ? '' : ' done'}"><div class="shop-ico"><span class="shop-emoji">⛵</span></div><div class="shop-info"><b>Original</b><small>As cores do seu navio, sem design.</small></div>
    <div class="shop-buy"><button class="shop-btn${dsn.on ? '' : ' on'}" data-design="">${dsn.on ? 'Usar' : 'Em uso'}</button></div></div>
  ${DESIGN_KEYS.map((k: DesignKey) => {
    const d = DESIGNS[k], has = dsn.owned.includes(k), on = dsn.on === k;
    return `<div class="shop-row${on ? ' done' : ''}${has ? '' : ' locked'}"><div class="shop-ico"><span class="design-swatch" style="--dz:${d.tint};--dg:${d.glow}"></span></div>
      <div class="shop-info"><b>${d.name}</b><small>${d.desc}</small><small class="have">${has ? 'Na coleção' : `Vem de: ${d.from}`}</small></div>
      <div class="shop-buy">${has ? `<button class="shop-btn${on ? ' on' : ''}" data-design="${k}">${on ? 'Em uso' : 'Usar'}</button>` : '<small class="cl-need">não tem</small>'}</div></div>`;
  }).join('')}`;
}

function petsHtml(w: Workshop) {
  const me = state.me!;
  return `<p class="shop-note">Um mascote a bordo dá o bônus dele e libera os ${GEM.petSlots} encaixes de gema do mascote. Trocar de mascote vale em qualquer lugar; comprar, na loja da oficina.</p>
  ${PET_KEYS.map((k: PetKey) => {
    const d = PETS[k], has = w.pets.includes(k), on = w.on === k;
    const bonus = Object.entries(d.bonus).map(([s, v]) => bonusText(s as never, v as number)).join(', ');
    const btn = !has ? `<button class="shop-btn" data-petbuy="${k}" ${me.lvl >= d.level && me.pearls >= d.pearls ? '' : 'disabled'}>Comprar<span>${pearl(d.pearls)}</span></button>${me.lvl < d.level ? `<small class="cl-need">nível ${d.level}</small>` : ''}`
      : on ? `<button class="shop-btn on" data-petoff="1">A bordo · desembarcar</button>` : `<button class="shop-btn" data-petuse="${k}">Levar a bordo</button>`;
    return `<div class="shop-row${on ? ' done' : ''}"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name}</b><small>${d.desc} ${bonus}.</small></div><div class="shop-buy">${btn}</div></div>`;
  }).join('')}`;
}

export function initOficina() {
  const body = $('oficinaBody');
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    const d = b.dataset, slot = Number(d.slot);
    if (d.otab) { tab = d.otab as Tab; renderOficina(true); return; }
    if (d.design != null) { send({ type: 'design', key: (d.design || null) as DesignKey | null }); return; }
    if (d.slotup) send({ type: 'oficina', action: 'slotUp', deck: d.slotup as DeckKey, slot });
    else if (d.piecebuy) send({ type: 'oficina', action: 'pieceBuy', piece: d.piecebuy as PieceKey });
    else if (d.pieceup) send({ type: 'oficina', action: 'pieceUp', piece: d.pieceup as PieceKey });
    else if (d.gembuy) { if (pearlOk(GEM.pearls, `uma gema (${GEMS[d.gembuy as GemKey].name})`)) send({ type: 'oficina', action: 'gemBuy', gem: d.gembuy as GemKey }); }
    else if (d.gemfuse) send({ type: 'oficina', action: 'gemFuse', id: d.gemfuse as GemId });
    else if (d.gemunfit) send({ type: 'oficina', action: 'gemUnfit', where: d.gemunfit as 'ship' | 'pet', slot });
    else if (d.gemfit) {
      const where = d.gemfit as 'ship' | 'pet', arr = state.me!.ws[where], i = arr.findIndex((x) => !x);
      if (i >= 0) send({ type: 'oficina', action: 'gemFit', where, slot: i, id: d.id as GemId });
    }
    else if (d.petbuy) { if (pearlOk(PETS[d.petbuy as PetKey].pearls, PETS[d.petbuy as PetKey].name)) send({ type: 'oficina', action: 'petBuy', pet: d.petbuy as PetKey }); }
    else if (d.petuse) send({ type: 'oficina', action: 'petUse', pet: d.petuse as PetKey });
    else if (d.petoff) send({ type: 'oficina', action: 'petOff' });
  });
  body.addEventListener('change', (e) => {
    const s = e.target as HTMLSelectElement;
    if (!s.dataset.fit) return;
    const deck = s.dataset.fit as DeckKey, slot = Number(s.dataset.slot);
    if (s.value) send({ type: 'oficina', action: 'pieceFit', deck, slot, piece: s.value as PieceKey });
    else send({ type: 'oficina', action: 'pieceUnfit', deck, slot });
  });
}
