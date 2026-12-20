import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, CLAN, FORT, FORTS, HARBOR, NO_UPGRADES, START_STOCK, TICK_RATE, playerLevel, xpForLevel, type ServerMsg,
} from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { ClanService } from '../src/game/clans.ts';
import { World, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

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
  };
  const world = new World(ev, false);
  world.rng = () => 0.5;
  const clans = ref.clans = new ClanService(repo, {
    online: (id) => online.get(id),
    byName: (n) => [...online.values()].find((p) => p.name.toLowerCase() === n.toLowerCase()),
    send: (p, m) => { sent.push([p, m]); if (m.type === 'notice') note(p, m.text); if (m.type === 'announce') announces.push(m.text); },
    broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); },
    progress: (p) => ({ accountId: p.accountId, gold: p.gold, kills: p.kills, deaths: p.deaths, xp: p.xp, stock: p.stock, upgrades: p.upgrades, color: p.color,
      shipModel: p.model, fleet: p.fleet, missions: p.missions, pvpKills: p.pvpKills, weapons: p.weapons, weapon: p.weapon, sea: 'principal',
      pearls: p.pearls, skills: p.skills, modules: p.modules }),
    changed: () => {},
    fortOwner: (k, c, sh) => world.setFortOwner(k, c, sh),
  });
  world.shared.clanRel = clans.relation;
  await clans.load();
  /** capitão com conta no banco, online e no mar */
  const captain = async (name: string, level = 12, gold = 0) => {
    const r = await auth.register(name, 'navegar1');
    if (!r.ok) throw new Error(r.error);
    const p = world.addPlayer({ accountId: r.account.id, name, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
      missions: { active: {}, done: ['prova_travessia'] }, gold, kills: 0, deaths: 0, xp: xpForLevel(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
    p.level = playerLevel(p.xp, p.missions.done);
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
  assert.match(last(novato), /exige nível 10/);
  const ana = await captain('Ana', 12, 100);
  await clans.create(ana, 'Lobos do Mar', 'LDM', 2);
  assert.match(last(ana), /custa 5\.000 de ouro/);
  ana.gold = 6000;
  await clans.create(ana, 'L', 'LDM', 2);
  assert.match(last(ana), /3 a 20/);
  await clans.create(ana, 'Lobos do Mar', 'lobos', 2);
  assert.match(last(ana), /sigla tem de 2 a 4/);
  await clans.create(ana, 'Lobos do Mar', 'ldm', 2);
  assert.equal(ana.gold, 1000);
  assert.equal(ana.clanTag, 'LDM');
  assert.equal(env.snapOf(ana)?.rank, 'lider');
  const bia = await captain('Bia', 12, 6000);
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

test('diplomacia: mesmo clã e aliados não se atacam; em guerra vale até nas Águas Calmas', async () => {
  const env = await setup();
  const { clans, captain, world, last } = env;
  const a = await captain('Aldo'), a2 = await captain('Alice'), b = await captain('Breno');
  const ca = await clanWith(env, 'AAA', a, a2), cb = await clanWith(env, 'BBB', b);
  // perto do porto (Águas Calmas)
  Object.assign(a, { x: HARBOR.x + 500, y: HARBOR.y }); Object.assign(b, { x: HARBOR.x + 500 + AMMO.ferro.range - 60, y: HARBOR.y });
  Object.assign(a2, { x: HARBOR.x + 500, y: HARBOR.y + 100 });
  world.commandTarget(a, a2.id); world.commandAttack(a, true);
  assert.match(last(a), /é do seu clã/);
  world.commandTarget(a, b.id); world.commandAttack(a, true);
  assert.match(last(a), /Águas Calmas/);
  clans.diplomacy(a, 'war', 'bbb');
  assert.equal(clans.relation(ca, cb), 'guerra');
  assert.ok(env.announces.some((t) => /declarou guerra/.test(t)));
  world.commandTarget(a, b.id); world.commandAttack(a, true); a.chase = false;
  ticks(world, 3);
  assert.ok(b.hp < b.maxHp, 'em guerra a bala acerta nas Águas Calmas');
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
  world.commandTarget(a, b.id); world.commandAttack(a, true);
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
  world.commandTarget(solto, npc.id); world.commandAttack(solto, true);
  assert.match(last(solto), /Só capitães de clã/);
  ticks(world, 2);
  assert.equal(npc.hp, npc.maxHp);
  // o clã A derruba
  Object.assign(a, near);
  world.commandTarget(a, npc.id); a.chase = false;
  ticks(world, 3);
  assert.ok(npc.hp < npc.maxHp);
  assert.equal(npc.targetId, a.id, 'o forte revida');
  npc.hp = 1;
  ticks(world, 3);
  assert.equal(fort.owner, ca);
  assert.equal(npc.hp, npc.maxHp);
  assert.ok(fort.shieldT > FORT.shield - 10);
  assert.deepEqual(env.snapOf(a)?.forts, ['farol']);
  assert.ok(env.announces.some((t) => /\[AAA\].*tomou o Forte do Farol/.test(t)));
  // dono não ataca o próprio forte; trégua protege dos outros
  world.commandTarget(a, npc.id); world.commandAttack(a, true);
  assert.match(last(a), /é do seu clã/);
  Object.assign(b, near);
  world.commandTarget(b, npc.id); world.commandAttack(b, true);
  assert.match(last(b), /trégua/);
  // em guerra com o dono, o forte atira em quem chega perto
  clans.diplomacy(b, 'war', 'AAA');
  Object.assign(a, { x: 600, y: 600 });
  world.commandTarget(b, null);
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
  world.commandTarget(b, npc.id); b.chase = false;
  ticks(world, 2);
  npc.hp = 1;
  ticks(world, 3);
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
