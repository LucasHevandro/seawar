import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { START_MODEL, START_WEAPON, isShipKey, isWeaponKey, normalizeWeapons, normalizeFleet, normalizeMissions, normalizeStock, normalizeUpgrades, MAPS, isMapKey, xpForLevel, MAX_PEARLS, normalizeSkills, normalizeModules, playerLevel } from '@seawar/shared';
import { UsernameTakenError, type Account, type Progress, type Repo } from './repo.ts';

// Migrações em ordem. Nunca edite uma já publicada: acrescente uma nova.
/** XP dos níveis 11 e 21: quem já tinha isso antes das provas ganha a prova (migração 8) */
const xp11 = xpForLevel(11), xp21 = xpForLevel(21);

const MIGRATIONS: string[] = [
  `CREATE TABLE accounts (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     username    TEXT NOT NULL UNIQUE COLLATE NOCASE,
     pass_hash   TEXT NOT NULL,
     created_at  INTEGER NOT NULL
   );
   CREATE TABLE progress (
     account_id  INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
     gold        INTEGER NOT NULL DEFAULT 0,
     kills       INTEGER NOT NULL DEFAULT 0,
     deaths      INTEGER NOT NULL DEFAULT 0,
     color       TEXT NOT NULL,
     ship_model  TEXT NOT NULL,
     updated_at  INTEGER NOT NULL
   );
   CREATE TABLE sessions (
     token_hash  TEXT PRIMARY KEY,
     account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     expires_at  INTEGER NOT NULL
   );
   CREATE INDEX sessions_account ON sessions(account_id);`,
  // 2: experiência (o nível é calculado a partir dela)
  `ALTER TABLE progress ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;`,
  // 3: loja — estoque (munição especial, consumíveis) e melhorias, em JSON
  `ALTER TABLE progress ADD COLUMN stock TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE progress ADD COLUMN upgrades TEXT NOT NULL DEFAULT '{}';`,
  // 4: navios comprados no estaleiro
  `ALTER TABLE progress ADD COLUMN fleet TEXT NOT NULL DEFAULT '[]';`,
  // 5: quadro de missões
  `ALTER TABLE progress ADD COLUMN missions TEXT NOT NULL DEFAULT '{}';`,
  // 6: abates de capitães (PvP)
  `ALTER TABLE progress ADD COLUMN pvp_kills INTEGER NOT NULL DEFAULT 0;`,
  // 7: armas compradas e equipada
  `ALTER TABLE progress ADD COLUMN weapons TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE progress ADD COLUMN weapon TEXT NOT NULL DEFAULT 'bronze';`,
  // 8: mar onde o capitão está; quem já passou dos níveis 10/20 ganha as provas de capitão
  `ALTER TABLE progress ADD COLUMN sea TEXT NOT NULL DEFAULT 'principal';
   UPDATE progress SET missions = json_set(CASE WHEN json_valid(missions) THEN missions ELSE '{}' END, '$.done',
       json_insert(json(coalesce(json_extract(CASE WHEN json_valid(missions) THEN missions ELSE '{}' END, '$.done'), '[]')), '$[#]', 'prova_travessia'))
     WHERE xp >= ${xp11};
   UPDATE progress SET missions = json_set(missions, '$.done', json_insert(json(json_extract(missions, '$.done')), '$[#]', 'prova_tormenta'))
     WHERE xp >= ${xp21};`,
  // 9: progressão profunda (pérolas, árvore de habilidades, módulos)
  `ALTER TABLE progress ADD COLUMN pearls INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE progress ADD COLUMN skills TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE progress ADD COLUMN modules TEXT NOT NULL DEFAULT '{}';`,
];

type Row = Record<string, unknown>;
const parseJson = (v: unknown): unknown => { try { return JSON.parse(String(v)); } catch { return {}; } };
const toAccount = (r: Row): Account => ({
  id: Number(r.id), username: String(r.username), passHash: String(r.pass_hash), createdAt: Number(r.created_at),
});

/** Frota e navio em uso: o navio em uso precisa estar na frota; se não, volta para a chalupa. */
function weaponsOf(rawList: unknown, rawWeapon: unknown) {
  const weapons = normalizeWeapons(parseJson(rawList));
  const weapon = isWeaponKey(rawWeapon) && weapons.includes(rawWeapon) ? rawWeapon : START_WEAPON;
  return { weapons, weapon };
}

function fleetOf(rawFleet: unknown, rawModel: unknown) {
  const fleet = normalizeFleet(parseJson(rawFleet));
  const shipModel = isShipKey(rawModel) && fleet.includes(rawModel) ? rawModel : START_MODEL;
  return { fleet, shipModel };
}

