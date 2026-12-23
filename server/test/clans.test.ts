import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, CLAN, FORT, FORTS, FORT_PERKS, CENTER, START_STOCK, TICK_RATE, playerLevel, type ServerMsg,
  CLAN_XP, FORT_KEYS, MAPS, MONSTERS, MAP_KEYS, PERKS, TOWER, TOWERS, clanLevel, garrison, slotAt, starterTowers, towerCost, towerFx, towerUpCost,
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
    towerDown: (k, i, t, by) => ref.clans!.towerDown(k, i, t, by),
    clanXp: (p, n) => ref.clans!.addXp(p, n),
  };
  const world = new World(ev, false, MAPS.brumas);
  world.rng = () => 0.5;
  const clans = ref.clans = new ClanService(repo, {
    online: (id) => online.get(id),
    byName: (n) => [...online.values()].find((p) => p.name.toLowerCase() === n.toLowerCase()),
    send: (p, m) => { sent.push([p, m]); if (m.type === 'notice') note(p, m.text); if (m.type === 'announce') announces.push(m.text); },
    broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); },
    progress: (p) => ({ accountId: p.accountId, gold: p.gold, kills: p.kills, deaths: p.deaths, xp: p.xp, stock: p.stock, color: p.color,
      shipModel: p.model, fleet: p.fleet, missions: p.missions, pvpKills: p.pvpKills, sea: 'principal',
      pearls: p.pearls, skills: p.skills, coins: p.coins }),
    changed: () => {},
    fortOwner: (k, c, sh, tw) => world.setFortOwner(k, c, sh, tw),
    fortTower: (k, i, t) => world.setTower(k, i, t), fortQuiet: (k) => world.fortQuiet(k),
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
      missions: { active: {}, done: [], tests: testsAt(level) }, gold, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK } });
    p.level = playerLevel(p.xp, p.missions.tests);
    online.set(p.accountId, p);
    clans.onLogin(p);
    return p;
  };
  const last = (p: PlayerShip) => notes.get(p)?.at(-1) ?? '';
  const snapOf = (p: PlayerShip) => clans.snap(p.accountId);
  return { repo, world, clans, captain, last, snapOf, notes, announces, sent, online };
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
  assert.ok(env.notes.get(a)!.some((t) => /é do seu clã/.test(t)));
  engage(world, a, b.id); world.commandAttack(a, true);
  assert.match(last(a), /No Mar das Brumas capitães não se enfrentam/);
  clans.diplomacy(a, 'war', 'bbb');
  assert.equal(clans.relation(ca, cb), 'guerra');
  assert.ok(env.announces.some((t) => /declarou guerra/.test(t)));
  engage(world, a, b.id); world.commandAttack(a, true);
  assert.match(last(a), /No Mar das Brumas/, 'nem a guerra vale no mar de paz');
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

