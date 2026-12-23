// Primeiros passos: só contas novas, qualquer ordem, prêmio uma vez, pular e retomar.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CENTER, MONSTERS, START_STOCK, TUTOR_REWARD, TUTOR_STEPS, normalizeMissions, normalizeTutor, tutorNext, type TutorState } from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { World } from '../src/game/world.ts';

function setup(tut?: TutorState) {
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false);
  world.rng = () => 0.5;
  const p = world.addPlayer({ accountId: 1, name: 'Grumete', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'], missions: { active: {}, done: [], ...(tut ? { tut } : {}) }, gold: 0, kills: 0, deaths: 0, xp: 0, stock: { ...START_STOCK } });
  Object.assign(p, { x: CENTER.x, y: CENTER.y });
  return { world, p, notices };
}

test('o roteiro inteiro, com uma caça de verdade, paga uma vez só', () => {
  const { world, p, notices } = setup({ d: [] }), tut = p.missions.tut!;
  assert.equal(tutorNext(tut), 'navegar');
  assert.equal(world.tutorGuide(p), null, 'no primeiro passo não há o que caçar');
  world.commandMove(p, p.x + 100, p.y);
  world.commandStop(p);
  const s = world.spawnMonster('serpe', { x: p.x + 120, y: p.y });
  world.spawnMonster('abissal', { x: p.x + 60, y: p.y });
  const far = world.spawnMonster('serpe', { x: p.x + 3000, y: p.y });
  assert.deepEqual(world.tutorGuide(p), [Math.round(s.x), Math.round(s.y)], 'a serpe mais perto, não outra criatura');
  s.dead = true;
  assert.deepEqual(world.tutorGuide(p), [Math.round(far.x), Math.round(far.y)], 'vale fora da vista');
  s.dead = false;
  world.commandTarget(p, s.id);
  assert.deepEqual(tut.d, ['navegar'], 'marcar o alvo não basta');
  world.commandAttack(p, true);
  assert.equal(tutorNext(tut), 'afundar');
  for (let i = 0; i < 20 * 60 && !s.dead; i++) { world.tick(); world.commandAttack(p, true); }
  assert.ok(s.dead);
  assert.equal(tutorNext(tut), 'loja');
  assert.ok(p.gold >= 600 * 0.9 && p.gold >= MONSTERS.serpe.gold[0] * 0.9);
  p.gold = 600;
  world.commandBuy(p, 'arpao', 1);
  world.commandMission(p, 'accept', 'primeira_cacada');
  assert.deepEqual([p.gold, tutorNext(tut)], [0, 'receber']);
  world.commandMission(p, 'claim', 'primeira_cacada');
  assert.equal(tutorNext(tut), 'receber', 'missão pela metade não conta');
  p.missions.active.primeira_cacada = 6;
  const pearls = p.pearls;
  world.commandMission(p, 'claim', 'primeira_cacada');
  assert.deepEqual([tutorNext(tut), tut.d.length, p.gold, p.pearls - pearls], [null, TUTOR_STEPS.length, 1500 + TUTOR_REWARD.gold, TUTOR_REWARD.pearls]);
  assert.ok(notices.some((n) => /Primeiros passos concluídos/.test(n)));
  for (const k of TUTOR_STEPS) world.tutorStep(p, k);
  world.commandTutor(p, false);
  assert.deepEqual([p.gold, tut.off], [1500 + TUTOR_REWARD.gold, undefined], 'não paga de novo nem dá para pular o que acabou');
});

test('quem pula continua marcando passos e pode retomar; contas antigas não têm roteiro', () => {
  const { world, p } = setup({ d: [] });
  world.commandTutor(p, false);
  assert.equal(p.missions.tut!.off, true);
  world.spawnMonster('serpe');
  assert.equal(world.tutorGuide(p), null, 'quem pulou não recebe a seta');
  world.commandMove(p, p.x + 50, p.y);
  world.commandTutor(p, true);
  assert.deepEqual(p.missions.tut, { d: ['navegar'] });
  const old = setup();
  for (const k of TUTOR_STEPS) old.world.tutorStep(old.p, k);
  old.world.commandTutor(old.p, true);
  assert.deepEqual([old.p.missions.tut, old.p.gold], [undefined, 0]);
});

test('o roteiro nasce com a conta, é salvo e volta limpo do banco', async () => {
  const repo = new SqliteRepo(':memory:'), r = await new AuthService(repo).register('Aprendiz', 'navegar1');
  assert.ok(r.ok);
  const p = (await repo.getProgress(r.account.id))!;
  assert.deepEqual(p.missions.tut, { d: [] });
  await repo.saveProgress({ ...p, missions: { ...p.missions, tut: { d: ['navegar'], off: true } } });
  assert.deepEqual((await repo.getProgress(r.account.id))!.missions.tut, { d: ['navegar'], off: true });
  assert.deepEqual(normalizeTutor({ d: ['x', 'loja', 'loja', null, 'navegar'], off: 1 }), { d: ['navegar', 'loja'] });
  for (const x of [null, 1, {}, { d: 'loja' }]) assert.equal(normalizeTutor(x), undefined);
  assert.equal(normalizeMissions({}).tut, undefined);
});
