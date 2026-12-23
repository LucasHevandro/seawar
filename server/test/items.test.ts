import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, HARPOONS, MAPS, type HarpoonKey, AMULET, BOARD, MEND, FROST, CENTER, PASSIVE, PVP, SHIP_MODELS, SHOP_ITEMS, SMOKE, START_STOCK, TICK_RATE, USE_COOLDOWN,
  boardChance, boardCrew, boardDefense, boardPower, type ServerMsg,
  bonusOf, dominantsOf, moduleCost, slotOpenCost, normalizeGear } from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { World, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

function setup() {
  const notices: string[] = [];
  const fx: ServerMsg[] = [];
  const ev: WorldEvents = {
    near: (_p, m) => { if (m.type === 'fx') fx.push(m); }, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {},
  };
  const world = new World(ev, false);
  world.rng = () => 0.5; // todas as balas acertam, nenhuma é crítica
  return { world, notices, fx };
}
let acc = 1;
const player = (w: World, name: string, level = 12) =>
  w.addPlayer({ accountId: acc++, name, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [], tests: testsAt(level) }, gold: 5000, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK } });
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
/** dois capitães em mar aberto, no alcance do ferro */
function duel(w: World) {
  Object.assign(w, { map: { ...w.map, pvp: true } }); // um mar de combate livre
  const a = player(w, 'A', 7), b = player(w, 'B', 7);
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 600 + AMMO.ferro.range - 50, y: 1800 });
  return { a, b };
}
/** atira até a primeira salva chegar */
function oneSalvo(w: World, a: PlayerShip, id: number) {
  engage(w, a, id);
  ticks(w, 1.2);
  w.commandAttack(a, false);
  ticks(w, 0.6);
}

test('loja: munição de elite custa pérolas, o resto custa ouro', () => {
  const { world, notices } = setup();
  const p = player(world, 'Comprador');
  Object.assign(p, { x: CENTER.x, y: CENTER.y });
  const elite = SHOP_ITEMS.find((i) => i.key === 'peconha')!;
  assert.ok(elite.pearls);
  p.pearls = 1;
  world.commandBuy(p, 'peconha', 1);
  assert.match(notices.at(-1)!, /faltam \d+ pérolas/);
  p.pearls = 10_000; p.gold = 100_000;
  const gold = p.gold;
  world.commandBuy(p, 'peconha', 2);
  assert.equal(p.stock.peconha, elite.pack * 2);
  assert.equal(p.pearls, 10_000 - elite.price * 2);
  assert.equal(p.gold, gold);
  world.commandBuy(p, 'marujo', 1);
  assert.ok(p.gold < gold);
  assert.equal(p.stock.marujo, START_STOCK.marujo + 10);
});

test('peçonha: o veneno segue tirando casco depois que o tiro para', () => {
  const { world } = setup();
  const p = player(world, 'Venenoso');
  Object.assign(p, { x: 600, y: 1800 });
  const m = world.spawnMonster('corsario', { x: 900, y: 1800 }); m.heldT = 1e9; m.hp = m.maxHp = 1e6;
  p.stock.peconha = 100;
  world.commandAmmo(p, 'peconha');
  oneSalvo(world, p, m.id);
  assert.ok(m.poisonT > 0);
  const hp = m.hp;
  ticks(world, 2);
  assert.ok(m.hp < hp - (m.maxHp - hp) * AMMO.peconha.poisonPart! * 1.5, 'o veneno continuou');
});

