// Dados que não podem se perder nem vazar: prêmios, mercado, sessões e a posição dos capitães.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { MARKET, PVP, RADAR_RADIUS, type MarketSnap, type RankEntry } from '@seawar/shared';
import { alertOwner } from '../src/alerta.ts';
import { config } from '../src/config.ts';
import { startServer, until, wait, type Client } from './apoio.ts';

const lastMarket = (c: Client) => c.got.flatMap((m) => (m.type === 'market' ? [m.market] : [])).at(-1) as MarketSnap;

test('prêmio da liga: ou é entregue e gravado, ou continua na fila', async () => {
  const g = await startServer(), acc = await g.register('Campeao');
  await g.repo.addLeaguePoints('2026-01', acc.id, 500, '2026-01-05');
  await g.repo.closeSeason('2026-01', [{ accountId: acc.id, pearls: 40, dobrao: 7, insignia: 2, text: 'Prêmio.' }], 1);
  await assert.rejects(g.repo.takeLeagueRewards(acc.id, () => { throw new Error('caiu'); }));
  const c = await g.enter(acc);
  await until(() => c.ship.pearls === 40, 'receber');
  await until(() => c.got.some((m) => m.type === 'notice' && /Prêmio/.test(m.text)), 'aviso');
  assert.equal((await g.repo.getProgress(acc.id))!.pearls, 40, 'já gravado, sem esperar o próximo salvamento');
  assert.deepEqual([c.ship.coins.dobrao, c.ship.coins.insignia], [7, 2]);
  assert.deepEqual(await g.repo.takeLeagueRewards(acc.id), []);
  await g.end();
});

test('mercado: busca por item ou vendedor, ordem, páginas e histórico', async () => {
  const g = await startServer(), a = await g.join('Ana_Vende'), b = await g.join('Beto');
  const ask = async (q: object) => { await b.send({ type: 'market', action: 'list', ...q }); await wait(10); return lastMarket(b); };
  const p = (await g.repo.getProgress(a.id))!;
  for (let i = 0; i < MARKET.show + 5; i++) await g.repo.marketAdd({ seller: a.id, sellerName: a.ship.name, item: 'kit', qty: 1, price: 100 + i, createdAt: Date.now() + i }, p);
  await g.repo.marketAdd({ seller: a.id, sellerName: a.ship.name, item: 'mina', qty: 10, price: 50, createdAt: Date.now() }, p);
  let m = await ask({});
  assert.deepEqual([m.total, m.list.length, m.page], [MARKET.show + 6, MARKET.show, 0]);
  assert.equal((await ask({ page: 1 })).list.length, 6);
  assert.equal((await ask({ page: 99 })).page, 1); // volta à última
  assert.equal((await ask({ sort: 'unidade' })).list[0]!.item, 'mina');
  assert.equal((await ask({ q: 'MINA' })).total, 1);
  assert.equal((await ask({ q: 'ana_v' })).total, MARKET.show + 6);
  assert.equal((await ask({ q: '%' })).total, 0); // curinga não é aceito
  m = await ask({ item: 'mina' });
  b.ship.gold = 1000;
  await b.send({ type: 'market', action: 'buy', id: m.list[0]!.id }); await wait(20);
  m = lastMarket(b);
  assert.equal(m.total, 0); // a busca continua valendo
  assert.deepEqual(m.history.map((h) => [h.item, h.qty, h.price, h.sold, h.other]), [['mina', 10, 50, false, 'Ana_Vende']]);
  await a.send({ type: 'market', action: 'list' }); await wait(10);
  assert.deepEqual(lastMarket(a).history.map((h) => [h.sold, h.other]), [[true, 'Beto']]);
  await g.end();
});

test('sair da conta fecha o jogo aberto; "sair dos outros aparelhos" poupa só este', async () => {
  const g = await startServer(), a = await g.join('Viajado');
  const other = await g.auth.login('Viajado', 'navegar1');
  assert.ok(other.ok);
  let code = 0;
  a.ws.on('close', (n) => { code = n; });
  if (other.ok) await g.auth.logout(other.token); // outra sessão: não mexe nesta
  await wait(30);
  assert.equal(code, 0);
  const again = await g.auth.login('Viajado', 'navegar1');
  if (again.ok) {
    assert.equal((await fetch(`${g.url}/api/logout-others`, { method: 'POST', headers: { Authorization: `Bearer ${again.token}` } })).status, 200);
    await until(() => code === 4003, 'fechar a janela da outra sessão');
    assert.ok(await g.auth.accountForToken(again.token));
  }
  assert.equal(await g.auth.accountForToken(a.token), null);
  await g.end();
});

