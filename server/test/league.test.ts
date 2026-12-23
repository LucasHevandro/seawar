import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DIVISIONS, GOLD_TIDE_MUL, LEAGUE, MISSIONS, MONSTERS, NO_UPGRADES, PEARL_RACE, PODIUM_PEARLS, AMMO, cannonSlots, eliteAt, eliteLevel, leagueEnd, leagueKey, newStanding, playerLevel, START_STOCK, TICK_RATE,
  CENTER, MAPS, REGATTA, courseLength, regattaCourse, regattaMedal, activeSlot, nextSlot, seasonEnd, seasonKey, type DivisionKey, type ServerMsg,
} from '@seawar/shared';
import { xpFor, testsAt } from './niveis.ts';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { EventService } from '../src/game/events.ts';
import { LeagueService } from '../src/game/league.ts';
import { World, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

/** Horário de Brasília → ms (dezembro de 2026; dia 14 é segunda-feira). */
const brt = (day: number, h: number, m = 0) => Date.UTC(2026, 11, day, h + 3, m);

test('semana da regata: começa segunda 00:00 em Brasília e dura uma semana', () => {
  assert.equal(seasonKey(brt(20, 12)), '2026-12-14'); // domingo
  assert.equal(seasonKey(brt(20, 23, 59)), '2026-12-14');
  assert.equal(seasonKey(brt(21, 0, 0)), '2026-12-21'); // segunda, meia-noite
  assert.equal(seasonKey(brt(14, 0, 30)), '2026-12-14');
  assert.equal(seasonEnd(brt(16, 10)), brt(21, 0));
});

test('mês da liga: vira no dia 1º em Brasília', () => {
  assert.equal(leagueKey(brt(31, 23, 59)), '2026-12');
  assert.equal(leagueKey(brt(32, 0, 0)), '2027-01');
  assert.equal(leagueEnd('2026-12'), brt(32, 0));
  assert.equal(leagueEnd('2026-11', 1), leagueEnd('2026-12'));
});

test('Nível de Elite: sobe com os pontos da carreira até o 20', () => {
  assert.equal(eliteLevel(0), 1);
  for (let n = 2; n <= 20; n++) { assert.equal(eliteLevel(eliteAt(n)), n); assert.equal(eliteLevel(eliteAt(n) - 1), n - 1); }
  assert.equal(eliteLevel(1e9), 20);
});

test('agenda de eventos em horário de Brasília', () => {
  assert.equal(activeSlot(brt(20, 12, 10))?.key, 'mare_dourada');
  assert.equal(activeSlot(brt(20, 12, 31)), null);
  assert.equal(activeSlot(brt(20, 22, 14))?.key, 'perolas');
  assert.equal(activeSlot(brt(20, 22, 16)), null);
  const n = nextSlot(brt(20, 13));
  assert.equal(n?.key, 'kraken');
  assert.equal(n?.start, brt(20, 15));
  assert.equal(nextSlot(brt(20, 23))?.start, brt(21, 12)); // depois do último, o primeiro de amanhã
});

async function setup() {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const notes = new Map<PlayerShip, string[]>();
  const announces: string[] = [];
  const online = new Map<number, PlayerShip>();
  const scores: [PlayerShip, number][] = [];
  const ref: { league?: LeagueService } = {};
  const note = (p: PlayerShip, t: string) => notes.set(p, [...(notes.get(p) ?? []), t]);
  const ev: WorldEvents = {
    near: () => {}, progress: () => {}, notify: (s, t) => note(s, t), to: () => {},
    broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); },
    score: (p, n) => { scores.push([p, n]); ref.league?.add(p, n); },
  };
  const world = new World(ev, false);
  world.rng = () => 0.5;
  const sent: ServerMsg[] = [];
  const league = ref.league = new LeagueService(repo, {
    online: (id) => online.get(id), onlineAll: () => [...online.values()],
    send: (p, m) => { if (m.type === 'notice') note(p, m.text); },
    broadcast: (m) => { sent.push(m); if (m.type === 'announce') announces.push(m.text); },
    changed: () => {}, restat: (p) => world.clanChanged(p), design: (p, k) => { world.addDesign(p, k); },
  });
  const events = new EventService({ seas: () => [world], home: () => world, broadcast: (m) => { sent.push(m); if (m.type === 'announce') announces.push(m.text); }, shared: world.shared });
  events.forcedSeason = null; // os testes da liga não dependem da temporada do calendário
  const captain = async (name: string, level = 12) => {
    const r = await auth.register(name, 'navegar1');
    if (!r.ok) throw new Error(r.error);
    const p = world.addPlayer({ accountId: r.account.id, name, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'],
      missions: { active: {}, done: [], tests: testsAt(level) }, gold: 0, kills: 0, deaths: 0, xp: xpFor(level), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
    p.level = playerLevel(p.xp, p.missions.tests);
    online.set(p.accountId, p);
    await league.onLogin(p);
    return p;
  };
  const last = (p: PlayerShip) => notes.get(p)?.at(-1) ?? '';
  return { repo, world, league, events, captain, announces, scores, online, sent, last };
}
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };

