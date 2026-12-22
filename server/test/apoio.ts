// Servidor de verdade para os testes de rede: HTTP, WebSocket e banco em memória.
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import type { ClientMsg, ServerMsg } from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import type { PlayerShip } from '../src/game/world.ts';
import { GameServer } from '../src/net/game-server.ts';
import { createHttpServer } from '../src/net/http.ts';

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Espera a condição valer (até 2 s). */
export async function until(ok: () => boolean, what = 'condição') {
  for (let i = 0; i < 400 && !ok(); i++) await wait(5);
  assert.ok(ok(), `não aconteceu: ${what}`);
}
/** Espera o servidor tratar tudo o que esta conexão já mandou (o pong volta depois). */
export const settle = async (ws: WebSocket) => { await new Promise<void>((r) => { ws.once('pong', () => r()); ws.ping(); }); await wait(5); };

export interface Client { ws: WebSocket; ship: PlayerShip; id: number; token: string; got: ServerMsg[]; send(...m: unknown[]): Promise<void> }

export async function startServer() {
  const repo = new SqliteRepo(':memory:'), auth = new AuthService(repo), game = new GameServer(repo, auth);
  await game.load();
  const http = createHttpServer(auth);
  game.attach(http);
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  const port = (http.address() as AddressInfo).port;
  const players = () => [...game.world.ships.values()].filter((s): s is PlayerShip => s.kind === 'player');
  const register = async (name: string) => {
    const r = await auth.register(name, 'navegar1');
    assert.ok(r.ok);
    return { id: r.account.id, token: r.token };
  };
  const opened: WebSocket[] = [];
  const open = async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    opened.push(ws);
    await new Promise<void>((ok, no) => { ws.once('open', () => ok()); ws.once('error', no); });
    return ws;
  };
  const enter = async (acc: { id: number; token: string }): Promise<Client> => {
    const ws = await open(), got: ServerMsg[] = [];
    ws.on('message', (raw) => got.push(JSON.parse(String(raw)) as ServerMsg));
    ws.send(JSON.stringify({ type: 'auth', token: acc.token } satisfies ClientMsg));
    await until(() => got.some((m) => m.type === 'welcome'), 'entrada no jogo');
    const ship = players().find((p) => p.accountId === acc.id)!;
    return { ws, ship, got, id: acc.id, token: acc.token, send: async (...m) => { for (const x of m) ws.send(JSON.stringify(x)); await settle(ws); } };
  };
  const join = async (name: string) => enter(await register(name));
  const end = async () => {
    for (const ws of opened) ws.terminate();
    await until(() => players().length === 0, 'todos saírem');
    await new Promise<void>((r) => { http.close(() => r()); http.closeAllConnections(); });
    await wait(20);
    await repo.close();
  };
  return { repo, auth, game, port, url: `http://127.0.0.1:${port}`, players, register, open, enter, join, end };
}
