// Migrações 26 e 28 a 33: contas dos 60 níveis antigos passam pelos 8 e chegam aos 40, e a economia sobe de escala, sem perder nada.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { CLAN, playerLevel, xpAt } from '@seawar/shared';
import { SqliteRepo } from '../src/db/sqlite.ts';

const oldXp = (lvl: number) => Math.round(100 * Math.pow(lvl - 1, 1.5));
const P = ['prova_travessia', 'prova_tormenta', 'prova_cinzas', 'prova_miragens', 'prova_eclipse'];

/** Banco novo de volta ao formato da versão 32 (a 33 tira melhorias, oficiais e cristais, e dá nome novo à coluna das predefinições). */
/** Banco novo de volta ao formato da versão 33. */
const undo34 = (db: DatabaseSync) => db.exec('ALTER TABLE forts DROP COLUMN towers; ALTER TABLE forts ADD COLUMN tower TEXT; ALTER TABLE forts ADD COLUMN tower_lvl INTEGER NOT NULL DEFAULT 1;');
const undo33 = (db: DatabaseSync, crystals = 0) => { undo34(db); db.exec(`ALTER TABLE progress RENAME COLUMN presets TO modules; ALTER TABLE progress ADD COLUMN upgrades TEXT NOT NULL DEFAULT '{}';
  ALTER TABLE progress ADD COLUMN hires TEXT NOT NULL DEFAULT '{}'; ALTER TABLE progress ADD COLUMN crystals INTEGER NOT NULL DEFAULT 0; UPDATE progress SET crystals = ${crystals};`); };
/** Banco novo de volta ao formato da versão 31 (a 32 cria tabela e colunas). */
const undo32 = (db: DatabaseSync, crystals = 0) => { undo33(db, crystals); db.exec(`DROP TABLE league_standing; ALTER TABLE league_points DROP COLUMN days; ALTER TABLE league_points DROP COLUMN last_day;
  ALTER TABLE league_rewards DROP COLUMN dobrao; ALTER TABLE league_rewards DROP COLUMN insignia; ALTER TABLE clans DROP COLUMN dobrao;`); };

