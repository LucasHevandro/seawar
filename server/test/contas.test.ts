// Contas: tentativas de senha, recuperação, troca de senha e moderação; arquivos e cópias de segurança.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { IncomingMessage } from 'node:http';
import { AuthService } from '../src/auth.ts';
import { backupIfDue } from '../src/backup.ts';
import { config } from '../src/config.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { cleanChat, nameProblem } from '../src/filtro.ts';
import { clientIp } from '../src/net/ip.ts';
import { sendFile } from '../src/net/static.ts';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { startServer, until, wait } from './apoio.ts';

test('muitos erros de senha travam a conta por um tempo, venham de onde vierem', async () => {
  const repo = new SqliteRepo(':memory:'), auth = new AuthService(repo);
  assert.ok((await auth.register('Alvo', 'navegar1')).ok);
  for (let i = 0; i < 15; i++) assert.equal((await auth.login('alvo', 'chute' + i)).ok, false);
  const r = await auth.login('Alvo', 'navegar1');
  assert.ok(!r.ok && /Muitas tentativas/.test(r.error));
  await repo.close();
});

test('código de recuperação troca a senha uma vez só e derruba as sessões', async () => {
  const repo = new SqliteRepo(':memory:'), auth = new AuthService(repo), reg = await auth.register('Esquecido', 'navegar1');
  assert.ok(reg.ok && reg.recovery);
  if (!reg.ok) return;
  assert.equal((await auth.recover('Esquecido', 'AAAA-BBBB-CCCC-DDDD', 'outrasenha')).ok, false);
  const r = await auth.recover('esquecido', reg.recovery!.toLowerCase().replace(/-/g, ' '), 'outrasenha');
  assert.ok(r.ok && r.recovery && r.recovery !== reg.recovery);
  assert.equal(await auth.accountForToken(reg.token), null);
  assert.equal((await auth.login('Esquecido', 'navegar1')).ok, false);
  assert.ok((await auth.login('Esquecido', 'outrasenha')).ok);
  assert.equal((await auth.recover('Esquecido', reg.recovery!, 'maisumasenha')).ok, false);
  // de dentro do jogo: pede a senha atual e mantém só este aparelho
  if (!r.ok) return;
  const other = await auth.login('Esquecido', 'outrasenha');
  assert.equal((await auth.changePassword(r.token, 'errada', 'novasenha1')).ok, false);
  assert.ok((await auth.changePassword(r.token, 'outrasenha', 'novasenha1')).ok);
  assert.ok(await auth.accountForToken(r.token));
  assert.ok(other.ok && !(await auth.accountForToken(other.token)));
  // conta antiga, sem código: ninguém entra com código vazio
  await repo.setCredentials(reg.account.id, { recoveryHash: '' });
  assert.equal((await auth.recover('Esquecido', '', 'novasenha2')).ok, false);
  await repo.close();
});

test('endereço do jogador: vale o que o proxy escreveu, não o que o navegador inventou', () => {
  const was = { p: config.trustProxy, r: config.onRailway };
  const req = (headers: Record<string, string>) => ({ headers, socket: { remoteAddress: '10.0.0.1' } }) as unknown as IncomingMessage;
  config.trustProxy = false;
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.1.1.1', 'x-real-ip': '1.1.1.1' })), '10.0.0.1');
  config.trustProxy = true; config.onRailway = false;
  assert.equal(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 200.1.1.1', 'x-real-ip': '6.6.6.6' })), '200.1.1.1');
  config.onRailway = true;
  assert.equal(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 100.64.0.2', 'x-real-ip': '200.1.1.1' })), '200.1.1.1');
  Object.assign(config, { trustProxy: was.p, onRailway: was.r });
});

test('filtro: ofensas somem do chat sem estragar palavras comuns; nomes impróprios são recusados', () => {
  assert.equal(cleanChat('que m3rda, cara'), 'que *****, cara'.replace('*****,', '******'));
  for (const ok of ['computador novo', 'vou ao porto', 'a disputa foi boa', 'escorbuto', 'cinco navios']) assert.equal(cleanChat(ok), ok);
  for (const n of ['Admin', 'Moderador_1', 'seawar', 'xNaziX', 'filho_puta']) assert.ok(nameProblem(n), n);
  for (const n of ['Barba_Ruiva', 'Capitao', 'Marujo99', 'Comodoro']) assert.equal(nameProblem(n), null, n);
});

test('moderação: denúncia com contexto, silêncio, expulsão e banimento', async () => {
  config.admins.push('chefe');
  const g = await startServer(), adm = await g.join('Chefe'), bad = await g.join('Baderneiro'), v = await g.join('Vitima');
  const chat = async (c: typeof adm, text: string) => { await c.send({ type: 'chat', text }); await wait(720); };
  const notices = (c: typeof adm) => c.got.flatMap((m) => (m.type === 'notice' ? [m.text] : [])).join('\n');
  await chat(bad, 'vou te pegar');
  await chat(v, '/denunciar Baderneiro ameaça');
  await chat(adm, '/denuncias');
  assert.match(notices(adm), /Baderneiro, por Vitima: ameaça — falou: "vou te pegar"/);
  await chat(v, '/banir Baderneiro 0'); // só moderador
  assert.match(notices(v), /Comando desconhecido/);
  assert.equal(g.players().length, 3);
  await chat(adm, '/silenciar Baderneiro 5');
  const before = v.got.length;
  await chat(bad, 'oi de novo');
  assert.ok(!v.got.slice(before).some((m) => m.type === 'chat'));
  await chat(adm, '/banir Baderneiro 3 ofensas');
  await until(() => g.players().length === 2, 'sair do mar');
  const r = await g.auth.login('Baderneiro', 'navegar1');
  assert.ok(!r.ok && /suspensa até .*: ofensas/.test(r.error));
  await chat(adm, '/desbanir Baderneiro');
  assert.ok((await g.auth.login('Baderneiro', 'navegar1')).ok);
  config.admins.pop();
  await g.end();
});

test('cópia de segurança: abre como banco, respeita o intervalo e guarda só as últimas', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'seawar-')), repo = new SqliteRepo(path.join(dir, 'a.db')), auth = new AuthService(repo);
  await auth.register('Salvo', 'navegar1');
  const b = path.join(dir, 'backups'), copy = (f: string) => repo.backup(f), H = 3_600_000, t = Date.now();
  const file = await backupIfDue(b, copy, H, 2, t);
  assert.ok(file);
  assert.equal(await backupIfDue(b, copy, H, 2, t + 1000), null);
  for (const k of [2, 4, 6]) assert.ok(await backupIfDue(b, copy, H, 2, t + k * H));
  const left = (await fs.promises.readdir(b)).filter((f) => f.endsWith('.db'));
  assert.equal(left.length, 2);
  const again = new SqliteRepo(path.join(b, left[1]!));
  assert.ok(await again.findAccountByUsername('Salvo'));
  await again.close(); await repo.close();
  await fs.promises.rm(dir, { recursive: true, force: true });
});