test('ilha: só capitão de clã fere as torres; quem derruba a última toma a ilha, com trégua, duas torres e renda', async () => {
  const env = await setup();
  const { clans, captain, world, last } = env;
  const fort = world.spawnFort('brumas'), alive = () => fort.npcs.filter((n) => n != null);
  assert.equal(alive().length, garrison().filter(Boolean).length, 'os piratas guardam a ilha');
  const solto = await captain('Solto', 20), a = await captain('Aldo', 20), b = await captain('Breno', 20);
  const ca = await clanWith(env, 'AAA', a), cb = await clanWith(env, 'BBB', b);
  /** encosta por fora da ilha, na direção da torre */
  const beside = (p: PlayerShip, n: { x: number; y: number }) => { const at = FORTS.brumas.at, k = 1 + 250 / FORT.ring; Object.assign(p, { x: at.x + (n.x - at.x) * k, y: at.y + (n.y - at.y) * k, safeT: 0 }); };
  const first = alive()[0]!;
  beside(solto, first);
  engage(world, solto, first.id);
  assert.match(last(solto), /Só capitães de clã/);
  ticks(world, 4);
  assert.equal(first.hp, first.maxHp);
  assert.equal(solto.hp, solto.maxHp, 'sem dono, as torres só atiram em quem atacou');
  solto.x = solto.y = 600;
  // o clã A derruba uma por uma
  const fell = (p: PlayerShip) => { const n = alive()[0]!; beside(p, n); p.hp = p.maxHp = 1e7; engage(world, p, n.id); ticks(world, 2); if (!n.dead) { n.hp = 1; ticks(world, 9); } assert.ok(n.dead); };
  beside(a, first); a.hp = a.maxHp = 1e7;
  engage(world, a, first.id);
  ticks(world, 4);
  assert.ok(first.hp < first.maxHp);
  assert.ok(a.hp < a.maxHp, 'a ilha revida');
  while (alive().length > 1) fell(a);
  assert.equal(fort.owner, null, 'com uma torre de pé, a ilha ainda não caiu');
  fell(a);
  assert.equal(fort.owner, ca);
  assert.deepEqual(fort.towers, starterTowers());
  assert.ok(fort.shieldT > FORT.shield - 10);
  assert.deepEqual(env.snapOf(a)?.forts, ['brumas']);
  assert.ok(env.announces.some((t) => /\[AAA\].*tomou a Fortaleza da Névoa/.test(t)));
  // dono não ataca a própria ilha; trégua protege dos outros, e a ilha não atira
  beside(a, alive()[0]!);
  engage(world, a, alive()[0]!.id); world.commandAttack(a, true);
  assert.ok(env.notes.get(a)!.some((t) => /é do seu clã/.test(t)));
  a.x = a.y = 600;
  beside(b, alive()[0]!); b.hp = b.maxHp = 1e7;
  engage(world, b, alive()[0]!.id); world.commandAttack(b, true);
  assert.match(last(b), /trégua/);
  ticks(world, 4);
  assert.equal(b.hp, b.maxHp);
  // renda: uma hora depois, o cofre recebe
  const t0 = Date.now();
  clans.now = () => t0 + FORT.incomeEvery * 1000 + 5000;
  clans.tick();
  assert.equal(env.snapOf(a)?.gold, FORTS.brumas.income.gold);
  assert.equal(env.snapOf(a)?.pearls, FORTS.brumas.income.pearls);
  // depois da trégua, B derruba uma torre (o dono fica sabendo) e depois a última
  fort.shieldT = 0;
  fell(b);
  assert.equal(fort.owner, ca);
  assert.equal(clans.forts.get('brumas')!.towers.filter(Boolean).length, 1);
  assert.match(last(a), /\[BBB\] Breno derrubou uma torre da Fortaleza da Névoa! Torres de pé: 1/);
  fell(b);
  assert.equal(fort.owner, cb);
  assert.deepEqual(env.snapOf(a)?.forts, []);
  // dissolver deixa a ilha com os piratas
  clans.disband(b);
  assert.equal(fort.owner, null);
  assert.deepEqual(fort.towers, garrison());
  assert.equal(b.clanId, null);
  assert.equal(clans.relation(ca, cb), null);
});

test('ilha com dono: atira em quem chega perto, menos no próprio clã, em aliados, em pactos e em quem acabou de renascer', async () => {
  const env = await setup();
  const { clans, captain, world } = env;
  const fort = world.spawnFort('brumas'), at = FORTS.brumas.at;
  const cap = async (n: string) => { const p = await captain(n, 20); Object.assign(p, { x: at.x + 420, y: at.y, safeT: 0, hp: 1e7, maxHp: 1e7, ward: 0, maxWard: 0 }); return p; };
  const dono = await cap('Dono'), amigo = await cap('Amigo'), pacto = await cap('Pacto'), outro = await cap('Outro'), solto = await cap('Solto');
  await clanWith(env, 'DDD', dono); await clanWith(env, 'AMI', amigo); await clanWith(env, 'PAC', pacto); await clanWith(env, 'OUT', outro);
  for (const p of [dono, amigo, pacto, outro, solto]) p.hp = p.maxHp = 1e7;
  const rels = clans.relation;
  world.shared.clanRel = (x, y) => { const g = new Set([x, y]); return g.has(dono.clanId) && g.has(amigo.clanId) ? 'alianca' : g.has(dono.clanId) && g.has(pacto.clanId) ? 'pacto' : rels(x, y); };
  clans.fortTaken('brumas', dono.clanId);
  fort.shieldT = 0;
  const only = (p: PlayerShip) => { for (const o of [dono, amigo, pacto, outro, solto]) Object.assign(o, o === p ? { x: at.x + 420, y: at.y } : { x: 600, y: 600 }); p.hp = p.maxHp; ticks(world, 7); return p.maxHp - p.hp; };
  for (const p of [dono, amigo, pacto]) assert.equal(only(p), 0, p.name);
  for (const p of [outro, solto]) assert.ok(only(p) > 0, p.name);
  assert.ok(env.notes.get(solto)!.some((t) => /Águas do clã \[DDD\]/.test(t)), 'quem chega perto é avisado');
  outro.safeT = 60;
  assert.equal(only(outro), 0, 'recém-renascido fica protegido');
});

