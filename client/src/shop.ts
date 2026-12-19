// Janela da loja do porto: suprimentos (munição especial, kits) e melhorias do navio.
// O servidor confere tudo (porto, ouro, limites); aqui só mostramos e enviamos o pedido.
import { SHOP_ITEMS, UPGRADES, UPGRADE_KEYS, upgradeMax, type StockKey, type UpgradeKey } from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ITEM_ICON: Record<StockKey, string> = {
  corrente: '<span class="ball ball-chain"></span>',
  brasa: '<span class="ball ball-fire"></span>',
  kit: '<span class="shop-emoji">🧰</span>',
};
const UPGRADE_ICON: Record<UpgradeKey, string> = { casco: '🛡️', canhoes: '💥', velas: '⛵' };
const BULK = 5;

const coin = (n: number) => `<span class="coin"></span> ${n}`;

/** Monta a janela (uma vez por abertura). Os valores mudam em updateShop(). */
export function renderShop() {
  const body = $('shopBody');
  body.innerHTML = `
    <div id="shopStatus" class="shop-status"></div>
    <h4>Suprimentos</h4>
    ${SHOP_ITEMS.map((it) => `
      <div class="shop-row" data-stock="${it.key}">
        <div class="shop-ico">${ITEM_ICON[it.key]}</div>
        <div class="shop-info"><b>${it.name}</b><small>${it.desc}</small><small class="have">No porão: <b data-have></b></small></div>
        <div class="shop-buy">
          <button class="shop-btn" data-buy="1">+${it.pack}<span>${coin(it.price)}</span></button>
          <button class="shop-btn" data-buy="${BULK}">+${it.pack * BULK}<span>${coin(it.price * BULK)}</span></button>
        </div>
      </div>`).join('')}
    <h4>Melhorias do navio</h4>
    ${UPGRADE_KEYS.map((k) => `
      <div class="shop-row" data-up="${k}">
        <div class="shop-ico"><span class="shop-emoji">${UPGRADE_ICON[k]}</span></div>
        <div class="shop-info"><b>${UPGRADES[k].name}</b><small>${UPGRADES[k].desc}</small>
          <div class="pips">${'<i></i>'.repeat(upgradeMax(k))}</div></div>
        <div class="shop-buy"><button class="shop-btn up" data-upgrade="${k}"></button></div>
      </div>`).join('')}`;
  body.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
    const key = b.closest<HTMLElement>('[data-stock]')!.dataset.stock as StockKey;
    b.onclick = () => send({ type: 'buy', item: key, packs: Number(b.dataset.buy) });
  });
  body.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((b) => {
    b.onclick = () => send({ type: 'upgrade', key: b.dataset.upgrade as UpgradeKey });
  });
  updateShop();
}

/** Atualiza ouro, estoque e botões a cada snapshot, sem recriar a janela. */
export function updateShop() {
  const me = state.me;
  if (!me || $('win-loja').hidden || !$('shopStatus')) return;
  const inPort = me.port === 1;
  $('shopStatus').className = 'shop-status ' + (inPort ? 'ok' : 'away');
  $('shopStatus').innerHTML = (inPort ? '⚓ Você está no porto. A loja está aberta.' : '⛵ Volte ao porto para comprar.')
    + `<span class="gold">${coin(me.gold)}</span>`;

  for (const it of SHOP_ITEMS) {
    const row = document.querySelector<HTMLElement>(`[data-stock="${it.key}"]`)!;
    row.querySelector('[data-have]')!.textContent = String(me.stock[it.key]);
    row.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      const price = it.price * Number(b.dataset.buy);
      b.disabled = !inPort || me.gold < price;
      b.title = !inPort ? 'Só dentro do porto' : me.gold < price ? `Faltam ${price - me.gold} de ouro` : '';
    });
  }
  for (const k of UPGRADE_KEYS) {
    const row = document.querySelector<HTMLElement>(`[data-up="${k}"]`)!;
    const lvl = me.up[k], max = upgradeMax(k), price = UPGRADES[k].costs[lvl];
    row.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < lvl));
    const b = row.querySelector<HTMLButtonElement>('[data-upgrade]')!;
    if (price == null) { b.innerHTML = 'Máximo'; b.disabled = true; b.title = ''; continue; }
    b.innerHTML = `Nível ${lvl + 1}/${max}<span>${coin(price)}</span>`;
    b.disabled = !inPort || me.gold < price;
    b.title = !inPort ? 'Só dentro do porto' : me.gold < price ? `Faltam ${price - me.gold} de ouro` : '';
  }
}
