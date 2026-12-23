import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, CLAN, FORT, FORTS, FORT_PERKS, CENTER, NO_UPGRADES, START_STOCK, TICK_RATE, playerLevel, type ServerMsg,
  CLAN_XP, FORT_KEYS, ISLANDS, MAPS, MONSTERS, PERKS, TOWERS, clanLevel, towerCost,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { ClanService } from '../src/game/clans.ts';
import { World, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

async function setup(repo = new SqliteRepo(':memory:')) {
  const auth = new AuthService(repo);
  const notes = new Map<PlayerShip, string[]>();
  const announces: string[] = [];
  const sent: [PlayerShip, ServerMsg][] = [];
  const online = new Map<number, PlayerShip>();
  const note = (p: PlayerShip, t: string) => notes.set(p, [...(notes.get(p) ?? []), t]);
  const ref: { clans?: ClanService } = {};
  const ev: WorldEvents = {
    near: () => {}, progress: () => {}, notify: (s, t) => note(s, t), to: () => {},
    broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); },
    fortTaken: (k, c) => ref.clans!.fortTaken(k, c),
    clanXp: (p, n) => ref.clans!.addXp(p, n),
  };
  const world = new World(ev, false);
  world.rng = () => 0.5;
  const clans = ref.clans = new ClanService(repo, {
    online: (id) => online.get(id),
    byName: (n) => [...online.values()].find((p) => p.name.toLowerCase() === n.toLowerCase()),
    send: (p, m) => { sent.push([p, m]); if (m.type === 'notice') note(p, m.text); if (m.type === 'announce') announces.push(m.text); },
    broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); },
    progress: (p) => ({ accountId: p.accountId, gold: p.gold, kills: p.kills, deaths: p.deaths, xp: p.xp, stock: p.stock, upgrades: p.upgrades, color: p.color,
      shipModel: p.model, fleet: p.fleet, missions: p.missions, pvpKills: p.pvpKills, sea: 'principal',
      pearls: p.pearls, skills: p.skills, modules: p.modules, coins: p.coins }),
    changed: () => {},
    fortOwner: (k, c, sh, tw) => world.setFortOwner(k, c, sh, tw),
    restat: (p) => world.clanChanged(p),
  });
  world.shared.clanRel = clans.relation;
  world.shared.clanBonus = clans.bonus;
  world.shared.clanForts = clans.fortsOf;
  world.shared.fortToll = clans.toll;
  await clans.load();
  /** capitão com conta no banco, online e no mar */
  const captain = async (name: string, level = 12, gold = 0) => {
    const r = await auth.register(name, 'navegar1');
    if (!r.ok) throw new Error(r.error);
    const p = world.addPlayer({ accountId: r.account.id, name, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
      missions: { active: {}, done: [], tests: testsAt(level) }, gold, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
    p.level = playerLevel(p.xp, p.missions.tests);
    online.set(p.accountId, p);
    clans.onLogin(p);
    return p;
  };
  const last = (p: PlayerShip) => notes.get(p)?.at(-1) ?? '';
  const snapOf = (p: PlayerShip) => clans.snap(p.accountId);
  return { repo, world, clans, captain, last, snapOf, announces, sent, online };
}
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };

/** Clã fundado por `leader` com os outros já dentro. */
async function clanWith(env: Awaited<ReturnType<typeof setup>>, tag: string, leader: PlayerShip, ...others: PlayerShip[]) {
  leader.gold += CLAN.foundGold;
  await env.clans.create(leader, `Clã ${tag}`, tag, 0);
  for (const o of others) { env.clans.invite(leader, o.name); env.clans.answer(o, true); }
  return leader.clanId!;
}

