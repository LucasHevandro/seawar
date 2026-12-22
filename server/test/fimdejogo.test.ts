import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  HARBOR, MAPS, MAX_LEVEL, NO_UPGRADES, START_STOCK, TICK_RATE, WEAPONS, WEAPON_FX, levelCap, seaBlock, xpForLevel,
  type MissionKey,
} from '@seawar/shared';
import { World, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

const PROVAS: MissionKey[] = ['prova_travessia', 'prova_tormenta', 'prova_cinzas', 'prova_miragens', 'prova_eclipse'];

function setup() {
  const notices: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} };
  const world = new World(ev, false);
  world.rng = () => 0.5; // todas as balas acertam, nenhuma é crítica
  return { world, notices };
}
let acc = 1;
const captain = (w: World, name: string, level = 55) =>
  w.addPlayer({ accountId: acc++, name, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'galeao', fleet: ['galeao'],
    missions: { active: {}, done: [...PROVAS] }, gold: 500000, kills: 0, deaths: 0, xp: xpForLevel(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
/** criatura parada, com casco de sobra para aguentar muitas salvas */
function dummy(w: World, near: PlayerShip) {
  const m = w.spawnMonster('corsario', { x: near.x + 250, y: near.y });
  m.wanderT = 1e9; m.maxHp = m.hp = 1e8; m.def = { ...m.def, dmg: 0, speed: 0 };
  return m;
}

test('mares novos: Cinzas levam às Miragens (40) e daí ao Eclipse (50), cada um com a sua prova', () => {
  assert.ok(MAPS.cinzas.passages.some((p) => p.to === 'miragens'));
  assert.ok(MAPS.miragens.passages.some((p) => p.to === 'eclipse'));
  assert.equal(MAPS.miragens.coin, 'ambar');
  assert.equal(MAPS.eclipse.coin, 'estilha');
  const ate30: MissionKey[] = ['prova_travessia', 'prova_tormenta', 'prova_cinzas'];
  assert.match(seaBlock('miragens', 39, ate30)!, /nível 40/);
  assert.match(seaBlock('miragens', 40, ate30)!, /Prova das Miragens/);
  assert.equal(seaBlock('miragens', 40, [...ate30, 'prova_miragens']), null);
  assert.equal(levelCap(ate30), 40);
  assert.equal(levelCap([...ate30, 'prova_miragens']), 50);
  assert.equal(levelCap(PROVAS), MAX_LEVEL);
  assert.equal(MAX_LEVEL, 60);
});

test('canhões de ponta pedem nível, cristais e moeda regional', () => {
  const { world, notices } = setup();
  const p = captain(world, 'Armeiro', 50);
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  world.commandBuyWeapon(p, 'cometa');
  assert.match(notices.at(-1)!, /requer nível 52/);
  p.crystals = 0;
  world.commandBuyWeapon(p, 'sentinela');
  assert.match(notices.at(-1)!, /Cristais insuficientes/);
  p.crystals = 100;
  world.commandBuyWeapon(p, 'sentinela');
  assert.match(notices.at(-1)!, /âmbares/);
  p.coins.ambar = 200;
  const gold = p.gold;
  world.commandBuyWeapon(p, 'sentinela');
  assert.ok(p.weapons.includes('sentinela'));
  assert.equal(p.gold, gold - WEAPONS.sentinela.price);
  assert.equal(p.crystals, 100 - WEAPONS.sentinela.crystals!);
  assert.equal(p.coins.ambar, 200 - WEAPONS.sentinela.coin!.n);
});

test('Sentinela: cada salva põe o navio em postura de cerco, que segura mais dano', () => {
  const { world } = setup();
  const p = captain(world, 'Muralha');
  Object.assign(p, { x: 600, y: 1800 });
  p.weapons.push('sentinela'); world.commandEquipWeapon(p, 'sentinela');
  ticks(world, 4); // troca de arma
  const before = world.combatOf(p).dr;
  engage(world, p, dummy(world, p).id);
  ticks(world, 1.5);
  assert.ok(p.siegeT > 0, 'entrou em postura de cerco');
  assert.ok(Math.abs(world.combatOf(p).dr - before - WEAPON_FX.cerco.dr) < 1e-9);
  world.commandAttack(p, false);
  ticks(world, WEAPON_FX.cerco.time + 1);
  assert.equal(p.siegeT, 0);
});

test('Estandarte: munição de elite enche a carga e o Grito de Guerra vale para o grupo por perto', () => {
  const { world } = setup();
  const p = captain(world, 'Porta'), q = captain(world, 'Amigo'), longe = captain(world, 'Longe');
  Object.assign(p, { x: 600, y: 1800 }); Object.assign(q, { x: 650, y: 1850 }); Object.assign(longe, { x: 3000, y: 1800 });
  world.commandPartyInvite(p, q.id); world.commandPartyAnswer(q, p.id, true);
  world.commandPartyInvite(p, longe.id); world.commandPartyAnswer(longe, p.id, true);
  p.weapons.push('estandarte'); world.commandEquipWeapon(p, 'estandarte');
  ticks(world, 4);
  // ferro não carrega
  engage(world, p, dummy(world, p).id);
  ticks(world, 4);
  assert.equal(p.rally, 0);
  p.stock.peconha = 500; world.commandAmmo(p, 'peconha');
  for (let i = 0; i < 60 && p.rallyT === 0; i++) ticks(world, 0.5);
  assert.ok(p.rallyT > 0, 'o estandarte encheu');
  assert.ok(q.rallyT > 0, 'o companheiro perto também recebe');
  assert.equal(longe.rallyT, 0, 'quem está longe não recebe');
  assert.ok(world.combatOf(p).acc > world.combatOf(longe).acc - 1e-9);
});

test('Cometa: o maior alcance de todos os canhões', () => {
  const best = Math.max(...Object.values(WEAPONS).map((w) => w.range));
  assert.equal(WEAPONS.cometa.range, best);
  assert.ok(Object.values(WEAPONS).every((w) => w === WEAPONS.cometa || w.dmg < WEAPONS.cometa.dmg));
});
