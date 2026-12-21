import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAPTAINS, CREW, DESIGNS, EXPEDITIONS, MAPS, NO_UPGRADES, REGION_SHOP, START_STOCK, TROPHIES, normalizeCrew, normalizeDesigns, normalizeShelf,
  shelvesFor, tripHours, xpForLevel,
} from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

function setup() {
  const notices: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} };
  const world = new World(ev, false, MAPS.principal);
  let clock = 1_000_000;
  world.now = () => clock;
  return { world, notices, last: () => notices.at(-1) ?? '', wait: (h: number) => { clock += h * 3600e3; } };
}
let acc = 1;
const captain = (w: World, level = 40, extra: Partial<Parameters<World['addPlayer']>[0]> = {}) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: ['prova_travessia', 'prova_tormenta', 'prova_cinzas'] }, gold: 100_000, kills: 0, deaths: 0, xp: xpForLevel(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES }, ...extra });
  const h = w.map.harbor!;
  Object.assign(p, { x: h.x, y: h.y });
  return p;
};

test('troféus: só entra na estante liberado, respeita o número de estantes e dá o bônus', () => {
  const { world, last } = setup();
  const p = captain(world, 30);
  const hp0 = p.maxHp;
  world.commandTrophy(p, 'casco_pirata', true);
  assert.match(last(), /ainda não liberado/);
  p.ach.stats.piratas = TROPHIES.casco_pirata.goal;
  world.commandTrophy(p, 'casco_pirata', true);
  assert.deepEqual(p.trophies, ['casco_pirata']);
  assert.ok(p.maxHp > hp0, `vida ${hp0} → ${p.maxHp}`);
  assert.equal(world.extraBonus(p).hp, TROPHIES.casco_pirata.bonus.hp);

  Object.assign(p.ach.stats, { criaturas: 5000, chefoes: 99, almirantes: 99, expedicoes: 99 });
  for (const k of ['presa_mil', 'coroa_chefoes', 'estandarte_almirante'] as const) world.commandTrophy(p, k, true);
  assert.equal(p.trophies.length, shelvesFor(30));
  assert.match(last(), /estantes estão cheias/);
  world.commandTrophy(p, 'casco_pirata', false);
  assert.equal(p.maxHp, hp0);
  assert.equal(shelvesFor(40), 4);
  assert.equal(shelvesFor(60), 5);
  assert.deepEqual(normalizeShelf(['presa_mil', 'x', 'presa_mil']), ['presa_mil']);
});

test('Liga de Capitães: recrutar, enviar, esperar a volta (fora do jogo também) e receber no porto', () => {
  const { world, last, wait } = setup();
  const p = captain(world, 40);
  world.commandCrew(p, 'recruit', 'otavio');
  assert.ok(p.crew.otavio === undefined || p.pearls < 0, 'Otávio pede pérolas que o capitão não tem');
  const low = captain(world, 10);
  world.commandCrew(low, 'recruit', 'iara');
  assert.match(last(), /a partir do nível 12/);

  world.commandCrew(p, 'recruit', 'zuma');
  assert.match(last(), /Faltam/); // pede pérolas
  p.pearls = 100;
  world.commandCrew(p, 'recruit', 'zuma');
  assert.equal(p.pearls, 100 - CAPTAINS.zuma.pearls!);
  assert.ok(p.crew.zuma);

  world.commandCrew(p, 'send', 'zuma', 'cinzas');
  assert.match(last(), /nível 4/); // o capitão contratado ainda é nível 1
  world.commandCrew(p, 'send', 'zuma', 'costa');
  assert.equal(p.crew.zuma!.trip!.exp, 'costa');
  assert.equal(tripHours('zuma', 'costa'), EXPEDITIONS.costa.hours * 0.75);
  world.commandCrew(p, 'collect', 'zuma');
  assert.match(last(), /ainda está em viagem/);
  wait(1);
  Object.assign(p, { x: p.x + 2000 });
  world.commandCrew(p, 'collect', 'zuma');
  assert.match(last(), /no porto/);
  const h = world.map.harbor!;
  Object.assign(p, { x: h.x, y: h.y });
  const gold = p.gold;
  world.commandCrew(p, 'collect', 'zuma');
  assert.match(last(), /voltou de Rota da Costa/);
  assert.ok(p.gold >= gold + EXPEDITIONS.costa.gold[0]);
  assert.equal(p.crew.zuma!.trip, undefined);
  assert.equal(p.crew.zuma!.xp, EXPEDITIONS.costa.xp);

  // nove viagens à costa: o capitão sobe de nível
  for (let i = 0; i < 9; i++) { world.commandCrew(p, 'send', 'zuma', 'costa'); wait(1); world.commandCrew(p, 'collect', 'zuma'); }
  assert.equal(p.crew.zuma!.lvl, 2);
  assert.ok(CREW.maxLevel >= 2);
  // a viagem sobrevive ao salvamento
  world.commandCrew(p, 'send', 'zuma', 'costa');
  const back = normalizeCrew(JSON.parse(JSON.stringify(p.crew)));
  assert.deepEqual(back.zuma, p.crew.zuma);
});