test('pontos de elite: munição de elite e almirantes; caça comum e missão não contam', async () => {
  const env = await setup();
  const { world, league, captain, last } = env;
  const p = await captain('Cacador');
  Object.assign(p, { x: 600, y: 1800 });
  const m = world.spawnMonster('abissal', { x: 800, y: 1800 }); m.hp = 1;
  engage(world, p, m.id); ticks(world, 2);
  Object.assign(p, { x: CENTER.x + 40, y: CENTER.y + 40 });
  world.commandMission(p, 'accept', 'primeira_cacada');
  p.missions.active.primeira_cacada = MISSIONS.primeira_cacada.goal.count;
  world.commandMission(p, 'claim', 'primeira_cacada');
  assert.equal(league.points(p.accountId), 0);
  // 1 ponto a cada tantas balas de elite
  Object.assign(p, { x: 600, y: 1800 });
  const t = world.spawnMonster('corsario', { x: 800, y: 1800 }); t.hp = t.maxHp = 1e9; t.def = { ...t.def, dmg: 0 };
  p.stock.brasa = 5000; p.ammo = 'brasa';
  p.eliteShots = LEAGUE.balls - p.bat.n;
  engage(world, p, t.id); ticks(world, 1);
  assert.ok(AMMO.brasa.elite);
  assert.equal(league.points(p.accountId), 1);
  assert.equal(p.eliteShots, 0);
  // almirante
  world.commandAttack(p, false); world.ships.delete(t.id);
  const a = world.spawnMonster('alm_farol', { x: 800, y: 1800 }); a.hp = 1; p.cooldown = 0;
  p.ammo = 'ferro'; engage(world, p, a.id); ticks(world, 2);
  assert.ok(a.dead);
  assert.equal(league.points(p.accountId), 1 + LEAGUE.admiral);
  league.add(p, LEAGUE.active - league.points(p.accountId));
  assert.match(last(p), /entrou na disputa da liga Bronze/);
  assert.deepEqual(await env.repo.leagueMine(league.season, p.accountId), { points: LEAGUE.active, days: 1 });
  assert.equal((await env.repo.leagueStanding(p.accountId)).elite, LEAGUE.active);
  // Nível de Elite 5 entrega o primeiro design
  league.add(p, eliteAt(5));
  assert.ok(p.designs.owned.includes('elite_cobre'));
});

test('dias ativos: cada dia com pontos conta uma vez', async () => {
  const env = await setup(), p = await env.captain('Constante');
  for (const d of [10, 10, 11, 13]) { env.league.now = () => brt(d, 12); env.league.add(p, 5); }
  assert.deepEqual(await env.repo.leagueMine(env.league.season, p.accountId), { points: 20, days: 3 });
});

