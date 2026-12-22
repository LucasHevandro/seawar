// Quem é celular: o jogo só abre no computador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPhone } from '../src/celular-regra.ts';

const pc = { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', mobile: false, coarse: false, hover: true, shortSide: 1080 };
test('celular é barrado, inclusive pedindo a versão para computador', () => {
  assert.ok(isPhone({ ...pc, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', coarse: true, hover: false, shortSide: 390 }));
  assert.ok(isPhone({ ...pc, ua: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/130 Mobile Safari/537.36' }));
  assert.ok(isPhone({ ...pc, ua: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130', coarse: true, hover: false, shortSide: 412 }));
});
test('computador passa, com janela pequena ou tela de toque', () => {
  assert.ok(!isPhone(pc));
  assert.ok(!isPhone({ ...pc, shortSide: 500 }));
  assert.ok(!isPhone({ ...pc, coarse: true, hover: true }));
  assert.ok(!isPhone({ ...pc, coarse: true, hover: false, shortSide: 1080 }));
});
