import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, EDGE, SEA_KEYS, arrivalAt, passageAt, passageSide, CENTER, PVP, pvpReward, MINE, ROCKET, SHIELD, USE_COOLDOWN, MAX_ACTIVE_MISSIONS, MISSIONS, MONSTERS, MONSTER_KEYS, SHIP_MODELS, normalizeMissions, REPAIR, REPAIR_KIT, SHOP_ITEMS, START_STOCK, TICK_RATE,
  HARPOON, STORY_KEYS, storyNext, missionDef, BOARD, ADMIRAL, boardChance, boardDefense, SKILLS, GEM, parseGem, priceWith, skillCost, spentPoints,
  FORTS, FORT_KEYS, PARTY, partyShare, CANNONS, plainSalvo, salvoDmg, dmgMul, MAPS, BONUS, BONUS_MAPS, playerLevel, homeSea, type MapKey, type MissionKey, COMBAT, WARD, bigCrit, withArticle, rollSalvo, hitChance, type ServerMsg, missionBlock, rankFor, respawnWait, MAX_LEVEL, TESTS, testsFor, xpAt, xpStep, xpCap, admiralQuota, isBeast, MISSION_KEYS,
  RESPAWN_HP, RESPAWN_SAFE, DIVISIONS,
  MISSION_LOG_MAX } from '@seawar/shared';
import { xpFor } from './niveis.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

/** todo capitão começa na liga Bronze, que soma isto ao dano */
const BRONZE = DIVISIONS.bronze.dmg;
/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

function setup(populate = false) {
  const progressed: PlayerShip[] = [];
  const notices: string[] = [];
  const announces: string[] = [];
  const sent: [PlayerShip, ServerMsg][] = [];
  const exits: PlayerShip[] = [];
  const ev: WorldEvents = {
    near: () => {}, progress: (s) => progressed.push(s), notify: (_s, t) => notices.push(t), to: (s, m) => sent.push([s, m]),
    broadcast: (m) => { if (m.type === 'announce') announces.push(m.text); },
    exit: (s) => exits.push(s),
  };
  const world = new World(ev, populate);
  world.rng = () => 0.5; // salvas previsíveis: todas as balas acertam, nenhuma é crítica
  /** uma expedição ao Coração das Brumas ligada a este mundo (mesmos ids e grupos) */
  const brumas = () => new World(ev, false, MAPS.coracao, world.shared);
  return { world, progressed, notices, announces, sent, exits, brumas };
}
let nextAccount = 1;
const player = (w: World, name = 'A', xp = 0) =>
  w.addPlayer({ accountId: nextAccount++, name, pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop'], missions: { active: {}, done: [], tests: testsFor(playerLevel(xp, TESTS.length)) }, gold: 0, kills: 0, deaths: 0, xp,
                stock: { ...START_STOCK } });
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
/** Dois capitães num mar de combate livre, no alcance do ferro. */
function duel(w: World, level = 1) {
  Object.assign(w, { map: { ...w.map, pvp: true } });
  const a = player(w, 'A', xpAt(level)), b = player(w, 'B', xpAt(level));
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 600 + AMMO.ferro.range - 50, y: 1800 });
  return { a, b };
}

test('níveis: a curva da planilha e os pontos que cada nível rende', () => {
  assert.deepEqual([xpStep(1), xpStep(2), xpStep(5), xpStep(39)], [500, 2700, 25_800, 3_954_400]);
  assert.equal(xpAt(MAX_LEVEL), 46_699_500); // total da planilha
  for (let l = 1; l <= MAX_LEVEL; l++) {
    assert.equal(playerLevel(xpAt(l), TESTS.length), l);
    if (l > 1) { assert.equal(playerLevel(xpAt(l) - 1, TESTS.length), l - 1); assert.equal(rankFor(l) - rankFor(l - 1), l % 5 ? 1 : 4); }
  }
  assert.equal(rankFor(MAX_LEVEL), 64);
});

test('parar o ataque mantém o alvo mas não dispara', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  engage(world, a, b.id);
  world.commandAttack(a, false);
  ticks(world, 5);
  assert.equal(a.targetId, b.id);
  assert.equal(b.hp, b.maxHp);
  world.commandAttack(a, true);
 
  ticks(world, 3);
  assert.ok(b.hp < b.maxHp);
});

test('reparo: bloqueado em combate, recupera o casco e é interrompido por dano', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  a.hp = 40;
  a.combatT = REPAIR.combatLock;
  world.commandRepair(a);
  assert.equal(a.repairing, false);
  assert.match(notices.at(-1)!, /Em combate/);

  ticks(world, REPAIR.combatLock + 0.1);
  world.commandRepair(a);
  assert.equal(a.repairing, true);
  ticks(world, 2);
  assert.ok(a.hp > 40);

  engage(world, b, a.id);
  ticks(world, 2);
  assert.equal(a.repairing, false);
  assert.match(notices.join('|'), /interrompido/);
});

test('reparo termina com o casco cheio', () => {
  const { world, notices } = setup();
  const { a } = duel(world);
  a.hp = a.maxHp - 10;
  world.commandRepair(a);
  ticks(world, 3);
  assert.equal(a.hp, a.maxHp);
  assert.equal(a.repairing, false);
  assert.match(notices.at(-1)!, /concluído/);
});

test('afundar dá XP e subir de nível não mexe no casco', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  a.xp = xpAt(2) - 10; b.hp = 3000; b.ward = 0;
  const hpBefore = a.maxHp;
  engage(world, a, b.id);
  for (let i = 0; i < 30 * TICK_RATE && !b.dead; i++) world.tick();
  assert.equal(b.dead, true);
  assert.deepEqual([a.level, a.rank], [2, 2]);
  assert.equal(a.maxHp, hpBefore);
  assert.match(notices.join('|'), /Nível 2!/);
  assert.equal(a.attacking, false); // alvo afundou: ataque desliga
});

test('jogador nasce no meio do Mar do Farol; nos mares de combate livre, em qualquer ponto aberto', () => {
  const { world } = setup();
  for (let i = 0; i < 50; i++) { const s = player(world); assert.ok(Math.hypot(s.x - CENTER.x, s.y - CENTER.y) < 200); }
  const sea = new World((world as unknown as { ev: WorldEvents }).ev, false, MAPS.correntes, world.shared), far = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const s = player(sea);
    assert.ok(MAPS.correntes.islands.every((is) => Math.hypot(s.x - is.x, s.y - is.y) > is.r + 30));
    assert.ok(MAPS.correntes.passages.every((g) => Math.hypot(s.x - g.x, s.y - g.y) > g.r));
    far.add(`${Math.floor(s.x / 1500)},${Math.floor(s.y / 1500)}`);
  }
  assert.ok(far.size > 5, 'espalhados pelo mar');
});

test('navio anda até o destino', () => {
  const { world } = setup();
  const s = player(world);
  const goal = { x: s.x + 300, y: s.y };
  world.commandMove(s, goal.x, goal.y);
  for (let i = 0; i < 20 * 6; i++) world.tick();
  assert.ok(Math.hypot(s.x - goal.x, s.y - goal.y) < 20, `parou em ${s.x},${s.y}`);
});

test('PvP: afundar outro capitão dá recompensa pelo posto dele, uma vez a cada intervalo', () => {
  const { world, progressed, notices } = setup();
  const { a, b } = duel(world);
  const sinkB = () => {
    Object.assign(b, { x: a.x + AMMO.ferro.range - 50, y: a.y }); b.hp = 3000; b.ward = 0;
    engage(world, a, b.id);
    for (let i = 0; i < 40 * TICK_RATE && !b.dead; i++) world.tick();
    assert.equal(b.dead, true);
    ticks(world, 6 + RESPAWN_SAFE); // b renasce e perde a proteção
  };
  sinkB();
  const r = pvpReward(b.rank);
  assert.equal(a.kills, 1);
  assert.equal(a.pvpKills, 1);
  assert.equal(a.gold, r.gold);
  assert.equal(b.deaths, 1);
  assert.ok(progressed.includes(a) && progressed.includes(b));
  assert.ok(notices.some((t) => /foi afundado pelo capitão A/.test(t)));

  sinkB(); // logo de novo: abate conta, recompensa não
  assert.equal(a.kills, 2);
  assert.equal(a.pvpKills, 1);
  assert.equal(a.gold, r.gold);
  assert.match(notices.join('|'), /Sem recompensa/);
});

test('PvP: Farol e Brumas são de paz; das Correntes em diante vale qualquer diferença de nível, em todo lugar', () => {
  const { world, notices } = setup();
  assert.equal(MAPS.principal.pvp, false);
  for (const k of SEA_KEYS) assert.equal(MAPS[k].pvp, MAPS[k].minLevel >= 10, k);
  const a = player(world, 'A', xpAt(40)), b = player(world, 'B', xpAt(40));
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 900, y: 1800 });
  world.commandTarget(a, b.id);
  assert.equal(notices.length, 0); // selecionar não dá bronca
  world.commandAttack(a, true);
  assert.equal(a.attacking, false);
  assert.match(notices.at(-1)!, /No Mar do Farol capitães não se enfrentam/);

  const sea = new World((world as unknown as { ev: WorldEvents }).ev, false, MAPS.correntes, world.shared);
  sea.rng = () => 0.5;
  const forte = player(sea, 'Forte', xpAt(40)), novo = player(sea, 'Novo', xpAt(10));
  Object.assign(forte, { x: 600, y: 1200 }); Object.assign(novo, { x: 600 + AMMO.ferro.range - 50, y: 1200 });
  engage(sea, forte, novo.id);
  ticks(sea, 1.5);
  assert.ok(novo.hp < novo.maxHp, 'nível 40 contra nível 10');
});

test('PvP: mina não fere capitães no mar de paz', () => {
  const { world } = setup();
  const owner = player(world, 'Dono', xpFor(5)), novato = player(world, 'Novato');
  Object.assign(owner, { x: 600, y: 1800, angle: 0 });
  world.commandUse(owner, 'mina');
  const m = world.mines[0]!;
  Object.assign(owner, { x: 300, y: 1800 });
  ticks(world, MINE.arm + 0.1);
  Object.assign(novato, { x: m.x, y: m.y });
  world.tick();
  assert.equal(world.mines.length, 0); // explodiu
  assert.equal(novato.hp, novato.maxHp);
});

