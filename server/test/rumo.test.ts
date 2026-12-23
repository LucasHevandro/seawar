// Se localizar no mar: proteção ao renascer, objetivo em destaque, guia da seta e rota entre mares.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CENTER, START_STOCK, GUIDE_LEVEL, RESPAWN_HP, RESPAWN_SAFE, STORY_KEYS, focusOf, normalizeMissions, seaRoute, seekOf, suggestMission, xpAt, type MissionState, type MonsterKey } from '@seawar/shared';
import { World } from '../src/game/world.ts';
import type { PlayerShip } from '../src/game/world.ts';

function setup(missions: MissionState = { active: {}, done: [] }, level = 1) {
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false);
  world.rng = () => 0.5;
  const add = (accountId: number, name: string) => {
    const p = world.addPlayer({ accountId, name, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'], missions: normalizeMissions(missions), gold: 0, kills: 0, deaths: 0, xp: xpAt(level), stock: START } as unknown as Parameters<World['addPlayer']>[0]);
    Object.assign(p, { x: CENTER.x, y: CENTER.y });
    return p;
  };
  return { world, p: add(1, 'Grumete'), notices };
}
const START = { ...START_STOCK };
const hurt = (w: World, p: PlayerShip, n: number) => (w as unknown as { damage(t: PlayerShip, n: number, by: null, ammo: 'ferro'): void }).damage(p, n, null, 'ferro');
const run = (w: World, s: number) => { for (let i = 0; i < s * 20; i++) w.tick(); };
const sinkAndReturn = (w: World, p: PlayerShip) => { hurt(w, p, 1e9); assert.ok(p.dead); for (let i = 0; i < 20 * 20 && p.dead; i++) w.tick(); assert.ok(!p.dead); };

test('quem renasce fica protegido por alguns segundos, com 40% do casco, e volta a levar dano depois', () => {
  const { world, p } = setup();
  sinkAndReturn(world, p);
  assert.equal(p.hp, Math.ceil(p.maxHp * RESPAWN_HP));
  assert.equal(world.pack(p).gd, 1);
  hurt(world, p, 1e9);
  assert.ok(!p.dead && p.hp >= Math.ceil(p.maxHp * RESPAWN_HP));
  run(world, RESPAWN_SAFE + 0.5);
  assert.equal(world.pack(p).gd, undefined);
  hurt(world, p, 1e9);
  assert.ok(p.dead);
});

test('atacar encerra a proteção; só mirar, não', () => {
  const { world, p } = setup();
  sinkAndReturn(world, p);
  const s = world.spawnMonster('corsario', { x: p.x + 120, y: p.y });
  world.commandTarget(p, s.id);
  assert.ok(p.safeT > 0);
  world.commandAttack(p, true);
  assert.equal(p.safeT, 0);
});

test('o pirata que afundou o capitão não atira enquanto a proteção dura', () => {
  const { world, p } = setup();
  const s = world.spawnMonster('corsario', { x: CENTER.x + 200, y: CENTER.y });
  s.dmgBy.set(p.id, 10);
  sinkAndReturn(world, p);
  s.x = p.x + 150; s.y = p.y;
  run(world, 3);
  assert.equal(s.targetId, null);
});

test('objetivo em destaque: a escolha do capitão, o teste aberto ou a primeira missão por cumprir', () => {
  const ms: MissionState = { active: { primeira_cacada: 6, limpar_farol: 0 } as MissionState['active'], done: [] };
  const keys = Object.keys(normalizeMissions(ms).active);
  assert.equal(focusOf({ active: {}, done: [] }, 0), null);
  assert.equal(focusOf({ active: { primeira_cacada: 2 }, done: [] }, 0), 'primeira_cacada');
  assert.equal(focusOf({ active: { primeira_cacada: 2 }, done: [], tests: 0 }, xpAt(5)), 'teste', 'teste aberto vem antes');
  assert.equal(focusOf({ active: { primeira_cacada: 2 }, done: [], tests: 0, foc: 'primeira_cacada' }, xpAt(5)), 'primeira_cacada', 'mas a escolha manda');
  assert.equal(focusOf({ active: { primeira_cacada: 2 }, done: [], foc: 'teste' }, 0), 'primeira_cacada', 'escolha vencida não vale');
  assert.ok(keys.includes('primeira_cacada'));
});

test('a seta de caça vale até o nível 10 e só no mar da missão; o objetivo salvo sobrevive', () => {
  const ms: MissionState = { active: { primeira_cacada: 0 }, done: [] };
  const { world, p } = setup(ms);
  const s = world.spawnMonster('serpe', { x: p.x + 3000, y: p.y });
  world.spawnMonster('abissal', { x: p.x + 60, y: p.y });
  assert.deepEqual(world.tutorGuide(p), [Math.round(s.x), Math.round(s.y)]);
  p.level = GUIDE_LEVEL; assert.ok(world.tutorGuide(p));
  p.level = GUIDE_LEVEL + 1; assert.equal(world.tutorGuide(p), null);
  assert.equal(seekOf({ active: { primeira_cacada: 6 }, done: [] }, 0), null, 'pronta: não há o que caçar');
  assert.equal(normalizeMissions({ active: {}, done: [], foc: 'teste' }).foc, 'teste');
  assert.equal(normalizeMissions({ active: {}, done: [], foc: '__proto__' }).foc, undefined);
});

test('aceitar põe em destaque; dá para trocar, só por algo que esteja aberto', () => {
  const { world, p } = setup();
  world.commandMission(p, 'accept', 'primeira_cacada');
  world.commandMission(p, 'accept', STORY_KEYS[0]!);
  assert.equal(p.missions.foc, STORY_KEYS[0]);
  world.commandFocus(p, 'primeira_cacada');
  assert.equal(p.missions.foc, 'primeira_cacada');
  world.commandFocus(p, 'teste');
  assert.equal(p.missions.foc, 'primeira_cacada', 'teste fechado não entra');
});

test('no teste do almirante, a seta procura piratas; os outros testes, o alvo deles', () => {
  const prey = (tests: number, lvl: number, t: MonsterKey, pirate: boolean) => { const q = seekOf({ active: {}, done: [], tests }, xpAt(lvl))!; return [q.sea, q.prey?.(t, { pirate } as never)]; };
  assert.deepEqual(prey(0, 5, 'corsario', true), ['principal', true]);
  assert.deepEqual(prey(0, 5, 'serpe', false), ['principal', false]);
  assert.equal(prey(1, 10, 'corsario', true)[1], true);
});

test('a rota entre mares passa só pelos liberados', () => {
  assert.deepEqual(seaRoute('principal', 'principal', 1), []);
  assert.deepEqual(seaRoute('correntes', 'principal', 12), ['brumas', 'principal']);
  assert.equal(seaRoute('principal', 'correntes', 5), null);
});

test('sem missão, a sugestão é a história; com ela em andamento, a missão mais perto do nível', () => {
  const first = STORY_KEYS[0]!;
  assert.equal(suggestMission({ active: {}, done: [] }, 1), first);
  assert.equal(suggestMission({ active: { [first]: 0 }, done: [] }, 1), 'primeira_cacada');
  assert.equal(suggestMission({ active: { [first]: 0 }, done: [] }, 1, () => false), null);
});

test('ao fim do roteiro, o primeiro capítulo da história vira o objetivo', () => {
  const { world, p } = setup({ active: { primeira_cacada: 6 }, done: [], tut: { d: ['navegar', 'atacar', 'afundar', 'loja', 'missao'] } });
  world.commandMission(p, 'claim', 'primeira_cacada');
  assert.equal(p.missions.active[STORY_KEYS[0]!], 0);
  assert.equal(p.missions.foc, STORY_KEYS[0]);
});
