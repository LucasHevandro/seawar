import fs from 'node:fs';
import path from 'node:path';
import * as sqlite from 'node:sqlite';
import { CLAN, START_MODEL, isShipKey, normalizeFleet, normalizeMissions, normalizeStock, MAPS, isMapKey, isClanRank, isFortKey, MAX_PEARLS, normalizeSkills, normalizePresets, normalizeGear, newGear, normalizeCoins, normalizePieces, NO_COINS, NO_PIECES, normalizePerks, isClanBond, TAX, normalizeTowers, type ClanBond, normalizeAch, NO_ACH, normalizeWorkshop, newWorkshop, normalizeRep, normalizeCrew, normalizeDesigns, isDivisionKey, newStanding, type DivisionKey, type LeagueStanding, type StockKey } from '@seawar/shared';
import { ClanTakenError, UsernameTakenError, type Account, type ClanMemberRow, type ClanRelationRow, type ClanRow, type FortRow, type LeaguePrize, type LeagueRow, type MarketFilter, type MarketRow, type Progress, type ReportRow, type Repo, type Spot } from './repo.ts';

type Row = Record<string, unknown>;
/** Preço em ouro (escala antiga), cristais e moeda das armas que existiam até a versão 27, e o peso delas nas melhorias. */
const WEAPONS28: Record<string, { gold: number; crystals?: number; coin?: [string, number]; tier: number }> = {
  bronze: { gold: 0, tier: 1 }, longo: { gold: 1200, tier: 1.4 }, morteiro: { gold: 2800, tier: 1.8 },
  sentinela: { gold: 60000, crystals: 20, coin: ['ambar', 150], tier: 4 }, estandarte: { gold: 90000, crystals: 30, coin: ['ambar', 250], tier: 5 },
  cometa: { gold: 150000, crystals: 45, coin: ['estilha', 250], tier: 7 },
};
const UP28 = { gold: [400, 900, 1800, 3200, 5500, 8500], crystals: [1, 2, 3, 5, 7, 10] };
const AMMO28 = ['corrente', 'brasa', 'peconha', 'sangria', 'presa', 'geada', 'centelha', 'lastro'];
const SLOTS28: Record<string, number> = { sloop: 20, escuna: 30, bergantim: 55, fragata: 90, galeao: 130 };
/**
 * Migração 28: a economia sobe para a escala nova (ouro ×10, pérolas ×100, balas ×20). As armas antigas e as melhorias
 * delas voltam em ouro, cristais e moedas, e cada navio da frota ganha a bateria cheia de canhões de ferro.
 */
function canhoes28(db: sqlite.DatabaseSync) {
  const set = db.prepare('UPDATE progress SET gold = ?, pearls = ?, crystals = ?, stock = ?, gear = ?, coins = ? WHERE account_id = ?');
  const obj = (v: unknown) => { const o = parseJson(v); return (o && typeof o === 'object' && !Array.isArray(o) ? o : {}) as Record<string, any>; };
  for (const r of db.prepare('SELECT * FROM progress').all() as Row[]) {
    const stock = obj(r.stock), gear = obj(r.gear), coins = obj(r.coins);
    let gold = Number(r.gold) || 0, crystals = Number(r.crystals) || 0;
    const list = parseJson(r.weapons), owned = new Set(['bronze', ...(Array.isArray(list) ? list.map(String) : [])]);
    for (const k of owned) {
      const w = WEAPONS28[k];
      if (!w) continue;
      gold += w.gold; crystals += w.crystals ?? 0;
      if (w.coin) coins[w.coin[0]] = (Number(coins[w.coin[0]]) || 0) + w.coin[1];
      const lvl = Math.max(0, Math.min(6, Math.floor(Number(gear.wl?.[k]) || 0)));
      for (let i = 0; i < lvl; i++) { gold += Math.round(UP28.gold[i]! * w.tier / 10) * 10; crystals += UP28.crystals[i]!; }
    }
    for (const k of AMMO28) if (stock[k]) stock[k] = Math.floor(Number(stock[k]) * 20) || 0;
    const fleet = parseJson(r.fleet), ships = Object.keys(SLOTS28).filter((k) => k === 'sloop' || (Array.isArray(fleet) && fleet.includes(k)));
    gear.wl = {};
    gear.cn = { own: { ferro: Math.max(...ships.map((k) => SLOTS28[k]!)) }, fit: Object.fromEntries(ships.map((k) => [k, { ferro: SLOTS28[k] }])) };
    set.run(Math.round(gold * 10), Math.round((Number(r.pearls) || 0) * 100), crystals, JSON.stringify(stock), JSON.stringify(gear), JSON.stringify(coins), Number(r.account_id));
  }
  db.exec(`UPDATE clans SET gold = gold * 10, pearls = pearls * 100;
    UPDATE clan_members SET contrib_gold = contrib_gold * 10, contrib_pearls = contrib_pearls * 100;
    UPDATE league_rewards SET pearls = pearls * 100;
    UPDATE market SET price = price * 10;
    UPDATE market SET qty = qty * 20 WHERE item IN (${AMMO28.map((k) => `'${k}'`).join(', ')});
    ALTER TABLE progress DROP COLUMN weapons;
    ALTER TABLE progress DROP COLUMN weapon;`);
}

/** Missão pirata que fechava cada um dos 8 níveis da versão 26 e a experiência total com que cada um começava. */
const PIRATAS29 = ['farol', 'correntes', 'sargaco', 'tormenta', 'degelo', 'cinzas', 'miragens'].map((k) => `pirata_${k}`);
const META29 = [0, 3000, 13_000, 27_000, 57_000, 95_000, 140_000, 230_000, 380_000];
/** Curva dos 40 níveis como era nesta migração: não muda mais. */
const xp29 = (lvl: number) => { let t = 0; for (let n = 1; n < Math.min(40, lvl); n++) t += Math.round(5 * Math.pow(n, 2.45)) * 100; return t; };
/**
 * Migração 29: de 8 níveis para 40. O nível 1 continua 1 e os outros viram 10, 15, 20, 25, 30, 35 e 40, com os Testes de Ascensão até ali
 * vencidos. O que o capitão já tinha andado no nível vira a mesma fração do caminho até a porta do teste seguinte.
 */
function niveis29(db: sqlite.DatabaseSync) {
  const set = db.prepare('UPDATE progress SET xp = ?, missions = ? WHERE account_id = ?');
  for (const r of db.prepare('SELECT account_id, xp, missions FROM progress').all() as Row[]) {
    const raw = parseJson(r.missions), m = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
    const done = Array.isArray(m.done) ? m.done : [];
    let old = 1;
    while (old < 8 && done.includes(PIRATAS29[old - 1])) old++;
    const from = old === 1 ? 1 : old * 5, gate = old === 1 ? 5 : from + 5, a = META29[old - 1]!, b = META29[old]!;
    const part = Math.max(0, Math.min(1, ((Number(r.xp) || 0) - a) / (b - a)));
    set.run(xp29(from) + Math.floor(part * (xp29(gate) - xp29(from))), JSON.stringify({ ...m, done, tests: old === 1 ? 0 : old, prog: [] }), Number(r.account_id));
  }
  db.exec('UPDATE clans SET xp = xp * 100;'); // o clã recebe parte da experiência dos membros, que mudou de escala
}

