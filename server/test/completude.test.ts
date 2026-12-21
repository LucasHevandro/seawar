import assert from 'node:assert/strict';
import { test } from 'node:test';
import { patchMul, MONSTERS, MONSTER_KEYS, MISSIONS, MISSION_KEYS, type MonsterKey, BELL, HARBOR, MODULE_SLOTS, normalizeModules, normalizeSkills, spentPoints, MAPS, NO_UPGRADES, RESPAWN_HP, SEA_KEYS, START_STOCK, USE_COOLDOWN, xpForLevel, type ServerMsg } from '@seawar/shared';
import { World, newShared, type WorldEvents } from '../src/game/world.ts';

function setup() {
  const notices: string[] = [], sent: ServerMsg[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: (_s, m) => sent.push(m), broadcast: () => {} };
  const world = new World(ev, false, MAPS.principal, newShared());
  return { world, notices, sent, last: () => notices.at(-1) ?? '' };
}
let acc = 1;
const captain = (w: World, lvl = 20) => w.addPlayer({ accountId: acc++, name: `Cap${acc}`, pvpKills: 0, weapons: ['bronze'], weapon: 'bronze', color: '#fff', model: 'sloop', fleet: ['sloop'],
  missions: { active: {}, done: [] }, gold: 0, kills: 0, deaths: 0, xp: xpForLevel(lvl), stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES } });

test('placa do navio leva a divisão da liga do capitão', () => {
  const { world } = setup();
  const p = captain(world);
  assert.equal(World.pack(p).dv, undefined);
  p.div = 'ouro';
  assert.equal(World.pack(p).dv, 'ouro');
});

test('cada mar de região tem bioma próprio; o Mar do Farol fica no clássico', () => {
  assert.equal(MAPS.principal.biome, undefined);
  for (const k of ['correntes', 'tormenta', 'cinzas', 'miragens', 'eclipse', 'fenda'] as const) assert.ok(MAPS[k].biome, `${k} sem bioma`);
  assert.ok(SEA_KEYS.length > 0);
});

test('Sino das Marés: salta na direção do destino, gasta o item e entra em recarga', () => {
  const { world, last } = setup();
  const p = captain(world);
  Object.assign(p, { x: 400, y: 3800, angle: 0, destX: 3000, destY: 3800 });
  p.stock.sino = 2;
  world.commandUse(p, 'sino');
  assert.ok(Math.abs(p.x - (400 + BELL.range)) <= 40, `saltou para x=${p.x}`);
  assert.equal(p.stock.sino, 1);
  assert.equal(p.itemCd.sino, USE_COOLDOWN.sino);
  world.commandUse(p, 'sino');
  assert.match(last(), /recarga/);
  assert.equal(p.stock.sino, 1);
});

test('Sino das Marés: sem mar livre (borda do mapa) não gasta o item', () => {
  const { world, last } = setup();
  const p = captain(world);
  Object.assign(p, { x: 70, y: 3800, angle: Math.PI, destX: null, destY: null });
  p.stock.sino = 1;
  world.commandUse(p, 'sino');
  assert.match(last(), /mar livre/);
  assert.equal(p.stock.sino, 1);
  assert.equal(p.x, 70);
});

test('afundar: o navio volta com parte do casco, não inteiro', () => {
  const { world } = setup();
  const p = captain(world);
  Object.assign(p, { x: 2600, y: 2600 });
  Object.assign(p, { hp: 1, ward: 0, poisonT: 2, poisonDps: 500 });
  for (let i = 0; i < 20 && !p.dead; i++) world.tick();
  assert.ok(p.dead, 'afundou');
  for (let i = 0; i < 400 && p.dead; i++) world.tick();
  assert.ok(!p.dead, 'renasceu');
  assert.equal(p.hp, Math.ceil(p.maxHp * RESPAWN_HP));
});

const inPort = (p: { x: number; y: number }) => Object.assign(p, { x: HARBOR.x, y: HARBOR.y, destX: null, destY: null });

test('folhas de habilidade: cada uma guarda seus pontos; trocar só no porto; redistribuir mexe só na folha em uso', () => {
  const { world, last } = setup();
  const p = captain(world, 20);
  inPort(p);
  world.commandSkill(p, 'learn', 'canhoneiro');
  world.commandSkill(p, 'learn', 'canhoneiro');
  assert.equal(p.skills.ranks.canhoneiro, 2);
  const dmg = p.bonus.dmg;
  world.commandSkill(p, 'sheet', undefined, 1);
  assert.equal(p.skills.sheet, 1);
  assert.equal(spentPoints(p.skills.ranks), 0, 'folha nova começa vazia');
  assert.ok(p.bonus.dmg < dmg);
  world.commandSkill(p, 'learn', 'madeira_dura');
  world.commandSkill(p, 'reset');
  assert.equal(spentPoints(p.skills.ranks), 0);
  world.commandSkill(p, 'sheet', undefined, 0);
  assert.equal(p.skills.ranks.canhoneiro, 2, 'a folha I continua intacta');
  assert.equal(p.bonus.dmg, dmg);
  Object.assign(p, { x: 2600, y: 3800 });
  world.commandSkill(p, 'sheet', undefined, 2);
  assert.match(last(), /só no porto/);
  // o banco devolve as folhas
  const back = normalizeSkills(JSON.parse(JSON.stringify({ ...p.skills, sheet: 1, ranks: {}, sheets: [{ canhoneiro: 2 }, null, { remendo: 1 }] })), 20);
  assert.equal(back.sheet, 1);
  assert.deepEqual(back.sheets?.[0], { canhoneiro: 2 });
  assert.deepEqual(back.sheets?.[2], { remendo: 1 });
});