test('sangria devolve casco; presa bate mais forte só em criaturas', () => {
  const { world } = setup();
  const p = player(world, 'Sangrador');
  Object.assign(p, { x: 600, y: 1800 });
  p.hp = 20;
  const m = world.spawnMonster('corsario', { x: 900, y: 1800 }); m.heldT = 1e9; m.cooldown = 1e9;
  p.stock.sangria = 100; m.hp = m.maxHp = 1e6;
  world.commandAmmo(p, 'sangria');
  oneSalvo(world, p, m.id);
  assert.ok(p.hp > 20, 'recuperou casco');

  const dealt = (ammo: 'ferro' | 'presa', type: 'abissal' | 'corsario') => {
    const w = setup().world, q = player(w, 'Q');
    Object.assign(q, { x: 600, y: 1800 }); q.stock.presa = 100;
    const t = type === 'abissal' ? w.spawnMonster(type, { x: 820, y: 1800 }) : w.spawnFleet(type, { x: 900, y: 1800 }, 1)[0]!;
    t.wanderT = 1e9; t.heldT = 1e9; t.hp = t.maxHp = 1e6;
    w.commandAmmo(q, ammo);
    oneSalvo(w, q, t.id);
    return t.maxHp - t.hp;
  };
  const ratio = dealt('presa', 'abissal') / dealt('ferro', 'abissal');
  assert.ok(Math.abs(ratio - AMMO.presa.beast!) < 0.05, `criatura: ${ratio}`);
  const ship = dealt('presa', 'corsario') / dealt('ferro', 'corsario');
  assert.ok(Math.abs(ship - (25 + AMMO.presa.dmg) / (25 + AMMO.ferro.dmg)) < 0.05, `navio: ${ship}`);
});

test('pólvora: gasta 1 por salva e aumenta o dano; placas: gastam 1 por golpe e seguram dano', () => {
  const salvo = (powder: boolean, plates: boolean) => {
    const { world } = setup();
    const { a, b } = duel(world);
    a.stock.polvora = 3; b.stock.placa = 3;
    if (powder) world.commandPassive(a, 'polvora', true);
    if (plates) world.commandPassive(b, 'placa', true);
    b.ward = b.maxWard = 0;
    oneSalvo(world, a, b.id);
    return { dmg: b.maxHp - b.hp, powder: 3 - a.stock.polvora, plates: 3 - b.stock.placa };
  };
  const base = salvo(false, false), pw = salvo(true, false), pl = salvo(false, true);
  assert.equal(base.powder, 0);
  assert.equal(pw.powder, 1);
  assert.ok(Math.abs(pw.dmg / base.dmg - (1 + PASSIVE.polvora.dmg)) < 0.02, `pólvora: ${pw.dmg / base.dmg}`);
  assert.equal(pl.plates, 1);
  assert.ok(Math.abs(pl.dmg / base.dmg - (1 - PASSIVE.placa.cut)) < 0.02, `placa: ${pl.dmg / base.dmg}`);
});

test('amuleto recarrega a Couraça; fumaça faz errar; gelo prende o alvo', () => {
  const { world, notices, fx } = setup();
  const { a, b } = duel(world);
  // amuleto
  b.ward = 0; b.stock.amuleto = 1;
  world.commandUse(b, 'amuleto');
  assert.equal(Math.round(b.ward), Math.round(b.maxWard * AMULET.ward));
  assert.equal(b.itemCd.amuleto, USE_COOLDOWN.amuleto);
  assert.equal(b.stock.amuleto, 0);
  // fumaça: com a esquiva somada, rng 0,5 passa a errar (acerto ~0,85 − esquiva)
  b.stock.fumaca = 1;
  world.commandUse(b, 'fumaca');
  assert.equal(b.smokeT, SMOKE.time);
  assert.ok(world.combatOf(b).dodge >= SMOKE.dodge - 1e-9);
  const hp = b.hp;
  world.rng = () => 0.6;
  oneSalvo(world, a, b.id);
  assert.equal(b.hp, hp, 'a salva errou na fumaça');
  assert.ok(fx.some((m) => m.type === 'fx' && m.kind === 'fumaca'));
  // gelo: capitão fica preso pouco tempo
  a.stock.gelo = 1;
  engage(world, a, b.id); world.commandAttack(a, false);
  world.commandUse(a, 'gelo');
  assert.equal(b.freezeT, FROST.player);
  assert.match(notices.join('|'), /prendeu seu navio no gelo/);
  b.angle = -Math.PI / 2; // de proa para o destino (o rumo inicial é sorteado)
  world.commandMove(b, 600, 1200);
  const y = b.y;
  ticks(world, FROST.player - 0.2);
  assert.equal(b.y, y, 'parado no gelo');
  ticks(world, 1);
  assert.ok(b.y < y, 'soltou e navegou');
});

