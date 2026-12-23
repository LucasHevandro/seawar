import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DECK, GEM, MAPS, NO_UPGRADES, PETS, PIECES, START_STOCK, gemFusePrice, gemId, newWorkshop, normalizeWorkshop, workshopBonus,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { World, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

function setup() {
  const notices: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} };
  const world = new World(ev, false, MAPS.principal);
  return { world, last: () => notices[notices.length - 1] ?? '' };
}
let acc = 1;
const captain = (w: World, level = 30) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [], tests: testsAt(level) }, gold: 50_000_000, kills: 0, deaths: 0, xp: xpFor(level),
    stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES }, pearls: 20_000, crystals: 500 });
  const h = w.map.spawn;
  Object.assign(p, { x: h.x, y: h.y });
  return p;
};
const cmd = (w: World, p: PlayerShip, m: Record<string, unknown>) => w.commandWorkshop(p, m as never);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test('conveses: abrir o encaixe, comprar, subir e encaixar a peça; vale o menor nível entre peça e encaixe', () => {
  const { world, last } = setup();
  const p = captain(world);
  const acc0 = p.bonus.acc;
  cmd(world, p, { action: 'pieceBuy', piece: 'astrolabio' });
  cmd(world, p, { action: 'pieceFit', deck: 'gavea', slot: 0, piece: 'astrolabio' });
  assert.match(last(), /Abra o encaixe/);
  cmd(world, p, { action: 'slotUp', deck: 'gavea', slot: 0 });
  assert.equal(p.ws.slots.gavea[0], 1);
  cmd(world, p, { action: 'pieceFit', deck: 'proa', slot: 0, piece: 'astrolabio' });
  assert.match(last(), /não encaixa/);
  cmd(world, p, { action: 'pieceFit', deck: 'gavea', slot: 0, piece: 'astrolabio' });
  assert.ok(near(p.bonus.acc, acc0 + PIECES.astrolabio.per));
  // peça no nível 3, encaixe no 1: vale 1
  cmd(world, p, { action: 'pieceUp', piece: 'astrolabio' });
  cmd(world, p, { action: 'pieceUp', piece: 'astrolabio' });
  assert.equal(p.ws.pieces.astrolabio, 3);
  assert.ok(near(p.bonus.acc, acc0 + PIECES.astrolabio.per));
  cmd(world, p, { action: 'slotUp', deck: 'gavea', slot: 0 });
  assert.ok(near(p.bonus.acc, acc0 + PIECES.astrolabio.per * 2));
  // a mesma peça não ocupa dois encaixes
  cmd(world, p, { action: 'slotUp', deck: 'gavea', slot: 1 });
  cmd(world, p, { action: 'pieceFit', deck: 'gavea', slot: 1, piece: 'astrolabio' });
  assert.deepEqual(p.ws.fit.gavea, [null, 'astrolabio', null]);
  // atende em qualquer lugar do mar
  Object.assign(p, { x: p.x + 3000 });
  cmd(world, p, { action: 'slotUp', deck: 'gavea', slot: 2 });
  assert.equal(p.ws.slots.gavea[2], 1);
});

test('conveses: o encaixe pede nível do capitão e não passa do 8', () => {
  const { world, last } = setup();
  const p = captain(world, 10);
  cmd(world, p, { action: 'slotUp', deck: 'proa', slot: 0 });
  cmd(world, p, { action: 'slotUp', deck: 'proa', slot: 0 });
  cmd(world, p, { action: 'slotUp', deck: 'proa', slot: 0 });
  cmd(world, p, { action: 'slotUp', deck: 'proa', slot: 0 }); // pede o nível 15
  assert.equal(p.ws.slots.proa[0], 3);
  assert.match(last(), /pede capitão nível 15/);
  const q = captain(world, 50);
  for (let i = 0; i < DECK.max + 1; i++) cmd(world, q, { action: 'slotUp', deck: 'proa', slot: 0 });
  assert.equal(q.ws.slots.proa[0], DECK.max);
  assert.match(last(), /nível máximo/);
});