test('conta antiga chega ao nível convertido, com os testes vencidos, o mesmo ouro, navios e itens', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-mig-')), file = path.join(dir, 'velho.db');
  // [nível antigo pela experiência, provas recebidas, nível nos 8 de antes, posto de antes]
  const cases: [number, number, number, number][] = ([
    [1, 0, 1, 1], [5, 0, 1, 5], [9, 0, 1, 9], [10, 0, 1, 10], [14, 0, 1, 10], [10, 1, 2, 10], [14, 1, 2, 14], [15, 1, 3, 15], [19, 1, 3, 19], [22, 1, 3, 20],
    [20, 2, 4, 20], [24, 2, 4, 24], [27, 2, 5, 27], [33, 2, 5, 30], [30, 3, 6, 30], [39, 3, 6, 39], [45, 3, 6, 40], [40, 4, 7, 40], [49, 4, 7, 49], [50, 5, 8, 50], [57, 5, 8, 57], [60, 5, 8, 60], [80, 5, 8, 60],
  ] as [number, number, number, number][]);
  const first = new SqliteRepo(file), ids: number[] = [];
  const base = { gold: 1234, kills: 7, deaths: 3, xp: 0, pvpKills: 2, color: '#fff', shipModel: 'galeao' as const, fleet: ['sloop' as const, 'galeao' as const] };
  const { START_STOCK } = await import('@seawar/shared');
  for (let i = 0; i < cases.length; i++) {
    const a = await first.createAccount(`Velho${i}`, 'x', { ...base, stock: { ...START_STOCK, kit: 42 }, missions: { active: {}, done: [] }, sea: 'principal', pearls: 55, skills: { ranks: {}, respecs: 0 } } as never);
    ids.push(a.id);
  }
  await first.close();
  // volta o banco à versão 25, com os dados no formato antigo
  const db = new DatabaseSync(file);
  cases.forEach(([lvl, provas], i) => db.prepare('UPDATE progress SET xp = ?, missions = ? WHERE account_id = ?')
    .run(oldXp(lvl), i === 0 ? '{}' : i === 1 ? 'lixo' : JSON.stringify({ active: { mar_aberto: 1 }, done: ['primeira_cacada', ...P.slice(0, provas)] }), ids[i]!));
  db.exec(`ALTER TABLE accounts DROP COLUMN renamed_at;
    ALTER TABLE progress ADD COLUMN weapons TEXT NOT NULL DEFAULT '[]'; ALTER TABLE progress ADD COLUMN weapon TEXT NOT NULL DEFAULT 'bronze';
    UPDATE progress SET weapons = '["bronze","cometa"]', weapon = 'cometa', gear = '{"wl":{"bronze":2},"forged":1}', coins = '{"estilha":10}', stock = json_set(stock, '$.brasa', 30);`);
  undo32(db, 9);
  db.exec(`UPDATE progress SET upgrades = '{"casco":3}'`);
  db.prepare('UPDATE schema_version SET version = 25').run();
  db.close();

  const repo = new SqliteRepo(file);
  assert.ok(fs.existsSync(`${file}.antes-v25`), 'cópia de segurança');
  for (let i = 0; i < cases.length; i++) {
    const [old, provas, mid] = cases[i]!, base = mid === 1 ? 1 : mid * 5, p = (await repo.getProgress(ids[i]!))!, tag = `nível ${old} com ${provas} provas`;
    const lvl = playerLevel(p.xp, p.missions.tests);
    assert.ok(lvl >= base && lvl <= Math.min(40, mid === 1 ? 4 : base + 4), `${tag}: nível ${lvl}, base ${base}`);
    assert.equal(p.missions.tests, mid === 1 ? 0 : mid, tag);
    assert.ok(p.xp >= xpAt(base) && p.xp <= xpAt(mid === 1 ? 5 : base + 5), tag);
    assert.equal(new Set(p.missions.done).size, p.missions.done.length);
    assert.deepEqual([p.gold, p.pearls >= 5500 + (9 + 45 + 1 + 2 + 3) * 50, p.stock.kit, p.shipModel, p.pvpKills], [(1234 + 150_000 + 400 + 900) * 10 + 800 + 1600 + 3000, true, 42, 'galeao', 2]);
    assert.deepEqual([p.coins!.estilha, p.stock.brasa, p.gear!.wl], [260, 600, {}]);
    assert.deepEqual(p.gear!.cn, { own: { ferro: 130 }, fit: { sloop: { ferro: 20 }, galeao: { ferro: 130 } } });
    if (mid > 1) assert.equal(p.missions.active.mar_aberto, undefined, 'já cumprida: sai das ativas');
  }
  await repo.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('migração 30: a melhor folha vira talentos, pontos livres e peças antigas viram pérolas, e nada se perde', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-m30-')), file = path.join(dir, 'velho.db');
  const { START_STOCK } = await import('@seawar/shared');
  const first = new SqliteRepo(file), ids: number[] = [];
  for (const n of ['Cheio', 'Vazio', 'Lixo']) ids.push((await first.createAccount(n, 'x', { gold: 100, kills: 0, deaths: 0, xp: xpAt(10), pvpKills: 0, color: '#fff', shipModel: 'sloop', fleet: ['sloop'], stock: { ...START_STOCK },
    missions: { active: {}, done: [], tests: 2 }, sea: 'principal', pearls: 50, skills: { ranks: {} }, } as never)).id);
  await first.close();
  const db = new DatabaseSync(file);
  undo32(db, 1);
  const set = db.prepare('UPDATE progress SET skills = ?, gear = ?, modules = ? WHERE account_id = ?');
  set.run(JSON.stringify({ ranks: { mercador: 1 }, respecs: 2, sheet: 1, sheets: [{ canhoneiro: 5, couraca_viva: 3, olho_agudo: 1 }, null] }),
    JSON.stringify({ wl: { ferro: 2 }, cn: { own: { ferro: 30 }, fit: { sloop: { ferro: 20 } }, x: 1 }, ext: { x: 2, owned: { vela_estai: 1, viga_carvalho: 2 }, fit: { sloop: ['vela_estai', null] } }, forged: 2 }),
    JSON.stringify({ owned: {}, fit: {}, pre: [{ n: 'Caça', ext: ['vela_estai'], mod: [] }] }), ids[0]!);
  set.run('{"ranks":{}}', '{}', '{}', ids[1]!);
  set.run('lixo', '[]', 'null', ids[2]!);
  db.prepare('UPDATE schema_version SET version = 29').run();
  db.close();
  const repo = new SqliteRepo(file), [a, b, c] = await Promise.all(ids.map((i) => repo.getProgress(i)));
  assert.deepEqual(a!.skills, { ranks: { bateria: 10, mira: 3, encaixes: 10 } });
  assert.deepEqual([a!.gear!.cn, a!.gear!.wl], [{ own: { ferro: 30 }, fit: { sloop: { ferro: 20 } }, x: 1, t: 15 }, { ferro: 2 }]);
  assert.deepEqual(a!.gear!.ext, { x: 2, t: 7, owned: {}, fit: {} });
  // nível 10: 9 + 6 pontos e 2 forjados, 9 gastos na melhor folha: sobram 8
  assert.deepEqual([a!.gold, a!.pearls], [100 + 550_000, 50 + 8 * 300 + 1260 + 2 * 500 + (1 + 8 + 3) * 50]);
  assert.deepEqual(a!.presets!.pre!.map((p) => [p.n, p.ext]), [['Predefinição 1', {}], ['Caça', {}]]);
  assert.deepEqual([b!.gold, b!.pearls, b!.skills], [100, 50 + 15 * 300 + 50, { ranks: {} }]);
  assert.equal(c!.gold, 100);
  await repo.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('migração 31: gemas vão para encaixes do tipo delas, as que sobram voltam à bolsa, e peças da Fenda viram cartas', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-m31-')), file = path.join(dir, 'velho.db');
  const { START_STOCK } = await import('@seawar/shared');
  const first = new SqliteRepo(file), ids: number[] = [];
  for (const n of ['Gemas', 'Lixo']) ids.push((await first.createAccount(n, 'x', { gold: 100, kills: 0, deaths: 0, xp: 0, pvpKills: 0, color: '#fff', shipModel: 'sloop', fleet: ['sloop'], stock: { ...START_STOCK },
    missions: { active: {}, done: [], tests: 0 }, sea: 'principal', pearls: 50, skills: { ranks: {} }, } as never)).id);
  await first.close();
  const db = new DatabaseSync(file), set = db.prepare('UPDATE progress SET workshop = ?, designs = ?, pieces = ? WHERE account_id = ?');
  set.run(JSON.stringify({ bag: { 'rubi:1': 2 }, ship: ['rubi:1', 'rubi:4', 'topazio:2', 'granada:3', 'granada:6'], pet: ['ametista:2', 'rubi:1'], pets: ['gato'], on: 'gato' }),
    JSON.stringify({ owned: ['brasa'], on: 'brasa', gems: { padrao: ['agua_marinha:1', 'agua_marinha:2', 'agua_marinha:3', null, 'esmeralda:1'] } }), JSON.stringify({ naufragios: 4, fenda: 6, abismo: 1 }), ids[0]!);
  set.run('lixo', '[]', 'null', ids[1]!);
  undo32(db);
  db.prepare('UPDATE schema_version SET version = 30').run();
  db.close();
  const repo = new SqliteRepo(file), [a, b] = await Promise.all(ids.map((i) => repo.getProgress(i)));
  assert.deepEqual(a!.workshop!.ship, ['rubi:4', 'topazio:2', null, null, 'granada:6']);
  assert.deepEqual(a!.designs!.gems, { padrao: ['esmeralda:1', null, 'agua_marinha:3', 'agua_marinha:2', null] });
  assert.deepEqual(a!.workshop!.bag, { 'rubi:1': 4, 'granada:3': 1, 'ametista:2': 1, 'agua_marinha:1': 1 });
  assert.deepEqual([a!.pieces, a!.workshop!.on], [{ coracao: 0, naufragios: 34, fenda: 0, abismo: 1 }, 'gato']);
  assert.equal(b!.gold, 100);
  await repo.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('migração 32: a semana aberta da liga antiga é paga, e todos começam na Bronze', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-m32-')), file = path.join(dir, 'velho.db');
  const { START_STOCK } = await import('@seawar/shared');
  const first = new SqliteRepo(file), ids: number[] = [];
  for (const n of ['Lider', 'Meio', 'Quase']) ids.push((await first.createAccount(n, 'x', { gold: 100, kills: 0, deaths: 0, xp: 0, pvpKills: 0, color: '#fff', shipModel: 'sloop', fleet: ['sloop'], stock: { ...START_STOCK },
    missions: { active: {}, done: [], tests: 0 }, sea: 'principal', pearls: 50, skills: { ranks: {} }, } as never)).id);
  await first.close();
  const db = new DatabaseSync(file);
  undo32(db);
  const pt = db.prepare('INSERT INTO league_points (season, account_id, points) VALUES (?, ?, ?)');
  pt.run('2026-12-14', ids[0]!, 9999); db.prepare('INSERT INTO league_seasons (season, closed_at) VALUES (?, 1)').run('2026-12-14'); // já paga
  pt.run('2026-12-21', ids[0]!, 750); pt.run('2026-12-21', ids[1]!, 100); pt.run('2026-12-21', ids[2]!, 9);
  db.prepare("INSERT INTO league_rewards (account_id, pearls, text) VALUES (?, 100, 'Antigo.')").run(ids[2]!);
  db.prepare('UPDATE schema_version SET version = 31').run();
  db.close();
  const repo = new SqliteRepo(file);
  const got = await Promise.all(ids.map((i) => repo.takeLeagueRewards(i)));
  assert.deepEqual(got.map((l) => l.map((r) => [r.pearls, r.insignia, r.dobrao])), [[[2500, 75, 0]], [[1300, 39, 0]], [[100, 3, 0]]]);
  assert.match(got[0]![0]!.text, /semana de 21\/12: 1º lugar com 750 pontos/);
  assert.deepEqual(await repo.leagueStanding(ids[0]!), { div: 'bronze', elite: 0 });
  assert.deepEqual(await repo.openSeasons(), { months: [], weeks: [] });
  await repo.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('migração 33: o que saiu do jogo volta em ouro e pérolas, com recado, e as predefinições e os mascotes ficam', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-m33-')), file = path.join(dir, 'velho.db');
  const { START_STOCK } = await import('@seawar/shared');
  const first = new SqliteRepo(file), ids: number[] = [];
  for (const n of ['Cheio', 'Vazio', 'Lixo']) ids.push((await first.createAccount(n, 'x', { gold: 100, kills: 0, deaths: 0, xp: 0, pvpKills: 0, color: '#fff', shipModel: 'sloop', fleet: ['sloop'], stock: { ...START_STOCK },
    missions: { active: {}, done: [], tests: 0 }, sea: 'principal', pearls: 50, skills: { ranks: {} } })).id);
  await first.close();
  const db = new DatabaseSync(file);
  undo33(db);
  const set = db.prepare('UPDATE progress SET upgrades = ?, modules = ?, hires = ?, workshop = ?, crystals = ? WHERE account_id = ?'), now = Date.now();
  set.run('{"casco":2,"velas":1,"mira":99}', JSON.stringify({ owned: { leme_bronze: 2, casco_de_teca: 1, falso: 9 }, fit: { sloop: ['leme_bronze'] }, x: 1, on: 1, pre: [{ n: 'Caça', ship: 'sloop', ext: { velame1: 2 }, mod: ['leme_bronze'], deck: { proa: ['bolina'] }, pet: 'gato', dsn: null }, { n: 'Guerra', ext: {}, mod: [] }] }),
    JSON.stringify({ artilheiro: now + 3_600_000, navegador: now + 3 * 3_600_000, contramestre: now - 5 }),
    JSON.stringify({ slots: { gavea: [2, 0, 1], proa: [0, 0, 0] }, pieces: { astrolabio: 3, luneta: 1 }, fit: { gavea: ['astrolabio', null, null] }, bag: { 'rubi:2': 4 }, ship: ['rubi:1', null, null, null, null], pets: ['gato', 'gato', 'papagaio'], on: 'gato' }), 10, ids[0]!);
  set.run('lixo', '[]', 'null', '7', -3, ids[2]!);
  db.prepare('UPDATE schema_version SET version = 32').run();
  db.close();
  const repo = new SqliteRepo(file), [a, b, c] = await Promise.all(ids.map((i) => repo.getProgress(i)));
  const melhorias = 800 + 1600 + 700 + 1200 + 2400 + 4200 + 6800 + 10500, conves = 15000 * 2 + 30000 + (25000 + 12000 + 24000) + 25000, oficiais = 60000 + 2 * 50000;
  assert.equal(a!.gold, 100 + melhorias + conves + oficiais);
  // módulos, um encaixe, dois mascotes, e os cristais: 10 guardados, 1 do encaixe e 2 da peça
  assert.equal(a!.pearls, 50 + 2 * 400 + 1200 + 6000 + 2500 + 2000 + 13 * 50);
  assert.deepEqual(a!.workshop, { bag: { 'rubi:2': 4 }, ship: ['rubi:1', null, null, null, null], pets: ['gato', 'papagaio'], on: 'gato' });
  assert.deepEqual(a!.presets, { pre: [{ n: 'Caça', ship: 'sloop', ext: { velame1: 2 }, pet: 'gato', dsn: null }, { n: 'Guerra', ext: {} }], on: 1 });
  for (const p of [b, c]) assert.deepEqual([p!.gold, p!.pearls, p!.presets], [100, 50, {}]);
  const told = await repo.takeLeagueRewards(ids[0]!);
  assert.deepEqual(told.map((r) => [r.pearls, r.dobrao, r.insignia]), [[0, 0, 0]], 'o recado não paga de novo');
  assert.match(told[0]!.text, new RegExp(`voltou em moeda: ${a!.gold - 100} de ouro e ${a!.pearls - 50} pérolas`));
  assert.deepEqual(await repo.takeLeagueRewards(ids[1]!), []);
  await repo.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('migração 34: os fortes viram ilhas sem dono, e o que o clã gastou em torres volta ao cofre com nota no diário', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-m34-')), file = path.join(dir, 'velho.db');
  await new SqliteRepo(file).close();
  const db = new DatabaseSync(file);
  undo34(db);
  const clan = db.prepare('INSERT INTO clans (id, name, tag, color, created_at, gold, pearls) VALUES (?, ?, ?, ?, 0, ?, ?)'), fort = db.prepare('INSERT INTO forts (key, clan_id, since, paid_at, tower, tower_lvl) VALUES (?, ?, 0, 0, ?, ?)');
  clan.run(1, 'Donos', 'DDD', '#fff', 500, 50); clan.run(2, 'Sem torre', 'SST', '#fff', 7, 7); clan.run(3, 'Cheio', 'CCC', '#fff', 99_999_999, 7);
  fort.run('farol', 1, 'ofensiva', 3); fort.run('eclipse', 1, 'neutra', 1); fort.run('recife', 2, null, 1); fort.run('oasis', 3, 'defensiva', 5); fort.run('coral', null, null, 1);
  db.prepare('UPDATE schema_version SET version = 33').run();
  db.close();
  const repo = new SqliteRepo(file), clans = new Map((await repo.listClans()).map((c) => [c.id, c]));
  // farol: construir (100 mil e 500), nível 2 (o dobro) e 3 (o triplo); eclipse: só construir
  assert.deepEqual([clans.get(1)!.gold, clans.get(1)!.pearls], [500 + 100_000 * 6 + 42_000 * 25, 50 + 500 * 6 + 900 * 5]);
  assert.deepEqual([clans.get(2)!.gold, clans.get(2)!.pearls], [7, 7]);
  assert.equal(clans.get(3)!.gold, CLAN.maxGold);
  assert.match((await repo.clanLog(1, 5))[0]!.text, /torres antigas voltaram ao cofre: 1650000 de ouro e 7500 pérolas/);
  assert.match((await repo.clanLog(2, 5))[0]!.text, /todas sem dono\.$/);
  assert.deepEqual(await repo.listForts(), []);
  await repo.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
