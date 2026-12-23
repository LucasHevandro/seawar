// Simulador de balanceamento: acusa quando o tempo de abate sai da meta ou a conta deixa de bater com a planilha.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMMO, BONUS_MAPS, absorb, repairGold, CANNON_KEYS, CANNON_MAX_LEVEL, HARPOON, MONSTERS, MONSTER_KEYS, SHIP_KEYS, SHIP_MODELS, batteryOf, cannonAt, cannonSlotCost, dmgMul, expectedDps, hitChance,
  isBeast, monsterCombat, xpStep, EXTRA_SLOTS, SKILL_KEYS, addPrice, extSlotCost, mulPrice, skillCost, skillPointCost, newCannons, plainSalvo, playerCombat, reloadOf, salvoDmg, type AmmoKey, type Battery, type CannonKey, type MonsterKey, type ShipModelKey,
} from '@seawar/shared';

const near = (got: number, want: number, tol: number, what: string) => assert.ok(Math.abs(got - want) <= want * tol, `${what}: ${got.toFixed(1)}, esperado ${want}`);
/** Navio com todos os slots cheios de um tipo de canhão. */
const full = (ship: ShipModelKey, k: CannonKey, lvl = 0): Battery => batteryOf({ own: { [k]: 300 }, fit: { [ship]: { [k]: SHIP_MODELS[ship].cannons } } }, { [k]: lvl }, ship);
/** Segundos para afundar: arpão nos monstros, canhões no resto. */
function killTime(bat: Battery, m: MonsterKey, ammo: AmmoKey = 'ferro') {
  const def = MONSTERS[m], t = monsterCombat(def), me = playerCombat(bat);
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

/** Navio e canhões de quem está no nível, sem contar habilidades nem melhorias. */
const typical = (lvl: number): [ShipModelKey, Battery] => {
  const [ship, k, up]: [ShipModelKey, CannonKey, number] = lvl < 5 ? ['sloop', 'ferro', lvl - 1] : lvl < 12 ? ['escuna', lvl < 8 ? 'ferro' : 'almirante', lvl < 8 ? 5 : lvl - 8]
    : lvl < 15 ? ['bergantim', 'almirante', Math.min(5, lvl - 9)] : lvl < 22 ? ['bergantim', 'relampago', Math.min(5, lvl - 15)]
      : lvl < 32 ? ['fragata', lvl < 26 ? 'relampago' : 'quebramar', lvl < 26 ? 5 : Math.min(5, lvl - 26)] : lvl < 38 ? ['galeao', 'quebramar', Math.min(5, lvl - 29)] : ['galeao', 'soberano', Math.min(5, lvl - 37)];
  return [ship, full(ship, k, up)];
};
const CAMPAIGN = ['principal', 'brumas', 'correntes', 'tormenta', 'cinzas'];
const foes = MONSTER_KEYS.filter((k) => CAMPAIGN.includes(MONSTERS[k].sea ?? 'principal') && MONSTERS[k].count > 0);
/** Quanto do casco e da Couraça o inimigo tira enquanto afunda. */
const hurt = (m: MonsterKey, ship: ShipModelKey, t: number) => { const d = MONSTERS[m], s = SHIP_MODELS[ship]; return d.dmg / d.cooldown * hitChance(monsterCombat(d).acc, 0) * t / (s.hp + s.ward); };

test('na campanha, todo inimigo comum cai em menos de 5 minutos com o navio do nível dele', () => {
  for (const m of foes) { const [, bat] = typical(MONSTERS[m].power), t = killTime(bat, m, MONSTERS[m].power < 8 ? 'ferro' : 'geada'); assert.ok(t > 10 && t < 300, `${m}: ${t.toFixed(0)} s`); }
});

test('os piratas dos três primeiros mares são duelo ganho sozinho, e os primeiros níveis não demoram', () => {
  for (const m of ['corsario', 'saqueador', 'bucaneiro'] as MonsterKey[]) {
    const [ship, bat] = typical(MONSTERS[m].power), part = hurt(m, ship, killTime(bat, m, MONSTERS[m].power < 8 ? 'ferro' : 'geada'));
    assert.ok(part < 0.8, `${m} tira ${Math.round(part * 100)}% do navio`);
  }
  // minutos de caça, com 15 s de navegação entre um alvo e outro, até a porta do primeiro teste
  let min = 0;
  for (let l = 1; l < 5; l++) {
    const [, bat] = typical(l), rate = Math.max(...foes.filter((k) => MONSTERS[k].power <= l).map((k) => (MONSTERS[k].xp[0] + MONSTERS[k].xp[1]) / 2 / (killTime(bat, k) + 15)));
    min += xpStep(l) / rate / 60;
  }
  assert.ok(min > 40 && min < 120, `${min.toFixed(0)} min até o nível 5`);
});

test('almirantes são luta de grupo: ninguém os derruba sozinho em menos de 8 minutos com o navio do nível', () => {
  for (const m of MONSTER_KEYS) if (MONSTERS[m].admiral) assert.ok(killTime(typical(Math.min(40, MONSTERS[m].power))[1], m, 'geada') > 480, m);
});

test('canhões da planilha: valores nos níveis 0 e 5', () => {
  assert.deepEqual(cannonAt('ferro', 0), { dmg: 25, elite: 1, cooldown: 7, acc: 0, crit: 0.05, critDmg: 0.2 });
  assert.deepEqual(cannonAt('ferro', 5), { dmg: 35, elite: 1.1, cooldown: 6.5, acc: 0.025, crit: 0.1, critDmg: 0.3 });
  assert.deepEqual(cannonAt('almirante', 0), { dmg: 45, elite: 1.1, cooldown: 6.4, acc: 0.02, crit: 0.08, critDmg: 0.25 });
  assert.deepEqual(cannonAt('almirante', 5), { dmg: 65, elite: 1.25, cooldown: 5.9, acc: 0.045, crit: 0.13, critDmg: 0.4 });
  assert.deepEqual(cannonAt('relampago', 0), { dmg: 65, elite: 1.35, cooldown: 5.5, acc: 0.04, crit: 0.12, critDmg: 0.35 });
  assert.deepEqual(cannonAt('relampago', 5), { dmg: 95, elite: 1.65, cooldown: 4.9, acc: 0.08, crit: 0.195, critDmg: 0.55 });
  assert.deepEqual(cannonAt('quebramar', 0), { dmg: 95, elite: 1.65, cooldown: 4.6, acc: 0.06, crit: 0.16, critDmg: 0.45 });
  assert.deepEqual(cannonAt('quebramar', 5), { dmg: 140, elite: 2.05, cooldown: 4, acc: 0.11, crit: 0.26, critDmg: 0.7 });
  for (const k of CANNON_KEYS) for (let l = 0; l < CANNON_MAX_LEVEL; l++) assert.ok(cannonAt(k, l + 1).dmg > cannonAt(k, l).dmg);
  assert.deepEqual([cannonSlotCost(1), cannonSlotCost(20), cannonSlotCost(21)], [{ gold: 2000 }, { gold: 17200 }, { pearls: 150 }]);
});

test('talentos e encaixes: preços e totais da planilha', () => {
  assert.deepEqual([skillPointCost(1), skillPointCost(6), skillPointCost(15)], [{ gold: 3000 }, { pearls: 350 }, { dobrao: 30 }]);
  assert.deepEqual(mulPrice(skillCost(0, 20), SKILL_KEYS.length), { gold: 541_500, pearls: 119_250, dobrao: 5460 });
  assert.deepEqual([extSlotCost(1), extSlotCost(36)], [{ pearls: 120 }, { dobrao: 20 }]);
  assert.deepEqual(EXTRA_SLOTS.ext.cost.reduce(addPrice, {}), { pearls: 20_670, dobrao: 1575 });
  assert.equal(EXTRA_SLOTS.gun.cost.reduce(addPrice, {}).dobrao, 3100);
});

test('canhão soberano e bala de cinza viva: valores da planilha', () => {
  assert.deepEqual(cannonAt('soberano', 0), { dmg: 130, elite: 2, cooldown: 4, acc: 0.08, crit: 0.2, critDmg: 0.6 });
  assert.deepEqual(cannonAt('soberano', 5), { dmg: 190, elite: 2.5, cooldown: 3.5, acc: 0.14, crit: 0.325, critDmg: 0.9 });
  assert.deepEqual(absorb(100, 1000, AMMO.cinza.siege), { ward: 69, hp: 100 - 69 / 1.15 }); // a Couraça gasta mais, o casco recebe os mesmos 40
  assert.equal(Math.round(absorb(100, 23, AMMO.cinza.siege).hp), 80);
});

/** Minutos de uma expedição com esta bateria: a luta e as pausas entre as ondas. */
const trip = (k: 'naufragios' | 'fenda', bat: Battery) => BONUS_MAPS[k].waves.reduce((t, w) => t + (BONUS_MAPS[k].pause ?? 8) + w.monsters.reduce((s, [m, n]) => s + n * killTime(bat, m, 'geada'), 0), 0) / 60;
test('Fenda: não cabe no tempo com o navio simples do nível 25, e cabe com folga no fim de jogo', () => {
  assert.ok(trip('fenda', typical(25)[1]) > BONUS_MAPS.fenda.timeLimit / 60);
  assert.ok(trip('fenda', full('galeao', 'quebramar', 5)) < BONUS_MAPS.fenda.timeLimit / 60);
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

test('economia: até o nível 40 o ouro líquido fica entre 5 e 55 milhões, e bala de ferro troca ouro por pérolas', () => {
  const mid = (r?: readonly [number, number]) => (r ? (r[0] + r[1]) / 2 : 0);
  /** Uma caça com navio montado (gemas, talentos e extensões crescem com o nível): segundos, ouro e pérolas líquidos. */
  const hunt = (m: MonsterKey, lvl: number, ammo: 'ferro' | 'brasa') => {
    const d = MONSTERS[m], t = monsterCombat(d), [ship, bat] = typical(lvl), q = Math.min(1, Math.max(0, (lvl - 5) / 30));
    const me = playerCombat(bat, { dmg: 0.35 * q, acc: 0.25 * q, crit: 0, critDmg: 0.5 * q, dodge: 0.25 * q, dr: 0.3 * q });
    if (isBeast(d)) { const s = killTime(bat, m); return { s, gold: mid(d.gold) - s / HARPOON.cooldown * 24, pearls: mid(d.pearls), xp: mid(d.xp) }; }
    const s = d.hp / expectedDps(me, bat, AMMO[ammo], t), balls = s / bat.cooldown * bat.n;
    const hit = d.dmg / d.cooldown * hitChance(t.acc, me.dodge) * dmgMul(0, me.dr) * s, hull = Math.max(hit * 0.4, hit - SHIP_MODELS[ship].ward);
    const paid = ammo === 'ferro' ? Math.max(balls * 0.5, balls - bat.n * 3) * 2.5 : 0;
    return { s, gold: mid(d.gold) - paid - repairGold(hull, lvl), pearls: mid(d.pearls) - (ammo === 'ferro' ? 0 : balls * 0.45), xp: mid(d.xp) };
  };
  const total = (beasts: boolean, ammo: 'ferro' | 'brasa') => {
    let gold = 0, pearls = 0;
    for (let l = 1; l < 40; l++) {
      const best = foes.filter((k) => isBeast(MONSTERS[k]) === beasts && MONSTERS[k].power <= Math.max(3, l)).map((k) => hunt(k, l, ammo)).sort((a, b) => b.xp / (b.s + 15) - a.xp / (a.s + 15))[0]!;
      const n = xpStep(l) / best.xp; gold += n * best.gold; pearls += n * best.pearls;
      assert.ok(gold > 0, `sem ouro no nível ${l}`);
    }
    return { gold, pearls };
  };
  const iron = total(false, 'ferro'), elite = total(false, 'brasa'), beast = total(true, 'ferro');
  for (const [k, v] of Object.entries({ iron, elite, beast })) assert.ok(v.gold > 5e6 && v.gold < 55e6, `${k}: ${(v.gold / 1e6).toFixed(1)} milhões`);
  assert.ok(elite.gold > iron.gold && iron.pearls > elite.pearls);
});