test('fundar clã: nível, ouro, nome e sigla; o custo e o clã ficam no banco', async () => {
  const env = await setup();
  const { clans, captain, last } = env;
  const novato = await captain('Novato', 5, 99_999);
  await clans.create(novato, 'Lobos do Mar', 'LDM', 2);
  assert.match(last(novato), /exige nível 5/);
  const ana = await captain('Ana', 12, 100);
  await clans.create(ana, 'Lobos do Mar', 'LDM', 2);
  assert.match(last(ana), /custa 50\.000 de ouro/);
  ana.gold = 51_000;
  await clans.create(ana, 'L', 'LDM', 2);
  assert.match(last(ana), /3 a 20/);
  await clans.create(ana, 'Lobos do Mar', 'lobos', 2);
  assert.match(last(ana), /sigla tem de 2 a 4/);
  await clans.create(ana, 'Lobos do Mar', 'ldm', 2);
  assert.equal(ana.gold, 1000);
  assert.equal(ana.clanTag, 'LDM');
  assert.equal(env.snapOf(ana)?.rank, 'lider');
  const bia = await captain('Bia', 12, 51_000);
  await clans.create(bia, 'lobos do mar', 'XX', 0);
  assert.match(last(bia), /mesmo nome|esse nome/);
  // relendo do banco
  assert.equal((await env.repo.getProgress(ana.accountId))?.gold, 1000);
  const again = await setup(env.repo);
  const c = again.clans.clanOf(ana.accountId)!;
  assert.equal(c.tag, 'LDM');
  assert.equal(c.members.get(ana.accountId)?.rank, 'lider');
});

test('convite, cargos, expulsão e liderança', async () => {
  const env = await setup();
  const { clans, captain, last } = env;
  const [lider, b, c, d] = [await captain('Lider'), await captain('Beto'), await captain('Caio'), await captain('Duda')];
  await clanWith(env, 'AAA', lider, b);
  assert.equal(b.clanId, lider.clanId);
  assert.equal(env.snapOf(b)?.rank, 'membro');
  clans.invite(b, 'Caio');
  assert.match(last(b), /Só líder e oficiais/);
  clans.manage(lider, 'promote', b.accountId);
  clans.invite(b, 'caio');
  clans.answer(c, true);
  assert.equal(env.snapOf(lider)?.members.length, 3);
  clans.manage(b, 'kick', lider.accountId); // oficial não expulsa o líder
  assert.equal(lider.clanId != null, true);
  clans.manage(b, 'kick', c.accountId);
  assert.equal(c.clanId, null);
  clans.leave(lider);
  assert.match(last(lider), /Passe a liderança/);
  clans.manage(lider, 'lead', b.accountId);
  assert.equal(env.snapOf(b)?.rank, 'lider');
  assert.equal(env.snapOf(lider)?.rank, 'oficial');
  clans.leave(lider);
  assert.equal(lider.clanId, null);
  // convite vence
  clans.invite(b, 'Duda');
  clans.now = () => Date.now() + (CLAN.inviteTtl + 1) * 1000;
  clans.answer(d, true);
  assert.match(last(d), /expirou/);
  assert.equal(d.clanId, null);
});

test('cofre: todos depositam, só oficiais sacam; capitão e cofre gravados juntos', async () => {
  const env = await setup();
  const { clans, captain, last, repo } = env;
  const lider = await captain('Lider'), m = await captain('Marujo', 12, 900);
  await clanWith(env, 'COF', lider, m);
  m.pearls = 4;
  clans.deposit(m, 500, 3);
  assert.equal(m.gold, 400);
  assert.equal(env.snapOf(lider)?.gold, 500);
  assert.equal(env.snapOf(lider)?.pearls, 3);
  assert.equal((await repo.getProgress(m.accountId))?.gold, 400);
  clans.deposit(m, 10_000, 0); // só o que tem
  assert.equal(m.gold, 0);
  clans.withdraw(m, 100, 0);
  assert.match(last(m), /Só líder e oficiais sacam/);
  clans.withdraw(lider, 300, 1);
  assert.equal(lider.gold, 300);
  assert.equal(lider.pearls, 1);
  assert.equal(env.snapOf(lider)?.gold, 600);
  assert.ok(env.snapOf(lider)!.log.some((l) => /depositou 500 de ouro e 3 pérolas/.test(l.text)));
  const again = await setup(repo);
  assert.equal(again.clans.clanOf(m.accountId)?.gold, 600);
});

