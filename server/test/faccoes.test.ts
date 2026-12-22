import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO,
  ELEMENTS, ELEMENT_KEYS, ELEMENT_MUL, FACTIONS, FACTION_KEYS, MAPS, MISSION_KEYS, MONSTERS, MONSTER_KEYS, NO_UPGRADES, REP,
  START_STOCK, TICK_RATE, elementMul, factionHunting, missionDef, normalizeRep, repTier, xpForLevel,
} from '@seawar/shared';
import { AuthService } from '../src/auth.ts';
import { SqliteRepo } from '../src/db/sqlite.ts';
import { World, type NpcShip, type PlayerShip, type WorldEvents } from '../src/game/world.ts';

/** marca o alvo e manda atacar */
const engage = (w: World, p: PlayerShip, id: number) => { w.commandTarget(p, id); w.commandAttack(p, true); };

function setup() {
  const notices: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} };
  const world = new World(ev, false, MAPS.cinzas);
  world.rng = () => 0.5; // todas as balas acertam, nenhuma é crítica
  return { world, notices };
}
let acc = 1;
const captain = (w: World, level = 40) => {
  const p = w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
    missions: { active: {}, done: ['prova_travessia', 'prova_tormenta', 'prova_cinzas'] }, gold: 100_000, kills: 0, deaths: 0, xp: xpForLevel(level),
    stock: { ...START_STOCK, geada: 500, centelha: 500, lastro: 500 }, upgrades: { ...NO_UPGRADES } });
  Object.assign(p, { x: 900, y: 900 });
  return p;
};
const ticks = (w: World, seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) w.tick(); };
/** criatura parada e inofensiva perto do capitão */
function beast(w: World, key: Parameters<World['spawnMonster']>[0], near: PlayerShip, hp = 1e8) {
  const m = w.spawnMonster(key, { x: near.x + 220, y: near.y });
  m.wanderT = 1e9; m.maxHp = m.hp = hp; m.def = { ...m.def, dmg: 0, speed: 0 };
  return m;
}
/** dano de uma salva com a munição dada */
function salvo(w: World, p: PlayerShip, m: NpcShip, ammo: 'geada' | 'centelha' | 'lastro') {
  w.commandAmmo(p, ammo);
  p.harpoonCd = 0; // monstro: a munição vai na ponta do arpão
  const before = m.hp;
  engage(w, p, m.id);
  ticks(w, 1.2);
  w.commandAttack(p, false);
  ticks(w, 0.6);
  return before - m.hp;
}

test('elementos: cada um tem um oposto que volta para ele, e a tabela de dano', () => {
  for (const e of ELEMENT_KEYS) assert.equal(ELEMENTS[ELEMENTS[e].opposite].opposite, e);
  assert.equal(elementMul('gelo', 'fogo'), ELEMENT_MUL.strong);
  assert.equal(elementMul('fogo', 'fogo'), ELEMENT_MUL.same);
  assert.equal(elementMul('terra', 'fogo'), 1);
  assert.equal(elementMul(undefined, 'fogo'), 1);
  assert.equal(elementMul('gelo', undefined), 1);
  // toda munição elemental tem um elemento diferente; o fogo é a brasa
  const els = Object.values(AMMO).map((a) => a.element).filter(Boolean);
  assert.deepEqual([...els].sort(), [...ELEMENT_KEYS].sort());
  assert.equal(AMMO.brasa.element, 'fogo');
});

test('facções: uma por elemento, cada uma caça o oposto, e toda presa existe no mar', () => {
  assert.deepEqual(FACTION_KEYS.map((k) => FACTIONS[k].element).sort(), [...ELEMENT_KEYS].sort());
  for (const e of ELEMENT_KEYS) {
    assert.equal(FACTIONS[factionHunting(e)].element, ELEMENTS[e].opposite);
    assert.ok(MONSTER_KEYS.some((m) => MONSTERS[m].element === e && MONSTERS[m].count > 0), `nenhuma criatura de ${e}`);
  }
  // cada facção tem um contrato
  for (const f of FACTION_KEYS) assert.ok(MISSION_KEYS.some((k) => missionDef(k).faction === f && missionDef(k).repeat), f);
  assert.equal(repTier(0), 0);
  assert.equal(repTier(REP.tiers[2]), 2);
  assert.equal(repTier(REP.tiers[2] - 1), 1);
  assert.equal(repTier(REP.max), REP.tiers.length - 1);
  assert.deepEqual(normalizeRep({ geada: '120', pedra: -5, nada: 9, fornalha: 1e9 }), { geada: 120, fornalha: REP.max });
});

