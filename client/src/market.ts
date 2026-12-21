// Mercado dos capitães (janela): anúncios abertos, vender do porão e o balcão.
// O servidor confere porto, estoque, ouro e preço; aqui só mostramos e pedimos.
import { MARKET, SHOP_ITEMS, STOCK_KEYS, marketNet, type MarketSnap, type StockKey } from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';
import { applySearch, attachSearch } from './search.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const coin = (n: number) => `<span class="coin"></span> ${fmt(n)}`;
const nameOf = (k: StockKey) => SHOP_ITEMS.find((i) => i.key === k)?.name ?? k;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

let snap: MarketSnap | null = null;

export function setMarket(m: MarketSnap) { snap = m; renderMarket(); }
export function openMarket() { send({ type: 'market', action: 'list' }); renderMarket(); }

export function renderMarket() {
  const me = state.me;
  if (!me || $('win-mercado').hidden) return;
  const inPort = me.port === 1, p = snap?.pending;
  const pendItems = p ? (Object.entries(p.items) as [StockKey, number][]) : [];
  const has = STOCK_KEYS.filter((k) => me.stock[k] > 0);
  const sel = ($('mkItem') as HTMLSelectElement | null)?.value;
  const qty = ($('mkQty') as HTMLInputElement | null)?.value ?? '10', price = ($('mkPrice') as HTMLInputElement | null)?.value ?? '1000';
  $('marketBody').innerHTML = `
    <div class="shop-status ${inPort ? 'ok' : 'away'}">${inPort ? '⚓ Mercado aberto: compre, venda e recolha no porto.' : '⛵ Volte ao porto para negociar.'}
      <span class="gold">${coin(me.gold)}</span></div>
    <h4>Balcão</h4>
    <div class="shop-row"><div class="shop-info"><small>${p && (p.gold || pendItems.length)
      ? `Esperando você: ${[p.gold ? `${coin(p.gold)} de ${p.sold} venda${p.sold === 1 ? '' : 's'}` : '', ...pendItems.map(([k, n]) => `${n} ${esc(nameOf(k))}`)].filter(Boolean).join(' · ')}`
      : 'Nada esperando. Quando alguém comprar um anúncio seu, o ouro fica aqui (o porto fica com ' + Math.round(MARKET.tax * 100) + '%).'}</small></div>
      <div class="shop-buy"><button class="shop-btn" id="mkCollect" ${inPort && p && (p.gold || pendItems.length) ? '' : 'disabled'}>Recolher</button></div></div>
    <h4>Vender do porão</h4>
    <div class="mk-sell">
      <select id="mkItem">${has.map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(nameOf(k))} (${me.stock[k]})</option>`).join('') || '<option value="">Porão vazio</option>'}</select>
      <label>Qtd <input id="mkQty" type="number" min="1" value="${esc(qty)}"></label>
      <label>Preço <input id="mkPrice" type="number" min="1" max="${MARKET.maxPrice}" value="${esc(price)}"></label>
      <button class="shop-btn" id="mkSell" ${inPort && has.length ? '' : 'disabled'}>Anunciar</button>
      <small id="mkNet"></small>
    </div>
    <h4>Anúncios (${snap?.list.length ?? 0})</h4>
    ${snap ? snap.list.map((l) => `<div class="shop-row${l.mine ? ' done' : ''}">
        <div class="shop-info"><b>${l.qty} × ${esc(nameOf(l.item))}</b><small>${l.mine ? 'Seu anúncio' : `de ${esc(l.seller)}`} · vence em ${Math.max(1, Math.ceil((l.until - Date.now()) / 86400e3))} dia(s)</small></div>
        <div class="shop-buy">${l.mine ? `<button class="shop-btn" data-mkcancel="${l.id}">Retirar<span>${coin(l.price)}</span></button>`
          : `<button class="shop-btn" data-mkbuy="${l.id}" ${inPort && me.gold >= l.price ? '' : 'disabled'}>Comprar<span>${coin(l.price)}</span></button>`}</div></div>`).join('') || '<p class="shop-note">Nenhum anúncio aberto.</p>'
      : '<p class="shop-note">Carregando…</p>'}
    <p class="shop-note">Até ${MARKET.maxListings} anúncios por capitão; vencem em ${MARKET.days} dias e os itens voltam ao balcão.</p>`;
  const net = () => { const v = Math.floor(Number(($('mkPrice') as HTMLInputElement).value) || 0); $('mkNet').textContent = v > 0 ? `Você recebe ${fmt(marketNet(v))} de ouro.` : ''; };
  $('mkPrice').oninput = net; net();
  applySearch($('marketBody'));
}

export function initMarket() {
  attachSearch($('marketBody'), 'Buscar anúncio ou vendedor…');
  $('marketBody').addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('#mkCollect')) { send({ type: 'market', action: 'collect' }); return; }
    if (el.closest('#mkSell')) {
      const item = ($('mkItem') as HTMLSelectElement).value as StockKey;
      if (!item) return;
      send({ type: 'market', action: 'sell', item, qty: Math.floor(Number(($('mkQty') as HTMLInputElement).value)), price: Math.floor(Number(($('mkPrice') as HTMLInputElement).value)) });
      return;
    }
    const b = el.closest<HTMLButtonElement>('[data-mkbuy]');
    if (b && !b.disabled) { send({ type: 'market', action: 'buy', id: Number(b.dataset.mkbuy) }); return; }
    const c = el.closest<HTMLButtonElement>('[data-mkcancel]');
    if (c) send({ type: 'market', action: 'cancel', id: Number(c.dataset.mkcancel) });
  });
}
