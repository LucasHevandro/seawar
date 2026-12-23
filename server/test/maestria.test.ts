// Maestria dos mares além das Cinzas: pontos, graus, prêmios, vantagem no mar e o que volta do banco.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ACHIEVEMENTS, MAPS, MASTERIES, MASTERY, MASTERY_SEAS, MONSTERS, MONSTER_KEYS, START_STOCK, cloneAch, masteryAt, masteryBonus, masteryEdge, masteryPoints, masteryRank,
  masteryState, normalizeAch, testsFor, xpAt, type MapDef, type MonsterKey,
} from '@seawar/shared';
import { World, type NpcShip, type PlayerShip } from '../src/game/world.ts';

type Inner = { damage(t: unknown, n: number, by: number, a: null): void };
function setup(lvl = 40, map: MapDef = MAPS.sargaco, by: Partial<Record<MonsterKey, number>> = {}) {
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false, map);
  const p = world.addPlayer({ accountId: 5, name: 'Veterano', pvpKills: 0, color: '#fff', model: 'galeao', fleet: ['galeao'],
    missions: { active: {}, done: [], tests: testsFor(lvl) }, gold: 0, kills: 0, deaths: 0, xp: xpAt(lvl), stock: { ...START_STOCK } });
  p.ach.by = { ...by };
  const hit = (t: NpcShip | PlayerShip, n: number, from: NpcShip | PlayerShip) => (world as unknown as Inner).damage(t, n, from.id, null);
  const ticks = () => { for (let i = 0; i < 25; i++) world.tick(); };
  return { world, p, notices, hit, ticks };
}

test('todo habitante dos quatro mares vale pontos, e só ele', () => {
  for (const sea of MASTERY_SEAS) {
    const live = MONSTER_KEYS.filter((k) => MONSTERS[k].sea === sea && !MONSTERS[k].fort && (MONSTERS[k].count > 0 || MONSTERS[k].admiral));
    assert.deepEqual(Object.keys(MASTERIES[sea].of).sort(), live.sort(), sea);
    assert.equal(MAPS[sea].minLevel, MASTERY.level);
    assert.deepEqual(MASTERIES[sea].gains.map((g) => g.at), [3, 6, 10]);
  }
});

test('graus: cada um pede mais que o anterior, até o 10', () => {
  assert.deepEqual([0, 39, 40, 119, 120, 2199, 2200, 1e9].map(masteryRank), [0, 0, 1, 1, 2, 9, 10, 10]);
  assert.equal(masteryAt(10), 2200);
  assert.deepEqual(masteryState('sargaco', { medusa: 50, couracada: 20 }), { rank: 1, have: 50, need: 80 });
  assert.deepEqual(masteryState('sargaco', { medusa: 9999 }), { rank: 10, have: 0, need: 0 });
});

test('afundar dá pontos e o grau paga uma vez', () => {
  const { world, p, hit, notices } = setup(40, MAPS.sargaco, { medusa: 38 });
  const sink = () => { const m = world.spawnMonster('couracada', { x: p.x + 100, y: p.y }); hit(m, m.hp * 2, p); };
  p.pearls = 0; p.coins.dobrao = 0;
  sink();
  assert.equal(masteryPoints('sargaco', p.ach.by), 40);
  assert.equal(p.ach.mae?.sargaco, 1);
  assert.equal(p.coins.dobrao, MASTERY.dobrao);
  assert.equal(notices.filter((t) => /Maestria: grau 1 no Mar do Sargaço/.test(t)).length, 1);
  sink(); assert.equal(p.coins.dobrao, MASTERY.dobrao);
});

test('caçadas antigas contam ao entrar; abaixo do 40, não', () => {
  const old = setup(40, MAPS.principal, { sombra: 130 }); old.ticks();
  assert.equal(old.p.ach.mae?.eclipse, 3);
  assert.equal(old.p.coins.dobrao, (1 + 2 + 3) * MASTERY.dobrao); assert.ok(old.p.pearls >= 6 * MASTERIES.eclipse.pearls);
  assert.equal(masteryBonus(old.p.ach.mae).hull, 3000);
  const low = setup(39, MAPS.principal, { sombra: 130 }); low.ticks();
  assert.equal(low.p.ach.mae, undefined);
});

test('vantagem: fere mais e sofre menos, só naquele mar', () => {
  for (const [map, edge] of [[MAPS.sargaco, 0.1], [MAPS.degelo, 0]] as const) {
    const { world, p, hit } = setup(40, map);
    p.ach.mae = { sargaco: 10 };
    assert.equal(masteryEdge(p.ach.mae, map.key), edge);
    const m = world.spawnMonster('couracada', { x: p.x + 100, y: p.y }), hp = m.hp;
    hit(m, 1000, p); assert.equal(Math.round(hp - m.hp), Math.round(1000 * (1 + edge)));
    p.ward = 0; const mine = p.hp;
    hit(p, 1000, m); assert.equal(Math.round(mine - p.hp), Math.round(1000 * (1 - edge)));
  }
});

test('conquistas de maestria seguem os graus somados', () => {
  const all = Object.fromEntries(MASTERY_SEAS.map((k) => [Object.keys(MASTERIES[k].of)[0], 2200]));
  const { p, ticks } = setup(40, MAPS.principal, all); ticks();
  assert.deepEqual(MASTERY_SEAS.map((k) => p.ach.mae![k]), [10, 10, 10, 10]);
  for (const k of ['mestre_1', 'mestre_2', 'mestre_3'] as const) assert.ok(p.ach.done.includes(k), k);
  assert.equal(ACHIEVEMENTS.mestre_3.goal, MASTERY_SEAS.length * MASTERY.max);
});

test('o que volta do banco: graus válidos, cópia separada', () => {
  assert.deepEqual(normalizeAch({ mae: { sargaco: 4, eclipse: 99, brumas: 3, degelo: 'x' } }).mae, { sargaco: 4, eclipse: 10 });
  for (const bad of [null, 7, [], { sargaco: -1 }]) assert.equal(normalizeAch({ mae: bad }).mae, undefined);
  const a = normalizeAch({ mae: { sargaco: 4 } }), b = cloneAch(a);
  b.mae!.sargaco = 9; assert.equal(a.mae!.sargaco, 4);
});
