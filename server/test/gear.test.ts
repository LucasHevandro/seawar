import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CANNONS, CANNON_MAX_LEVEL, EXT_SLOTS, EXT_SLOTS_EXTRA, CENTER, MONSTERS, SHIP_MODELS, START_STOCK, TICK_RATE,
  countExt, extBonus, extKinds, extPrice, extStats, extUpPrice, normalizeGear, normalizePresets, RIG_KEYS, RIG_STEPS, RIGS, newRig, normalizeRig, rigNext, rigStats,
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
    missions: { active: {}, done: [], tests: testsAt(level) }, gold: 500_000, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK } });
  Object.assign(p, { x: CENTER.x, y: CENTER.y });
  return p;
};
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };

test('melhorar canhões: moeda e sucata, uma vez para todas as peças iguais, até o nível 5', () => {
  const { world, notices } = setup();
  const p = captain(world, 4), n0 = p.bat;
  world.commandGear(p, { action: 'cannonUp', key: 'almirante' });
  assert.match(notices.at(-1)!, /ainda não tem/);
  p.gold = 999; p.coins.sucata = 7;
  world.commandGear(p, { action: 'cannonUp', key: 'ferro' });
  assert.match(notices.at(-1)!, /faltam 1 de ouro/);
  p.gold = 15_000; p.coins.sucata = 110; // 1.000 + 2.000 + 3.000 + 4.000 + 5.000, com 7 + 15 + 22 + 30 + 37 de sucata
  for (let i = 0; i < 7; i++) world.commandGear(p, { action: 'cannonUp', key: 'ferro' });
  assert.match(notices.at(-1)!, /faltam 1 de sucata/);
  assert.deepEqual([p.gear.wl.ferro, p.gold, p.coins.sucata], [CANNON_MAX_LEVEL - 1, 5000, 36], 'sem a sucata do último nível, nada é cobrado');
  p.coins.sucata = 37;
  for (let i = 0; i < 2; i++) world.commandGear(p, { action: 'cannonUp', key: 'ferro' });
  assert.match(notices.at(-1)!, /já está no nível máximo/);
  assert.deepEqual([p.gear.wl.ferro, p.gold, p.coins.sucata], [CANNON_MAX_LEVEL, 0, 0]);
  assert.equal(p.bat.dmg, n0.dmg + 5 * CANNONS.ferro.per.dmg);
  assert.ok(p.bat.cooldown < n0.cooldown && p.bat.n === n0.n);
  // em combate, melhora; mas não mexe nas peças do navio
  p.combatT = 5;
  world.commandEquip(p, { action: 'fill', cat: 'extensoes' });
  assert.match(notices.at(-1)!, /Em combate/);
  world.commandEquip(p, { action: 'clear', cat: 'canhoes' });
  assert.equal(p.bat.n, 20);
});

test('desmanchar: só os guardados viram sucata, e os 20 de ferro da chalupa ficam sempre', () => {
  const { world, notices } = setup();
  const p = captain(world);
  world.commandGear(p, { action: 'cannonMelt', key: 'ferro', n: 5 });
  assert.match(notices.at(-1)!, /ficam sempre/);
  Object.assign(p.gear.cn, { own: { ferro: 25, almirante: 12 }, fit: { sloop: { almirante: 10 }, bergantim: { ferro: 25, almirante: 12 } } });
  p.gear.wl = { almirante: 2 };
  world.commandGear(p, { action: 'cannonMelt', key: 'almirante', n: 99 }); // 2 fora do navio, a 24 cada
  assert.deepEqual([p.gear.cn.own.almirante, p.coins.sucata], [10, 48]);
  assert.equal(p.gear.cn.fit.bergantim!.almirante, 10, 'o outro navio não fica com peça que sumiu');
  world.commandGear(p, { action: 'cannonMelt', key: 'ferro', n: 99 });
  assert.deepEqual([p.gear.cn.own.ferro, p.coins.sucata], [20, 48 + 5 * CANNONS.ferro.melt[0]!]);
  for (const n of [0, -3, NaN, 'x']) world.commandGear(p, { action: 'cannonMelt', key: 'ferro', n });
  assert.equal(p.gear.cn.own.ferro, 20);
});

