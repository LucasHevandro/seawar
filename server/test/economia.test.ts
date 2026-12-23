import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COINS, FESTA, IRON, MAPS, MARKET, REGION_SHOP, REPAIR, START_STOCK, TICK_RATE, listingBlock, marketNet, tradable, xpAt,
  type ServerMsg,
} from '@seawar/shared';
import { xpFor } from './niveis.ts';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { MarketService } from '../src/game/market.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: () => {}, to: () => {}, broadcast: () => {} };

async function setup() {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const world = new World(ev, false, MAPS.principal);
  const sent = new Map<number, ServerMsg[]>();
  const online = new Map<number, PlayerShip>();
  let clock = Date.now();
  const market = new MarketService(repo, {
    online: (id) => online.get(id), send: (p, m) => { sent.set(p.accountId, [...(sent.get(p.accountId) ?? []), m]); },
    changed: () => {}, now: () => clock,
    progress: (p) => ({ accountId: p.accountId, gold: p.gold, kills: 0, deaths: 0, xp: p.xp, stock: { ...p.stock }, color: '#fff',
      shipModel: 'sloop', fleet: ['sloop'], pvpKills: 0, sea: 'principal', pearls: 0,
      skills: { ranks: {} }, missions: { active: {}, done: [] } }),
  });
  const captain = async (name: string) => {
    const r = await auth.register(name, 'senha-de-teste-1');
    if (!r.ok) throw new Error('conta');
    const p = world.addPlayer({ accountId: r.account.id, name, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
      missions: { active: {}, done: [] }, gold: 10_000, kills: 0, deaths: 0, xp: xpFor(10), stock: { ...START_STOCK, kit: 20 } });
    const h = world.map.spawn;
    Object.assign(p, { x: h.x, y: h.y });
    online.set(p.accountId, p);
    return p;
  };
  const said = (p: PlayerShip) => (sent.get(p.accountId) ?? []).flatMap((m) => (m.type === 'notice' ? [m.text] : []));
  const lastSnap = (p: PlayerShip) => (sent.get(p.accountId) ?? []).flatMap((m) => (m.type === 'market' ? [m.market] : [])).at(-1)!;
  return { repo, world, market, captain, said, lastSnap, online, tick: (ms: number) => { clock += ms; } };
}

test('mercado: regras de anúncio e a taxa', () => {
  assert.match(listingBlock('nada', 1, 10)!, /não vai ao mercado/);
  assert.match(listingBlock('kit', 0, 10)!, /Quantidade/);
  assert.match(listingBlock('kit', 1, 0)!, /Preço/);
  assert.equal(listingBlock('kit', 5, 100), null);
  assert.equal(marketNet(1000), 1000 - 1000 * MARKET.tax);
  assert.equal(marketNet(1), 0); // o mercado arredonda a taxa para cima
});

test('mercado: anunciar tira do porão; outro compra; o vendedor recolhe o ouro menos a taxa', async () => {
  const { repo, market, captain, said, lastSnap } = await setup();
  const ana = await captain('Ana'), beto = await captain('Beto');
  await market.sell(ana, 'kit', 5, 1000);
  assert.equal(ana.stock.kit, 15);
  assert.equal(lastSnap(ana).list.length, 1);
  assert.equal(lastSnap(ana).list[0]!.mine, 1);
  // o porão do vendedor já foi gravado junto com o anúncio
  assert.equal((await repo.getProgress(ana.accountId))!.stock.kit, 15);

  const id = lastSnap(ana).list[0]!.id;
  await market.buy(ana, id);
  assert.match(said(ana).at(-1)!, /é seu/);
  await market.buy(beto, id);
  assert.equal(beto.gold, 10_000 - 1000);
  assert.equal(beto.stock.kit, 25);
  assert.equal((await repo.getProgress(beto.accountId))!.gold, 9000);
  assert.ok(said(ana).some((t) => /Beto comprou 5 kits/.test(t)));
  await market.buy(beto, id); // de novo: já vendido
  assert.match(said(beto).at(-1)!, /já não está aberto/);
  assert.equal(beto.gold, 9000);

  await market.collect(ana);
  assert.equal(ana.gold, 10_000 + marketNet(1000));
  assert.equal((await repo.marketPending(ana.accountId)).length, 0);
  await market.collect(ana);
  assert.match(said(ana).at(-1)!, /Nada esperando/);
});

test('mercado: retirar e vencer devolvem os itens pelo balcão; limite de anúncios; de qualquer lugar', async () => {
  const { market, captain, said, lastSnap, tick } = await setup();
  const ana = await captain('Clara');
  await market.sell(ana, 'kit', 2, 50);
  await market.cancel(ana, lastSnap(ana).list[0]!.id);
  assert.equal(ana.stock.kit, 18);
  await market.collect(ana);
  assert.equal(ana.stock.kit, 20);

  for (let i = 0; i < MARKET.maxListings; i++) await market.sell(ana, 'kit', 1, 10);
  await market.sell(ana, 'kit', 1, 10);
  assert.match(said(ana).at(-1)!, /No máximo/);
  tick(MARKET.days * 86400e3 + 120_000);
  await market.tick();
  assert.ok(said(ana).some((t) => /venceu/.test(t)));
  await market.collect(ana);
  assert.equal(ana.stock.kit, 20);

  await market.sell(ana, 'kit', 999, 10);
  assert.equal(ana.stock.kit, 20);
});