test('arquivos: texto comprimido, imagem versionada para sempre e 304 quando nada mudou', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'seawar-')), js = path.join(dir, 'a.js'), img = path.join(dir, 'b.webp');
  await fs.promises.writeFile(js, 'const x = 1;\n'.repeat(500)); await fs.promises.writeFile(img, Buffer.alloc(3000, 7));
  const srv = http.createServer(async (q, r) => { if (!(await sendFile(q, r, path.join(dir, q.url!.slice(1).split('?')[0]!), q.url!.includes('?v='), {}))) { r.writeHead(404); r.end(); } });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const a = await fetch(url + '/a.js', { headers: { 'accept-encoding': 'br' } });
  assert.equal(a.headers.get('content-encoding'), 'br');
  assert.ok(Number(a.headers.get('content-length')) < 200);
  assert.equal((await a.text()).length, 6500);
  assert.equal((await fetch(url + '/a.js', { headers: { 'accept-encoding': 'br', 'if-none-match': a.headers.get('etag')! } })).status, 304);
  const b = await fetch(url + '/b.webp?v=1');
  assert.match(b.headers.get('cache-control')!, /immutable/);
  assert.equal((await b.arrayBuffer()).byteLength, 3000);
  assert.equal((await fetch(url + '/nada.js')).status, 404);
  srv.close(); srv.closeAllConnections();
  await fs.promises.rm(dir, { recursive: true, force: true });
});

test('páginas: endereço inválido é 400, e os cabeçalhos de segurança vão junto', async () => {
  const g = await startServer(), dist = config.clientDist, dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'seawar-'));
  await fs.promises.writeFile(path.join(dir, 'index.html'), '<!doctype html>');
  Object.assign(config, { clientDist: dir });
  for (const bad of ['/%E0%A4%A', '/%00', '//']) assert.equal((await raw(g.port, bad)).status, 400, bad);
  assert.equal((await raw(g.port, '/..%2f..%2fpackage.json')).status, 404); // não sai da pasta do cliente
  const ok = await raw(g.port, '/', { 'x-forwarded-proto': 'https' });
  assert.equal(ok.status, 200);
  assert.match(String(ok.headers['content-security-policy']), /default-src 'self'/);
  assert.equal(ok.headers['strict-transport-security'], undefined); // só atrás de um proxy de verdade
  config.trustProxy = true;
  assert.ok((await raw(g.port, '/', { 'x-forwarded-proto': 'https' })).headers['strict-transport-security']);
  config.trustProxy = false;
  Object.assign(config, { clientDist: dist });
  await g.end();
  await fs.promises.rm(dir, { recursive: true, force: true });
});
/** Pedido sem o navegador arrumar o endereço antes. */
const raw = (port: number, p: string, headers: Record<string, string> = {}) => new Promise<{ status: number; headers: http.IncomingHttpHeaders }>((ok, no) => {
  http.get({ host: '127.0.0.1', port, path: p, headers }, (r) => { r.resume(); ok({ status: r.statusCode!, headers: r.headers }); }).on('error', no);
});

test('banco de versão anterior: guarda uma cópia antes de atualizar', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-')), file = path.join(dir, 'seawar.db');
  new SqliteRepo(file).close();
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.includes('antes')), [], 'banco novo não precisa de cópia');
  // volta ao estado de antes da última migração não é possível em SQL genérico: basta ver que a cópia sai antes do erro
  const db = new DatabaseSync(file), v = Number(db.prepare('SELECT version FROM schema_version').get()!.version);
  db.prepare('UPDATE schema_version SET version = ?').run(v - 1); db.close();
  try { new SqliteRepo(file).close(); } catch { /* a migração repetida pode falhar; a cópia já existe */ }
  const copy = new DatabaseSync(path.join(dir, `seawar.db.antes-v${v - 1}`));
  assert.equal(Number(copy.prepare('SELECT version FROM schema_version').get()!.version), v - 1);
  copy.close();
});
