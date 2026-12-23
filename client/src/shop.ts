// Janela da loja: prateleiras por assunto (coluna da esquerda), os itens em quadros e, no balcão à direita,
// o item escolhido com os detalhes e os botões de compra.
// O servidor confere tudo (ouro, limites); aqui só mostramos e enviamos o pedido.
import { bonusOf, bonusText, priceWith, type BonusKey,
  RIGS, RIG_KEYS, RIG_MAX_LEVEL, RIG_SLOTS, RIG_SLOT_KEYS, rigNext, rigStats, type RigKey,
  EXTENSIONS, EXT_KEYS, EXT_MAX_LEVEL, extId, extPrice, extStats, extUpPrice, meltable, mulPrice, type ExtKey,
  BONUS, COINS, COIN_KEYS, MAPS, REGION_SHOP, REGION_OFFER_KEYS, type CoinKey, type RegionOfferKey, type Price } from '@seawar/shared';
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
import { itemIcon } from './figuras.ts';
import { leagueState } from './league.ts';
import { brief } from './hud.ts';
import { state } from './state.ts';
import { pearlOk } from './settings.ts';
import { openWindow } from './ui.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const BULK = 5;
/** munição sai aos milhares por luta: ganha um pacote maior */
const packsOf = (it: ShopItem) => it.pack >= 1000 ? [1, BULK, MAX_PACKS_PER_BUY] : [1, BULK];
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

/** Prateleiras da loja (coluna da esquerda); a busca procura em todas. */
type ShopCat = 'municao' | 'itens' | 'tripulacao' | 'navios' | 'canhoes' | 'pecas' | 'aparelho' | 'especiais';
const CATS: [ShopCat, string, string][] = [
  ['municao', '💥', 'Munição e arpões'], ['itens', '🧰', 'Itens de bordo'], ['tripulacao', '👥', 'Tripulação'], ['navios', '⛵', 'Navios'], ['canhoes', '🌋', 'Canhões'], ['pecas', '🔩', 'Extensões'], ['aparelho', '🪂', 'Proa, velas e núcleo'], ['especiais', '💎', 'Moedas especiais'],
];
const SHELF: Record<ShopItem['group'], ShopCat> = { municao: 'municao', elite: 'municao', combate: 'itens', tripulacao: 'tripulacao', outros: 'itens' };
let shopCat: ShopCat = 'municao', query = '';
/** Escolhe a prateleira antes de abrir a janela. */
export const showShelf = (c: string) => { shopCat = c as ShopCat; };
/** Item no balcão, por prateleira: "stock:arpao", "ship:escuna"… */
const picked: Partial<Record<ShopCat, string>> = {};
let counter = '';