test('gelo: longe demais não gasta, criatura fica presa mais tempo', () => {
  const { world, notices } = setup();
  const p = player(world, 'Gelado');
  Object.assign(p, { x: 600, y: 1800 });
  const m = world.spawnMonster('abissal', { x: 600 + FROST.range + 100, y: 1800 });
  p.stock.gelo = 2;
  engage(world, p, m.id); world.commandAttack(p, false);
  world.commandUse(p, 'gelo');
  assert.match(notices.at(-1)!, /longe demais/);
  assert.equal(p.stock.gelo, 2);
  m.x = 900;
  world.commandUse(p, 'gelo');
  assert.equal(m.freezeT, FROST.npc);
  assert.equal(p.stock.gelo, 1);
});

test('abordagem: marujos e sabres somam valor; o navio limita os marujos; caem homens na luta', () => {
  assert.deepEqual(boardCrew(50, 50, SHIP_MODELS.sloop.crew), { crew: SHIP_MODELS.sloop.crew, sabres: SHIP_MODELS.sloop.crew });
  assert.deepEqual(boardCrew(6, 20, 10), { crew: 6, sabres: 6 });
  const weak = boardChance(boardPower(12, 0, 0), boardDefense(10));
  const armed = boardChance(boardPower(12, 10, 10), boardDefense(10));
  assert.ok(armed > weak + 0.2, `${weak} → ${armed}`);
  assert.ok(armed <= BOARD.max);

  const { world, notices } = setup();
  const p = player(world, 'Abordador');
  p.stock.marujo = 10; p.stock.sabre = 10;
  assert.equal(world.boardPowerOf(p), boardPower(p.rank, 10, 10));
  Object.assign(p, { x: 600, y: 1800 });
  const [c] = world.spawnFleet('corsario', { x: 700, y: 1800 }, 1);
  c!.hp = c!.maxHp * 0.2; c!.wanderT = 1e9;
  engage(world, p, c!.id); world.commandAttack(p, false);
  world.commandBoard(p);
  ticks(world, BOARD.time + 0.2);
  assert.ok(c!.dead);
  assert.equal(p.stock.marujo, 10 - Math.ceil(10 * BOARD.winLoss));
  assert.match(notices.join('|'), /Caíram 1 marujo e 1 sabre/);
});

test('taverna: o capitão escolhe quantos piratas embarcam, por navio e por predefinição', () => {
  const { world } = setup();
  const p = player(world, 'Taverneiro'), cap = SHIP_MODELS.sloop.crew;
  p.stock.marujo = 50; p.stock.sabre = 20;
  assert.deepEqual(world.crewOf(p), { crew: cap, sabres: cap }, 'sem escolha, embarcam todos os que cabem');
  world.commandEquip(p, { action: 'crew', id: 'marujo', n: 4 });
  assert.deepEqual(world.crewOf(p), { crew: 4, sabres: 4 });
  world.commandEquip(p, { action: 'crew', id: 'sabre', n: 1 });
  assert.equal(world.boardPowerOf(p), boardPower(p.rank, 4, 1));
  for (const n of [-1, NaN, 'x', undefined]) world.commandEquip(p, { action: 'crew', id: 'marujo', n });
  world.commandEquip(p, { action: 'crew', id: 'kit', n: 3 });
  assert.deepEqual(world.crewOf(p), { crew: 4, sabres: 1 }, 'pedido torto não muda nada');
  p.stock.marujo = 2;
  assert.equal(world.crewOf(p).crew, 2, 'não embarca quem não existe');
  p.stock.marujo = 50;
  assert.deepEqual(normalizeGear(JSON.parse(JSON.stringify(p.gear))).crew, { sloop: { m: 4, s: 1 } });
  // cada predefinição guarda a própria tripulação
  world.commandPreset(p, 'new');
  world.commandEquip(p, { action: 'crew', id: 'marujo', n: null }); world.commandEquip(p, { action: 'crew', id: 'sabre', n: null });
  assert.deepEqual(world.crewOf(p), { crew: cap, sabres: cap });
  world.commandPreset(p, 'use', 0);
  assert.deepEqual(world.crewOf(p), { crew: 4, sabres: 1 });
  world.commandPreset(p, 'use', 1);
  assert.deepEqual(world.crewOf(p), { crew: cap, sabres: cap });
});

