// Janela do navio: equipar por categoria, encaixes extras, predefinições completas, gemas por design e perfil.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EXTRA_SLOTS, EXT_SLOTS, GEM, MAPS, PRESET_MAX, START_STOCK, countExt, extSlots, extraSlotCost, normalizeDesigns, normalizeGear, normalizePresets,
} from '@seawar/shared';
import { xpFor } from './niveis.ts';
import { config } from '../src/config.ts';
import { World, newShared, type WorldEvents } from '../src/game/world.ts';
import { startServer } from './apoio.ts';

function setup() {
  const notices: string[] = [];
  const ev: WorldEvents = { near: () => {}, progress: () => {}, notify: (_s, t) => notices.push(t), to: () => {}, broadcast: () => {} };
  const world = new World(ev, false, MAPS.principal, newShared());
  const p = world.addPlayer({ accountId: 1, name: 'Naval', pvpKills: 0, color: '#fff', model: 'sloop', fleet: ['sloop', 'galeao'],
    missions: { active: {}, done: [] }, gold: 0, kills: 0, deaths: 0, xp: xpFor(20), stock: { ...START_STOCK } });
  return { world, p, notices, last: () => notices.at(-1) ?? '' };
}

test('equipar: na armazenagem fica o que a conta tem menos o que está no navio em uso', () => {
  const { world, p, last } = setup();
  p.gear.ext.owned = { velame1: 1, vigas1: 7 };
  world.commandEquip(p, { action: 'add', cat: 'extensoes', id: 'velame1' });
  assert.ok(p.bonus.knots > 0);
  world.commandEquip(p, { action: 'add', cat: 'extensoes', id: 'velame1' });
  assert.match(last(), /armazenagem/); // só tem uma
  world.commandEquip(p, { action: 'add', cat: 'extensoes', id: 'vigas1', n: 10 });
  world.commandEquip(p, { action: 'add', cat: 'extensoes', id: 'vigas1' });
  assert.match(last(), /Sem encaixe livre/);
  assert.equal(countExt(p.gear.ext.fit.sloop), EXT_SLOTS.sloop);
  world.commandEquip(p, { action: 'remove', cat: 'extensoes', id: 'velame1' });
  assert.equal(p.bonus.knots, 0);
  // a mesma peça serve em outro navio: só um está no mar
  world.commandSwitchShip(p, 'galeao');
  world.commandEquip(p, { action: 'fill', cat: 'extensoes' });
  assert.equal(countExt(p.gear.ext.fit.galeao), 7);
  assert.equal(countExt(p.gear.ext.fit.sloop), EXT_SLOTS.sloop - 1);
  assert.deepEqual(normalizeGear(JSON.parse(JSON.stringify(p.gear))), p.gear);
});

test('encher usa as melhores peças; limpar guarda tudo, sem perder gema nem reparar o casco', () => {
  const { world, p } = setup();
  p.ws.bag = { 'rubi:1': 4, 'rubi:3': 1, 'ametista:2': 1, 'granada:10': 1, 'opala:2': 1 };
  p.ws.pets = ['papagaio'];
  p.gear.ext.owned = { vigas1: 1 };
  p.hp = p.maxHp / 2;
  for (const cat of ['gemas', 'mascote', 'extensoes']) world.commandEquip(p, { action: 'fill', cat });
  assert.deepEqual(p.ws.ship, ['rubi:3', 'rubi:1', 'ametista:2', null, 'granada:10']);
  assert.deepEqual(p.ws.bag, { 'rubi:1': 3, 'opala:2': 1 });
  assert.equal(p.ws.on, 'papagaio');
  for (let i = 0; i < 5; i++) { world.commandEquip(p, { action: 'clearAll' }); world.commandEquip(p, { action: 'fill', cat: 'extensoes' }); }
  assert.ok(Math.abs(p.hp / p.maxHp - 0.5) < 0.02, 'equipar não conserta o navio');
  world.commandEquip(p, { action: 'clearAll' });
  assert.deepEqual(p.ws.bag, { 'rubi:1': 4, 'rubi:3': 1, 'ametista:2': 1, 'granada:10': 1, 'opala:2': 1 });
  assert.equal(p.ws.on, null);
  assert.equal(p.bat.n, 0, 'limpar tudo guarda também os canhões');
  p.combatT = 5;
  world.commandEquip(p, { action: 'fill', cat: 'gemas' });
  assert.ok(!p.ws.ship.some(Boolean), 'em combate não mexe');
});

