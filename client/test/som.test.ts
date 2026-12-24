// Confere que nenhum som, mar, munição ou acontecimento ficou sem gravação.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, MAP_KEYS, MONSTERS, type ServerMsg, type ShipSnap } from '@seawar/shared';
import fs from 'node:fs';
import { announceSound, hitSound, moodOf, noticeSound, shotSound, sinkSound } from '../src/ouvido.ts';
import { AMMO_EXTRA, AMMO_RATE, CLIPS, LOOPS, SEAS, SFX_KEYS, trackFor } from '../src/sons.ts';

const ship = (m: string, more = {}) => ({ id: 1, k: 1, m, n: m, x: 0, y: 0, a: 0, hp: 1, mhp: 1, d: 0, sl: 0, br: 0, ...more }) as ShipSnap;
const hit = (more = {}) => hitSound({ type: 'hit', id: 1, dmg: 10, ammo: 'ferro', ...more } as Extract<ServerMsg, { type: 'hit' }>);

test('toda gravação usada existe, e nenhuma sobra', () => {
  const files = new Set(fs.readdirSync(new URL('../public/sons', import.meta.url)).map((f) => f.replace('.aac', '')));
  const used = [...SFX_KEYS.flatMap((k) => Array.from({ length: CLIPS[k] }, (_, i) => `${k}_${i + 1}`)), ...Object.keys(LOOPS)];
  assert.deepEqual([...files].sort(), used.sort());
});

test('todo mar tem ambiente próprio e música para cada ânimo', () => {
  const seen = new Set<string>();
  for (const k of MAP_KEYS) {
    const s = SEAS[k], look = JSON.stringify([s.loops, s.calls]);
    assert.ok(s.loops.length, k); assert.ok(!seen.has(look), `${k} soa igual a outro mar`); seen.add(look);
    for (const [c, from, to] of s.calls) assert.ok(c in CLIPS && from > 0 && to > from, k);
    assert.equal(new Set([0, 1, 2].map((m) => trackFor(k, m as 0 | 1 | 2))).size, 3, k);
  }
});

test('cada munição especial se distingue da de ferro', () => {
  for (const k of Object.keys(AMMO)) assert.equal(k in AMMO_EXTRA || k in AMMO_RATE, k !== 'ferro', k);
});

test('navio troveja, criatura ruge, torre cai', () => {
  for (const [k, d] of Object.entries(MONSTERS)) {
    const s = ship(k, d.fort ? { fo: 1 } : {}), shot = shotSound(s, 'ferro')[0], sink = sinkSound(s)[0];
    assert.equal(shot, d.fort ? 'torre' : d.pirate || d.admiral || k === 'mercenario' ? 'canhao' : 'bicho', k);
    assert.ok(shot in CLIPS && sink in CLIPS, k);
  }
  assert.equal(shotSound(ship('sloop'), 'brasa')[0], 'canhao');
  assert.equal(sinkSound(ship('forte_brumas', { fo: 1 }))[0], 'torreCaiu');
});

test('o impacto conta o que aconteceu', () => {
  assert.equal(hit()![0], 'casco');
  assert.equal(hitSound({ type: 'hit', id: 1, dmg: 9, ammo: 'ferro' } as Extract<ServerMsg, { type: 'hit' }>, ship('forte_brumas', { fo: 1 }))![0], 'pedra');
  assert.equal(hit({ crit: 1 })![0], 'critico');
  assert.equal(hit({ wd: 10 })![0], 'couraca');
  assert.equal(hit({ miss: 1 })![0], 'agua');
  assert.equal(hit({ ammo: 'foguete' })![0], 'explosao');
  assert.equal(hit({ ammo: 'mina' }), null);
});

test('avisos e notícias', () => {
  assert.equal(noticeSound('Ganchos lançados! Luta no convés de X'), 'abordagem');
  assert.equal(noticeSound('Águas do clã [ABC]: as torres da Fortaleza da Névoa atiram em quem não é aliado.', 'bad'), 'trompa');
  assert.equal(noticeSound('Saque: 10 de ouro.', 'good'), 'moedas');
  assert.equal(noticeSound('Só para constar.'), null);
  assert.equal(announceSound('🏰 [A] B tomou a Fortaleza da Névoa!', 'good'), 'conquista');
  assert.equal(announceSound('O Kraken subiu no Mar do Farol!', 'boss'), 'chefe');
  assert.equal(moodOf(0, [{ info: ship('kraken', { b: 1 }) }]), 0);
  assert.equal(moodOf(5, [{ info: ship('kraken', { b: 1 }) }]), 2);
  assert.equal(moodOf(5, [{ info: ship('serpe') }]), 1);
});