test('fim do mês: o terço de cima ganha o bônus e sobe se cumprir a meta; os outros só recebem o prêmio', async () => {
  const env = await setup();
  const { league, captain, online, repo } = env;
  league.now = () => brt(20, 18);
  await league.load();
  const names = ['Um', 'Dois', 'Tres', 'Quatro', 'Cinco', 'Seis'], caps: PlayerShip[] = [];
  for (const n of names) caps.push(await captain(`Cap${n}`));
  const [a, b, c, , , f] = caps as [PlayerShip, PlayerShip, PlayerShip, PlayerShip, PlayerShip, PlayerShip];
  for (let day = 1; day <= 7; day++) { league.now = () => brt(day, 12); league.add(a, 60); if (day < 7) league.add(b, 60); }
  league.now = () => brt(20, 18);
  for (const [i, p] of caps.slice(2, 5).entries()) league.add(p, 200 - i * 10);
  league.add(f, LEAGUE.active - 1); // inativo: fora da conta e sem prêmio
  const snap = await league.snap(b);
  assert.deepEqual([snap.top[0]!.name, snap.active, snap.me], ['CapUm', 5, { points: 360, rank: 2, days: 6 }]);
  // C sai do jogo antes da virada
  online.delete(c.accountId); league.onLogout(c.accountId);
  const before = caps.map((p) => p.pearls), hp = a.maxHp, hpC = c.maxHp, guns = cannonSlots(a.gear.cn, a.model);
  league.now = () => brt(32, 0, 1);
  await league.tick();
  assert.equal(league.season, '2027-01');
  assert.equal(league.points(a.accountId), 0);
  const until = leagueEnd('2027-01');
  assert.deepEqual([a.league.div, a.league.buff], ['prata', { div: 'prata', until }]);
  assert.deepEqual([b.league.div, b.league.buff], ['bronze', { div: 'bronze', until }], 'seis dias: ganha o bônus, mas não sobe');
  assert.equal(a.pearls - before[0]!, DIVISIONS.bronze.pearls + PODIUM_PEARLS[0]);
  assert.equal(caps[3]!.pearls - before[3]!, DIVISIONS.bronze.pearls);
  assert.equal(caps[3]!.league.buff, undefined);
  assert.equal(f.pearls, before[5]);
  assert.ok(env.announces.some((t) => /liga de dezembro terminou! Campeão: CapUm/.test(t)));
  // o bônus vale no navio (o relógio do mar é outro nos testes)
  env.world.now = league.now; env.world.clanChanged(a);
  assert.equal(a.maxHp - hp, DIVISIONS.prata.buff.hull);
  assert.equal(cannonSlots(a.gear.cn, a.model) - guns, DIVISIONS.prata.buff.gun);
  assert.equal(a.bonus.elite, DIVISIONS.prata.buff.elite);
  assert.ok(Math.abs(a.bonus.dmg - DIVISIONS.prata.dmg) < 1e-9);
  // C recebe ao voltar, uma vez só
  assert.deepEqual([c.pearls, c.maxHp], [before[2], hpC]);
  online.set(c.accountId, c); await league.onLogin(c);
  assert.equal(c.pearls - before[2]!, DIVISIONS.bronze.pearls + PODIUM_PEARLS[2]);
  assert.deepEqual(await repo.takeLeagueRewards(c.accountId), []);
  assert.equal(await repo.closeSeason('2026-12', [], Date.now()), false);
  // o que estava nos slots emprestados volta ao depósito quando o mês acaba
  a.gear.cn.own.ferro = 60; env.world.commandEquip(a, { action: 'fill', cat: 'canhoes' });
  const full = a.bat.n;
  assert.equal(full, guns + DIVISIONS.prata.buff.gun);
  env.world.now = () => until + 1; ticks(env.world, 1.1);
  assert.equal(a.league.buff, undefined);
  assert.equal(a.bat.n, guns);
  assert.equal(a.gear.cn.own.ferro, 60, 'nenhum canhão se perde');
});

test('ligas de cima pedem nível: quem não tem fica, mas com o bônus', async () => {
  const env = await setup(), { league, captain, repo } = env;
  const put = async (p: PlayerShip, div: DivisionKey) => { await repo.closeSeason(`x${p.accountId}`, [], 1, [{ accountId: p.accountId, div }]); p.league = { ...newStanding(), div }; };
  league.now = () => brt(20, 18); await league.load();
  const a = await captain('Novo', 19), b = await captain('Velho', 50);
  await put(a, 'prata'); await put(b, 'ouro');
  for (let d = 1; d <= 7; d++) { league.now = () => brt(d, 12); league.add(a, 1000); league.add(b, 2000); }
  league.now = () => brt(32, 1); await league.tick();
  assert.deepEqual([a.league.div, a.league.buff?.div], ['prata', 'prata']);
  assert.deepEqual([b.league.div, b.league.buff?.div], ['almirantado', 'almirantado']);
  assert.equal(b.coins.dobrao, DIVISIONS.ouro.dobrao);
});