test('encaixes extras: tudo ou nada, até o teto, e valem em todos os navios', () => {
  const { world, p, last } = setup();
  p.pearls = extraSlotCost('ext', 0, 2).pearls!;
  world.commandEquip(p, { action: 'slots', gun: 1, ext: 2 });
  assert.match(last(), /faltam 2000 de ouro/);
  assert.equal(p.gear.ext.x, undefined);
  world.commandEquip(p, { action: 'slots', ext: 2 });
  assert.equal(p.pearls, 0);
  assert.equal(extSlots(p.gear, 'sloop'), EXT_SLOTS.sloop + 2);
  p.gold = 1e7; p.pearls = 1e6; p.coins.dobrao = 1e5;
  world.commandEquip(p, { action: 'slots', gun: 999, ext: 99 });
  assert.equal(p.gear.cn.x, EXTRA_SLOTS.gun.cost.length);
  assert.equal(p.gear.ext.x, EXTRA_SLOTS.ext.cost.length);
  const gold = p.gold, pearls = p.pearls;
  world.commandEquip(p, { action: 'slots', gun: -3, ext: 1 });
  world.commandEquip(p, { action: 'slots', gun: 'x', ext: NaN });
  assert.deepEqual([p.gold, p.pearls], [gold, pearls]);
  p.gear.ext.owned = { vigas1: 90 };
  world.commandEquip(p, { action: 'fill', cat: 'extensoes' });
  assert.equal(countExt(p.gear.ext.fit.sloop), EXT_SLOTS.sloop + 60);
  assert.deepEqual(normalizeGear(JSON.parse(JSON.stringify(p.gear))), p.gear);
  assert.equal(normalizeGear({ ext: { x: 500 } }).ext.x, EXTRA_SLOTS.ext.cost.length);
});

test('predefinições: mudar o navio muda só a ativa; trocar veste tudo e avisa o que falta', () => {
  const { world, p, last } = setup();
  p.gear.ext.owned = { velame1: 1 };
  p.designs.owned = ['festa'];
  world.commandEquip(p, { action: 'fill', cat: 'extensoes' });
  world.commandPreset(p, 'new', undefined, '  Caça   rápida ');
  assert.deepEqual([p.presets.on, p.presets.pre!.map((x) => x.n)], [1, ['Predefinição 1', 'Caça rápida']]);
  world.commandSwitchShip(p, 'galeao'); world.commandEquip(p, { action: 'remove', cat: 'canhoes', id: 'ferro', n: 5 }); world.commandDesign(p, 'festa');
  world.commandPreset(p, 'use', 0);
  assert.deepEqual([p.model, p.bat.n, p.designs.on, p.presets.on], ['sloop', 20, null, 0]);
  assert.deepEqual(p.gear.ext.fit.sloop, { velame1: 1 });
  world.commandPreset(p, 'use', 1);
  assert.deepEqual([p.model, p.bat.n, p.designs.on], ['galeao', 15, 'festa']);
  const back = normalizePresets(JSON.parse(JSON.stringify(p.presets)));
  assert.deepEqual([back.on, back.pre], [p.presets.on, p.presets.pre]);
  p.gear.ext.owned = {};
  world.commandPreset(p, 'use', 0);
  assert.match(last(), /faltou: extensões/);
  world.commandPreset(p, 'delete', 0);
  assert.equal(p.presets.pre!.length, 2, 'a ativa não some');
  world.commandPreset(p, 'rename', 1, 'Guerra');
  assert.equal(p.presets.pre![1]!.n, 'Guerra');
  p.combatT = 5; world.commandPreset(p, 'use', 1); p.combatT = 0;
  assert.equal(p.presets.on, 0);
  world.commandPreset(p, 'delete', 1); world.commandPreset(p, 'delete', 0);
  assert.equal(p.presets.pre!.length, 1);
  for (let i = 0; i < 20; i++) world.commandPreset(p, 'new');
  assert.equal(p.presets.pre!.length, PRESET_MAX);
});