test('predefinições: guarda extensões e módulos do navio e encaixa de volta; avisa o que faltou', () => {
  const { world, last } = setup();
  const p = captain(world, 20);
  inPort(p);
  p.gear.ext.owned.vela_latina = 1;
  p.modules.owned.leme_bronze = 1;
  world.commandGear(p, { action: 'extFit', key: 'vela_latina', slot: 0 });
  world.commandModule(p, 'fit', 'leme_bronze', 0);
  const speed = p.bonus.speed;
  world.commandPreset(p, 'save', 0, '  Caça rápida  ');
  assert.equal(p.modules.pre?.[0]?.n, 'Caça rápida');
  world.commandGear(p, { action: 'extUnfit', slot: 0 });
  world.commandModule(p, 'unfit', undefined, 0);
  assert.ok(p.bonus.speed < speed);
  world.commandPreset(p, 'load', 0);
  assert.equal(p.gear.ext.fit[p.model]?.[0], 'vela_latina');
  assert.equal(p.modules.fit[p.model]?.[0], 'leme_bronze');
  assert.equal(p.bonus.speed, speed);
  // o módulo foi para outro navio: a predefinição encaixa o resto e avisa
  p.modules.fit.galeao = [ 'leme_bronze', ...Array.from({ length: MODULE_SLOTS.galeao - 1 }, () => null) ];
  p.modules.fit[p.model] = [];
  world.commandPreset(p, 'load', 0);
  assert.match(last(), /faltou: .*Leme/i);
  world.commandPreset(p, 'load', 2);
  assert.match(last(), /vazia/);
  const back = normalizeModules(JSON.parse(JSON.stringify(p.modules)));
  assert.equal(back.pre?.[0]?.n, 'Caça rápida');
  assert.deepEqual(back.pre?.[0]?.mod.slice(0, 1), ['leme_bronze']);
});

test('segunda fileira: Sargaço e Degelo ligados à rota principal e entre si, nos dois sentidos', () => {
  for (const k of ['sargaco', 'degelo'] as const) {
    const m = MAPS[k];
    assert.ok(m.persistent && m.harbor && m.grid?.[1] === 1, `${k} na segunda fileira`);
    for (const p of m.passages) {
      const back = MAPS[p.to].passages.find((q) => q.to === k);
      assert.ok(back, `${p.to} volta para ${k}`);
      // quem chega não cai dentro da passagem de volta nem numa ilha
      assert.ok(Math.hypot(p.arrive.x - back!.x, p.arrive.y - back!.y) > back!.r);
      assert.ok(MAPS[p.to].islands.every((is) => Math.hypot(p.arrive.x - is.x, p.arrive.y - is.y) > is.r + 40));
    }
    assert.ok(MONSTER_KEYS.some((t) => MONSTERS[t].sea === k && MONSTERS[t].count > 0 && !MONSTERS[t].pirate), `${k} tem criaturas`);
    assert.ok(MONSTER_KEYS.some((t) => MONSTERS[t].sea === k && MONSTERS[t].pirate), `${k} tem piratas`);
    assert.ok(MISSION_KEYS.some((q) => { const g = MISSIONS[q].goal; return g.kind === 'kill' && 'monster' in g && MONSTERS[g.monster as MonsterKey]?.sea === k; }), `${k} tem contrato`);
    // as manchas não cobrem o porto nem as passagens
    for (const z of m.patches ?? []) {
      assert.ok(Math.hypot(z.x - m.harbor!.x, z.y - m.harbor!.y) > z.r + m.harbor!.r);
      for (const p of m.passages) assert.ok(Math.hypot(z.x - p.x, z.y - p.y) > z.r + p.r);
    }
  }
});

test('variantes do mar: algas prendem o casco e o degelo empurra', () => {
  const run = (k: 'sargaco' | 'degelo', inPatch: boolean) => {
    const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: () => {}, to: () => {}, broadcast: () => {} };
    const w = new World(ev, false, MAPS[k], newShared());
    const p = captain(w);
    const z = MAPS[k].patches![0]!;
    const at = inPatch ? { x: z.x - 80, y: z.y } : { x: MAPS[k].harbor!.x + 300, y: MAPS[k].harbor!.y };
    Object.assign(p, { ...at, angle: 0, destX: at.x + 150, destY: at.y });
    for (let i = 0; i < 4; i++) w.tick();
    return p.x - at.x;
  };
  assert.equal(patchMul(MAPS.principal, { x: 100, y: 100 }), 1);
  assert.ok(run('sargaco', true) < run('sargaco', false) * 0.7, 'algas seguram');
  assert.ok(run('degelo', true) > run('degelo', false) * 1.2, 'degelo empurra');
});

test('os mares novos se povoam ao ligar', () => {
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: () => {}, to: () => {}, broadcast: () => {} };
  const w = new World(ev, true, MAPS.degelo, newShared());
  const kinds = new Set([...w.ships.values()].flatMap((s) => (s.kind === 'npc' ? [s.type] : [])));
  assert.ok(kinds.has('orca') && kinds.has('narval') && kinds.has('baleeiro'));
});