test('fichas de festa: o Kraken paga a todos que dividem; a Barraca do Festival e o Salão da Liga ficam em todos os mares', () => {
  const world = new World(ev, false, MAPS.principal);
  const p = world.addPlayer({ accountId: 900, name: 'Festeiro', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [] }, gold: 0, kills: 0, deaths: 0, xp: xpFor(20), stock: { ...START_STOCK } });
  const k = world.spawnMonster('kraken', { x: 1200, y: 1200 });
  Object.assign(p, { x: 1300, y: 1200 });
  (world as unknown as { damage: (t: NpcShip, n: number, by: number, at: null) => void }).damage(k, k.hp + 1e6, p.id, null);
  world.tick();
  assert.ok(p.coins.ficha >= FESTA.kraken[0] && p.coins.ficha <= FESTA.kraken[1], `fichas ${p.coins.ficha}`);
  assert.ok(COINS.ficha.anyPort && COINS.insignia.anyPort);
  for (const c of ['ficha', 'insignia'] as const) assert.ok(Object.values(REGION_SHOP).some((o) => o.coin === c), c);
  // trocar na barraca, no Mar do Farol
  const h = world.map.spawn;
  Object.assign(p, { x: h.x, y: h.y });
  const before = p.coins.ficha;
  p.coins.ficha = 50;
  const tickets = p.stock.bilhete; // o saque do Kraken pode ter trazido bilhetes
  world.commandRegion(p, 'ficha_bilhetes');
  assert.equal(p.coins.ficha, 50 - REGION_SHOP.ficha_bilhetes.price);
  assert.equal(p.stock.bilhete, tickets + 2);
  assert.ok(before > 0);
});

// ---------- gastos de todo dia: bala de ferro e reparo ----------
const lone = (lvl: number, gold: number) => {
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false, MAPS.correntes);
  const p = world.addPlayer({ accountId: 77, name: 'Poupado', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [], tests: 8 }, gold, kills: 0, deaths: 0, xp: xpAt(lvl), stock: { ...START_STOCK } });
  return { world, p, notices, run: (s: number) => { for (let i = 0; i < s * TICK_RATE; i++) world.tick(); } };
};

test('bala de ferro: uma por canhão; no fim, para de atirar, e fora de combate a tripulação funde 10 salvas de graça', () => {
  const { world, p, notices, run } = lone(10, 0);
  const foe = world.spawnMonster('bucaneiro', { x: 3000, y: 3000 }); foe.maxHp = foe.hp = 1e9; foe.cooldown = 1e9;
  Object.assign(p, { x: 2800, y: 3000, maxHp: 1e9, hp: 1e9 });
  p.stock.ferro = p.bat.n + 5;
  world.commandTarget(p, foe.id); world.commandAttack(p, true);
  run(1); assert.equal(p.stock.ferro, 5);
  run(p.bat.cooldown); assert.equal(p.stock.ferro, 0, 'a última salva sai com o que resta');
  run(p.bat.cooldown + 0.5);
  assert.equal(p.attacking, false);
  assert.ok(notices.some((t) => /Sem balas de ferro/.test(t)));
  Object.assign(p, { x: 600, y: 600, combatT: 0 }); foe.x = foe.y = 6000;
  run(IRON.forge * IRON.salvos + 1);
  assert.equal(p.stock.ferro, p.bat.n * IRON.salvos);
  run(IRON.forge * 2); assert.equal(p.stock.ferro, p.bat.n * IRON.salvos, 'não passa da reserva');
  assert.equal(tradable('ferro'), false, 'bala de graça não vai ao mercado');
});

test('reparo: custa ouro pelo casco recuperado, é de graça até o nível 4 e nunca trava por falta de ouro', () => {
  const rich = lone(10, 10_000); rich.p.hp = rich.p.maxHp / 2;
  const lost = rich.p.maxHp - rich.p.hp;
  rich.world.commandRepair(rich.p); rich.run(20);
  assert.equal(rich.p.hp, rich.p.maxHp);
  assert.ok(Math.abs(10_000 - rich.p.gold - lost * REPAIR.goldPerHp) <= 1, String(rich.p.gold));
  assert.match(rich.notices.at(-1)!, /Reparo concluído por \d+ de ouro/);

  const young = lone(3, 10_000); young.p.hp = 1;
  young.world.commandRepair(young.p); young.run(20);
  assert.deepEqual([young.p.hp, young.p.gold], [young.p.maxHp, 10_000]);

  const poor = lone(10, 3); poor.p.hp = 1;
  poor.world.commandRepair(poor.p); poor.run(12);
  assert.equal(poor.p.gold, 0);
  assert.ok(poor.p.repairing && poor.p.hp > poor.p.maxHp * 0.3, 'segue, mais devagar');
  poor.run(30); assert.equal(poor.p.hp, poor.p.maxHp);
});
