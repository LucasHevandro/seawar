// Janela da loja do porto: suprimentos (munição especial, kits), melhorias e estaleiro.
// O servidor confere tudo (porto, ouro, limites); aqui só mostramos e enviamos o pedido.
import { MODULES, MODULE_KEYS, bonusOf, bonusText, priceWith, type BonusKey, type ModuleKey,
  EXTENSIONS, EXT_KEYS, EXT_SLOTS, WEAPON_UP, weaponUpCost, type ExtKey,
  COINS, COIN_KEYS, MAPS, REGION_SHOP, REGION_OFFER_KEYS, type CoinKey, type RegionOfferKey } from '@seawar/shared';
import { pearl } from './progress.ts';
import { extraBonus } from './career.ts';
import {
  WEAPONS, WEAPON_KEYS, ammoFor, type WeaponKey, SEASONS,
  SHIP_KEYS, SHIP_MODELS, SHOP_ITEMS, UPGRADES, UPGRADE_KEYS, hpForRank, startRank, upgradeMax,
  type ShipModelKey, type ShopItem, type StockKey, type UpgradeKey,
} from '@seawar/shared';
import { send } from './net.ts';
import { openMarket } from './market.ts';
import { openCauldron } from './cauldron.ts';
import { leagueState } from './league.ts';
import { WEAPON_ICON } from './hud.ts';
import { state } from './state.ts';
import { pearlOk } from './settings.ts';
import { applySearch, attachSearch } from './search.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ITEM_ICON: Record<StockKey, string> = {
  corrente: '<span class="ball ball-chain"></span>',
  brasa: '<span class="ball ball-fire"></span>',
  peconha: '<span class="ball ball-poison"></span>',
  sangria: '<span class="ball ball-blood"></span>',
  presa: '<span class="ball ball-fang"></span>',
  geada: '<span class="ball ball-frost"></span>',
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
  kit: '<span class="shop-emoji">🧰</span>',
  mina: '<span class="shop-emoji">💣</span>',
  foguete: '<span class="shop-emoji">🚀</span>',
  escudo: '<span class="shop-emoji">🛡️</span>',
  bilhete: '<span class="shop-emoji">🎫</span>',
  medalhao: '<span class="shop-emoji">🏅</span>',
  arpao: '<span class="shop-emoji">🔱</span>',
};
const UPGRADE_ICON: Record<UpgradeKey, string> = { casco: '🛡️', canhoes: '💥', velas: '⛵', mira: '🔭', couraca: '🔷' };
const BULK = 5;
/** tamanho das miniaturas do estaleiro em relação ao sprite */
const ICON_SCALE = 0.4;

const coin = (n: number) => `<span class="coin"></span> ${n}`;
const GROUP_TITLE: Record<ShopItem['group'], string> = { municao: 'Munição', elite: 'Munição de elite', combate: 'Itens de combate', tripulacao: 'Tripulação de abordagem', outros: 'Expedições' };
const cost = (it: ShopItem, packs: number) => it.pearls ? pearl(it.price * packs) : coin(it.price * packs);
/** Preço com o desconto da Pechincha (mesma conta do servidor). */
const disc = (n: number) => { const me = state.me; return me ? priceWith(n, bonusOf(me.sk, me.mods, me.model, me.gear, me.wpn, extraBonus())) : n; };
export const crystal = (n: number) => `<span class="crystal"></span> ${n}`;
export const regionCoin = (k: CoinKey, n: number) => `<span class="obsidian coin-${k}" title="${COINS[k].name[1]}"></span> ${n}`;
/** Moeda do mercado regional do porto onde estou (null = este mar não tem). */
const hereCoin = () => (MAPS[state.mapKey].harbor ? MAPS[state.mapKey].coin ?? null : null);

