// Janela Oficina: conveses do navio (encaixes e peças), gemas (encaixes por tipo e fusão) e mascotes.
// O servidor confere tudo (ouro, cristais, pérolas); aqui só mostramos e pedimos.
import {
  DECK, DECKS, DECK_KEYS, GEM, GEMS, GEM_KEYS, GEM_SLOTS, gemFreeSlot, gemFusePrice, gemStat, mulPrice, PETS, PET_KEYS, PIECES, bonusText, gemName, parseGem, pieceEffective,
  pieceUpCost, piecesOf, slotUpCost,
  DESIGNS, DESIGN_KEYS, type DesignKey,
  type DeckKey, type GemId, type GemKey, type PetKey, type PieceKey, type Workshop,
} from '@seawar/shared';
import { canPay, lackText, payOk, priceHtml } from './carteira.ts';
import { send } from './net.ts';
import { state } from './state.ts';
import { pearlOk } from './settings.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const coin = (n: number) => `<span class="coin"></span> ${fmt(n)}`;
const pearl = (n: number) => `<span class="pearl"></span> ${fmt(n)}`;
const crystal = (n: number) => `<span class="crystal"></span> ${fmt(n)}`;
const gemDot = (id: GemId) => { const g = parseGem(id)!; return `<span class="gem" style="background:${GEMS[g.k].color}"><i>${g.lvl}</i></span>`; };
const gemText = (id: GemId) => { const b = gemStat(id); return bonusText(b.stat, b.v); };

type Tab = 'conveses' | 'gemas' | 'mascotes' | 'designs';
let tab: Tab = 'conveses';
let lastKey = '';