test('talentos dominantes: abrem de graça conforme a aba enche', () => {
  const r = { madeira: 20, costado: 16 }; // 36 de 120 = 30%
  assert.deepEqual(dominantsOf(r, 'casco').map((d) => d.name), ['Couraça polida']);
  assert.equal(dominantsOf({ madeira: 20, costado: 15 }, 'casco').length, 0);
  assert.equal(bonusOf({ ranks: r }, 'sloop').ward, 0.05);
  assert.equal(dominantsOf({ monstros: 20, faro: 20, lendas: 20, estaleiro: 4 }, 'corsario').length, 3);
});

test('castelos: abrir nicho, melhorar, montar módulos, predefinição e pedidos tortos', () => {
  const { world, notices } = setup();
  const p = player(world, 'Castelao'), at = (...m: Record<string, unknown>[]) => { for (const x of m) world.commandCastle(p, x); };
  p.pearls = 1e6; p.gold = 1e7; p.level = 5;
  at({ action: 'open', castle: 'alojamento', slot: 0 });
  assert.match(notices.at(-1)!, /abrem no nível 10/);
  p.level = 12;
  at({ action: 'fit', castle: 'alojamento', slot: 0, mod: 'enfermaria' });
  assert.match(notices.at(-1)!, /Abra este nicho/);
  at({ action: 'open', castle: 'alojamento', slot: 0 }, { action: 'open', castle: 'alojamento', slot: 0 });
  assert.equal(p.pearls, 1e6 - slotOpenCost(0).pearls!, 'abrir de novo não cobra');
  for (let i = 0; i < 3; i++) at({ action: 'mod', mod: 'enfermaria' });
  assert.equal(p.gold, 1e7 - [0, 1, 2].reduce((n, l) => n + moduleCost(l).gold!, 0));
  const hp0 = p.maxHp;
  at({ action: 'fit', castle: 'alojamento', slot: 0, mod: 'enfermaria' });
  assert.equal(p.bonus.hp, 0.005, 'o nível 3 do módulo é limitado pelo nicho 1');
  at({ action: 'up', castle: 'alojamento', slot: 0, to: 5 });
  assert.equal(p.bonus.hp, 0.015); assert.ok(p.maxHp > hp0);
  const before = JSON.stringify(p.gear.castle), pearls = p.pearls;
  at({ action: 'up', castle: 'alojamento', slot: 0, to: 11 }, { action: 'up', castle: 'alojamento', slot: 0, to: 5 }, { action: 'open', castle: 'x', slot: 0 }, { action: 'open', castle: 'proa', slot: 3 }, { action: 'open', castle: 'proa', slot: 0.5 },
    { action: 'fit', castle: 'alojamento', slot: 0, mod: 'cacador' }, { action: 'fit', castle: 'alojamento', slot: 0, mod: 'armas' }, { action: 'mod', mod: '__proto__' });
  assert.deepEqual([JSON.stringify(p.gear.castle), p.pearls], [before, pearls]);
  // o mesmo módulo não fica em dois nichos
  at({ action: 'open', castle: 'alojamento', slot: 1 }, { action: 'fit', castle: 'alojamento', slot: 1, mod: 'enfermaria' });
  assert.deepEqual(p.gear.castle!.fit.alojamento, [null, 'enfermaria', null]);
  at({ action: 'fill', castle: 'alojamento' });
  assert.deepEqual(p.gear.castle!.fit.alojamento, ['enfermaria', null, null]);
  assert.deepEqual(normalizeGear(JSON.parse(JSON.stringify(p.gear))).castle, p.gear.castle);
  world.commandPreset(p, 'new');
  at({ action: 'fit', castle: 'alojamento', slot: 0, mod: null });
  assert.equal(p.bonus.hp, 0);
  world.commandPreset(p, 'use', 0);
  assert.equal(p.bonus.hp, 0.015);
  p.combatT = 5;
  at({ action: 'fit', castle: 'alojamento', slot: 0, mod: null });
  assert.equal(p.bonus.hp, 0.015, 'em combate não troca');
});

