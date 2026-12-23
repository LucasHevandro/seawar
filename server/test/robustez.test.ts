// O que nenhum jogador pode causar: derrubar o servidor, comprar sem ouro, duplicar o navio
// ou fazer outro capitão perder o progresso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, SHIP_MODELS, isAmmoKey, isBonusKey, isExtId, isMissionKey, isShipKey, isSkillKey, isCannonKey, isRigKey, isRigSlot } from '@seawar/shared';
import { settle, startServer, until, wait } from './apoio.ts';

/** nomes que todo objeto do JavaScript tem, mas que não são itens do jogo */
const FAKE = ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf'];

test('nomes internos do JavaScript não passam por itens do jogo', () => {
  for (const k of FAKE) for (const is of [isShipKey, isCannonKey, isExtId, isMissionKey, isAmmoKey, isBonusKey, isSkillKey, isRigKey, isRigSlot]) assert.equal(is(k), false, k);
  assert.ok(isShipKey(Object.keys(SHIP_MODELS)[0]) && isMissionKey(Object.keys(MISSIONS)[0]));
});

test('pedidos malformados não derrubam o servidor nem mexem na carteira', async () => {
  const g = await startServer(), a = await g.join('Curioso');
  a.ship.level = 60; a.ship.gold = 5; a.ship.pearls = 3;
  const bad: unknown[] = [null, 1, 'x', [], {}, { type: 'nada' }, { type: 'constructor' }];
  for (const k of [...FAKE, null, 7, {}, { toString: 1 }]) {
    bad.push({ type: 'buyShip', model: k }, { type: 'switchShip', model: k }, { type: 'cannon', key: k, n: 1 }, { type: 'module', action: 'buy', key: k }, { type: 'module', action: 'fit', key: k, slot: 0 },
      { type: 'gear', action: 'extBuy', key: k }, { type: 'gear', action: 'extBuy', key: 'vigas1', n: k }, { type: 'gear', action: 'extUp', key: k, n: 1 }, { type: 'gear', action: 'cannonMelt', key: k, n: 1 }, { type: 'gear', action: 'cannonMelt', key: 'ferro', n: k }, { type: 'gear', action: 'cannonUp', key: k }, { type: 'gear', action: 'rigUp', key: k }, { type: 'tutor', on: k }, { type: 'equip', action: 'add', cat: 'proa', id: k },
      { type: 'hire', key: k, pay: 'gold' }, { type: 'hire', key: k, pay: 'pearls' }, { type: 'crew', action: 'recruit', key: k }, { type: 'trophy', key: k, on: true },
      { type: 'mission', action: 'accept', id: k }, { type: 'mission', action: 'claim', id: k }, { type: 'mission', action: 'abandon', id: k }, { type: 'bonus', action: 'enter', key: k }, { type: 'region', offer: k },
      { type: 'buy', item: k, packs: 1 }, { type: 'buy', item: 'kit', packs: k }, { type: 'upgrade', key: k }, { type: 'use', item: k }, { type: 'ammo', ammo: k }, { type: 'skill', key: k, n: 1 }, { type: 'skill', key: 'mira', n: k },
      { type: 'preset', action: 'use', slot: k }, { type: 'preset', action: k }, { type: 'preset', action: 'rename', slot: 0, name: k }, { type: 'preset', action: 'delete', slot: k }, { type: 'profile', avatar: k, fav: k }, { type: 'rename', name: k === 'constructor' ? 1 : null }, { type: 'equip', action: 'slots', ext: k, mod: k },
      { type: 'equip', action: 'fill', cat: k }, { type: 'equip', action: k, cat: 'gemas', id: k }, { type: 'equip', action: 'add', cat: 'conves', id: k }, { type: 'equip', action: 'add', cat: 'mascote', id: k }, { type: 'equip', action: 'add', cat: 'extensoes', id: k }, { type: 'equip', action: 'add', cat: 'canhoes', id: k }, { type: 'title', key: k }, { type: 'design', key: k }, { type: 'move', x: k, y: k }, { type: 'target', id: k },
      { type: 'chat', text: k }, { type: 'chat', ch: 'privado', text: 'a', to: k }, { type: 'market', action: 'sell', item: k, qty: 1, price: 1 }, { type: 'market', action: 'buy', id: k },
      { type: 'clan', action: 'create', name: k, tag: k, color: k }, { type: 'clan', action: 'war', tag: k }, { type: 'party', action: 'invite', id: k });
    for (const action of ['slotUp', 'pieceBuy', 'pieceUp', 'pieceFit', 'gemBuy', 'gemFuse', 'gemFit', 'petBuy', 'petUse']) bad.push({ type: 'oficina', action, deck: k, piece: k, gem: k, id: k, pet: k, slot: 0, where: 'ship' });
  }
  for (let i = 0; i < bad.length; i++) {
    if (i % 25 === 0) (await settle(a.ws), [...(g.game as unknown as { conns: Set<{ lastMsg: number }> }).conns].forEach((c) => { c.lastMsg = 0; })); // o limite por segundo não esconde nenhum
    a.ws.send(JSON.stringify(bad[i]));
  }
  await settle(a.ws);
  g.game.tick();
  assert.deepEqual([a.ship.gold, a.ship.pearls], [5, 3]);
  await g.game.flush();
  assert.equal((await g.repo.getProgress(a.id))!.gold, 5);
  // um erro inesperado dentro de um pedido também não derruba, e a carteira volta ao que era
  const old = g.game.world.commandBoard;
  g.game.world.commandBoard = (s) => { s.gold = NaN; throw new Error('falha de teste'); };
  await a.send({ type: 'board' });
  g.game.world.commandBoard = old;
  assert.equal(a.ship.gold, 5);
  await g.end();
});