test('atacar só vale no alcance: de longe nada acontece, e o navio nunca vai atrás do alvo', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world), R = AMMO.ferro.range;
  b.x = a.x + R + 40;
  engage(world, a, b.id);
  assert.equal(a.attacking, false);
  assert.equal(notices.length, 0);
  ticks(world, 2);
  assert.deepEqual([a.x, a.y, a.destX, b.hp], [600, 1800, null, b.maxHp]);
  // no alcance, atira
  b.x = a.x + R - 40;
  world.commandAttack(a, true);
  assert.equal(a.attacking, true);
  ticks(world, 1.5);
  assert.ok(b.hp < b.maxHp);
  // o alvo se afastou: os canhões esperam, o navio não se mexe
  b.x = a.x + R + 200;
  ticks(world, 2); // o que já estava no ar chega
  const hp = b.hp;
  ticks(world, 4);
  assert.equal(b.hp, hp);
  assert.deepEqual([a.x, a.y, a.destX], [600, 1800, null]);
  // monstro: vale o alcance do arpão, menor que o dos canhões
  const m = world.spawnMonster('abissal', { x: a.x + HARPOON.range + 30, y: a.y });
  engage(world, a, m.id);
  assert.equal(a.attacking, false);
  m.x = a.x + HARPOON.range - 30;
  world.commandAttack(a, true);
  assert.equal(a.attacking, true);
});

// ---------- loja ----------
test('loja: compra em qualquer lugar do mar, com ouro suficiente', () => {
  const { world, notices } = setup();
  const s = player(world);
  const corrente = SHOP_ITEMS.find((i) => i.key === 'corrente')!;
  s.gold = corrente.price * 2 - 1;
  world.commandBuy(s, 'corrente', 2);
  assert.match(notices.at(-1)!, /insuficiente/);
  assert.equal(s.stock.corrente, START_STOCK.corrente);

  world.commandBuy(s, 'corrente', 1);
  assert.equal(s.stock.corrente, START_STOCK.corrente + corrente.pack);
  assert.equal(s.gold, corrente.price - 1);

  Object.assign(s, { x: 600, y: 1800 }); // longe do meio do mar também
  s.gold = 1000;
  world.commandBuy(s, 'corrente', 999); // acima do limite por compra: ignorado
  assert.equal(s.gold, 1000);
});

test('bônus de dano soma ao tiro', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  a.bonus.dmg = 0.3;
  b.ward = b.maxWard = 0; // só o casco
  engage(world, a, b.id);
  ticks(world, 1.5); // um tiro
  assert.ok(Math.abs(b.maxHp - b.hp - plainSalvo(a.bat) * 1.3) < 1e-6, `dano ${b.maxHp - b.hp}`);
});

test('munição especial: uma bala por canhão; no fim do estoque só parte dispara, e volta ao ferro', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  b.maxHp = b.hp = 1e6; b.ward = 0;
  b.x = a.x + AMMO.corrente.range - 50; // corrente alcança menos que o ferro
  a.stock.corrente = 25; // a chalupa tem 20 canhões
  world.commandAmmo(a, 'corrente');
  assert.equal(a.ammo, 'corrente');
  engage(world, a, b.id);
  ticks(world, 1.5);
  assert.equal(a.stock.corrente, 5);
  assert.equal(b.slowTo, AMMO.corrente.slowTo);
  const hp = b.hp;
  ticks(world, 7);
  assert.ok(Math.abs(hp - b.hp - 5 * (CANNONS.ferro.dmg + AMMO.corrente.dmg) * (1 + BRONZE)) < 1e-6, 'cinco canhões na segunda salva');
  ticks(world, 7);
  assert.equal(a.stock.corrente, 0);
  assert.equal(a.ammo, 'ferro');
  assert.match(notices.join('|'), /Acabaram/);
  world.commandAmmo(a, 'corrente'); // sem estoque: recusa
  assert.equal(a.ammo, 'ferro');
});

test('kit de reparo cura em combate e tem recarga', () => {
  const { world, notices } = setup();
  const { a } = duel(world);
  a.hp = 20; a.combatT = REPAIR.combatLock;
  const kits = a.stock.kit;
  world.commandUse(a, 'kit');
  assert.equal(a.hp, Math.min(a.maxHp, 20 + a.maxHp * REPAIR_KIT.heal));
  assert.equal(a.stock.kit, kits - 1);
  a.hp = 20;
  world.commandUse(a, 'kit');
  assert.equal(a.hp, 20);
  assert.match(notices.at(-1)!, /recarga/);
  ticks(world, REPAIR_KIT.cooldown + 0.1);
  world.commandUse(a, 'kit');
  assert.ok(a.hp > 20);
});

// ---------- criaturas ----------
test('cada criatura nasce no seu mar, na quantidade definida', () => {
  const { world } = setup(true);
  const npcs = [...world.ships.values()].filter((s) => s.kind === 'npc');
  for (const k of MONSTER_KEYS) {
    const mine = npcs.filter((s) => s.kind === 'npc' && s.type === k);
    // as criaturas dos outros mares vivem lá, não no mar inicial; piratas vêm em frotas
    const def = MONSTERS[k], here = (def.sea ?? 'principal') === 'principal';
    if (def.pirate) {
      if (!here) assert.equal(mine.length, 0, k);
      if (here) assert.ok(mine.length >= def.count * def.pirate.fleet[0] && mine.length <= def.count * def.pirate.fleet[1], k);
    } else if (def.fort) assert.equal(mine.length, here ? FORT_KEYS.filter((f) => FORTS[f].sea === 'principal').length : 0, k); // os fortes do mar usam a mesma criatura
    else assert.equal(mine.length, here ? def.count : 0, k);
  }
  assert.ok(world.bossT > 0 && world.bossT < Infinity); // o chefão está agendado
});

test('saque da criatura vai para quem afundou', () => {
  const { world, notices } = setup();
  const p = player(world);
  Object.assign(p, { x: 600, y: 1800 });
  const m = world.spawnMonster('abissal', { x: 600 + HARPOON.range - 30, y: 1800 });
  m.hp = 1;
  const rnd = Math.random;
  Math.random = () => 0; // todo saque cai, valores mínimos
  try {
    const stock = { ...p.stock };
    engage(world, p, m.id);
    ticks(world, 1.5);
    assert.equal(m.dead, true);
    assert.equal(p.gold, MONSTERS.abissal.gold[0]);
    assert.equal(p.xp, MONSTERS.abissal.xp[0]);
    for (const d of MONSTERS.abissal.loot) assert.equal(p.stock[d.item], stock[d.item] + d.min);
    assert.match(notices.join('|'), /Saque: .*ouro/);
  } finally { Math.random = rnd; }
});

test('chefão: aparece por evento, divide a recompensa pelo dano e não renasce no lugar', () => {
  const { world, announces } = setup();
  world.bossT = 0.01;
  world.tick();
  const boss = [...world.ships.values()].find((s): s is NpcShip => s.kind === 'npc' && !!s.def.boss)!;
  assert.ok(boss);
  assert.match(announces[0]!, /emergiu/);
  assert.ok(world.bossT > 0); // próximo já agendado

  const a = player(world, 'A'), b = player(world, 'B'), c = player(world, 'C');
  boss.dmgBy.set(a.id, 1500).set(b.id, 650).set(c.id, 50); // C não chega a 5%
  boss.hp = 1;
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(boss, { x: 800, y: 1800 });
  engage(world, a, boss.id);
  ticks(world, 1.5);
  assert.equal(boss.dead, true);
  assert.ok(a.gold > b.gold && b.gold > 0);
  assert.equal(c.gold, 0);
  assert.match(announces.at(-1)!, /afundou/);
  ticks(world, 4);
  assert.equal(world.ships.has(boss.id), false);
});

test('monstro: parado, não revida e só o arpão o fere', () => {
  const { world, notices } = setup();
  const p = player(world);
  Object.assign(p, { x: 600, y: 1800 });
  const m = world.spawnMonster('brasa', { x: 800, y: 1800 });
  m.hp = m.maxHp = 1e6;
  ticks(world, 5);
  engage(world, p, m.id);
  ticks(world, 5);
  assert.deepEqual([m.x, m.y, m.targetId], [800, 1800, null]);
  assert.equal(p.hp, p.maxHp);
  const hp = m.hp;
  assert.ok(hp < m.maxHp, 'o arpão fere');
  assert.ok(p.cooldown <= 0, 'os canhões ficam calados');
  world.commandAttack(p, false);
  ticks(world, 1);
  const still = m.hp;
  for (const src of ['ferro', 'brasa', 'foguete', 'mina'] as const) (world as unknown as { damage: (t: NpcShip, n: number, by: number, a: string) => void }).damage(m, 500, p.id, src);
  assert.equal(m.hp, still);
  const rockets = p.stock.foguete;
  world.commandUse(p, 'foguete');
  assert.match(notices.at(-1)!, /só o arpão/);
  assert.equal(p.stock.foguete, rockets);
  // deixado em paz, se recupera
  ticks(world, 45);
  assert.equal(m.hp, m.maxHp);
  assert.equal(m.dmgBy.size, 0);
});

test('navio: só revida se atacado, persegue e desiste quando o capitão some', () => {
  const { world } = setup();
  const p = player(world);
  Object.assign(p, { x: 600, y: 1800 });
  const [c] = world.spawnFleet('corsario', { x: 800, y: 1800 }, 1);
  c!.hp = c!.maxHp = 1e6; c!.wanderT = 1e9;
  ticks(world, 5);
  assert.equal(c!.targetId, null);
  assert.equal(p.hp, p.maxHp);
  const harpoons = p.stock.arpao;
  engage(world, p, c!.id);
  ticks(world, 2);
  assert.equal(c!.targetId, p.id);
  assert.equal(p.stock.arpao, harpoons, 'arpão não vai em navio');
  Object.assign(p, { x: 600, y: 5000 }); world.commandTarget(p, null);
  ticks(world, 0.2);
  assert.equal(c!.targetId, null);
});

test('navios vagam pelo mar todo, dentro do limite; monstros não saem do lugar', () => {
  const { world } = setup(true);
  const npcs = [...world.ships.values()].filter((s): s is NpcShip => s.kind === 'npc' && !s.def.fort);
  const start = new Map(npcs.map((s) => [s.id, { x: s.x, y: s.y }])), roam = new Map<number, number>();
  for (let i = 0; i < 240; i++) {
    ticks(world, 1);
    for (const s of npcs) {
      if (!s.def.pirate) continue;
      roam.set(s.id, Math.max(roam.get(s.id) ?? 0, Math.hypot(s.x - start.get(s.id)!.x, s.y - start.get(s.id)!.y)));
      assert.ok(s.x >= 40 && s.y >= 40 && s.x <= world.map.w - 40 && s.y <= world.map.h - 40);
    }
  }
  const moved = (s: NpcShip) => Math.hypot(s.x - start.get(s.id)!.x, s.y - start.get(s.id)!.y);
  assert.ok(npcs.filter((s) => !s.def.pirate).every((s) => moved(s) === 0));
  assert.ok([...roam.values()].filter((d) => d > 1500).length > roam.size / 2, 'a maioria atravessou boa parte do mar');
});

