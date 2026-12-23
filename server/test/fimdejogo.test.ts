import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CENTER, MAPS, MAX_LEVEL, NO_UPGRADES, START_STOCK, TICK_RATE, seaBlock,
  type MissionKey,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { World, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

function setup() {
  const notices: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} };
  const world = new World(ev, false);
  world.rng = () => 0.5; // todas as balas acertam, nenhuma é crítica
  return { world, notices };
}
let acc = 1;
const captain = (w: World, name: string, level = 55) =>
  w.addPlayer({ accountId: acc++, name, pvpKills: 0, color: '#fff', model: 'galeao', fleet: ['galeao'],
    missions: { active: {}, done: [], tests: testsAt(level) }, gold: 500000, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
/** criatura parada, com casco de sobra para aguentar muitas salvas */
function dummy(w: World, near: PlayerShip) {
  const m = w.spawnMonster('corsario', { x: near.x + 250, y: near.y });
  m.wanderT = 1e9; m.maxHp = m.hp = 1e8; m.def = { ...m.def, dmg: 0, speed: 0 };
  return m;
}

test('mares novos: Cinzas levam às Miragens e daí ao Eclipse, só no último nível', () => {
  assert.ok(MAPS.cinzas.passages.some((p) => p.to === 'miragens'));
  assert.ok(MAPS.miragens.passages.some((p) => p.to === 'eclipse'));
  assert.equal(MAPS.miragens.coin, 'ambar');
  assert.equal(MAPS.eclipse.coin, 'estilha');
  assert.match(seaBlock('miragens', MAX_LEVEL - 1)!, /nível 40/);
  assert.equal(seaBlock('miragens', MAX_LEVEL), null);
  assert.equal(seaBlock('eclipse', MAX_LEVEL), null);
});

