// Fluidez: ritmo do relógio e o que vai em cada snapshot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { RARE_ME, type ServerMsg } from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { startClock } from '../src/clock.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { GameServer } from '../src/net/game-server.ts';
import { createHttpServer } from '../src/net/http.ts';
import type { PlayerShip } from '../src/game/world.ts';

test('o relógio mantém o ritmo médio e descarta atrasos grandes', async () => {
  let n = 0;
  const t0 = performance.now(), stop = startClock(50, () => {
    n++;
    if (n === 10) { const until = performance.now() + 600; while (performance.now() < until); } // servidor travado
  });
  await new Promise((r) => setTimeout(r, 2100));
  stop();
  const due = (performance.now() - t0) / 50;
  assert.ok(n <= due - 5, `não tenta recuperar os 600 ms de uma vez (${n} de ${due.toFixed(1)})`);
  assert.ok(n >= due - 14, `segue no ritmo depois do atraso (${n} de ${due.toFixed(1)})`);
});

test('partes raras do capitão só vão quando mudam, e o tempo do snapshot é o do jogo', async () => {
  const repo = new SqliteRepo(':memory:'), auth = new AuthService(repo), game = new GameServer(repo, auth);
  await game.load();
  const http = createHttpServer(auth);
  game.attach(http);
  await new Promise<void>((r) => http.listen(0, r));
  const reg = await auth.register('Viajante', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) return;
  const got: ServerMsg[] = [], ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}/ws`);
  ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', token: reg.token })));
  ws.on('message', (raw) => got.push(JSON.parse(String(raw)) as ServerMsg));
  const until = async (ok: () => boolean) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(ok()); };
  const snaps = () => got.flatMap((m) => (m.type === 'snap' ? [m] : []));
  await until(() => got.some((m) => m.type === 'welcome'));
  const ship = [...game.world.ships.values()].find((s) => s.kind === 'player') as PlayerShip;
  game.tick(); game.tick();
  ship.stock.kit += 1; game.world['ev'].progress(ship);
  game.tick();
  await until(() => snaps().length >= 3);
  const [a, b, c] = snaps();
  for (const k of RARE_ME) { assert.ok(k in a!.me, `o primeiro leva ${k}`); assert.ok(!(k in b!.me), `${k} não se repete`); }
  assert.deepEqual(RARE_ME.filter((k) => k in c!.me), ['stock']);
  assert.equal(c!.me.stock!.kit, ship.stock.kit);
  assert.ok('gold' in a!.me && 'target' in a!.me && !('gold' in b!.me), 'valores simples também só viajam quando mudam');
  // mudança sem aviso: os valores simples vão no passo seguinte, as partes grandes em no máximo meio segundo
  ship.gold += 7; ship.stock.kit += 1; ship.targetId = 123456;
  for (let i = 0; i < 10; i++) game.tick();
  await until(() => snaps().length >= 13);
  assert.equal(snaps()[3]!.me.gold, ship.gold);
  assert.equal(snaps().slice(3).filter((s) => 'gold' in s.me).length, 1);
  assert.equal(snaps().slice(3).find((s) => s.me.stock)?.me.stock!.kit, ship.stock.kit);
  assert.deepEqual([b!.t - a!.t, c!.t - b!.t], [50, 50]);
  ws.close();
  await until(() => !game.world.ships.has(ship.id));
  await new Promise<void>((r) => { http.close(() => r()); http.closeAllConnections(); });
  await repo.close();
});
