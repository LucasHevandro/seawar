import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, HARBOR, NO_UPGRADES, REPAIR, REPAIR_KIT, SHOP_ITEMS, START_STOCK, TICK_RATE, UPGRADES,
  hpForLevel, levelForXp, xpForLevel,
} from '@seawar/shared';
import { World, inHarbor, type PlayerShip } from '../src/game/world.ts';

function setup() {
  const progressed: PlayerShip[] = [];
  const notices: string[] = [];
  const world = new World({ near: () => {}, progress: (s) => progressed.push(s), notify: (_s, t) => notices.push(t) }, 0);
  return { world, progressed, notices };
}
const player = (w: World, name = 'A', xp = 0) =>
  w.addPlayer({ accountId: 1, name, color: '#fff', model: 'sloop', gold: 0, kills: 0, deaths: 0, xp,
                stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
/** Dois navios em mar aberto, dentro do alcance do ferro. */
function duel(w: World) {
  const a = player(w, 'A'), b = player(w, 'B');
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 600 + AMMO.ferro.range - 50, y: 1800 });
  return { a, b };
}

test('curva de nível', () => {
  assert.equal(levelForXp(0), 1);
  assert.equal(levelForXp(xpForLevel(2) - 1), 1);
  assert.equal(levelForXp(xpForLevel(2)), 2);
  assert.equal(levelForXp(xpForLevel(7) + 5), 7);
  assert.ok(hpForLevel(100, 5) > hpForLevel(100, 1));
});

test('parar o ataque mantém o alvo mas não dispara', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  world.commandTarget(a, b.id);
  world.commandAttack(a, false);
  ticks(world, 5);
  assert.equal(a.targetId, b.id);
  assert.equal(b.hp, b.maxHp);
  world.commandAttack(a, true);
  a.chase = false;
  ticks(world, 3);
  assert.ok(b.hp < b.maxHp);
});

test('reparo: bloqueado em combate, recupera o casco e é interrompido por dano', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  a.hp = 40;
  a.combatT = REPAIR.combatLock;
  world.commandRepair(a);
  assert.equal(a.repairing, false);
  assert.match(notices.at(-1)!, /Em combate/);

  ticks(world, REPAIR.combatLock + 0.1);
  world.commandRepair(a);
  assert.equal(a.repairing, true);
  ticks(world, 2);
  assert.ok(a.hp > 40);

  world.commandTarget(b, a.id); b.chase = false;
  ticks(world, 2);
  assert.equal(a.repairing, false);
  assert.match(notices.join('|'), /interrompido/);
});

test('reparo termina com o casco cheio', () => {
  const { world, notices } = setup();
  const { a } = duel(world);
  a.hp = a.maxHp - 10;
  world.commandRepair(a);
  ticks(world, 3);
  assert.equal(a.hp, a.maxHp);
  assert.equal(a.repairing, false);
  assert.match(notices.at(-1)!, /concluído/);
});

test('afundar dá XP e subir de nível aumenta o casco', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  a.xp = xpForLevel(2) - 10;
  const hpBefore = a.maxHp;
  world.commandTarget(a, b.id); a.chase = false;
  for (let i = 0; i < 30 * TICK_RATE && !b.dead; i++) world.tick();
  assert.equal(b.dead, true);
  assert.equal(a.level, 2);
  assert.ok(a.maxHp > hpBefore);
  assert.match(notices.join('|'), /Nível 2/);
  assert.equal(a.attacking, false); // alvo afundou: ataque desliga
});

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

// ---------- loja ----------
test('loja: compra só no porto e com ouro suficiente', () => {
  const { world, notices } = setup();
  const s = player(world); // nasce no porto
  const corrente = SHOP_ITEMS.find((i) => i.key === 'corrente')!;
  s.gold = corrente.price * 2 - 1;
  world.commandBuy(s, 'corrente', 2);
  assert.match(notices.at(-1)!, /insuficiente/);
  assert.equal(s.stock.corrente, START_STOCK.corrente);

  world.commandBuy(s, 'corrente', 1);
  assert.equal(s.stock.corrente, START_STOCK.corrente + corrente.pack);
  assert.equal(s.gold, corrente.price - 1);

  Object.assign(s, { x: 600, y: 1800 }); // fora do porto
  s.gold = 1000;
  world.commandBuy(s, 'corrente', 1);
  assert.match(notices.at(-1)!, /porto/);
  assert.equal(s.gold, 1000);

  Object.assign(s, { x: HARBOR.x + 150, y: HARBOR.y + 150 });
  world.commandBuy(s, 'corrente', 999); // acima do limite por compra: ignorado
  assert.equal(s.gold, 1000);
});

test('melhoria do casco aumenta o casco e respeita o máximo', () => {
  const { world } = setup();
  const s = player(world);
  s.gold = 100_000;
  const before = s.maxHp;
  world.commandUpgrade(s, 'casco');
  assert.equal(s.upgrades.casco, 1);
  assert.equal(s.gold, 100_000 - UPGRADES.casco.costs[0]!);
  assert.ok(s.maxHp > before);
  assert.equal(s.hp, s.maxHp); // o casco novo já vem reparado
  for (let i = 0; i < 10; i++) world.commandUpgrade(s, 'casco');
  assert.equal(s.upgrades.casco, UPGRADES.casco.costs.length);
});

test('canhões melhorados causam mais dano', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  a.upgrades.canhoes = 5; a.dmgMul = 1 + UPGRADES.canhoes.perLevel * 5;
  world.commandTarget(a, b.id); a.chase = false;
  ticks(world, 1.5); // um tiro
  assert.ok(b.maxHp - b.hp > AMMO.ferro.dmg, `dano ${b.maxHp - b.hp}`);
});

test('munição especial gasta estoque e volta ao ferro quando acaba', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  b.maxHp = b.hp = 10_000;
  b.x = a.x + AMMO.corrente.range - 50; // corrente alcança menos que o ferro
  a.stock.corrente = 2;
  world.commandAmmo(a, 'corrente');
  assert.equal(a.ammo, 'corrente');
  world.commandTarget(a, b.id); a.chase = false;
  ticks(world, 8);
  assert.equal(a.stock.corrente, 0);
  assert.equal(a.ammo, 'ferro');
  assert.match(notices.join('|'), /Acabaram/);
  world.commandAmmo(a, 'corrente'); // sem estoque: recusa
  assert.equal(a.ammo, 'ferro');
});

test('kit de reparo cura em combate e tem recarga', () => {
  const { world, notices } = setup();
  const { a } = duel(world);
  a.hp = 20; a.combatT = REPAIR.combatLock;
  const kits = a.stock.kit;
  world.commandUseKit(a);
  assert.equal(a.hp, Math.min(a.maxHp, 20 + a.maxHp * REPAIR_KIT.heal));
  assert.equal(a.stock.kit, kits - 1);
  a.hp = 20;
  world.commandUseKit(a);
  assert.equal(a.hp, 20);
  assert.match(notices.at(-1)!, /recarga/);
  ticks(world, REPAIR_KIT.cooldown + 0.1);
  world.commandUseKit(a);
  assert.ok(a.hp > 20);
});