test('monstros nascem afastados uns dos outros', () => {
  for (const key of ['principal', 'correntes', 'eclipse'] as const) {
    const sea = new World((setup().world as unknown as { ev: WorldEvents }).ev, true, MAPS[key]);
    const m = [...sea.ships.values()].filter((s): s is NpcShip => s.kind === 'npc' && !s.def.pirate && !s.def.fort);
    const near = m.map((a) => Math.min(...m.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
    assert.ok(Math.min(...near) > 220, `${key}: ${Math.min(...near)}`);
  }
});

test('clicar só marca o alvo: nada dispara nem persegue até mandar atacar', () => {
  const { world } = setup();
  const p = player(world);
  Object.assign(p, { x: 600, y: 1800 });
  const m = world.spawnMonster('serpe', { x: 750, y: 1800 }), [c] = world.spawnFleet('corsario', { x: 600, y: 2000 }, 1);
  c!.wanderT = 1e9; m.hp = m.maxHp = c!.hp = c!.maxHp = 1e6;
  const stock = p.stock.arpao;
  for (const o of [m, c!]) {
    world.commandTarget(p, o.id);
    ticks(world, 3);
    assert.equal(p.targetId, o.id);
    assert.deepEqual([p.attacking, p.x, p.y, o.hp, p.stock.arpao], [false, 600, 1800, 1e6, stock]);
  }
  world.commandAttack(p, true);
  ticks(world, 2);
  assert.ok(c!.hp < 1e6);
  world.commandTarget(p, c!.id); // clicar de novo no mesmo alvo não cessa o fogo
  assert.equal(p.attacking, true);
  world.commandTarget(p, m.id); // outro alvo: espera nova ordem
  assert.equal(p.attacking, false);
});

test('arpão alcança menos que qualquer munição de canhão', () => {
  for (const [k, a] of Object.entries(AMMO)) if (k !== 'arpao') assert.ok(a.range > HARPOON.range, k);
});

test('navio contorna as ilhas sem encostar nem ficar preso, em todos os mares', () => {
  for (const key of Object.keys(MAPS) as MapKey[]) {
    const sea = new World((setup().world as unknown as { ev: WorldEvents }).ev, false, MAPS[key]);
    const p = player(sea, key);
    for (const is of MAPS[key].islands) for (const [a, off] of [[0, 0], [1.3, 0.2], [2.6, -0.4], [4.4, 0.7]] as const) {
      // de um lado ao outro da ilha, passando pelo meio ou perto dele
      const R = is.r + 130, from = { x: is.x + Math.cos(a) * R, y: is.y + Math.sin(a) * R }, to = { x: is.x - Math.cos(a + off) * R, y: is.y - Math.sin(a + off) * R };
      if ([from, to].some((q) => q.x < 60 || q.y < 60 || q.x > MAPS[key].w - 60 || q.y > MAPS[key].h - 60)) continue;
      Object.assign(p, { ...from, angle: Math.atan2(is.y - from.y, is.x - from.x), vx: 0, vy: 0 });
      sea.commandMove(p, to.x, to.y);
      let near = Infinity, t = 0, path = 0, turn = 0;
      for (; p.destX != null && t < 60; t += 1 / TICK_RATE) {
        const o = { x: p.x, y: p.y, a: p.angle };
        sea.tick();
        path += Math.hypot(p.x - o.x, p.y - o.y); near = Math.min(near, Math.hypot(p.x - is.x, p.y - is.y));
        if (t > 1.5) turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(p.angle - o.a), Math.cos(p.angle - o.a))) * TICK_RATE);
      }
      const at = `${key} ilha ${Math.round(is.x)},${Math.round(is.y)} rumo ${a}`;
      assert.equal(p.destX, null, `${at}: não chegou`);
      assert.ok(near > is.r + 31, `${at}: raspou na praia (${near - is.r})`);
      assert.ok(path < Math.PI * R * 1.1, `${at}: volta longa demais`);
      assert.ok(turn < 2.9, `${at}: guinada brusca`);
    }
    // clique no meio da ilha: para na praia, do lado de onde veio
    const is = MAPS[key].islands[0]!;
    Object.assign(p, { x: is.x + is.r + 200, y: is.y, vx: 0, vy: 0 });
    sea.commandMove(p, is.x, is.y);
    ticks(sea, 12);
    assert.equal(p.destX, null);
    assert.ok(p.x > is.x + is.r + 31 && Math.abs(p.y - is.y) < 40, key);
  }
});


// ---------- estaleiro ----------
test('estaleiro: comprar exige nível e ouro; troca só fora de combate e mantém o casco proporcional', () => {
  const { world, notices } = setup();
  const p = player(world);
  const brig = SHIP_MODELS.bergantim;
  Object.assign(p, { x: CENTER.x, y: CENTER.y });

  p.gold = brig.price.gold! * 2;
  world.commandBuyShip(p, 'bergantim'); // nível 1: recusado
  assert.equal(p.model, 'sloop');
  assert.match(notices.at(-1)!, /requer nível 12/);

  p.xp = xpAt(brig.level); p.level = brig.level; p.rank = rankFor(p.level);
  p.pearls = brig.price.pearls!; p.gold = brig.price.gold! - 1;
  world.commandBuyShip(p, 'bergantim');
  assert.equal(p.model, 'sloop');
  assert.match(notices.at(-1)!, /faltam 1/);

  p.gold = brig.price.gold!; p.pearls = 0;
  world.commandBuyShip(p, 'bergantim');
  assert.match(notices.at(-1)!, /faltam 4500 pérolas/);
  p.pearls = brig.price.pearls!;
  p.hp = p.maxHp / 2;
  world.commandBuyShip(p, 'bergantim');
  assert.deepEqual([p.gold, p.pearls], [0, 0]);
  assert.equal(p.model, 'bergantim');
  assert.deepEqual(p.fleet, ['sloop', 'bergantim']);
  assert.equal(p.maxHp, brig.hp); // o posto não dá casco
  assert.ok(Math.abs(p.hp / p.maxHp - 0.5) < 0.02);
  assert.equal(p.bat.n, 20, 'os canhões vão junto; os outros slots esperam peças');

  world.commandSwitchShip(p, 'sloop'); // de volta à chalupa, sem pagar de novo
  assert.equal(p.model, 'sloop');
  world.commandBuyShip(p, 'bergantim');
  assert.equal(p.model, 'bergantim');
  assert.equal(p.gold, 0);

  p.combatT = 5; // em combate não troca
  world.commandSwitchShip(p, 'sloop');
  assert.equal(p.model, 'bergantim');
  world.commandSwitchShip(p, 'galeao');
  assert.equal(p.model, 'bergantim');
});

// ---------- missões ----------
test('missões: aceitar em qualquer lugar, contar abates do tipo certo e receber uma vez', () => {
  const { world, notices } = setup();
  const p = player(world);
  const kill = (type: 'serpe' | 'abissal') => {
    const m = world.spawnMonster(type, { x: p.x + 200, y: p.y });
    m.hp = 1;
    engage(world, p, m.id);
    p.harpoonCd = 0;
    for (let i = 0; i < 40 && !m.dead; i++) world.tick();
    assert.equal(m.dead, true);
  };

  Object.assign(p, { x: 600, y: 1800 });
  world.commandMission(p, 'accept', 'primeira_cacada');
  world.commandMission(p, 'accept', 'contrato_correntes'); // nível 2: recusado
  assert.deepEqual(p.missions.active, { primeira_cacada: 0 });

  Object.assign(p, { x: 600, y: 1800 });
  kill('abissal'); // tipo errado
  assert.equal(p.missions.active.primeira_cacada, 0);
  const goal = MISSIONS.primeira_cacada.goal.count;
  for (let i = 0; i < goal - 1; i++) kill('serpe');
  world.commandMission(p, 'claim', 'primeira_cacada'); // ainda não cumprida
  kill('serpe'); kill('serpe'); // passa do objetivo: fica no teto
  assert.equal(p.missions.active.primeira_cacada, goal);
  assert.ok(notices.some((t) => /Missão cumprida: Primeira caçada/.test(t)));

  Object.assign(p, { x: CENTER.x, y: CENTER.y });
  const gold = p.gold, xp = p.xp, chain = p.stock.corrente;
  world.commandMission(p, 'claim', 'primeira_cacada');
  assert.equal(p.gold, gold + MISSIONS.primeira_cacada.reward.gold);
  assert.equal(p.xp, xp + MISSIONS.primeira_cacada.reward.xp);
  assert.equal(p.stock.corrente, chain + 400);
  const { log, ...rest } = p.missions;
  assert.deepEqual(rest, { active: {}, done: ['primeira_cacada'], tests: 0, prog: [] });
  assert.deepEqual(log!.map((x) => [x.k, x.x]), [['primeira_cacada', undefined]]);
  world.commandMission(p, 'accept', 'primeira_cacada'); // jornada não repete
  assert.deepEqual(p.missions.active, {});

  world.commandMission(p, 'accept', 'contrato_coralinas'); // contrato repete
  (p.missions.active as Record<string, number>).contrato_coralinas = MISSIONS.contrato_coralinas.goal.count;
  world.commandMission(p, 'claim', 'contrato_coralinas');
  world.commandMission(p, 'accept', 'contrato_coralinas');
  assert.equal((p.missions.active as Record<string, number>).contrato_coralinas, 0);
  assert.deepEqual(p.missions.done, ['primeira_cacada']);

  assert.ok(p.missions.at!.contrato_coralinas! > 0, 'guarda quando foi aceita');
  world.commandMission(p, 'abandon', 'contrato_coralinas');
  assert.deepEqual(p.missions.active, {});
  assert.equal(p.missions.at, undefined);
  assert.deepEqual(p.missions.log!.map((x) => [x.k, x.x]), [['contrato_coralinas', 1], ['contrato_coralinas', undefined], ['primeira_cacada', undefined]]);
  assert.deepEqual(normalizeMissions(JSON.parse(JSON.stringify(p.missions))).log, p.missions.log);
  assert.equal(normalizeMissions({ active: {}, done: [], log: [{ k: 'nada', t: 1 }, { k: 'primeira_cacada', t: 'x' }, 3] }).log, undefined);
  for (let i = 0; i < 50; i++) { world.commandMission(p, 'accept', 'contrato_coralinas'); world.commandMission(p, 'abandon', 'contrato_coralinas'); }
  assert.equal(p.missions.log!.length, MISSION_LOG_MAX);
});

test('missões: no máximo três ativas; dados do banco são corrigidos', () => {
  const { world } = setup();
  const p = player(world, 'A', xpFor(12));
  Object.assign(p, { x: CENTER.x, y: CENTER.y });
  for (const k of ['primeira_cacada', 'mar_aberto', 'fogo_horizonte', 'lenda_leviata'] as const) world.commandMission(p, 'accept', k);
  assert.equal(Object.keys(p.missions.active).length, MAX_ACTIVE_MISSIONS);
  assert.equal(p.missions.active.lenda_leviata, undefined);

  assert.deepEqual(normalizeMissions({ active: { mar_aberto: 99, nada: 3, contrato_brasas: -2 }, done: ['primeira_cacada', 'contrato_brasas', 'x'] }),
    { active: { mar_aberto: MISSIONS.mar_aberto.goal.count, contrato_brasas: 0 }, done: ['primeira_cacada'], tests: 0, prog: [] });
  assert.deepEqual(normalizeMissions('lixo'), { active: {}, done: [], tests: 0, prog: [] });
  assert.deepEqual(normalizeMissions({ tests: 99, prog: [3, 'x', 8] }), { active: {}, done: [], tests: 8, prog: [3, 0] });
});

