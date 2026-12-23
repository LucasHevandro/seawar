// Passe da temporada: levas, pontos, degraus, troca de temporada e o que volta do banco.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DAILY, MAPS, MAX_STOCK, PASS, PASS_GOALS, PASS_MAX, PASS_STEPS, SEASONS, SEASON_KEYS, START_STOCK, cloneMissions, dailyGoals, dailyPearls, normalizeMissions,
  passId, passOpen, passOpensAt, passPrize, passText, seasonBeganAt, seasonEndsAt, testsFor, xpAt, type DailyGoal, type PassKind,
} from '@seawar/shared';
import { World, newShared, type NpcShip, type PlayerShip } from '../src/game/world.ts';

const DAY = 86400e3, brt = (iso: string) => Date.parse(`${iso}T12:00:00-03:00`);
type Inner = {
  seasonStep(s: PlayerShip, k: PassKind, n?: number): void; dailyStep(s: PlayerShip, m: (g: DailyGoal) => boolean): void;
  damage(t: unknown, n: number, by: number, a: null): void;
};
function setup(lvl = 12, at = '2026-12-23') {
  const notices: string[] = [], shared = newShared();
  shared.season = 'geada';
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false, MAPS.correntes, shared);
  const clock = { t: brt(at) }; world.now = () => clock.t;
  const p = world.addPlayer({ accountId: 5, name: 'Festeiro', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [], tests: testsFor(lvl) }, gold: 0, kills: 0, deaths: 0, xp: xpAt(lvl), stock: { ...START_STOCK } });
  world.tick();
  const inner = world as unknown as Inner;
  return { world, shared, p, notices, clock, step: (k: PassKind, n?: number) => inner.seasonStep(p, k, n), inner };
}

test('levas: abrem de cinco em cinco dias, virando o ano, e todas cabem em cada temporada', () => {
  assert.equal(seasonBeganAt('geada', brt('2026-12-23')), Date.parse('2026-12-10T00:00:00-03:00'));
  assert.equal(seasonBeganAt('geada', brt('2027-01-05')), Date.parse('2026-12-10T00:00:00-03:00'));
  assert.equal(passId('geada', brt('2026-12-23')), passId('geada', brt('2027-01-05')));
  assert.notEqual(passId('geada', brt('2026-12-23')), passId('geada', brt('2027-12-23')));
  for (const k of SEASON_KEYS) {
    const [m, d] = SEASONS[k].from, t = Date.UTC(2027, m - 1, d, 15);
    assert.deepEqual([0, 4, 8, 12].map((i) => passOpen(k, i, t)), [true, false, false, false], k);
    assert.ok(seasonEndsAt(k, t) - passOpensAt(k, 3, t) >= 6 * DAY, `${k}: a última leva tem ao menos seis dias`);
    for (const g of PASS_GOALS) assert.ok(!/undefined/.test(passText(g, k)));
  }
  assert.ok(PASS_GOALS.length * PASS.goal < PASS_MAX && PASS_GOALS.length * PASS.goal + 15 * DAILY.slots * PASS.daily >= PASS_MAX, 'as missões sozinhas não bastam; com quinze dias completos, sim');
});

test('missão fechada não conta; aberta paga pontos uma vez, e os degraus pagam na hora', () => {
  const { p, step, notices } = setup(12, '2026-12-11');
  step('pirate', 50); assert.equal(p.missions.pass!.pts, 0);
  step('beast', 29); assert.equal(p.missions.pass!.pts, 0);
  step('beast'); step('beast', 40);
  assert.deepEqual([p.missions.pass!.pts, p.missions.pass!.p[0], p.missions.pass!.p[8]], [100, 30, 0]);
  assert.equal(p.coins.floco, 0);
  step('glint', 10); assert.equal(p.coins.floco, 10); assert.equal(p.missions.pass!.n, 1);
  step('wreck', 10); assert.equal(p.pearls, dailyPearls(12)); assert.equal(p.missions.pass!.n, 2);
  assert.match(notices.at(-1)!, /degrau 2 de 12/);
});