test('predefinições antigas (três nomes, sem ativa) continuam valendo', () => {
  const m = normalizePresets({ pre: [{ n: 'Velocidade', ext: ['vela_latina'], mod: [] }, null, { n: 'Dano', ext: [], mod: ['leme_bronze'] }] });
  assert.deepEqual([m.on, m.pre!.map((p) => p.n)], [0, ['Predefinição 1', 'Velocidade', 'Dano']]);
  const { world, p } = setup();
  p.presets = m;
  world.commandPreset(p, 'use', 1);
  assert.equal(p.model, 'sloop');
  assert.deepEqual(p.gear.ext.fit.sloop, {}, 'as extensões antigas não existem mais');
});

test('cada design tem as próprias gemas, e nenhuma se perde nem se copia', () => {
  const { world, p } = setup();
  p.designs.owned = ['festa', 'motim'];
  p.ws.bag = { 'rubi:2': 2 };
  world.commandEquip(p, { action: 'add', cat: 'gemas', id: 'rubi:2' });
  const dmg = p.bonus.dmg;
  world.commandDesign(p, 'festa');
  assert.ok(p.bonus.dmg < dmg);
  assert.equal(p.ws.ship.length, GEM.slots.length);
  assert.equal(p.designs.gems?.padrao?.[0], 'rubi:2');
  assert.deepEqual(normalizeDesigns(JSON.parse(JSON.stringify(p.designs))), p.designs);
  world.commandDesign(p, 'motim'); world.commandDesign(p, null);
  assert.equal(p.bonus.dmg, dmg);
  assert.equal(p.designs.gems, undefined);
  assert.deepEqual(p.ws.bag, { 'rubi:2': 1 });
  p.combatT = 3; world.commandDesign(p, 'festa');
  assert.equal(p.designs.on, null);
});

test('retrato e favoritos', () => {
  const { world, p } = setup();
  p.designs.owned = ['festa'];
  world.commandProfile(p, { avatar: 'barba' }); world.commandProfile(p, { avatar: 'constructor' });
  assert.equal(p.designs.av, 'barba');
  world.commandProfile(p, { fav: 'festa' }); world.commandProfile(p, { fav: 'motim' });
  assert.deepEqual(p.designs.fav, ['festa']);
  world.commandProfile(p, { fav: 'festa' });
  assert.deepEqual(p.designs.fav, []);
});

test('troca de nome: livre, sem ofensa, com espera, e não alcança nome de moderador', async () => {
  const g = await startServer(), a = await g.join('Antigo'), b = await g.join('Vizinha');
  const admins = config.admins;
  Object.assign(config, { admins: ['chefia', 'vizinha'] });
  try {
    for (const n of ['x', 'Vizinha', 'vizinha', 'Chefia', 'admin1', 7, null]) await a.send({ type: 'rename', name: n });
    assert.equal(a.ship.name, 'Antigo');
    await b.send({ type: 'rename', name: 'Livre' });
    assert.equal(b.ship.name, 'Vizinha', 'moderador não larga o nome');
    await a.send({ type: 'rename', name: 'Novo_Nome' });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(a.ship.name, 'Novo_Nome');
    assert.ok(a.got.some((m) => m.type === 'renamed' && m.name === 'Novo_Nome' && m.acc.rename > Date.now()));
    assert.equal((await g.repo.findAccountByUsername('novo_nome'))?.id, a.id);
    assert.equal(await g.repo.findAccountByUsername('Antigo'), null);
    await a.send({ type: 'rename', name: 'Outro_Nome' });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(a.ship.name, 'Novo_Nome', 'só de tempos em tempos');
    assert.ok((await g.auth.login('Novo_Nome', 'navegar1')).ok);
  } finally { Object.assign(config, { admins }); await g.end(); }
});
