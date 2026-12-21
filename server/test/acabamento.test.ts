import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CAULDRON, CAULDRON_KEYS, CAULDRON_PRIZES, HARBOR, MAPS, NO_UPGRADES, START_STOCK, WRECK, cauldronCost, rollCauldron, xpForLevel,
  type CauldronPrize, type CauldronPrizeKey, type ServerMsg,
} from '@seawar/shared';
import { World, newShared, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

function setup() {
  const notices: string[] = [], sent: ServerMsg[] = [], near: ServerMsg[] = [];
  const ev: WorldEvents = { near: (_p, m) => near.push(m), progress: () => {}, notify: (_s, t) => notices.push(t), to: (_s, m) => sent.push(m), broadcast: () => {} };
  const world = new World(ev, false, MAPS.principal, newShared());
  return { world, notices, sent, near, last: () => notices.at(-1) ?? '' };
}
let acc = 1;
const captain = (w: World, lvl = 20) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: ['prova_travessia', 'prova_tormenta', 'prova_cinzas'] }, gold: 0, kills: 0, deaths: 0, xp: xpForLevel(lvl), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
  return p;
};
const toPort = (p: PlayerShip) => Object.assign(p, { x: HARBOR.x, y: HARBOR.y, destX: null, destY: null });
type Cauldron = { cauldronPrize: (s: PlayerShip, k: CauldronPrizeKey) => string };

test('destroços: passar por cima recolhe ouro, some do mar e volta depois', () => {
  const { world, last } = setup();
  const p = captain(world);
  Object.assign(p, { x: 2600, y: 1500 });
  const before = world.wrecks.length;
  world.spawnWrecks(1);
  assert.equal(world.wrecks.length, before + 1);
  const w = world.wrecks.at(-1)!;
  Object.assign(p, { x: w.x, y: w.y, destX: null, destY: null });
  const gold = p.gold;
  world.tick();
  assert.ok(!world.wrecks.some((x) => x.id === w.id), 'destroço recolhido');
  assert.ok(p.gold - gold >= WRECK.gold[0], 'ouro dos destroços');
  assert.match(last(), /Destroços recolhidos/);
  assert.equal((world as unknown as { wreckT: number[] }).wreckT.length, 1, 'mar permanente: destroço novo vem depois');
});

test('chegada ao mar: pilar de luz para quem está perto', () => {
  const { world, near } = setup();
  const p = captain(world);
  world.attach(p, { x: 1000, y: 1000 });
  assert.ok(near.some((m) => m.type === 'tele' && m.x === 1000 && m.y === 1000));
});

test('caldeirão: sorteio por peso, do mais comum ao design raro', () => {
  assert.equal(rollCauldron(0), CAULDRON_KEYS[0]);
  assert.equal(rollCauldron(0.99999), 'design');
  const count: Partial<Record<CauldronPrizeKey, number>> = {};
  for (let i = 0; i < 1000; i++) { const k = rollCauldron(i / 1000); count[k] = (count[k] ?? 0) + 1; }
  for (const k of CAULDRON_KEYS) assert.ok((count[k] ?? 0) > 0, `${k} sai às vezes`);
  assert.ok((count.ouro ?? 0) > (count.design ?? 0) * 10);
  assert.ok(CAULDRON_PRIZES.design.rare);
  assert.ok(cauldronCost(10) < cauldronCost(1) * 10, 'dez lances saem mais baratos');
});

test('caldeirão: só no porto, com nível e pérolas; dez lances dão dez prêmios', () => {
  const { world, sent, last } = setup();
  const p = captain(world);
  p.pearls = 200;
  Object.assign(p, { x: 2600, y: 1500 });
  world.commandCauldron(p, 1);
  assert.match(last(), /porto/);
  assert.equal(p.pearls, 200);

  toPort(p);
  world.commandCauldron(p, 10);
  const msg = sent.find((m) => m.type === 'cauldron') as { prizes: CauldronPrize[] } | undefined;
  assert.ok(msg, 'resultado do caldeirão');
  assert.equal(msg.prizes.length, 10);
  assert.ok(p.pearls <= 200 - CAULDRON.packPearls + 20 * 10 + CAULDRON.designRefund * 10);

  const low = captain(world, 2); toPort(low); low.pearls = 100;
  world.commandCauldron(low, 1);
  assert.match(last(), /nível/);
  assert.equal(low.pearls, 100);

  const poor = captain(world); toPort(poor); poor.pearls = 5;
  world.commandCauldron(poor, 1);
  assert.match(last(), /Faltam pérolas/);
});

test('caldeirão: o design sai uma vez; repetido vira pérolas', () => {
  const { world } = setup();
  const p = captain(world);
  const c = world as unknown as Cauldron;
  c.cauldronPrize(p, 'design');
  assert.ok(p.designs.owned.includes('espuma_mares'));
  const pearls = p.pearls;
  c.cauldronPrize(p, 'design');
  assert.equal(p.pearls - pearls, CAULDRON.designRefund);
  assert.equal(p.designs.owned.filter((d) => d === 'espuma_mares').length, 1);
  const cr = p.crystals; c.cauldronPrize(p, 'cristais'); assert.ok(p.crystals > cr);
  const kits = p.stock.kit; c.cauldronPrize(p, 'kit'); assert.ok(p.stock.kit > kits);
});
