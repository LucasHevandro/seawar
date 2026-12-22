import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AMMO, EDGE, SEA_KEYS, arrivalAt, passageAt, passageSide, HARBOR, PVP, pvpReward, MINE, ROCKET, SHIELD, USE_COOLDOWN, MAX_ACTIVE_MISSIONS, MISSIONS, MONSTERS, MONSTER_KEYS, NO_UPGRADES, SHIP_MODELS, normalizeMissions, REPAIR, REPAIR_KIT, SHOP_ITEMS, START_STOCK, TICK_RATE, UPGRADES,
  HARPOON, BOARD, ADMIRAL, boardChance, boardDefense, SKILLS, MODULES, MODULE_KEYS, MODULE_SLOTS, priceWith, respecCost, skillPoints, spentPoints,
  FORTS, FORT_KEYS, ZONES, monsterBand, PARTY, partyShare, WEAPONS, WEAPON_SWAP_DELAY, ammoFor, MAPS, BONUS, SALVO_REF, playerLevel, homeSea, type MapKey, type MissionKey, COMBAT, WARD, bigCrit, withArticle, rollSalvo, hitChance, type ServerMsg, hpForRank, levelPath, levelMissions, missionBlock, rankFor, topRank, xpGoal, respawnWait, PIRATE_MISSIONS, MAX_LEVEL, MAX_RANK, xpForRank, zoneAt,
  RESPAWN_HP,
} from '@seawar/shared';
import { doneAt, doneFor, levelOfXp, xpAt } from './niveis.ts';
import { World, inHarbor, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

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
  /** um Mar das Brumas ligado a este mundo (mesmos ids e grupos) */
  const brumas = () => new World(ev, false, MAPS.brumas, world.shared);
  return { world, progressed, notices, announces, sent, exits, brumas };
}
let nextAccount = 1;
const player = (w: World, name = 'A', xp = 0) =>
  w.addPlayer({ accountId: nextAccount++, name, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'], missions: { active: {}, done: doneAt(levelOfXp(xp)) }, gold: 0, kills: 0, deaths: 0, xp,
                stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
/** Dois capitães num mar de combate livre, longe do porto e no alcance do ferro. */
function duel(w: World, level = 1) {
  Object.assign(w, { map: { ...w.map, pvp: true } });
  const a = player(w, 'A', xpAt(level)), b = player(w, 'B', xpAt(level));
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 600 + AMMO.ferro.range - 50, y: 1800 });
  return { a, b };
}

