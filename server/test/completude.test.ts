import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAPS, NO_UPGRADES, SEA_KEYS, START_STOCK, xpForLevel, type ServerMsg } from '@seawar/shared';
import { World, newShared, type WorldEvents } from '../src/game/world.ts';

function setup() {
  const notices: string[] = [], sent: ServerMsg[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: (_s, m) => sent.push(m), broadcast: () => {} };
  const world = new World(ev, false, MAPS.principal, newShared());
  return { world, notices, sent, last: () => notices.at(-1) ?? '' };
}
let acc = 1;
const captain = (w: World, lvl = 20) => w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
  missions: { active: {}, done: [] }, gold: 0, kills: 0, deaths: 0, xp: xpForLevel(lvl), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });

test('placa do navio leva a divisão da liga do capitão', () => {
  const { world } = setup();
  const p = captain(world);
  assert.equal(World.pack(p).dv, undefined);
  p.div = 'ouro';
  assert.equal(World.pack(p).dv, 'ouro');
});

test('cada mar de região tem bioma próprio; o Mar do Farol fica no clássico', () => {
  assert.equal(MAPS.principal.biome, undefined);
  for (const k of ['correntes', 'tormenta', 'cinzas', 'miragens', 'eclipse', 'fenda'] as const) assert.ok(MAPS[k].biome, `${k} sem bioma`);
  assert.ok(SEA_KEYS.length > 0);
});
