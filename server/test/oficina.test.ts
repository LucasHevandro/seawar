import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DECK, GEM, MAPS, NO_UPGRADES, PETS, PIECES, START_STOCK, gemId, newWorkshop, normalizeWorkshop, workshopBonus,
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

test('gemas: comprar, fundir 3 em 1, encaixar no navio e no mascote', () => {
  const { world, last } = setup();
  const p = captain(world);
  const dmg0 = p.bonus.dmg;
  for (let i = 0; i < 3; i++) cmd(world, p, { action: 'gemBuy', gem: 'rubi' });
  assert.equal(p.pearls, 20_000 - 3 * GEM.pearls);
  cmd(world, p, { action: 'gemFuse', id: 'rubi:1' });
  assert.equal(p.ws.bag['rubi:1'], undefined);
  assert.equal(p.ws.bag['rubi:2'], 1);
  cmd(world, p, { action: 'gemFuse', id: 'rubi:2' });
  assert.match(last(), /3 gemas iguais/);
  cmd(world, p, { action: 'gemFit', where: 'ship', slot: 0, id: 'rubi:2' });
  assert.equal(p.ws.bag['rubi:2'], undefined);
  assert.ok(near(p.bonus.dmg, dmg0 + 0.01 * GEM.mul[2]!));
  // gema no mascote só vale com mascote a bordo
  cmd(world, p, { action: 'gemBuy', gem: 'rubi' });
  cmd(world, p, { action: 'gemFit', where: 'pet', slot: 0, id: 'rubi:1' });
  assert.ok(near(p.bonus.dmg, dmg0 + 0.01 * GEM.mul[2]!));
  cmd(world, p, { action: 'petBuy', pet: 'papagaio' });
  assert.equal(p.ws.on, 'papagaio');
  assert.ok(near(p.bonus.dmg, dmg0 + 0.01 * (GEM.mul[2]! + GEM.mul[1]!)));
  assert.equal((world.pack(p) as { pe?: string }).pe, 'papagaio');
  // desencaixar devolve a gema
  cmd(world, p, { action: 'gemUnfit', where: 'ship', slot: 0 });
  assert.equal(p.ws.bag['rubi:2'], 1);
  cmd(world, p, { action: 'petOff' });
  assert.ok(near(p.bonus.dmg, dmg0));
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
    bag: { 'rubi:2': 4, 'rubi:9': 1, 'xx:1': 2 }, ship: ['rubi:1', 'bad'], pets: ['gato', 'lobo'], on: 'macaco' });
  assert.deepEqual(w.slots.gavea, [8, 2, 0]);
  assert.deepEqual(w.fit.gavea, ['astrolabio', null, null]);
  assert.deepEqual(w.fit.proa, [null, null, null]);
  assert.deepEqual(w.bag, { 'rubi:2': 4 });
  assert.deepEqual(w.ship, ['rubi:1', null, null, null, null]);
  assert.deepEqual(w.pets, ['gato']);
  assert.equal(w.on, null);
  assert.ok(near(workshopBonus(w).acc!, PIECES.astrolabio.per * 4) && near(workshopBonus(w).dmg!, 0.01));
  const repo = new SqliteRepo(':memory:');
  const r = await new AuthService(repo).register('Oficineiro', 'senha-de-teste-1');
  if (!r.ok) throw new Error('conta');
  const p0 = await repo.getProgress(r.account.id);
  const ws = newWorkshop(); ws.slots.popa[1] = 3; ws.pieces.paiol = 2; ws.fit.popa[1] = 'paiol'; ws.bag[gemId('ametista', 3)] = 2; ws.pets = ['tartaruga']; ws.on = 'tartaruga';
  await repo.saveProgress({ ...p0!, accountId: r.account.id, workshop: ws });
  assert.deepEqual((await repo.getProgress(r.account.id))?.workshop, ws);
});