test('posto: vai de uma meta à outra, sem passar do teto do nível', () => {
  assert.equal(rankFor(1, 0), 1);
  for (let r = 2; r <= MAX_RANK; r++) {
    assert.ok(xpForRank(r) > xpForRank(r - 1));
    assert.equal(rankFor(MAX_LEVEL, xpForRank(r) - 1), r - 1);
    assert.equal(rankFor(MAX_LEVEL, xpForRank(r)), r);
  }
  for (let l = 1; l <= MAX_LEVEL; l++) {
    assert.equal(xpForRank(topRank(l)), xpGoal(l)); // a meta do nível é o último posto dele
    assert.equal(rankFor(l, 1e9), topRank(l));
  }
  assert.ok(hpForRank(100, 5) > hpForRank(100, 1));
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
  a.chase = false;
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

  engage(world, b, a.id); b.chase = false;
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

test('afundar dá XP e subir de posto aumenta o casco', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  a.xp = xpForRank(2) - 10;
  const hpBefore = a.maxHp;
  engage(world, a, b.id); a.chase = false;
  for (let i = 0; i < 30 * TICK_RATE && !b.dead; i++) world.tick();
  assert.equal(b.dead, true);
  assert.equal(a.rank, 2);
  assert.equal(a.level, 1);
  assert.ok(a.maxHp > hpBefore);
  assert.match(notices.join('|'), /Posto 2! 1 ponto de habilidade/);
  assert.equal(a.attacking, false); // alvo afundou: ataque desliga
});

test('jogador nasce no porto, fora dos píeres', () => {
  const { world } = setup();
  for (let i = 0; i < 50; i++) {
    const s = player(world);
    assert.ok(inHarbor(s));
    const d = Math.hypot(s.x - HARBOR.x, s.y - HARBOR.y);
    assert.ok(d >= 130 && d <= 190);
  }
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
    Object.assign(b, { x: a.x + AMMO.ferro.range - 50, y: a.y });
    engage(world, a, b.id); a.chase = false;
    for (let i = 0; i < 40 * TICK_RATE && !b.dead; i++) world.tick();
    assert.equal(b.dead, true);
    ticks(world, 6); // b renasce no porto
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

test('PvP: o primeiro mar é de paz; do segundo em diante vale qualquer diferença de nível, menos no porto', () => {
  const { world, notices } = setup();
  assert.equal(MAPS.principal.pvp, false);
  for (const k of SEA_KEYS) if (k !== 'principal') assert.equal(MAPS[k].pvp, true, k);
  const a = player(world, 'A', xpAt(8)), b = player(world, 'B', xpAt(8));
  Object.assign(a, { x: 600, y: 1800 }); Object.assign(b, { x: 900, y: 1800 });
  world.commandTarget(a, b.id);
  assert.equal(notices.length, 0); // selecionar não dá bronca
  world.commandAttack(a, true);
  assert.equal(a.attacking, false);
  assert.match(notices.at(-1)!, /No Mar do Farol capitães não se enfrentam/);

  const sea = new World((world as unknown as { ev: WorldEvents }).ev, false, MAPS.correntes, world.shared);
  sea.rng = () => 0.5;
  const forte = player(sea, 'Forte', xpAt(8)), novo = player(sea, 'Novo', xpAt(2)), h = MAPS.correntes.harbor!;
  Object.assign(forte, { x: 600, y: 1200 }); Object.assign(novo, { x: 600 + AMMO.ferro.range - 50, y: 1200 });
  engage(sea, forte, novo.id); forte.chase = false;
  ticks(sea, 1.5);
  assert.ok(novo.hp < novo.maxHp, 'nível 8 contra nível 2');
  Object.assign(novo, { x: h.x + 150, y: h.y + 150, hp: novo.maxHp }); Object.assign(forte, { x: h.x + 400, y: h.y + 150 });
  engage(sea, forte, novo.id);
  ticks(sea, 1.5);
  assert.equal(novo.hp, novo.maxHp, 'o porto protege');
});

test('PvP: mina não fere capitães no mar de paz', () => {
  const { world } = setup();
  const owner = player(world, 'Dono', xpForRank(5)), novato = player(world, 'Novato');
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

test('não há dano dentro do porto', () => {
  const { world } = setup();
  const a = player(world, 'A'), b = player(world, 'B');
  Object.assign(a, { x: 600, y: 1800 }); // a fora, b dentro do porto
  engage(world, a, b.id); a.chase = false;
  Object.assign(a, { x: b.x - 200, y: b.y });
  for (let i = 0; i < 20 * 10; i++) world.tick();
  assert.equal(b.hp, b.maxHp);
});

// ---------- loja ----------
test('loja: compra só no porto e com ouro suficiente', () => {
  const { world, notices } = setup();
  const s = player(world); // nasce no porto
  const corrente = SHOP_ITEMS.find((i) => i.key === 'corrente')!;
  s.gold = corrente.price * 2 - 1;
  world.commandBuy(s, 'corrente', 2);
  assert.match(notices.at(-1)!, /insuficiente/);
  assert.equal(s.stock.corrente, START_STOCK.corrente);

  world.commandBuy(s, 'corrente', 1);
  assert.equal(s.stock.corrente, START_STOCK.corrente + corrente.pack);
  assert.equal(s.gold, corrente.price - 1);

  Object.assign(s, { x: 600, y: 1800 }); // fora do porto
  s.gold = 1000;
  world.commandBuy(s, 'corrente', 1);
  assert.match(notices.at(-1)!, /porto/);
  assert.equal(s.gold, 1000);

  Object.assign(s, { x: HARBOR.x + 150, y: HARBOR.y + 150 });
  world.commandBuy(s, 'corrente', 999); // acima do limite por compra: ignorado
  assert.equal(s.gold, 1000);
});

test('melhoria do casco aumenta o casco e respeita o máximo', () => {
  const { world } = setup();
  const s = player(world);
  s.gold = 100_000;
  const before = s.maxHp;
  world.commandUpgrade(s, 'casco');
  assert.equal(s.upgrades.casco, 1);
  assert.equal(s.gold, 100_000 - UPGRADES.casco.costs[0]!);
  assert.ok(s.maxHp > before);
  assert.equal(s.hp, s.maxHp); // o casco novo já vem reparado
  for (let i = 0; i < 10; i++) world.commandUpgrade(s, 'casco');
  assert.equal(s.upgrades.casco, UPGRADES.casco.costs.length);
});

test('canhões melhorados causam mais dano', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  a.upgrades.canhoes = 5; a.dmgMul = 1 + UPGRADES.canhoes.perLevel * 5;
  b.ward = b.maxWard = 0; // só o casco
  engage(world, a, b.id); a.chase = false;
  ticks(world, 1.5); // um tiro
  assert.ok(b.maxHp - b.hp > AMMO.ferro.dmg, `dano ${b.maxHp - b.hp}`);
});

test('munição especial gasta estoque e volta ao ferro quando acaba', () => {
  const { world, notices } = setup();
  const { a, b } = duel(world);
  b.maxHp = b.hp = 10_000;
  b.x = a.x + AMMO.corrente.range - 50; // corrente alcança menos que o ferro
  a.stock.corrente = 2;
  world.commandAmmo(a, 'corrente');
  assert.equal(a.ammo, 'corrente');
  engage(world, a, b.id); a.chase = false;
  ticks(world, 8);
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

// ---------- zonas e criaturas ----------
test('zonas pela distância do porto', () => {
  assert.equal(zoneAt(HARBOR.x, HARBOR.y), 'calmas');
  assert.equal(zoneAt(HARBOR.x + ZONES.aberto.from + 10, HARBOR.y), 'aberto');
  assert.equal(zoneAt(150, 150), 'bravo');
});

test('cada criatura nasce na própria zona, na quantidade definida', () => {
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
    if (!def.pirate) for (const s of mine) assert.equal(zoneAt(s.x, s.y), MONSTERS[k].zone, `${k} em ${s.x},${s.y}`);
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
    engage(world, p, m.id); p.chase = false;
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
  engage(world, a, boss.id); a.chase = false;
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
  engage(world, p, m.id); p.chase = false;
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
  engage(world, p, c!.id); p.chase = false;
  ticks(world, 2);
  assert.equal(c!.targetId, p.id);
  assert.equal(p.stock.arpao, harpoons, 'arpão não vai em navio');
  Object.assign(p, { x: 600, y: 5000 }); world.commandTarget(p, null);
  ticks(world, 0.2);
  assert.equal(c!.targetId, null);
});

test('navios vagam pelo mar todo, dentro do limite, fora do porto e das ilhas; monstros não saem do lugar', () => {
  const { world } = setup(true);
  const npcs = [...world.ships.values()].filter((s): s is NpcShip => s.kind === 'npc' && !s.def.fort);
  const start = new Map(npcs.map((s) => [s.id, { x: s.x, y: s.y }])), zones = new Map<number, Set<string>>();
  for (let i = 0; i < 240; i++) {
    ticks(world, 1);
    for (const s of npcs) {
      if (!s.def.pirate) continue;
      zones.set(s.id, (zones.get(s.id) ?? new Set()).add(zoneAt(s.x, s.y)));
      assert.ok(s.x >= 40 && s.y >= 40 && s.x <= world.map.w - 40 && s.y <= world.map.h - 40);
      assert.ok(!world.inPort(s), 'navio NPC no porto');
    }
  }
  const moved = (s: NpcShip) => Math.hypot(s.x - start.get(s.id)!.x, s.y - start.get(s.id)!.y);
  assert.ok(npcs.filter((s) => !s.def.pirate).every((s) => moved(s) === 0));
  assert.ok([...zones.values()].filter((z) => z.size > 1).length > zones.size / 2, 'a maioria cruzou zonas');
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

test('píer do porto é sólido: ninguém atravessa, o navio dá a volta e continua no porto', () => {
  for (const key of ['principal', 'correntes', 'motim'] as const) {
    const sea = new World((setup().world as unknown as { ev: WorldEvents }).ev, false, MAPS[key]), h = MAPS[key].harbor!;
    const p = player(sea, key), l1 = () => Math.abs(p.x - h.x) + Math.abs(p.y - h.y);
    assert.ok(sea.inPort(p) && l1() > 220, `${key}: nasce fora do píer`);
    for (let i = 0; i < 16; i++) for (const off of [0, 0.4, -1]) {
      const a = i / 16 * Math.PI * 2, R = 330;
      Object.assign(p, { x: h.x + Math.cos(a) * R, y: h.y + Math.sin(a) * R, angle: a + Math.PI, vx: 0, vy: 0 });
      sea.commandMove(p, h.x - Math.cos(a + off) * R, h.y - Math.sin(a + off) * R);
      let t = 0, path = 0, low = Infinity;
      for (; p.destX != null && t < 40; t += 1 / TICK_RATE) { const o = { x: p.x, y: p.y }; sea.tick(); path += Math.hypot(p.x - o.x, p.y - o.y); low = Math.min(low, l1()); }
      assert.equal(p.destX, null, `${key} ${i} ${off}: não chegou`);
      assert.ok(low > 221, `${key} ${i}: entrou no píer (${low})`);
      assert.ok(path < R * 3.2, `${key} ${i}: volta longa (${path})`);
    }
    // clicar no farol: encosta e fica no porto
    Object.assign(p, { x: h.x + 500, y: h.y + 120, vx: 0, vy: 0 });
    sea.commandMove(p, h.x, h.y);
    ticks(sea, 15);
    assert.equal(p.destX, null);
    assert.ok(sea.inPort(p) && l1() > 221, `${key}: encostou`);
    if (key !== 'principal') continue;
    // a regata termina ao chegar navegando no porto
    Object.assign(p, { x: h.x + 420, y: h.y, vx: 0, vy: 0 });
    p.regatta = { pts: [{ x: h.x, y: h.y }], i: 0, t: 0, lim: 600, len: 1000 };
    sea.commandMove(p, h.x, h.y);
    ticks(sea, 10);
    assert.equal(p.regatta, null);
  }
});

// ---------- estaleiro ----------
test('estaleiro: comprar exige porto, nível e ouro; troca mantém o casco proporcional', () => {
  const { world, notices } = setup();
  const p = player(world);
  const brig = SHIP_MODELS.bergantim;
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });

  p.gold = brig.price * 2;
  world.commandBuyShip(p, 'bergantim'); // nível 1: recusado
  assert.equal(p.model, 'sloop');
  assert.match(notices.at(-1)!, /requer nível 2/);

  p.xp = xpAt(brig.level); p.level = brig.level; p.rank = rankFor(p.level, p.xp);
  p.gold = brig.price - 1;
  world.commandBuyShip(p, 'bergantim');
  assert.equal(p.model, 'sloop');
  assert.match(notices.at(-1)!, /faltam 1/);

  p.gold = brig.price;
  p.hp = p.maxHp / 2;
  world.commandBuyShip(p, 'bergantim');
  assert.equal(p.gold, 0);
  assert.equal(p.model, 'bergantim');
  assert.deepEqual(p.fleet, ['sloop', 'bergantim']);
  assert.equal(p.maxHp, hpForRank(brig.hp, p.rank));
  assert.ok(Math.abs(p.hp / p.maxHp - 0.5) < 0.02);
  assert.equal(p.dmgMul, brig.dmg);

  world.commandSwitchShip(p, 'sloop'); // de volta à chalupa, sem pagar de novo
  assert.equal(p.model, 'sloop');
  world.commandBuyShip(p, 'bergantim');
  assert.equal(p.model, 'bergantim');
  assert.equal(p.gold, 0);

  Object.assign(p, { x: 600, y: 1800 }); // longe do porto
  world.commandSwitchShip(p, 'sloop');
  assert.equal(p.model, 'bergantim');
  world.commandSwitchShip(p, 'galeao');
  assert.equal(p.model, 'bergantim');
});

// ---------- missões ----------
test('missões: aceitar no porto, contar abates do tipo certo e receber uma vez', () => {
  const { world, notices } = setup();
  const p = player(world);
  const kill = (type: 'serpe' | 'abissal') => {
    const m = world.spawnMonster(type, { x: p.x + 200, y: p.y });
    m.hp = 1;
    engage(world, p, m.id); p.chase = false;
    for (let i = 0; i < 40 && !m.dead; i++) world.tick();
    assert.equal(m.dead, true);
  };

  Object.assign(p, { x: 600, y: 1800 });
  world.commandMission(p, 'accept', 'primeira_cacada'); // fora do porto
  assert.equal(p.missions.active.primeira_cacada, undefined);

  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  world.commandMission(p, 'accept', 'primeira_cacada');
  world.commandMission(p, 'accept', 'contrato_correntes'); // nível 2: recusado
  assert.deepEqual(p.missions.active, { primeira_cacada: 0 });

  Object.assign(p, { x: 600, y: 1800 });
  kill('abissal'); // tipo errado
  assert.equal(p.missions.active.primeira_cacada, 0);
  const goal = MISSIONS.primeira_cacada.goal.count;
  for (let i = 0; i < goal - 1; i++) kill('serpe');
  world.commandMission(p, 'claim', 'primeira_cacada'); // longe do porto
  kill('serpe'); kill('serpe'); // passa do objetivo: fica no teto
  assert.equal(p.missions.active.primeira_cacada, goal);
  assert.ok(notices.some((t) => /Missão cumprida: Primeira caçada/.test(t)));

  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  const gold = p.gold, xp = p.xp, chain = p.stock.corrente;
  world.commandMission(p, 'claim', 'primeira_cacada');
  assert.equal(p.gold, gold + MISSIONS.primeira_cacada.reward.gold);
  assert.equal(p.xp, xp + MISSIONS.primeira_cacada.reward.xp);
  assert.equal(p.stock.corrente, chain + 20);
  assert.deepEqual(p.missions, { active: {}, done: ['primeira_cacada'] });
  world.commandMission(p, 'accept', 'primeira_cacada'); // jornada não repete
  assert.deepEqual(p.missions.active, {});

  world.commandMission(p, 'accept', 'contrato_coralinas'); // contrato repete
  (p.missions.active as Record<string, number>).contrato_coralinas = MISSIONS.contrato_coralinas.goal.count;
  world.commandMission(p, 'claim', 'contrato_coralinas');
  world.commandMission(p, 'accept', 'contrato_coralinas');
  assert.equal((p.missions.active as Record<string, number>).contrato_coralinas, 0);
  assert.deepEqual(p.missions.done, ['primeira_cacada']);

  world.commandMission(p, 'abandon', 'contrato_coralinas');
  assert.deepEqual(p.missions.active, {});
});

test('missões: no máximo três ativas; dados do banco são corrigidos', () => {
  const { world } = setup();
  const p = player(world, 'A', xpForRank(12));
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  for (const k of ['primeira_cacada', 'mar_aberto', 'fogo_horizonte', 'lenda_leviata'] as const) world.commandMission(p, 'accept', k);
  assert.equal(Object.keys(p.missions.active).length, MAX_ACTIVE_MISSIONS);
  assert.equal(p.missions.active.lenda_leviata, undefined);

  assert.deepEqual(normalizeMissions({ active: { mar_aberto: 99, nada: 3, contrato_brasas: -2 }, done: ['primeira_cacada', 'contrato_brasas', 'x'] }),
    { active: { mar_aberto: MISSIONS.mar_aberto.goal.count, contrato_brasas: 0 }, done: ['primeira_cacada'] });
  assert.deepEqual(normalizeMissions('lixo'), { active: {}, done: [] });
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

  engage(world, a, b.id); a.chase = false; a.attacking = false;
  b.ward = b.maxWard = 0; // só o casco
  world.commandUse(a, 'foguete');
  assert.equal(a.stock.foguete, START_STOCK.foguete - 1);
  ticks(world, 1);
  assert.equal(b.hp, b.maxHp - ROCKET.dmg);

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
  engage(world, a, b.id); a.chase = false;
  ticks(world, 1);
  assert.ok(Math.abs(b.hp - (b.maxHp - AMMO.ferro.dmg / SALVO_REF * SHIELD.pass)) < 1e-6, `casco ${b.hp}`);
  world.commandUse(b, 'escudo'); // acabou o estoque
  ticks(world, SHIELD.time);
  assert.equal(b.shieldT, 0);
});

test('criaturas nascem espalhadas pela faixa da zona, não amontoadas', () => {
  const { world } = setup(true);
  for (const k of ['serpe', 'abissal', 'brasa'] as const) {
    const { lo, hi } = monsterBand(MONSTERS[k].zone);
    const list = [...world.ships.values()].filter((o): o is NpcShip => o.kind === 'npc' && o.type === k);
    assert.equal(list.length, MONSTERS[k].count);
    for (const m of list) {
      const d = Math.hypot(m.x - HARBOR.x, m.y - HARBOR.y);
      assert.ok(d >= lo && d <= hi, `${k} fora da faixa: ${d}`);
    }
    // nenhuma criatura colada em outra da mesma espécie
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
  engage(world, a, m.id); a.chase = false;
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

// ---------- armas ----------
test('armeiro: comprar exige porto, nível e ouro; trocar atrasa o disparo', () => {
  const { world, notices } = setup();
  const p = player(world, 'A', xpAt(WEAPONS.longo.level));
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  p.gold = WEAPONS.longo.price - 1;
  world.commandBuyWeapon(p, 'longo');
  assert.match(notices.at(-1)!, /Ouro insuficiente/);
  world.commandBuyWeapon(p, 'morteiro'); // nível baixo
  assert.match(notices.at(-1)!, /requer nível/);
  p.gold = WEAPONS.longo.price;
  Object.assign(p, { x: 600, y: 1800 });
  world.commandBuyWeapon(p, 'longo'); // fora do porto
  assert.match(notices.at(-1)!, /só atende dentro do porto/);
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  world.commandBuyWeapon(p, 'longo');
  assert.equal(p.gold, 0);
  assert.deepEqual(p.weapons, ['bronze', 'longo']);
  assert.equal(p.weapon, 'longo');
  assert.ok(p.cooldown >= WEAPON_SWAP_DELAY - 0.01);

  // trocar vale no mar
  Object.assign(p, { x: 600, y: 1800 });
  p.cooldown = 0;
  world.commandEquipWeapon(p, 'bronze');
  assert.equal(p.weapon, 'bronze');
  assert.equal(p.cooldown, WEAPON_SWAP_DELAY);
  world.commandEquipWeapon(p, 'morteiro'); // não comprada
  assert.equal(p.weapon, 'bronze');
});

test('canhão longo alcança onde o de bronze não chega', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  const far = (AMMO.ferro.range + ammoFor('ferro', 'longo').range) / 2;
  Object.assign(b, { x: a.x + far, y: a.y });
  engage(world, a, b.id); a.chase = false;
  ticks(world, 3);
  assert.equal(b.hp, b.maxHp); // bronze: fora de alcance
  a.weapons.push('longo');
  world.commandEquipWeapon(a, 'longo');
  ticks(world, WEAPON_SWAP_DELAY + 2);
  assert.ok(b.hp < b.maxHp);
});

test('morteiro: cai no ponto mirado, fere a área e poupa quem atirou e o grupo', () => {
  const { world, sent } = setup();
  const a = player(world, 'A', xpAt(WEAPONS.morteiro.level)), ally = player(world, 'Aliado', xpForRank(5));
  party(world, sent, a, ally);
  a.weapons.push('morteiro'); a.weapon = 'morteiro';
  Object.assign(a, { x: 2000, y: 2000 - 700 });
  const r = WEAPONS.morteiro.splash!;
  const m1 = world.spawnMonster('corsario', { x: a.x + 300, y: a.y });
  const m2 = world.spawnMonster('corsario', { x: a.x + 300 + r * 0.6, y: a.y });
  const out = world.spawnMonster('corsario', { x: a.x + 300 + r + 60, y: a.y });
  for (const m of [m1, m2, out]) { m.hp = m.maxHp = 5000; m.cooldown = 99; m.heldT = 99; }
  Object.assign(ally, { x: m1.x, y: m1.y + 20 });
  engage(world, a, m1.id); a.chase = false;
  ticks(world, 2.5);
  assert.ok(m1.hp < m1.maxHp && m2.hp < m2.maxHp, 'a área não pegou');
  assert.ok(m1.maxHp - m1.hp > m2.maxHp - m2.hp, 'o centro deveria levar mais');
  assert.equal(out.hp, out.maxHp);
  assert.equal(ally.hp, ally.maxHp);
  assert.equal(a.hp, a.maxHp);
});

test('morteiro: alvo que sai do lugar escapa', () => {
  const { world } = setup();
  const { a, b } = duel(world, WEAPONS.morteiro.level);
  a.weapons.push('morteiro'); a.weapon = 'morteiro';
  engage(world, a, b.id); a.chase = false;
  for (let i = 0; i < TICK_RATE && a.cooldown <= 0; i++) world.tick(); // disparou
  Object.assign(b, { y: b.y + 400, destX: null, destY: null }); // saiu de baixo
  ticks(world, 1.5);
  assert.equal(b.hp, b.maxHp);
});

// ---------- Mar das Brumas ----------
/** Leva os capitães do mar principal para a instância, como o servidor de rede faz. */
function enter(world: World, inst: World, crew: PlayerShip[]) {
  for (const m of crew) { world.detach(m.id); inst.attach(m); }
  inst.startRun(crew);
}
type Hit = { damage: (t: NpcShip | PlayerShip, n: number, by: number | null, at: null) => void };
const hit = (w: World, t: NpcShip | PlayerShip, n: number, by: number | null) => (w as unknown as Hit).damage(t, n, by, null);

test('brumas: entrar exige porto, nível, bilhete e ser o líder; só vai quem está no porto', () => {
  const { world, sent, notices } = setup();
  const lead = player(world, 'Líder', xpAt(BONUS.minLevel)), mate = player(world, 'Junto', xpAt(BONUS.minLevel));
  const away = player(world, 'Longe', xpAt(BONUS.minLevel)), newbie = player(world, 'Novato');
  for (const s of [lead, mate, away, newbie]) Object.assign(s, { x: HARBOR.x + 40, y: HARBOR.y });
  Object.assign(away, { x: 600, y: 1800 });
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
  assert.ok(notices.some((t) => /só entra quem está no porto/.test(t)));
});

test('brumas: ondas em sequência, baú no fim e volta ao porto', () => {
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
  assert.equal(a.hp, Math.ceil(a.maxHp * RESPAWN_HP)); // volta com parte do casco; o porto termina o conserto
  assert.ok(world.inPort(a));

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
  const att = { acc: 0.85, crit: 0.06, critMul: COMBAT.critMul, guns: 8 };
  const all = rollSalvo(100, att, 0.05, () => 0.5); // toda bala acerta, nenhuma crítica
  assert.equal(all.hits, 8);
  assert.equal(all.crits, 0);
  assert.ok(Math.abs(all.dmg - 100 / SALVO_REF) < 1e-9);
  assert.equal(rollSalvo(100, att, 0.05, () => 0.99).hits, 0); // tudo na água
  const crit = rollSalvo(100, att, 0.05, () => 0.01);
  assert.equal(crit.crits, 8);
  assert.ok(Math.abs(crit.dmg - 100 / SALVO_REF * COMBAT.critMul) < 1e-9);
  // limites da chance de acerto
  assert.equal(hitChance(0.5, 0.9), COMBAT.minHit);
  assert.equal(hitChance(2, 0), COMBAT.maxHit);
  // a média de muitas salvas fica perto do dano de referência
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let sum = 0;
  const ref = { acc: COMBAT.refHit + 0.05, crit: COMBAT.crit, critMul: COMBAT.critMul, guns: 8 };
  for (let i = 0; i < 4000; i++) sum += rollSalvo(100, ref, 0.05, rnd).dmg;
  assert.ok(Math.abs(sum / 4000 - 100) < 3, `média ${sum / 4000}`);
});

test('salva errada não fere, mas conta como combate', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  world.rng = () => 0.99;
  engage(world, a, b.id); a.chase = false; world.commandAttack(a, true);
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
  engage(world, a, b.id); a.chase = false; world.commandAttack(a, true);
  ticks(world, 1);
  const total = AMMO.ferro.dmg / SALVO_REF; // salva cheia, sem crítico
  assert.ok(Math.abs((b.maxWard - b.ward) - total * WARD.absorb) < 1e-6);
  assert.ok(Math.abs((b.maxHp - b.hp) - total * (1 - WARD.absorb)) < 1e-6);
  world.commandAttack(a, false);
  ticks(world, REPAIR.combatLock + 1 / WARD.regen + 0.5);
  assert.equal(b.ward, b.maxWard);
});

test('redução de dano, luneta e couraça de cobre', () => {
  const { world } = setup();
  const { a, b } = duel(world);
  const before = world.combatOf(a);
  world.commandUpgrade(a, 'mira'); // fora do porto: recusado
  a.gold = 100_000; Object.assign(a, { x: HARBOR.x, y: HARBOR.y });
  world.commandUpgrade(a, 'mira');
  world.commandUpgrade(a, 'couraca');
  const after = world.combatOf(a);
  assert.ok(Math.abs(after.acc - before.acc - UPGRADES.mira.perLevel) < 1e-9);
  assert.ok(after.dr > before.dr);
  assert.ok(a.maxWard > b.maxWard);
  // casco grosso: o galeão perde menos casco que a chalupa no mesmo tiro
  const npc = world.spawnMonster('serpe', { x: 300, y: 300 });
  assert.equal(world.combatOf(npc).guns, 1);
  b.ward = b.maxWard = 0;
  b.def = SHIP_MODELS.galeao;
  const hp = b.hp;
  (world as unknown as { damage: (t: PlayerShip, n: number, by: null, x: null) => void }).damage(b, 100, null, null);
  assert.ok(Math.abs(hp - b.hp - 100 * (1 - SHIP_MODELS.galeao.dr)) < 1e-9);
});

// ---------- mapas por nível ----------
/** Capitão já adiantado, pelo posto. */
function veteran(w: World, name: string, rank: number, done: MissionKey[] = []) {
  const s = player(w, name, xpForRank(rank));
  s.missions.done = [...new Set([...s.missions.done, ...done])];
  s.level = playerLevel(s.missions.done); s.rank = rankFor(s.level, s.xp);
  return s;
}

test('subir de nível: todas as missões, a meta de experiência e a missão pirata; o que passa da meta continua contando', () => {
  const { world, notices } = setup();
  const p = player(world, 'Grumete'), gain = (n: number) => (world as unknown as { gainXp: (s: PlayerShip, n: number) => void }).gainXp(p, n);
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y });
  gain(xpGoal(1) + 5000);
  assert.equal(p.xp, xpGoal(1) + 5000); // nada se perde
  assert.equal(p.level, 1);
  assert.equal(p.rank, topRank(1));
  assert.match(notices.join('|'), /Meta de experiência do nível 1 alcançada/);
  world.commandMission(p, 'accept', 'pirata_farol');
  assert.match(notices.at(-1)!, /falta receber 3 missões do nível 1/);
  const finish = (k: MissionKey) => { world.commandMission(p, 'accept', k); assert.equal(p.missions.active[k], 0, k); p.missions.active[k] = MISSIONS[k].goal.count; world.commandMission(p, 'claim', k); };
  for (const k of levelMissions(1)) finish(k);
  assert.equal(p.level, 1);
  assert.equal(notices.filter((n) => /Missão pirata liberada/.test(n)).length, 1);
  finish('pirata_farol');
  assert.equal(p.level, 2);
  assert.ok(p.rank > topRank(1), 'a experiência guardada já vale no nível novo');
  assert.match(notices.join('|'), /Nível 2! O Mar das Correntes está aberto/);
  assert.ok(p.pearls >= MISSIONS.pirata_farol.reward.pearls);
  // sem a meta de experiência, as missões sozinhas não liberam
  assert.match(missionBlock('pirata_correntes', 2, 0, [...doneAt(2), ...levelMissions(2)])!, /de experiência para a meta/);
});

test('cada nível tem as suas missões, a missão pirata do mar dele e um mar novo', () => {
  assert.equal(PIRATE_MISSIONS.length, MAX_LEVEL);
  for (let l = 1; l <= MAX_LEVEL; l++) {
    const sea = SEA_KEYS.find((k) => MAPS[k].grid && MAPS[k].minLevel === l)!;
    assert.ok(sea, `mar do nível ${l}`);
    assert.equal(levelMissions(l).length, 3);
    const pirate = MISSIONS[levelPath(l, 0, []).pirate];
    assert.deepEqual([pirate.level, pirate.goal.kind, (pirate.goal as { sea?: string }).sea], [l, 'pirate', sea]);
    assert.ok(MONSTER_KEYS.some((k) => (MONSTERS[k].sea ?? 'principal') === sea && MONSTERS[k].pirate && MONSTERS[k].count > 0));
    // dá para chegar ao mar passando só pelos já abertos
    if (l > 1) assert.ok(MAPS[sea].passages.some((g) => MAPS[g.to].minLevel < l));
  }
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
  const novato = player(world, 'Novato', xpForRank(6));
  Object.assign(novato, edge); world.commandCross(novato);
  assert.match(notices.at(-1)!, /a partir do nível 2/);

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
  const [who, to, at] = trips[0]!, sea = MAPS.correntes;
  assert.deepEqual([who, to], ['Veterano', 'correntes']);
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

test('cada mar tem suas criaturas, longe do porto e das passagens', () => {
  const { world } = setup();
  const ev = (world as unknown as { ev: WorldEvents }).ev;
  for (const key of ['correntes', 'tormenta'] as const) {
    const sea = new World(ev, true, MAPS[key], world.shared);
    const m = MAPS[key], npcs = [...sea.ships.values()].filter((o): o is NpcShip => o.kind === 'npc' && !o.def.fort);
    assert.equal(sea.forts.size, FORT_KEYS.filter((f) => FORTS[f].sea === key).length); // e os fortes de clã
    assert.ok(sea.forts.size >= 2);
    const kinds = MONSTER_KEYS.filter((k) => MONSTERS[k].sea === key && !MONSTERS[k].fort);
    assert.ok(kinds.length >= 3);
    const solo = kinds.filter((k) => !MONSTERS[k].pirate), pirates = npcs.filter((n) => n.def.pirate);
    assert.equal(npcs.length - pirates.length, solo.reduce((n, k) => n + MONSTERS[k].count, 0));
    assert.ok(pirates.length >= kinds.reduce((n, k) => n + (MONSTERS[k].pirate && !MONSTERS[k].admiral ? MONSTERS[k].count * MONSTERS[k].pirate!.fleet[0] : 0), 0));
    for (const n of npcs) {
      assert.equal(n.def.sea, key);
      assert.ok(Math.hypot(n.x - m.harbor!.x, n.y - m.harbor!.y) > m.harbor!.r + 200, `${n.name} perto do porto`);
      if (!n.def.pirate) for (const g of m.passages) assert.ok(Math.hypot(n.x - g.x, n.y - g.y) > g.r + 200, `${n.name} na passagem`);
      assert.ok(n.x > 0 && n.y > 0 && n.x < m.w && n.y < m.h);
    }
    assert.equal(sea.bossT, Infinity); // o Leviatã só no mar inicial
  }
});

test('fora do mar inicial o combate entre capitães vale em todo lugar, menos no porto', () => {
  const { world } = setup();
  const ev = (world as unknown as { ev: WorldEvents }).ev;
  const sea = new World(ev, false, MAPS.correntes, world.shared);
  sea.rng = () => 0.5;
  const a = veteran(sea, 'A', 12), b = veteran(sea, 'B', 12);
  const h = MAPS.correntes.harbor!;
  Object.assign(a, { x: h.x + 500, y: h.y }); Object.assign(b, { x: h.x + 500 + AMMO.ferro.range - 60, y: h.y });
  engage(sea, a, b.id); sea.commandAttack(a, true); a.chase = false;
  ticks(sea, 1);
  assert.ok(b.hp < b.maxHp || b.ward < b.maxWard);
  assert.equal(homeSea('correntes', 2), 'correntes');
  assert.equal(homeSea('correntes', 1), 'principal');
  assert.equal(homeSea('brumas', 6), 'principal');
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
  engage(world, p, m.id); p.chase = false;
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
  Object.assign(p, { x: HARBOR.x, y: HARBOR.y }); p.stock.arpao = 0;
  world.tick();
  assert.equal(p.stock.arpao, HARPOON.reserve); // o porto completa o mínimo
});

test('arpão não fere navios piratas e para quando acaba', () => {
  const { world, notices } = setup();
  const p = strong(world);
  const [c] = world.spawnFleet('corsario', { x: 600 + 250, y: 1800 }, 1);
  c!.hp = c!.maxHp = 1e6;
  engage(world, p, c!.id); p.chase = false;
  ticks(world, 2);
  assert.equal(p.stock.arpao, START_STOCK.arpao);
  const m = world.spawnMonster('abissal', { x: 600, y: 1800 + 200 });
  m.hp = m.maxHp = 1e6;
  p.stock.arpao = 1;
  engage(world, p, m.id); p.chase = false;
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
  engage(world, p, a!.id); p.chase = false;
  ticks(world, 1);
  assert.equal(a!.targetId, p.id);
  assert.equal(b!.targetId, null);
});

test('cota de piratas afundados traz o almirante; recompensa dividida pelo dano e sem renascer', () => {
  const { world, announces, notices } = setup();
  const a = strong(world, 'A'), b = strong(world, 'B');
  b.y = 1850;
  for (const p of [a, b]) p.missions.active.cabeca_almirante = 0;
  world.pirateSunk = ADMIRAL.quota - 1;
  const [c] = world.spawnFleet('corsario', { x: 600 + 250, y: 1800 }, 1);
  c!.hp = 1;
  engage(world, a, c!.id); a.chase = false;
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
  engage(world, b, adm.id); b.chase = false; a.attacking = false;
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
  c!.x = 600 + BOARD.approach + 100;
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

  const adm = world.spawnMonster('alm_farol', { x: 700, y: 1800 });
  adm.hp = 1;
  engage(world, p, adm.id); world.commandAttack(p, false);
  p.boardCd = 0;
  world.commandBoard(p);
  assert.match(notices.at(-1)!, /não se rendem/);
});

test('abordagem pedida de longe: o navio encosta sozinho e lança os ganchos', () => {
  const { world, notices } = setup();
  const p = strong(world, 'Encosta', 12);
  const [c] = world.spawnFleet('corsario', { x: 600 + 350, y: 1800 }, 1);
  c!.hp = c!.maxHp * 0.2; c!.wanderT = 1e9; c!.heldT = 0;
  engage(world, p, c!.id); world.commandAttack(p, false);
  world.commandBoard(p);
  assert.equal(p.boarding, null);
  assert.equal(p.boardGoal, c!.id);
  assert.match(notices.at(-1)!, /Encostando/);
  ticks(world, 4);
  assert.ok(p.boarding || c!.dead, 'chegou perto e abordou');
  assert.equal(p.boardGoal, null);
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
  engage(world, p, c!.id); p.chase = false;
  ticks(world, 1);
  assert.equal(p.missions.active.contrato_piratas, 1);
  assert.equal(p.missions.active.contrato_cacador, 0);
});

// ---------- progressão profunda ----------
const inPort = (p: PlayerShip) => Object.assign(p, { x: HARBOR.x + 40, y: HARBOR.y + 40 });

test('árvore de habilidades: um ponto por posto, ramos liberados por pontos gastos', () => {
  const { world, notices } = setup();
  const p = veteran(world, 'Sabio', 5, []); // 4 pontos
  const hp0 = p.maxHp;
  world.commandSkill(p, 'learn', 'recarga_rapida');
  assert.match(notices.at(-1)!, /libera com 5 pontos/);
  for (let i = 0; i < 2; i++) world.commandSkill(p, 'learn', 'madeira_dura');
  assert.equal(p.skills.ranks.madeira_dura, 2);
  assert.ok(p.maxHp > hp0);
  assert.equal(p.bonus.hp, SKILLS.madeira_dura.per * 2);
  world.commandSkill(p, 'learn', 'canhoneiro'); world.commandSkill(p, 'learn', 'canhoneiro');
  world.commandSkill(p, 'learn', 'mercador');
  assert.match(notices.at(-1)!, /Sem pontos livres/);
  assert.equal(spentPoints(p.skills.ranks), skillPoints(p.rank));
  assert.ok(Math.abs(p.dmgMul - (1 + 2 * SKILLS.canhoneiro.per)) < 1e-9);
});

test('redistribuir: só no porto, a primeira grátis e depois em pérolas', () => {
  const { world, notices } = setup();
  const p = veteran(world, 'Indeciso', 4, []);
  world.commandSkill(p, 'learn', 'mercador');
  Object.assign(p, { x: 600, y: 1800 });
  world.commandSkill(p, 'reset');
  assert.match(notices.at(-1)!, /só no porto/);
  inPort(p);
  world.commandSkill(p, 'reset');
  assert.equal(spentPoints(p.skills.ranks), 0);
  assert.equal(p.skills.respecs, 1);
  world.commandSkill(p, 'learn', 'mercador');
  world.commandSkill(p, 'reset');
  assert.match(notices.at(-1)!, new RegExp(`custa ${respecCost(1)} pérolas`));
  p.pearls = 10;
  world.commandSkill(p, 'reset');
  assert.equal(p.pearls, 10 - respecCost(1));
  assert.equal(p.skills.respecs, 2);
});

test('módulos: comprar com pérolas, encaixar no navio em uso e os bônus valem só nele', () => {
  const { world, notices } = setup();
  const p = veteran(world, 'Joalheiro', 10, []);
  inPort(p);
  world.commandModule(p, 'buy', 'chapa_cobre');
  assert.match(notices.at(-1)!, /custa 5 pérolas/);
  p.pearls = 20;
  world.commandModule(p, 'buy', 'chapa_cobre');
  assert.equal(p.pearls, 20 - MODULES.chapa_cobre.pearls);
  assert.equal(p.modules.owned.chapa_cobre, 1);
  const hp0 = p.maxHp;
  world.commandModule(p, 'fit', 'chapa_cobre', 0);
  assert.equal(p.modules.fit.sloop![0], 'chapa_cobre');
  assert.ok(p.maxHp > hp0);
  world.commandModule(p, 'fit', 'chapa_cobre', 1); // a chalupa só tem 1 encaixe
  assert.equal(p.modules.fit.sloop!.length, MODULE_SLOTS.sloop);
  // outro navio: o módulo já está na chalupa
  p.fleet.push('escuna'); world.commandSwitchShip(p, 'escuna');
  assert.equal(p.bonus.hp, 0);
  world.commandModule(p, 'fit', 'chapa_cobre', 0);
  assert.match(notices.at(-1)!, /Nenhum Chapa de cobre livre/);
  world.commandSwitchShip(p, 'sloop');
  assert.equal(p.bonus.hp, MODULES.chapa_cobre.bonus.hp);
  world.commandModule(p, 'unfit', undefined, 0);
  assert.equal(p.bonus.hp, 0);
  Object.assign(p, { x: 600, y: 1800 });
  world.commandModule(p, 'fit', 'chapa_cobre', 0);
  assert.match(notices.at(-1)!, /só se encaixam no porto/);
});

test('pechincha baixa o preço da loja; mercador aumenta o ouro das caçadas', () => {
  const { world } = setup();
  const p = veteran(world, 'Mercador', 12);
  for (let i = 0; i < 5; i++) world.commandSkill(p, 'learn', 'mercador');
  for (let i = 0; i < 3; i++) world.commandSkill(p, 'learn', 'pechincha');
  assert.equal(p.skills.ranks.pechincha, 3);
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
    engage(world, p, m.id); p.chase = false;
    ticks(world, 1);
    assert.equal(p.gold - g0, Math.round(MONSTERS.serpe.gold[1] * (1 + p.bonus.gold)));
  } finally { Math.random = rnd; }
});

test('pérolas: almirante dá pérolas a todos e módulo raro a quem mais bateu', () => {
  const { world } = setup();
  const a = strong(world, 'A'), b = strong(world, 'B'); b.y = 1850;
  const adm = world.spawnMonster('alm_farol', { x: 850, y: 1820 });
  adm.wanderT = 1e9; adm.hp = 1;
  adm.dmgBy.set(a.id, 2000); adm.dmgBy.set(b.id, 600);
  engage(world, b, adm.id); b.chase = false;
  ticks(world, 1);
  assert.ok(adm.dead);
  for (const p of [a, b]) assert.ok(p.pearls >= MONSTERS.alm_farol.pearls![0]);
  const rares = (p: PlayerShip) => MODULE_KEYS.filter((k) => MODULES[k].rare).reduce((n, k) => n + (p.modules.owned[k] ?? 0), 0);
  assert.equal(rares(a), 1);
  assert.equal(rares(b), 0);
});

test('capitão mantém a mesma velocidade na curva e na chegada, e para no ponto', () => {
  const { world } = setup();
  const s = player(world), open = { x: HARBOR.x, y: HARBOR.y - 900 };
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
  Object.assign(s, { x: HARBOR.x, y: HARBOR.y - 900 });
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
