// Janela da loja: suprimentos (munição especial, kits), canhões, extensões e estaleiro.
// O servidor confere tudo (ouro, limites); aqui só mostramos e enviamos o pedido.
import { bonusOf, bonusText, priceWith, type BonusKey,
  RIGS, RIG_KEYS, RIG_MAX_LEVEL, RIG_SLOTS, RIG_SLOT_KEYS, rigNext, rigStats, type RigKey,
  EXTENSIONS, EXT_KEYS, EXT_MAX_LEVEL, extId, extPrice, extStats, extUpPrice, meltable, mulPrice, type ExtKey,
  BONUS, COINS, COIN_KEYS, MAPS, REGION_SHOP, REGION_OFFER_KEYS, type CoinKey, type RegionOfferKey } from '@seawar/shared';
import { pearl } from './progress.ts';
import { canPay, discounted, lackText, payOk, priceHtml, walletHtml } from './carteira.ts';
import { t } from './i18n.ts';
import { extraBonus } from './career.ts';
import {
  CANNONS, CANNON_KEYS, CANNON_MAX_LEVEL, cannonAt, cannonUpCost, cannonUpLevel, cannonSlots, countCannons, type CannonKey, SEASONS,
  MAX_PACKS_PER_BUY, SHIP_KEYS, SHIP_MODELS, SHOP_ITEMS,
  type ShipModelKey, type ShopItem, type StockKey,
} from '@seawar/shared';
import { send } from './net.ts';
import { harpoonIcon } from './itens.ts';
import { leagueState } from './league.ts';
import { brief } from './hud.ts';
import { state } from './state.ts';
import { pearlOk } from './settings.ts';
import { applySearch, attachSearch } from './search.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ITEM_ICON: Record<StockKey, string> = {
  ferro: '<span class="ball ball-iron"></span>',
  corrente: '<span class="ball ball-chain"></span>',
  brasa: '<span class="ball ball-fire"></span>',
  peconha: '<span class="ball ball-poison"></span>',
  sangria: '<span class="ball ball-blood"></span>',
  presa: '<span class="ball ball-fang"></span>',
  geada: '<span class="ball ball-frost"></span>',
  cinza: '<span class="ball ball-ash"></span>',
  centelha: '<span class="ball ball-spark"></span>',
  lastro: '<span class="ball ball-stone"></span>',
  amuleto: '<span class="shop-emoji">🔷</span>',
  fumaca: '<span class="shop-emoji">💨</span>',
  sino: '<span class="shop-emoji">🔔</span>',
  gelo: '<span class="shop-emoji">❄️</span>',
  polvora: '<span class="shop-emoji">⚫</span>',
  placa: '<span class="shop-emoji">🔩</span>',
  marujo: '<span class="shop-emoji">👥</span>',
  sabre: '<span class="shop-emoji">🗡️</span>',
  remendo: '<span class="shop-emoji">🪛</span>',
  kit: '<span class="shop-emoji">🧰</span>',
  mina: '<span class="shop-emoji">💣</span>',
  foguete: '<span class="shop-emoji">🚀</span>',
  escudo: '<span class="shop-emoji">🛡️</span>',
  bilhete: '<span class="shop-emoji">🎫</span>',
  medalhao: '<span class="shop-emoji">🏅</span>',
  arpao: harpoonIcon('arpao'), arpao_longo: harpoonIcon('arpao_longo'), arpao_farpado: harpoonIcon('arpao_farpado'), arpao_obsidiana: harpoonIcon('arpao_obsidiana'),
};
const BULK = 5;
/** munição sai aos milhares por luta: ganha um pacote maior */
const packsOf = (it: ShopItem) => it.pack >= 1000 ? [1, BULK, MAX_PACKS_PER_BUY] : [1, BULK];
/** tamanho das miniaturas do estaleiro em relação ao sprite */
const ICON_SCALE = 0.4;

