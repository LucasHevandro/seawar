// Mercado dos capitães. O servidor confere tudo e grava vendedor e comprador
// na mesma transação do anúncio, para nenhum item nascer nem sumir.
import {
  MARKET, MAX_STOCK, SHOP_ITEMS, STOCK_KEYS, listingBlock, marketNet, tradable, type MarketSort,
  type MarketListing, type MarketPending, type MarketSnap, type ServerMsg, type StockKey,
} from '@seawar/shared';
import type { MarketRow, Progress, Repo } from '../db/repo.ts';
import type { PlayerShip } from './world.ts';

export interface MarketHooks {
  online(accountId: number): PlayerShip | undefined;
  send(p: PlayerShip, msg: ServerMsg): void;
  /** o progresso mudou (gravar depois) */
  changed(p: PlayerShip): void;
  /** retrato do capitão para gravar agora */
  progress(p: PlayerShip): Progress;
  inPort(p: PlayerShip): boolean;
  now?(): number;
  /** fila da conta: uma gravação por vez, na ordem dos pedidos */
  order?(accountId: number, fn: () => Promise<void>): Promise<void>;
}

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
interface Query { q: string; item?: StockKey; sort: MarketSort; page: number }

const NAMES: Record<StockKey, string> = {
  corrente: 'balas de corrente', brasa: 'balas de brasa', peconha: 'balas de peçonha', sangria: 'balas sangradoras', presa: 'balas de presa',
  geada: 'balas de geada', centelha: 'balas de centelha', lastro: 'balas de lastro', kit: 'kits de reparo', mina: 'minas', foguete: 'foguetes',
  escudo: 'escudos', amuleto: 'amuletos de coral', fumaca: 'bombas de fumaça', sino: 'sinos das marés', gelo: 'correntes de gelo', polvora: 'sacos de pólvora',
  placa: 'placas de blindagem', marujo: 'marujos', sabre: 'sabres', bilhete: 'bilhetes das Brumas', arpao: 'arpões', medalhao: 'medalhões do Motim',
};
export const itemText = (k: StockKey, n: number) => `${n} ${NAMES[k]}`;
const fmt = (n: number) => n.toLocaleString('pt-BR');

export class MarketService {
  /** capitães com um pedido em andamento (evita clique duplo) */
  private busy = new Set<number>();
  private lastExpire = 0;
  /** última busca de cada capitão: a lista volta igual depois de comprar ou vender */
  private queries = new WeakMap<PlayerShip, Query>();
  constructor(private repo: Repo, private hooks: MarketHooks) {}
  private now() { return this.hooks.now?.() ?? Date.now(); }
  private say(p: PlayerShip, text: string, kind?: 'good' | 'bad') { this.hooks.send(p, { type: 'notice', text, ...(kind ? { kind } : {}) }); }

  async snap(p: PlayerShip): Promise<MarketSnap> {
    const f = this.queries.get(p) ?? { q: '', sort: 'novo', page: 0 }, q = norm(f.q);
    const text = q ? { items: STOCK_KEYS.filter((k) => norm(`${SHOP_ITEMS.find((i) => i.key === k)?.name ?? ''} ${NAMES[k]}`).includes(q)), seller: f.q } : undefined;
    const find = (page: number) => this.repo.marketOpen({ limit: MARKET.show, offset: page * MARKET.show, sort: f.sort, item: f.item, text });
    let page = f.page, { rows, total } = await find(page);
    if (!rows.length && page > 0) { page = f.page = Math.max(0, Math.ceil(total / MARKET.show) - 1); ({ rows, total } = await find(page)); } // a página esvaziou
    const list: MarketListing[] = rows.map((r) => ({ id: r.id, seller: r.sellerName, item: r.item, qty: r.qty, price: r.price,
      until: r.createdAt + MARKET.days * 86400e3, ...(r.seller === p.accountId ? { mine: 1 as const } : {}) }));
    return { list, total, page, pending: summary(await this.repo.marketPending(p.accountId)), history: await this.repo.marketTrades(p.accountId, MARKET.history) };
  }
  /** Lista com outra busca, ordem ou página. */
  async search(p: PlayerShip, m: { q?: unknown; item?: unknown; sort?: unknown; page?: unknown }) {
    const page = Math.floor(Number(m.page));
    this.queries.set(p, { q: typeof m.q === 'string' ? m.q.trim().slice(0, 40) : '', sort: m.sort === 'preco' || m.sort === 'unidade' ? m.sort : 'novo',
      page: page > 0 && page < 10_000 ? page : 0, ...(tradable(m.item) ? { item: m.item } : {}) });
    await this.sendSnap(p);
  }
  async sendSnap(p: PlayerShip) { this.hooks.send(p, { type: 'market', market: await this.snap(p) }); }

  /** O balcão mudou sem o capitão pedir (venda, vencimento): atualiza a janela de quem já abriu o mercado. */
  private async refresh(p: PlayerShip) { if (this.queries.has(p)) await this.sendSnap(p); }

  /** Um pedido por vez para cada capitão; depois manda a lista nova. */
  private async run(p: PlayerShip, fn: () => Promise<void>) {
    if (this.busy.has(p.accountId)) return;
    this.busy.add(p.accountId);
    const order = this.hooks.order ?? ((_id: number, f: () => Promise<void>) => f());
    // quem saiu do jogo enquanto esperava a vez não negocia mais
    try { await order(p.accountId, async () => { if (this.hooks.online(p.accountId) === p) await fn(); }); await this.sendSnap(p); } finally { this.busy.delete(p.accountId); }
  }

