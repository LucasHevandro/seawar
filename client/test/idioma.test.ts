// Tradução: frases com campos, avisos do servidor e nenhum nome ou descrição do jogo sem inglês.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as shared from '@seawar/shared';
import { makeTranslator } from '../src/traduzir.ts';

const dict = JSON.parse(fs.readFileSync(new URL('../src/en.json', import.meta.url), 'utf8')) as Record<string, string>;
const en = makeTranslator(dict);

test('frases com campos, listas e ícones', () => {
  assert.equal(en('Faltam 1.200 de ouro.'), '1.200 gold short.');
  assert.equal(en('Comprado de Ana: 3 kits de reparo por 900 de ouro.'), 'Bought from Ana: 3 repair kits for 900 gold.');
  assert.equal(en('Você entrou no Mar das Cinzas (nível sugerido 31).'), 'You entered the Sea of Ashes (suggested level 31).');
  assert.equal(en('Nível 12'), 'Level 12');
  assert.equal(en('  Canhões  '), '  Cannons  ');
  assert.equal(en('🔨 Reparo'), '🔨 Repair');
  assert.equal(en('12.500'), '12.500');
  assert.equal(en('Barba_Ruiva'), 'Barba_Ruiva');
});

test('cada tradução tem os mesmos campos do original', () => {
  const n = (s: string) => s.split('{}').length;
  for (const [pt, e] of Object.entries(dict)) assert.equal(n(e), n(pt), pt);
});

test('todo nome e descrição dos dados do jogo tem inglês', () => {
  const same = /^(Kraken|Bronze|Coral|Original|Total)$/, missing = new Set<string>(), seen = new Set<unknown>();
  const visit = (v: unknown, key: string) => {
    if (typeof v === 'string') { if (/^(name|desc|title|text|plural|one|label|intro|how|from)$/.test(key) && / |[À-ú]/.test(v) && !same.test(v) && en(v) === v) missing.add(v); return; }
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    for (const [k, x] of Object.entries(v)) visit(x, k);
  };
  for (const [k, v] of Object.entries(shared)) if (typeof v !== 'function') visit(v, k);
  assert.deepEqual([...missing], []);
});
