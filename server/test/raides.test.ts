import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BONUS_MAPS, BONUS_RULES, COINS, MAPS, NO_UPGRADES, RAID, REGION_SHOP, REPAIR_KIT, START_STOCK, TICK_RATE,
  type MapDef, type MapKey,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

function setup(map: MapDef = MAPS.principal) {
  const notices: string[] = [], trips: { s: PlayerShip; to: MapKey }[] = [];
  const ev: WorldEvents = {
    near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {},
    travel: (s, to) => trips.push({ s, to }),
  };
  const world = new World(ev, false, map);
  return { world, notices, trips, last: () => notices.at(-1) ?? '' };
}
let acc = 1;
const captain = (w: World, level = 40) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [], tests: testsAt(level) }, gold: 100_000, kills: 0, deaths: 0, xp: xpFor(level),
    stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
  const h = w.map.spawn;
  Object.assign(p, { x: h.x, y: h.y });
  return p;
};
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
type Hit = { damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
const hit = (w: World, t: NpcShip | PlayerShip, n: number, by: PlayerShip | null) => (w as unknown as Hit).damage(t, n, by?.id ?? null, null);
const party = (w: World, ...ps: PlayerShip[]) => { for (const q of ps.slice(1)) { w.commandPartyInvite(ps[0]!, q.id); w.commandPartyAnswer(q, ps[0]!.id, true); } };

test('raide: o medalhão leva à Baía do Motim e é gasto', () => {
  const { world, trips, last } = setup();
  const p = captain(world, 30);
  world.commandRaid(p);
  assert.match(last(), /Medalhão do Motim/);
  assert.equal(trips.length, 0);
  p.stock.medalhao = 2;
  p.combatT = 5;
  world.commandRaid(p);
  assert.match(last(), /Em combate/);
  p.combatT = 0;
  world.commandRaid(p);
  assert.deepEqual(trips.map((t) => t.to), ['motim']);
  assert.equal(p.stock.medalhao, 1);
  const novato = captain(world, 20);
  novato.stock.medalhao = 1;
  world.commandRaid(novato);
  assert.match(last(), /nível 25/);
  assert.equal(novato.stock.medalhao, 1);
});

test('raide: cem amotinados chamam o Capitão Motineiro; o superchefe tem relógio próprio', () => {
  const { world } = setup(MAPS.motim);
  const p = captain(world, 40);
  const pirate = world.spawnMonster('amotinado', { x: 1500, y: 1800 });
  (world as unknown as { pirateSunk: number }).pirateSunk = RAID.quota - 1;
  hit(world, pirate, 1e7, p);
  world.tick();
  assert.ok([...world.ships.values()].some((o) => o.kind === 'npc' && o.type === 'alm_motim' && !o.dead), 'o Capitão Motineiro surgiu');
  assert.ok(world.bossT > RAID.bossEvery - 5 && world.bossT <= RAID.bossEvery, 'relógio do superchefe correndo');
  world.bossT = 0.01;
  world.tick();
  assert.ok([...world.ships.values()].some((o) => o.kind === 'npc' && o.type === 'rei_motim'), 'o Rei das Marés Negras surgiu');
});

test('raide: quem afunda lá dentro volta ao Mar do Farol', () => {
  const { world, trips, notices } = setup(MAPS.motim);
  const p = captain(world, 40);
  Object.assign(p, { x: 1500, y: 1800 });
  hit(world, p, p.hp + p.ward + 1e5, null);
  assert.ok(p.dead);
  ticks(world, 6);
  assert.deepEqual(trips.map((t) => t.to), ['principal']);
  assert.ok(notices.some((n) => /outro Medalhão/.test(n)));
});

test('mapa de grupo: a Garganta Abissal pede três capitães do grupo no mesmo mar', () => {
  const { world } = setup();
  const a = captain(world), b = captain(world), c = captain(world);
  a.pieces.abismo = 8;
  party(world, a, b);
  assert.match(world.bonusBlock(a, 'abismo')!, /pede 3 capitães/);
  party(world, a, c);
  assert.equal(world.bonusBlock(a, 'abismo'), null);
  c.combatT = 5; // em combate não conta
  assert.match(world.bonusBlock(a, 'abismo')!, /agora: 2/);
  assert.equal(BONUS_MAPS.fenda.minCrew, undefined);
});

test('mapa de grupo: os navios revidam em quem mais os fere', () => {
  const { world } = setup(MAPS.abismo);
  const tanque = captain(world), atirador = captain(world);
  Object.assign(tanque, { x: 1200, y: 1200 }); Object.assign(atirador, { x: 1300, y: 1200 });
  const m = world.spawnMonster('incendiario', { x: 1250, y: 1500 });
  m.dmgBy.set(atirador.id, 100).set(tanque.id, 50);
  world.tick();
  assert.equal(m.targetId, atirador.id);
  m.dmgBy.set(tanque.id, 150); // passou o outro
  world.tick();
  assert.equal(m.targetId, tanque.id);
  m.dmgBy.clear();
  Object.assign(atirador, { x: 1250, y: 1450 }); // ninguém feriu: não ataca
  world.tick();
  assert.equal(m.targetId, null);
});

test('mapa de grupo: o kit de reparo conserta também os companheiros perto', () => {
  const { world } = setup(MAPS.abismo);
  const cura = captain(world), amigo = captain(world), longe = captain(world);
  party(world, cura, amigo, longe);
  Object.assign(amigo, { x: cura.x + 200 }); Object.assign(longe, { x: cura.x + 1500 });
  amigo.hp = amigo.maxHp * 0.2; longe.hp = longe.maxHp * 0.2;
  world.commandUse(cura, 'kit'); // casco do curandeiro já está cheio: vale pelos companheiros
  assert.ok(Math.abs(amigo.hp - amigo.maxHp * (0.2 + REPAIR_KIT.heal * BONUS_RULES.kitShare)) < 1);
  assert.equal(longe.hp, longe.maxHp * 0.2);
  assert.equal(cura.stock.kit, START_STOCK.kit - 1);
});

test('Fenda: cada onda vencida paga selos, e o baú também', () => {
  const { world } = setup(MAPS.fenda);
  const p = captain(world, 40);
  world.startRun([p]);
  ticks(world, 6); // primeira onda chega
  const wave = () => [...world.ships.values()].filter((o): o is NpcShip => o.kind === 'npc' && !o.dead);
  assert.ok(wave().length > 0);
  for (const m of wave()) hit(world, m, 1e7, p);
  ticks(world, 4);
  assert.equal(p.coins.selo, BONUS_MAPS.fenda.waveCoin!.n);
  const def = BONUS_MAPS.fenda, before = { ...p.coins }, pearls = p.pearls;
  for (let n = 1; n < def.waves.length; n++) {
    ticks(world, def.pause! + 1);
    assert.equal(world.runSnap()!.wave, n + 1);
    for (let k = 0; k < 5 && wave().length; k++) for (const m of wave()) hit(world, m, 1e8, p);
    ticks(world, 1);
  }
  assert.equal(def.waves.length, 15);
  assert.equal(world.runSnap()!.st, 'vitoria');
  assert.equal(p.coins.planta - before.planta, 1);
  assert.ok(p.coins.dobrao - before.dobrao >= 650);
  assert.ok(p.pearls - pearls >= 32_000);
  assert.ok(p.coins.selo >= def.waves.length * def.waveCoin!.n + 10);
  assert.ok(Object.keys(p.ws.bag).some((id) => /:[56]$/.test(id)));
});

test('Loja da Fenda: os selos valem em qualquer mar; as moedas dos mares, só no mar delas', () => {
  const { world, last } = setup();
  const p = captain(world, 30);
  p.coins.selo = 100; p.coins.obsidiana = 100;
  world.commandRegion(p, 'selo_medalhao');
  assert.equal(p.stock.medalhao, 1);
  assert.equal(p.coins.selo, 100 - REGION_SHOP.selo_medalhao.price);
  world.commandRegion(p, 'cristais');
  assert.match(last(), /Mar das Cinzas/);
  assert.equal(p.coins.obsidiana, 100);
  assert.ok(COINS.selo.anyPort);
});