// ---------- consumíveis ----------
test('mina: arma, explode perto de inimigo, poupa o dono e dá a recompensa', () => {
  const { world } = setup();
  const p = player(world);
  Object.assign(p, { x: 600, y: 1800, angle: 0 });
  world.commandUse(p, 'mina');
  assert.equal(world.mines.length, 1);
  assert.equal(p.stock.mina, START_STOCK.mina - 1);
  world.commandUse(p, 'mina'); // recarga
  assert.equal(world.mines.length, 1);
  const mine = world.mines[0]!;
  const npc = world.spawnMonster('corsario', { x: mine.x + 20, y: mine.y });
  npc.hp = 1; npc.cooldown = 99; npc.heldT = 99; // não atira: assim só a mina pode ferir o dono
  world.tick(); // ainda desarmada: o dono e o pirata estão perto, nada explode
  assert.equal(world.mines.length, 1);
  ticks(world, MINE.arm + 0.2);
  assert.equal(world.mines.length, 0);
  assert.equal(npc.dead, true);
  assert.equal(p.hp, p.maxHp); // o dono não se fere
  assert.ok(p.gold > 0);       // abate pela mina conta para o dono
});

test('foguete: precisa de alvo no alcance e não usa a recarga dos canhões', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  world.commandUse(a, 'foguete');
  assert.match(notices.at(-1)!, /Escolha um alvo/);
  assert.equal(a.stock.foguete, START_STOCK.foguete);

  engage(world, a, b.id); a.attacking = false;
  b.ward = b.maxWard = 0; // só o casco
  world.commandUse(a, 'foguete');
  assert.equal(a.stock.foguete, START_STOCK.foguete - 1);
  ticks(world, 1);
  assert.equal(b.hp, b.maxHp - ROCKET.salvos * plainSalvo(a.bat));

  Object.assign(b, { x: a.x, y: a.y - ROCKET.range - 50 });
  ticks(world, USE_COOLDOWN.foguete);
  world.commandUse(a, 'foguete');
  assert.match(notices.at(-1)!, /longe demais/);
  assert.equal(a.stock.foguete, START_STOCK.foguete - 1);
});

test('escudo: metade do dano enquanto dura', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  b.ward = b.maxWard = 0; // só o casco
  world.commandUse(b, 'escudo');
  assert.equal(b.stock.escudo, START_STOCK.escudo - 1);
  engage(world, a, b.id);
  ticks(world, 1);
  assert.ok(Math.abs(b.hp - (b.maxHp - plainSalvo(a.bat) * (1 + BRONZE) * SHIELD.pass)) < 1e-6, `casco ${b.hp}`);
  world.commandUse(b, 'escudo'); // acabou o estoque
  ticks(world, SHIELD.time);
  assert.equal(b.shieldT, 0);
});

test('no Mar do Farol, criatura fraca ou forte aparece em qualquer parte do mapa', () => {
  const { world } = setup(true);
  const { w, h } = world.map;
  for (const k of ['serpe', 'abissal'] as const) {
    const quarters = new Set<string>(); let middle = 0, border = 0;
    for (let i = 0; i < 300; i++) {
      const p = world.freeSpot(1), d = Math.hypot(p.x - CENTER.x, p.y - CENTER.y);
      quarters.add(`${p.x < w / 2}${p.y < h / 2}`);
      if (d < 1900) middle++; else if (d > 3400) border++;
    }
    assert.equal(quarters.size, 4);
    assert.ok(middle > 10 && border > 10, `meio ${middle}, borda ${border}`);
    // e as que nascem com o mar não ficam coladas
    const list = [...world.ships.values()].filter((o): o is NpcShip => o.kind === 'npc' && o.type === k);
    assert.equal(list.length, MONSTERS[k].count);
    const gap = Math.min(...list.map((a) => Math.min(...list.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y)))));
    assert.ok(gap > 150, `${k} amontoadas: ${gap}`);
  }
});

// ---------- grupo de caça ----------
/** Forma um grupo com o primeiro capitão como líder. */
function party(world: World, sent: [PlayerShip, ServerMsg][], ...ships: PlayerShip[]) {
  const [lead, ...rest] = ships;
  for (const s of rest) {
    world.commandPartyInvite(lead!, s.id);
    assert.ok(sent.some(([to, m]) => to === s && m.type === 'partyInvite' && m.from === lead!.id));
    world.commandPartyAnswer(s, lead!.id, true);
  }
}

test('grupo: convite, limite, saída e troca de líder', () => {
  const { world, sent, notices } = setup();
  const [a, b, c, d, e, x] = ['A', 'B', 'C', 'D', 'E', 'X'].map((n) => player(world, n));
  party(world, sent, a!, b!, c!, d!, x!);
  assert.equal(world.partyOf(a!).length, PARTY.max);
  assert.ok(a!.partyId != null && [b, c, d, x].every((s) => s!.partyId === a!.partyId));

  world.commandPartyInvite(a!, e!.id);
  assert.match(notices.at(-1)!, new RegExp(`já tem ${PARTY.max}`));
  world.commandPartyInvite(b!, e!.id); // não é líder
  assert.match(notices.at(-1)!, /Só o líder/);
  world.commandPartyLeave(x!);

  // recusar e convite vencido
  world.commandPartyLeave(d!);
  world.commandPartyInvite(a!, e!.id);
  world.commandPartyAnswer(e!, a!.id, false);
  assert.equal(e!.partyId, null);
  world.commandPartyInvite(a!, e!.id);
  ticks(world, PARTY.inviteTtl + 1);
  world.commandPartyAnswer(e!, a!.id, true);
  assert.equal(e!.partyId, null);
  assert.match(notices.at(-1)!, /venceu/);

  // líder sai: o próximo assume; o último sozinho desfaz o grupo
  world.commandPartyLeave(a!);
  assert.equal(world.partySnap(b!)!.find((m) => m.lead)!.id, b!.id);
  world.removeShip(c!.id); // desconectou
  assert.equal(b!.partyId, null);
  assert.equal(world.partySnap(b!), undefined);
});

test('grupo: companheiros não se atacam e minas não pegam o grupo', () => {
  const { world, sent, notices } = setup();
  const { a, b } = duel(world);
  party(world, sent, a, b);
  engage(world, a, b.id);
  assert.equal(a.attacking, false);
  world.commandAttack(a, true);
  assert.equal(a.attacking, false);
  assert.match(notices.at(-1)!, /é do seu grupo/);

  Object.assign(a, { angle: 0 });
  world.commandUse(a, 'mina');
  const m = world.mines[0]!;
  Object.assign(a, { x: 300, y: 1800 });
  ticks(world, MINE.arm + 0.1);
  Object.assign(b, { x: m.x, y: m.y, destX: null, destY: null });
  ticks(world, 0.5);
  assert.equal(world.mines.length, 1); // não explodiu
  assert.equal(b.hp, b.maxHp);
});

test('grupo: quem está perto divide a recompensa, com bônus; o saque fica com quem afundou', () => {
  const { world, sent, notices } = setup();
  const a = player(world, 'A'), b = player(world, 'B'), far = player(world, 'Longe');
  party(world, sent, a, b, far);
  Object.assign(a, { x: 2000, y: 1300 }); Object.assign(b, { x: 2100, y: 1300 });
  Object.assign(far, { x: 2000, y: 1300 + PARTY.shareRange + 400 });
  const m = world.spawnMonster('serpe', { x: a.x + 150, y: a.y });
  m.cooldown = 99; m.hp = 1;
  engage(world, a, m.id);
  for (let i = 0; i < 5 * TICK_RATE && !m.dead; i++) world.tick();
  assert.equal(m.dead, true);
  assert.ok(a.gold > 0 && a.gold === b.gold, `${a.gold} x ${b.gold}`);
  assert.equal(far.gold, 0);
  // cada um leva mais da metade: 1,15 / 2
  const [lo, hi] = MONSTERS.serpe.gold;
  assert.ok(a.gold >= Math.round(lo * partyShare(2)) && a.gold <= Math.round(hi * partyShare(2)));
  assert.ok(notices.some((t) => t.startsWith('Parte do grupo')));
  assert.equal(b.kills, 0); // o abate é de quem afundou
});

// ---------- canhões ----------
test('canhões: comprar exige nível e ouro; os que cabem já vão para o navio', () => {
  const { world, notices } = setup();
  const p = player(world, 'A');
  p.gold = 1e6;
  world.commandBuyCannon(p, 'almirante', 1);
  assert.match(notices.at(-1)!, /requer nível 5/);
  p.level = 5; p.gold = CANNONS.almirante.price.gold! * 3 - 1;
  world.commandBuyCannon(p, 'almirante', 3);
  assert.match(notices.at(-1)!, /faltam 1/);
  p.gold++;
  world.commandBuyCannon(p, 'almirante', 3);
  assert.equal(p.gold, 0);
  assert.deepEqual([p.gear.cn.own.almirante, p.bat.n], [3, 20], 'a chalupa já estava cheia');
  world.commandEquip(p, { action: 'fill', cat: 'canhoes' }); // as melhores primeiro
  assert.deepEqual(p.gear.cn.fit.sloop, { almirante: 3, ferro: 17 });
  p.fleet.push('escuna'); world.commandSwitchShip(p, 'escuna'); // 30 slots, 23 peças
  assert.equal(p.bat.n, 23);
  p.gold = CANNONS.ferro.price.gold! * 10;
  world.commandBuyCannon(p, 'ferro', 10);
  assert.deepEqual([p.bat.n, p.gear.cn.own.ferro], [30, 30]);
  for (const n of [0, -5, NaN, 'x', null]) world.commandBuyCannon(p, 'ferro', n);
  assert.equal(p.gear.cn.own.ferro, 30);
});

test('dano cresce com a quantidade de canhões; sem nenhum, o navio não atira', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  b.maxHp = b.hp = 1e6; b.ward = b.maxWard = 0;
  world.commandEquip(a, { action: 'remove', cat: 'canhoes', id: 'ferro', n: 10 });
  assert.equal(a.bat.n, 10);
  engage(world, a, b.id);
  ticks(world, 1.5);
  assert.ok(Math.abs(b.maxHp - b.hp - salvoDmg(a.bat, AMMO.ferro) * (1 + BRONZE)) < 1e-6);
  assert.equal(Math.round(b.maxHp - b.hp), 505);
  world.commandAttack(a, false); a.combatT = 0; a.cooldown = 0;
  world.commandEquip(a, { action: 'clear', cat: 'canhoes' });
  world.commandAttack(a, true);
  ticks(world, 1.5);
  assert.match(notices.at(-1)!, /Nenhum canhão equipado/);
  assert.equal(Math.round(b.maxHp - b.hp), 505);
});

