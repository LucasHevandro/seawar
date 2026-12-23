// Partes do cliente que dão para conferir sem abrir o navegador: conversão tela-mar, ritmo e artes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SHIP_MODELS } from '@seawar/shared';

const canvas = { width: 1280, height: 720, getContext: () => ({}) };
Object.assign(globalThis, { document: { getElementById: () => canvas }, localStorage: { getItem: () => null, setItem: () => {} } });
const { cam, clampCam, clearView, renderPos, resetClock, setZoom, state, syncClock, toScreen, toWorld, unzoom, lerpAngle } = await import('../src/state.ts');

test('clicar num ponto da tela devolve o mesmo ponto do mar, em qualquer zoom', () => {
  for (const z of [0.7, 1, 1.4]) {
    setZoom(z); Object.assign(cam, { x: 1500, y: 2200, sx: 0, sy: 0 });
    const w = toWorld(300, 500), s = toScreen(w.x, w.y), back = unzoom(300, 500);
    assert.ok(Math.abs(s.x - back.x) < 1e-6 && Math.abs(s.y - back.y) < 1e-6);
  }
});

test('a câmera passa da borda só o bastante para o navio não ficar atrás dos painéis', () => {
  state.world = { w: 4000, h: 4000 } as never;
  setZoom(1); Object.assign(cam, { x: -500, y: 9000 });
  clampCam();
  const v = clearView(), W = canvas.width, H = canvas.height;
  assert.ok(v.l > 0 && v.r < W && v.t > 0 && v.b < H);
  // a borda encosta no limite da área livre: nem antes, nem no meio da tela
  assert.ok(Math.abs(toWorld(v.l, 0).x) < 1e-6);
  assert.ok(Math.abs(toWorld(0, v.b).y - 4000) < 1e-6);
  Object.assign(cam, { x: 9000, y: -500 });
  clampCam();
  assert.ok(Math.abs(toWorld(v.r, 0).x - 4000) < 1e-6);
  assert.ok(toWorld(0, H * 0.35).y >= -1e-6 && toWorld(0, 0).y < 0);
});

test('o navio anda em ritmo constante mesmo com snapshots chegando aos trancos', () => {
  resetClock();
  const ship = { buf: [] as { x: number; y: number; a: number; t: number }[] }, late = [0, 30, 5, 42, 10, 25, 0, 38, 12, 20];
  const xs: number[] = [];
  let k = 0;
  for (let now = 0; now < 4000; now += 16) {
    for (; k * 50 + late[k % 10]! <= now; k++) { syncClock(k * 50, now); ship.buf.push({ x: k * 5, y: 0, a: 0, t: k * 50 }); if (ship.buf.length > 12) ship.buf.shift(); }
    if (now > 1500) xs.push(renderPos(ship as never, now).x);
  }
  const steps = xs.slice(1).map((x, i) => x - xs[i]!); // ideal: 1,6 por quadro; sem parar nem saltar = entre metade e uma vez e meia
  assert.ok(Math.min(...steps) > 0.8 && Math.max(...steps) < 2.4, `de ${Math.min(...steps).toFixed(2)} a ${Math.max(...steps).toFixed(2)}`);
});

test('virar pelo lado mais curto', () => {
  assert.ok(Math.abs(lerpAngle(3, -3, 0.5) - Math.PI) < 0.01);
});

test('artes: todas as do manifesto existem, e todo navio tem folha, máscara e miniatura', () => {
  const dir = new URL('../public/assets/', import.meta.url), has = (f: string) => fs.existsSync(new URL(f, dir));
  const { sprites } = JSON.parse(fs.readFileSync(new URL('manifest.json', dir), 'utf8')) as { sprites: Record<string, { image: string; mask?: string }> };
  for (const [k, s] of Object.entries(sprites)) assert.ok(has(s.image) && (!s.mask || has(s.mask)), k);
  for (const k of Object.keys(SHIP_MODELS)) assert.ok(sprites[k]?.mask && has(`${k}_icon.webp`), k);
});