const coin = (n: number) => `<span class="coin"></span> ${n.toLocaleString('pt-BR')}`;
const GROUP_TITLE: Record<ShopItem['group'], string> = { municao: 'Munição', elite: 'Munição de elite', combate: 'Itens de combate', tripulacao: 'Tripulação de abordagem', outros: 'Expedições' };
const cost = (it: ShopItem, packs: number) => it.dobrao ? priceHtml({ dobrao: it.price * packs }) : it.pearls ? pearl(it.price * packs) : coin(it.price * packs);
/** nível da extensão mostrado em cada linha da loja */
const extLvl: Record<ExtKey, number> = { vigas: 1, reliquia: 1, velame: 1, lanternas: 1, arpoador: 1 };
const bonusList = (b: object) => (Object.entries(b) as [BonusKey, number][]).map(([k, v]) => bonusText(k, v)).join(', ');
/** Preço com o desconto do talento Amigo do estaleiro (mesma conta do servidor). */
const myBonus = () => { const me = state.me!; return bonusOf(me.sk, me.model, me.gear, extraBonus()); };
const disc = (n: number) => (state.me ? priceWith(n, myBonus()) : n);
export const regionCoin = (k: CoinKey, n: number) => `<span class="obsidian coin-${k}" title="${COINS[k].name[1]}"></span> ${n}`;
/** Moeda do mercado regional do mar onde estou (null = este mar não tem). */
const hereCoin = () => MAPS[state.mapKey].coin ?? null;

/** Categorias da loja (coluna da esquerda); a busca procura em todas. */
type ShopCat = 'suprimentos' | 'navios' | 'canhoes' | 'pecas' | 'aparelho' | 'especiais';
const CATS: [ShopCat, string, string][] = [
  ['suprimentos', '📦', 'Suprimentos'], ['navios', '⛵', 'Navios'], ['canhoes', '💥', 'Canhões'], ['pecas', '🔩', 'Extensões'], ['aparelho', '🪂', 'Proa, velas e núcleo'], ['especiais', '💎', 'Moedas especiais'],
];
let shopCat: ShopCat = 'suprimentos';
function showCat(query = '') {
  const body = $('shopBody');
  body.querySelectorAll<HTMLElement>('[data-scat]').forEach((s) => { s.hidden = !query && s.dataset.scat !== shopCat; });
  body.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => b.classList.toggle('on', !query && b.dataset.cat === shopCat));
  trim(!!query);
}

/** Mostra tudo, até o que só abre daqui a muitos níveis? */
let seeAll = false;
/** Nível para usar cada item de suprimento (os outros servem desde o começo). */
const ITEM_LEVEL: Partial<Record<StockKey, number>> = { bilhete: BONUS.minLevel, medalhao: MAPS.motim.minLevel };
/** Deixa à vista o que já dá para usar e, de cada seção, só a próxima coisa a abrir. A busca procura em tudo. */
function trim(searching: boolean) {
  const me = state.me, body = $('shopBody');
  if (!me) return;
  const later = <K extends string>(attr: string, keys: readonly K[], level: (k: K) => number, mine: (k: K) => boolean) => {
    const shut = keys.filter((k) => level(k) > me.lvl && !mine(k)).sort((a, b) => level(a) - level(b));
    shut.forEach((k, i) => body.querySelector(`[data-${attr}="${k}"]`)?.classList.toggle('later', i > 0 && !seeAll && !searching));
    for (const k of keys) if (!shut.includes(k)) body.querySelector(`[data-${attr}="${k}"]`)?.classList.remove('later');
  };
  later('stock', SHOP_ITEMS.map((i) => i.key), (k) => ITEM_LEVEL[k] ?? 1, (k) => me.stock[k] > 0);
  later('ship', SHIP_KEYS, (k) => SHIP_MODELS[k].level, (k) => me.fleet.includes(k));
  later('gun', CANNON_KEYS, (k) => CANNONS[k].level, (k) => !!me.gear.cn.own[k]);
  later('ext', EXT_KEYS, (k) => EXTENSIONS[k].level, () => false);
  for (const slot of RIG_SLOT_KEYS) later('rig', RIG_KEYS.filter((k) => RIGS[k].slot === slot), (k) => rigNext(0)!.level, (k) => !!me.gear.rig.own[k]);
  const all = body.querySelector<HTMLElement>('.see-all');
  if (all && all.textContent !== (seeAll ? 'Só o que uso' : 'Ver tudo')) all.textContent = seeAll ? 'Só o que uso' : 'Ver tudo';
}