// ---------- Mar das Brumas ----------
/** Leva os capitães do mar principal para a instância, como o servidor de rede faz. */
function enter(world: World, inst: World, crew: PlayerShip[]) {
  for (const m of crew) { world.detach(m.id); inst.attach(m); }
  inst.startRun(crew);
}
type Hit = { damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
const hit = (w: World, t: NpcShip | PlayerShip, n: number, by: number | null) => (w as unknown as Hit).damage(t, n, by, null);

test('brumas: entrar exige nível, bilhete e ser o líder; só vai quem está fora de combate', () => {
  const { world, sent, notices } = setup();
  const lead = player(world, 'Líder', xpAt(BONUS.minLevel)), mate = player(world, 'Junto', xpAt(BONUS.minLevel));
  const away = player(world, 'Longe', xpAt(BONUS.minLevel)), newbie = player(world, 'Novato');
  for (const s of [lead, mate, away, newbie]) Object.assign(s, { x: CENTER.x + 40, y: CENTER.y });
  away.combatT = 5;
  lead.stock.bilhete = 0;
  assert.equal(world.bonusCrew(lead), null);
  assert.match(notices.at(-1)!, /Bilhete das Brumas/);
  lead.stock.bilhete = 1;
  party(world, sent, lead, mate, away, newbie);
  assert.equal(world.bonusCrew(mate), null);
  assert.match(notices.at(-1)!, /Só o líder/);
  const crew = world.bonusCrew(lead)!;
  assert.deepEqual(crew.map((c) => c.name).sort(), ['Junto', 'Líder']);
  assert.equal(lead.stock.bilhete, 0);
  assert.ok(notices.some((t) => /só entra quem está no mesmo mar, fora de combate/.test(t)));
});

test('brumas: ondas em sequência, baú no fim e volta', () => {
  const { world, notices, exits, brumas } = setup();
  const a = player(world, 'A', xpAt(BONUS.minLevel)), b = player(world, 'B', xpAt(BONUS.minLevel));
  const inst = brumas();
  enter(world, inst, [a, b]);
  assert.equal(world.ships.has(a.id), false);
  assert.equal(inst.ships.get(a.id), a);
  for (const s of [a, b]) s.hp = s.maxHp = 1e6; // a expedição testa as ondas, não o casco

  for (let w = 1; w <= BONUS.waves.length; w++) {
    for (let i = 0; i < 15 * TICK_RATE && inst.runSnap()!.st !== 'onda'; i++) inst.tick();
    assert.equal(inst.runSnap()!.wave, w);
    const npcs = [...inst.ships.values()].filter((o): o is NpcShip => o.kind === 'npc');
    assert.equal(npcs.length, BONUS.waves[w - 1]!.monsters.reduce((n, [, c]) => n + c, 0));
    assert.equal(npcs[0]!.maxHp, Math.round(npcs[0]!.def.hp * (1 + BONUS.hpPerExtra))); // vida escalada para dois
    for (const m of npcs) { m.hp = 1; hit(inst, m, 5, a.id); }
    ticks(inst, 4); // os afundados somem
  }
  assert.equal(inst.runSnap()!.st, 'vitoria');
  assert.ok(notices.some((t) => t.startsWith('As Brumas se abrem! Baú:')));
  assert.ok(a.gold >= BONUS.chest.gold[0] && b.gold >= BONUS.chest.gold[0]);
  ticks(inst, BONUS.exitDelay + 1);
  assert.ok(exits.includes(a) && exits.includes(b));
});

test('brumas: afundar lá dentro manda de volta; o tempo esgotado encerra', () => {
  const { world, exits, notices, brumas } = setup();
  const a = player(world, 'A', xpAt(BONUS.minLevel)), b = player(world, 'B', xpAt(BONUS.minLevel));
  const inst = brumas();
  enter(world, inst, [a, b]);
  a.hp = 1;
  hit(inst, a, 5, null);
  assert.equal(a.dead, true);
  ticks(inst, 6);
  assert.deepEqual(exits, [a]);
  inst.detach(a.id); world.attach(a); // o servidor de rede faz a troca
  assert.equal(a.dead, false);
  assert.equal(a.hp, Math.ceil(a.maxHp * RESPAWN_HP)); // volta com parte do casco

  b.hp = b.maxHp = 1e6;
  inst.run!.t = 1;
  ticks(inst, 1.5);
  assert.equal(inst.runSnap()!.st, 'derrota');
  assert.match(notices.join('|'), /O tempo acabou/);
});

test('mudar de mar mantém o grupo e o painel marca quem está longe', () => {
  const { world, sent, brumas } = setup();
  const a = player(world, 'A'), b = player(world, 'B');
  party(world, sent, a, b);
  const inst = brumas();
  world.detach(a.id); inst.attach(a);
  assert.equal(a.partyId, b.partyId);
  const fromB = world.partySnap(b)!;
  assert.equal(fromB.find((m) => m.id === a.id)!.o, 1);
  assert.equal(fromB.find((m) => m.id === b.id)!.o, undefined);
  inst.removeShip(a.id); // desconectou lá dentro
  assert.equal(b.partyId, null);
});

// ---------- combate tático ----------
test('salva: acerto contra esquiva, crítico e média calibrada', () => {
  const att = { acc: 0.85, crit: 0.06, critMul: 1.5, guns: 8, dmg: 0 };
  const soft = { dodge: 0.05, dr: 0 };
  const all = rollSalvo(100, att, soft, () => 0.5); // toda bala acerta, nenhuma crítica
  assert.equal(all.hits, 8);
  assert.equal(all.crits, 0);
  assert.ok(Math.abs(all.dmg - 100) < 1e-9);
  assert.equal(rollSalvo(100, att, soft, () => 0.99).hits, 0); // tudo na água
  const crit = rollSalvo(100, att, soft, () => 0.01);
  assert.equal(crit.crits, 8);
  assert.ok(Math.abs(crit.dmg - 150) < 1e-9);
  // limites da chance de acerto
  assert.equal(hitChance(0.5, 0.9), COMBAT.minHit);
  assert.equal(hitChance(2, 0), COMBAT.maxHit);
  assert.ok(Math.abs(rollSalvo(100, { ...att, dmg: 0.3 }, { dodge: 0, dr: 0.1 }, () => 0.5).dmg - 120) < 1e-9); // dano do atacante contra a prevenção
  // a média de muitas salvas bate com a fórmula
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let sum = 0;
  const want = 100 * hitChance(att.acc, soft.dodge) * (1 + att.crit * (att.critMul - 1));
  for (let i = 0; i < 4000; i++) sum += rollSalvo(100, att, soft, rnd).dmg;
  assert.ok(Math.abs(sum / 4000 - want) < 3, `média ${sum / 4000}`);
});

test('salva errada não fere, mas conta como combate', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  world.rng = () => 0.99;
  engage(world, a, b.id); world.commandAttack(a, true);
  ticks(world, 1);
  assert.equal(b.hp, b.maxHp);
  assert.equal(b.ward, b.maxWard);
  assert.ok(b.combatT > 0);
});

test('couraça segura parte do dano e volta fora de combate', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  assert.ok(b.maxWard > 0);
  assert.equal(b.ward, b.maxWard);
  engage(world, a, b.id); world.commandAttack(a, true);
  ticks(world, 1);
  const total = plainSalvo(a.bat) * (1 + BRONZE); // salva cheia, sem crítico
  assert.ok(Math.abs((b.maxWard - b.ward) - total * WARD.absorb) < 1e-6);
  assert.ok(Math.abs((b.maxHp - b.hp) - total * (1 - WARD.absorb)) < 1e-6);
  world.commandAttack(a, false);
  ticks(world, REPAIR.combatLock + 1 / WARD.regen + 0.5);
  assert.equal(b.ward, b.maxWard);
});

test('prevenção de dano do alvo corta a salva', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  // a prevenção do alvo corta a salva
  const npc = world.spawnMonster('serpe', { x: 300, y: 300 });
  assert.equal(world.combatOf(npc).guns, 1);
  Object.assign(a, { x: b.x - 200, y: b.y });
  b.maxHp = b.hp = 1e6; b.bonus.dr = 0.12;
  b.ward = b.maxWard = 0;
  const hp = b.hp, dr = world.combatOf(b).dr;
  engage(world, a, b.id);
  ticks(world, 1.5);
  assert.ok(dr > 0 && Math.abs(hp - b.hp - plainSalvo(a.bat) * dmgMul(BRONZE, dr)) < 1e-6);
});

// ---------- mapas por nível ----------
/** Capitão já adiantado, pelo posto. */
function veteran(w: World, name: string, rank: number, done: MissionKey[] = []) {
  const s = player(w, name, xpFor(rank));
  s.missions.done = [...new Set([...s.missions.done, ...done])];
  s.level = playerLevel(s.xp, s.missions.tests); s.rank = rankFor(s.level);
  return s;
}

type Inner = { gainXp: (s: PlayerShip, n: number) => void; testStep: (s: PlayerShip, m: (g: { kind: string }) => boolean) => void; rewardMonster: (s: NpcShip, k?: PlayerShip) => void };
const inner = (w: World) => w as unknown as Inner;

test('subir de nível: a experiência sobe sozinha até a porta do teste, trava, e o teste abre a passagem', () => {
  const { world, notices } = setup();
  const p = player(world, 'Grumete');
  Object.assign(p, { x: CENTER.x, y: CENTER.y });
  inner(world).gainXp(p, xpAt(2));
  assert.deepEqual([p.level, p.rank], [2, 2]);
  const sink = () => { const c = world.spawnMonster('corsario', { x: p.x + 200, y: p.y }); inner(world).rewardMonster(c, p); world.removeShip(c.id); };
  sink();
  assert.equal(p.missions.prog?.[0] ?? 0, 0); // antes da barra encher, não conta
  inner(world).gainXp(p, 1e9);
  assert.deepEqual([p.level, p.xp, p.xp], [4, xpAt(5), xpCap(0)]);
  assert.match(notices.at(-1)!, /Teste de Ascensão: Batismo de fogo! Afunde 10 × Corsário do Recife para chegar ao nível 5/);
  for (let i = 0; i < 9; i++) sink();
  assert.deepEqual([p.level, p.missions.prog], [4, [9]]);
  const pearls = p.pearls;
  sink();
  assert.deepEqual([p.level, p.missions.tests, p.missions.prog], [5, 1, []]);
  assert.ok(p.pearls >= pearls + TESTS[0]!.reward.pearls);
  assert.match(notices.join('|'), /Nível 5! Agora abertos: o Mar das Brumas, Escuna Ligeira/);
  assert.ok(p.xp > xpAt(5), 'a experiência do último já vale no nível novo');
});