test('canhões novos: relâmpago em pérolas, quebra-mar em dobrões e com alcance maior', () => {
  const { world, notices } = setup();
  const p = captain(world);
  p.pearls = 1800; p.coins.dobrao = 119;
  world.commandBuyCannon(p, 'relampago', 1);
  assert.deepEqual([p.gear.cn.own.relampago, p.pearls], [1, 0]);
  world.commandBuyCannon(p, 'quebramar', 1);
  assert.match(notices.at(-1)!, /faltam 1 dobrão/);
  p.coins.dobrao = 120 * 20;
  world.commandBuyCannon(p, 'quebramar', 20);
  assert.equal(p.coins.dobrao, 0);
  world.commandEquip(p, { action: 'clear', cat: 'canhoes' });
  world.commandEquip(p, { action: 'fill', cat: 'canhoes' });
  assert.deepEqual([p.gear.cn.fit.sloop, p.bat.range], [{ quebramar: 20 }, 1]);
});

test('canhão soberano: plantas nas melhorias, nível 35 para as duas últimas e sobrecarga na 11ª salva de elite', () => {
  const { world, notices } = setup();
  const p = captain(world);
  p.gear.cn = { own: { ferro: 20, soberano: 20 }, fit: { sloop: { soberano: 20 } } };
  p.coins = { ...p.coins, dobrao: 1e5, sucata: 1e5, planta: 0 };
  world.commandGear(p, { action: 'cannonUp', key: 'soberano' });
  assert.match(notices.at(-1)!, /faltam 1 planta de canhão/);
  p.coins.planta = 9; p.level = 34;
  for (let i = 0; i < 4; i++) world.commandGear(p, { action: 'cannonUp', key: 'soberano' });
  assert.match(notices.at(-1)!, /pede capitão nível 35/);
  assert.deepEqual([p.gear.wl.soberano, p.coins.planta, p.coins.dobrao], [3, 6, 1e5 - 140 * 6]);
  p.level = 35;
  for (let i = 0; i < 2; i++) world.commandGear(p, { action: 'cannonUp', key: 'soberano' });
  assert.equal(p.gear.wl.soberano, 5);
  assert.deepEqual([p.bat.range, p.bat.over], [2, 0.25]);

  const shots: number[] = [], w = world as unknown as { fire: (s: unknown, t: unknown, a: unknown, dmg: number) => void };
  w.fire = (s, _t, _a, dmg) => { if (s === p) shots.push(Math.round(dmg)); };
  const foe = world.spawnMonster('corsario', { x: p.x + 150, y: p.y });
  p.stock.peconha = 1e4; p.ammo = 'peconha'; p.targetId = foe.id; p.attacking = true;
  for (let i = 0; i < 12; i++) { foe.x = p.x + 150; foe.y = p.y; p.cooldown = 0; world.tick(); }
  assert.equal(shots.length, 12);
  assert.ok(Math.abs(shots[10]! - shots[0]! * 1.25) <= 1, 'a 11ª sai 25% mais forte');
  assert.ok(shots.every((d, i) => i === 10 || d === shots[0]), 'as outras não');
  // bala comum não esquenta os canhões
  p.ammo = 'ferro'; const heat = p.heat; p.cooldown = 0; world.tick();
  assert.equal(p.heat, heat);
});

test('extensões: valores inteiros somam, percentuais são a média, e misturar dilui', () => {
  const near = (a: number | undefined, b: number) => assert.ok(Math.abs((a ?? 0) - b) < 1e-9, `${a} ≠ ${b}`);
  // exemplo do GDD: 30 vigas de nível 5 dão 24% de prevenção; com 20 outras peças, a média cai
  const pure = extBonus({ vigas5: 30 }), mixed = extBonus({ vigas5: 30, velame1: 20 });
  near(pure.dr, 0.24); near(pure.hull, 30 * 4400);
  near(mixed.dr, 0.24 * 30 / 50); near(mixed.dodge, 0.1 * 20 / 50); near(mixed.hull, 30 * 4400 + 20 * 400);
  assert.deepEqual([extKinds({ vigas5: 30, vigas1: 2 }), extKinds({ vigas5: 1, velame1: 1 })], [['vigas'], ['vigas', 'velame']]);
  near(extBonus({ lanternas5: 10 }).dr, -0.05);
  assert.deepEqual(extBonus({}), {});
  assert.deepEqual([extPrice('vigas', 1), extPrice('vigas', 2), extUpPrice('vigas', 1), extUpPrice('vigas', 5)], [{ pearls: 500 }, { pearls: 900 }, { pearls: 400 }, null]);
  assert.equal(extStats('vigas', 5).flat.hull, 4400);
});