  sell(p: PlayerShip, item: unknown, qty: number, price: number) {
    return this.run(p, async () => {
      if (!this.hooks.inPort(p)) { this.say(p, 'O mercado fica no porto.', 'bad'); return; }
      const why = listingBlock(item, qty, price);
      if (why) { this.say(p, why, 'bad'); return; }
      const k = item as StockKey;
      if (p.stock[k] < qty) { this.say(p, `Você só tem ${itemText(k, p.stock[k])}.`, 'bad'); return; }
      if (await this.repo.marketCount(p.accountId) >= MARKET.maxListings) { this.say(p, `No máximo ${MARKET.maxListings} anúncios abertos.`, 'bad'); return; }
      p.stock[k] -= qty;
      try {
        await this.repo.marketAdd({ seller: p.accountId, sellerName: p.name, item: k, qty, price, createdAt: this.now() }, this.hooks.progress(p));
      } catch (e) { p.stock[k] += qty; throw e; }
      this.hooks.changed(p);
      this.say(p, `Anúncio aberto: ${itemText(k, qty)} por ${fmt(price)} de ouro.`, 'good');
    });
  }

  buy(p: PlayerShip, id: number) {
    return this.run(p, async () => {
      if (!this.hooks.inPort(p)) { this.say(p, 'O mercado fica no porto.', 'bad'); return; }
      const row = Number.isInteger(id) ? await this.repo.marketGet(id) : null;
      if (row?.state !== 'open') { this.say(p, 'Esse anúncio já não está aberto.', 'bad'); return; }
      if (row.seller === p.accountId) { this.say(p, 'Esse anúncio é seu: tire-o pela lista.', 'bad'); return; }
      if (p.gold < row.price) { this.say(p, `Faltam ${fmt(row.price - p.gold)} de ouro.`, 'bad'); return; }
      if (p.stock[row.item] + row.qty > MAX_STOCK) { this.say(p, 'Porão cheio para esse item.', 'bad'); return; }
      p.gold -= row.price; p.stock[row.item] += row.qty;
      let ok: MarketRow | null = null;
      try { ok = await this.repo.marketBuy(id, this.hooks.progress(p), this.now()); } finally {
        if (!ok) { p.gold += row.price; p.stock[row.item] -= row.qty; }
      }
      if (!ok) { this.say(p, 'Outro capitão comprou primeiro.', 'bad'); return; }
      this.hooks.changed(p);
      this.say(p, `Comprado de ${row.sellerName}: ${itemText(row.item, row.qty)} por ${fmt(row.price)} de ouro.`, 'good');
      const seller = this.hooks.online(row.seller);
      if (!seller) return;
      this.say(seller, `💰 ${p.name} comprou ${itemText(row.item, row.qty)}. Recolha ${fmt(marketNet(row.price))} de ouro no mercado do porto.`, 'good');
      await this.refresh(seller);
    });
  }

  cancel(p: PlayerShip, id: number) {
    return this.run(p, async () => {
      if (await this.repo.marketCancel(id, p.accountId)) this.say(p, 'Anúncio retirado: os itens esperam você no balcão do mercado.');
      else this.say(p, 'Esse anúncio já não está aberto.', 'bad');
    });
  }

  collect(p: PlayerShip) {
    return this.run(p, async () => {
      if (!this.hooks.inPort(p)) { this.say(p, 'O balcão do mercado fica no porto.', 'bad'); return; }
      const rows = await this.repo.marketPending(p.accountId);
      if (!rows.length) { this.say(p, 'Nada esperando no balcão.'); return; }
      const sum = summary(rows);
      for (const [k, n] of Object.entries(sum.items) as [StockKey, number][]) {
        if (p.stock[k] + n > MAX_STOCK) { this.say(p, `Porão cheio para ${NAMES[k]}: use ou venda antes de recolher.`, 'bad'); return; }
      }
      const apply = (sign: 1 | -1) => {
        p.gold += sign * sum.gold;
        for (const [k, n] of Object.entries(sum.items) as [StockKey, number][]) p.stock[k] += sign * n;
      };
      apply(1);
      let ok = false;
      try { ok = await this.repo.marketCollect(p.accountId, rows.map((r) => r.id), this.hooks.progress(p)); } finally { if (!ok) apply(-1); }
      if (!ok) { this.say(p, 'O balcão mudou enquanto você recolhia. Tente de novo.', 'bad'); return; }
      this.hooks.changed(p);
      const parts = [sum.gold ? `${fmt(sum.gold)} de ouro (${sum.sold} venda${sum.sold === 1 ? '' : 's'}, já sem a taxa do porto)` : '',
        ...(Object.entries(sum.items) as [StockKey, number][]).map(([k, n]) => itemText(k, n))].filter(Boolean);
      this.say(p, `Recolhido no balcão: ${parts.join(', ')}.`, 'good');
    });
  }

  /** Vence os anúncios antigos (uma vez por minuto). */
  async tick() {
    const now = this.now();
    if (now - this.lastExpire < 60_000) return;
    this.lastExpire = now;
    for (const id of new Set(await this.repo.marketExpire(now - MARKET.days * 86400e3))) {
      const p = this.hooks.online(id);
      if (!p) continue;
      this.say(p, `Um anúncio seu venceu depois de ${MARKET.days} dias: os itens esperam no balcão do mercado.`);
      await this.refresh(p);
    }
  }
}

/** Soma do que espera no balcão. */
function summary(rows: MarketRow[]): MarketPending {
  const out: MarketPending = { gold: 0, items: {}, sold: 0 };
  for (const r of rows) {
    if (r.state === 'sold') { out.gold += marketNet(r.price); out.sold++; }
    else if (r.state === 'back') out.items[r.item] = (out.items[r.item] ?? 0) + r.qty;
  }
  return out;
}