/** Pontos máximos de cada habilidade antiga, e o talento que ocupou o lugar dela. */
const TALENTOS30: Record<string, [max: number, novo: string]> = {
  canhoneiro: [5, 'bateria'], olho_agudo: [3, 'mira'], polvora_fina: [3, 'critico'], recarga_rapida: [3, 'recarga'], arpoeiro: [3, 'monstros'],
  madeira_dura: [5, 'madeira'], couraca_viva: [3, 'encaixes'], manobra: [3, 'leme'], remendo: [3, 'carpintaria'], lastro: [3, 'costado'],
  mercador: [5, 'faro'], instinto: [3, 'lendas'], porao_fundo: [3, 'alcance'], pechincha: [3, 'estaleiro'], abordador: [3, 'vento'],
};
/** O que cada extensão antiga vira: pérolas (o bastante para peças novas parecidas) e os cristais pagos. */
const PECAS30: Record<string, [pearls: number, crystals: number]> = {
  vela_latina: [700, 0], vela_estai: [1260, 3], viga_carvalho: [500, 0], viga_ferro: [900, 3], escudo_proa: [650, 0], corrente_ancora: [650, 1], costado_liso: [700, 2], oficina_bordo: [450, 0],
};
const ENCAIXES30 = [150_000, 400_000, 1_000_000];
/**
 * Migração 30: a melhor folha de habilidades vira talentos (a habilidade cheia vale 10 dos 20 pontos), pontos que sobravam viram 300 pérolas cada,
 * e a forja devolve os cristais. As extensões antigas viram pérolas; os encaixes extras ficam, e o ouro pago por eles volta.
 */
function builds30(db: sqlite.DatabaseSync) {
  const set = db.prepare('UPDATE progress SET gold = gold + ?, pearls = pearls + ?, crystals = min(9999, crystals + ?), skills = ?, gear = ?, modules = ? WHERE account_id = ?');
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>, num = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  for (const r of db.prepare('SELECT account_id, xp, missions, skills, gear, modules FROM progress').all() as Row[]) {
    const sk = obj(parseJson(r.skills)), gear = obj(parseJson(r.gear)), mods = obj(parseJson(r.modules)), ext = obj(gear.ext), owned = obj(ext.owned);
    const spent = (o: Record<string, unknown>) => Object.entries(TALENTOS30).reduce((n, [k, [max]]) => n + num(o[k], max), 0);
    const best = [obj(sk.ranks), ...(Array.isArray(sk.sheets) ? sk.sheets.map(obj) : [])].reduce((a, b) => (spent(b) > spent(a) ? b : a)), ranks: Record<string, number> = {};
    for (const [k, [max, novo]] of Object.entries(TALENTOS30)) { const n = Math.round(10 * num(best[k], max) / max); if (n) ranks[novo] = n; }
    const tests = num(obj(parseJson(r.missions)).tests, 8), forged = num(gear.forged, 10);
    let level = 1;
    while (level < Math.min(40, tests * 5 + 4) && Number(r.xp) >= xp29(level + 1)) level++;
    if (tests >= 8 && Number(r.xp) >= xp29(40)) level = 40;
    let gold = 0, pearls = 300 * Math.max(0, level - 1 + 3 * Math.floor(level / 5) + forged - spent(best)), crystals = forged * (forged + 2); // 3 + 5 + 7…
    for (const [k, [p, c]] of Object.entries(PECAS30)) { const n = num(owned[k], 9); pearls += p * n; crystals += c * n; }
    const x = num(ext.x, 3);
    for (let i = 0; i < x; i++) gold += ENCAIXES30[i]!;
    const { forged: _f, ...rest } = gear, cn = obj(gear.cn), slots = Math.floor((ranks.bateria ?? 0) * 1.5), encaixes = Math.floor((ranks.encaixes ?? 0) * 0.75);
    if (Array.isArray(mods.pre)) mods.pre = mods.pre.map((p) => ({ ...obj(p), ext: {} }));
    set.run(gold, pearls, crystals, JSON.stringify({ ranks }), JSON.stringify({ ...rest, ...(gear.cn ? { cn: { ...cn, ...(slots ? { t: slots } : {}) } } : {}),
      ext: { ...(x ? { x } : {}), ...(encaixes ? { t: encaixes } : {}), owned: {}, fit: {} } }), JSON.stringify(mods), Number(r.account_id));
  }
}

/** Encaixe de cada gema (0 ataque, 1 defesa, 2 especial) e o tipo de cada um dos cinco encaixes do design. */
const GEMAS31: Record<string, number> = { rubi: 0, esmeralda: 0, topazio: 0, agua_marinha: 1, ametista: 1, granada: 2 };
const TIPOS31 = [0, 0, 1, 1, 2];
/**
 * Migração 31: os encaixes de gema ganham tipo e os do mascote saem. Cada design fica com as gemas mais fortes que cabem nos tipos;
 * as outras voltam para a bolsa. Cada peça da Fenda Vulcânica vira 5 cartas náuticas (6 peças abriam o mapa, agora são 30 cartas).
 */
function gemas31(db: sqlite.DatabaseSync) {
  const set = db.prepare('UPDATE progress SET workshop = ?, designs = ?, pieces = ? WHERE account_id = ?');
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>, num = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  for (const r of db.prepare('SELECT account_id, workshop, designs, pieces FROM progress').all() as Row[]) {
    const w = obj(parseJson(r.workshop)), d = obj(parseJson(r.designs)), pc = obj(parseJson(r.pieces)), bag = { ...obj(w.bag) };
    const read = (list: unknown) => (Array.isArray(list) ? list : []).filter((id): id is string => typeof id === 'string' && Object.hasOwn(GEMAS31, id.split(':')[0]!) && Number(id.split(':')[1]) >= 1);
    const back = (id: string) => { bag[id] = num(bag[id]) + 1; };
    const sort = (list: unknown) => {
      const out: (string | null)[] = TIPOS31.map(() => null);
      for (const id of read(list).sort((a, b) => Number(b.split(':')[1]) - Number(a.split(':')[1]))) {
        const i = TIPOS31.findIndex((t, j) => !out[j] && t === GEMAS31[id.split(':')[0]!]);
        if (i < 0) back(id); else out[i] = id;
      }
      return out;
    };
    const ship = sort(w.ship);
    read(w.pet).forEach(back);
    const { pet: _p, ...rest } = w, gems = Object.fromEntries(Object.entries(obj(d.gems)).map(([k, list]) => [k, sort(list)]));
    const { fenda, ...maps } = pc;
    set.run(JSON.stringify({ ...rest, ship, bag }), JSON.stringify({ ...d, ...(d.gems ? { gems } : {}) }),
      JSON.stringify({ ...maps, ...(num(fenda) ? { naufragios: num(pc.naufragios) + 5 * num(fenda) } : {}) }), Number(r.account_id));
  }
}

/** Migração 32: a liga vira mensal, com quatro divisões guardadas por capitão. A semana aberta da liga antiga é paga pela regra dela. */
function liga32(db: sqlite.DatabaseSync) {
  db.exec(`CREATE TABLE league_standing (
      account_id  INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      div         TEXT NOT NULL DEFAULT 'bronze',
      elite       INTEGER NOT NULL DEFAULT 0,
      buff_div    TEXT,
      buff_until  INTEGER NOT NULL DEFAULT 0
    );
    ALTER TABLE league_points ADD COLUMN days INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE league_points ADD COLUMN last_day TEXT NOT NULL DEFAULT '';
    ALTER TABLE league_rewards ADD COLUMN dobrao INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE league_rewards ADD COLUMN insignia INTEGER NOT NULL DEFAULT 0;
    UPDATE league_rewards SET insignia = ROUND(pearls * 0.03);
    ALTER TABLE clans ADD COLUMN dobrao INTEGER NOT NULL DEFAULT 0;`);
  const ins = db.prepare('INSERT INTO league_rewards (account_id, pearls, text, insignia) VALUES (?, ?, ?, ?)');
  const prize: [number, number][] = [[1500, 1800], [700, 1000], [300, 600], [100, 300], [10, 100]], podium = [1500, 1000, 500];
  for (const { season } of db.prepare('SELECT DISTINCT season FROM league_points WHERE season NOT IN (SELECT season FROM league_seasons)').all() as Row[]) {
    const s = String(season);
    (db.prepare('SELECT account_id, points FROM league_points WHERE season = ? AND points >= 10 ORDER BY points DESC, account_id').all(s) as Row[]).forEach((r, i) => {
      const pearls = prize.find(([min]) => Number(r.points) >= min)![1] + (podium[i] ?? 0);
      ins.run(Number(r.account_id), pearls, `Liga da semana de ${s.slice(8, 10)}/${s.slice(5, 7)}: ${i + 1}º lugar com ${r.points} pontos.`, Math.round(pearls * 0.03));
    });
  }
}