test('diplomacia: mesmo clã e aliados não se atacam; no mar de paz, nem em guerra', async () => {
  const env = await setup();
  const { clans, captain, world, last } = env;
  const a = await captain('Aldo'), a2 = await captain('Alice'), b = await captain('Breno');
  const ca = await clanWith(env, 'AAA', a, a2), cb = await clanWith(env, 'BBB', b);
  Object.assign(a, { x: CENTER.x + 500, y: CENTER.y }); Object.assign(b, { x: CENTER.x + 500 + AMMO.ferro.range - 60, y: CENTER.y });
  Object.assign(a2, { x: CENTER.x + 500, y: CENTER.y + 100 });
  engage(world, a, a2.id); world.commandAttack(a, true);
  assert.match(last(a), /é do seu clã/);
  engage(world, a, b.id); world.commandAttack(a, true);
  assert.match(last(a), /No Mar do Farol capitães não se enfrentam/);
  clans.diplomacy(a, 'war', 'bbb');
  assert.equal(clans.relation(ca, cb), 'guerra');
  assert.ok(env.announces.some((t) => /declarou guerra/.test(t)));
  engage(world, a, b.id); world.commandAttack(a, true);
  assert.match(last(a), /No Mar do Farol/, 'nem a guerra vale no mar de paz');
  Object.assign(world, { map: { ...world.map, pvp: true } }); // do segundo mar em diante
  engage(world, a, b.id); world.commandAttack(a, true);
  ticks(world, 3);
  assert.ok(b.hp < b.maxHp);
  // paz: proposta e aceite
  clans.diplomacy(a, 'ally', 'BBB');
  assert.match(last(a), /Façam as pazes/);
  clans.diplomacy(a, 'peace', 'BBB');
  assert.deepEqual(env.snapOf(b)?.proposals.map((p) => p.kind), ['paz']);
  clans.answerProposal(b, ca, true);
  assert.equal(clans.relation(ca, cb), null);
  // aliança pelos dois lados vale na hora
  clans.diplomacy(a, 'ally', 'BBB');
  clans.diplomacy(b, 'ally', 'AAA');
  assert.equal(clans.relation(ca, cb), 'alianca');
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 600 + 200, y: 1800 });
  engage(world, a, b.id); world.commandAttack(a, true);
  assert.match(last(a), /clã aliado/);
  clans.diplomacy(b, 'unally', 'AAA');
  assert.equal(clans.relation(ca, cb), null);
});

test('forte: só capitão de clã fere; quem derruba vira dono, ganha trégua e renda no cofre', async () => {
  const env = await setup();
  const { clans, captain, world, last } = env;
  const fort = world.spawnFort('farol'), npc = fort.npc;
  const solto = await captain('Solto', 20);
  const a = await captain('Aldo', 20), b = await captain('Breno', 20);
  const ca = await clanWith(env, 'AAA', a), cb = await clanWith(env, 'BBB', b);
  const near = { x: npc.x - 300, y: npc.y };
  Object.assign(solto, near);
  engage(world, solto, npc.id); world.commandAttack(solto, true);
  assert.match(last(solto), /Só capitães de clã/);
  ticks(world, 2);
  assert.equal(npc.hp, npc.maxHp);
  // o clã A derruba
  Object.assign(a, near);
  engage(world, a, npc.id);
  ticks(world, 3);
  assert.ok(npc.hp < npc.maxHp);
  assert.equal(npc.targetId, a.id, 'o forte revida');
  npc.hp = 1;
  ticks(world, 9); // a próxima salva
  assert.equal(fort.owner, ca);
  assert.equal(npc.hp, npc.maxHp);
  assert.ok(fort.shieldT > FORT.shield - 10);
  assert.deepEqual(env.snapOf(a)?.forts, ['farol']);
  assert.ok(env.announces.some((t) => /\[AAA\].*tomou o Forte do Farol/.test(t)));
  // dono não ataca o próprio forte; trégua protege dos outros
  engage(world, a, npc.id); world.commandAttack(a, true);
  assert.match(last(a), /é do seu clã/);
  Object.assign(b, near);
  engage(world, b, npc.id); world.commandAttack(b, true);
  assert.match(last(b), /trégua/);
  // em guerra com o dono, o forte atira em quem chega perto (menos no mar de paz)
  clans.diplomacy(b, 'war', 'AAA');
  Object.assign(a, { x: 600, y: 600 });
  world.commandTarget(b, null);
  ticks(world, 3);
  assert.equal(npc.targetId, null);
  Object.assign(world, { map: { ...world.map, pvp: true } }); // em mar de combate livre
  ticks(world, 3);
  assert.equal(npc.targetId, b.id);
  assert.ok(b.hp < b.maxHp);
  // renda: uma hora depois, o cofre recebe
  const t0 = Date.now();
  clans.now = () => t0 + FORT.incomeEvery * 1000 + 5000;
  clans.tick();
  assert.equal(env.snapOf(a)?.gold, FORTS.farol.income.gold);
  assert.equal(env.snapOf(a)?.pearls, FORTS.farol.income.pearls);
  // depois da trégua, B toma o forte
  fort.shieldT = 0;
  Object.assign(b, near);
  engage(world, b, npc.id);
  ticks(world, 2);
  npc.hp = 1;
  ticks(world, 9);
  assert.equal(fort.owner, cb);
  assert.deepEqual(env.snapOf(a)?.forts, []);
  // dissolver deixa o forte sem dono
  clans.disband(b);
  assert.equal(fort.owner, null);
  assert.equal(b.clanId, null);
  assert.equal(clans.relation(ca, cb), null);
});