test('extensões: comprar, encaixar e melhorar por nível, com bônus só no navio em uso', () => {
  const { world, notices } = setup();
  const p = captain(world), hp = p.maxHp, sp = p.speed;
  p.pearls = 700 * 3 - 1;
  world.commandGear(p, { action: 'extBuy', key: 'velame1', n: 3 });
  assert.match(notices.at(-1)!, /faltam 1 pérola/);
  p.pearls++;
  world.commandGear(p, { action: 'extBuy', key: 'velame1', n: 3 });
  assert.deepEqual([p.gear.ext.owned.velame1, p.pearls], [3, 0]);
  world.commandEquip(p, { action: 'add', cat: 'extensoes', id: 'velame1', n: 3 });
  assert.ok(p.speed > sp && Math.abs(p.bonus.dodge - 0.1) < 1e-9);
  assert.equal(p.maxHp, hp + 3 * 400);
  // melhorar: as que estão no navio continuam nele
  p.pearls = extUpPrice('velame', 1)!.pearls! * 2;
  world.commandGear(p, { action: 'extUp', key: 'velame1', n: 2 });
  assert.deepEqual([p.pearls, p.gear.ext.owned, p.gear.ext.fit.sloop], [0, { velame1: 1, velame2: 2 }, { velame1: 1, velame2: 2 }]);
  world.commandSwitchShip(p, 'bergantim');
  assert.equal(p.bonus.dodge, 0);
  const low = captain(world, 2); low.pearls = 9999;
  world.commandGear(low, { action: 'extBuy', key: 'vigas1', n: 1 });
  assert.match(notices.at(-1)!, /pede capitão nível 5/);
});

test('encher põe só o tipo principal, para não diluir a média', () => {
  const { world } = setup();
  const p = captain(world);
  p.gear.ext.owned = { vigas1: 3, vigas3: 1, reliquia5: 2 };
  world.commandEquip(p, { action: 'fill', cat: 'extensoes' });
  assert.deepEqual(p.gear.ext.fit.sloop, { vigas3: 1, vigas1: 3 });
});

test('equipamento salvo no banco e corrigido ao carregar', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const r = await auth.register('Ferreiro', 'navegar1');
  assert.ok(r.ok);
  const p = (await repo.getProgress(r.account.id))!;
  assert.deepEqual(p.gear!.cn, { own: { ferro: 20 }, fit: { sloop: { ferro: 20 } } }, 'todo capitão começa com 20 canhões');
  const gear = { wl: { ferro: 3 }, cn: { own: { ferro: 25, almirante: 2 }, fit: { sloop: { ferro: 19, almirante: 2 } }, x: 1 }, ext: { x: 2, t: 3, owned: { vigas2: 4 }, fit: { sloop: { vigas2: 4 } } }, rig: { own: { brasa: 2 }, fit: { sloop: { nucleo: 'brasa' as const } } } };
  await repo.saveProgress({ ...p, gear });
  const back = (await repo.getProgress(r.account.id))!;
  assert.deepEqual(back.gear, gear);
  // lixo: nível acima do máximo, peça encaixada sem ter, encaixes demais
  assert.deepEqual(normalizeGear({ wl: { ferro: 99, xyz: 2, bronze: 3 }, cn: { own: { ferro: 3, xyz: 9, almirante: 'x' }, fit: { sloop: { ferro: 500, almirante: 4 }, barco: {} }, x: -4 }, ext: { x: 999, owned: { vigas1: 2, vela_latina: 1, vigas9: 5 }, fit: { sloop: { vigas1: 50, velame1: 2 }, barco: {} } } }),
    { wl: { ferro: CANNON_MAX_LEVEL }, cn: { own: { ferro: 20 }, fit: { sloop: { ferro: 20 } } }, ext: { x: EXT_SLOTS_EXTRA, owned: { vigas1: 2 }, fit: { sloop: { vigas1: 2 } } }, rig: newRig() });
  assert.equal(countExt(normalizeGear({ ext: { owned: { vigas1: 200 }, fit: { sloop: { vigas1: 200 } } } }).ext.fit.sloop), EXT_SLOTS.sloop);
});

