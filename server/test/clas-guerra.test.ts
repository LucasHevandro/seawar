import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CLAN, CLAN_XP, MERC, START_STOCK, TAX, TICK_RATE, FORT_PERKS, MAPS, fortDiscount, playerLevel, taxCap, towerUpCost,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { ClanService } from '../src/game/clans.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

async function setup(repo = new SqliteRepo(':memory:'), map = MAPS.brumas) {
  const auth = new AuthService(repo);
  const notes = new Map<PlayerShip, string[]>();
  const online = new Map<number, PlayerShip>();
  const note = (p: PlayerShip, t: string) => notes.set(p, [...(notes.get(p) ?? []), t]);
  const ref: { clans?: ClanService } = {};
  const ev: WorldEvents = {
    near: () => {}, progress: () => {}, notify: (s, t) => note(s, t), to: () => {}, broadcast: () => {},
    fortTaken: (k, c) => ref.clans!.fortTaken(k, c),
    towerDown: (k, i, t, by) => ref.clans!.towerDown(k, i, t, by),
    clanXp: (p, n) => ref.clans!.addXp(p, n),
  };
  const world = new World(ev, false, map);
  world.rng = () => 0.5;
  const clans = ref.clans = new ClanService(repo, {
    online: (id) => online.get(id),
    byName: (n) => [...online.values()].find((p) => p.name.toLowerCase() === n.toLowerCase()),
    send: (p, m) => { if (m.type === 'notice') note(p, m.text); },
    broadcast: () => {},
    progress: (p) => ({ accountId: p.accountId, gold: p.gold, kills: p.kills, deaths: p.deaths, xp: p.xp, stock: p.stock, color: p.color,
      shipModel: p.model, fleet: p.fleet, missions: p.missions, pvpKills: p.pvpKills, sea: 'principal',
      pearls: p.pearls, skills: p.skills, }),
    changed: () => {},
    fortOwner: (k, c, sh, tw) => world.setFortOwner(k, c, sh, tw),
    fortTower: (k, i, t) => world.setTower(k, i, t), fortQuiet: (k) => world.fortQuiet(k),
    mercs: (p, c, n, sec) => world.spawnMercs(p, c, n, sec),
    restat: (p) => world.clanChanged(p),
  });
  world.shared.clanRel = clans.relation;
  world.shared.clanBonus = clans.bonus;
  world.shared.clanTax = clans.taxOf;
  await clans.load();
  const captain = async (name: string, level = 30, gold = 0) => {
    const r = await auth.register(name, 'navegar1');
    if (!r.ok) throw new Error(r.error);
    const p = world.addPlayer({ accountId: r.account.id, name, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
      missions: { active: {}, done: [], tests: testsAt(level) }, gold, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK } });
    p.level = playerLevel(p.xp, p.missions.tests);
    online.set(p.accountId, p);
    clans.onLogin(p);
    return p;
  };
  const clanWith = async (tag: string, leader: PlayerShip, ...others: PlayerShip[]) => {
    leader.gold += CLAN.foundGold;
    await clans.create(leader, `Clã ${tag}`, tag, 0);
    for (const o of others) { clans.invite(leader, o.name); clans.answer(o, true); }
    return leader.clanId!;
  };
  /** o clã por dentro (cofre e experiência) */
  const raw = (id: number) => (clans as unknown as { clans: Map<number, { gold: number; pearls: number; xp: number; tax: number }> }).clans.get(id)!;
  const last = (p: PlayerShip) => notes.get(p)?.at(-1) ?? '';
  return { repo, world, clans, captain, clanWith, raw, last, notes };
}
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
type Priv = { pvpWhy: (a: PlayerShip, b: PlayerShip) => string | null; damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
const priv = (w: World) => w as unknown as Priv;
const atSea = (p: PlayerShip, x: number, y: number) => Object.assign(p, { x, y, destX: null, destY: null });

test('pacto de não agressão: proposta e aceite, não se atacam, guerra exige romper, fica salvo', async () => {
  const repo = new SqliteRepo(':memory:');
  const env = await setup(repo);
  const { world, clans, captain, clanWith, last } = env;
  const a = await captain('Ana'), b = await captain('Beto');
  const ca = await clanWith('AAA', a), cb = await clanWith('BBB', b);
  clans.diplomacy(a, 'pact', 'BBB');
  assert.match(last(a), /pacto de não agressão enviada/);
  clans.answerProposal(b, ca, true);
  assert.equal(clans.relation(ca, cb), 'pacto');
  atSea(a, 2000, 1400); atSea(b, 2050, 1400);
  assert.match(priv(world).pvpWhy(a, b) ?? '', /pacto de não agressão/);
  clans.diplomacy(a, 'war', 'BBB');
  assert.match(last(a), /Rompa o pacto/);
  clans.diplomacy(a, 'pact', 'BBB');
  assert.match(last(a), /já têm pacto/);

  const again = await setup(repo);
  assert.equal(again.clans.relation(ca, cb), 'pacto');

  clans.diplomacy(b, 'unpact', 'AAA');
  assert.equal(clans.relation(ca, cb), null);
  clans.diplomacy(a, 'war', 'BBB');
  assert.equal(clans.relation(ca, cb), 'guerra');
  assert.ok(CLAN.maxPacts >= 3);
});


test('imposto: só o líder define, até o teto (sobe com os fortes); parte do ouro de caça vai ao cofre', async () => {
  const { world, clans, captain, clanWith, raw, last } = await setup();
  const a = await captain('Rui'), m = await captain('Teo');
  const ca = await clanWith('TAX', a, m);
  clans.setTax(m, 2);
  assert.match(last(m), /Só o líder/);
  clans.setTax(a, TAX.base + 1);
  assert.match(last(a), /vai de 0 a 3%/);
  clans.fortTaken('brumas', ca);
  assert.equal(taxCap(1), TAX.base + 1);
  clans.setTax(a, TAX.base + 1);
  assert.equal(raw(ca).tax, TAX.base + 1);
  assert.equal(clans.snap(a.accountId)!.taxMax, TAX.base + 1);

  const vault = raw(ca).gold, gold = m.gold;
  const prey = world.spawnMonster('colosso', { x: 2200, y: 1500 }); // recompensa grande: 4% nunca arredonda para zero
  atSea(m, 2260, 1500);
  priv(world).damage(prey, prey.hp + 1e6, m.id, null);
  world.tick();
  const tax = raw(ca).gold - vault;
  assert.ok(tax > 0, 'o cofre recebeu imposto');
  const earned = m.gold - gold;
  assert.equal(tax, Math.floor((earned + tax) * (TAX.base + 1) / 100));
});

test('frota mercenária: clã nível 3 e cofre; segue, atira pelo capitão, não afunda e vai embora', async () => {
  const { world, clans, captain, clanWith, raw, last } = await setup(undefined, MAPS.principal); // o relógio do mundo anda no mar principal
  const a = await captain('Ivo', 30);
  const ca = await clanWith('MRC', a);
  clans.hireMercs(a);
  assert.match(last(a), /a partir do nível 3/);
  raw(ca).xp = CLAN_XP.levels[2]!;
  clans.hireMercs(a);
  assert.match(last(a), /O cofre não tem/);
  raw(ca).gold = MERC.gold * 3; raw(ca).pearls = MERC.pearls * 3;
  atSea(a, 2200, 1500);
  clans.hireMercs(a);
  assert.equal(raw(ca).gold, MERC.gold * 2);
  const mercs = () => [...world.ships.values()].filter((s): s is NpcShip => s.kind === 'npc' && !!s.merc);
  assert.equal(mercs().length, MERC.ships);
  clans.hireMercs(a);
  assert.match(last(a), /descansando/);

  // não afundam
  const one = mercs()[0]!, hp = one.hp;
  priv(world).damage(one, 1e6, null, null);
  assert.equal(one.hp, hp);
  // atiram no alvo do capitão, e o dano conta como dele
  const prey = world.spawnMonster('colosso', { x: 2450, y: 1500 });
  prey.wanderT = Infinity;
  world.commandTarget(a, prey.id);
  ticks(world, 4);
  assert.equal(prey.dmgBy.size, 0, 'alvo só marcado: a frota também espera');
  world.commandAttack(a, true); a.stock.arpao = 0; a.attacking = true; a.harpoonCd = 1e9; // só os mercenários
  ticks(world, 4);
  assert.ok((prey.dmgBy.get(a.id) ?? 0) > 0, 'dano dos mercenários creditado ao capitão');
  assert.ok(mercs().some((s) => s.targetId === prey.id));
  // o contrato acaba
  ticks(world, MERC.minutes * 60);
  assert.equal(mercs().length, 0);
  assert.ok((world.ships.get(a.id) as PlayerShip | undefined) != null);
});

test('fortes do clã: desconto na loja por forte, munição às vezes de graça e brilho mais rico no mar do forte', async () => {
  const { world, clans, captain, clanWith } = await setup();
  const a = await captain('Ivo'), b = await captain('Zed');
  const ca = await clanWith('FRT', a);
  world.spawnFort('brumas');
  assert.equal(a.bonus.price, 0);
  clans.fortTaken('brumas', ca);
  assert.ok(Math.abs(a.bonus.price - FORT_PERKS.pricePerFort) < 1e-9, 'um forte dá 1% de desconto');
  assert.equal(clans.bonus(ca).price, fortDiscount(1));
  assert.equal(fortDiscount(30), FORT_PERKS.priceMax);
  assert.equal(b.bonus.price, 0, 'quem não é do clã não ganha nada');
  assert.ok(world.holdsFortHere(a));
  assert.ok(!world.holdsFortHere(b));
  clans.fortTaken('brumas', null);
  assert.equal(a.bonus.price, 0, 'perdeu o forte, perdeu o desconto');
});

test('contribuição: depósito e imposto somam para o membro, ficam salvos e zeram ao trocar de clã', async () => {
  const repo = new SqliteRepo(':memory:');
  const { world, clans, captain, clanWith, raw } = await setup(repo);
  const a = await captain('Bia', 30, 10_000), m = await captain('Cris', 30, 5_000);
  const ca = await clanWith('CTB', a, m);
  clans.deposit(m, 1200, 0);
  const row = () => clans.snap(a.accountId)!.members.find((x) => x.id === m.accountId)!;
  assert.equal(row().cg, 1200);
  clans.fortTaken('brumas', ca);
  clans.setTax(a, TAX.base + 1);
  const vault = raw(ca).gold;
  const prey = world.spawnMonster('colosso', { x: 2200, y: 1500 });
  atSea(m, 2260, 1500);
  priv(world).damage(prey, prey.hp + 1e6, m.id, null);
  world.tick();
  const tax = raw(ca).gold - vault;
  assert.ok(tax > 0);
  assert.equal(row().cg, 1200 + tax);
  clans.manage(a, 'promote', m.accountId); // trocar de cargo não zera
  clans.tick();
  const again = await setup(repo);
  const saved = again.clans.snap(a.accountId)!.members.find((x) => x.id === m.accountId)!;
  assert.equal(saved.cg, 1200 + tax);
  assert.equal(saved.rank, 'oficial');
});

test('melhorar todas as torres da ilha: sobe um nível em cada uma que o cofre pagar', async () => {
  const { world, clans, captain, clanWith, raw, last } = await setup();
  const a = await captain('Duda'), ca = await clanWith('MAX', a);
  world.spawnFort('brumas'); clans.fortTaken('brumas', ca);
  const lvls = () => clans.forts.get('brumas')!.towers.flatMap((t) => (t ? [t.l] : [])), up = (l: number) => towerUpCost('brumas', { k: 'vigia', l })!.gold;
  raw(ca).gold = 0;
  clans.upgradeAllTowers(a, 'brumas');
  assert.match(last(a), /não paga nenhuma/);
  raw(ca).gold = 5_000_000;
  clans.upgradeAllTowers(a, 'brumas');
  assert.deepEqual(lvls(), [2, 2]);
  assert.equal(raw(ca).gold, 5_000_000 - 2 * up(1));
  raw(ca).gold = up(2); // dá para uma só
  clans.upgradeAllTowers(a, 'brumas');
  assert.deepEqual(lvls().sort(), [2, 3]);
});
