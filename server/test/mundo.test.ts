import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BONUS_MAPS, BONUS_RULES, GLINT, MAPS, MONSTERS, MONSTER_KEYS, NO_UPGRADES, REGION_SHOP, START_STOCK, TICK_RATE,
  levelCap, piecesNeeded, seaBlock, xpForLevel, type BonusMapKey, type MapKey,
} from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

function setup(map: MapKey = 'principal', populate = false) {
  const notices: string[] = [];
  const exits: PlayerShip[] = [];
  const entered: { leader: PlayerShip; crew: PlayerShip[]; key: BonusMapKey }[] = [];
  const ev: WorldEvents = {
    near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {},
    exit: (s) => exits.push(s), enterBonus: (leader, crew, key) => entered.push({ leader, crew, key }),
  };
  const world = new World(ev, populate, MAPS[map]);
  const inst = (key: BonusMapKey) => new World(ev, false, MAPS[key], world.shared);
  return { world, notices, exits, entered, inst };
}
let acc = 1;
const ALL_PROVAS = ['prova_travessia', 'prova_tormenta', 'prova_cinzas'] as const;
const captain = (w: World, level = 32, provas: readonly string[] = ALL_PROVAS) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: [...provas] as never }, gold: 1000, kills: 0, deaths: 0, xp: xpForLevel(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
  const h = w.map.harbor;
  if (h) Object.assign(p, { x: h.x, y: h.y });
  return p;
};
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
type Hit = { damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
const hit = (w: World, t: NpcShip | PlayerShip, n: number, by: number | null) => (w as unknown as Hit).damage(t, n, by, null);

test('Mar das Cinzas: passagem da Tormenta, nível 30 e Prova das Cinzas; o nível trava no 30 sem a prova', () => {
  assert.ok(MAPS.tormenta.passages.some((g) => g.to === 'cinzas'));
  assert.ok(MAPS.cinzas.passages.some((g) => g.to === 'tormenta'));
  assert.match(seaBlock('cinzas', 29, ALL_PROVAS)!, /nível 30/);
  assert.match(seaBlock('cinzas', 30, ['prova_travessia', 'prova_tormenta'])!, /Prova das Cinzas/);
  assert.equal(seaBlock('cinzas', 30, ALL_PROVAS), null);
  assert.equal(levelCap(['prova_travessia', 'prova_tormenta']), 30);
  const { world } = setup();
  const p = captain(world, 35, ['prova_travessia', 'prova_tormenta']);
  assert.equal(p.level, 30);
});

test('Mar das Cinzas: criaturas, piratas e forte próprios; almirante e chefes de mapa bônus não nascem soltos', () => {
  const { world } = setup('cinzas', true);
  const npcs = [...world.ships.values()].filter((o): o is NpcShip => o.kind === 'npc');
  const types = new Set(npcs.map((n) => n.type));
  for (const k of ['cinzenta', 'vulcanica', 'tita', 'incendiario', 'forte_cinzas']) assert.ok(types.has(k as never), k);
  for (const k of ['alm_cinzas', 'afogado', 'senhor_fenda']) assert.ok(!types.has(k as never), k);
  for (const k of MONSTER_KEYS) if (MONSTERS[k].sea === 'cinzas' && !MONSTERS[k].fort) assert.ok(MONSTERS[k].level >= 30, k);
  assert.equal(world.glints.length, GLINT.perSea);
});

test('obsidiana: só as criaturas das Cinzas soltam; o mercado só abre no porto de lá', () => {
  const { world, notices } = setup('cinzas');
  const p = captain(world);
  Object.assign(p, { x: 600, y: 1600 });
  const m = world.spawnMonster('cinzenta', { x: 700, y: 1600 });
  m.hp = 1; hit(world, m, 5, p.id);
  assert.ok(p.coins.obsidiana >= MONSTERS.cinzenta.coin![0]);
  assert.match(notices.find((t) => t.startsWith('Saque'))!, /obsidiana/);

  // fora do porto, ou em outro mar, o mercado não vende
  p.coins.obsidiana = 100;
  world.commandRegion(p, 'cristais');
  assert.match(notices.at(-1)!, /porto do Mar das Cinzas/);
  const other = setup('tormenta'), q = captain(other.world);
  q.coins.obsidiana = 100;
  other.world.commandRegion(q, 'cristais');
  assert.equal(q.coins.obsidiana, 100);

  Object.assign(p, { x: MAPS.cinzas.harbor!.x, y: MAPS.cinzas.harbor!.y });
  const cr = p.crystals;
  world.commandRegion(p, 'cristais');
  assert.equal(p.crystals, cr + REGION_SHOP.cristais.give.crystals!);
  assert.equal(p.coins.obsidiana, 100 - REGION_SHOP.cristais.price);
  world.commandRegion(p, 'peca_fenda');
  assert.equal(p.pieces.fenda, 1);
  p.coins.obsidiana = 1;
  world.commandRegion(p, 'perola');
  assert.match(notices.at(-1)!, /Faltam/);
  world.commandRegion(p, 'inexistente');
  assert.equal(p.coins.obsidiana, 1);

  // no mar inicial, criatura não solta obsidiana
  const home = setup(), r = captain(home.world);
  Object.assign(r, { x: 600, y: 1800 });
  const s = home.world.spawnMonster('abissal', { x: 700, y: 1800 });
  s.hp = 1; hit(home.world, s, 5, r.id);
  assert.equal(r.coins.obsidiana, 0);
});

test('brilhos: dão peça de um mapa liberado para o nível, voltam depois; sem mapa liberado viram ouro', () => {
  const { world, notices } = setup();
  world.spawnGlints(2);
  assert.equal(world.glints.length, 2);
  const novato = captain(world, 3, []);
  const g0 = world.glints[0]!, gold = novato.gold;
  Object.assign(novato, { x: g0.x, y: g0.y });
  ticks(world, 0.1);
  assert.equal(world.glints.length, 1);
  assert.ok(novato.gold > gold);
  assert.match(notices.at(-1)!, /punhado de moedas/);

  const cap = captain(world, 15, ['prova_travessia']); // só o Cemitério (12+) está liberado
  const g1 = world.glints[0]!;
  Object.assign(cap, { x: g1.x, y: g1.y });
  ticks(world, 0.1);
  assert.equal(cap.pieces.naufragios, 1);
  assert.equal(cap.pieces.fenda, 0);
  assert.match(notices.at(-1)!, /Cemitério de Naufrágios \(1\/6\)/);
  assert.equal(world.glints.length, 0);
  Object.assign(novato, { x: 50, y: 50 }); Object.assign(cap, { x: 60, y: 60 });
  ticks(world, GLINT.respawn[1] + 1);
  assert.equal(world.glints.length, 2);
});

test('mapa bônus de peças: pede o mapa completo, conta 15s no porto e leva o grupo; sair do porto cancela', () => {
  const { world, notices, entered } = setup();
  const p = captain(world, 15, ['prova_travessia']);
  const need = piecesNeeded('naufragios');
  world.commandBonus(p, 'enter', 'naufragios');
  assert.match(notices.at(-1)!, /Faltam peças: você tem 0\/6/);
  world.commandBonus(p, 'enter', 'fenda');
  assert.match(notices.at(-1)!, /nível 30/);

  p.pieces.naufragios = need;
  world.commandBonus(p, 'enter', 'naufragios');
  assert.equal(p.bonusCd?.k, 'entrar');
  ticks(world, BONUS_RULES.countdown / 2);
  Object.assign(p, { x: 600, y: 1800 }); // saiu do porto
  ticks(world, 0.2);
  assert.equal(p.bonusCd, null);
  assert.match(notices.at(-1)!, /foi cancelada/);
  assert.equal(p.pieces.naufragios, need); // nada gasto

  Object.assign(p, { x: MAPS.principal.harbor!.x, y: MAPS.principal.harbor!.y });
  world.commandBonus(p, 'enter', 'naufragios');
  ticks(world, BONUS_RULES.countdown - 1);
  assert.equal(entered.length, 0);
  ticks(world, 1.2);
  assert.equal(entered.length, 1);
  assert.equal(entered[0]!.key, 'naufragios');
  assert.deepEqual(entered[0]!.crew, [p]);
  assert.equal(p.pieces.naufragios, 0);

  // o bilhete das Brumas também passa pela contagem
  p.stock.bilhete = 1;
  world.commandBonus(p, 'enter');
  world.commandBonus(p, 'cancel');
  assert.equal(p.bonusCd, null);
  assert.equal(p.stock.bilhete, 1);
});

test('Cemitério de Naufrágios: ondas de piratas, o Capitão Afogado no fim e baú com cristais', () => {
  const { world, notices, exits, inst } = setup();
  const a = captain(world, 15, ['prova_travessia']);
  const sea = inst('naufragios');
  world.detach(a.id); sea.attach(a); sea.startRun([a]);
  a.hp = a.maxHp = 1e6;
  const def = BONUS_MAPS.naufragios;
  for (let w = 1; w <= def.waves.length; w++) {
    for (let i = 0; i < 15 * TICK_RATE && sea.runSnap()!.st !== 'onda'; i++) sea.tick();
    assert.equal(sea.runSnap()!.k, 'naufragios');
    const npcs = [...sea.ships.values()].filter((o): o is NpcShip => o.kind === 'npc');
    assert.equal(npcs.length, def.waves[w - 1]!.monsters.reduce((n, [, c]) => n + c, 0));
    if (w === def.waves.length) assert.ok(npcs.some((n) => n.type === 'afogado'));
    for (const m of npcs) { m.hp = 1; hit(sea, m, 5, a.id); }
    ticks(sea, 4);
  }
  assert.equal(sea.runSnap()!.st, 'vitoria');
  assert.ok(notices.some((t) => t.startsWith('O Cemitério se cala! Baú:') && t.includes(`${def.chest.crystals} cristais`)));
  ticks(sea, BONUS_RULES.exitDelay + 1);
  assert.ok(exits.includes(a));
});

test('Fenda Vulcânica: o baú paga obsidiana; sair pede contagem', () => {
  const { world, notices, exits, inst } = setup('cinzas');
  const a = captain(world, 35);
  const sea = inst('fenda');
  world.detach(a.id); sea.attach(a); sea.startRun([a]);
  a.hp = a.maxHp = 1e6;
  sea.commandBonus(a, 'leave');
  assert.equal(a.bonusCd?.k, 'sair');
  ticks(sea, BONUS_RULES.countdown - 1);
  assert.equal(exits.length, 0);
  ticks(sea, 1.2);
  assert.deepEqual(exits, [a]);
  assert.match(notices.join('|'), /Você deixou a Fenda Vulcânica\./);

  const b = captain(world, 35), sea2 = inst('fenda');
  world.detach(b.id); sea2.attach(b); sea2.startRun([b]);
  b.hp = b.maxHp = 1e6;
  const coins = b.coins.obsidiana;
  for (let w = 1; w <= BONUS_MAPS.fenda.waves.length; w++) {
    for (let i = 0; i < 15 * TICK_RATE && sea2.runSnap()!.st !== 'onda'; i++) sea2.tick();
    for (const m of [...sea2.ships.values()].filter((o): o is NpcShip => o.kind === 'npc')) { m.hp = 1; hit(sea2, m, 5, b.id); }
    ticks(sea2, 4);
  }
  assert.equal(sea2.runSnap()!.st, 'vitoria');
  assert.ok(b.coins.obsidiana >= coins + BONUS_MAPS.fenda.chest.coins!.n[0]);
});

test('moedas e peças ficam salvas; quem já passou do nível 30 não perde nível com a prova nova', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const reg = await auth.register('Vidreiro', 'navegar1');
  assert.ok(reg.ok);
  if (!reg.ok) return;
  const p = (await repo.getProgress(reg.account.id))!;
  assert.deepEqual(p.coins, { obsidiana: 0, ambar: 0, estilha: 0, selo: 0, ficha: 0, insignia: 0, floco: 0, concha: 0, medalha: 0, vela: 0 });
  assert.equal(p.pieces?.naufragios, 0);
  await repo.saveProgress({ ...p, coins: { obsidiana: 42, ambar: 3, estilha: 0, selo: 7, ficha: 2, insignia: 4, floco: 0, concha: 0, medalha: 0, vela: 0 }, pieces: { brumas: 0, naufragios: 5, fenda: 2, abismo: 1 } });
  const q = (await repo.getProgress(reg.account.id))!;
  assert.equal(q.coins?.obsidiana, 42);
  assert.deepEqual(q.pieces, { brumas: 0, naufragios: 5, fenda: 2, abismo: 1 });
  await repo.saveProgress({ ...q, coins: { obsidiana: -3 } as never, pieces: { naufragios: 1e9 } as never });
  const r = (await repo.getProgress(reg.account.id))!;
  assert.equal(r.coins?.obsidiana, 0);
  assert.equal(r.pieces?.naufragios, 99);
  await repo.close();
});