test('mensagem grande demais ou quadro inválido, mesmo sem entrar, só fecha aquela conexão', async () => {
  const g = await startServer(), a = await g.join('Tranquilo'), ws = await g.open();
  let closed = false;
  ws.on('close', () => { closed = true; });
  ws.on('error', () => {});
  ws.send('x'.repeat(5000));
  await until(() => closed, 'fechar a conexão');
  await a.send({ type: 'stop' });
  assert.equal(g.players().length, 1);
  await g.end();
});

test('uma conta tem um navio só, por mais pedidos de entrada que mande', async () => {
  const g = await startServer(), acc = await g.register('Dupla');
  const all = await Promise.all([g.open(), g.open(), g.open()]);
  // o banco responde devagar, como num servidor remoto
  const get = g.repo.getProgress.bind(g.repo);
  g.repo.getProgress = async (id) => { await wait(10); return get(id); };
  for (const ws of all) for (let i = 0; i < 3; i++) ws.send(JSON.stringify({ type: 'auth', token: acc.token }));
  await wait(150);
  assert.equal(g.players().length, 1);
  assert.equal(all.filter((w) => w.readyState === w.OPEN).length, 1);
  all.forEach((w) => w.close());
  await until(() => g.players().length === 0, 'navio fora do mar');
  // fechar no meio da entrada não deixa navio fantasma
  const ws = await g.open();
  ws.send(JSON.stringify({ type: 'auth', token: acc.token }));
  await wait(3);
  ws.close();
  await wait(60);
  assert.equal(g.players().length, 0);
  await g.end();
});

test('falha ao gravar um capitão não perde os outros, e a gravação é tentada de novo', async () => {
  const g = await startServer(), a = await g.join('Azarado'), b = await g.join('Vizinho');
  await g.game.flush();
  const save = g.repo.saveProgress.bind(g.repo);
  let fail = true;
  g.repo.saveProgress = async (p) => { if (fail && p.accountId === a.id) throw new Error('disco cheio'); return save(p); };
  for (const c of [a, b]) { c.ship.gold = 100; await c.send({ type: 'buy', item: 'kit', packs: 1 }); }
  const kit = a.ship.stock.kit;
  await g.game.flush();
  assert.equal((await g.repo.getProgress(b.id))!.stock.kit, kit);
  // cai sem conseguir gravar: ao voltar, continua com o que tinha
  a.ship.gold = 77;
  a.ws.close();
  await until(() => g.players().length === 1, 'saída');
  await wait(10);
  const again = await g.enter(a);
  assert.equal(again.ship.gold, 77);
  fail = false;
  await g.game.flush();
  assert.equal((await g.repo.getProgress(a.id))!.gold, 77);
  await g.end();
});

test('mercado: se o capitão não pôde ser gravado, o anúncio também não é', async () => {
  const g = await startServer(), a = await g.join('Mercador');
  a.ship.stock.kit = 5;
  const p = (await g.repo.getProgress(a.id))!;
  await assert.rejects(g.repo.marketAdd({ seller: a.id, sellerName: 'Mercador', item: 'kit', qty: 2, price: 500, createdAt: 1 }, { ...p, gold: NaN }));
  assert.equal((await g.repo.marketOpen({ limit: 10 })).total, 0);
  await g.end();
});