/** Monta a janela (uma vez por abertura). Os valores mudam em updateShop(). */
export function renderShop() {
  const body = $('shopBody');
  attachSearch(body, 'Buscar na loja…', showCat);
  body.innerHTML = `
    <div id="shopStatus" class="shop-status ok"></div>
    <div class="shop-cols"><nav class="shop-cats">${CATS.map(([k, ic, n]) => `<button data-cat="${k}"><span>${ic}</span>${n}</button>`).join('')}<button class="see-all" title="A loja mostra o que você já pode usar e a próxima coisa a abrir"></button></nav><div class="shop-list">
    <section data-scat="especiais">
    <p class="shop-note" id="noRegion">Este mar não tem mercado de moeda regional.</p>
    <div id="regionShop">
      ${COIN_KEYS.filter((c) => !COINS[c].main).map((c) => `<div class="region-block" data-coin="${c}">
      <h4>${COINS[c].shop ? COINS[c].shop : `Mercado ${MAPS[COINS[c].sea].name.replace(/^Mar /, '')}`}</h4>
      <p class="shop-note">${COINS[c].desc}</p>
      ${REGION_OFFER_KEYS.filter((k) => REGION_SHOP[k].coin === c).map((k) => { const o = REGION_SHOP[k]; return `
        <div class="shop-row" data-region="${k}">
          <div class="shop-ico"><span class="shop-emoji">${o.give.pearls ? '⚪' : o.give.pieces ? '🗺️' : o.give.stock?.medalhao ? '🏅' : o.give.stock?.peconha ? '🧪' : o.give.stock?.presa ? '🦷' : o.give.stock?.kit ? '🧰' : '🛡️'}</span></div>
          <div class="shop-info"><b>${o.name}</b><small>${o.desc}</small></div>
          <div class="shop-buy"><button class="shop-btn" data-regionbuy="${k}">Trocar<span>${regionCoin(o.coin, o.price)}</span></button></div>
        </div>`; }).join('')}</div>`).join('')}
    </div></section>
    <section data-scat="suprimentos">
    ${SHOP_ITEMS.map((it, i) => `${it.group !== SHOP_ITEMS[i - 1]?.group ? `<h4>${GROUP_TITLE[it.group]}</h4>${it.group === 'elite' ? '<p class="shop-note">Munição de elite: compre com pérolas (cinza viva e obsidiana, com dobrões). Escolha em Munição ou em Arpão, na barra de baixo.</p>' : it.group === 'tripulacao' ? `<p class="shop-note">Valor de abordagem: força do nível + marujos (até o limite do navio) + sabres. <span data-bp></span></p>` : ''}` : ''}
      <div class="shop-row" data-stock="${it.key}">
        <div class="shop-ico">${ITEM_ICON[it.key]}</div>
        <div class="shop-info"><b>${it.name}</b><small>${it.desc}</small><small class="have">No porão: <b data-have></b></small></div>
        <div class="shop-buy">
          ${packsOf(it).map((n) => `<button class="shop-btn" data-buy="${n}">+${it.pack * n}<span>${cost(it, n)}</span></button>`).join('')}
        </div>
      </div>`).join('')}
    </section>
    <section data-scat="navios">
    <h4>Navios</h4>
    <p class="shop-note">Trocar de navio, só fora de combate.</p>
    ${SHIP_KEYS.map((k) => { const d = SHIP_MODELS[k]; return `
      <div class="shop-row ship-row" data-ship="${k}">
        <div class="shop-ico ship-ico"><img src="/assets/${k}_icon.webp" alt="${d.name}"></div>
        <div class="shop-info"><b>${d.name}</b><small>${d.desc}</small>
          <div class="ship-stats">
            <span title="Casco">🛡️ ${brief(d.hp)}</span>
            <span title="Couraça">🔷 ${brief(d.ward)}</span>
            <span title="Velocidade">⛵ ${d.speed}</span>
            <span title="Slots de canhão">💥 ${d.cannons}</span>
          </div></div>
        <div class="shop-buy"><button class="shop-btn ship" data-shipbtn="${k}"></button></div>
      </div>`; }).join('')}
    </section>
    <section data-scat="canhoes">
    <h4>Canhões</h4>
    <p class="shop-note">Cada canhão ocupa um slot, e todos disparam juntos. A melhoria vale para todas as peças iguais, de uma vez, e pede sucata: ela vem dos navios piratas e do desmanche de canhões guardados. <span id="gunRoom"></span></p>
    ${CANNON_KEYS.map((k) => { const w = CANNONS[k]; return `
      <div class="shop-row wpn-row" data-gun="${k}">
        <div class="shop-ico"><span class="shop-emoji">${w.icon}</span></div>
        <div class="shop-info"><b>${w.name}</b><small>${w.desc}</small>
          <div class="ship-stats" data-stats></div>
          <small class="have">Você tem: <b data-have></b></small>
          <div class="pips" title="Nível dos canhões deste tipo">${'<i></i>'.repeat(CANNON_MAX_LEVEL)}</div></div>
        <div class="shop-buy"><button class="shop-btn" data-gunbuy="1"></button><button class="shop-btn" data-gunbuy="10"></button><button class="shop-btn up" data-gunup="${k}"></button><button class="shop-btn melt" data-gunmelt="${k}"></button></div>
      </div>`; }).join('')}
    </section>
    <section data-scat="pecas">
    <h4>Extensões</h4>
    <p class="shop-note">Os valores inteiros somam a cada peça; os percentuais são a média de todas as peças do navio. Por isso, encher o navio com um tipo só rende mais do que misturar. São de 5 a 32 encaixes, conforme o casco.</p>
    ${EXT_KEYS.map((k) => { const d = EXTENSIONS[k]; return `
      <div class="shop-row" data-ext="${k}">
        <div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
        <div class="shop-info"><b>${d.name}</b><small>${d.desc}</small>
          <div class="ext-lvl"><span>Nível</span>${Array.from({ length: EXT_MAX_LEVEL }, (_, i) => `<button data-extlvl="${i + 1}">${i + 1}</button>`).join('')}</div>
          <small data-stats></small><small class="have">Você tem: <b data-have></b></small></div>
        <div class="shop-buy"><button class="shop-btn" data-extbuy="1"></button><button class="shop-btn" data-extbuy="10"></button><button class="shop-btn up" data-extup></button></div>
      </div>`; }).join('')}
    </section>
    <section data-scat="aparelho">
    <p class="shop-note">Cada navio leva uma figura de proa, uma vela e um núcleo. A peça comprada serve a toda a frota e sobe até o nível ${RIG_MAX_LEVEL}. Troque em Navio › Equipamento.</p>
    ${RIG_SLOT_KEYS.map((slot) => `<h4>${RIG_SLOTS[slot]}</h4>${RIG_KEYS.filter((k) => RIGS[k].slot === slot).map((k) => { const d = RIGS[k]; return `
      <div class="shop-row" data-rig="${k}">
        <div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
        <div class="shop-info"><b>${d.name}</b><small>${d.desc}</small><small data-stats></small>
          <div class="pips" title="Nível da peça">${'<i></i>'.repeat(RIG_MAX_LEVEL)}</div></div>
        <div class="shop-buy"><button class="shop-btn" data-rigup="${k}"></button></div>
      </div>`; }).join('')}`).join('')}
    </section></div></div>`;
  body.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
    const key = b.closest<HTMLElement>('[data-stock]')!.dataset.stock as StockKey;
    b.onclick = () => {
      const it = SHOP_ITEMS.find((x) => x.key === key)!, packs = Number(b.dataset.buy);
      if (it.pearls && !pearlOk(it.price * packs, `${packs}× ${it.name}`)) return;
      send({ type: 'buy', item: key, packs });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((b) => {
    b.onclick = () => {
      shopCat = b.dataset.cat as ShopCat;
      const q = $('win-loja').querySelector<HTMLInputElement>('.list-search input'); if (q) q.value = '';
      applySearch(body); $('win-loja').scrollTop = 0;
    };
  });
  body.querySelector<HTMLButtonElement>('.see-all')!.onclick = () => { seeAll = !seeAll; updateShop(); };
  body.querySelectorAll<HTMLButtonElement>('[data-regionbuy]').forEach((b) => {
    b.onclick = () => send({ type: 'region', offer: b.dataset.regionbuy as RegionOfferKey });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-gunup]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.gunup as CannonKey, up = cannonUpCost(k, state.me!.gear.wl[k] ?? 0);
      if (up && payOk(up, t(CANNONS[k].name))) send({ type: 'gear', action: 'cannonUp', key: k });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-extbuy]').forEach((b) => {
    b.onclick = () => {
      const k = b.closest<HTMLElement>('[data-ext]')!.dataset.ext as ExtKey, n = Number(b.dataset.extbuy);
      if (payOk(mulPrice(extPrice(k, extLvl[k]), n), `${n}× ${t(EXTENSIONS[k].name)}`)) send({ type: 'gear', action: 'extBuy', key: extId(k, extLvl[k]), n });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-extlvl]').forEach((b) => {
    b.onclick = () => { extLvl[b.closest<HTMLElement>('[data-ext]')!.dataset.ext as ExtKey] = Number(b.dataset.extlvl); updateShop(); };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-extup]').forEach((b) => {
    b.onclick = () => {
      const k = b.closest<HTMLElement>('[data-ext]')!.dataset.ext as ExtKey, n = upCount(k), up = extUpPrice(k, extLvl[k]);
      if (n && up && payOk(mulPrice(up, n), t(EXTENSIONS[k].name))) send({ type: 'gear', action: 'extUp', key: extId(k, extLvl[k]), n });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-rigup]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.rigup as RigKey, next = rigNext(state.me!.gear.rig.own[k] ?? 0);
      if (next && payOk(next.price, t(RIGS[k].name))) send({ type: 'gear', action: 'rigUp', key: k });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-gunmelt]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.gunmelt as CannonKey, n = meltable(state.me!.gear.cn, state.me!.model, k);
      if (n && confirm(`${t('Desmanchar todos os guardados? Não dá para desfazer.')} ${n}× ${t(CANNONS[k].name)}`)) send({ type: 'gear', action: 'cannonMelt', key: k, n });
    };
  });
  // miniaturas na mesma escala entre si: o galeão aparece maior que a chalupa
  body.querySelectorAll<HTMLImageElement>('.ship-ico img').forEach((im) => {
    const fit = () => { im.style.width = `${Math.round(im.naturalWidth * ICON_SCALE)}px`; };
    if (im.complete && im.naturalWidth) fit(); else im.onload = fit;
    im.onerror = () => im.replaceWith('⛵');
  });
  body.querySelectorAll<HTMLButtonElement>('[data-gunbuy]').forEach((b) => {
    b.onclick = () => {
      const k = b.closest<HTMLElement>('[data-gun]')!.dataset.gun as CannonKey, n = Number(b.dataset.gunbuy);
      if (payOk(mulPrice(CANNONS[k].price, n), `${n}× ${t(CANNONS[k].name)}`)) send({ type: 'cannon', key: k, n });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-shipbtn]').forEach((b) => {
    const model = b.dataset.shipbtn as ShipModelKey;
    b.onclick = () => send(state.me?.fleet.includes(model) ? { type: 'switchShip', model } : { type: 'buyShip', model });
  });
  updateShop();
  applySearch(body);
}