test('dono do forte volta ao ligar o servidor', async () => {
  const env = await setup();
  const a = await env.captain('Aldo', 20);
  const ca = await clanWith(env, 'AAA', a);
  env.clans.fortTaken('correntes', ca);
  const again = await setup(env.repo);
  assert.equal(again.clans.forts.get('correntes')?.clanId, ca);
  const list = again.clans.listMsg();
  assert.ok(list.type === 'clans' && list.forts.correntes?.tag === 'AAA' && list.forts.brumas === null);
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
  world.spawnFort('brumas');
  const hp = a.maxHp, dmg = a.bonus.dmg;
  clans.fortTaken('brumas', ca);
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

test('ilhas: o pedágio é 5% da caça do mar e não sai de quem caçou', async () => {
  const env = await setup(), { clans } = env;
  const a = await env.captain('Cobra'), ca = await clanWith(env, 'PED', a);
  clans.fortTaken('correntes', ca);
  for (let i = 0; i < 10; i++) clans.toll('correntes', 500, 2);
  clans.toll('tormenta', 99_999, 99);
  clans.tick();
  assert.deepEqual([env.snapOf(a)!.gold, env.snapOf(a)!.dobrao], [250, 1]);
  // a renda da hora traz dobrões; oficiais sacam
  const t0 = Date.now();
  clans.now = () => t0 + FORT.incomeEvery * 1000 + 5000;
  clans.tick();
  assert.equal(env.snapOf(a)!.dobrao, 1 + FORTS.correntes.income.dobrao!);
  assert.ok(env.snapOf(a)!.log.some((l) => /Pedágio da Fortaleza das Correntes: 250 de ouro e 1 dobrão/.test(l.text)));
  clans.withdraw(a, 0, 0, 5);
  assert.deepEqual([a.coins.dobrao, env.snapOf(a)!.dobrao], [5, 8]);
  await env.repo.saveClan((await env.repo.listClans())[0]!);
  assert.equal((await env.repo.listClans())[0]!.dobrao, 8);
  // uma caça de verdade no mar do forte rende pedágio inteiro ao caçador e a parte ao clã
  env.world.spawnFort('brumas');
  clans.now = Date.now;
  clans.fortTaken('brumas', ca);
  const b = await env.captain('Cacadora'), gold = env.snapOf(a)!.gold, m = env.world.spawnMonster('abissal', { x: 800, y: 1800 });
  Object.assign(b, { x: 600, y: 1800 }); m.hp = 1;
  const got: number[] = [], toll = env.world.shared.fortToll!;
  env.world.shared.fortToll = (s, g, d) => { got.push(g); toll(s, g, d); };
  engage(env.world, b, m.id); ticks(env.world, 2);
  assert.deepEqual(got, [b.gold]);
  clans.tick();
  assert.equal(env.snapOf(a)!.gold - gold, Math.floor(b.gold * FORT_PERKS.toll));
});

test('torres: cada posição tem preço em ouro ou pérolas, nível até 5, fica salva, e ilha sob ataque não constrói', async () => {
  const env = await setup();
  const { clans, captain, world, last } = env;
  const fort = world.spawnFort('brumas'), a = await captain('Aldo', 20);
  const ca = await clanWith(env, 'AAA', a), base = MONSTERS.forte_brumas;
  clans.buildTower(a, 'brumas', 1, 'defensiva');
  assert.match(last(a), /não é do seu clã/);
  clans.fortTaken('brumas', ca);
  clans.buildTower(a, 'brumas', 1, 'defensiva');
  assert.match(last(a), /O cofre não tem/);
  assert.equal(towerCost('brumas', 'vigia').pearls + towerCost('brumas', 'defensiva').pearls, 0, 'as simples custam ouro');
  assert.equal(towerCost('brumas', 'ofensiva').gold + towerCost('brumas', 'bastiao').gold, 0, 'as fortes custam pérolas');
  a.gold = 5_000_000; a.pearls = 90_000;
  clans.deposit(a, a.gold, a.pearls);
  const vault = () => { const c = env.snapOf(a)!; return [c.gold, c.pearls]; }, [g0, p0] = vault() as [number, number];
  clans.buildTower(a, 'brumas', 1, 'defensiva');
  clans.buildTower(a, 'brumas', 2, 'bastiao');
  assert.deepEqual(vault(), [g0 - towerCost('brumas', 'defensiva').gold, p0 - towerCost('brumas', 'bastiao').pearls]);
  const n = fort.npcs[1]!, spot = slotAt('brumas', 1);
  assert.deepEqual([n.x, n.y, n.maxHp], [spot.x, spot.y, Math.round(base.hp * TOWERS.defensiva.hp)]);
  ticks(world, 1);
  assert.deepEqual([n.x, n.y], [spot.x, spot.y], 'a torre fica em cima da ilha');
  clans.buildTower(a, 'brumas', 1, 'defensiva');
  assert.match(last(a), /já tem/);
  for (const bad of [-1, 8, 1.5, '1', null]) clans.buildTower(a, 'brumas', bad, 'vigia');
  assert.equal(fort.towers.filter(Boolean).length, 4);
  // nível: mais casco, sem curar a torre ferida; até o 5
  n.hp = n.maxHp / 2;
  const up = towerUpCost('brumas', { k: 'defensiva', l: 1 })!, g1 = vault()[0]!;
  clans.upgradeTower(a, 'brumas', 1);
  assert.equal(vault()[0], g1 - up.gold);
  assert.equal(n.maxHp, Math.round(base.hp * towerFx({ k: 'defensiva', l: 2 }).hp));
  assert.ok(Math.abs(n.hp / n.maxHp - 0.5) < 0.01);
  for (let i = 0; i < 4; i++) clans.upgradeTower(a, 'brumas', 1);
  assert.equal(fort.towers[1]!.l, TOWER.maxLevel);
  assert.match(last(a), /nível 5/);
  clans.upgradeTower(a, 'brumas', 3);
  assert.match(last(a), /Construa uma torre/);
  // sob ataque, nada de obras
  fort.quietT = 5;
  clans.buildTower(a, 'brumas', 5, 'vigia');
  assert.match(last(a), /sob ataque/);
  assert.equal(fort.towers[5], null);
  // fica salva ao religar
  const again = await setup(env.repo);
  assert.deepEqual(again.clans.forts.get('brumas')!.towers, fort.towers);
});

test('ilhas: uma por mar do Mar das Brumas em diante, com as torres em cima dela e livre das outras', () => {
  assert.deepEqual(FORT_KEYS.map((k) => FORTS[k].sea).sort(), MAP_KEYS.filter((k) => MAPS[k].persistent && !MAPS[k].raid && k !== 'principal').sort());
  for (const k of FORT_KEYS) {
    const f = FORTS[k], m = MAPS[f.sea], isle = m.islands.at(-1)!;
    assert.deepEqual([isle.x, isle.y, isle.r], [f.at.x, f.at.y, FORT.radius]);
    assert.equal(MONSTERS[f.monster].sea, f.sea);
    for (const o of m.islands.slice(0, -1)) assert.ok(Math.hypot(o.x - f.at.x, o.y - f.at.y) > o.r + FORT.radius + 120, k + ': dá para contornar');
    for (const p of m.passages) assert.ok(Math.hypot(p.x - f.at.x, p.y - f.at.y) > 1000, k + ': longe das passagens');
    assert.ok(Math.hypot(m.spawn.x - f.at.x, m.spawn.y - f.at.y) > 1000, k + ': longe da chegada');
    for (let i = 0; i < FORT.slots; i++) { const s = slotAt(k, i); assert.ok(Math.hypot(s.x - f.at.x, s.y - f.at.y) < FORT.radius); }
  }
});
