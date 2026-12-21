import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ACHIEVEMENTS, ACH_KEYS, HIRE, HIRES, MAPS, NO_UPGRADES, START_STOCK, TICK_RATE, normalizeAch, normalizeHires, xpForLevel,
} from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

function setup() {
  const notices: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} };
  const world = new World(ev, false, MAPS.principal);
  return { world, notices, last: () => notices[notices.length - 1] ?? '' };
}
let acc = 1;
const captain = (w: World, level = 20, extra: Partial<Parameters<World['addPlayer']>[0]> = {}) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: ['prova_travessia', 'prova_tormenta', 'prova_cinzas'] }, gold: 100_000, kills: 0, deaths: 0, xp: xpForLevel(level),
    stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES }, pearls: 50, ...extra });
  const h = w.map.harbor!;
  Object.assign(p, { x: h.x, y: h.y });
  return p;
};
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
type Hit = { damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
const kill = (w: World, t: NpcShip, by: PlayerShip) => { Object.assign(by, { x: t.x - 150, y: t.y }); (w as unknown as Hit).damage(t, t.hp + 1e6, by.id, null); w.tick(); };

test('conquistas: as metas são únicas, positivas e todo título vem de uma conquista', () => {
  const titles = ACH_KEYS.map((k) => ACHIEVEMENTS[k] as { title?: string }).filter((d) => d.title).map((d) => d.title);
  assert.equal(new Set(titles).size, titles.length);
  for (const k of ACH_KEYS) assert.ok(ACHIEVEMENTS[k].goal > 0 && ACHIEVEMENTS[k].pearls > 0, k);
});

test('conquistas: afundar criaturas conta, paga pérolas uma vez e libera o título', () => {
  const { world, notices } = setup();
  const p = captain(world);
  p.ach.stats.criaturas = ACHIEVEMENTS.criaturas_2.goal - 1;
  ticks(world, 1.1); // confere marcos de nível (o 10 já foi)
  assert.ok(p.ach.done.includes('nivel_1'));
  assert.ok(p.ach.done.includes('criaturas_1'), 'meta menor já passada');
  const pearls0 = p.pearls;
  const m = world.spawnMonster('serpe', { x: 4500, y: 2000 });
  kill(world, m, p);
  assert.equal(p.ach.stats.criaturas, ACHIEVEMENTS.criaturas_2.goal);
  assert.ok(p.ach.done.includes('criaturas_2'));
  assert.equal(p.pearls - pearls0, ACHIEVEMENTS.criaturas_2.pearls);
  assert.ok(notices.some((n) => /Conquista: Caçador de serpes.*Caçador de Serpes/.test(n)));
  const m2 = world.spawnMonster('serpe', { x: 4500, y: 2000 });
  kill(world, m2, p);
  assert.equal(p.pearls - pearls0, ACHIEVEMENTS.criaturas_2.pearls, 'não paga de novo');
});

test('títulos: só os liberados; aparecem no navio e podem ser tirados', () => {
  const { world, last } = setup();
  const p = captain(world);
  world.commandTitle(p, 'pvp_2');
  assert.match(last(), /ainda não é seu/);
  world.commandTitle(p, 'nivel_1'); // feita, mas sem título
  assert.equal(p.ach.title, null);
  p.ach.done.push('criaturas_2');
  world.commandTitle(p, 'criaturas_2');
  assert.equal(p.ach.title, 'criaturas_2');
  const snap = world.pack(p) as { ti?: string };
  assert.equal(snap.ti, 'Caçador de Serpes');
  world.commandTitle(p, null);
  assert.equal(p.ach.title, null);
  assert.equal((world.pack(p) as { ti?: string }).ti, undefined);
  // um título de conquista não feita some ao carregar
  assert.equal(normalizeAch({ done: ['nivel_1'], title: 'pvp_2' }).title, null);
});

test('oficiais: contratados no porto, dão bônus, cabem dois, vencem e saem do navio', () => {
  const { world, last } = setup();
  let now = 1_000_000;
  world.now = () => now;
  const p = captain(world, 20);
  const dmg0 = p.bonus.dmg, gold0 = p.gold;
  world.commandHire(p, 'artilheiro', 'gold');
  assert.equal(p.gold, gold0 - HIRES.artilheiro.gold);
  assert.equal(p.hires.artilheiro, now + HIRE.hours * 3600e3);
  assert.ok(Math.abs(p.bonus.dmg - dmg0 - HIRES.artilheiro.bonus.dmg!) < 1e-9);
  const pearls0 = p.pearls;
  world.commandHire(p, 'navegador', 'pearls');
  assert.equal(p.pearls, pearls0 - HIRES.navegador.pearls);
  world.commandHire(p, 'contramestre', 'gold');
  assert.match(last(), /Cabem só 2/);
  // renovar soma tempo, mas só uma vez adiante
  world.commandHire(p, 'artilheiro', 'gold');
  assert.equal(p.hires.artilheiro, now + 2 * HIRE.hours * 3600e3);
  world.commandHire(p, 'artilheiro', 'gold');
  assert.match(last(), /já está renovado/);
  // fora do porto, não
  Object.assign(p, { x: p.x + 3000 });
  world.commandHire(p, 'intendente', 'gold');
  assert.match(last(), /taverna do porto/);
  // o navegador vence primeiro
  now += HIRE.hours * 3600e3 + 1000;
  ticks(world, 1.1);
  assert.equal(p.hires.navegador, undefined);
  assert.ok(p.hires.artilheiro);
  assert.ok(Math.abs(p.bonus.dmg - dmg0 - HIRES.artilheiro.bonus.dmg!) < 1e-9);
  assert.equal(normalizeHires({ artilheiro: now - 1, navegador: now + 5 }, now).artilheiro, undefined);
});

test('oficiais: nível mínimo e falta de ouro', () => {
  const { world, last } = setup();
  const p = captain(world, 9, { gold: 10 });
  world.commandHire(p, 'intendente', 'gold');
  assert.match(last(), /a partir do nível 15/);
  world.commandHire(p, 'artilheiro', 'gold');
  assert.match(last(), /Faltam/);
});

test('conquistas e contratos ficam salvos no banco', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const r = await auth.register('Gravado', 'senha-de-teste-1');
  if (!r.ok) throw new Error('conta');
  const id = r.account.id, until = Date.now() + 3600e3;
  const p0 = await repo.getProgress(id);
  await repo.saveProgress({ ...p0!, accountId: id, ach: { stats: { criaturas: 7, piratas: 1, chefoes: 0, almirantes: 0, fortes: 0, expedicoes: 2 }, done: ['criaturas_2'], title: 'criaturas_2' }, hires: { navegador: until } });
  const p1 = await repo.getProgress(id);
  assert.equal(p1?.ach?.stats.criaturas, 7);
  assert.equal(p1?.ach?.title, 'criaturas_2');
  assert.equal(p1?.hires?.navegador, until);
});