test('servidor desligado na virada: o mês antigo fecha ao ligar, e bônus de mês vencido não se liga', async () => {
  const env = await setup();
  const a = await env.captain('Antigo');
  env.online.delete(a.accountId); // fora do jogo: o prêmio espera na fila
  await env.repo.addLeaguePoints('2026-10', a.accountId, 200, '2026-10-07');
  env.league.now = () => brt(20, 10);
  await env.league.load();
  assert.deepEqual(await env.repo.openSeasons(), { months: [], weeks: [] });
  assert.equal((await env.repo.leagueStanding(a.accountId)).buff, undefined);
  assert.deepEqual((await env.repo.takeLeagueRewards(a.accountId)).map((r) => r.pearls), [DIVISIONS.bronze.pearls + PODIUM_PEARLS[0]]);
});

test('Maré Dourada dobra o ouro das caçadas enquanto dura', async () => {
  const env = await setup();
  const { world, events, captain } = env;
  events.now = () => brt(20, 12, 5);
  events.tick();
  assert.equal(events.active?.key, 'mare_dourada');
  assert.equal(world.shared.goldMul, GOLD_TIDE_MUL);
  const p = await captain('Dourado');
  Object.assign(p, { x: 600, y: 1800 });
  const rnd = Math.random; Math.random = () => 0.999;
  try {
    const m = world.spawnMonster('serpe', { x: 800, y: 1800 }); m.hp = 1;
    engage(world, p, m.id);
    ticks(world, 2);
    // dobra antes de arredondar: entre o máximo×2 e (máximo+1)×2
    assert.ok(p.gold >= MONSTERS.serpe.gold[1] * GOLD_TIDE_MUL && p.gold < (MONSTERS.serpe.gold[1] + 1) * GOLD_TIDE_MUL, String(p.gold));
  } finally { Math.random = rnd; }
  events.now = () => brt(20, 12, 31);
  events.tick();
  assert.equal(events.active, null);
  assert.equal(world.shared.goldMul, 1);
  assert.ok(env.announces.some((t) => /Maré Dourada terminou/.test(t)));
});

test('Caçada ao Kraken: ele sobe no horário, e afundar encerra a caçada antes da hora', async () => {
  const env = await setup();
  const { world, events, captain } = env;
  events.now = () => brt(20, 15, 1);
  events.tick();
  const k = [...world.ships.values()].find((o) => o.kind === 'npc' && o.def.event);
  assert.ok(k, 'o Kraken apareceu');
  const p = await captain('Arpoador', 20);
  Object.assign(p, { x: k!.x - 200, y: k!.y });
  k!.hp = 1;
  engage(world, p, k!.id);
  ticks(world, 2);
  assert.ok(k!.dead);
  assert.ok(p.pearls >= MONSTERS.kraken.pearls![0]);
  assert.equal(env.league.points(p.accountId), LEAGUE.boss);
  events.now = () => brt(20, 15, 2);
  events.tick();
  assert.equal(events.active, null);
  events.now = () => brt(20, 15, 3);
  events.tick();
  assert.equal(events.active, null, 'não recomeça no mesmo horário');
  assert.ok(!world.eventMonsterAlive());
  // sem ninguém afundar, ele volta ao fundo no fim
  events.now = () => brt(20, 21, 1);
  events.tick();
  assert.ok(world.eventMonsterAlive());
  events.now = () => brt(20, 21, 31);
  events.tick();
  assert.ok(![...world.ships.values()].some((o) => o.kind === 'npc' && o.def.event));
});

test('Corrida das Pérolas: baús pelo mar, quem passa por cima pega', async () => {
  const env = await setup();
  const { world, events, captain, last } = env;
  events.now = () => brt(16, 10); // longe da agenda: perto das 18h e das 22h a corrida de verdade começaria
  events.startNow('perolas');
  assert.equal(world.chests.length, PEARL_RACE.chestsPerSea);
  for (const c of world.chests) assert.ok(world.map.islands.every((is) => Math.hypot(c.x - is.x, c.y - is.y) > is.r), 'fora das ilhas');
  const p = await captain('Pegador');
  const c = world.chests[0]!;
  Object.assign(p, { x: c.x, y: c.y }); // em cima do baú (ao lado poderia cair numa ilha e ser empurrado)
  ticks(world, 0.2);
  assert.equal(world.chests.length, PEARL_RACE.chestsPerSea - 1);
  assert.ok(p.pearls >= PEARL_RACE.pearls[0]);
  assert.match(last(p), /Baú das pérolas/);
  assert.equal(env.league.points(p.accountId), 0, 'baú não vale ponto de elite');
  events.now = () => brt(16, 10, 16);
  events.tick();
  assert.equal(world.chests.length, 0);
});

