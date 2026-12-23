// Missões do dia: sorteio, contagem, prêmio, virada do dia e o que volta do banco.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAILY, MAPS, MONSTERS, SEA_NAMES, START_STOCK, cloneMissions, dailyDone, dailyGoals, dailyPearls, dailyText, isBeast, normalizeMissions, testsFor, xpAt, type DailyGoal } from '@seawar/shared';
import { World, type PlayerShip } from '../src/game/world.ts';

const DAY = 86400e3, T0 = Date.UTC(2026, 11, 23, 15);
type Inner = { dailyStep(s: PlayerShip, m: (g: DailyGoal) => boolean): void; damage(t: unknown, n: number, by: number, a: null): void };
function setup(lvl: number) {
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false, MAPS.correntes);
  const clock = { t: T0 }; world.now = () => clock.t;
  const p = world.addPlayer({ accountId: 5, name: 'Diarista', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [], tests: testsFor(lvl) }, gold: 0, kills: 0, deaths: 0, xp: xpAt(lvl), stock: { ...START_STOCK } });
  world.tick();
  return { world, p, notices, clock, step: (m: (g: DailyGoal) => boolean) => (world as unknown as Inner).dailyStep(p, m) };
}

test('sorteio: três metas por dia, possíveis na faixa de nível, iguais para todos e variadas ao longo do mês', () => {
  for (const lvl of [5, 9, 10, 14, 19, 20, 29, 30, 40]) {
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(T0 + i * DAY).toISOString().slice(0, 10), goals = dailyGoals(d, lvl);
      assert.equal(goals.length, DAILY.slots);
      assert.deepEqual(goals, dailyGoals(d, lvl));
      for (const g of goals) {
        if (g.kind === 'beast') { const m = MONSTERS[g.monster]; assert.ok(isBeast(m) && m.count > 0 && MAPS[m.sea!].minLevel <= lvl, `${g.monster} no nível ${lvl}`); }
        if (g.kind === 'pirate') assert.ok(MAPS[g.sea].minLevel <= lvl && Object.values(MONSTERS).some((m) => m.sea === g.sea && m.pirate && m.count > 0));
        assert.ok(!/undefined/.test(dailyText(g, SEA_NAMES)));
      }
      seen.add(JSON.stringify(goals));
    }
    assert.ok(seen.size >= 4, `nível ${lvl}: só ${seen.size} dias diferentes`);
  }
});

test('cada missão paga uma vez, na hora; as três pagam o dobro e cartas náuticas', () => {
  const { p, step, notices } = setup(12), goals = dailyGoals(p.missions.day!.d, 12), one = dailyPearls(12);
  const run = (i: number, n: number) => { for (let k = 0; k < n; k++) step((g) => g.kind === goals[i]!.kind); };
  run(0, goals[0]!.count - 1); assert.equal(p.pearls, 0);
  run(0, 1); assert.equal(p.pearls, one);
  run(0, 20); assert.equal(p.pearls, one, 'não paga de novo');
  run(1, goals[1]!.count); assert.equal(p.pearls, 2 * one);
  assert.equal(p.pieces.naufragios, 0);
  run(2, goals[2]!.count);
  assert.equal(p.pearls, one * (3 + DAILY.allMul));
  assert.equal(p.pieces.naufragios, DAILY.cards);
  assert.equal(dailyDone(p.missions.day!), 3);
  assert.match(notices.at(-1)!, /As três missões do dia cumpridas!/);
});

test('afundar de verdade conta; o dia vira à meia-noite de Brasília e subir de nível não troca as metas', () => {
  const { world, p, clock } = setup(12);
  // procura um dia que peça piratas
  let g = dailyGoals(p.missions.day!.d, 12)[1]!;
  while (g.kind !== 'pirate') { clock.t += DAY; for (let i = 0; i < 25; i++) world.tick(); g = dailyGoals(p.missions.day!.d, 12)[1]!; }
  const foe = world.spawnMonster('bucaneiro', { x: p.x + 100, y: p.y });
  (world as unknown as Inner).damage(foe, foe.hp + 1e6, p.id, null);
  assert.equal(p.missions.day!.p[1], 1);

  const key = p.missions.day!.d;
  p.missions.tests = 4; p.xp = xpAt(22); p.level = 22;
  for (let i = 0; i < 25; i++) world.tick();
  assert.deepEqual([p.missions.day!.d, p.missions.day!.lvl, p.missions.day!.p[1]], [key, 12, 1]);

  clock.t = Date.parse(`${key}T00:00:00Z`) + DAY + 2.9 * 3600e3; // 23h54 em Brasília
  for (let i = 0; i < 25; i++) world.tick();
  assert.equal(p.missions.day!.d, key);
  clock.t += 0.2 * 3600e3;
  for (let i = 0; i < 25; i++) world.tick();
  assert.notEqual(p.missions.day!.d, key);
  assert.deepEqual([p.missions.day!.lvl, p.missions.day!.p], [22, [0, 0, 0]]);
});

test('antes do nível 5 não há missões do dia', () => {
  const { p, step } = setup(4);
  step(() => true);
  assert.equal(p.missions.day, undefined); assert.equal(p.pearls, 0);
});

test('o que volta do banco: progresso mantido, lixo descartado', () => {
  const day = { d: '2026-12-23', lvl: 12, p: [3, 1, 2] };
  assert.deepEqual(normalizeMissions(JSON.parse(JSON.stringify({ active: {}, done: [], day }))).day, day);
  assert.deepEqual(normalizeMissions({ day: { d: '2026-12-23', lvl: 999, p: [999, -4, 'x'] } }).day, { d: '2026-12-23', lvl: 40, p: [dailyGoals('2026-12-23', 40)[0]!.count, 0, 0] });
  for (const bad of [null, 7, 'x', { d: 'hoje', lvl: 5, p: [] }, { d: '2026-12-23', lvl: 5 }]) assert.equal(normalizeMissions({ day: bad }).day, undefined);
  const a = normalizeMissions({ day }), b = cloneMissions(a);
  b.day!.p[0] = 0; assert.equal(a.day!.p[0], 3, 'cópia separada');
});