test('teste com dois objetivos: os dois precisam ser cumpridos, e o progresso sobrevive ao banco', () => {
  const { world } = setup(), p = player(world, 'Cartógrafo', xpAt(14));
  inner(world).gainXp(p, 1e9);
  assert.equal(p.level, 14);
  for (let i = 0; i < 30; i++) inner(world).testStep(p, (g) => g.kind === 'glint');
  assert.deepEqual([p.level, p.missions.prog], [14, [15, 0]]);
  assert.deepEqual(normalizeMissions(JSON.parse(JSON.stringify(p.missions))), p.missions);
  for (let i = 0; i < 20; i++) inner(world).testStep(p, (g) => g.kind === 'sink');
  assert.equal(p.level, 15);
});

test('último disparo no almirante rende 15% a mais; almirante ferido não se cura', () => {
  const { world, notices } = setup();
  const a = player(world, 'A', xpAt(9)), b = player(world, 'B', xpAt(9));
  const boss = world.spawnMonster('alm_farol', { x: a.x + 100, y: a.y });
  const [gold, xp] = [boss.def.gold, boss.def.xp];
  (boss as { def: NpcShip['def'] }).def = { ...boss.def, gold: [10_000, 10_000], xp: [1000, 1000] };
  assert.ok(gold && xp);
  hit(world, boss, 1000, a.id);
  boss.calmT = 1e6; const hurt = boss.hp;
  ticks(world, 2);
  assert.equal(boss.hp, hurt);
  boss.dmgBy.clear(); boss.dmgBy.set(a.id, 500); boss.dmgBy.set(b.id, 500);
  const before = [a.gold, b.gold];
  inner(world).rewardMonster(boss, b);
  assert.deepEqual([a.gold - before[0]!, b.gold - before[1]!], [5000, 6500]);
  assert.ok(notices.some((n) => /último disparo: \+15% do prêmio/.test(n)));
});

test('cada teste cabe no que o capitão já alcança, e cada mar tem inimigos do nível dele', () => {
  assert.deepEqual(TESTS.map((t) => t.level), [5, 10, 15, 20, 25, 30, 35, 40]);
  for (const t of TESTS) for (const g of t.goals) {
    if (g.kind === 'sink') assert.ok(MAPS[MONSTERS[g.monster].sea ?? 'principal'].minLevel < t.level, t.name);
    if (g.kind === 'bonus') assert.ok(BONUS_MAPS[g.map].minLevel < t.level, t.name);
  }
  const seas: [MapKey, number, number][] = [['principal', 1, 4], ['brumas', 5, 9], ['correntes', 10, 19], ['tormenta', 20, 29], ['cinzas', 30, 40]];
  for (const [sea, from, to] of seas) {
    assert.equal(MAPS[sea].minLevel, from);
    const live = MONSTER_KEYS.filter((k) => (MONSTERS[k].sea ?? 'principal') === sea && (MONSTERS[k].count > 0 || MONSTERS[k].admiral));
    for (const k of live) assert.ok(MONSTERS[k].power >= from && MONSTERS[k].power <= to, k);
    assert.ok(live.some((k) => isBeast(MONSTERS[k])) && live.some((k) => MONSTERS[k].pirate && !MONSTERS[k].admiral), sea);
    if (from > 1) assert.ok(MAPS[sea].passages.some((g) => MAPS[g.to].minLevel < from), `${sea}: dá para chegar`);
    assert.ok(MISSION_KEYS.some((k) => { const d = MISSIONS[k]; return d.level >= from && d.level <= to; }));
  }
  for (const k of SEA_KEYS) if (!seas.some(([s]) => s === k) && k !== 'motim') assert.equal(MAPS[k].minLevel, MAX_LEVEL, k);
  assert.match(missionBlock('pirata_correntes', 11)!, /requer nível 12/);
});

test('missão pirata conta só os navios do mar dela', () => {
  const { world } = setup();
  const p = strong(world);
  p.missions.active = { pirata_farol: 0, pirata_correntes: 0 };
  const m = world.spawnMonster('corsario', { x: 850, y: 1800 });
  m.wanderT = 1e9; m.hp = 1;
  engage(world, p, m.id);
  ticks(world, 2);
  assert.ok(m.dead);
  assert.deepEqual(p.missions.active, { pirata_farol: 1, pirata_correntes: 0 });
});

test('criatura afundada só volta depois de uma espera sorteada, em outro ponto do mar', () => {
  const { world } = setup();
  const p = strong(world), m = world.spawnMonster('corsario', { x: 850, y: 1800 });
  m.wanderT = 1e9; m.hp = 1;
  engage(world, p, m.id);
  ticks(world, 2);
  assert.ok(m.dead);
  assert.ok(respawnWait(m.def, 1) > respawnWait(m.def, 0));
  ticks(world, respawnWait(m.def, 0) - 4);
  assert.ok(m.dead, 'ninguém aparece logo em seguida');
  ticks(world, m.def.respawn + 5);
  assert.equal(m.dead, false);
  assert.equal(m.hp, m.maxHp);
  assert.ok(Math.hypot(m.x - 850, m.y - 1800) > 20);
});

test('viagem: só pelo botão, encostado na borda, com nível e fora de combate', () => {
  const { world, notices } = setup();
  const trips: [string, MapKey, { x: number; y: number }][] = [];
  (world as unknown as { ev: { travel: unknown } }).ev.travel = (s: PlayerShip, to: MapKey, at: { x: number; y: number }) => trips.push([s.name, to, at]);
  const W = world.map.w, edge = { x: W - 60, y: 1200 }; // longe do marco: a borda leste inteira vale
  const novato = player(world, 'Novato', xpFor(6));
  Object.assign(novato, edge); world.commandCross(novato);
  assert.match(notices.at(-1)!, /a partir do nível 5/);

  const vet = veteran(world, 'Veterano', 12);
  Object.assign(vet, { ...edge, combatT: 3 }); world.commandCross(vet);
  assert.match(notices.at(-1)!, /Em combate/);
  vet.combatT = 0;
  ticks(world, 2);
  assert.equal(trips.length, 0, 'encostar não basta');
  Object.assign(vet, { x: W - EDGE - 50 }); world.commandCross(vet);
  assert.match(notices.at(-1)!, /encoste na borda/);
  Object.assign(vet, { x: 60 }); world.commandCross(vet); // a oeste não há mar
  assert.equal(trips.length, 0);
  Object.assign(vet, edge); world.commandCross(vet);
  assert.equal(trips.length, 1);
  const [who, to, at] = trips[0]!, sea = MAPS.brumas;
  assert.deepEqual([who, to], ['Veterano', 'brumas']);
  assert.ok(at.x > EDGE && at.x < 400, 'chega na borda oposta, fora do alcance do botão');
  assert.ok(Math.abs(at.y - 1200 / world.map.h * sea.h) < 1, 'na mesma altura');
  // o mar acaba na borda
  Object.assign(vet, { x: W - 60, y: 3200 }); world.commandMove(vet, W + 5000, 3200);
  ticks(world, 5);
  assert.ok(vet.x <= W - 40);
});

test('toda passagem tem volta pelo lado oposto', () => {
  const back = { norte: 'sul', sul: 'norte', leste: 'oeste', oeste: 'leste' } as const;
  for (const k of SEA_KEYS) for (const g of MAPS[k].passages) {
    if (MAPS[k].raid) continue;
    const other = MAPS[g.to].passages.find((q) => q.to === k)!;
    assert.equal(passageSide(MAPS[g.to], other), back[passageSide(MAPS[k], g)], `${k} → ${g.to}`);
    assert.equal(passageAt(MAPS[g.to], arrivalAt(MAPS[k], g, g)), null);
  }
});

test('cada mar tem suas criaturas, longe das passagens', () => {
  const { world } = setup();
  const ev = (world as unknown as { ev: WorldEvents }).ev;
  for (const key of ['correntes', 'tormenta'] as const) {
    const sea = new World(ev, true, MAPS[key], world.shared);
    const m = MAPS[key], npcs = [...sea.ships.values()].filter((o): o is NpcShip => o.kind === 'npc' && !o.def.fort);
    assert.equal(sea.forts.size, FORT_KEYS.filter((f) => FORTS[f].sea === key).length); // e os fortes de clã
    assert.equal(sea.forts.size, 1);
    const kinds = MONSTER_KEYS.filter((k) => MONSTERS[k].sea === key && !MONSTERS[k].fort);
    assert.ok(kinds.length >= 3);
    const solo = kinds.filter((k) => !MONSTERS[k].pirate), pirates = npcs.filter((n) => n.def.pirate);
    assert.equal(npcs.length - pirates.length, solo.reduce((n, k) => n + MONSTERS[k].count, 0));
    assert.ok(pirates.length >= kinds.reduce((n, k) => n + (MONSTERS[k].pirate && !MONSTERS[k].admiral ? MONSTERS[k].count * MONSTERS[k].pirate!.fleet[0] : 0), 0));
    for (const n of npcs) {
      assert.equal(n.def.sea, key);
      if (!n.def.pirate) for (const g of m.passages) assert.ok(Math.hypot(n.x - g.x, n.y - g.y) > g.r + 200, `${n.name} na passagem`);
      assert.ok(n.x > 0 && n.y > 0 && n.x < m.w && n.y < m.h);
    }
    assert.equal(sea.bossT, Infinity); // o Leviatã só no mar inicial
  }
});

test('fora do mar inicial o combate entre capitães vale em todo lugar', () => {
  const { world } = setup();
  const ev = (world as unknown as { ev: WorldEvents }).ev;
  const sea = new World(ev, false, MAPS.correntes, world.shared);
  sea.rng = () => 0.5;
  const a = veteran(sea, 'A', 12), b = veteran(sea, 'B', 12);
  const h = MAPS.correntes.spawn;
  Object.assign(a, { x: h.x + 500, y: h.y }); Object.assign(b, { x: h.x + 500 + AMMO.ferro.range - 60, y: h.y });
  engage(sea, a, b.id); sea.commandAttack(a, true);
  ticks(sea, 1);
  assert.ok(b.hp < b.maxHp || b.ward < b.maxWard);
  assert.equal(homeSea('correntes', 10), 'correntes');
  assert.equal(homeSea('correntes', 9), 'principal');
  assert.equal(homeSea('coracao', 40), 'principal');
});

// ---------- caça de verdade ----------
/** Capitão forte o bastante para as criaturas e piratas de nível baixo o deixarem em paz. */
const strong = (w: World, name = 'Forte', level = 20) => {
  const p = veteran(w, name, level);
  Object.assign(p, { x: 600, y: 1800 });
  return p;
};

