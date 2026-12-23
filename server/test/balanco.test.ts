// Simulador de balanceamento: acusa quando o tempo de abate sai da meta ou a conta deixa de bater com a planilha.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMMO, CANNON_KEYS, CANNON_MAX_LEVEL, HARPOON, MONSTERS, MONSTER_KEYS, NO_UPGRADES, SHIP_KEYS, SHIP_MODELS, batteryOf, cannonAt, cannonSlotCost, dmgMul, expectedDps, hitChance,
  isBeast, monsterCombat, newCannons, plainSalvo, playerCombat, reloadOf, salvoDmg, type AmmoKey, type Battery, type CannonKey, type MonsterKey, type ShipModelKey,
} from '@seawar/shared';

const near = (got: number, want: number, tol: number, what: string) => assert.ok(Math.abs(got - want) <= want * tol, `${what}: ${got.toFixed(1)}, esperado ${want}`);
/** Navio com todos os slots cheios de um tipo de canhão. */
const full = (ship: ShipModelKey, k: CannonKey, lvl = 0): Battery => batteryOf({ own: { [k]: 300 }, fit: { [ship]: { [k]: SHIP_MODELS[ship].cannons } } }, { [k]: lvl }, ship);
/** Segundos para afundar: arpão nos monstros, canhões no resto. */
function killTime(bat: Battery, m: MonsterKey, ammo: AmmoKey = 'ferro') {
  const def = MONSTERS[m], t = monsterCombat(def), me = playerCombat(NO_UPGRADES, bat);
  if (!isBeast(def)) return def.hp / expectedDps(me, bat, AMMO[ammo], t);
  return def.hp / (HARPOON.salvos * plainSalvo(bat) * hitChance(me.acc, t.dodge) * dmgMul(0, t.dr) * (1 + me.crit * (me.critMul - 1)) / HARPOON.cooldown);
}
const start = batteryOf(newCannons(), {}, 'sloop');

test('capitão novo: Serpente em uns 15 s, Corsário em até 45 s, e ele sobrevive à luta', () => {
  near(killTime(start, 'serpe'), 15, 0.15, 'Serpente');
  const t = killTime(start, 'corsario');
  assert.ok(t > 20 && t <= 45, `Corsário em ${t.toFixed(1)} s`);
  const d = MONSTERS.corsario, hit = d.dmg / d.cooldown * hitChance(monsterCombat(d).acc, 0);
  assert.ok(hit * t < SHIP_MODELS.sloop.hp * 0.6, 'a chalupa sai inteira da luta');
});

test('cada navio novo, com a mesma peça, abate mais depressa que o anterior', () => {
  const ships = [...SHIP_KEYS].sort((a, b) => SHIP_MODELS[a].cannons - SHIP_MODELS[b].cannons);
  for (const m of ['serpe', 'saqueador', 'alm_farol'] as MonsterKey[])
    ships.reduce((last, s) => { const t = killTime(full(s, 'ferro'), m); assert.ok(t < last * 0.75, `${m} com ${s}: ${t.toFixed(0)} s`); return t; }, Infinity);
});

test('piratas de cada mar caem em até 5 minutos com o navio e os canhões daquele ponto', () => {
  const setup: [MonsterKey, ShipModelKey, number][] = [['saqueador', 'escuna', 5], ['bucaneiro', 'bergantim', 0], ['cacador', 'bergantim', 5], ['incendiario', 'fragata', 5]];
  for (const [m, ship, lvl] of setup) {
    const t = killTime(full(ship, m === 'saqueador' ? 'ferro' : 'almirante', lvl), m, m === 'saqueador' ? 'ferro' : 'geada');
    assert.ok(t > 30 && t < 300, `${m} com ${ship}: ${t.toFixed(0)} s`);
  }
});

test('almirantes são luta de grupo: ninguém os derruba sozinho em menos de 4 minutos', () => {
  for (const m of MONSTER_KEYS) if (MONSTERS[m].admiral) assert.ok(killTime(full('galeao', 'almirante', CANNON_MAX_LEVEL), m, 'geada') > 240, m);
});

test('canhões da planilha: valores nos níveis 0 e 5', () => {
  assert.deepEqual(cannonAt('ferro', 0), { dmg: 25, elite: 1, cooldown: 7, acc: 0, crit: 0.05, critDmg: 0.2 });
  assert.deepEqual(cannonAt('ferro', 5), { dmg: 35, elite: 1.1, cooldown: 6.5, acc: 0.025, crit: 0.1, critDmg: 0.3 });
  assert.deepEqual(cannonAt('almirante', 0), { dmg: 45, elite: 1.1, cooldown: 6.4, acc: 0.02, crit: 0.08, critDmg: 0.25 });
  assert.deepEqual(cannonAt('almirante', 5), { dmg: 65, elite: 1.25, cooldown: 5.9, acc: 0.045, crit: 0.13, critDmg: 0.4 });
  for (const k of CANNON_KEYS) for (let l = 0; l < CANNON_MAX_LEVEL; l++) assert.ok(cannonAt(k, l + 1).dmg > cannonAt(k, l).dmg);
  assert.deepEqual([cannonSlotCost(1), cannonSlotCost(20), cannonSlotCost(21)], [{ gold: 2000, pearls: 0 }, { gold: 17200, pearls: 0 }, { gold: 0, pearls: 150 }]);
});

test('fórmula do GDD: salva, limites de acerto e de dano, recarga mínima', () => {
  assert.equal(salvoDmg(start, AMMO.ferro), 20 * (25 + 25));
  assert.equal(salvoDmg(full('escuna', 'almirante'), AMMO.geada), 30 * (45 + 75 * 1.1));
  assert.deepEqual([hitChance(0.75, 0), hitChance(0.75, 0.9), hitChance(1.4, 0)], [0.75, 0.15, 1]);
  assert.deepEqual([dmgMul(0.5, 0.2), dmgMul(0, 0.95), dmgMul(5, 0)], [1.3, 0.25, 2.5]);
  assert.equal(reloadOf(start), 7);
  assert.equal(reloadOf(start, 0.9), 2);
  const mix = batteryOf({ own: { ferro: 20, almirante: 10 }, fit: { sloop: { ferro: 10, almirante: 10 } } }, {}, 'sloop');
  assert.deepEqual([mix.n, mix.dmg, +mix.cooldown.toFixed(2), mix.xp], [20, 35, 6.7, 0.025]);
});
