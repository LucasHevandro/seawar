// Os sons são feitos por código: aqui se confere que nenhum mar, munição ou acontecimento ficou mudo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, MAP_KEYS, MONSTERS, type ServerMsg, type ShipSnap } from '@seawar/shared';
import { AMBIENCE, CALLS, THEMES, pitch } from '../src/mares-som.ts';
import { announceSound, hitSound, moodOf, noticeSound, shotSound, sinkSound } from '../src/ouvido.ts';
import { AMMO_SOUND, SOUNDS } from '../src/sintese.ts';

const ship = (m: string, more = {}) => ({ id: 1, k: 1, m, n: m, x: 0, y: 0, a: 0, hp: 1, mhp: 1, d: 0, sl: 0, br: 0, ...more }) as ShipSnap;
const hit = (more = {}) => hitSound({ type: 'hit', id: 1, dmg: 10, ammo: 'ferro', ...more } as Extract<ServerMsg, { type: 'hit' }>);

test('todo mar tem ambiente e tema próprios, com notas audíveis', () => {
  const seen = new Set<string>();
  for (const k of MAP_KEYS) {
    const th = THEMES[k], a = AMBIENCE[k];
    assert.ok(a.calls.length >= 2, k);
    for (const [c, from, to] of a.calls) assert.ok(c in CALLS && from > 0 && to > from, `${k}: ${c}`);
    for (const tune of [th.tuneA, th.tuneB]) { assert.match(tune, /^[0-9ab.]{24}$/, k); assert.ok(!seen.has(tune), `${k} repete a melodia de outro mar`); seen.add(tune); }
    for (let d = -2; d <= 9; d++) { const f = pitch(th, d); assert.ok(f > 90 && f < 1400, `${k}: nota ${d} em ${f} Hz`); }
    assert.ok(Math.abs(pitch(th, 7) / pitch(th, 0) - 2) < 1e-9);
  }
});

test('cada munição, menos a de ferro, tem o seu tempero', () => {
  for (const k of Object.keys(AMMO)) assert.equal(k in AMMO_SOUND, k !== 'ferro', k);
});

test('navio troveja, criatura ruge, torre cai', () => {
  for (const [k, d] of Object.entries(MONSTERS)) {
    const s = ship(k, d.fort ? { fo: 1 } : {}), shot = shotSound(s, 'ferro')[0], sink = sinkSound(s)[0];
    assert.equal(shot, d.fort ? 'torre' : d.pirate || d.admiral || k === 'mercenario' ? 'canhao' : 'bicho', k);
    assert.ok(shot in SOUNDS && sink in SOUNDS, k);
  }
  assert.equal(shotSound(ship('sloop'), 'brasa')[0], 'canhao');
  assert.equal(sinkSound(ship('forte_brumas', { fo: 1 }))[0], 'torreCaiu');
});

test('o impacto conta o que aconteceu', () => {
  assert.equal(hit()![0], 'acerto');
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