test('missão do dia dá pontos, e o dia completo conta', () => {
  const { p, inner } = setup(12);
  for (const g of dailyGoals(p.missions.day!.d, 12)) for (let i = 0; i < g.count; i++) inner.dailyStep(p, (o) => o.kind === g.kind);
  assert.equal(p.missions.pass!.pts, DAILY.slots * PASS.daily);
  assert.equal(p.missions.pass!.p[PASS_GOALS.findIndex((g) => g.kind === 'daily')], 1);
});

test('afundar de verdade conta; a criatura da temporada dá pontos e moedas', () => {
  const { world, p, inner } = setup(30);
  const sink = (n: NpcShip) => inner.damage(n, n.hp + 1e6, p.id, null);
  const at = (k: PassKind) => p.missions.pass!.p[PASS_GOALS.findIndex((g) => g.kind === k)]!;
  sink(world.spawnMonster('serpe', { x: p.x + 100, y: p.y }));
  sink(world.spawnMonster('bucaneiro', { x: p.x + 100, y: p.y }));
  assert.deepEqual([at('beast'), at('pirate'), at('board')], [1, 1, 0]);
  sink(world.spawnMonster('baleia_lanternas', { x: p.x + 100, y: p.y }));
  assert.equal(at('boss'), 1); assert.equal(at('coin'), 10);
  assert.equal(p.missions.pass!.pts, PASS.boss + 2 * PASS.goal);
});

test('último degrau: o design da temporada, ou pérolas para quem já o tem; pontos param no fim', () => {
  for (const had of [false, true]) {
    const { p, step } = setup(30);
    if (had) p.designs.owned.push('lanternas_geladas');
    p.missions.pass!.pts = PASS_MAX - 50; p.missions.pass!.n = PASS_STEPS - 1;
    p.stock.geada = MAX_STOCK;
    step('boss');
    assert.deepEqual([p.missions.pass!.pts, p.missions.pass!.n], [PASS_MAX, PASS_STEPS]);
    assert.equal(p.designs.owned.filter((k) => k === 'lanternas_geladas').length, 1);
    assert.equal(p.pearls, had ? 3 * dailyPearls(30) : 0);
    step('boss'); assert.equal(p.missions.pass!.n, PASS_STEPS);
  }
});

test('sem temporada ou abaixo do nível 5 não há passe; temporada nova recomeça', () => {
  const low = setup(4); low.step('beast', 99); assert.equal(low.p.missions.pass, undefined);
  const { p, shared, step, clock, world } = setup(12);
  step('beast', 30); assert.equal(p.missions.pass!.pts, 100);
  shared.season = null; step('glint', 10); assert.equal(p.missions.pass!.pts, 100);
  shared.season = 'regata'; clock.t = brt('2027-01-26');
  for (let i = 0; i < 25; i++) world.tick();
  assert.deepEqual([p.missions.pass!.k, p.missions.pass!.pts, p.missions.pass!.n], ['regata', 0, 0]);
});

test('prêmios que só servem mais adiante viram pérolas para quem está começando', () => {
  for (const k of SEASON_KEYS) for (let i = 0; i < PASS_STEPS; i++) {
    const g = passPrize(k, i, 5);
    assert.ok(g.kind !== 'cards' && g.kind !== 'dobrao');
  }
  assert.ok(Array.from({ length: PASS_STEPS }, (_, i) => passPrize('geada', i, 30).kind).includes('dobrao'));
});

test('o que volta do banco: progresso mantido, lixo descartado', () => {
  const pass = { k: 'geada' as const, id: '2027-01-10', p: PASS_GOALS.map(() => 1), pts: 320, n: 2 };
  assert.deepEqual(normalizeMissions(JSON.parse(JSON.stringify({ pass }))).pass, pass);
  const big = normalizeMissions({ pass: { ...pass, p: [999, -1, 'x'], pts: 1e9, n: 99 } }).pass!;
  assert.deepEqual([big.p[0], big.p[1], big.p[2], big.p[3], big.pts, big.n], [30, 0, 0, 0, PASS_MAX, PASS_STEPS]);
  for (const bad of [null, 7, { ...pass, k: 'x' }, { ...pass, id: 3 }, { ...pass, p: null }]) assert.equal(normalizeMissions({ pass: bad }).pass, undefined);
  const a = normalizeMissions({ pass }), b = cloneMissions(a);
  b.pass!.p[0] = 9; assert.equal(a.pass!.p[0], 1, 'cópia separada');
});
