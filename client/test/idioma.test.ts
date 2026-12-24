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
  assert.equal(en('Benefícios do clã: Tesouro comum (+3% ouro das caçadas)'), 'Clan perks: Shared treasure (+3% hunting gold)');
  assert.equal(en('+9% ouro das caçadas, +9% pérolas das caçadas.'), '+9% hunting gold, +9% pearls from hunts.');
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

test('cada frase do dicionário, preenchida, sai inteira em inglês', () => {
  const wrong: string[] = [];
  for (const [pt, e] of Object.entries(dict)) {
    for (const v of pt.includes('{}') ? ['7', 'Zyx_9'] : ['']) {
      if (v && /\p{L}\{\}\{\}/u.test(pt)) continue; // o primeiro campo é só o "s" do plural
      const got = en(pt.replaceAll('{}', v)), want = e.replaceAll('{}', v);
      if (got !== want && /\p{L}{3}/u.test(pt)) wrong.push(`${pt.replaceAll('{}', v)} => ${got}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('todo texto fixo da página tem inglês', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->|<(script|style|svg|title)[\s\S]*?<\/\1>/g, '');
  const found = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim());
  const same = new Set(['SEA', 'WAR', 'Seawar', 'Português', 'English', 'Chat']);
  const left = [...new Set(found)].filter((s) => /\p{L}{3}/u.test(s) && !same.has(s) && !/^Seawar ·/.test(s) && !(s in dict && dict[s] === s) && en(s) === s);
  assert.deepEqual(left, []);
});

test('casos que já saíram misturados', () => {
  assert.equal(en('⚓ Bem-vindo a bordo, capitão Conferente. Boa caçada!'), '⚓ Welcome aboard, Captain Conferente. Good hunting!');
  assert.equal(en('Bala de ferro\nSólida e barata, comprada com ouro. Fora de combate, a tripulação funde até 10 salvas de graça.'), 'Iron shot\nSolid and cheap, bought with gold. Out of combat, the crew casts up to 10 salvos for free.');
  assert.equal(en('Caíram 3 marujos e 2 sabres.'), 'Lost 3 sailors and 2 sabers.');
  assert.equal(en('Casco 1170 / 1170 · Couraça (faixa azul) 527 / 527: segura parte de cada dano e se recupera fora de combate'), 'Hull 1170 / 1170 · Plating (blue bar) 527 / 527: absorbs part of each hit and recovers out of combat');
  assert.equal(en('Cavername e placas de ferro batido: o navio que aguenta. +5% velocidade. Nível 3.'), 'Frames and plates of wrought iron: the ship that endures. +5% speed. Level 3.');
  assert.equal(en('+25% de moeda regional nas presas · contrato «Vigília: apagar o fogo» liberado'), '+25% regional coins from its prey · contract «Vigil: put out the fire» unlocked');
  assert.equal(en('O percurso é o mesmo para todos até a liga virar.'), 'The course is the same for everyone until the league turns.');
  assert.equal(en('Texto que o dicionário não conhece de jeito nenhum'), 'Texto que o dicionário não conhece de jeito nenhum');
});

test('nomes de mares e mapas com artigo, em qualquer aviso, saem em inglês', () => {
  const { BONUS_KEYS, MAP_KEYS, bonusName, seaName } = shared;
  const left: string[] = [];
  const check = (s: string) => { const r = en(s); if (/[ãõçáéíóú]|\b([oa]|[dn][oa]s?|ao|em|Mar|Baía|Fenda) /i.test(r.replace(/\ba (?=party|map)/g, ''))) left.push(`${s} => ${r}`); };
  for (const k of BONUS_KEYS) {
    const o = bonusName(k), d = bonusName(k, 'do');
    for (const s of [`🌫️ Partida para ${o} em `, `🌫️ Deixando ${o} em `, `Deixando ${o} em 5s.`, `Só o líder do grupo abre ${o}.`,
      `Ana parte para ${o} em 15s: quem estiver neste mar, fora de combate, vai junto.`, `Você entrou em combate: a partida para ${o} foi cancelada.`, `Você deixou ${o}.`,
      `O tempo acabou: ${o} engoliu a expedição.`, `Toda a frota afundou ${bonusName(k, 'no')}.`, `Faltam peças: você tem 2/6 do mapa ${d}. Elas vêm dos brilhos no mar.`, `1 peça ${d}`]) check(s);
  }
  for (const k of MAP_KEYS) {
    for (const s of [`Viajar para ${seaName(k, 'o')}`, `Você está ${seaName(k, 'no')}.`, `O Kraken chegou ${seaName(k, 'ao')} com sua escolta! Os piratas querem vingança.`,
      `A Baleia das Lanternas subiu ${seaName(k, 'no')}! Siga a ☠ na carta náutica.`]) check(s);
  }
  assert.deepEqual(left, []);
  assert.equal(en('19:39:33 Serpe Coralina levou 40 de dano.'), '19:39:33 Coral Serpent took 40 damage.');
  assert.equal(en('A Baleia das Lanternas subiu no Mar do Farol! Siga a ☠ na carta náutica.'), 'The Lantern Whale rose in the Lighthouse Sea! Follow the ☠ on the sea chart.');
  assert.equal(en('🏰 [VDF] Vigias do Farol tomou a Fortaleza da Névoa de [ABC]!'), '🏰 [VDF] Vigias do Farol took the Fortress of the Mist from [ABC]!');
  assert.equal(en('Frota7712 melhorou 5 torres da Fortaleza da Névoa por 384.000 de ouro e 7200 pérolas.'), 'Frota7712 upgraded 5 towers of the Fortress of the Mist for 384.000 gold and 7200 pearls.');
});
