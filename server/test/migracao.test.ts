// Migrações 26, 28 e 29: contas dos 60 níveis antigos passam pelos 8 e chegam aos 40, e a economia sobe de escala, sem perder nada.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { playerLevel, xpAt } from '@seawar/shared';
import { SqliteRepo } from '../src/db/sqlite.ts';

const oldXp = (lvl: number) => Math.round(100 * Math.pow(lvl - 1, 1.5));
const P = ['prova_travessia', 'prova_tormenta', 'prova_cinzas', 'prova_miragens', 'prova_eclipse'];

test('conta antiga chega ao nível convertido, com os testes vencidos, o mesmo ouro, navios e itens', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seawar-mig-')), file = path.join(dir, 'velho.db');
  // [nível antigo pela experiência, provas recebidas, nível nos 8 de antes, posto de antes]
  const cases: [number, number, number, number][] = ([
    [1, 0, 1, 1], [5, 0, 1, 5], [9, 0, 1, 9], [10, 0, 1, 10], [14, 0, 1, 10], [10, 1, 2, 10], [14, 1, 2, 14], [15, 1, 3, 15], [19, 1, 3, 19], [22, 1, 3, 20],
    [20, 2, 4, 20], [24, 2, 4, 24], [27, 2, 5, 27], [33, 2, 5, 30], [30, 3, 6, 30], [39, 3, 6, 39], [45, 3, 6, 40], [40, 4, 7, 40], [49, 4, 7, 49], [50, 5, 8, 50], [57, 5, 8, 57], [60, 5, 8, 60], [80, 5, 8, 60],
  ] as [number, number, number, number][]);
  const first = new SqliteRepo(file), ids: number[] = [];
  const base = { gold: 1234, kills: 7, deaths: 3, xp: 0, pvpKills: 2, color: '#fff', shipModel: 'galeao' as const, fleet: ['sloop' as const, 'galeao' as const] };
  const { START_STOCK, NO_UPGRADES } = await import('@seawar/shared');
  for (let i = 0; i < cases.length; i++) {
    const a = await first.createAccount(`Velho${i}`, 'x', { ...base, stock: { ...START_STOCK, kit: 42 }, upgrades: { ...NO_UPGRADES, casco: 3 }, missions: { active: {}, done: [] }, sea: 'principal', pearls: 55, skills: { ranks: {}, respecs: 0 }, modules: { owned: {}, fitted: {} }, crystals: 9 } as never);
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
    assert.deepEqual([p.gold, p.pearls, p.crystals, p.stock.kit, p.upgrades.casco, p.shipModel, p.pvpKills], [(1234 + 150_000 + 400 + 900) * 10, 5500, 9 + 45 + 1 + 2, 42, 3, 'galeao', 2]);
    assert.deepEqual([p.coins!.estilha, p.stock.brasa, p.gear!.forged, p.gear!.wl], [260, 600, 1, {}]);
    assert.deepEqual(p.gear!.cn, { own: { ferro: 130 }, fit: { sloop: { ferro: 20 }, galeao: { ferro: 130 } } });
    if (mid > 1) assert.equal(p.missions.active.mar_aberto, undefined, 'já cumprida: sai das ativas');
  }
  await repo.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
