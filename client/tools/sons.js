// Página de conferência dos sons (só no computador de quem desenvolve): toca cada efeito, ambiente e tema.
import { MAPS, SHOP_ITEMS } from '@seawar/shared';
import { AMBIENCE, CALLS, SeaAmbience, SeaMusic } from '../src/mares-som.ts';
import { AMMO_SOUND, makeEcho, makeKit, Pen, sound } from '../src/sintese.ts';

const EFFECTS = {
  'Canhões': [['Navio pequeno', 'canhao', { size: 0.6 }], ['Navio médio', 'canhao', { size: 1.1 }], ['Navio grande', 'canhao', { size: 1.8 }], ['Torre de ilha', 'torre']],
  'Tiro por munição': Object.keys(AMMO_SOUND).map((a) => [SHOP_ITEMS.find((i) => i.key === a)?.name ?? a, 'canhao', { size: 1, ammo: a }]),
  'Impactos': [['Casco', 'acerto'], ['Crítico', 'critico'], ['Couraça', 'couraca'], ['Errou, na água', 'agua'], ['Explosão', 'explosao'], ['Navio afundando', 'naufragio'], ['Torre caindo', 'torreCaiu']],
  'Armas e itens': [['Arpão', 'arpao'], ['Arpão acertou', 'arpaoAcerto'], ['Foguete', 'foguete'], ['Abordagem', 'abordagem'], ['Kit de reparo', 'remendo'], ['Reparando', 'martelo'], ['Escudo', 'escudo'], ['Amuleto', 'amuleto'], ['Fumaça', 'fumaca'], ['Gelo', 'gelo'], ['Fogo a bordo', 'queimando']],
  'Criaturas': [['Pequena', 'bicho', { size: 0.7, pitch: 1.2 }], ['Média', 'bicho', { size: 1.1 }], ['Enorme', 'bicho', { size: 1.8, pitch: 0.85 }], ['Morrendo', 'bichoMorto', { size: 1.1 }], ['Chefão', 'chefe']],
  'Avisos': [['Sino de bordo', 'sino'], ['Trompa de alerta', 'trompa'], ['Ilha conquistada', 'conquista'], ['Subiu de nível', 'nivel'], ['Chegada ao mar', 'chegada'], ['Boa notícia', 'bom'], ['Má notícia', 'ruim'], ['Moedas', 'moedas'], ['Caldeirão', 'caldeirao'], ['Botão', 'clique']],
};
const CALL_NAMES = { gaivota: 'Gaivota', madeira: 'Casco rangendo', vela: 'Vela batendo', sinoNevoa: 'Sino na névoa', buzina: 'Buzina de nevoeiro', trovao: 'Trovão', gelo: 'Gelo estalando', bolhas: 'Bolhas', sapo: 'Sapo', grilo: 'Grilo', lava: 'Lava', areia: 'Areia ao vento', baleia: 'Baleia', sussurro: 'Sussurros', grave: 'Ronco do fundo', tambores: 'Tambores ao longe', corrente: 'Correntes' };

let ac, kit, out, wet, amb = null, tune = null, sea = 'principal', mood = 0, useAmb = true, useMusic = true;
function ready() {
  if (ac) return;
  ac = new AudioContext(); kit = makeKit(ac);
  const limit = ac.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; limit.connect(ac.destination);
  out = ac.createGain(); out.gain.value = 0.56; out.connect(limit);
  const conv = ac.createConvolver(); conv.buffer = makeEcho(ac); wet = ac.createGain(); wet.gain.value = 0.15; wet.connect(conv).connect(out);
  setInterval(() => { amb?.tick(0.6); tune?.tick(0.6, mood); }, 200);
}
const stopSea = () => { amb?.stop(1); tune?.stop(1); amb = tune = null; };
const playSea = () => {
  ready(); stopSea();
  const g = (v) => { const n = ac.createGain(); n.gain.value = v; n.connect(out); return n; };
  if (useAmb) amb = new SeaAmbience(kit, g(0.6), sea, 1);
  if (useMusic) { tune = new SeaMusic(kit, g(0.5), sea, 1); tune.setMood(mood); }
};
const root = document.getElementById('painel');
const row = (title) => { const h = document.createElement('h2'), d = document.createElement('div'); h.textContent = title; d.className = 'linha'; root.append(h, d); return d; };
const btn = (box, text, run) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => run(b); box.append(b); return b; };

const seas = row('Mares: ambiente e música'), only = (b, box) => { for (const x of box.children) x.classList.toggle('on', x === b); };
for (const k of Object.keys(AMBIENCE)) btn(seas, MAPS[k].name, (b) => { sea = k; only(b, seas); playSea(); });
btn(seas, 'Parar', () => { stopSea(); only(null, seas); });
const moods = row('Ânimo da música');
['Calma', 'Combate', 'Chefe'].forEach((n, i) => btn(moods, n, (b) => { mood = i; only(b, moods); tune?.setMood(i); }));
moods.children[0].classList.add('on');
const parts = row('O que tocar no mar');
for (const [n, set] of [['Ambiente', (v) => { useAmb = v; }], ['Música', (v) => { useMusic = v; }]]) {
  const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; c.onchange = () => { set(c.checked); if (amb || tune) playSea(); }; l.append(c, n); parts.append(l);
}
for (const [title, list] of Object.entries(EFFECTS)) { const box = row(title); for (const [n, k, o] of list) btn(box, n, () => { ready(); const g = ac.createGain(); g.connect(out); g.connect(wet); sound(k, new Pen(kit, g, ac.currentTime + 0.01), o); }); }
const calls = row('Sons soltos do ambiente');
for (const k of Object.keys(CALLS)) btn(calls, CALL_NAMES[k] ?? k, () => { ready(); CALLS[k](new Pen(kit, out, ac.currentTime + 0.01)); });