test('aparelho: a tabela aprovada, os passos de preço e o que vem estragado do banco', () => {
  assert.deepEqual([rigStats('leao', 1), rigStats('leao', 5), rigStats('ferro', 1), rigStats('mare', 5)], [{ dmg: 0.012 }, { dmg: 0.06 }, { hull: 1700 }, { shield: 20_000 }]);
  assert.deepEqual([rigNext(0), rigNext(4), rigNext(5)], [{ level: 10, price: { pearls: 2000 } }, { level: 38, price: { dobrao: 600 } }, null]);
  for (const k of RIG_KEYS) for (const v of Object.values(RIGS[k].stats)) assert.ok(v.every((x, i) => !i || x > v[i - 1]!), k);
  assert.deepEqual(normalizeRig({ own: { leao: 9, serpente: -1, constructor: 3, brasa: 'x' }, fit: { sloop: { proa: 'leao', velas: 'leao', nucleo: 'brasa' }, nada: { proa: 'leao' } } }), { own: { leao: 5 }, fit: { sloop: { proa: 'leao' } } });
  for (const x of [null, 1, 'x', [], { own: null, fit: null }]) assert.deepEqual(normalizeRig(x), newRig());
  assert.deepEqual(normalizePresets({ on: 0, pre: [{ n: 'A', ext: {}, rig: { proa: 'leao', velas: 'leao', x: 'mare' } }] }).pre![0]!.rig, { proa: 'leao' });
});

test('aparelho: comprar, subir de nível, trocar fora de combate e guardar na predefinição', () => {
  const { world, notices } = setup();
  const p = captain(world, 60), dmg = p.bonus.dmg; // nível 40
  const up = (key: unknown) => world.commandGear(p, { action: 'rigUp', key });
  p.pearls = 1999; up('leao');
  assert.match(notices.at(-1)!, /faltam 1 pérola/);
  assert.deepEqual(p.gear.rig, newRig());
  p.pearls = 35_000; p.coins.dobrao = 800;
  for (let i = 0; i < 6; i++) up('leao');
  assert.match(notices.at(-1)!, /já está no nível máximo/);
  assert.deepEqual([p.gear.rig.own.leao, p.pearls, p.coins.dobrao, p.gear.rig.fit.sloop], [RIG_STEPS.length, 0, 0, { proa: 'leao' }]);
  assert.ok(Math.abs(p.bonus.dmg - dmg - 0.06) < 1e-9);
  // a segunda figura de proa fica guardada; trocar tira a outra
  p.pearls = 4000; up('serpente'); up('ferro');
  assert.deepEqual(p.gear.rig.fit.sloop, { proa: 'leao', nucleo: 'ferro' });
  world.commandPreset(p, 'new');
  world.commandEquip(p, { action: 'add', cat: 'proa', id: 'serpente' });
  assert.deepEqual([p.gear.rig.fit.sloop!.proa, p.bonus.dmg, p.gear.rig.own], ['serpente', dmg, { leao: 5, serpente: 1, ferro: 1 }]);
  world.commandEquip(p, { action: 'add', cat: 'velas', id: 'leao' }); // encaixe errado
  world.commandEquip(p, { action: 'add', cat: 'velas', id: 'corso' }); // não tem
  assert.equal(p.gear.rig.fit.sloop!.velas, undefined);
  world.commandPreset(p, 'use', 0);
  assert.equal(p.gear.rig.fit.sloop!.proa, 'leao');
  assert.equal(world.pack(p).pr, 'leao', 'os outros capitães veem a figura de proa');
  // tirar e pôr o núcleo não repara o casco
  p.hp = Math.round(p.maxHp / 2);
  world.commandEquip(p, { action: 'clear', cat: 'nucleo' });
  world.commandEquip(p, { action: 'fill', cat: 'nucleo' });
  assert.ok(Math.abs(p.hp / p.maxHp - 0.5) < 0.001 && p.gear.rig.fit.sloop!.nucleo === 'ferro');
  world.commandEquip(p, { action: 'fill', cat: 'proa' });
  assert.equal(p.gear.rig.fit.sloop!.proa, 'leao', 'encher não troca o que já está no navio');
  p.combatT = 5;
  world.commandEquip(p, { action: 'remove', cat: 'proa', id: 'leao' });
  assert.match(notices.at(-1)!, /Em combate/);
  assert.equal(p.gear.rig.fit.sloop!.proa, 'leao');
  p.combatT = 0;
  // cada navio tem os seus encaixes, e a mesma peça serve aos dois
  world.commandSwitchShip(p, 'bergantim');
  assert.equal(p.bonus.dmg, dmg);
  world.commandEquip(p, { action: 'add', cat: 'proa', id: 'leao' });
  assert.ok(p.bonus.dmg > dmg);
  world.commandEquip(p, { action: 'clearAll' });
  assert.deepEqual(p.gear.rig.fit, { sloop: { proa: 'leao', nucleo: 'ferro' }, bergantim: {} });
  const low = captain(world, 4); low.pearls = 9999;
  world.commandGear(low, { action: 'rigUp', key: 'leao' });
  assert.match(notices.at(-1)!, /pede capitão nível 10/);
});