test('gemas: comprar, fundir 3 em 1 (várias de uma vez) e encaixar pelo tipo', () => {
  const { world, last } = setup();
  const p = captain(world);
  const dmg0 = p.bonus.dmg, hp0 = p.maxHp;
  p.gold = 1e6;
  cmd(world, p, { action: 'gemBuy', gem: 'rubi', n: 9 });
  assert.equal(p.pearls, 20_000 - 9 * GEM.pearls);
  cmd(world, p, { action: 'gemBuy', gem: 'rubi', n: 5 }); // só os pacotes da loja
  assert.equal(p.ws.bag['rubi:1'], 9);
  cmd(world, p, { action: 'gemFuse', id: 'rubi:1', n: 50 }); // corta no que dá
  assert.deepEqual(p.ws.bag, { 'rubi:2': 3 });
  assert.equal(p.gold, 1e6 - 3 * 3000);
  cmd(world, p, { action: 'gemFuse', id: 'rubi:1' });
  assert.match(last(), /3 gemas iguais/);
  cmd(world, p, { action: 'gemFit', slot: 2, id: 'rubi:2' }); // encaixe de defesa
  assert.match(last(), /só cabe em encaixe de Ataque/);
  cmd(world, p, { action: 'gemFit', slot: 0, id: 'rubi:2' });
  assert.equal(p.ws.bag['rubi:2'], 2);
  assert.ok(near(p.bonus.dmg, dmg0 + 0.05));
  p.ws.bag = { 'rubi:2': 2, 'granada:10': 1 };
  cmd(world, p, { action: 'gemFit', slot: 4, id: 'granada:10' });
  assert.equal(p.maxHp, hp0 + 50_000);
  cmd(world, p, { action: 'gemUnfit', slot: 0 });
  assert.equal(p.ws.bag['rubi:2'], 3);
  assert.ok(near(p.bonus.dmg, dmg0));
});

test('gemas: preço da fusão em ouro, pérolas e dobrões, e o teto no nível 10', () => {
  assert.deepEqual([1, 3, 4, 6, 7, 9].map(gemFusePrice), [{ gold: 3000 }, { gold: 6000 }, { pearls: 2000 }, { pearls: 2800 }, { dobrao: 360 }, { dobrao: 450 }]);
  const { world, last } = setup();
  const p = captain(world, 40);
  p.ws.bag = { 'opala:9': 3, 'opala:10': 3 };
  cmd(world, p, { action: 'gemFuse', id: 'opala:9' });
  assert.match(last(), /faltam 450 dobrões/);
  p.coins.dobrao = 450;
  cmd(world, p, { action: 'gemFuse', id: 'opala:9' });
  assert.deepEqual([p.coins.dobrao, p.ws.bag], [0, { 'opala:10': 4 }]);
  cmd(world, p, { action: 'gemFuse', id: 'opala:10' });
  assert.match(last(), /nível máximo/);
  const jovem = captain(world, 14);
  jovem.gold = 1e6; jovem.ws.bag = { 'rubi:3': 3 };
  cmd(world, jovem, { action: 'gemFuse', id: 'rubi:3' });
  assert.match(last(), /pedem capitão nível 15/);
});

test('mascotes: nível, pérolas, sem repetir; o bônus próprio vale a bordo', () => {
  const { world, last } = setup();
  const p = captain(world, 10);
  cmd(world, p, { action: 'petBuy', pet: 'tartaruga' });
  assert.match(last(), /pede capitão nível 15/);
  const xp0 = p.bonus.xp;
  cmd(world, p, { action: 'petBuy', pet: 'papagaio' });
  assert.ok(near(p.bonus.xp, xp0 + PETS.papagaio.bonus.xp!));
  cmd(world, p, { action: 'petBuy', pet: 'papagaio' });
  assert.match(last(), /já tem/);
});

test('oficina: o estado inválido é limpo ao carregar e fica salvo no banco', async () => {
  const w = normalizeWorkshop({ slots: { gavea: [9, 2] }, pieces: { astrolabio: 4, nada: 3 }, fit: { gavea: ['astrolabio', 'astrolabio'], proa: ['astrolabio'] },
    bag: { 'rubi:2': 4, 'rubi:11': 1, 'xx:1': 2 }, ship: ['rubi:1', 'bad', 'topazio:4'], pets: ['gato', 'lobo'], on: 'macaco' });
  assert.deepEqual(w.slots.gavea, [8, 2, 0]);
  assert.deepEqual(w.fit.gavea, ['astrolabio', null, null]);
  assert.deepEqual(w.fit.proa, [null, null, null]);
  assert.deepEqual(w.bag, { 'rubi:2': 4 });
  assert.deepEqual(w.ship, ['rubi:1', null, null, null, null]);
  assert.deepEqual(w.pets, ['gato']);
  assert.equal(w.on, null);
  assert.ok(near(workshopBonus(w).acc!, PIECES.astrolabio.per * 4) && near(workshopBonus(w).dmg!, 0.025));
  const repo = new SqliteRepo(':memory:');
  const r = await new AuthService(repo).register('Oficineiro', 'senha-de-teste-1');
  if (!r.ok) throw new Error('conta');
  const p0 = await repo.getProgress(r.account.id);
  const ws = newWorkshop(); ws.slots.popa[1] = 3; ws.pieces.paiol = 2; ws.fit.popa[1] = 'paiol'; ws.bag[gemId('ametista', 3)] = 2; ws.pets = ['tartaruga']; ws.on = 'tartaruga';
  await repo.saveProgress({ ...p0!, accountId: r.account.id, workshop: ws });
  assert.deepEqual((await repo.getProgress(r.account.id))?.workshop, ws);
});