/** O que se pagava pelos sistemas retirados na versão 33 (ouro, ou cristais e pérolas onde diz). Não muda mais. */
const MELHORIAS33: Record<string, number[]> = {
  casco: [800, 1600, 3000, 5000, 8000], canhoes: [1000, 2000, 3600, 6000, 9500], velas: [700, 1400, 2600, 4500, 7000],
  mira: [1200, 2400, 4200, 6800, 10500], couraca: [1100, 2200, 4000, 6500, 10000],
};
const MODULOS33: Record<string, number> = {
  leme_bronze: 400, paiol_reforcado: 500, chapa_cobre: 500, luneta_fina: 400, polvora_negra: 400, lona_dupla: 400, bomba_porao: 300, cofre_falso: 500, canhao_mestre: 1200, casco_de_teca: 1200,
};
const ENCAIXES33 = [6000, 15_000];
const CONVES33 = {
  slotGold: [15000, 30000, 50000, 80000, 120000, 180000, 260000, 360000], slotCrystals: [0, 1, 2, 3, 5, 7, 9, 12],
  /** peça nova e, daí em diante, cada nível */
  pieceGold: [25000, 12000, 24000, 40000, 65000, 95000, 140000, 200000], pieceCrystals: [0, 1, 1, 2, 3, 4, 6, 8],
};
const OFICIAIS33: Record<string, number> = { artilheiro: 60000, navegador: 50000, contramestre: 70000, intendente: 90000 };
const MASCOTES33: Record<string, number> = { papagaio: 2000, macaco: 2500, gato: 2500, tartaruga: 3000 };
/** Pérolas por cristal guardado ou devolvido. */
const CRISTAL33 = 50;
/** Renda por hora (ouro, pérolas) dos fortes retirados na versão 34: a torre custava 25 e 5 vezes isso, e cada nível, o preço vezes o nível seguinte. Não muda mais. */
const FORTES34: Record<string, [number, number]> = {
  farol: [4000, 100],
  recife: [4000, 100],
  sentinela: [4000, 100],
  correntes: [7500, 200],
  coral: [7500, 200],
  tormenta: [12000, 300],
  rochedo: [12000, 300],
  cinzas: [18000, 400],
  basalto: [18000, 400],
  caldeira: [18000, 400],
  miragens: [28000, 600],
  oasis: [28000, 600],
  eclipse: [42000, 900],
  penumbra: [42000, 900],
};
/** Migração 34: os fortes viram uma ilha por mar, todas sem dono. O que cada clã gastou em torres volta ao cofre, com nota no diário. */
function ilhas34(db: sqlite.DatabaseSync, now = Date.now()) {
  const back = new Map<number, { gold: number; pearls: number }>();
  for (const r of db.prepare('SELECT key, clan_id, tower, tower_lvl FROM forts WHERE clan_id IS NOT NULL').all() as Row[]) {
    const f = Object.hasOwn(FORTES34, String(r.key)) ? FORTES34[String(r.key)]! : null, id = Number(r.clan_id);
    if (!f) continue;
    const b = back.get(id) ?? { gold: 0, pearls: 0 };
    back.set(id, b); 
    if (!r.tower) continue;
    const lvl = Math.max(1, Math.min(5, Math.floor(Number(r.tower_lvl) || 1)));
    for (let l = 1; l <= lvl; l++) { b.gold += f[0] * 25 * l; b.pearls += f[1] * 5 * l; } // construir e depois subir ao 2, 3…
  }
  const pay = db.prepare('UPDATE clans SET gold = max(gold, min(?, gold + ?)), pearls = max(pearls, min(?, pearls + ?)) WHERE id = ?'), log = db.prepare('INSERT INTO clan_log (clan_id, at, text) VALUES (?, ?, ?)');
  for (const [id, b] of back) {
    pay.run(CLAN.maxGold, b.gold, CLAN.maxPearls, b.pearls, id);
    log.run(id, now, `Os fortes viraram ilhas de clã, uma por mar e todas sem dono.${b.gold ? ` As torres antigas voltaram ao cofre: ${b.gold} de ouro e ${b.pearls} pérolas.` : ''}`);
  }
  db.exec(`DELETE FROM forts; ALTER TABLE forts DROP COLUMN tower; ALTER TABLE forts DROP COLUMN tower_lvl; ALTER TABLE forts ADD COLUMN towers TEXT NOT NULL DEFAULT '[]';`);
}

/**
 * Migração 33: saem as melhorias do navio, os módulos, os conveses, os oficiais e os cristais, e tudo o que se pagou volta em ouro e pérolas.
 * O mascote fica, só como companhia, e o preço dele também volta. As predefinições perdem módulos e peças de convés e ganham coluna própria.
 */
function limpeza33(db: sqlite.DatabaseSync, now = Date.now()) {
  const set = db.prepare('UPDATE progress SET gold = gold + ?, pearls = min(99999999, pearls + ?), workshop = ?, modules = ? WHERE account_id = ?');
  const tell = db.prepare('INSERT INTO league_rewards (account_id, pearls, text) VALUES (?, 0, ?)');
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>, num = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  const paid = (costs: number[], n: number) => costs.slice(0, n).reduce((a, b) => a + b, 0), list = (v: unknown) => (Array.isArray(v) ? v : []) as unknown[];
  for (const r of db.prepare('SELECT account_id, upgrades, modules, hires, workshop, crystals FROM progress').all() as Row[]) {
    const up = obj(parseJson(r.upgrades)), mods = obj(parseJson(r.modules)), owned = obj(mods.owned), hires = obj(parseJson(r.hires)), w = obj(parseJson(r.workshop));
    let gold = 0, pearls = 0, crystals = num(r.crystals, 9999);
    for (const [k, costs] of Object.entries(MELHORIAS33)) gold += paid(costs, num(up[k], 5));
    for (const [k, p] of Object.entries(MODULOS33)) pearls += p * num(owned[k], 99);
    pearls += paid(ENCAIXES33, num(mods.x, 2));
    for (const deck of Object.values(obj(w.slots))) for (const l of list(deck).slice(0, 3)) { const n = num(l, 8); gold += paid(CONVES33.slotGold, n); crystals += paid(CONVES33.slotCrystals, n); }
    for (const l of Object.values(obj(w.pieces))) { const n = num(l, 8); gold += paid(CONVES33.pieceGold, n); crystals += paid(CONVES33.pieceCrystals, n); }
    for (const [k, p] of Object.entries(OFICIAIS33)) gold += p * Math.max(0, Math.min(2, Math.ceil((num(hires[k], Number.MAX_SAFE_INTEGER) - now) / 7_200_000))); // contratos de 2 h ainda valendo
    for (const k of new Set(list(w.pets))) pearls += Object.hasOwn(MASCOTES33, String(k)) ? MASCOTES33[String(k)]! : 0;
    pearls += crystals * CRISTAL33;
    const { bag, ship, pets, on } = w, pre = Array.isArray(mods.pre) ? mods.pre.map((p) => { const { mod: _m, deck: _d, ...rest } = obj(p); return rest; }) : null;
    set.run(gold, pearls, JSON.stringify({ bag, ship, pets, on }), JSON.stringify(pre ? { pre, on: mods.on } : {}), Number(r.account_id));
    if (gold || pearls) tell.run(Number(r.account_id), `Reforma dos navios: melhorias, módulos, conveses, oficiais e cristais saíram do jogo, e o que você pagou voltou em moeda: ${gold} de ouro e ${pearls} pérolas. O mascote continua a bordo.`);
  }
  db.exec(`ALTER TABLE progress RENAME COLUMN modules TO presets;
    ALTER TABLE progress DROP COLUMN upgrades;
    ALTER TABLE progress DROP COLUMN hires;
    ALTER TABLE progress DROP COLUMN crystals;`);
}