test('arpão dispara contra monstros, com recarga própria e gasto de estoque', () => {
  const { world } = setup();
  const p = strong(world);
  const m = world.spawnMonster('abissal', { x: 600 + 200, y: 1800 });
  m.hp = m.maxHp = 1e6;
  engage(world, p, m.id);
  const start = p.stock.arpao;
  world.tick();
  assert.equal(p.stock.arpao, start - 1);
  assert.ok(p.harpoonCd > HARPOON.cooldown - 0.2);
  ticks(world, HARPOON.cooldown - 0.4);
  assert.equal(p.stock.arpao, start - 1); // ainda na recarga
  ticks(world, 0.6);
  assert.equal(p.stock.arpao, start - 2);
  assert.ok(m.dmgBy.get(p.id)! > 0);
  world.commandAttack(p, false);
  ticks(world, HARPOON.cooldown + 1);
  assert.equal(p.stock.arpao, start - 2); // parou de atacar
  // fora de combate, a tripulação forja arpões até o mínimo, um de cada vez
  p.stock.arpao = 0; p.combatT = 0;
  ticks(world, HARPOON.forge * 2 + 0.2);
  assert.equal(p.stock.arpao, 2);
  ticks(world, HARPOON.forge * (HARPOON.reserve + 5));
  assert.equal(p.stock.arpao, HARPOON.reserve);
});

test('arpão não fere navios piratas e para quando acaba', () => {
  const { world, notices } = setup();
  const p = strong(world);
  const [c] = world.spawnFleet('corsario', { x: 600 + 250, y: 1800 }, 1);
  c!.hp = c!.maxHp = 1e6;
  engage(world, p, c!.id);
  ticks(world, 2);
  assert.equal(p.stock.arpao, START_STOCK.arpao);
  const m = world.spawnMonster('abissal', { x: 600, y: 1800 + 200 });
  m.hp = m.maxHp = 1e6;
  p.stock.arpao = 1;
  engage(world, p, m.id);
  ticks(world, HARPOON.cooldown * 2 + 0.5);
  assert.equal(p.stock.arpao, 0);
  assert.match(notices.join('|'), /Sem arpões no porão/);
});

test('navios piratas: cada um nasce longe, segue a própria rota e reage sozinho', () => {
  const { world } = setup();
  const p = strong(world);
  const ships = [...world.spawnFleet('corsario', undefined, 3), ...world.spawnFleet('saqueador', undefined, 3)];
  const gaps = () => ships.flatMap((a, i) => ships.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
  assert.ok(Math.min(...gaps()) > 400, 'nasceram juntos');
  ticks(world, 1);
  const goals = new Set(ships.map((s) => `${s.destX},${s.destY}`));
  assert.equal(goals.size, ships.length, 'rotas iguais');
  // lado a lado, só o atacado reage
  const [a, b] = world.spawnFleet('corsario', { x: 600 + 250, y: 1800 }, 2);
  for (const s of [a!, b!]) { s.hp = s.maxHp = 1e6; s.wanderT = 1e9; }
  engage(world, p, a!.id);
  ticks(world, 1);
  assert.equal(a!.targetId, p.id);
  assert.equal(b!.targetId, null);
});

test('cota de piratas afundados traz o almirante; recompensa dividida pelo dano e sem renascer', () => {
  const { world, announces, notices } = setup();
  Object.assign(world, { map: MAPS.brumas });
  const a = strong(world, 'A'), b = strong(world, 'B');
  b.y = 1850;
  for (const p of [a, b]) p.missions.active.cabeca_almirante = 0;
  assert.deepEqual([admiralQuota('brumas'), admiralQuota('correntes')], [25, 50]);
  world.pirateSunk = admiralQuota('brumas') - 1;
  const [c] = world.spawnFleet('corsario', { x: 600 + 250, y: 1800 }, 1);
  c!.hp = 1;
  engage(world, a, c!.id);
  ticks(world, 1);
  assert.ok(c!.dead);
  assert.match(announces.at(-1)!, /Almirante Corvo-Negro/);
  const adm = [...world.ships.values()].find((s): s is NpcShip => s.kind === 'npc' && !!s.def.admiral)!;
  const escort = [...world.ships.values()].filter((s): s is NpcShip => s.kind === 'npc' && s.temp);
  assert.equal(escort.length, ADMIRAL.escort);
  assert.ok(escort.every((e) => e.fleet === adm.fleet && e.type === 'saqueador'));
  assert.equal(world.pirateSunk, 0);
  // dois capitães bateram; B afunda
  Object.assign(adm, { x: 600 + 250, y: 1820, hp: 1 });
  adm.dmgBy.set(a.id, 1500); adm.dmgBy.set(b.id, 900);
  for (const e of escort) e.dead = true; // escolta fora da conta
  const gold = [a.gold, b.gold];
  engage(world, b, adm.id); a.attacking = false;
  ticks(world, 1);
  assert.ok(adm.dead);
  assert.ok(a.gold - gold[0]! > b.gold - gold[1]! && b.gold > gold[1]!);
  assert.equal(a.missions.active.cabeca_almirante, 1);
  assert.equal(b.missions.active.cabeca_almirante, 1);
  assert.match(announces.at(-1)!, /afundou! Glória a/);
  ticks(world, 4);
  assert.ok(!world.ships.has(adm.id)); // não renasce
  assert.ok(escort.every((e) => !world.ships.has(e.id)));
  assert.ok(notices.length > 0);
});

test('abordagem: só pirata comum, fraco e perto; toma o navio com saque maior', () => {
  const { world, notices } = setup();
  const p = strong(world, 'Abordador', 12);
  const [c] = world.spawnFleet('corsario', { x: 600 + 100, y: 1800 }, 1);
  engage(world, p, c!.id); world.commandAttack(p, false);
  world.commandBoard(p);
  assert.match(notices.at(-1)!, /ainda está forte/);
  c!.hp = c!.maxHp * 0.2;
  c!.x = 600 + BOARD.range + 100;
  world.commandBoard(p);
  assert.match(notices.at(-1)!, /Longe demais/);
  c!.x = 600 + 100;
  const m = world.spawnMonster('serpe', { x: 600, y: 1700 });
  engage(world, p, m.id); world.commandAttack(p, false);
  world.commandBoard(p);
  assert.match(notices.at(-1)!, /navio pirata/);

  engage(world, p, c!.id); world.commandAttack(p, false);
  const gold = p.gold;
  world.commandBoard(p);
  assert.ok(p.boarding);
  assert.ok(boardChance(world.boardPowerOf(p), boardDefense(c!.def.power)) > 0.5); // rng 0.5: toma
  ticks(world, BOARD.time + 0.2);
  assert.ok(c!.dead);
  assert.equal(p.boarding, null);
  assert.ok(p.gold - gold >= Math.floor(c!.def.gold[0] * BOARD.bonus));
  assert.match(notices.join('|'), /Você tomou o Corsário do Recife/);
  assert.match(notices.join('|'), /Porão tomado/);
  assert.ok(p.boardCd > BOARD.cooldown - 1);
  world.commandBoard(p);
  assert.match(notices.at(-1)!, /navio pirata/); // alvo afundou

  // almirante: só quase afundado, com defesa de elite; tomado, o prêmio cresce para todos
  const adm = world.spawnMonster('alm_farol', { x: 700, y: 1800 });
  adm.hp = adm.maxHp * 0.2; adm.wanderT = 1e9;
  engage(world, p, adm.id); world.commandAttack(p, false);
  p.boardCd = 0; p.hp = p.maxHp;
  world.commandBoard(p);
  assert.match(notices.at(-1)!, /menos de 10%/);
  adm.hp = adm.maxHp * 0.05; adm.dmgBy.set(p.id, 1000);
  assert.ok(world.boardOdds(p, adm) < boardChance(world.boardPowerOf(p), boardDefense(adm.def.power), p.bonus.board));
  world.rng = () => 0; // a tripulação vence
  world.commandBoard(p);
  assert.ok(p.boarding);
  const before = p.gold;
  ticks(world, BOARD.time + 0.2);
  assert.ok(adm.dead);
  assert.ok(p.gold - before >= Math.floor(adm.def.gold[0] * BOARD.admiral.bonus));
});

test('abordagem pedida de longe é recusada e o navio fica onde está', () => {
  const { world, notices } = setup();
  const p = strong(world, 'Parado', 12);
  const [c] = world.spawnFleet('corsario', { x: 600 + 350, y: 1800 }, 1);
  c!.hp = c!.maxHp * 0.2; c!.wanderT = 1e9; c!.heldT = 0;
  world.commandTarget(p, c!.id);
  world.commandBoard(p);
  assert.equal(p.boarding, null);
  assert.equal(p.destX, null);
  assert.match(notices.at(-1)!, /encoste no navio/);
});

test('abordagem repelida custa casco; soltar os ganchos cancela', () => {
  const { world, notices } = setup();
  const p = strong(world, 'Azarado', 12);
  const [c] = world.spawnFleet('corsario', { x: 700, y: 1800 }, 1);
  c!.hp = c!.maxHp * 0.2;
  engage(world, p, c!.id); world.commandAttack(p, false);
  world.rng = () => 0.99;
  world.commandBoard(p);
  ticks(world, BOARD.time + 0.2);
  assert.ok(!c!.dead);
  assert.match(notices.join('|'), /repelida/);
  assert.ok(p.hp <= p.maxHp * (1 - BOARD.failDmg) + 1);
  p.boardCd = 0;
  world.commandBoard(p);
  world.commandMove(p, 100, 100);
  assert.equal(p.boarding, null);
  assert.match(notices.at(-1)!, /soltou os ganchos/);
});

test('contrato de piratas conta navios; "criaturas" não conta piratas', () => {
  const { world } = setup();
  const p = strong(world);
  p.missions.active.contrato_piratas = 0; p.missions.active.contrato_cacador = 0;
  const [c] = world.spawnFleet('corsario', { x: 600 + 250, y: 1800 }, 1);
  c!.hp = 1;
  engage(world, p, c!.id);
  ticks(world, 1);
  assert.equal(p.missions.active.contrato_piratas, 1);
  assert.equal(p.missions.active.contrato_cacador, 0);
});

// ---------- progressão profunda ----------
const inPort = (p: PlayerShip) => Object.assign(p, { x: CENTER.x + 40, y: CENTER.y + 40 });

test('talentos: cada ponto custa mais que o anterior, tudo ou nada, até o 20', () => {
  const { world, notices } = setup();
  const p = veteran(world, 'Sabio', 4, []), hp0 = p.maxHp, slots0 = p.bat.n;
  p.gold = 3000; p.pearls = 0;
  world.commandSkill(p, 'madeira', 2);
  assert.match(notices.at(-1)!, /faltam 4400 de ouro/); // 3.000 + 4.400
  assert.equal(spentPoints(p.skills.ranks), 0);
  world.commandSkill(p, 'madeira');
  assert.deepEqual([p.gold, p.skills.ranks.madeira, p.maxHp], [0, 1, hp0 + SKILLS.madeira.per]);
  for (const n of [0, -1, NaN, 'x']) world.commandSkill(p, 'madeira', n);
  assert.equal(p.skills.ranks.madeira, 1);
  const all = skillCost(1, 99);
  p.gold = all.gold!; p.pearls = all.pearls!; p.coins.dobrao = all.dobrao!;
  world.commandSkill(p, 'madeira', 99);
  assert.deepEqual([p.gold, p.pearls, p.coins.dobrao, p.skills.ranks.madeira], [0, 0, 0, 20]);
  world.commandSkill(p, 'madeira');
  assert.match(notices.at(-1)!, /já está no máximo/);
  // os que dão slots: só os inteiros contam
  p.gold = 1e6;
  world.commandSkill(p, 'bateria', 3);
  assert.match(notices.at(-1)!, /Bateria ampliada abre com 5 pontos/);
  assert.equal(p.skills.ranks.bateria, undefined);
  world.commandSkill(p, 'mira', 5); world.commandSkill(p, 'recarga', 5); world.commandSkill(p, 'carpintaria', 5);
  world.commandSkill(p, 'bateria', 3); world.commandSkill(p, 'encaixes', 3);
  assert.deepEqual([p.gear.cn.t, p.gear.ext.t], [4, 2]);
  p.gear.cn.own.ferro = 60; world.commandEquip(p, { action: 'fill', cat: 'canhoes' });
  assert.equal(p.bat.n, slots0 + 4);
});

test('Amigo do estaleiro baixa o preço da loja; Faro de saqueador aumenta o ouro das caçadas', () => {
  const { world } = setup();
  const p = veteran(world, 'Mercador', 12);
  p.gold = 1e6; p.pearls = 1e5; p.coins.dobrao = 1e4;
  p.skills.ranks.faro = 1; // quem já tinha o talento antes da trilha segue subindo
  world.commandSkill(p, 'faro', 19); world.commandSkill(p, 'estaleiro', 20);
  assert.equal(p.skills.ranks.estaleiro, 20);
  inPort(p); p.gold = 1000;
  const item = SHOP_ITEMS.find((i) => i.key === 'kit')!;
  world.commandBuy(p, 'kit', 1);
  assert.equal(p.gold, 1000 - priceWith(item.price, p.bonus));
  assert.ok(priceWith(item.price, p.bonus) < item.price);
  Object.assign(p, { x: 600, y: 1800 });
  const m = world.spawnMonster('serpe', { x: 600 + 200, y: 1800 }); m.hp = 1;
  const rnd = Math.random; Math.random = () => 0.999; // ouro máximo, sem saque
  try {
    const g0 = p.gold;
    engage(world, p, m.id);
    ticks(world, 1);
    assert.equal(p.gold - g0, Math.round(MONSTERS.serpe.gold[1] * (1 + p.bonus.gold)));
  } finally { Math.random = rnd; }
});

test('pérolas: almirante dá pérolas e gema a todos, e outra gema melhor a quem mais bateu', () => {
  const { world } = setup();
  const a = strong(world, 'A'), b = strong(world, 'B'); b.y = 1850;
  const adm = world.spawnMonster('alm_farol', { x: 850, y: 1820 });
  adm.wanderT = 1e9; adm.hp = 1;
  adm.dmgBy.set(a.id, 2000); adm.dmgBy.set(b.id, 600);
  engage(world, b, adm.id);
  ticks(world, 1);
  assert.ok(adm.dead);
  const all = 2600; // cada um leva a parte que feriu
  for (const [p, dmg] of [[a, 2000], [b, 600]] as const) assert.ok(p.pearls >= Math.floor(MONSTERS.alm_farol.pearls![0] * dmg / all), String(p.pearls));
  const drop = GEM.drop(MONSTERS.alm_farol.power), bag = (p: PlayerShip) => Object.entries(p.ws.bag).flatMap(([id, n]) => Array.from({ length: n! }, () => parseGem(id)!.lvl));
  assert.equal(bag(a).length, 2);
  assert.ok(bag(a).includes(drop + 1));
  assert.equal(bag(b).length, 1);
});

test('capitão mantém a mesma velocidade na curva e na chegada, e para no ponto', () => {
  const { world } = setup();
  const s = player(world), open = { x: CENTER.x, y: CENTER.y - 900 };
  // para trás, de lado e bem perto: os casos em que o navio freava ou poderia ficar dando voltas
  for (const [dx, dy] of [[-400, 0], [0, 400], [400, 10], [-60, 0], [0, 30], [-20, 5]] as const) for (const speed of [90, 200, 320]) {
    Object.assign(s, { x: open.x, y: open.y, angle: 0, vx: 0, vy: 0, speed });
    world.commandMove(s, open.x + dx, open.y + dy);
    let ticks = 0;
    while (s.destX != null && ticks++ < 400) {
      s.speed = speed;
      world.tick();
      if (s.destX != null) assert.ok(Math.abs(Math.hypot(s.vx, s.vy) - speed) < 1, `velocidade ${Math.hypot(s.vx, s.vy)} de ${speed} indo a ${dx},${dy}`);
    }
    assert.ok(ticks < 400, `ficou dando voltas indo a ${dx},${dy} a ${speed}`);
    assert.ok(Math.hypot(s.x - open.x - dx, s.y - open.y - dy) < 1);
    assert.equal(Math.hypot(s.vx, s.vy), 0);
  }
});

test('parar segura o navio onde está, sem deslizar nem perseguir', () => {
  const { world } = setup();
  const s = player(world);
  Object.assign(s, { x: CENTER.x, y: CENTER.y - 900 });
  world.commandMove(s, s.x + 600, s.y);
  for (let i = 0; i < 20; i++) world.tick();
  assert.ok(Math.hypot(s.vx, s.vy) > 0);
  const at = { x: s.x, y: s.y };
  world.commandStop(s);
  for (let i = 0; i < 20; i++) world.tick();
  assert.deepEqual({ x: s.x, y: s.y }, at);
  assert.equal(s.destX, null);
});

test('aviso de crítico: uma bala basta num canhão só, mas não numa salva grande', () => {
  assert.equal(bigCrit({ hits: 1, crits: 1 }), true);
  assert.equal(bigCrit({ hits: 12, crits: 2 }), false);
  assert.equal(bigCrit({ hits: 12, crits: 4 }), true);
  assert.equal(bigCrit({ hits: 5, crits: 0 }), false);
});

test('avisos usam o artigo certo no nome da criatura', () => {
  assert.equal(withArticle('Baleia das Lanternas'), 'A Baleia das Lanternas');
  assert.equal(withArticle('Kraken'), 'O Kraken');
  assert.equal(withArticle('Rainha do Abismo'), 'A Rainha do Abismo');
});

test('abordagem entre capitães: prende, compara as tripulações, e quem repele fica livre um tempo', () => {
  const { world, notices } = setup();
  Object.assign(world, { map: { ...world.map, pvp: true } });
  const a = strong(world, 'Gancho', 12), b = strong(world, 'Presa', 12);
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 700, y: 1800 });
  a.stock.marujo = b.stock.marujo = 10; b.boardCd = 0;
  const go = () => { a.boardCd = 0; world.commandTarget(a, b.id); world.commandBoard(a); };
  go();
  assert.match(notices.at(-1)!, /menos de 20%/);
  b.hp = b.maxHp * 0.15;
  const even = world.boardOdds(a, b);
  b.stock.sabre = 10;
  assert.ok(world.boardOdds(a, b) < even, 'sabres defendem o convés');
  b.stock.sabre = 0;
  // companheiro de grupo não se aborda
  b.partyId = a.partyId = 99; go();
  assert.equal(a.boarding, null);
  b.partyId = a.partyId = null;
  // repelida: o alvo não sai do lugar, e depois fica livre de ganchos
  world.rng = () => 0.99;
  go();
  world.commandMove(b, 1500, 1800);
  ticks(world, BOARD.time - 0.5);
  assert.ok(Math.hypot(b.x - 700, b.y - 1800) < 40, 'preso pelos ganchos');
  ticks(world, 0.7);
  assert.ok(!b.dead && a.hp < a.maxHp && b.stock.marujo < 10);
  assert.ok(b.boardSafe > BOARD.captain.safe - 1);
  world.commandStop(b); Object.assign(b, { x: 700, y: 1800 }); go();
  assert.match(notices.at(-1)!, /acabou de repelir/);
  // tomada: afunda e paga mais que um afundamento comum
  b.boardSafe = 0; b.hp = b.maxHp * 0.15; world.rng = () => 0;
  const gold = a.gold;
  go(); ticks(world, BOARD.time + 0.2);
  assert.ok(b.dead);
  assert.equal(a.gold - gold, Math.round(pvpReward(b.rank).gold * BOARD.captain.bonus));
});