test('dono do forte volta ao ligar o servidor', async () => {
  const env = await setup();
  const a = await env.captain('Aldo', 20);
  const ca = await clanWith(env, 'AAA', a);
  env.clans.fortTaken('correntes', ca);
  const again = await setup(env.repo);
  assert.equal(again.clans.forts.get('correntes')?.clanId, ca);
  const list = again.clans.listMsg();
  assert.ok(list.type === 'clans' && list.forts.correntes?.tag === 'AAA' && list.forts.farol === null);
});

// ---------- clãs a fundo ----------
type Gain = { gainXp: (p: PlayerShip, n: number) => void };
const gainXp = (w: World, p: PlayerShip, n: number) => (w as unknown as Gain).gainXp(p, n);

test('nível do clã: parte da experiência dos membros vai para o clã e fica salva', async () => {
  const env = await setup();
  const a = await env.captain('Aldo', 20), b = await env.captain('Breno', 20);
  const ca = await clanWith(env, 'AAA', a, b);
  const sem = await env.captain('Sozinho', 20);
  gainXp(env.world, a, 1000);
  gainXp(env.world, b, 500);
  gainXp(env.world, sem, 5000); // sem clã, nada muda
  assert.equal(env.snapOf(a)?.xp, Math.round(1500 * CLAN_XP.share));
  const need = CLAN_XP.levels[1]! - env.snapOf(a)!.xp;
  gainXp(env.world, a, need / CLAN_XP.share);
  assert.equal(clanLevel(env.snapOf(a)!.xp), 2);
  assert.match(env.last(b), /chegou ao nível 2/);
  env.clans.tick(); // grava
  const again = await setup(env.repo);
  assert.equal(again.clans.listMsg().type === 'clans' && (again.clans.listMsg() as Extract<ServerMsg, { type: 'clans' }>).list.find((c) => c.id === ca)?.lvl, 2);
});

test('benefícios: só oficiais compram com o cofre, pedem nível do clã e valem para todos os membros', async () => {
  const env = await setup();
  const { clans, captain, last } = env;
  const a = await captain('Aldo', 20, 0), b = await captain('Breno', 20, 0);
  await clanWith(env, 'AAA', a, b);
  clans.buyPerk(b, 'carpinteiros');
  assert.match(last(b), /Só líder e oficiais/);
  clans.buyPerk(a, 'carpinteiros');
  assert.match(last(a), /O cofre não tem/);
  a.gold = 1_000_000; a.pearls = 500;
  clans.deposit(a, 1_000_000, 500);
  clans.buyPerk(a, 'tesouro'); // grau 1 pede clã nível 2
  assert.match(last(a), /pede clã nível 2/);
  const rep0 = b.bonus.repair;
  clans.buyPerk(a, 'carpinteiros');
  assert.equal(env.snapOf(a)?.perks.carpinteiros, 1);
  assert.equal(env.snapOf(a)?.gold, 1_000_000 - PERKS.carpinteiros.cost[0].gold);
  assert.ok(Math.abs(b.bonus.repair - rep0 - PERKS.carpinteiros.per) < 1e-9, 'vale para o marujo também');
  clans.buyPerk(a, 'carpinteiros'); // grau 2 pede nível 4
  assert.match(last(a), /pede clã nível 4/);
  // quem sai do clã perde o benefício
  clans.leave(b);
  assert.ok(Math.abs(b.bonus.repair - rep0) < 1e-9);
  // o benefício volta ao ligar o servidor
  const again = await setup(env.repo);
  assert.deepEqual(again.clans.snap(a.accountId)?.perks, { carpinteiros: 1 });
});