/** Mostra tudo, até o que só abre daqui a muitos níveis? */
let seeAll = false;
/** Nível para usar cada item de suprimento (os outros servem desde o começo). */
const ITEM_LEVEL: Partial<Record<StockKey, number>> = { bilhete: BONUS.minLevel, medalhao: MAPS.motim.minLevel };
const plain = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tileOf = (id: string) => $('shopBody').querySelector<HTMLElement>(`[data-tile="${id}"]`);
/** Quadro de um item na prateleira. O preço e o estado mudam em updateShop(). */
const tile = (id: string, icon: string, name: string, words = '') => `<button class="lj-tile" data-tile="${id}" data-find="${plain(`${name} ${t(name)} ${words} ${t(words)}`).replace(/"/g, '')}"><span class="lj-ico">${icon}</span><b>${name}</b><small data-tag></small></button>`;
const tags = new Map<string, string>();
/** Etiqueta do quadro: preço, estoque ou o nível que falta. Só escreve quando muda. */
function tag(id: string, html: string, cls = '') {
  const v = html + cls;
  if (tags.get(id) === v) return;
  const el = tileOf(id);
  if (!el) return;
  tags.set(id, v);
  el.querySelector('[data-tag]')!.innerHTML = html;
  for (const c of ['locked', 'mine', 'short']) el.classList.toggle(c, cls === c);
}
/** Deixa à vista a prateleira escolhida (ou o que a busca achou) e põe um item no balcão. */
function arrange() {
  const body = $('shopBody');
  if (!state.me || !body.querySelector('.lj')) return;
  trim();
  const q = plain(query.trim());
  let first = '', any = false;
  body.querySelectorAll<HTMLElement>('[data-scat]').forEach((sec) => {
    const here = q ? true : sec.dataset.scat === shopCat;
    let hits = 0;
    sec.querySelectorAll<HTMLElement>('.lj-tile').forEach((el) => {
      const ok = !q || el.dataset.find!.includes(q);
      el.hidden = !ok;
      if (ok && here && !el.classList.contains('later') && !el.closest('.region-block[hidden]')) { hits++; first ||= el.dataset.tile!; }
    });
    sec.hidden = !here || (!!q && !hits);
    any ||= hits > 0;
  });
  body.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => b.classList.toggle('on', !q && b.dataset.cat === shopCat));
  body.querySelector<HTMLElement>('.lj-none')!.hidden = any;
  const want = q ? counter : picked[shopCat] ?? '', el = want ? tileOf(want) : null;
  const shown = el && !el.hidden && !el.classList.contains('later') && !el.closest('[hidden]');
  counter = shown ? want : first;
  body.querySelectorAll<HTMLElement>('.lj-tile').forEach((x) => { const on = x.dataset.tile === counter; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
  const [attr, id] = counter.split(':');
  body.querySelectorAll<HTMLElement>('.lj-counter .shop-row').forEach((r) => r.classList.toggle('pick', !!attr && r.dataset[attr] === id));
}
/** Deixa à vista o que já dá para usar e, de cada seção, só a próxima coisa a abrir. A busca procura em tudo. */
function trim() {
  const me = state.me, body = $('shopBody');
  if (!me) return;
  const later = <K extends string>(attr: string, keys: readonly K[], level: (k: K) => number, mine: (k: K) => boolean) => {
    const shut = keys.filter((k) => level(k) > me.lvl && !mine(k)).sort((a, b) => level(a) - level(b));
    shut.forEach((k, i) => tileOf(`${attr}:${k}`)?.classList.toggle('later', i > 0 && !seeAll && !query.trim()));
    for (const k of keys) if (!shut.includes(k)) tileOf(`${attr}:${k}`)?.classList.remove('later');
  };
  later('stock', SHOP_ITEMS.map((i) => i.key), (k) => ITEM_LEVEL[k] ?? 1, (k) => me.stock[k] > 0);
  later('ship', SHIP_KEYS, (k) => SHIP_MODELS[k].level, (k) => me.fleet.includes(k));
  later('gun', CANNON_KEYS, (k) => CANNONS[k].level, (k) => !!me.gear.cn.own[k]);
  later('ext', EXT_KEYS, (k) => EXTENSIONS[k].level, () => false);
  for (const slot of RIG_SLOT_KEYS) later('rig', RIG_KEYS.filter((k) => RIGS[k].slot === slot), (k) => rigNext(0)!.level, (k) => !!me.gear.rig.own[k]);
  const all = body.querySelector<HTMLElement>('.see-all');
  if (all && all.dataset.v !== String(seeAll)) { all.dataset.v = String(seeAll); all.textContent = seeAll ? 'Só o que uso' : 'Ver tudo'; }
}

/** Monta a janela (uma vez por abertura). Os valores mudam em updateShop(). */
export function renderShop() {
  const body = $('shopBody'), emo = (e: string) => `<span class="shop-emoji">${e}</span>`;
  query = ''; counter = ''; tags.clear();
  if (state.me) picked.navios ??= `ship:${state.me.model}`;
  const groups = [...new Set(SHOP_ITEMS.map((i) => i.group))];
  const offerIcon = (k: RegionOfferKey) => { const g = REGION_SHOP[k].give; return emo(g.pearls ? '⚪' : g.pieces ? '🗺️' : g.stock?.bilhete ? '🎫' : g.stock?.foguete ? '🎆' : g.stock?.medalhao ? '🏅' : g.stock?.peconha ? '🧪' : g.stock?.presa ? '🦷' : g.stock?.kit ? '🧰' : g.design ? '🎨' : '🛡️'); };
  const NOTE: Partial<Record<ShopItem['group'], string>> = {
    elite: '<p class="shop-note">Munição de elite: compre com pérolas (cinza viva e obsidiana, com dobrões). Escolha em Munição ou em Arpão, na barra de baixo.</p>',
    tripulacao: '<p class="shop-note">Valor de abordagem: força do nível + marujos (até o limite do navio) + sabres.</p>',
  };
  const shelf = (cat: ShopCat, html: string) => `<section data-scat="${cat}">${html}</section>`, tiles = (html: string) => `<div class="lj-tiles">${html}</div>`;
  const shelves = CATS.map(([cat]) => shelf(cat,
    cat === 'navios' ? `<h4>Navios</h4><p class="shop-note">Trocar de navio, só fora de combate.</p>${tiles(SHIP_KEYS.map((k) => tile(`ship:${k}`, `<img src="/assets/${k}_icon.webp" alt="">`, SHIP_MODELS[k].name)).join(''))}`
    : cat === 'canhoes' ? `<h4>Canhões</h4><p class="shop-note">Cada canhão ocupa um slot, e todos disparam juntos. A melhoria vale para todas as peças iguais, de uma vez, e pede sucata: ela vem dos navios piratas e do desmanche de canhões guardados.</p><p class="lj-line" id="gunRoom"></p>${tiles(CANNON_KEYS.map((k) => tile(`gun:${k}`, emo(CANNONS[k].icon), CANNONS[k].name)).join(''))}`
    : cat === 'pecas' ? `<h4>Extensões</h4><p class="shop-note">Os valores inteiros somam a cada peça; os percentuais são a média de todas as peças do navio. Por isso, encher o navio com um tipo só rende mais do que misturar. São de 5 a 32 encaixes, conforme o casco.</p>${tiles(EXT_KEYS.map((k) => tile(`ext:${k}`, emo(EXTENSIONS[k].icon), EXTENSIONS[k].name)).join(''))}`
    : cat === 'aparelho' ? `<p class="lj-line">Cada navio leva uma figura de proa, uma vela e um núcleo. A peça comprada serve a toda a frota.</p>${RIG_SLOT_KEYS.map((slot) => `<h4>${RIG_SLOTS[slot]}</h4>${tiles(RIG_KEYS.filter((k) => RIGS[k].slot === slot).map((k) => tile(`rig:${k}`, emo(RIGS[k].icon), RIGS[k].name)).join(''))}`).join('')}`
    : cat === 'especiais' ? `<p class="lj-line" id="noRegion">Este mar não tem mercado de moeda regional.</p><div id="regionShop">${COIN_KEYS.filter((c) => !COINS[c].main).map((c) => `<div class="region-block" data-coin="${c}"><h4>${COINS[c].shop ? COINS[c].shop : `Mercado ${MAPS[COINS[c].sea].name.replace(/^Mar /, '')}`}</h4><p class="shop-note">${COINS[c].desc}</p>${tiles(REGION_OFFER_KEYS.filter((k) => REGION_SHOP[k].coin === c).map((k) => tile(`region:${k}`, offerIcon(k), REGION_SHOP[k].name)).join(''))}</div>`).join('')}</div>`
    : groups.filter((g) => SHELF[g] === cat).map((g) => `<h4>${GROUP_TITLE[g]}</h4>${NOTE[g] ?? ''}${g === 'tripulacao' ? '<p class="lj-line" data-bp></p>' : ''}${tiles(SHOP_ITEMS.filter((i) => i.group === g).map((i) => tile(`stock:${i.key}`, itemIcon(i.key), i.name)).join(''))}`).join('') + (cat === 'tripulacao' ? '<button class="shop-btn nv-btn blue lj-tavern">Escolher quem embarca, na Taverna</button>' : ''))).join('');
  const row = (attr: string, k: string, icon: string, name: string, info: string, buy: string, cls = '') => `<div class="shop-row ${cls}" data-${attr}="${k}"><div class="lj-stand">${icon}</div><div class="shop-info"><b>${name}</b>${info}</div><div class="shop-buy">${buy}</div></div>`;
  const detail = [
    ...SHOP_ITEMS.map((it) => row('stock', it.key, itemIcon(it.key), it.name, `<small>${it.desc}</small><small class="have">No porão: <b data-have></b></small>`,
      packsOf(it).map((n) => `<button class="shop-btn" data-buy="${n}">+${(it.pack * n).toLocaleString('pt-BR')}<span>${cost(it, n)}</span></button>`).join(''))),
    ...SHIP_KEYS.map((k) => { const d = SHIP_MODELS[k]; return row('ship', k, `<img src="/assets/${k}_icon.webp" alt="${d.name}">`, d.name, `<small>${d.desc}</small>
      <div class="lj-stats"><span>Casco<b>${brief(d.hp)}</b></span><span>Couraça<b>${brief(d.ward)}</b></span><span>Velocidade<b>${d.speed}</b></span><span>Slots de canhão<b>${d.cannons}</b></span><span>Tripulação<b>${d.crew}</b></span></div>`, `<button class="shop-btn ship" data-shipbtn="${k}"></button>`, 'ship-row'); }),
    ...CANNON_KEYS.map((k) => row('gun', k, emo(CANNONS[k].icon), CANNONS[k].name, `<small>${CANNONS[k].desc}</small><div class="lj-stats" data-stats></div><small class="have">Você tem: <b data-have></b></small><div class="pips" title="Nível dos canhões deste tipo">${'<i></i>'.repeat(CANNON_MAX_LEVEL)}</div>`,
      `<button class="shop-btn" data-gunbuy="1"></button><button class="shop-btn" data-gunbuy="10"></button><button class="shop-btn up" data-gunup="${k}"></button><button class="shop-btn melt" data-gunmelt="${k}"></button>`, 'wpn-row')),
    ...EXT_KEYS.map((k) => row('ext', k, emo(EXTENSIONS[k].icon), EXTENSIONS[k].name, `<small>${EXTENSIONS[k].desc}</small><div class="ext-lvl"><span>Nível</span>${Array.from({ length: EXT_MAX_LEVEL }, (_, i) => `<button data-extlvl="${i + 1}">${i + 1}</button>`).join('')}</div><small data-stats></small><small class="have">Você tem: <b data-have></b></small>`,
      '<button class="shop-btn" data-extbuy="1"></button><button class="shop-btn" data-extbuy="10"></button><button class="shop-btn up" data-extup></button>')),
    ...RIG_KEYS.map((k) => row('rig', k, emo(RIGS[k].icon), RIGS[k].name, `<small>${RIGS[k].desc}</small><small data-stats></small><div class="pips" title="Nível da peça">${'<i></i>'.repeat(RIG_MAX_LEVEL)}</div>`, `<button class="shop-btn" data-rigup="${k}"></button>`)),
    ...REGION_OFFER_KEYS.map((k) => { const o = REGION_SHOP[k]; return row('region', k, offerIcon(k), o.name, `<small>${o.desc}</small><small class="have">Você tem: <b data-have></b></small>`, `<button class="shop-btn" data-regionbuy="${k}">Trocar<span>${regionCoin(o.coin, o.price)}</span></button>`); }),
  ].join('');
  body.innerHTML = `<div class="lj"><div class="lj-awning" aria-hidden="true"></div>
    <nav class="lj-cats">${CATS.map(([k, ic, n]) => `<button data-cat="${k}"><span>${ic}</span>${n}</button>`).join('')}<button class="see-all" title="A loja mostra o que você já pode usar e a próxima coisa a abrir"></button></nav>
    <div class="lj-shelf"><label class="nv-find">🔍<input id="ljFind" maxlength="30" placeholder="Buscar na loja…" autocomplete="off"><button data-ljclear title="Limpar a busca">✕</button></label><div class="lj-scroll">${shelves}<p class="nv-note lj-none" hidden>Nada encontrado.</p></div></div>
    <aside class="lj-counter">${detail}</aside>
    <div id="shopStatus" class="lj-purse"></div></div>`;
  const find = $<HTMLInputElement>('ljFind');
  find.oninput = () => { query = find.value; arrange(); };
  find.onkeydown = (e) => { if (e.key === 'Escape' && find.value) { find.value = query = ''; arrange(); e.stopPropagation(); } else if (e.key !== 'Escape') e.stopPropagation(); };
  body.querySelector<HTMLButtonElement>('[data-ljclear]')!.onclick = () => { find.value = query = ''; arrange(); find.focus(); };
  body.querySelectorAll<HTMLButtonElement>('.lj-tile').forEach((b) => { b.onclick = () => { counter = b.dataset.tile!; if (!query.trim()) picked[shopCat] = counter; arrange(); }; });
  body.querySelector<HTMLButtonElement>('.lj-tavern')!.onclick = () => openWindow('taverna');
  body.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
    const key = b.closest<HTMLElement>('[data-stock]')!.dataset.stock as StockKey;
    b.onclick = () => {
      const it = SHOP_ITEMS.find((x) => x.key === key)!, packs = Number(b.dataset.buy);
      if (it.pearls && !pearlOk(it.price * packs, `${packs}× ${it.name}`)) return;
      send({ type: 'buy', item: key, packs });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((b) => {
    b.onclick = () => { shopCat = b.dataset.cat as ShopCat; find.value = query = ''; arrange(); body.querySelector('.lj-scroll')!.scrollTop = 0; };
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
  $('shopStatus').innerHTML = `<span>A loja atende em qualquer mar.</span><b>${walletHtml()}${hereCoin() ? ` · ${regionCoin(hereCoin()!, me.co[hereCoin()!])}` : ''}</b>`;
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
  if (!special && shopCat === 'especiais') shopCat = 'municao';
  for (const k of REGION_OFFER_KEYS) {
    const o = REGION_SHOP[k];
    if (!open(o.coin)) continue;
    $('shopBody').querySelector(`[data-region="${k}"] [data-have]`)!.innerHTML = regionCoin(o.coin, me.co[o.coin]);
    tag(`region:${k}`, regionCoin(o.coin, o.price), me.co[o.coin] < o.price ? 'short' : '');
    const b = document.querySelector<HTMLButtonElement>(`[data-regionbuy="${k}"]`)!;
    b.disabled = me.co[o.coin] < o.price;
    b.title = me.co[o.coin] < o.price ? `Faltam ${o.price - me.co[o.coin]} ${COINS[o.coin].name[1]}` : '';
  }

  for (const it of SHOP_ITEMS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-stock="${it.key}"]`)!;
    row.querySelector('[data-have]')!.textContent = me.stock[it.key].toLocaleString('pt-BR');
    const unit: Price = it.dobrao ? { dobrao: it.price } : it.pearls ? { pearls: it.price } : { gold: disc(it.price) };
    tag(`stock:${it.key}`, `${priceHtml(unit)}${me.stock[it.key] ? `<i title="No porão">${brief(me.stock[it.key])}</i>` : ''}`, canPay(unit) ? '' : 'short');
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
    const unit = extPrice(k, lvl), all = Array.from({ length: EXT_MAX_LEVEL }, (_, i) => me.gear.ext.owned[extId(k, i + 1)] ?? 0).reduce((a, n) => a + n, 0);
    tag(`ext:${k}`, locked ? `🔒 Nível ${d.level}` : `${priceHtml(unit)}${all ? `<i title="Você tem">${all}</i>` : ''}`, locked ? 'locked' : canPay(unit) ? '' : 'short');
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
    tag(`rig:${k}`, !next ? 'Nível máximo' : locked ? `🔒 Nível ${next.level}` : `${priceHtml(next.price)}${lvl ? `<i title="Nível da peça">${lvl}</i>` : ''}`, !next || on ? 'mine' : locked ? 'locked' : canPay(next.price) ? '' : 'short');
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
    tag(`gun:${k}`, locked ? `🔒 Nível ${d.level}` : `${priceHtml(d.price)}${have ? `<i title="Você tem">${have}</i>` : ''}`, locked ? 'locked' : canPay(d.price) ? '' : 'short');
    row.querySelector('[data-have]')!.textContent = String(have);
    row.querySelector('[data-stats]')!.innerHTML = `<span title="Dano de cada canhão, somado ao da bala">Dano<b>${a.dmg}</b></span><span title="Dano da munição de elite">Munição de elite<b>${Math.round(a.elite * 100)}%</b></span><span>Recarga<b>${String(a.cooldown).replace('.', ',')}s</b></span><span title="Chance e dano a mais">Crítico<b>${Math.round(a.crit * 100)}% · +${Math.round(a.critDmg * 100)}%</b></span>${d.range ? `<span title="Em células">Alcance<b>+${d.range}</b></span>` : ''}`;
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
    tag(`ship:${k}`, using ? 'Em uso' : owned ? 'Na sua frota' : locked ? `🔒 Nível ${d.level}` : priceHtml(price), using || owned ? 'mine' : locked ? 'locked' : canPay(price) ? '' : 'short');
    if (using) { b.innerHTML = 'Em uso'; b.disabled = true; b.title = ''; }
    else if (owned) { b.innerHTML = 'Embarcar'; b.disabled = me.combat > 0; b.title = me.combat > 0 ? 'Só fora de combate' : ''; }
    else if (locked) { b.innerHTML = `🔒 Nível ${d.level}<span>${priceHtml(price)}</span>`; b.disabled = true; b.title = `Requer nível ${d.level}`; }
    else {
      b.innerHTML = `Comprar<span>${priceHtml(price)}</span>`;
      b.disabled = !canPay(price);
      b.title = lackText(price);
    }
  }
  arrange();
}