// Migrações em ordem. Nunca edite uma já publicada: acrescente uma nova.
/** Curva de experiência de antes da versão 26 (60 níveis). Só para as migrações: não muda mais. */
const oldXp = (lvl: number) => Math.round(100 * Math.pow(lvl - 1, 1.5));
/** XP dos níveis 11 e 21: quem já tinha isso antes das provas ganha a prova (migração 8) */
const xp11 = oldXp(11), xp21 = oldXp(21);
/** XP do nível 31: quem já tinha isso antes da Prova das Cinzas ganha a prova (migração 13) */
const xp31 = oldXp(31);
/**
 * Migração 26: de 60 níveis para 8, um por mar. Cada linha é um nível novo: o nível antigo em que o mar dele abria,
 * a prova que ele pedia, a meta de experiência do nível anterior e o que se cumpre nele. Quem já tinha o mar aberto chega ao nível
 * com as missões dos anteriores cumpridas; a experiência vai para a escala nova mantendo o mesmo posto.
 */
const STAGES26: { from: number; prova?: string; goal: number; done: string[] }[] = [
  { from: 1, goal: 0, done: [] },
  { from: 10, prova: 'prova_travessia', goal: 3000, done: ['primeira_cacada', 'mar_aberto', 'fogo_horizonte', 'pirata_farol'] },
  { from: 15, goal: 13_000, done: ['cardume_correntes', 'guarda_recifes', 'muitas_cabecas', 'pirata_correntes'] },
  { from: 20, prova: 'prova_tormenta', goal: 27_000, done: ['redes_presas', 'casco_contra_casco', 'mar_de_algas', 'pirata_sargaco'] },
  { from: 25, goal: 57_000, done: ['rugido_trovao', 'fome_negra', 'derrubar_colossos', 'pirata_tormenta'] },
  { from: 30, prova: 'prova_cinzas', goal: 95_000, done: ['dentes_gelo', 'lanca_narval', 'aguas_degelo', 'pirata_degelo'] },
  { from: 40, prova: 'prova_miragens', goal: 140_000, done: ['serpes_cinza', 'coracao_vulcao', 'pele_obsidiana', 'pirata_cinzas'] },
  { from: 50, prova: 'prova_eclipse', goal: 230_000, done: ['luz_na_areia', 'carapaca_dourada', 'dissipar_espiritos', 'pirata_miragens'] },
];
function levels26(): string {
  const missions = "CASE WHEN json_valid(missions) THEN missions ELSE '{}' END", has = (k: string) => `instr(coalesce(json_extract(missions, '$.done'), '[]'), '"${k}"') > 0`;
  const out = [`UPDATE progress SET missions = json_set(${missions}, '$.done', json(coalesce(json_extract(${missions}, '$.done'), '[]')));`];
  let open = '1';
  for (const s of STAGES26.slice(1)) {
    // a trava antiga: sem a prova de um mar, os seguintes também não abriam
    open += ` AND xp >= ${oldXp(s.from)}${s.prova ? ` AND ${has(s.prova)}` : ''}`;
    const add = s.done.reduce((q, k) => `json_insert(${q}, '$[#]', '${k}')`, "json(json_extract(missions, '$.done'))");
    out.push(`UPDATE progress SET missions = json_set(missions, '$.done', ${add}) WHERE ${open};`);
  }
  // experiência: cada trecho entre dois mares vai para o trecho novo, na mesma proporção (1,2 cobre o arredondamento da curva antiga)
  const cases = STAGES26.map((s, i) => {
    const a = oldXp(s.from), next = STAGES26[i + 1], b = oldXp(next?.from ?? 60), to = next?.goal ?? 380_000;
    return [a, `WHEN xp >= ${a} THEN ${s.goal} + CAST(ceil((xp - ${a} + 1.2) * ${(to - s.goal) / (b - a)}) AS INTEGER)`] as const;
  }).reverse().map(([, sql]) => sql).join(' ');
  out.push(`UPDATE progress SET xp = CASE ${cases} ELSE xp END WHERE xp > 0;`);
  return out.join('\n');
}

const MIGRATIONS: (string | ((db: sqlite.DatabaseSync) => void))[] = [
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
  // 10: clãs, diário, diplomacia e fortes
  `CREATE TABLE clans (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
     tag         TEXT NOT NULL UNIQUE COLLATE NOCASE,
     color       TEXT NOT NULL,
     created_at  INTEGER NOT NULL,
     gold        INTEGER NOT NULL DEFAULT 0,
     pearls      INTEGER NOT NULL DEFAULT 0,
     motd        TEXT NOT NULL DEFAULT ''
   );
   CREATE TABLE clan_members (
     account_id  INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
     clan_id     INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
     rank        TEXT NOT NULL,
     joined_at   INTEGER NOT NULL
   );
   CREATE INDEX clan_members_clan ON clan_members(clan_id);
   CREATE TABLE clan_log (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     clan_id     INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
     at          INTEGER NOT NULL,
     text        TEXT NOT NULL
   );
   CREATE INDEX clan_log_clan ON clan_log(clan_id, id);
   CREATE TABLE clan_relations (
     a           INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
     b           INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
     kind        TEXT NOT NULL,
     since       INTEGER NOT NULL,
     PRIMARY KEY (a, b)
   );
   CREATE TABLE forts (
     key         TEXT PRIMARY KEY,
     clan_id     INTEGER REFERENCES clans(id) ON DELETE SET NULL,
     since       INTEGER NOT NULL,
     paid_at     INTEGER NOT NULL
   );`,
  // 11: liga semanal (pontos, temporadas fechadas e prêmios a entregar)
  `CREATE TABLE league_points (
     season      TEXT NOT NULL,
     account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     points      INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (season, account_id)
   );
   CREATE INDEX league_points_rank ON league_points(season, points DESC);
   CREATE TABLE league_seasons (
     season      TEXT PRIMARY KEY,
     closed_at   INTEGER NOT NULL
   );
   CREATE TABLE league_rewards (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     pearls      INTEGER NOT NULL,
     text        TEXT NOT NULL
   );`,
  // 12: equipamento (cristais, níveis das armas, extensões, pontos forjados)
  `ALTER TABLE progress ADD COLUMN crystals INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE progress ADD COLUMN gear TEXT NOT NULL DEFAULT '{}';`,
  // 13: mundo (moedas regionais, peças de mapa); quem já passou do nível 30 ganha a Prova das Cinzas
  `ALTER TABLE progress ADD COLUMN coins TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE progress ADD COLUMN pieces TEXT NOT NULL DEFAULT '{}';
   UPDATE progress SET missions = json_set(CASE WHEN json_valid(missions) THEN missions ELSE '{}' END, '$.done',
       json_insert(json(coalesce(json_extract(CASE WHEN json_valid(missions) THEN missions ELSE '{}' END, '$.done'), '[]')), '$[#]', 'prova_cinzas'))
     WHERE xp >= ${xp31};`,
  // 14: clãs a fundo (experiência e benefícios do clã, torre de cada forte)
  `ALTER TABLE clans ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE clans ADD COLUMN perks TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE forts ADD COLUMN tower TEXT;`,
  // 15: conquistas (contadores, feitas, título) e oficiais contratados
  `ALTER TABLE progress ADD COLUMN ach TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE progress ADD COLUMN hires TEXT NOT NULL DEFAULT '{}';`,
  // 16: oficina (conveses, gemas, mascotes)
  `ALTER TABLE progress ADD COLUMN workshop TEXT NOT NULL DEFAULT '{}';`,
  // 17: reputação com as facções elementais
  `ALTER TABLE progress ADD COLUMN rep TEXT NOT NULL DEFAULT '{}';`,
  // 18: mercado dos capitães
  `CREATE TABLE market (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     seller      INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     seller_name TEXT NOT NULL,
     item        TEXT NOT NULL,
     qty         INTEGER NOT NULL,
     price       INTEGER NOT NULL,
     created_at  INTEGER NOT NULL,
     state       TEXT NOT NULL DEFAULT 'open',
     buyer       INTEGER,
     done_at     INTEGER
   );
   CREATE INDEX market_open ON market(state, created_at);
   CREATE INDEX market_seller ON market(seller, state);`,
  // 19: troféus nas estantes, Liga de Capitães e designs
  `ALTER TABLE progress ADD COLUMN trophies TEXT NOT NULL DEFAULT '[]';
   ALTER TABLE progress ADD COLUMN crew TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE progress ADD COLUMN designs TEXT NOT NULL DEFAULT '{}';`,
  // 20: imposto do clã e nível das torres
  `ALTER TABLE clans ADD COLUMN tax INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE forts ADD COLUMN tower_lvl INTEGER NOT NULL DEFAULT 1;`,
  // 21: contribuição de cada membro ao cofre (depósitos e imposto)
  `ALTER TABLE clan_members ADD COLUMN contrib_gold INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE clan_members ADD COLUMN contrib_pearls INTEGER NOT NULL DEFAULT 0;`,
  // 22: Regata das Boias (melhor tempo de cada capitão na semana da liga)
  `CREATE TABLE regatta_times (
     season      TEXT NOT NULL,
     account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     best_ms     INTEGER NOT NULL,
     PRIMARY KEY (season, account_id)
   );
   CREATE INDEX regatta_rank ON regatta_times(season, best_ms);`,
  // 23: ponto do mar onde o capitão parou
  `ALTER TABLE progress ADD COLUMN spot TEXT NOT NULL DEFAULT 'null';`,
  // 24: recuperação de senha e moderação
  `ALTER TABLE accounts ADD COLUMN recovery_hash TEXT;
   ALTER TABLE accounts ADD COLUMN banned_until INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE accounts ADD COLUMN ban_reason TEXT NOT NULL DEFAULT '';
   ALTER TABLE accounts ADD COLUMN muted_until INTEGER NOT NULL DEFAULT 0;
   CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id);
   CREATE TABLE reports (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, reporter INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, reporter_name TEXT NOT NULL,
     target INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, target_name TEXT NOT NULL, reason TEXT NOT NULL, context TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX reports_open ON reports (done, id);
   CREATE TABLE mod_log (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, moderator TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL);`,
  // 25: histórico de compras
  `CREATE INDEX market_buyer ON market(buyer, done_at);`,
  // 26: 8 níveis, um por mar (missão pirata para subir)
  levels26(),
  // 27: troca de nome
  `ALTER TABLE accounts ADD COLUMN renamed_at INTEGER NOT NULL DEFAULT 0;`,
  // 28: canhões por peça e a escala nova da economia
  canhoes28,
  // 29: 40 níveis, com Testes de Ascensão
  niveis29,
  // 30: talentos e extensões do GDD no lugar da árvore de pontos e das peças antigas
  builds30,
  // 31: gemas por tipo de encaixe e a Fenda aberta com cartas náuticas
  gemas31,
  // 32: liga mensal com divisões e bônus do mês, e dobrões no cofre dos clãs
  liga32,
  limpeza33,
  // 34: uma ilha de clã por mar, com torres por posição, no lugar dos catorze fortes
  ilhas34,
];