export function renderOficina(force = false) {
  const me = state.me;
  if (!me || $('win-oficina').hidden) return;
  const key = JSON.stringify([tab, me.ws, me.gold, me.pearls, me.cr, me.lvl, me.dsn, me.co.dobrao]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const tabs: [Tab, string][] = [['conveses', 'Conveses'], ['gemas', 'Gemas'], ['mascotes', 'Mascotes'], ['designs', 'Designs']];
  $('oficinaBody').innerHTML = `<div class="cl-tabs">${tabs.map(([k, n]) => `<button data-otab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="of-wallet">${coin(me.gold)} · ${pearl(me.pearls)} · ${me.co.dobrao ? `${priceHtml({ dobrao: me.co.dobrao })} · ` : ''}${crystal(me.cr)}</div>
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
  const slots = GEM.slots.map((type, i) => { const id = w.ship[i]; return `<div class="of-gem"><em>${GEM_SLOTS[type]}</em>${id ? `${gemDot(id)} <b>${gemName(id)}</b><small>${gemText(id)}</small>
    <button class="shop-btn" data-gemunfit="1" data-slot="${i}">Tirar</button>` : '<small>vazio</small>'}</div>`; }).join('');
  const bag = gemList(w).map(([id, n]) => {
    const g = parseGem(id)!, shut = g.lvl >= GEM.highLevel && me.lvl < GEM.highPlayer, top = g.lvl >= GEM.maxLevel, price = gemFusePrice(g.lvl), can = fuseCount(id), type = GEM_SLOTS[GEMS[g.k].slot];
    const why = shut ? `Pede capitão nível ${GEM.highPlayer}` : n < GEM.fuse ? `Fundir pede ${GEM.fuse} gemas iguais guardadas.` : lackText(price) || `${GEM.fuse} viram 1 do nível ${g.lvl + 1}`;
    return `<div class="shop-row"><div class="shop-ico">${gemDot(id)}</div><div class="shop-info"><b>${gemName(id)} ×${n}</b><small>${gemText(id)}</small> <small>${type}</small></div>
      <div class="shop-buy">
        <button class="shop-btn" data-gemfit="${id}" ${gemFreeSlot(w.ship, id) >= 0 ? '' : 'disabled title="Sem encaixe livre desse tipo"'}>Encaixar</button>
        ${top ? '<small>máximo</small>' : `<button class="shop-btn" data-gemfuse="${id}" data-n="1" ${can ? '' : 'disabled'} title="${why}">Fundir<span>${priceHtml(price)}</span></button>
        ${can > 1 ? `<button class="shop-btn" data-gemfuse="${id}" data-n="${can}" title="Funde todas as que o seu dinheiro alcança">Fundir ${can}×<span>${priceHtml(mulPrice(price, can))}</span></button>` : ''}`}
      </div></div>`;
  }).join('');
  return `<p class="shop-note">Cada design tem cinco encaixes: dois de ataque, dois de defesa e um especial. Gemas caem de criaturas e piratas (às vezes), de chefões, almirantes e baús dos mapas bônus. ${GEM.fuse} gemas iguais se fundem numa do nível seguinte, até o ${GEM.maxLevel}; acima do ${GEM.highLevel}, só a partir do nível ${GEM.highPlayer} de capitão. A fusão custa ouro até o nível 4, pérolas do 5 ao 7 e dobrões do 8 ao 10.</p>
    <h4>No design em uso (${me.dsn.on ? DESIGNS[me.dsn.on].name : 'Original'})</h4><div class="of-gems">${slots}</div>
    <h4>Guardadas</h4>${bag || '<p class="shop-note">Nenhuma gema guardada.</p>'}
    <h4>Joalheiro</h4><div class="of-buy">${GEM_KEYS.map((k: GemKey) => `<div>${gemDot(`${k}:1`)}<span>${GEMS[k].name}<small>${gemText(`${k}:1`)}</small></span>${GEM.packs.map((n) => `<button class="shop-btn" data-gembuy="${k}" data-n="${n}" ${canPay({ pearls: GEM.pearls * n }) ? '' : 'disabled'}>+${n}<span>${pearl(GEM.pearls * n)}</span></button>`).join('')}</div>`).join('')}</div>`;
}
/** Gemas guardadas, por tipo e das mais fortes às mais fracas. */
const gemList = (w: Workshop) => (Object.entries(w.bag) as [GemId, number][]).filter(([, n]) => n > 0).sort(([a], [b]) => { const x = parseGem(a)!, y = parseGem(b)!; return GEM_KEYS.indexOf(x.k) - GEM_KEYS.indexOf(y.k) || y.lvl - x.lvl; });
/** Quantas fusões desta gema dá para pagar agora. */
function fuseCount(id: GemId) {
  const me = state.me!, g = parseGem(id)!, next = `${g.k}:${g.lvl + 1}` as GemId;
  if (g.lvl >= GEM.maxLevel || (g.lvl >= GEM.highLevel && me.lvl < GEM.highPlayer)) return 0;
  let n = Math.min(Math.floor((me.ws.bag[id] ?? 0) / GEM.fuse), GEM.maxBag - (me.ws.bag[next] ?? 0));
  while (n > 0 && !canPay(mulPrice(gemFusePrice(g.lvl), n))) n--;
  return n;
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
  return `<p class="shop-note">Um mascote a bordo dá o bônus dele. Trocar de mascote vale em qualquer lugar; comprar, na loja da oficina.</p>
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
    else if (d.gembuy) { const n = Number(d.n), k = d.gembuy as GemKey; if (pearlOk(GEM.pearls * n, `${n}× ${GEMS[k].name}`)) send({ type: 'oficina', action: 'gemBuy', gem: k, n }); }
    else if (d.gemfuse) { const id = d.gemfuse as GemId, n = Number(d.n); if (payOk(mulPrice(gemFusePrice(parseGem(id)!.lvl), n), `Fundir ${gemName(id)}`)) send({ type: 'oficina', action: 'gemFuse', id, n }); }
    else if (d.gemunfit) send({ type: 'oficina', action: 'gemUnfit', slot });
    else if (d.gemfit) {
      const id = d.gemfit as GemId, i = gemFreeSlot(state.me!.ws.ship, id);
      if (i >= 0) send({ type: 'oficina', action: 'gemFit', slot: i, id });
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