test('Regata das Boias: larga e chega na boia do meio do mar, conta as boias na ordem e entra no ranking da semana', async () => {
  const env = await setup();
  const { world, league, captain, last } = env;
  const finished: [PlayerShip, number, number][] = [];
  world['ev'].regatta = (p, ms, len) => { finished.push([p, ms, len]); };
  const p = await captain('Velejador');
  Object.assign(p, { x: 600, y: 600 });
  world.commandRegatta(p, 'start');
  assert.match(last(p), /largada é na boia/);
  Object.assign(p, { x: CENTER.x, y: CENTER.y, destX: null, destY: null });
  world.commandRegatta(p, 'start');
  assert.ok(p.regatta, 'largou');
  const pts = p.regatta!.pts;
  assert.equal(pts.length, REGATTA.buoys);
  // pular a boia 1 não conta a 2
  Object.assign(p, pts[1]!); world.tick();
  assert.equal(p.regatta!.i, 0);
  const gold = p.gold;
  for (const b of pts) { Object.assign(p, { x: b.x, y: b.y, destX: null, destY: null }); world.tick(); }
  assert.equal(p.regatta, null);
  assert.equal(finished.length, 1);
  assert.ok(p.gold > gold, 'ouro na chegada');
  assert.match(last(p), /Chegada em/);
  // o ranking guarda só a melhor marca; melhorar com medalha dá pérolas
  const [, ms, len] = finished[0]!;
  const pearls = p.pearls;
  await league.regatta(p, ms, len);
  assert.equal(p.pearls - pearls, REGATTA.pearls[regattaMedal(ms / 1000, len)!]);
  await league.regatta(p, ms + 5000, len);
  assert.match(last(p), /continua/);
  assert.equal(p.pearls - pearls, REGATTA.pearls[regattaMedal(ms / 1000, len)!], 'tempo pior não paga de novo');
  const snap = await league.snap(p);
  assert.deepEqual(snap.regatta?.top.map((r) => r.ms), [ms]);
  assert.equal(snap.regatta?.me.rank, 1);
});

test('Regata das Boias: desistir, afundar ou estourar o tempo encerram a corrida', async () => {
  const { world, captain, last } = await setup();
  const p = await captain('Ligeiro');
  const start = () => { Object.assign(p, { x: CENTER.x, y: CENTER.y, destX: null, destY: null }); world.commandRegatta(p, 'start'); };
  start(); world.commandRegatta(p, 'stop');
  assert.equal(p.regatta, null);
  start(); p.regatta!.t = p.regatta!.lim; world.tick();
  assert.equal(p.regatta, null);
  assert.match(last(p), /tempo da regata acabou/);
});

test('Regata das Boias: os três primeiros da semana ganham pérolas quando a semana vira', async () => {
  const env = await setup();
  const { league, captain } = env;
  league.now = () => brt(20, 18);
  await league.load();
  const a = await captain('Proa'), b = await captain('Popa'), c = await captain('Quilha'), d = await captain('Mastro');
  const len = 99_999_999; // sem medalha: só o prêmio da semana conta
  await league.regatta(b, 61_000, len); await league.regatta(a, 60_000, len); await league.regatta(c, 70_000, len); await league.regatta(d, 80_000, len);
  const before = [a, b, c, d].map((p) => p.pearls);
  league.now = () => brt(21, 0, 1);
  await league.tick();
  assert.deepEqual([a, b, c, d].map((p, i) => p.pearls - before[i]!), [...REGATTA.prizes, 0]);
});

test('percurso da regata: repetível, longe das ilhas e terminando na largada', () => {
  const m = MAPS.principal;
  const a = regattaCourse('2026-12-21', { w: m.w, h: m.h, islands: m.islands, start: CENTER });
  assert.deepEqual(a, regattaCourse('2026-12-21', { w: m.w, h: m.h, islands: m.islands, start: CENTER }));
  assert.notDeepEqual(a, regattaCourse('2026-12-28', { w: m.w, h: m.h, islands: m.islands, start: CENTER }));
  assert.deepEqual(a.at(-1), { x: CENTER.x, y: CENTER.y });
  for (const b of a.slice(0, -1)) assert.ok(m.islands.every((is) => Math.hypot(b.x - is.x, b.y - is.y) >= is.r + REGATTA.islandGap));
  assert.ok(courseLength(a, CENTER) > 3000);
});