/** Ponto salvo, ou null se faltar ou estiver estragado. */
function toSpot(v: unknown): Spot | null {
  const s = parseJson(v) as Partial<Spot> | null;
  if (!s || ![s.x, s.y, s.angle, s.hp, s.ward].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const part = (n: number) => Math.max(0, Math.min(1, n));
  return s.hp! > 0 ? { x: s.x!, y: s.y!, angle: s.angle!, hp: part(s.hp!), ward: part(s.ward!) } : null;
}
const parseJson = (v: unknown): unknown => { try { return JSON.parse(String(v)); } catch { return {}; } };
const toAccount = (r: Row): Account => ({
  id: Number(r.id), username: String(r.username), passHash: String(r.pass_hash), createdAt: Number(r.created_at), renamedAt: Number(r.renamed_at) || 0,
  recoveryHash: r.recovery_hash == null ? null : String(r.recovery_hash),
  bannedUntil: Number(r.banned_until) || 0, banReason: String(r.ban_reason ?? ''), mutedUntil: Number(r.muted_until) || 0,
});

/** Frota e navio em uso: o navio em uso precisa estar na frota; se não, volta para a chalupa. */
function fleetOf(rawFleet: unknown, rawModel: unknown) {
  const fleet = normalizeFleet(parseJson(rawFleet));
  const shipModel = isShipKey(rawModel) && fleet.includes(rawModel) ? rawModel : START_MODEL;
  return { fleet, shipModel };
}

export class SqliteRepo implements Repo {
  private db: sqlite.DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new sqlite.DatabaseSync(file);
    // NORMAL com WAL: não espera o disco a cada gravação (o mar pararia junto). Se o servidor cair, nada se perde;
    // só uma queda da máquina inteira pode levar os últimos segundos, e o banco continua íntegro
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
    this.migrate(file);
  }

  private migrate(file: string) {
    this.db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
    const row = this.db.prepare('SELECT version FROM schema_version').get() as Row | undefined;
    let version = row ? Number(row.version) : 0;
    if (!row) this.db.prepare('INSERT INTO schema_version (version) VALUES (0)').run();
    if (version > 0 && version < MIGRATIONS.length && file !== ':memory:') this.copyBefore(`${file}.antes-v${version}`);
    while (version < MIGRATIONS.length) {
      this.db.exec('BEGIN');
      try {
        const step = MIGRATIONS[version]!;
        if (typeof step === 'string') this.db.exec(step); else step(this.db);
        version++;
        this.db.prepare('UPDATE schema_version SET version = ?').run(version);
        this.db.exec('COMMIT');
      } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    }
  }

  /** Cópia do banco como estava antes de uma versão nova mexer nele: é a volta, se algo der errado. */
  private copyBefore(to: string) {
    if (fs.existsSync(to)) return;
    fs.rmSync(`${to}.parcial`, { force: true });
    this.db.prepare('VACUUM INTO ?').run(`${to}.parcial`);
    fs.renameSync(`${to}.parcial`, to);
  }

  async createAccount(username: string, passHash: string, p: Omit<Progress, 'accountId'>): Promise<Account> {
    const now = Date.now();
    this.db.exec('BEGIN');
    try {
      const res = this.db.prepare('INSERT INTO accounts (username, pass_hash, created_at) VALUES (?, ?, ?)').run(username, passHash, now);
      const id = Number(res.lastInsertRowid);
      this.db.prepare(`INSERT INTO progress (account_id, gold, kills, deaths, xp, pvp_kills, stock, fleet, missions, color, ship_model, sea, pearls, skills, presets, gear, coins, pieces, ach, workshop, rep, crew, designs, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, p.gold, p.kills, p.deaths, p.xp, p.pvpKills, JSON.stringify(p.stock), JSON.stringify(p.fleet), JSON.stringify(p.missions), p.color, p.shipModel, p.sea, p.pearls, JSON.stringify(p.skills), JSON.stringify(p.presets ?? {}), JSON.stringify(p.gear ?? newGear()), JSON.stringify(p.coins ?? NO_COINS), JSON.stringify(p.pieces ?? NO_PIECES), JSON.stringify(p.ach ?? NO_ACH), JSON.stringify(p.workshop ?? newWorkshop()), JSON.stringify(p.rep ?? {}), JSON.stringify(p.crew ?? {}), JSON.stringify(p.designs ?? { owned: [], on: null }), now);
      this.db.exec('COMMIT');
      return { id, username, passHash, createdAt: now, renamedAt: 0, recoveryHash: null, bannedUntil: 0, banReason: '', mutedUntil: 0 };
    } catch (e) {
      this.db.exec('ROLLBACK');
      if (String((e as Error).message).includes('UNIQUE')) throw new UsernameTakenError();
      throw e;
    }
  }

  async renameAccount(accountId: number, username: string, at: number) {
    try { this.db.prepare('UPDATE accounts SET username = ?, renamed_at = ? WHERE id = ?').run(username, at, accountId); } catch (e) {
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
    const gear = normalizeGear(parseJson(r.gear));
    return { accountId, gold: Number(r.gold), kills: Number(r.kills), deaths: Number(r.deaths), xp: Number(r.xp), pvpKills: Number(r.pvp_kills) || 0,
             stock: normalizeStock(parseJson(r.stock)),
             ...fleetOf(r.fleet, r.ship_model), missions, color: String(r.color),
             ...(isMapKey(r.sea) && MAPS[r.sea].persistent ? { sea: r.sea, spot: toSpot(r.spot) } : { sea: 'principal' as const, spot: null }),
             pearls: Math.max(0, Math.min(MAX_PEARLS, Math.floor(Number(r.pearls) || 0))),
             skills: normalizeSkills(parseJson(r.skills)),
             presets: normalizePresets(parseJson(r.presets)), gear,
             coins: normalizeCoins(parseJson(r.coins)), pieces: normalizePieces(parseJson(r.pieces)),
             ach: normalizeAch(parseJson(r.ach)),
             workshop: normalizeWorkshop(parseJson(r.workshop)), rep: normalizeRep(parseJson(r.rep)),
             crew: normalizeCrew(parseJson(r.crew)), designs: normalizeDesigns(parseJson(r.designs)) };
  }

  async saveProgress(p: Progress) { this.writeProgress(p); }
  /** Síncrono de propósito: dentro de uma transação, o erro precisa subir para desfazer tudo. */
  private writeProgress(p: Progress) {
    this.db.prepare(`UPDATE progress SET gold = ?, kills = ?, deaths = ?, xp = ?, pvp_kills = ?, stock = ?, fleet = ?, missions = ?, color = ?, ship_model = ?, sea = ?, spot = ?, pearls = ?, skills = ?, presets = ?, gear = ?, coins = ?, pieces = ?, ach = ?, workshop = ?, rep = ?, crew = ?, designs = ?, updated_at = ?
                     WHERE account_id = ?`)
      .run(p.gold, p.kills, p.deaths, p.xp, p.pvpKills, JSON.stringify(p.stock), JSON.stringify(p.fleet), JSON.stringify(p.missions), p.color, p.shipModel, p.sea, JSON.stringify(p.spot ?? null), p.pearls, JSON.stringify(p.skills), JSON.stringify(p.presets ?? {}), JSON.stringify(p.gear ?? newGear()), JSON.stringify(p.coins ?? NO_COINS), JSON.stringify(p.pieces ?? NO_PIECES), JSON.stringify(p.ach ?? NO_ACH), JSON.stringify(p.workshop ?? newWorkshop()), JSON.stringify(p.rep ?? {}), JSON.stringify(p.crew ?? {}), JSON.stringify(p.designs ?? { owned: [], on: null }), Date.now(), p.accountId);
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

  async deleteSessionsOf(accountId: number, except = '') {
    this.db.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash <> ?').run(accountId, except);
  }
  async setCredentials(accountId: number, c: { passHash?: string; recoveryHash?: string }) {
    this.db.prepare('UPDATE accounts SET pass_hash = COALESCE(?, pass_hash), recovery_hash = COALESCE(?, recovery_hash) WHERE id = ?').run(c.passHash ?? null, c.recoveryHash ?? null, accountId);
  }

  // ---------- moderação ----------
  async setBan(accountId: number, until: number, reason: string) {
    this.db.prepare('UPDATE accounts SET banned_until = ?, ban_reason = ? WHERE id = ?').run(until, reason, accountId);
  }
  async setMute(accountId: number, until: number) {
    this.db.prepare('UPDATE accounts SET muted_until = ? WHERE id = ?').run(until, accountId);
  }
  async addReport(r: Parameters<Repo['addReport']>[0]) {
    this.db.prepare('INSERT INTO reports (at, reporter, reporter_name, target, target_name, reason, context) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(r.at, r.reporter, r.reporterName, r.target, r.targetName, r.reason, r.context);
  }
  async openReports(limit: number): Promise<ReportRow[]> {
    return (this.db.prepare('SELECT * FROM reports WHERE done = 0 ORDER BY id LIMIT ?').all(limit) as Row[]).map((r) => ({ id: Number(r.id), at: Number(r.at),
      reporterName: String(r.reporter_name), target: Number(r.target), targetName: String(r.target_name), reason: String(r.reason), context: String(r.context) }));
  }
  async closeReports(target: number) {
    return Number(this.db.prepare('UPDATE reports SET done = 1 WHERE target = ? AND done = 0').run(target).changes);
  }
  async addModLog(at: number, moderator: string, action: string, target: string, detail: string) {
    this.db.prepare('INSERT INTO mod_log (at, moderator, action, target, detail) VALUES (?, ?, ?, ?, ?)').run(at, moderator, action, target, detail);
  }

  async backup(file: string) {
    // a cópia aos poucos não segura o jogo; Node antigo não a tem
    if (typeof sqlite.backup === 'function') await sqlite.backup(this.db, file);
    else this.db.prepare('VACUUM INTO ?').run(file);
  }

  // ---------- clãs ----------
  async listClans(): Promise<ClanRow[]> {
    return (this.db.prepare('SELECT * FROM clans ORDER BY id').all() as Row[]).map((r) => ({
      id: Number(r.id), name: String(r.name), tag: String(r.tag), color: String(r.color), createdAt: Number(r.created_at),
      gold: Math.max(0, Number(r.gold) || 0), pearls: Math.max(0, Number(r.pearls) || 0), motd: String(r.motd ?? ''),
      xp: Math.max(0, Math.floor(Number(r.xp) || 0)), perks: normalizePerks(parseJson(r.perks)),
      tax: Math.max(0, Math.min(TAX.max, Math.floor(Number(r.tax) || 0))), dobrao: Math.max(0, Number(r.dobrao) || 0) }));
  }
  async listClanMembers(): Promise<ClanMemberRow[]> {
    return (this.db.prepare(`SELECT m.*, a.username FROM clan_members m JOIN accounts a ON a.id = m.account_id ORDER BY m.joined_at`).all() as Row[])
      .map((r) => ({ accountId: Number(r.account_id), clanId: Number(r.clan_id), rank: isClanRank(r.rank) ? r.rank : 'membro', joinedAt: Number(r.joined_at), name: String(r.username),
        contribGold: Number(r.contrib_gold) || 0, contribPearls: Number(r.contrib_pearls) || 0 }));
  }
  async listClanRelations(): Promise<ClanRelationRow[]> {
    return (this.db.prepare('SELECT * FROM clan_relations').all() as Row[])
      .filter((r) => isClanBond(r.kind))
      .map((r) => ({ a: Number(r.a), b: Number(r.b), kind: r.kind as ClanBond, since: Number(r.since) }));
  }
  async listForts(): Promise<FortRow[]> {
    return (this.db.prepare('SELECT * FROM forts').all() as Row[]).filter((r) => isFortKey(r.key))
      .map((r) => ({ key: r.key as FortRow['key'], clanId: r.clan_id == null ? null : Number(r.clan_id), since: Number(r.since), paidAt: Number(r.paid_at), towers: normalizeTowers(parseJson(r.towers)) }));
  }
  async clanLog(clanId: number, limit: number) {
    return (this.db.prepare('SELECT at, text FROM clan_log WHERE clan_id = ? ORDER BY id DESC LIMIT ?').all(clanId, limit) as Row[])
      .map((r) => ({ at: Number(r.at), text: String(r.text) }));
  }
  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try { const v = fn(); this.db.exec('COMMIT'); return v; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  async createClan(c: Omit<ClanRow, 'id'>, founder: Progress) {
    try {
      return this.tx(() => {
        const res = this.db.prepare('INSERT INTO clans (name, tag, color, created_at, gold, pearls, motd, xp, perks, tax, dobrao) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(c.name, c.tag, c.color, c.createdAt, c.gold, c.pearls, c.motd, c.xp, JSON.stringify(c.perks), c.tax, c.dobrao);
        const id = Number(res.lastInsertRowid);
        this.db.prepare('INSERT OR REPLACE INTO clan_members (account_id, clan_id, rank, joined_at) VALUES (?, ?, ?, ?)').run(founder.accountId, id, 'lider', c.createdAt);
        this.writeProgress(founder);
        return id;
      });
    } catch (e) {
      if (String((e as Error).message).includes('UNIQUE')) throw new ClanTakenError();
      throw e;
    }
  }
  async saveClan(c: ClanRow, progress?: Progress) {
    this.tx(() => {
      this.db.prepare('UPDATE clans SET gold = ?, pearls = ?, motd = ?, xp = ?, perks = ?, tax = ?, dobrao = ? WHERE id = ?').run(c.gold, c.pearls, c.motd, c.xp, JSON.stringify(c.perks), c.tax, c.dobrao, c.id);
      if (progress) this.writeProgress(progress);
    });
  }
  async deleteClan(id: number) {
    this.tx(() => {
      this.db.prepare('UPDATE forts SET clan_id = NULL WHERE clan_id = ?').run(id);
      this.db.prepare('DELETE FROM clans WHERE id = ?').run(id);
    });
  }
  async setClanMember(accountId: number, clanId: number, rank: ClanMemberRow['rank'], joinedAt: number) {
    // trocar de cargo mantém a contribuição; entrar em outro clã zera
    this.db.prepare(`INSERT INTO clan_members (account_id, clan_id, rank, joined_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET
        contrib_gold = CASE WHEN clan_members.clan_id = excluded.clan_id THEN clan_members.contrib_gold ELSE 0 END,
        contrib_pearls = CASE WHEN clan_members.clan_id = excluded.clan_id THEN clan_members.contrib_pearls ELSE 0 END,
        clan_id = excluded.clan_id, rank = excluded.rank, joined_at = excluded.joined_at`).run(accountId, clanId, rank, joinedAt);
  }
  async addClanContrib(accountId: number, gold: number, pearls: number) {
    this.db.prepare('UPDATE clan_members SET contrib_gold = contrib_gold + ?, contrib_pearls = contrib_pearls + ? WHERE account_id = ?').run(Math.floor(gold), Math.floor(pearls), accountId);
  }
  async removeClanMember(accountId: number) {
    this.db.prepare('DELETE FROM clan_members WHERE account_id = ?').run(accountId);
  }
  async setClanRelation(a: number, b: number, kind: ClanBond | null, since: number) {
    const [x, y] = a < b ? [a, b] : [b, a];
    if (kind) this.db.prepare('INSERT OR REPLACE INTO clan_relations (a, b, kind, since) VALUES (?, ?, ?, ?)').run(x, y, kind, since);
    else this.db.prepare('DELETE FROM clan_relations WHERE a = ? AND b = ?').run(x, y);
  }
  async addClanLog(clanId: number, at: number, text: string, keep: number) {
    this.db.prepare('INSERT INTO clan_log (clan_id, at, text) VALUES (?, ?, ?)').run(clanId, at, text);
    this.db.prepare('DELETE FROM clan_log WHERE clan_id = ? AND id NOT IN (SELECT id FROM clan_log WHERE clan_id = ? ORDER BY id DESC LIMIT ?)').run(clanId, clanId, keep);
  }
  async setFort(f: FortRow) {
    this.db.prepare('INSERT OR REPLACE INTO forts (key, clan_id, since, paid_at, towers) VALUES (?, ?, ?, ?, ?)').run(f.key, f.clanId, f.since, f.paidAt, JSON.stringify(f.towers));
  }

  // ---------- liga ----------
  async addLeaguePoints(season: string, accountId: number, points: number, day: string) {
    const n = Math.max(0, Math.floor(points));
    return this.tx(() => {
      this.db.prepare(`INSERT INTO league_standing (account_id, elite) VALUES (?, ?) ON CONFLICT (account_id) DO UPDATE SET elite = elite + excluded.elite`).run(accountId, n);
      const r = this.db.prepare(`INSERT INTO league_points (season, account_id, points, days, last_day) VALUES (?, ?, ?, 1, ?)
        ON CONFLICT (season, account_id) DO UPDATE SET points = points + excluded.points, days = days + (last_day <> excluded.last_day), last_day = excluded.last_day RETURNING points`).get(season, accountId, n, day) as Row;
      return Number(r.points);
    });
  }
  async leagueStanding(accountId: number): Promise<LeagueStanding> {
    const r = this.db.prepare('SELECT * FROM league_standing WHERE account_id = ?').get(accountId) as Row | undefined;
    if (!r) return newStanding();
    return { div: isDivisionKey(r.div) ? r.div : 'bronze', elite: Math.max(0, Number(r.elite) || 0), ...(isDivisionKey(r.buff_div) ? { buff: { div: r.buff_div, until: Number(r.buff_until) || 0 } } : {}) };
  }
  async leagueMine(season: string, accountId: number) {
    const r = this.db.prepare('SELECT points, days FROM league_points WHERE season = ? AND account_id = ?').get(season, accountId) as Row | undefined;
    return { points: Number(r?.points ?? 0), days: Number(r?.days ?? 0) };
  }
  async leagueTable(season: string, limit = 1_000_000, div?: DivisionKey): Promise<LeagueRow[]> {
    return (this.db.prepare(`SELECT l.account_id, l.points, l.days, a.username, COALESCE(s.div, 'bronze') AS div
      FROM league_points l JOIN accounts a ON a.id = l.account_id LEFT JOIN league_standing s ON s.account_id = l.account_id
      WHERE l.season = ? AND l.points > 0 AND (? IS NULL OR COALESCE(s.div, 'bronze') = ?) ORDER BY l.points DESC, l.account_id ASC LIMIT ?`).all(season, div ?? null, div ?? null, limit) as Row[])
      .map((r) => ({ accountId: Number(r.account_id), name: String(r.username), points: Number(r.points), days: Number(r.days), div: isDivisionKey(r.div) ? r.div : 'bronze' }));
  }
  async leagueActive(season: string, div: DivisionKey, min: number) {
    const r = this.db.prepare(`SELECT COUNT(*) AS n FROM league_points l LEFT JOIN league_standing s ON s.account_id = l.account_id
      WHERE l.season = ? AND l.points >= ? AND COALESCE(s.div, 'bronze') = ?`).get(season, min, div) as Row;
    return Number(r.n);
  }
  async leagueRank(season: string, accountId: number) {
    const me = this.db.prepare('SELECT points FROM league_points WHERE season = ? AND account_id = ?').get(season, accountId) as Row | undefined;
    if (!me || Number(me.points) <= 0) return null;
    const { div } = await this.leagueStanding(accountId);
    const r = this.db.prepare(`SELECT COUNT(*) AS n FROM league_points l LEFT JOIN league_standing s ON s.account_id = l.account_id
      WHERE l.season = ? AND COALESCE(s.div, 'bronze') = ? AND (l.points > ? OR (l.points = ? AND l.account_id < ?))`)
      .get(season, div, Number(me.points), Number(me.points), accountId) as Row;
    return Number(r.n) + 1;
  }
  async openSeasons() {
    const open = (table: string, len: number) => (this.db.prepare(`SELECT DISTINCT season FROM ${table} WHERE length(season) = ${len} AND season NOT IN (SELECT season FROM league_seasons) ORDER BY season`).all() as Row[])
      .map((r) => String(r.season));
    return { months: open('league_points', 7), weeks: open('regatta_times', 10) }; // semanas da liga antiga ficam de fora: já foram pagas
  }
  async closeSeason(season: string, rewards: (LeaguePrize & { accountId: number })[], at: number, moves: { accountId: number; div: DivisionKey; buff?: LeagueStanding['buff'] }[] = []) {
    return this.tx(() => {
      if (this.db.prepare('SELECT 1 FROM league_seasons WHERE season = ?').get(season)) return false;
      this.db.prepare('INSERT INTO league_seasons (season, closed_at) VALUES (?, ?)').run(season, at);
      const ins = this.db.prepare('INSERT INTO league_rewards (account_id, pearls, dobrao, insignia, text) VALUES (?, ?, ?, ?, ?)');
      for (const r of rewards) ins.run(r.accountId, r.pearls, r.dobrao, r.insignia, r.text);
      const mv = this.db.prepare(`INSERT INTO league_standing (account_id, div, buff_div, buff_until) VALUES (?, ?, ?, ?)
        ON CONFLICT (account_id) DO UPDATE SET div = excluded.div, buff_div = excluded.buff_div, buff_until = excluded.buff_until`);
      for (const m of moves) mv.run(m.accountId, m.div, m.buff?.div ?? null, m.buff?.until ?? 0);
      return true;
    });
  }
  async takeLeagueRewards(accountId: number, credit?: (list: LeaguePrize[]) => Progress) {
    return this.tx(() => {
      const rows = (this.db.prepare('SELECT pearls, dobrao, insignia, text FROM league_rewards WHERE account_id = ? ORDER BY id').all(accountId) as Row[])
        .map((r) => ({ pearls: Number(r.pearls), dobrao: Number(r.dobrao), insignia: Number(r.insignia), text: String(r.text) }));
      this.db.prepare('DELETE FROM league_rewards WHERE account_id = ?').run(accountId);
      if (rows.length && credit) this.writeProgress(credit(rows));
      return rows;
    });
  }

  // ---------- regata ----------
  async regattaRecord(season: string, accountId: number, ms: number) {
    return this.tx(() => {
      const cur = this.db.prepare('SELECT best_ms FROM regatta_times WHERE season = ? AND account_id = ?').get(season, accountId) as Row | undefined;
      const before = cur ? Number(cur.best_ms) : null;
      if (before != null && before <= ms) return { best: before, improved: false };
      this.db.prepare('INSERT INTO regatta_times (season, account_id, best_ms) VALUES (?, ?, ?) ON CONFLICT(season, account_id) DO UPDATE SET best_ms = excluded.best_ms').run(season, accountId, Math.round(ms));
      return { best: Math.round(ms), improved: true };
    });
  }
  async regattaTable(season: string, limit = 1_000_000) {
    return (this.db.prepare(`SELECT r.account_id, r.best_ms, a.username FROM regatta_times r JOIN accounts a ON a.id = r.account_id
      WHERE r.season = ? ORDER BY r.best_ms ASC, r.account_id ASC LIMIT ?`).all(season, limit) as Row[])
      .map((r) => ({ accountId: Number(r.account_id), name: String(r.username), ms: Number(r.best_ms) }));
  }
  async regattaMine(season: string, accountId: number) {
    const me = this.db.prepare('SELECT best_ms FROM regatta_times WHERE season = ? AND account_id = ?').get(season, accountId) as Row | undefined;
    if (!me) return { best: null, rank: null };
    const ms = Number(me.best_ms);
    const r = this.db.prepare('SELECT COUNT(*) AS n FROM regatta_times WHERE season = ? AND (best_ms < ? OR (best_ms = ? AND account_id < ?))').get(season, ms, ms, accountId) as Row;
    return { best: ms, rank: Number(r.n) + 1 };
  }

  // ---------- mercado ----------
  private marketRow(r: Row): MarketRow {
    return { id: Number(r.id), seller: Number(r.seller), sellerName: String(r.seller_name), item: r.item as StockKey, qty: Number(r.qty), price: Number(r.price),
      createdAt: Number(r.created_at), state: r.state as MarketRow['state'], buyer: r.buyer == null ? null : Number(r.buyer) };
  }
  async marketOpen(f: MarketFilter) {
    const where = ["state = 'open'"], args: (string | number)[] = [];
    if (f.item) { where.push('item = ?'); args.push(f.item); }
    if (f.text) {
      where.push(`(${f.text.items.length ? `item IN (${f.text.items.map(() => '?').join(', ')}) OR ` : ''}seller_name LIKE ? ESCAPE '\\')`);
      args.push(...f.text.items, `%${f.text.seller.replace(/[\\%_]/g, '\\$&')}%`);
    }
    const cond = where.join(' AND '), order = f.sort === 'preco' ? 'price, id' : f.sort === 'unidade' ? 'CAST(price AS REAL) / qty, id' : 'created_at DESC, id DESC';
    return {
      rows: (this.db.prepare(`SELECT * FROM market WHERE ${cond} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, f.limit, f.offset ?? 0) as Row[]).map((r) => this.marketRow(r)),
      total: Number((this.db.prepare(`SELECT COUNT(*) AS n FROM market WHERE ${cond}`).get(...args) as Row).n),
    };
  }
  async marketGet(id: number) {
    const r = this.db.prepare('SELECT * FROM market WHERE id = ?').get(id) as Row | undefined;
    return r ? this.marketRow(r) : null;
  }
  async marketTrades(accountId: number, limit: number) {
    return (this.db.prepare(`SELECT m.*, a.username AS buyer_name FROM market m LEFT JOIN accounts a ON a.id = m.buyer
      WHERE m.buyer IS NOT NULL AND (m.seller = ? OR m.buyer = ?) ORDER BY m.done_at DESC, m.id DESC LIMIT ?`).all(accountId, accountId, limit) as Row[]).map((r) => {
      const sold = Number(r.seller) === accountId;
      return { at: Number(r.done_at), item: r.item as StockKey, qty: Number(r.qty), price: Number(r.price), sold, other: String((sold ? r.buyer_name : r.seller_name) ?? '?') };
    });
  }
  async marketCount(seller: number) {
    return Number((this.db.prepare("SELECT COUNT(*) AS n FROM market WHERE seller = ? AND state = 'open'").get(seller) as Row).n);
  }
  async marketAdd(row: Omit<MarketRow, 'id' | 'state' | 'buyer'>, seller: Progress) {
    return this.tx(() => {
      const res = this.db.prepare('INSERT INTO market (seller, seller_name, item, qty, price, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(row.seller, row.sellerName, row.item, row.qty, row.price, row.createdAt);
      this.writeProgress(seller);
      return Number(res.lastInsertRowid);
    });
  }
  async marketBuy(id: number, buyer: Progress, at: number) {
    return this.tx(() => {
      const r = this.db.prepare("SELECT * FROM market WHERE id = ? AND state = 'open'").get(id) as Row | undefined;
      if (!r) return null;
      this.db.prepare("UPDATE market SET state = 'sold', buyer = ?, done_at = ? WHERE id = ?").run(buyer.accountId, at, id);
      this.writeProgress(buyer);
      return this.marketRow(r);
    });
  }
  async marketCancel(id: number, seller: number) {
    return this.db.prepare("UPDATE market SET state = 'back' WHERE id = ? AND seller = ? AND state = 'open'").run(id, seller).changes > 0;
  }
  async marketExpire(before: number) {
    return this.tx(() => {
      const rows = this.db.prepare("SELECT DISTINCT seller FROM market WHERE state = 'open' AND created_at < ?").all(before) as Row[];
      this.db.prepare("UPDATE market SET state = 'back' WHERE state = 'open' AND created_at < ?").run(before);
      return rows.map((r) => Number(r.seller));
    });
  }
  async marketPending(seller: number) {
    return (this.db.prepare("SELECT * FROM market WHERE seller = ? AND state IN ('sold', 'back') ORDER BY id").all(seller) as Row[]).map((r) => this.marketRow(r));
  }
  async marketCollect(seller: number, ids: number[], progress: Progress) {
    try {
      return this.tx(() => {
      const up = this.db.prepare("UPDATE market SET state = 'done' WHERE id = ? AND seller = ? AND state IN ('sold', 'back')");
      for (const id of ids) if (up.run(id, seller).changes === 0) throw new Error('market_changed');
      this.writeProgress(progress);
      return true;
      });
    } catch (e) { if ((e as Error).message === 'market_changed') return false; throw e; }
  }

  async close() { this.db.close(); }
}