test('fortes: 5% de casco e dano só no mar deles, e só para o clã dono', async () => {
  const env = await setup(), { world, clans } = env;
  const a = await env.captain('Dona'), b = await env.captain('Outro');
  const ca = await clanWith(env, 'MAR', a);
  world.spawnFort('farol');
  const hp = a.maxHp, dmg = a.bonus.dmg;
  clans.fortTaken('farol', ca);
  assert.equal(a.maxHp, Math.round(hp * (1 + FORT_PERKS.sea)));
  assert.ok(Math.abs(a.bonus.dmg - dmg - FORT_PERKS.sea) < 1e-9);
  assert.equal(b.maxHp, hp);
  // em outro mar o bônus some, sem ferir nem reparar o navio
  a.hp = Math.round(a.maxHp / 2);
  const other = new World({ near: () => {}, progress: () => {}, notify: () => {}, to: () => {}, broadcast: () => {} }, false, MAPS.correntes, world.shared);
  world.detach(a.id); other.attach(a);
  assert.deepEqual([a.maxHp, a.hp], [hp, Math.round(hp / 2)]);
  other.detach(a.id); world.attach(a);
  assert.ok(a.maxHp > hp && Math.abs(a.hp / a.maxHp - 0.5) < 0.001);
});

test('fortes: o pedágio é 5% da caça do mar, dividido entre os fortes, e não sai de quem caçou', async () => {
  const env = await setup(), { clans } = env;
  const a = await env.captain('Cobra'), ca = await clanWith(env, 'PED', a);
  clans.fortTaken('correntes', ca);
  for (let i = 0; i < 10; i++) clans.toll('correntes', 1000, 4); // dois fortes no mar: metade para cada, a do outro (sem dono) não se paga
  clans.toll('tormenta', 99_999, 99);
  clans.tick();
  assert.deepEqual([env.snapOf(a)!.gold, env.snapOf(a)!.dobrao], [250, 1]);
  // a renda da hora traz dobrões; oficiais sacam
  const t0 = Date.now();
  clans.now = () => t0 + FORT.incomeEvery * 1000 + 5000;
  clans.tick();
  assert.equal(env.snapOf(a)!.dobrao, 1 + FORTS.correntes.income.dobrao!);
  assert.ok(env.snapOf(a)!.log.some((l) => /Pedágio do Forte das Correntes: 250 de ouro e 1 dobrão/.test(l.text)));
  clans.withdraw(a, 0, 0, 5);
  assert.deepEqual([a.coins.dobrao, env.snapOf(a)!.dobrao], [5, 2]);
  await env.repo.saveClan((await env.repo.listClans())[0]!);
  assert.equal((await env.repo.listClans())[0]!.dobrao, 2);
  // uma caça de verdade no mar do forte rende pedágio inteiro ao caçador e a parte ao clã
  env.world.spawnFort('farol');
  clans.now = Date.now;
  clans.fortTaken('farol', ca);
  const b = await env.captain('Cacadora'), gold = env.snapOf(a)!.gold, m = env.world.spawnMonster('abissal', { x: 800, y: 1800 });
  Object.assign(b, { x: 600, y: 1800 }); m.hp = 1;
  const got: number[] = [], toll = env.world.shared.fortToll!;
  env.world.shared.fortToll = (s, g, d) => { got.push(g); toll(s, g, d); };
  engage(env.world, b, m.id); ticks(env.world, 2);
  assert.deepEqual(got, [b.gold]);
  clans.tick();
  assert.equal(env.snapOf(a)!.gold - gold, Math.floor(b.gold * FORT_PERKS.toll / 3));
});

