import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthService, hashPassword, verifyPassword } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { START_STOCK, spentPoints, xpForRank } from '@seawar/shared';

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

test('estoque e melhorias são salvos; dados estranhos no banco são corrigidos', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const reg = await auth.register('Grumete', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) return;
  const p = (await repo.getProgress(reg.account.id))!;
  assert.deepEqual(p.upgrades, { casco: 0, canhoes: 0, velas: 0, mira: 0, couraca: 0 });
  assert.ok(p.stock.kit > 0);
  await repo.saveProgress({ ...p, stock: { ...p.stock, brasa: 7 }, upgrades: { ...p.upgrades, velas: 3 } });
  const q = (await repo.getProgress(reg.account.id))!;
  assert.equal(q.stock.brasa, 7);
  assert.equal(q.upgrades.velas, 3);
  await repo.saveProgress({ ...q, stock: { corrente: -5, brasa: 1e9, kit: 2.7 } as never, upgrades: { casco: 99 } as never });
  const r = (await repo.getProgress(reg.account.id))!;
  assert.deepEqual(r.stock, { ...START_STOCK, corrente: 0, brasa: 9999 }); // itens que faltam vêm com o estoque inicial
  assert.equal(r.upgrades.casco, 5);
  assert.equal(r.sea, 'principal');
  await repo.saveProgress({ ...r, sea: 'tormenta' });
  assert.equal((await repo.getProgress(reg.account.id))!.sea, 'tormenta');
  await repo.saveProgress({ ...r, sea: 'brumas' }); // instância não fica salva
  assert.equal((await repo.getProgress(reg.account.id))!.sea, 'principal');
  await repo.close();
});

test('frota e missões salvas; navio desconhecido ou não comprado volta para a chalupa', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const reg = await auth.register('Armador', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) return;
  const p = (await repo.getProgress(reg.account.id))!;
  assert.deepEqual(p.fleet, ['sloop']);
  assert.equal(p.shipModel, 'sloop');
  await repo.saveProgress({ ...p, fleet: ['sloop', 'fragata'], shipModel: 'fragata' });
  const q = (await repo.getProgress(reg.account.id))!;
  assert.deepEqual(q.fleet, ['sloop', 'fragata']);
  assert.equal(q.shipModel, 'fragata');
  await repo.saveProgress({ ...q, fleet: ['fragata', 'navio-fantasma', 'fragata'] as never, shipModel: 'galeao' });
  const r = (await repo.getProgress(reg.account.id))!;
  assert.deepEqual(r.fleet, ['sloop', 'fragata']);
  assert.equal(r.shipModel, 'sloop');
  assert.deepEqual(r.missions, { active: {}, done: [] });
  await repo.saveProgress({ ...r, missions: { active: { mar_aberto: 1 }, done: ['primeira_cacada'] } });
  assert.deepEqual((await repo.getProgress(reg.account.id))!.missions, { active: { mar_aberto: 1 }, done: ['primeira_cacada'] });
  assert.equal(r.pvpKills, 0);
  await repo.saveProgress({ ...r, pvpKills: 4 });
  assert.equal((await repo.getProgress(reg.account.id))!.pvpKills, 4);
  assert.deepEqual([r.weapons, r.weapon], [['bronze'], 'bronze']);
  await repo.saveProgress({ ...r, weapons: ['bronze', 'morteiro'], weapon: 'morteiro' });
  const w = (await repo.getProgress(reg.account.id))!;
  assert.deepEqual([w.weapons, w.weapon], [['bronze', 'morteiro'], 'morteiro']);
  await repo.close();
});

test('pérolas, habilidades e módulos são salvos; o banco não aceita mais que o permitido', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const reg = await auth.register('Perolado', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) return;
  const p = (await repo.getProgress(reg.account.id))!;
  assert.equal(p.pearls, 0);
  assert.deepEqual(p.skills, { ranks: {}, respecs: 0 });
  assert.deepEqual(p.modules, { owned: {}, fit: {} });
  await repo.saveProgress({ ...p, xp: xpForRank(4), pearls: 7, skills: { ranks: { mercador: 2 }, respecs: 1 },
    modules: { owned: { leme_bronze: 1 }, fit: { sloop: ['leme_bronze'] } } });
  const q = (await repo.getProgress(reg.account.id))!;
  assert.equal(q.pearls, 7);
  assert.deepEqual(q.skills, { ranks: { mercador: 2 }, respecs: 1 });
  assert.deepEqual(q.modules, { owned: { leme_bronze: 1 }, fit: { sloop: ['leme_bronze'] } });
  // nível 4 = 3 pontos; módulo encaixado duas vezes com um só; chave estranha; pérolas negativas
  await repo.saveProgress({ ...q, pearls: -5, skills: { ranks: { mercador: 9, canhoneiro: 4, xyz: 3 } as never, respecs: 0 },
    modules: { owned: { leme_bronze: 1, falso: 2 } as never, fit: { escuna: ['leme_bronze', 'leme_bronze'], sloop: ['leme_bronze'] } } });
  const r = (await repo.getProgress(reg.account.id))!;
  assert.equal(r.pearls, 0);
  assert.equal(spentPoints(r.skills.ranks), 3);
  assert.equal(r.skills.ranks.canhoneiro, 3); // só 3 pontos no nível 4: ficam na ordem da árvore
  assert.equal(r.skills.ranks.mercador, undefined);
  assert.deepEqual(r.modules.owned, { leme_bronze: 1 });
  for (const fit of Object.values(r.modules.fit)) assert.equal(fit.filter((k) => k === 'leme_bronze').length, 1); // a mesma peça serve a vários navios, uma vez em cada
  await repo.close();
});