test('esquiva: salva perdida contra alvo na fumaça pode vir marcada como esquivada; sem esquiva, nunca', () => {
  const run = (smoke: boolean) => {
    const hits: ServerMsg[] = [];
    const ev: WorldEvents = { near: (_p, m) => { if (m.type === 'hit') hits.push(m); }, progress: () => {}, notify: () => {}, to: () => {}, broadcast: () => {} };
    const world = new World(ev, false);
    let seed = 7; world.rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // sorteio fixo
    const { a, b } = duel(world);
    a.gear.cn.fit.sloop = { ferro: 2 }; a.bat = { ...a.bat, n: 2 }; // com 20 canhões, a salva inteira quase nunca erra
    for (let i = 0; i < 60; i++) { if (smoke) b.smokeT = SMOKE.time; b.hp = b.maxHp; oneSalvo(world, a, b.id); }
    const miss = hits.filter((m) => m.type === 'hit' && m.miss);
    return { miss: miss.length, dg: miss.filter((m) => m.type === 'hit' && m.dg).length };
  };
  const calm = run(false), smoky = run(true);
  assert.equal(calm.dg, 0);
  assert.ok(smoky.miss > calm.miss, 'a fumaça faz errar mais');
  assert.ok(smoky.dg > 0 && smoky.dg <= smoky.miss, JSON.stringify({ calm, smoky }));
});

test('kit e escudo avisam quem está perto, para os anéis na água', () => {
  const { world, fx } = setup();
  const p = player(world, 'Anel');
  Object.assign(p, { x: 600, y: 1800 });
  p.stock.kit = 1; p.stock.escudo = 1; p.hp = p.maxHp / 2;
  world.commandUse(p, 'kit');
  world.commandUse(p, 'escudo');
  assert.deepEqual(fx.filter((m) => m.type === 'fx').map((m) => m.type === 'fx' && m.kind), ['kit', 'escudo']);
});