test('torres: o clã dono constrói com o cofre; muralha, canhões e feitoria; perder o forte derruba a torre', async () => {
  const env = await setup();
  const { clans, captain, world, last } = env;
  const fort = world.spawnFort('farol'), npc = fort.npc;
  const a = await captain('Aldo', 20), b = await captain('Breno', 20);
  const ca = await clanWith(env, 'AAA', a), cb = await clanWith(env, 'BBB', b);
  clans.buildTower(a, 'farol', 'defensiva');
  assert.match(last(a), /não é do seu clã/);
  clans.fortTaken('farol', ca);
  clans.buildTower(a, 'farol', 'defensiva');
  assert.match(last(a), /O cofre não tem/);
  const cost = towerCost('farol');
  a.gold = cost.gold * 4; a.pearls = cost.pearls * 4;
  clans.deposit(a, a.gold, a.pearls);
  clans.buildTower(a, 'farol', 'defensiva');
  assert.equal(fort.tower, 'defensiva');
  assert.equal(npc.maxHp, Math.round(MONSTERS.forte_farol.hp * (1 + TOWERS.defensiva.hp!)));
  const list = clans.listMsg() as Extract<ServerMsg, { type: 'clans' }>;
  assert.equal(list.forts.farol?.tower, 'defensiva');
  clans.buildTower(a, 'farol', 'defensiva');
  assert.match(last(a), /já tem/);
  // feitoria: renda maior
  clans.buildTower(a, 'farol', 'neutra');
  assert.equal(npc.maxHp, MONSTERS.forte_farol.hp);
  const gold0 = env.snapOf(a)!.gold, t0 = Date.now();
  clans.now = () => t0 + FORT.incomeEvery * 1000 + 5000;
  clans.tick();
  assert.equal(env.snapOf(a)!.gold - gold0, Math.round(FORTS.farol.income.gold * (1 + TOWERS.neutra.income!)));
  // canhões: o forte bate mais forte
  clans.now = Date.now;
  clans.buildTower(a, 'farol', 'ofensiva');
  clans.diplomacy(b, 'war', 'AAA');
  Object.assign(b, { x: npc.x - 300, y: npc.y });
  b.hp = b.maxHp = 1e6; b.ward = b.maxWard = 0;
  Object.assign(world, { map: { ...world.map, pvp: true } }); // em mar de combate livre
  ticks(world, 10);
  const hitBig = 1e6 - b.hp;
  assert.ok(hitBig > 0);
  // a torre persiste ao religar e cai quando o forte troca de dono
  const again = await setup(env.repo);
  assert.equal(again.clans.forts.get('farol')?.tower, 'ofensiva');
  clans.fortTaken('farol', cb);
  assert.equal(fort.tower, null);
  assert.equal(clans.forts.get('farol')?.tower, null);
});

test('fortes: catorze no total, dois ou três por mar, na borda de uma ilha e longe do meio do mar', () => {
  assert.equal(FORT_KEYS.length, 14);
  for (const sea of ['principal', 'correntes', 'tormenta', 'cinzas', 'miragens', 'eclipse'] as const) {
    const here = FORT_KEYS.filter((k) => FORTS[k].sea === sea);
    assert.ok(here.length >= 2 && here.length <= 3, sea);
    const m = MAPS[sea], islands = sea === 'principal' ? ISLANDS : m.islands, h = m.spawn;
    for (const k of here) {
      const at = FORTS[k].at;
      assert.ok(Math.hypot(at.x - h.x, at.y - h.y) > 900, `${k} perto da chegada`);
      const gap = Math.min(...islands.map((is) => Math.hypot(at.x - is.x, at.y - is.y) - is.r));
      assert.ok(gap > 0 && gap < 120, `${k} longe da borda de uma ilha (${gap})`);
      assert.equal(MONSTERS[FORTS[k].monster].sea ?? 'principal', sea);
    }
  }
});