/** Quantas peças do nível mostrado dá para melhorar com o que há na carteira. */
function upCount(k: ExtKey) {
  const up = extUpPrice(k, extLvl[k]), have = state.me!.gear.ext.owned[extId(k, extLvl[k])] ?? 0;
  let n = up ? have : 0;
  while (n > 0 && !canPay(mulPrice(up!, n))) n--;
  return n;
}
/** Tudo o que a loja mostra do capitão, em texto: igual ao anterior, não há o que redesenhar. */
let shown = '', shownAt = 0;
/** Chamada a cada atualização do painel: só mexe na loja se algo que ela mostra mudou (e uma vez por segundo, pelo mercado da temporada). */
export function refreshShop() {
  const me = state.me;
  if (!me || $('win-loja').hidden) return;
  const now = JSON.stringify([state.mapKey, me.gold, me.pearls, me.co, me.stock, me.gear, me.fleet, me.model, me.lvl, me.bp, me.combat > 0, me.sk, me.ws, me.dsn, me.lg, me.fr]);
  if (now === shown && performance.now() - shownAt < 1000) return;
  shown = now; shownAt = performance.now();
  updateShop();
}
/** Atualiza ouro, estoque e botões, sem recriar a janela. */
export function updateShop() {
  const me = state.me;
  if (!me || $('win-loja').hidden || !$('shopStatus')) return;
  $('shopStatus').innerHTML = `A loja atende em qualquer mar.`
    + `<span class="gold">${walletHtml()}${hereCoin() ? ` · ${regionCoin(hereCoin()!, me.co[hereCoin()!])}` : ''}</span>`;
  const rc = hereCoin();
  // o mercado da moeda deste mar e a Loja da Fenda (em todos os mares)
  const season = leagueState.events.season?.active?.key;
  const open = (c: CoinKey) => !COINS[c].main && (c === rc || (!!COINS[c].anyPort && (!COINS[c].season || (!!season && SEASONS[season].coin === c))));
  document.querySelectorAll<HTMLElement>('#regionShop .region-block').forEach((b) => { b.hidden = !open(b.dataset.coin as CoinKey); });
  $('regionShop').hidden = !COIN_KEYS.some(open);
  $('noRegion').style.display = COIN_KEYS.some(open) ? 'none' : '';
  // sem mercado regional aqui, a categoria só aparece em Ver tudo
  const special = COIN_KEYS.some(open) || seeAll;
  document.querySelector<HTMLElement>('#shopBody [data-cat="especiais"]')!.hidden = !special;
  if (!special && shopCat === 'especiais') { shopCat = 'suprimentos'; applySearch($('shopBody')); }
  trim(!!$('win-loja').querySelector<HTMLInputElement>('.list-search input')?.value.trim());
  for (const k of REGION_OFFER_KEYS) {
    if (!open(REGION_SHOP[k].coin)) continue;
    const o = REGION_SHOP[k], b = document.querySelector<HTMLButtonElement>(`[data-regionbuy="${k}"]`)!;
    b.disabled = me.co[o.coin] < o.price;
    b.title = me.co[o.coin] < o.price ? `Faltam ${o.price - me.co[o.coin]} ${COINS[o.coin].name[1]}` : '';
  }

  for (const it of SHOP_ITEMS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-stock="${it.key}"]`)!;
    row.querySelector('[data-have]')!.textContent = String(me.stock[it.key]);
    row.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      if (it.dobrao) { const p = { dobrao: it.price * Number(b.dataset.buy) }; b.disabled = !canPay(p); b.title = lackText(p); return; }
      if (it.pearls) { // munição de elite: pérolas, sem desconto
        const price = it.price * Number(b.dataset.buy);
        b.disabled = me.pearls < price;
        b.title = me.pearls < price ? `Faltam ${price - me.pearls} pérolas` : '';
        return;
      }
      const price = disc(it.price * Number(b.dataset.buy));
      b.querySelector('span')!.innerHTML = coin(price);
      b.disabled = me.gold < price;
      b.title = me.gold < price ? `Faltam ${price - me.gold} de ouro` : '';
    });
  }
  const bp = document.querySelector<HTMLElement>('[data-bp]');
  if (bp) { const cap = SHIP_MODELS[me.model].crew; bp.textContent = `Seu valor agora: ${me.bp} (o ${SHIP_MODELS[me.model].name} leva ${cap} marujos).`; }
  for (const k of EXT_KEYS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-ext="${k}"]`);
    if (!row) continue;
    const d = EXTENSIONS[k], lvl = extLvl[k], id = extId(k, lvl), st = extStats(k, lvl), have = me.gear.ext.owned[id] ?? 0, up = extUpPrice(k, lvl), locked = me.lvl < d.level;
    row.classList.toggle('locked', locked);
    row.querySelectorAll<HTMLElement>('[data-extlvl]').forEach((b) => b.classList.toggle('on', Number(b.dataset.extlvl) === lvl));
    const flat = bonusList(st.flat), avg = bonusList(st.pct), stats = `${flat ? `<b>Cada peça:</b> ${flat}. ` : ''}<b>Na média:</b> ${avg}.`, box = row.querySelector<HTMLElement>('[data-stats]')!;
    if (box.dataset.k !== id) { box.dataset.k = id; box.innerHTML = stats; }
    row.querySelector('[data-have]')!.textContent = String(have);
    row.querySelectorAll<HTMLButtonElement>('[data-extbuy]').forEach((b) => {
      const n = Number(b.dataset.extbuy), p = mulPrice(extPrice(k, lvl), n);
      b.innerHTML = locked ? `🔒 Nível ${d.level}` : `+${n}<span>${priceHtml(p)}</span>`;
      b.hidden = locked && n > 1;
      b.disabled = locked || !canPay(p);
      b.title = locked ? '' : lackText(p);
    });
    const ub = row.querySelector<HTMLButtonElement>('[data-extup]')!, n = upCount(k);
    ub.hidden = !have || !up;
    if (up && have) { ub.innerHTML = `${Math.max(1, n)}× → nível ${lvl + 1}<span>${priceHtml(mulPrice(up, Math.max(1, n)))}</span>`; ub.disabled = n < 1; ub.title = n < 1 ? lackText(up) : 'Sobe quantas peças o seu dinheiro alcança'; }
  }
  for (const k of RIG_KEYS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-rig="${k}"]`);
    if (!row) continue;
    const lvl = me.gear.rig.own[k] ?? 0, next = rigNext(lvl), locked = !!next && me.lvl < next.level, on = me.gear.rig.fit[me.model]?.[RIGS[k].slot] === k;
    row.classList.toggle('locked', locked && !lvl);
    row.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < lvl));
    const box = row.querySelector<HTMLElement>('[data-stats]')!, id = `${lvl}${on}`;
    if (box.dataset.k !== id) {
      box.dataset.k = id;
      box.innerHTML = `${lvl ? `<b>${on ? 'No navio:' : 'Guardada:'}</b> ${bonusList(rigStats(k, lvl))}. ` : ''}${next ? `<b>Nível ${lvl + 1}:</b> ${bonusList(rigStats(k, lvl + 1))}.` : ''}`;
    }
    const b = row.querySelector<HTMLButtonElement>('[data-rigup]')!;
    b.innerHTML = !next ? 'Nível máximo' : locked ? `🔒 Nível ${next.level}` : `${lvl ? `Subir ao nível ${lvl + 1}` : 'Comprar'}<span>${priceHtml(next.price)}</span>`;
    b.disabled = !next || locked || !canPay(next.price);
    b.title = !next || locked ? '' : lackText(next.price);
  }
  const room = document.getElementById('gunRoom'), fitted = countCannons(me.gear.cn.fit[me.model]), slots = cannonSlots(me.gear.cn, me.model);
  if (room) room.textContent = `Seu navio: ${fitted} de ${slots} slots com canhão.`;
  for (const k of CANNON_KEYS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-gun="${k}"]`);
    if (!row) continue;
    const d = CANNONS[k], have = me.gear.cn.own[k] ?? 0, wl = me.gear.wl[k] ?? 0, a = cannonAt(k, wl), locked = me.lvl < d.level, up = cannonUpCost(k, wl);
    row.classList.toggle('locked', locked);
    row.querySelector('[data-have]')!.textContent = String(have);
    row.querySelector('[data-stats]')!.innerHTML = `<span title="Dano de cada canhão, somado ao da bala">💥 ${a.dmg}</span><span title="Dano da munição de elite">🎯 ${Math.round(a.elite * 100)}%</span><span title="Recarga">⏱ ${String(a.cooldown).replace('.', ',')}s</span><span title="Crítico: chance e dano a mais">✨ ${Math.round(a.crit * 100)}% · +${Math.round(a.critDmg * 100)}%</span>${d.range ? `<span title="Alcance a mais, em células">🏹 +${d.range}</span>` : ''}`;
    row.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < wl));
    row.querySelectorAll<HTMLButtonElement>('[data-gunbuy]').forEach((b) => {
      const n = Number(b.dataset.gunbuy), price = mulPrice(d.price, n);
      b.innerHTML = locked ? `🔒 Nível ${d.level}` : `+${n}<span>${priceHtml(price)}</span>`;
      b.hidden = locked && n > 1;
      b.disabled = locked || !canPay(price);
      b.title = locked ? '' : lackText(price);
    });
    const ub = row.querySelector<HTMLButtonElement>('[data-gunup]')!, late = cannonUpLevel(k, wl);
    ub.hidden = !have;
    ub.innerHTML = up == null ? `Nível ${wl} · máximo` : `Nível ${wl + 1}/${CANNON_MAX_LEVEL}<span>${priceHtml(up)}</span>`;
    ub.disabled = up == null || me.lvl < late || !canPay(up);
    ub.title = up == null ? '' : me.lvl < late ? `Requer nível ${late}` : lackText(up);
    const mb = row.querySelector<HTMLButtonElement>('[data-gunmelt]')!, spare = meltable(me.gear.cn, me.model, k);
    mb.hidden = !spare;
    mb.innerHTML = `Desmanchar ${spare}<span>${priceHtml({ sucata: spare * d.melt[wl]! })}</span>`;
    mb.title = 'Troca por sucata todos os que não estão no navio';
  }
  for (const k of SHIP_KEYS) {
    const d = SHIP_MODELS[k], row = document.querySelector<HTMLElement>(`#shopBody [data-ship="${k}"]`)!;
    const b = row.querySelector<HTMLButtonElement>('[data-shipbtn]')!;
    const owned = me.fleet.includes(k), using = me.model === k, locked = me.lvl < d.level, price = discounted(d.price, myBonus().price);
    row.classList.toggle('using', using);
    row.classList.toggle('locked', !owned && locked);
    if (using) { b.innerHTML = 'Em uso'; b.disabled = true; b.title = ''; }
    else if (owned) { b.innerHTML = 'Embarcar'; b.disabled = me.combat > 0; b.title = me.combat > 0 ? 'Só fora de combate' : ''; }
    else if (locked) { b.innerHTML = `🔒 Nível ${d.level}<span>${priceHtml(price)}</span>`; b.disabled = true; b.title = `Requer nível ${d.level}`; }
    else {
      b.innerHTML = `Comprar<span>${priceHtml(price)}</span>`;
      b.disabled = !canPay(price);
      b.title = lackText(price);
    }
  }
}
