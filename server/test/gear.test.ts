import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CANNONS, CANNON_MAX_LEVEL, CRYSTAL, EXTENSIONS, EXT_SLOTS, FORGE, CENTER, MONSTERS, NO_UPGRADES, SHIP_MODELS, START_STOCK, TICK_RATE,
  cannonUpCost, forgeCost, normalizeGear, skillPoints,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { World, type PlayerShip } from '../src/game/world.ts';

/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

function setup() {
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false);
  world.rng = () => 0.5;
  return { world, notices };
}
let acc = 1;
const captain = (w: World, level = 20) => {
  const p = w.addPlayer({ accountId: acc++, name: 'Armeiro', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop', 'bergantim'],
    missions: { active: {}, done: [], tests: testsAt(level) }, gold: 500_000, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
  Object.assign(p, { x: CENTER.x, y: CENTER.y });
  return p;
};
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };

test('melhorar canhões: ouro, uma vez para todas as peças iguais, até o nível 5', () => {
  const { world, notices } = setup();
  const p = captain(world, 4), n0 = p.bat;
  world.commandGear(p, { action: 'cannonUp', key: 'almirante' });
  assert.match(notices.at(-1)!, /ainda não tem/);
  p.gold = cannonUpCost('ferro', 0)! - 1;
  world.commandGear(p, { action: 'cannonUp', key: 'ferro' });
  assert.match(notices.at(-1)!, /Ouro insuficiente/);
  p.gold = 15_000; // 1.000 + 2.000 + 3.000 + 4.000 + 5.000
  for (let i = 0; i < 7; i++) world.commandGear(p, { action: 'cannonUp', key: 'ferro' });
  assert.match(notices.at(-1)!, /já está no nível máximo/);
  assert.deepEqual([p.gear.wl.ferro, p.gold], [CANNON_MAX_LEVEL, 0]);
  assert.equal(p.bat.dmg, n0.dmg + 5 * CANNONS.ferro.per.dmg);
  assert.ok(p.bat.cooldown < n0.cooldown && p.bat.n === n0.n);
  // em combate, melhora; mas não mexe nas peças do navio
  p.combatT = 5;
  world.commandGear(p, { action: 'extUnfit', slot: 0 });
  assert.match(notices.at(-1)!, /Em combate/);
  world.commandEquip(p, { action: 'clear', cat: 'canhoes' });
  assert.equal(p.bat.n, 20);
});

test('extensões: compra, encaixe por navio e bônus no navio em uso', () => {
  const { world, notices } = setup();
  const p = captain(world);
  p.crystals = 20;
  const sp = p.speed;
  world.commandGear(p, { action: 'extBuy', key: 'vela_latina' });
  world.commandGear(p, { action: 'extBuy', key: 'viga_ferro' });
  assert.equal(p.gear.ext.owned.vela_latina, 1);
  assert.equal(p.crystals, 20 - EXTENSIONS.viga_ferro.crystals);
  world.commandGear(p, { action: 'extFit', key: 'vela_latina', slot: 0 });
  assert.equal(p.speed, Math.round(SHIP_MODELS.sloop.speed * (1 + EXTENSIONS.vela_latina.bonus.speed!)));
  assert.ok(p.speed > sp);
  // a mesma vela não encaixa duas vezes
  world.commandGear(p, { action: 'extFit', key: 'vela_latina', slot: 1 });
  assert.match(notices.at(-1)!, /Nenhuma Vela latina livre/);
  // encaixe além do navio é ignorado
  world.commandGear(p, { action: 'extFit', key: 'viga_ferro', slot: EXT_SLOTS.sloop });
  assert.equal(p.gear.ext.fit.sloop?.[EXT_SLOTS.sloop], undefined);
  // outro navio tem os próprios encaixes
  world.commandSwitchShip(p, 'bergantim');
  assert.equal(p.bonus.speed, 0);
  world.commandGear(p, { action: 'extFit', key: 'viga_ferro', slot: 2 });
  assert.ok(Math.abs(p.bonus.hp - EXTENSIONS.viga_ferro.bonus.hp!) < 1e-9);
  world.commandGear(p, { action: 'extUnfit', slot: 2 });
  assert.equal(p.bonus.hp, 0);
  // nível mínimo
  const low = captain(world, 2); low.crystals = 10;
  world.commandGear(low, { action: 'extBuy', key: 'vela_estai' });
  assert.match(notices.at(-1)!, /pede capitão nível 15/);
});

test('forja: cristais viram pontos de habilidade extras, até o limite', () => {
  const { world, notices } = setup();
  const p = captain(world, 5);
  p.crystals = 1000; p.rank = 5; // 4 pontos
  for (let i = 0; i < 4; i++) world.commandSkill(p, 'learn', 'canhoneiro');
  world.commandSkill(p, 'learn', 'canhoneiro');
  assert.match(notices.at(-1)!, /Sem pontos livres/);
  world.commandGear(p, { action: 'forge' }); // vale em qualquer lugar
  assert.equal(p.gear.forged, 1);
  assert.equal(p.crystals, 1000 - forgeCost(0)!);
  world.commandSkill(p, 'learn', 'canhoneiro');
  assert.equal(p.skills.ranks.canhoneiro, 5);
  for (let i = 0; i < FORGE.max + 2; i++) world.commandGear(p, { action: 'forge' });
  assert.equal(p.gear.forged, FORGE.max);
  assert.match(notices.at(-1)!, /todos os/);
  assert.equal(skillPoints(5, FORGE.max), 4 + FORGE.max);
});

test('cristais caem de chefões (para todos que ajudaram) e às vezes de criaturas', () => {
  const { world } = setup();
  const p = captain(world);
  Object.assign(p, { x: 600, y: 1800 });
  const b = world.spawnMonster('leviata', { x: 800, y: 1800 }); b.hp = 1;
  engage(world, p, b.id);
  ticks(world, 2);
  assert.ok(b.dead);
  assert.ok(p.crystals >= CRYSTAL.boss[0] && p.crystals <= CRYSTAL.boss[1], String(p.crystals));
  assert.ok(CRYSTAL.creature(MONSTERS.colosso.power) > CRYSTAL.creature(MONSTERS.serpe.power));
});

test('equipamento salvo no banco e corrigido ao carregar', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const r = await auth.register('Ferreiro', 'navegar1');
  assert.ok(r.ok);
  const p = (await repo.getProgress(r.account.id))!;
  assert.equal(p.crystals, 0);
  assert.deepEqual(p.gear!.cn, { own: { ferro: 20 }, fit: { sloop: { ferro: 20 } } }, 'todo capitão começa com 20 canhões');
  const gear = { wl: { ferro: 3 }, cn: { own: { ferro: 25, almirante: 2 }, fit: { sloop: { ferro: 19, almirante: 2 } }, x: 1 }, ext: { owned: { vela_latina: 1 }, fit: { sloop: ['vela_latina' as const, null] } }, forged: 2 };
  await repo.saveProgress({ ...p, crystals: 42, gear });
  const back = (await repo.getProgress(r.account.id))!;
  assert.equal(back.crystals, 42);
  assert.deepEqual(back.gear, gear);
  // lixo: nível acima do máximo, peça encaixada sem ter, forja demais
  assert.deepEqual(normalizeGear({ wl: { ferro: 99, xyz: 2, bronze: 3 }, cn: { own: { ferro: 3, xyz: 9, almirante: 'x' }, fit: { sloop: { ferro: 500, almirante: 4 }, barco: {} }, x: -4 }, ext: { owned: { vela_latina: 1 }, fit: { sloop: ['vela_latina', 'vela_latina', 'x'] } }, forged: 999 }),
    { wl: { ferro: CANNON_MAX_LEVEL }, cn: { own: { ferro: 20 }, fit: { sloop: { ferro: 20 } } }, ext: { owned: { vela_latina: 1 }, fit: { sloop: ['vela_latina', null] } }, forged: FORGE.max });
});
