// Conexões: cair em combate, conexão morta, limite por endereço e o tamanho dos snapshots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CENTER, joinShip, type ShipSnap } from '@seawar/shared';
import { config } from '../src/config.ts';
import { startServer, until, wait } from './apoio.ts';

test('fechar a aba em combate deixa o navio no mar; quem volta retoma o mesmo navio', async () => {
  const g = await startServer(), a = await g.join('Fujao');
  Object.assign(a.ship, { x: CENTER.x, y: CENTER.y - 1500, combatT: 4, destX: 10, destY: 10 });
  a.ws.close();
  await until(() => a.ship.destX === null, 'parar o navio');
  assert.deepEqual(g.players(), [a.ship]);
  a.ship.gold = 123; // continua valendo enquanto está no mar
  const b = await g.enter(a);
  assert.equal(b.ship, a.ship);
  Object.assign(b.ship, { combatT: 4, destX: 10, destY: 10 });
  b.ws.close();
  await until(() => b.ship.destX === null, 'parar o navio de novo');
  for (let i = 0; i < 20; i++) g.game.tick();
  assert.equal(g.players().length, 1);
  b.ship.combatT = 0;
  g.game.tick();
  assert.equal(g.players().length, 0);
  await wait(20);
  assert.equal((await g.repo.getProgress(a.id))!.gold, 123);
  await g.end();
});

test('fora de combate o navio sai na hora', async () => {
  const g = await startServer(), a = await g.join('Calmo');
  a.ws.close();
  await until(() => g.players().length === 0, 'sair do mar');
  await g.end();
});

test('conexão que não responde ao ping cai; a que responde fica', async () => {
  const g = await startServer(), a = await g.join('Vivo'), b = await g.join('Dormindo');
  b.ws.pong = () => {}; (b.ws as unknown as { _receiver: { removeAllListeners(e: string): void } })._receiver.removeAllListeners('ping');
  g.game.pingAll(); await wait(60); g.game.pingAll(); await wait(60);
  assert.deepEqual(g.players(), [a.ship]);
  await g.end();
});

test('limite de conexões por endereço', async () => {
  const g = await startServer(), max = config.maxConnsPerIp;
  config.maxConnsPerIp = 2;
  const a = await g.join('Primeiro'); await g.join('Dois');
  const c = await g.open();
  let code = 0;
  c.on('close', (n) => { code = n; });
  await until(() => code === 4429, 'recusar a terceira');
  a.ws.close();
  await wait(50);
  await g.join('Tres');
  config.maxConnsPerIp = max;
  await g.end();
});

test('snapshot: o que não mudou não viaja, e o cliente remonta o navio inteiro', async () => {
  const g = await startServer(), a = await g.join('Olheiro'), b = await g.join('Vizinho');
  const known = new Map<number, ShipSnap>();
  let last: Extract<(typeof a.got)[number], { type: 'snap' }> | undefined;
  a.ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type !== 'snap') return;
    last = m;
    const now = new Set<number>();
    for (const w of last!.ships) { const s = joinShip(w, known.get(typeof w === 'number' ? w : w.id)); assert.ok(s, 'sempre dá para remontar'); known.set(s.id, s); now.add(s.id); }
    for (const id of known.keys()) if (!now.has(id)) known.delete(id);
  });
  const step = async () => { last = undefined; g.game.tick(); await until(() => !!last, 'snapshot'); };
  const same = () => assert.deepEqual(known.get(b.ship.id), JSON.parse(JSON.stringify(g.game.world.pack(b.ship))));
  await step(); same();
  await step(); same();
  assert.ok(last!.ships.includes(b.ship.id), 'parado: vai só o id');
  b.ship.slowT = 5; b.ship.gold = 9; g.game.world.commandMove(b.ship, b.ship.x + 300, b.ship.y); await step(); same();
  assert.equal(known.get(b.ship.id)!.sl, 1);
  b.ship.slowT = 0; b.ship.level = 7; await step(); same();
  assert.deepEqual([known.get(b.ship.id)!.sl, known.get(b.ship.id)!.lv], [0, 7]);
  await g.end();
});

test('cair no meio de uma expedição: em combate o navio fica lá; depois sai, e o progresso fica salvo no banco', async () => {
  const g = await startServer(), a = await g.join('Coveiro');
  type Inner = { online: Map<number, unknown>; openBonus(s: unknown, crew: unknown[], key: string): void; sea(s: unknown): { map: { key: string }; run: { wave: number; st: string } | null } };
  const game = g.game as unknown as Inner;
  game.openBonus(a.ship, [a.ship], 'naufragios');
  const w = game.sea(a.ship); w.run!.wave = 5; w.run!.st = 'pausa';
  a.ship.combatT = 4;
  a.ws.close(); await wait(60);
  assert.equal(game.sea(a.ship).map.key, 'naufragios', 'fechar a aba não tira o navio da luta');
  const b = await g.enter(a);
  assert.equal(game.online.get(a.id), a.ship, 'volta ao mesmo navio');
  a.ship.combatT = 0;
  b.ws.close();
  await until(() => !game.online.size, 'sair da expedição');
  await wait(40);
  const saved = (await g.repo.getProgress(a.id))!;
  assert.equal(saved.missions.runs!.naufragios!.w, 5);
  assert.equal(saved.sea, 'principal');
  const c = await g.enter(a);
  assert.equal(c.ship.missions.runs!.naufragios!.w, 5);
  await g.end();
});
