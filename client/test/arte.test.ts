// Toda criatura e todo navio pirata do jogo precisam de desenho próprio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DESIGN_KEYS, MAPS, MAP_KEYS, MONSTERS, PET_KEYS } from '@seawar/shared';
import { CAPTAIN_ART, petArt } from '../src/navios.ts';
import { FORT_ART_KEYS, ISLAND_KEYS, islandArt } from '../src/ilhas.ts';

const dir = new URL('../public/assets/', import.meta.url);
const { sprites } = JSON.parse(fs.readFileSync(new URL('manifest.json', dir), 'utf8')) as { sprites: Record<string, { image: string; mask?: string; lazy?: boolean; frameW: number; frameH: number; directions: number; frames: number; scale: number }> };

test('cada criatura e cada pirata têm a sua folha, no tamanho certo', () => {
  for (const [key, def] of Object.entries(MONSTERS)) {
    if (def.fort) continue;
    const s = sprites[key];
    assert.ok(s, `falta a arte de ${key}: veja ASSETS.md`);
    assert.ok(s.lazy, `${key} só deve baixar quando aparecer`);
    // a folha é gerada em até 1,6× e o jogo amplia o resto
    assert.ok(Math.abs(s.scale * Math.min(def.scale, 1.6) - def.scale) < 0.01, `${key}: o tamanho mudou em MONSTERS; gere a folha de novo`);
  }
});
test('cada ilha tem desenho próprio, perto do tamanho em que aparece', () => {
  for (const k of ISLAND_KEYS) assert.ok(sprites[k]?.lazy, `falta a arte de ${k}, ou ela baixa sem precisar`);
  for (const sea of MAP_KEYS) MAPS[sea].islands.forEach((_, i) => {
    const { key, scale } = islandArt(sea, i);
    assert.ok(sprites[key], `${sea} ${i}: falta ${key}`);
    assert.ok(scale > 0.78 && scale < 1.25, `${sea} ${i}: ${key} ficaria ampliada ${scale.toFixed(2)}×`);
  });
});
test('cada torre de ilha de clã, e a fortaleza, tem desenho em todos os níveis, com a bandeira pintável', () => {
  for (const k of FORT_ART_KEYS) assert.ok(sprites[k]?.lazy && sprites[k].mask, `falta a arte de ${k}`);
  assert.equal(FORT_ART_KEYS.length, 21);
});
test('cada design tem desenho próprio nos cinco cascos, e cada figura de proa também', () => {
  assert.equal(CAPTAIN_ART.length, 5 * (DESIGN_KEYS.length + 3 * 2));
  for (const k of CAPTAIN_ART) assert.ok(sprites[k]?.lazy, `falta a arte de ${k}: gere em tools/bake.html`);
  for (const k of CAPTAIN_ART.filter((x) => x.startsWith('dz_'))) assert.ok(fs.existsSync(new URL(`${k}_icon.webp`, dir)), `falta a miniatura de ${k}`);
});
test('cada mascote tem folha e miniatura', () => {
  for (const k of PET_KEYS) {
    assert.ok(sprites[petArt(k)]?.lazy, `falta a arte de ${k}: gere em tools/bake.html`);
    assert.ok(fs.existsSync(new URL(`${petArt(k)}_icon.webp`, dir)), `falta a miniatura de ${k}`);
  }
});
test('todo arquivo citado existe e nenhuma folha sobra', () => {
  const cited = new Set(Object.values(sprites).flatMap((s) => [s.image, ...(s.mask ? [s.mask] : [])]));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.webp') && !f.endsWith('_icon.webp'));
  assert.deepEqual([...cited].filter((f) => !files.includes(f)), []);
  assert.deepEqual(files.filter((f) => !cited.has(f)), []);
});