/** Categorias da loja (coluna da esquerda); a busca procura em todas. */
type ShopCat = 'suprimentos' | 'navios' | 'canhoes' | 'pecas' | 'especiais';
const CATS: [ShopCat, string, string][] = [
  ['suprimentos', '📦', 'Suprimentos'], ['navios', '⛵', 'Navios e melhorias'], ['canhoes', '💥', 'Canhões'], ['pecas', '🔩', 'Peças do navio'], ['especiais', '💎', 'Moedas especiais'],
];
let shopCat: ShopCat = 'suprimentos';
function showCat(query = '') {
  const body = $('shopBody');
  body.querySelectorAll<HTMLElement>('[data-scat]').forEach((s) => { s.hidden = !query && s.dataset.scat !== shopCat; });
  body.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => b.classList.toggle('on', !query && b.dataset.cat === shopCat));
}

/** Monta a janela (uma vez por abertura). Os valores mudam em updateShop(). */
export function renderShop() {
  const body = $('shopBody');
  attachSearch(body, 'Buscar na loja…', showCat);
  body.innerHTML = `
    <div id="shopStatus" class="shop-status"></div>
    <div class="shop-cols"><nav class="shop-cats">${CATS.map(([k, ic, n]) => `<button data-cat="${k}"><span>${ic}</span>${n}</button>`).join('')}</nav><div class="shop-list">
    <section data-scat="especiais">
    <p class="shop-note" id="noRegion">Este porto não tem mercado de moeda regional.</p>
    <div id="regionShop">
      ${COIN_KEYS.map((c) => `<div class="region-block" data-coin="${c}">
      <h4>${COINS[c].shop ? COINS[c].shop : `Mercado ${MAPS[COINS[c].sea].name.replace(/^Mar /, '')}`}</h4>
      <p class="shop-note">${COINS[c].desc}</p>
      ${REGION_OFFER_KEYS.filter((k) => REGION_SHOP[k].coin === c).map((k) => { const o = REGION_SHOP[k]; return `
        <div class="shop-row" data-region="${k}">
          <div class="shop-ico"><span class="shop-emoji">${o.give.crystals ? '<span class="crystal big"></span>' : o.give.pearls ? '⚪' : o.give.pieces ? '🗺️' : o.give.stock?.medalhao ? '🏅' : o.give.stock?.peconha ? '🧪' : o.give.stock?.presa ? '🦷' : o.give.stock?.kit ? '🧰' : '🛡️'}</span></div>
          <div class="shop-info"><b>${o.name}</b><small>${o.desc}</small></div>
          <div class="shop-buy"><button class="shop-btn" data-regionbuy="${k}">Trocar<span>${regionCoin(o.coin, o.price)}</span></button></div>
        </div>`; }).join('')}</div>`).join('')}
    </div></section>
    <section data-scat="suprimentos">
    ${SHOP_ITEMS.map((it, i) => `${it.group !== SHOP_ITEMS[i - 1]?.group ? `<h4>${GROUP_TITLE[it.group]}</h4>${it.group === 'elite' ? '<p class="shop-note">Munição de elite: compre com pérolas. Escolha em Itens, na barra de baixo.</p>' : it.group === 'tripulacao' ? `<p class="shop-note">Valor de abordagem: posto + marujos (até o limite do navio) + sabres. <span data-bp></span></p>` : ''}` : ''}
      <div class="shop-row" data-stock="${it.key}">
        <div class="shop-ico">${ITEM_ICON[it.key]}</div>
        <div class="shop-info"><b>${it.name}</b><small>${it.desc}</small><small class="have">No porão: <b data-have></b></small></div>
        <div class="shop-buy">
          <button class="shop-btn" data-buy="1">+${it.pack}<span>${cost(it, 1)}</span></button>
          <button class="shop-btn" data-buy="${BULK}">+${it.pack * BULK}<span>${cost(it, BULK)}</span></button>
        </div>
      </div>`).join('')}
    </section>
    <section data-scat="navios">
    <h4>Navios</h4>
    <p class="shop-note">As melhorias valem para todos os seus navios. Trocar de navio só no porto.</p>
    ${SHIP_KEYS.map((k) => { const d = SHIP_MODELS[k]; return `
      <div class="shop-row ship-row" data-ship="${k}">
        <div class="shop-ico ship-ico"><img src="/assets/${k}_icon.webp" alt="${d.name}"></div>
        <div class="shop-info"><b>${d.name}</b><small>${d.desc}</small>
          <div class="ship-stats">
            <span title="Casco ao chegar no nível ${d.level}">🛡️ ${hpForRank(d.hp, startRank(d.level))}</span>
            <span title="Velocidade">⛵ ${d.speed}</span>
            <span title="Dano dos canhões">💥 ${Math.round(d.dmg * 100)}%</span>
            <span title="Canhões por salva">⚓ ${d.cannons}</span>
            <span title="Esquiva">💨 ${Math.round(d.dodge * 100)}%</span>
            <span title="Redução de dano">🔩 ${Math.round(d.dr * 100)}%</span>
          </div></div>
        <div class="shop-buy"><button class="shop-btn ship" data-shipbtn="${k}"></button></div>
      </div>`; }).join('')}
    <h4>Melhorias do navio</h4>
    ${UPGRADE_KEYS.map((k) => `
      <div class="shop-row" data-up="${k}">
        <div class="shop-ico"><span class="shop-emoji">${UPGRADE_ICON[k]}</span></div>
        <div class="shop-info"><b>${UPGRADES[k].name}</b><small>${UPGRADES[k].desc}</small>
          <div class="pips">${'<i></i>'.repeat(upgradeMax(k))}</div></div>
        <div class="shop-buy"><button class="shop-btn up" data-upgrade="${k}"></button></div>
      </div>`).join('')}
    </section>
    <section data-scat="canhoes">
    <h4>Canhões</h4>
    <p class="shop-note">A arma muda como as balas saem. Trocar de arma vale em qualquer lugar, em Itens, na barra de baixo.</p>
    ${WEAPON_KEYS.map((k) => { const w = WEAPONS[k]; return `
      <div class="shop-row wpn-row" data-weapon="${k}">
        <div class="shop-ico"><span class="shop-emoji">${WEAPON_ICON[k]}</span></div>
        <div class="shop-info"><b>${w.name}</b><small>${w.desc}</small>
          <div class="ship-stats">
            <span title="Dano">💥 ${Math.round(w.dmg * 100)}%</span>
            <span title="Alcance (bala de ferro)">🎯 ${ammoFor('ferro', k).range}</span>
            <span title="Recarga">⏱ ${Math.round(w.cooldown * 100)}%</span>
            ${w.splash ? `<span title="Raio da explosão">💣 ${w.splash}</span>` : ''}
          </div>
          <div class="pips" title="Nível da arma: cada nível dá +${WEAPON_UP.per.dmg * 100}% de dano, +${WEAPON_UP.per.acc * 100}% de acerto e de crítico e -${WEAPON_UP.per.cooldown * 100}% de recarga (vale com ela equipada)">${'<i></i>'.repeat(WEAPON_UP.max)}</div></div>
        <div class="shop-buy"><button class="shop-btn ship" data-wpnbtn="${k}"></button><button class="shop-btn up" data-wpnup="${k}"></button></div>
      </div>`; }).join('')}
    </section>
    <section data-scat="pecas">
    <h4>Extensões</h4>
    <p class="shop-note">Depois de comprar, encaixe em Navio › Equipamento: de 2 a 5 encaixes conforme o navio. Algumas pedem cristais, que vêm de chefões, almirantes, piratas, criaturas e das Brumas.</p>
    ${EXT_KEYS.map((k) => { const d = EXTENSIONS[k]; return `
      <div class="shop-row" data-ext="${k}">
        <div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
        <div class="shop-info"><b>${d.name}</b><small>${d.desc} ${Object.entries(d.bonus).map(([s, v]) => bonusText(s as BonusKey, v)).join(', ')}. Nível ${d.level}.</small><small class="have">Você tem: <b data-have></b></small></div>
        <div class="shop-buy"><button class="shop-btn" data-extbuy="${k}"></button></div>
      </div>`; }).join('')}
    <h4>Módulos</h4>
    <p class="shop-note">Depois de comprar, encaixe em Navio › Equipamento. Pagos em pérolas, que vêm de almirantes, do Leviatã, das Brumas, das missões piratas e, às vezes, de piratas.</p>
    ${MODULE_KEYS.map((k) => { const d = MODULES[k]; return `
      <div class="shop-row" data-module="${k}">
        <div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
        <div class="shop-info"><b>${d.name}${d.rare ? ' <small class="rare">raro</small>' : ''}</b><small>${d.desc} ${Object.entries(d.bonus).map(([s, v]) => bonusText(s as BonusKey, v)).join(', ')}.</small><small class="have">Você tem: <b data-have></b></small></div>
        <div class="shop-buy"><button class="shop-btn" data-modbuy="${k}">Comprar<span>${pearl(d.pearls)}</span></button></div>
      </div>`; }).join('')}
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
  body.querySelectorAll<HTMLButtonElement>('[data-regionbuy]').forEach((b) => {
    b.onclick = () => send({ type: 'region', offer: b.dataset.regionbuy as RegionOfferKey });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-wpnup]').forEach((b) => {
    b.onclick = () => send({ type: 'gear', action: 'weaponUp', key: b.dataset.wpnup as WeaponKey });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-extbuy]').forEach((b) => {
    b.onclick = () => send({ type: 'gear', action: 'extBuy', key: b.dataset.extbuy as ExtKey });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-modbuy]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.modbuy as ModuleKey;
      if (pearlOk(MODULES[k].pearls, MODULES[k].name)) send({ type: 'module', action: 'buy', key: k });
    };
  });
  body.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((b) => {
    b.onclick = () => send({ type: 'upgrade', key: b.dataset.upgrade as UpgradeKey });
  });
  // miniaturas na mesma escala entre si: o galeão aparece maior que a chalupa
  body.querySelectorAll<HTMLImageElement>('.ship-ico img').forEach((im) => {
    const fit = () => { im.style.width = `${Math.round(im.naturalWidth * ICON_SCALE)}px`; };
    if (im.complete && im.naturalWidth) fit(); else im.onload = fit;
    im.onerror = () => im.replaceWith('⛵');
  });
  body.querySelectorAll<HTMLButtonElement>('[data-wpnbtn]').forEach((b) => {
    const key = b.dataset.wpnbtn as WeaponKey;
    b.onclick = () => send({ type: 'weapon', action: state.me?.wp.includes(key) ? 'equip' : 'buy', key });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-shipbtn]').forEach((b) => {
    const model = b.dataset.shipbtn as ShipModelKey;
    b.onclick = () => send(state.me?.fleet.includes(model) ? { type: 'switchShip', model } : { type: 'buyShip', model });
  });
  // a descrição ocupa uma linha; inteira ao passar o mouse
  body.querySelectorAll<HTMLElement>('.shop-info > small:not(.have)').forEach((s) => { s.title = s.textContent ?? ''; });
  updateShop();
  applySearch(body);
}

/** Atualiza ouro, estoque e botões a cada snapshot, sem recriar a janela. */
export function updateShop() {
  const me = state.me;
  if (!me || $('win-loja').hidden || !$('shopStatus')) return;
  const inPort = me.port === 1;
  $('shopStatus').className = 'shop-status ' + (inPort ? 'ok' : 'away');
  $('shopStatus').innerHTML = (inPort ? '⚓ Você está no porto. A loja está aberta.' : '⛵ Volte ao porto para comprar.')
    + `<span class="gold">${coin(me.gold)} · ${pearl(me.pearls)} · ${crystal(me.cr)}${me.co.obsidiana || hereCoin() ? ` · ${regionCoin('obsidiana', me.co.obsidiana)}` : ''}</span>`;
  const rc = hereCoin();
  // o mercado da moeda deste porto e a Loja da Fenda (em todos os portos)
  const season = leagueState.events.season?.active?.key;
  const open = (c: CoinKey) => c === rc || (!!COINS[c].anyPort && !!MAPS[state.mapKey].harbor && (!COINS[c].season || (!!season && SEASONS[season].coin === c)));
  document.querySelectorAll<HTMLElement>('#regionShop .region-block').forEach((b) => { b.hidden = !open(b.dataset.coin as CoinKey); });
  $('regionShop').hidden = !COIN_KEYS.some(open);
  $('noRegion').style.display = COIN_KEYS.some(open) ? 'none' : '';
  for (const k of REGION_OFFER_KEYS) {
    if (!open(REGION_SHOP[k].coin)) continue;
    const o = REGION_SHOP[k], b = document.querySelector<HTMLButtonElement>(`[data-regionbuy="${k}"]`)!;
    b.disabled = !inPort || me.co[o.coin] < o.price;
    b.title = !inPort ? 'Só dentro do porto' : me.co[o.coin] < o.price ? `Faltam ${o.price - me.co[o.coin]} ${COINS[o.coin].name[1]}` : '';
  }

  for (const it of SHOP_ITEMS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-stock="${it.key}"]`)!;
    row.querySelector('[data-have]')!.textContent = String(me.stock[it.key]);
    row.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      if (it.pearls) { // munição de elite: pérolas, sem desconto
        const price = it.price * Number(b.dataset.buy);
        b.disabled = !inPort || me.pearls < price;
        b.title = !inPort ? 'Só dentro do porto' : me.pearls < price ? `Faltam ${price - me.pearls} pérolas` : '';
        return;
      }
      const price = disc(it.price * Number(b.dataset.buy));
      b.querySelector('span')!.innerHTML = coin(price);
      b.disabled = !inPort || me.gold < price;
      b.title = !inPort ? 'Só dentro do porto' : me.gold < price ? `Faltam ${price - me.gold} de ouro` : '';
    });
  }
  const bp = document.querySelector<HTMLElement>('[data-bp]');
  if (bp) { const cap = SHIP_MODELS[me.model].crew; bp.textContent = `Seu valor agora: ${me.bp} (o ${SHIP_MODELS[me.model].name} leva ${cap} marujos).`; }
  for (const k of UPGRADE_KEYS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-up="${k}"]`)!;
    const lvl = me.up[k], max = upgradeMax(k), base = UPGRADES[k].costs[lvl], price = base == null ? undefined : disc(base);
    row.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < lvl));
    const b = row.querySelector<HTMLButtonElement>('[data-upgrade]')!;
    if (price == null) { b.innerHTML = 'Máximo'; b.disabled = true; b.title = ''; continue; }
    b.innerHTML = `Nível ${lvl + 1}/${max}<span>${coin(price)}</span>`;
    b.disabled = !inPort || me.gold < price;
    b.title = !inPort ? 'Só dentro do porto' : me.gold < price ? `Faltam ${price - me.gold} de ouro` : '';
  }
  for (const k of MODULE_KEYS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-module="${k}"]`);
    if (!row) continue;
    row.querySelector('[data-have]')!.textContent = String(me.mods.owned[k] ?? 0);
    const b = row.querySelector<HTMLButtonElement>('[data-modbuy]')!, cost = MODULES[k].pearls;
    b.disabled = !inPort || me.pearls < cost;
    b.title = !inPort ? 'Só dentro do porto' : me.pearls < cost ? `Faltam ${cost - me.pearls} pérolas` : '';
  }
  for (const k of EXT_KEYS) {
    const row = document.querySelector<HTMLElement>(`#shopBody [data-ext="${k}"]`);
    if (!row) continue;
    const d = EXTENSIONS[k], price = disc(d.gold), b = row.querySelector<HTMLButtonElement>('[data-extbuy]')!;
    row.querySelector('[data-have]')!.textContent = String(me.gear.ext.owned[k] ?? 0);
    row.classList.toggle('locked', me.lvl < d.level);
    b.innerHTML = me.lvl < d.level ? `🔒 Nível ${d.level}` : `Comprar<span>${coin(price)}${d.crystals ? ` · ${crystal(d.crystals)}` : ''}</span>`;
    b.disabled = !inPort || me.lvl < d.level || me.gold < price || me.cr < d.crystals;
    b.title = !inPort ? 'Só dentro do porto' : me.gold < price ? `Faltam ${price - me.gold} de ouro` : me.cr < d.crystals ? `Faltam ${d.crystals - me.cr} cristais` : '';
  }
  for (const k of WEAPON_KEYS) {
    const w = WEAPONS[k], row = document.querySelector<HTMLElement>(`#shopBody [data-weapon="${k}"]`);
    if (!row) continue;
    const wl = me.gear.wl[k] ?? 0, up = weaponUpCost(k, wl), ub = row.querySelector<HTMLButtonElement>('[data-wpnup]')!;
    row.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < wl));
    ub.hidden = !me.wp.includes(k);
    if (!up) { ub.innerHTML = `Nível ${wl} · máximo`; ub.disabled = true; ub.title = ''; }
    else {
      ub.innerHTML = me.lvl < up.level ? `🔒 Nível ${wl + 1} pede capitão ${up.level}` : `Nível ${wl + 1}/${WEAPON_UP.max}<span>${coin(up.gold)} · ${crystal(up.crystals)}</span>`;
      ub.disabled = !inPort || me.lvl < up.level || me.gold < up.gold || me.cr < up.crystals;
      ub.title = !inPort ? 'Só dentro do porto' : me.gold < up.gold ? `Faltam ${up.gold - me.gold} de ouro` : me.cr < up.crystals ? `Faltam ${up.crystals - me.cr} cristais` : '';
    }
    const b = row.querySelector<HTMLButtonElement>('[data-wpnbtn]')!;
    const owned = me.wp.includes(k), using = me.wpn === k, locked = me.lvl < w.level;
    row.classList.toggle('using', using);
    row.classList.toggle('locked', !owned && locked);
    if (using) { b.innerHTML = 'Equipada'; b.disabled = true; b.title = ''; }
    else if (owned) { b.innerHTML = 'Equipar'; b.disabled = false; b.title = ''; }
    else {
      // canhões de ponta também pedem cristais e moeda regional
      const cost = coin(w.price) + (w.crystals ? ` · ${crystal(w.crystals)}` : '') + (w.coin ? ` · ${regionCoin(w.coin.key, w.coin.n)}` : '');
      const lackCr = (w.crystals ?? 0) - me.cr, lackCoin = w.coin ? w.coin.n - me.co[w.coin.key] : 0;
      if (locked) { b.innerHTML = `🔒 Nível ${w.level}<span>${cost}</span>`; b.disabled = true; b.title = `Requer nível ${w.level}`; }
      else {
        b.innerHTML = `Comprar<span>${cost}</span>`;
        b.disabled = !inPort || me.gold < w.price || lackCr > 0 || lackCoin > 0;
        b.title = !inPort ? 'Só dentro do porto' : me.gold < w.price ? `Faltam ${w.price - me.gold} de ouro` : lackCr > 0 ? `Faltam ${lackCr} cristais`
          : lackCoin > 0 ? `Faltam ${lackCoin} ${COINS[w.coin!.key].name[1]}` : '';
      }
    }
  }
  for (const k of SHIP_KEYS) {
    const d = SHIP_MODELS[k], row = document.querySelector<HTMLElement>(`#shopBody [data-ship="${k}"]`)!;
    const b = row.querySelector<HTMLButtonElement>('[data-shipbtn]')!;
    const owned = me.fleet.includes(k), using = me.model === k, locked = me.lvl < d.level;
    row.classList.toggle('using', using);
    row.classList.toggle('locked', !owned && locked);
    if (using) { b.innerHTML = 'Em uso'; b.disabled = true; b.title = ''; }
    else if (owned) { b.innerHTML = 'Embarcar'; b.disabled = !inPort; b.title = inPort ? '' : 'Só dentro do porto'; }
    else if (locked) { b.innerHTML = `🔒 Nível ${d.level}<span>${coin(d.price)}</span>`; b.disabled = true; b.title = `Requer nível ${d.level}`; }
    else {
      b.innerHTML = `Comprar<span>${coin(d.price)}</span>`;
      b.disabled = !inPort || me.gold < d.price;
      b.title = !inPort ? 'Só dentro do porto' : me.gold < d.price ? `Faltam ${d.price - me.gold} de ouro` : '';
    }
  }
}