test('munição do elemento oposto fere mais; a do mesmo elemento, menos', () => {
  const { world } = setup();
  const p = captain(world);
  const m = beast(world, 'vulcanica', p); // fogo
  const forte = salvo(world, p, m, 'geada');
  const neutra = salvo(world, p, m, 'lastro');
  assert.ok(Math.abs(forte / neutra - ELEMENT_MUL.strong) < 0.05, `forte/neutra = ${forte / neutra}`);
  const t = beast(world, 'cinzenta', p); // raio
  const igual = salvo(world, p, t, 'centelha');
  const contra = salvo(world, p, t, 'lastro');
  assert.ok(Math.abs(igual / contra - ELEMENT_MUL.same / ELEMENT_MUL.strong) < 0.05, `igual/contra = ${igual / contra}`);
});

test('afundar uma criatura elemental dá reputação à facção que a caça, com aviso de patamar', () => {
  const { world, notices } = setup();
  const p = captain(world);
  p.rep.geada = REP.tiers[2] - 1;
  const m = beast(world, 'vulcanica', p, 1);
  salvo(world, p, m, 'lastro');
  assert.equal(p.rep.geada, REP.tiers[2] - 1 + REP.perKill(MONSTERS.vulcanica.level));
  assert.ok(notices.some((n) => /Vigília da Geada: agora você é Aliado/.test(n)));
  assert.equal(p.rep.pedra, undefined);
});

test('reputação alta dá mais moeda regional e mais dano nas presas da facção', () => {
  const { world } = setup();
  const p = captain(world), q = captain(world);
  q.rep.geada = REP.tiers[4]; // Exaltado: moeda em dobro e dano a mais
  const a = beast(world, 'vulcanica', p), b = beast(world, 'vulcanica', q);
  const comum = salvo(world, p, a, 'lastro'), honrado = salvo(world, q, b, 'lastro');
  assert.ok(Math.abs(honrado / comum - (1 + REP.dmg)) < 0.02, `${honrado / comum}`);
  // moeda: 2 a 3 normal; o sorteio vezes dois (4 a 7) para quem é Exaltado
  for (let i = 0; i < 5; i++) {
    const before = [p.coins.obsidiana, q.coins.obsidiana];
    salvo(world, p, beast(world, 'vulcanica', p, 1), 'lastro');
    salvo(world, q, beast(world, 'vulcanica', q, 1), 'lastro');
    const gp = p.coins.obsidiana - before[0]!, gq = q.coins.obsidiana - before[1]!;
    assert.ok(gp >= 2 && gp <= 3, `normal ${gp}`);
    assert.ok(gq >= 4 && gq <= 7, `exaltado ${gq}`);
  }
});

test('contrato de facção: pede Aliado, conta criaturas do elemento e paga reputação', () => {
  const { world, notices } = setup();
  const p = captain(world);
  const h = world.map.harbor!;
  Object.assign(p, { x: h.x, y: h.y });
  world.commandMission(p, 'accept', 'contrato_geada');
  assert.match(notices.at(-1)!, /requer ser Aliado da Vigília da Geada/);
  p.rep.geada = REP.tiers[REP.contracts];
  world.commandMission(p, 'accept', 'contrato_geada');
  assert.equal(p.missions.active.contrato_geada, 0);
  Object.assign(p, { x: 900, y: 900 });
  salvo(world, p, beast(world, 'cinzenta', p, 1), 'lastro'); // raio: não conta
  assert.equal(p.missions.active.contrato_geada, 0);
  salvo(world, p, beast(world, 'vulcanica', p, 1), 'lastro'); // fogo: conta
  assert.equal(p.missions.active.contrato_geada, 1);
  p.missions.active.contrato_geada = missionDef('contrato_geada').goal.count;
  Object.assign(p, { x: h.x, y: h.y });
  const rep = p.rep.geada!, stock = p.stock.geada;
  world.commandMission(p, 'claim', 'contrato_geada');
  assert.equal(p.rep.geada, rep + missionDef('contrato_geada').reward.rep!);
  assert.equal(p.stock.geada, stock + missionDef('contrato_geada').reward.stock!.geada!);
  assert.equal(p.missions.active.contrato_geada, undefined);
});

test('reputação fica salva no banco', async () => {
  const repo = new SqliteRepo(':memory:');
  const auth = new AuthService(repo);
  const r = await auth.register('Faccioso', 'senha-de-teste-1');
  if (!r.ok) throw new Error('conta');
  const id = r.account.id;
  const p0 = await repo.getProgress(id);
  assert.deepEqual(p0?.rep, {});
  await repo.saveProgress({ ...p0!, accountId: id, rep: { geada: 1500, pedra: 20 } });
  const p1 = await repo.getProgress(id);
  assert.deepEqual(p1?.rep, { geada: 1500, pedra: 20 });
});
