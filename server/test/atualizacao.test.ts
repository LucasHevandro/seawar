// Atualização publicada com gente a bordo: página de versão antiga não entra, e o reinício é avisado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ServerMsg } from '@seawar/shared';
import { startServer, until } from './apoio.ts';

test('página de outra versão é recusada com a versão publicada; a certa entra', async () => {
  const g = await startServer(), acc = await g.register('Antigo');
  g.game.clientBuild = '9.9.9-novo';
  for (const build of [undefined, '9.9.8-velho', 7]) {
    const ws = await g.open(), got: ServerMsg[] = []; let code = 0;
    ws.on('message', (raw) => got.push(JSON.parse(String(raw)) as ServerMsg));
    ws.on('close', (c) => { code = c; });
    ws.send(JSON.stringify({ type: 'auth', token: acc.token, build }));
    await until(() => code !== 0, 'recusa');
    assert.equal(code, 4010);
    const m = got[0]!;
    assert.ok(m.type === 'kicked' && m.build === '9.9.9-novo' && /atualizado/.test(m.reason));
    assert.equal(g.players().length, 0);
  }
  const ws = await g.open(); let ok = false;
  ws.on('message', (raw) => { if ((JSON.parse(String(raw)) as ServerMsg).type === 'welcome') ok = true; });
  ws.send(JSON.stringify({ type: 'auth', token: acc.token, build: '9.9.9-novo' }));
  await until(() => ok, 'entrada'); // e o login de antes da atualização continua valendo
  await g.end();
});

test('reinício do servidor é avisado a todos', async () => {
  const g = await startServer(), a = await g.join('Alfa'), b = await g.join('Beta');
  g.game.announceRestart();
  for (const c of [a, b]) await until(() => c.got.some((m) => m.type === 'restart'), 'aviso');
  await g.end();
});
