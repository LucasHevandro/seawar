// Sair e voltar: o capitão reaparece de onde parou (servidor de verdade, por WebSocket).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { CENTER, ISLANDS, type ServerMsg } from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { GameServer } from '../src/net/game-server.ts';
import { createHttpServer } from '../src/net/http.ts';
import type { PlayerShip } from '../src/game/world.ts';

async function setup() {
  const repo = new SqliteRepo(':memory:'), auth = new AuthService(repo), game = new GameServer(repo, auth);
  await game.load();
  const http = createHttpServer(auth);
  game.attach(http);
  await new Promise<void>((r) => http.listen(0, r));
  const reg = await auth.register('Viajante', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) throw new Error('registro');
  const id = reg.account.id;
  const enter = () => new Promise<{ ws: WebSocket; ship: PlayerShip }>((ok, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws`);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', token: reg.token })));
    ws.on('error', fail);
    ws.on('message', (raw) => { const m = JSON.parse(String(raw)) as ServerMsg; if (m.type === 'welcome') ok({ ws, ship: game.world.ships.get(m.id) as PlayerShip }); });
  });
  const leave = async (ws: WebSocket, ship: PlayerShip) => {
    ws.close();
    for (let i = 0; i < 200 && game.world.ships.has(ship.id); i++) await new Promise((r) => setTimeout(r, 5));
    assert.ok(!game.world.ships.has(ship.id));
    await new Promise((r) => setTimeout(r, 10)); // a gravação
  };
  const end = async () => { await new Promise<void>((r) => { http.close(() => r()); http.closeAllConnections(); }); await repo.close(); };
  return { repo, game, id, enter, leave, end };
}
const OPEN = { x: CENTER.x, y: CENTER.y - 900 };

test('reconectar volta ao ponto onde o navio parou, com o casco como estava', async () => {
  const g = await setup();
  const a = await g.enter();
  assert.ok(Math.hypot(a.ship.x - CENTER.x, a.ship.y - CENTER.y) < 200); // conta nova nasce no meio do Mar do Farol
  Object.assign(a.ship, { ...OPEN, angle: 1.2, hp: a.ship.maxHp * 0.4 });
  await g.leave(a.ws, a.ship);
  const b = await g.enter();
  assert.deepEqual([b.ship.x, b.ship.y, b.ship.angle], [OPEN.x, OPEN.y, 1.2]);
  assert.ok(Math.abs(b.ship.hp / b.ship.maxHp - 0.4) < 0.02, 'reconectar não repara o navio');
  // entrar em outra janela derruba a primeira e também continua no ponto
  b.ship.x += 100;
  const c = await g.enter();
  assert.equal(c.ship.x, OPEN.x + 100);
  // desligar o servidor guarda o ponto de quem está conectado
  c.ship.y -= 50;
  await g.game.flushAll();
  assert.equal((await g.repo.getProgress(g.id))!.spot!.y, OPEN.y - 50);
  await g.leave(c.ws, c.ship);
  await g.end();
});

test('quem sai afundado volta pelo meio do mar; ponto que virou terra vai para a água', async () => {
  const g = await setup();
  const a = await g.enter();
  Object.assign(a.ship, { ...OPEN, hp: 0, dead: true });
  await g.leave(a.ws, a.ship);
  const b = await g.enter();
  assert.ok(Math.hypot(b.ship.x - CENTER.x, b.ship.y - CENTER.y) < 200);
  assert.equal(b.ship.hp, b.ship.maxHp);
  const is = ISLANDS[0]!;
  Object.assign(b.ship, { x: is.x + 10, y: is.y });
  await g.leave(b.ws, b.ship);
  const c = await g.enter();
  assert.ok(Math.hypot(c.ship.x - is.x, c.ship.y - is.y) >= is.r + 30);
  await g.leave(c.ws, c.ship);
  await g.end();
});
