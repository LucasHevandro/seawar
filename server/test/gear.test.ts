import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, CRYSTAL, EXTENSIONS, EXT_SLOTS, FORGE, HARBOR, MONSTERS, NO_UPGRADES, SHIP_MODELS, START_STOCK, TICK_RATE, WEAPON_UP, WEAPONS,
  MAX_LEVEL, ammoFor, forgeCost, normalizeGear, skillPoints, weaponUpCost, xpForRank,
} from '@seawar/shared';
import { doneFor } from './niveis.ts';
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
  const p = w.addPlayer({ accountId: acc++, name: 'Armeiro', pvpKills: 0, weapons: ['bronze', 'longo'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop', 'bergantim'],
    missions: { active: {}, done: doneFor(level) }, gold: 50_000, kills: 0, deaths: 0, xp: xpForRank(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  return p;
};
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };

test('nível de canhão: custa ouro e cristais, pede nível do capitão e melhora a arma equipada', () => {
  const { world, notices } = setup();
  const p = captain(world, 4);
  const c0 = weaponUpCost('bronze', 0)!;
  world.commandGear(p, { action: 'weaponUp', key: 'bronze' });
  assert.match(notices.at(-1)!, /Cristais insuficientes/);
  p.crystals = 100;
  const dmg0 = p.dmgMul, gold = p.gold;
  world.commandGear(p, { action: 'weaponUp', key: 'bronze' });
  assert.equal(p.gear.wl.bronze, 1);
  assert.equal(p.gold, gold - c0.gold);
  assert.equal(p.crystals, 100 - c0.crystals);
  assert.ok(Math.abs(p.dmgMul / dmg0 - (1 + WEAPON_UP.per.dmg) / 1) < 0.01);
  assert.ok(Math.abs(p.bonus.cooldown - WEAPON_UP.per.cooldown) < 1e-9);
  // a cada dois níveis do canhão, um nível a mais de capitão
  world.commandGear(p, { action: 'weaponUp', key: 'bronze' });
  world.commandGear(p, { action: 'weaponUp', key: 'bronze' });
  assert.equal(p.gear.wl.bronze, 2);
  assert.match(notices.at(-1)!, /pede capitão nível 2/);
  assert.equal(weaponUpCost('cometa', WEAPON_UP.max - 1)!.level, MAX_LEVEL); // nenhum degrau passa do último nível
  // o bônus é só da arma equipada
  world.commandEquipWeapon(p, 'longo');
  assert.equal(p.bonus.cooldown, 0);
  world.commandEquipWeapon(p, 'bronze');
  assert.ok(p.bonus.cooldown > 0);
  // armas mais fortes custam mais
  assert.ok(weaponUpCost('morteiro', 0)!.gold > weaponUpCost('bronze', 0)!.gold);
  assert.equal(weaponUpCost('bronze', WEAPON_UP.max), null);
  // fora do porto não
  p.x = 600; p.y = 1800;
  world.commandGear(p, { action: 'weaponUp', key: 'bronze' });
  assert.match(notices.at(-1)!, /só atendem no porto/);
  assert.ok(ammoFor('ferro', 'bronze').cooldown === AMMO.ferro.cooldown * WEAPONS.bronze.cooldown);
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
  assert.match(notices.at(-1)!, /pede capitão nível 3/);
});

test('forja: cristais viram pontos de habilidade extras, até o limite', () => {
  const { world, notices } = setup();
  const p = captain(world, 5);
  p.crystals = 1000;
  for (let i = 0; i < 4; i++) world.commandSkill(p, 'learn', 'canhoneiro');
  world.commandSkill(p, 'learn', 'canhoneiro');
  assert.match(notices.at(-1)!, /Sem pontos livres/);
  world.commandGear(p, { action: 'forge' }); // funciona fora do porto também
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
  engage(world, p, b.id); p.chase = false;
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
  await repo.saveProgress({ ...p, crystals: 42, gear: { wl: { bronze: 3 }, ext: { owned: { vela_latina: 1 }, fit: { sloop: ['vela_latina', null] } }, forged: 2 } });
  const back = (await repo.getProgress(r.account.id))!;
  assert.equal(back.crystals, 42);
  assert.deepEqual(back.gear, { wl: { bronze: 3 }, ext: { owned: { vela_latina: 1 }, fit: { sloop: ['vela_latina', null] } }, forged: 2 });
  // lixo: nível acima do máximo, peça encaixada sem ter, forja demais
  assert.deepEqual(normalizeGear({ wl: { bronze: 99, xyz: 2 }, ext: { owned: { vela_latina: 1 }, fit: { sloop: ['vela_latina', 'vela_latina', 'x'] } }, forged: 999 }),
    { wl: { bronze: WEAPON_UP.max }, ext: { owned: { vela_latina: 1 }, fit: { sloop: ['vela_latina', null] } }, forged: FORGE.max });
});