test('a carta não entrega onde estão os capitães distantes; o ranking vem sem posição', async () => {
  const g = await startServer(), a = await g.join('Espiao'), b = await g.join('Longe');
  const snaps = () => a.got.flatMap((m) => (m.type === 'snap' ? [m] : []));
  const chart = async () => { a.got.length = 0; for (let i = 0; i < 10; i++) g.game.tick(); await until(() => snaps().some((s) => s.mini), 'carta'); return snaps().find((s) => s.mini)!; };
  let s = await chart();
  assert.equal(s.mini!.length, 1);
  assert.deepEqual((s.rank as RankEntry[]).map((r) => r.n).sort(), ['Espiao', 'Longe']);
  assert.ok(!('x' in s.rank![0]!));
  Object.assign(b.ship, { x: a.ship.x > 3500 ? 200 : a.ship.x + RADAR_RADIUS + 300 });
  Object.assign(a.ship, { hp: a.ship.maxHp }); Object.assign(b.ship, { hp: b.ship.maxHp });
  s = await chart();
  assert.deepEqual(s.mini, []);
  assert.equal(s.rank, undefined, 'ranking igual não é reenviado');
  a.ship.clanId = b.ship.clanId = 7;
  assert.equal((await chart()).mini![0]![3], 1);
  await g.end();
});

test('excesso de comandos avisa em vez de sumir calado', async () => {
  const g = await startServer(), a = await g.join('Apressado');
  await a.send(...Array.from({ length: 50 }, () => ({ type: 'stop' })));
  assert.equal(a.got.filter((m) => m.type === 'notice' && /Muitos comandos/.test(m.text)).length, 1);
  await g.end();
});

test('aviso ao dono: um por assunto a cada 10 minutos, e só com endereço configurado', async () => {
  const got: string[] = [], srv = http.createServer((q, r) => { q.on('data', (d) => got.push(String(d))); q.on('end', () => r.end()); });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  assert.equal(await alertOwner('teste', 'nada'), false);
  config.alertWebhook = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  assert.equal(await alertOwner('teste', 'banco', 1e6), true);
  assert.equal(await alertOwner('teste', 'banco', 1e6 + 60_000), false);
  assert.equal(await alertOwner('teste', 'banco', 1e6 + 11 * 60_000), true);
  assert.equal(got.length, 2);
  config.alertWebhook = '';
  srv.close(); srv.closeAllConnections();
});

test('abates antigos entre capitães são esquecidos quando deixam de contar', async () => {
  const g = await startServer(), w = g.game.world, recent = (w as unknown as { pvpRecent: Map<string, number> }).pvpRecent;
  g.game.tick();
  recent.set('1:2', w.time); recent.set('3:4', w.time - PVP.repeatCooldown);
  w.shared.time += 61;
  g.game.tick();
  assert.deepEqual([...recent.keys()], ['1:2']);
  await g.end();
});

test('salvar muitos capitães não para o servidor: a vez volta entre um e outro', async () => {
  const g = await startServer(), save = g.repo.saveProgress.bind(g.repo);
  for (const n of ['Ana_1', 'Bia_2', 'Caio_3']) await g.join(n);
  const order: string[] = [];
  g.repo.saveProgress = async (p) => { order.push('grava'); setImmediate(() => order.push('mar')); return save(p); };
  const dirty = (g.game as unknown as { dirty: Set<unknown> }).dirty;
  for (const p of g.players()) dirty.add(p);
  await g.game.flush();
  g.repo.saveProgress = save;
  assert.deepEqual(order, ['grava', 'mar', 'grava', 'mar', 'grava', 'mar']);
  await g.end();
});

test('mercado: quem está com a janela aberta vê a venda no balcão na hora', async () => {
  const g = await startServer(), a = await g.join('Vende_1'), b = await g.join('Compra_1');
  a.ship.stock.kit = 3; b.ship.gold = 5000;
  await a.send({ type: 'market', action: 'list' }, { type: 'market', action: 'sell', item: 'kit', qty: 3, price: 1000 });
  const pending = () => a.got.filter((m) => m.type === 'market').at(-1)?.market.pending.gold;
  await until(() => pending() === 0 && a.ship.stock.kit === 0, 'anúncio aberto');
  await b.send({ type: 'market', action: 'buy', id: 1 });
  await until(() => pending() === 950, 'balcão atualizado');
  await g.end();
});
