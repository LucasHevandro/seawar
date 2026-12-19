import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthService, hashPassword, verifyPassword } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';

test('hash de senha confere só com a senha certa', async () => {
  const h = await hashPassword('segredo123');
  assert.ok(h.startsWith('scrypt$'));
  assert.equal(await verifyPassword('segredo123', h), true);
  assert.equal(await verifyPassword('errada', h), false);
});

test('cadastro, login, sessão e progresso', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);

  const reg = await auth.register('Barba_Ruiva', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) return;

  // nome duplicado (sem diferenciar maiúsculas)
  const dup = await auth.register('barba_ruiva', 'outra123');
  assert.equal(dup.ok, false);

  // validação
  assert.equal((await auth.register('ab', 'navegar1')).ok, false);
  assert.equal((await auth.register('Capitao', '123')).ok, false);

  // login
  assert.equal((await auth.login('Barba_Ruiva', 'errada')).ok, false);
  const login = await auth.login('BARBA_RUIVA', 'navegar1');
  assert.ok(login.ok);

  // sessão por token
  const acc = await auth.accountForToken(reg.token);
  assert.equal(acc?.username, 'Barba_Ruiva');
  assert.equal(await auth.accountForToken('token-que-nao-existe-de-jeito-nenhum'), null);

  // progresso começa zerado e é salvo
  const p = await repo.getProgress(reg.account.id);
  assert.equal(p?.gold, 0);
  await repo.saveProgress({ ...p!, gold: 42, kills: 3 });
  assert.equal((await repo.getProgress(reg.account.id))?.gold, 42);

  // logout invalida o token
  await auth.logout(reg.token);
  assert.equal(await auth.accountForToken(reg.token), null);
  await repo.close();
});

test('XP é salva e lida do banco', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const reg = await auth.register('Marujo', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) return;
  const p = (await repo.getProgress(reg.account.id))!;
  assert.equal(p.xp, 0);
  await repo.saveProgress({ ...p, xp: 345 });
  assert.equal((await repo.getProgress(reg.account.id))?.xp, 345);
  await repo.close();
});
