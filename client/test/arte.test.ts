// Toda criatura e todo navio pirata do jogo precisam de desenho próprio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MONSTERS } from '@seawar/shared';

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
test('todo arquivo citado existe e nenhuma folha sobra', () => {
  const cited = new Set(Object.values(sprites).flatMap((s) => [s.image, ...(s.mask ? [s.mask] : [])]));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.webp') && !f.endsWith('_icon.webp'));
  assert.deepEqual([...cited].filter((f) => !files.includes(f)), []);
  assert.deepEqual(files.filter((f) => !cited.has(f)), []);
});
