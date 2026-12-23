import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAPS, NO_UPGRADES, REGION_SHOP, SEASON, SEASONS, START_STOCK, activeSeason, nextSeason, seasonEndsAt,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { EventService } from '../src/game/events.ts';
import { World, newShared, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

const brt = (iso: string) => Date.parse(`${iso}T12:00:00-03:00`);

function setup() {
  const notices: string[] = [], announces: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); } };
  const shared = newShared();
  const world = new World(ev, false, MAPS.principal, shared);
  return { world, shared, notices, announces, last: () => notices.at(-1) ?? '' };
}
let acc = 1;
const captain = (w: World) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [], tests: testsAt(30) }, gold: 0, kills: 0, deaths: 0, xp: xpFor(30), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
  Object.assign(p, { x: 2000, y: 1500 });
  return p;
};
type Hit = { damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
const kill = (w: World, t: NpcShip, by: PlayerShip) => { (w as unknown as Hit).damage(t, t.hp + 1e6, by.id, null); w.tick(); };

test('calendário: cada temporada nas suas datas (horário de Brasília), virando o ano', () => {
  assert.equal(activeSeason(brt('2026-12-21')), 'geada');
  assert.equal(activeSeason(brt('2027-01-05')), 'geada');
  assert.equal(activeSeason(brt('2027-01-11')), null);
  assert.equal(activeSeason(brt('2027-02-01')), 'regata');
  assert.equal(activeSeason(brt('2027-06-20')), 'farol');
  assert.equal(activeSeason(brt('2027-10-31')), 'brumas');
  assert.equal(activeSeason(brt('2027-09-01')), null);
  // a geada de dezembro acaba à meia-noite de 11/01 (Brasília)
  assert.equal(seasonEndsAt('geada', brt('2026-12-21')), Date.parse('2027-01-11T00:00:00-03:00'));
  assert.equal(seasonEndsAt('geada', brt('2027-01-05')), Date.parse('2027-01-11T00:00:00-03:00'));
  assert.equal(nextSeason(brt('2027-01-11')).key, 'regata');
});

test('temporada: caçadas soltam a moeda dela, e a criatura da temporada paga a todos que dividem', () => {
  const { world, shared } = setup();
  shared.season = 'geada';
  const p = captain(world);
  for (let i = 0; i < 60 && p.coins.floco === 0; i++) {
    const m = world.spawnMonster('serpe', { x: 2100, y: 1500 });
    kill(world, m, p);
  }
  assert.ok(p.coins.floco > 0, 'flocos nas caçadas');
  assert.equal(p.coins.concha, 0);

  const q = captain(world), before = { p: p.coins.floco, q: q.coins.floco, ficha: p.coins.ficha };
  const boss = world.spawnEventMonster(SEASONS.geada.boss, { x: 2200, y: 1500 });
  (world as unknown as Hit).damage(boss, boss.hp * 0.4, q.id, null);
  kill(world, boss, p);
  assert.ok(p.coins.floco - before.p >= SEASON.boss[0]);
  assert.ok(q.coins.floco - before.q >= SEASON.boss[0]);
  assert.equal(p.coins.ficha, before.ficha, 'criatura de temporada não paga ficha de festa');
});

test('mercado da temporada só abre na temporada; a sobra vira ouro quando ela acaba', () => {
  const { world, shared, last } = setup();
  const p = captain(world);
  const h = world.map.spawn;
  Object.assign(p, { x: h.x, y: h.y });
  p.coins.floco = 200;
  shared.season = null;
  world.commandRegion(p, 'floco_geada');
  assert.match(last(), /só abre durante Festival das Lanternas Geladas/);
  assert.equal(p.coins.floco, 200);
  shared.season = 'geada';
  const geada = p.stock.geada;
  world.commandRegion(p, 'floco_geada');
  assert.equal(p.coins.floco, 200 - REGION_SHOP.floco_geada.price);
  assert.equal(p.stock.geada, geada + REGION_SHOP.floco_geada.give.stock!.geada!);
  world.commandRegion(p, 'floco_design');
  assert.ok(p.designs.owned.includes('lanternas_geladas'));

  // na temporada, nada muda
  assert.equal(world.convertSeasonCoins(p), 0);
  shared.season = 'regata';
  const left = p.coins.floco, gold = p.gold;
  assert.equal(world.convertSeasonCoins(p), left * SEASON.leftoverGold);
  assert.equal(p.gold, gold + left * SEASON.leftoverGold);
  assert.equal(p.coins.floco, 0);
  assert.match(last(), /viraram/);
});

test('serviço de eventos: liga a temporada, sobe a criatura e não confunde com o Kraken', () => {
  const { world, shared, announces } = setup();
  let now = brt('2026-12-21');
  let converted = 0;
  const events = new EventService({ seas: () => [world], home: () => world, broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); }, shared,
    convertLeftovers: () => { converted++; } });
  events.now = () => now;
  events.tick();
  assert.equal(shared.season, 'geada');
  assert.ok(announces.some((t) => /Lanternas Geladas começou/.test(t)));
  assert.equal(events.snap().season?.active?.key, 'geada');
  assert.ok(!world.eventMonsterAlive(SEASONS.geada.boss));
  now += 6 * 60_000;
  events.tick();
  assert.ok(world.eventMonsterAlive(SEASONS.geada.boss), 'a Baleia das Lanternas subiu');

  // o Kraken começa e afunda: a caçada termina mesmo com a baleia viva
  events.startNow('kraken');
  assert.ok(world.eventMonsterAlive('kraken'));
  for (const o of world.ships.values()) if (o.kind === 'npc' && o.type === 'kraken') world.removeShip(o.id);
  events.tick();
  assert.equal(events.snap().active, null);
  assert.ok(world.eventMonsterAlive(SEASONS.geada.boss), 'a baleia continua');

  // a temporada acaba: a baleia vai embora e a sobra é trocada
  now = brt('2027-01-12');
  events.tick();
  assert.equal(shared.season, null);
  assert.ok(!world.eventMonsterAlive(SEASONS.geada.boss));
  assert.equal(converted, 1);
});