test('história: capítulos em ordem, com lugares na água e longe das ilhas', () => {
  for (const [i, k] of STORY_KEYS.entries()) {
    const d = missionDef(k), g = d.goal;
    assert.equal(d.after, STORY_KEYS[i - 1]);
    assert.ok(i === 0 || d.level > missionDef(STORY_KEYS[i - 1]!).level);
    if ('sea' in g && g.sea) assert.ok(MAPS[g.sea].minLevel <= d.level, k);
    if (g.kind !== 'visit') continue;
    assert.equal(g.count, g.places.length);
    for (const p of g.places) for (const is of MAPS[g.sea].islands) assert.ok(Math.hypot(p.x - is.x, p.y - is.y) > is.r + 60, `${k}: ${p.x},${p.y}`);
  }
});

test('história: visitar os lugares, receber o desfecho e abrir o capítulo seguinte', () => {
  const { world, notices } = setup();
  const p = strong(world, 'Contador', 12), k = 'historia_1', g = missionDef(k).goal;
  p.missions.done = []; p.missions.active = {};
  world.commandMission(p, 'accept', 'historia_2');
  assert.match(notices.at(-1)!, /capítulo anterior/);
  world.commandMission(p, 'accept', k);
  assert.ok(g.kind === 'visit');
  Object.assign(p, g.places[1]); ticks(world, 0.2);
  assert.equal(p.missions.active[k], 0, 'fora de ordem não conta');
  Object.assign(p, g.places[0]); ticks(world, 0.2);
  assert.equal(p.missions.active[k], 1);
  Object.assign(p, g.places[1]); ticks(world, 0.2);
  assert.equal(p.missions.active[k], 2);
  world.commandMission(p, 'claim', k);
  assert.ok(notices.some((t) => t.includes(missionDef(k).fim!)));
  assert.equal(storyNext(p.missions.done), 'historia_2');
  // tomar navios: só na abordagem
  world.commandMission(p, 'accept', 'historia_2');
  const [sunk, taken] = world.spawnFleet('corsario', { x: p.x + 100, y: p.y }, 2);
  sunk!.hp = 1; engage(world, p, sunk!.id); ticks(world, 2);
  assert.ok(sunk!.dead);
  assert.equal(p.missions.active.historia_2, 0);
  Object.assign(taken!, { hp: 1, x: p.x + 100, y: p.y }); world.rng = () => 0;
  world.commandTarget(p, taken!.id); world.commandBoard(p); ticks(world, BOARD.time + 0.2);
  assert.ok(taken!.dead);
  assert.equal(p.missions.active.historia_2, 1);
});
