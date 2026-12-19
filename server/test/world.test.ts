import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO, HARBOR } from '@seawar/shared';
import { World, inHarbor, type PlayerShip } from '../src/game/world.ts';

function setup() {
  const progressed: PlayerShip[] = [];
  const world = new World({ near: () => {}, progress: (s) => progressed.push(s) }, 0);
  return { world, progressed };
}
const player = (w: World, name = 'A') =>
  w.addPlayer({ accountId: 1, name, color: '#fff', model: 'sloop', gold: 0, kills: 0, deaths: 0 });

test('jogador nasce no porto, fora dos píeres', () => {
  const { world } = setup();
  for (let i = 0; i < 50; i++) {
    const s = player(world);
    assert.ok(inHarbor(s));
    const d = Math.hypot(s.x - HARBOR.x, s.y - HARBOR.y);
    assert.ok(d >= 130 && d <= 190);
  }
});

test('navio anda até o destino', () => {
  const { world } = setup();
  const s = player(world);
  const goal = { x: s.x + 300, y: s.y };
  world.commandMove(s, goal.x, goal.y);
  for (let i = 0; i < 20 * 6; i++) world.tick();
  assert.ok(Math.hypot(s.x - goal.x, s.y - goal.y) < 20, `parou em ${s.x},${s.y}`);
});

test('combate: afundar outro jogador dá ouro e abate', () => {
  const { world, progressed } = setup();
  const a = player(world, 'A'), b = player(world, 'B');
  // leva os dois para mar aberto, lado a lado e dentro do alcance
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 600 + AMMO.ferro.range - 50, y: 1800 });
  world.commandTarget(a, b.id);
  a.chase = false;
  for (let i = 0; i < 20 * 30 && !b.dead; i++) world.tick();
  assert.equal(b.dead, true);
  assert.equal(a.kills, 1);
  assert.equal(a.gold, 50);
  assert.equal(b.deaths, 1);
  assert.ok(progressed.includes(a) && progressed.includes(b));
});

test('não há dano dentro do porto', () => {
  const { world } = setup();
  const a = player(world, 'A'), b = player(world, 'B');
  Object.assign(a, { x: 600, y: 1800 }); // a fora, b dentro do porto
  world.commandTarget(a, b.id); a.chase = false;
  Object.assign(a, { x: b.x - 200, y: b.y });
  for (let i = 0; i < 20 * 10; i++) world.tick();
  assert.equal(b.hp, b.maxHp);
});
