import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BELL, MAPS, NO_UPGRADES, RESPAWN_HP, SEA_KEYS, START_STOCK, USE_COOLDOWN, xpForLevel, type ServerMsg } from '@seawar/shared';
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

test('Sino das Marés: salta na direção do destino, gasta o item e entra em recarga', () => {
  const { world, last } = setup();
  const p = captain(world);
  Object.assign(p, { x: 400, y: 3800, angle: 0, destX: 3000, destY: 3800 });
  p.stock.sino = 2;
  world.commandUse(p, 'sino');
  assert.ok(Math.abs(p.x - (400 + BELL.range)) <= 40, `saltou para x=${p.x}`);
  assert.equal(p.stock.sino, 1);
  assert.equal(p.itemCd.sino, USE_COOLDOWN.sino);
  world.commandUse(p, 'sino');
  assert.match(last(), /recarga/);
  assert.equal(p.stock.sino, 1);
});

test('Sino das Marés: sem mar livre (borda do mapa) não gasta o item', () => {
  const { world, last } = setup();
  const p = captain(world);
  Object.assign(p, { x: 70, y: 3800, angle: Math.PI, destX: null, destY: null });
  p.stock.sino = 1;
  world.commandUse(p, 'sino');
  assert.match(last(), /mar livre/);
  assert.equal(p.stock.sino, 1);
  assert.equal(p.x, 70);
});

test('afundar: o navio volta com parte do casco, não inteiro', () => {
  const { world } = setup();
  const p = captain(world);
  Object.assign(p, { x: 2600, y: 2600 });
  Object.assign(p, { hp: 1, ward: 0, poisonT: 2, poisonDps: 500 });
  for (let i = 0; i < 20 && !p.dead; i++) world.tick();
  assert.ok(p.dead, 'afundou');
  for (let i = 0; i < 400 && p.dead; i++) world.tick();
  assert.ok(!p.dead, 'renasceu');
  assert.equal(p.hp, Math.ceil(p.maxHp * RESPAWN_HP));
});