test('tipos de arpão: dano, alcance e estoque próprios; acabou o especial, volta ao comum', (ctx) => {
  ctx.mock.method(Math, 'random', () => 0.5); // sem sorteio no dano, nem crítico
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} }, false, MAPS.principal);
  const p = world.addPlayer({ accountId: 91, name: 'Arpoador', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'], missions: { active: {}, done: [] }, gold: 0, kills: 0, deaths: 0, xp: 0, stock: { ...START_STOCK } });
  const m = world.spawnMonster('serpe', { x: 3000, y: 3000 });
  m.def = { ...m.def, dodge: 0, dr: 0 };
  /** Dano por acerto e quantos arpões saíram a esta distância. */
  const shoot = (key: HarpoonKey, dist: number, secs = 40) => {
    Object.assign(p, { x: 3000 - dist, y: 3000, destX: null, destY: null, harpoonCd: 0 });
    p.stock[key] = 100; world.commandHarpoon(p, key); assert.equal(p.harpoon, key);
    m.x = m.y = 3000; m.maxHp = m.hp = 1e9; world.commandTarget(p, m.id); world.commandAttack(p, true);
    const hits: number[] = []; let hp = m.hp;
    for (let i = 0; i < secs * TICK_RATE; i++) { world.tick(); if (m.hp < hp) hits.push(hp - m.hp); hp = m.hp; }
    world.commandAttack(p, false);
    for (let i = 0; i < 2 * TICK_RATE; i++) world.tick();
    return { hit: Math.min(...hits), used: 100 - p.stock[key] };
  };
  const base = shoot('arpao', 150);
  assert.ok(base.used > 8);
  for (const k of ['arpao_longo', 'arpao_farpado', 'arpao_obsidiana'] as const) {
    const r = shoot(k, 150);
    assert.ok(Math.abs(r.hit / base.hit - HARPOONS[k].dmg) < 0.02, `${k}: ${(r.hit / base.hit).toFixed(2)}`);
  }
  assert.equal(shoot('arpao', 330, 8).used, 0, 'o comum não alcança');
  assert.ok(shoot('arpao_longo', 330, 8).used > 0, 'o de corda longa alcança');

  p.x = 2850; p.stock.arpao_farpado = 1; p.stock.arpao = 50;
  world.commandHarpoon(p, 'arpao_farpado'); world.commandTarget(p, m.id); world.commandAttack(p, true);
  for (let i = 0; i < 12 * TICK_RATE; i++) world.tick();
  assert.equal(p.harpoon, 'arpao'); assert.equal(p.stock.arpao_farpado, 0);
  assert.ok(p.attacking && p.stock.arpao < 50, 'segue caçando com o comum');
  assert.ok(notices.some((t) => /Acabaram os arpões farpados/.test(t)));
  world.commandHarpoon(p, 'arpao_farpado');
  assert.equal(p.harpoon, 'arpao'); assert.match(notices.at(-1)!, /Sem arpões farpados/);
});

test('canhão de reparo: só aliados, no alcance, com teto pelo casco de quem atira', () => {
  const { world, notices } = setup(), { a, b } = duel(world), use = () => { a.itemCd.remendo = 0; world.commandUse(a, 'remendo'); };
  a.stock.remendo = 9; b.hp = 1000;
  use();
  assert.deepEqual([b.hp, a.stock.remendo, a.itemCd.remendo], [1000, 9, 0], 'inimigo não se conserta, e nada é gasto');
  world.commandPartyInvite(a, b.id); world.commandPartyAnswer(b, a.id, true);
  assert.equal(a.partyId, b.partyId);
  assert.ok(a.partyId != null);
  use();
  assert.equal(b.hp, 1000 + Math.round(b.maxHp * MEND.heal));
  assert.deepEqual([a.stock.remendo, a.itemCd.remendo, b.mendT], [8, USE_COOLDOWN.remendo, MEND.fresh]);
  use(); // remendo fresco
  assert.equal(a.stock.remendo, 8);
  world.commandTarget(a, b.id); use();
  assert.match(notices.at(-1)!, /ainda está fresco/);
  b.mendT = 0; b.x = a.x + MEND.range + 10; use();
  assert.match(notices.at(-1)!, /Longe demais/);
  // navio pequeno não enche um casco enorme; e ajudar quem luta põe em combate
  Object.assign(b, { x: a.x + 100, maxHp: 1e6, hp: 10, combatT: 5 }); a.combatT = 0; use();
  assert.equal(b.hp, 10 + Math.round(a.maxHp * MEND.cap));
  assert.ok(a.combatT > 0);
  Object.assign(b, { mendT: 0, hp: b.maxHp }); use();
  assert.match(notices.at(-1)!, /já está inteiro/);
});