export class SqliteRepo implements Repo {
  private db: DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  private migrate() {
    this.db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
    const row = this.db.prepare('SELECT version FROM schema_version').get() as Row | undefined;
    let version = row ? Number(row.version) : 0;
    if (!row) this.db.prepare('INSERT INTO schema_version (version) VALUES (0)').run();
    while (version < MIGRATIONS.length) {
      this.db.exec('BEGIN');
      try {
        this.db.exec(MIGRATIONS[version]!);
        version++;
        this.db.prepare('UPDATE schema_version SET version = ?').run(version);
        this.db.exec('COMMIT');
      } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    }
  }

  async createAccount(username: string, passHash: string, p: Omit<Progress, 'accountId'>): Promise<Account> {
    const now = Date.now();
    this.db.exec('BEGIN');
    try {
      const res = this.db.prepare('INSERT INTO accounts (username, pass_hash, created_at) VALUES (?, ?, ?)').run(username, passHash, now);
      const id = Number(res.lastInsertRowid);
      this.db.prepare(`INSERT INTO progress (account_id, gold, kills, deaths, xp, pvp_kills, stock, upgrades, fleet, missions, color, ship_model, weapons, weapon, sea, pearls, skills, modules, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, p.gold, p.kills, p.deaths, p.xp, p.pvpKills, JSON.stringify(p.stock), JSON.stringify(p.upgrades), JSON.stringify(p.fleet), JSON.stringify(p.missions), p.color, p.shipModel, JSON.stringify(p.weapons), p.weapon, p.sea, p.pearls, JSON.stringify(p.skills), JSON.stringify(p.modules), now);
      this.db.exec('COMMIT');
      return { id, username, passHash, createdAt: now };
    } catch (e) {
      this.db.exec('ROLLBACK');
      if (String((e as Error).message).includes('UNIQUE')) throw new UsernameTakenError();
      throw e;
    }
  }

  async findAccountByUsername(username: string) {
    const r = this.db.prepare('SELECT * FROM accounts WHERE username = ?').get(username) as Row | undefined;
    return r ? toAccount(r) : null;
  }

  async getProgress(accountId: number): Promise<Progress | null> {
    const r = this.db.prepare('SELECT * FROM progress WHERE account_id = ?').get(accountId) as Row | undefined;
    if (!r) return null;
    const missions = normalizeMissions(parseJson(r.missions));
    return { accountId, gold: Number(r.gold), kills: Number(r.kills), deaths: Number(r.deaths), xp: Number(r.xp), pvpKills: Number(r.pvp_kills) || 0,
             stock: normalizeStock(parseJson(r.stock)), upgrades: normalizeUpgrades(parseJson(r.upgrades)),
             ...fleetOf(r.fleet, r.ship_model), ...weaponsOf(r.weapons, r.weapon), missions, color: String(r.color),
             sea: isMapKey(r.sea) && MAPS[r.sea].persistent ? r.sea : 'principal',
             pearls: Math.max(0, Math.min(MAX_PEARLS, Math.floor(Number(r.pearls) || 0))),
             skills: normalizeSkills(parseJson(r.skills), playerLevel(Number(r.xp), missions.done)),
             modules: normalizeModules(parseJson(r.modules)) };
  }

  async saveProgress(p: Progress) {
    this.db.prepare(`UPDATE progress SET gold = ?, kills = ?, deaths = ?, xp = ?, pvp_kills = ?, stock = ?, upgrades = ?, fleet = ?, missions = ?, color = ?, ship_model = ?, weapons = ?, weapon = ?, sea = ?, pearls = ?, skills = ?, modules = ?, updated_at = ?
                     WHERE account_id = ?`)
      .run(p.gold, p.kills, p.deaths, p.xp, p.pvpKills, JSON.stringify(p.stock), JSON.stringify(p.upgrades), JSON.stringify(p.fleet), JSON.stringify(p.missions), p.color, p.shipModel, JSON.stringify(p.weapons), p.weapon, p.sea, p.pearls, JSON.stringify(p.skills), JSON.stringify(p.modules), Date.now(), p.accountId);
  }

  async createSession(tokenHash: string, accountId: number, expiresAt: number) {
    this.db.prepare('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, accountId, expiresAt);
  }

  async findSession(tokenHash: string, now: number) {
    const r = this.db.prepare(`SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id
                               WHERE s.token_hash = ? AND s.expires_at > ?`).get(tokenHash, now) as Row | undefined;
    return r ? toAccount(r) : null;
  }

  async deleteSession(tokenHash: string) {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  async deleteExpiredSessions(now: number) {
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  }

  async close() { this.db.close(); }
}