test('designs: o Rei das Marés Negras dá o design a quem mais bateu; a loja vende; trocar o visual', () => {
  const { world, last } = setup();
  const p = captain(world, 40), q = captain(world, 40);
  const boss = world.spawnMonster('rei_motim', { x: 1500, y: 1500 });
  Object.assign(p, { x: 1600, y: 1500 }); Object.assign(q, { x: 1600, y: 1600 });
  type Hit = { damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
  (world as unknown as Hit).damage(boss, 10, q.id, null);
  (world as unknown as Hit).damage(boss, boss.hp + 1e6, p.id, null);
  world.tick();
  assert.ok(p.designs.owned.includes('motim'), 'quem mais bateu leva o design');

  world.commandDesign(p, 'liga');
  assert.equal(p.designs.on, null); // não tem
  world.commandDesign(p, 'motim');
  assert.equal(p.designs.on, 'motim');

  const h = world.map.harbor!;
  Object.assign(q, { x: h.x, y: h.y });
  q.coins.insignia = 200;
  world.commandRegion(q, 'insignia_design');
  assert.ok(q.designs.owned.includes('liga'));
  assert.equal(q.coins.insignia, 200 - REGION_SHOP.insignia_design.price);
  world.commandRegion(q, 'insignia_design');
  assert.match(last(), /já tem o design/);
  assert.equal(q.coins.insignia, 200 - REGION_SHOP.insignia_design.price);

  world.commandDesign(p, null);
  assert.equal(p.designs.on, null);
  assert.deepEqual(normalizeDesigns({ owned: ['festa', 'nada'], on: 'abismo' }), { owned: ['festa'], on: null });
  assert.ok(Object.keys(DESIGNS).length >= 6);
});

test('troféus, Liga e designs ficam salvos no banco', async () => {
  const repo = new SqliteRepo(':memory:');
  const r = await new AuthService(repo).register('Salvo', 'senha-de-teste-1');
  if (!r.ok) throw new Error('conta');
  const a = r.account;
  const base = (await repo.getProgress(a.id))!;
  await repo.saveProgress({ ...base, trophies: ['astrolabio'], crew: { iara: { lvl: 3, xp: 20, trip: { exp: 'recifes', end: 123 } } }, designs: { owned: ['festa'], on: 'festa' } });
  const got = (await repo.getProgress(a.id))!;
  assert.deepEqual(got.trophies, ['astrolabio']);
  assert.deepEqual(got.crew, { iara: { lvl: 3, xp: 20, trip: { exp: 'recifes', end: 123 } } });
  assert.deepEqual(got.designs, { owned: ['festa'], on: 'festa' });
});
