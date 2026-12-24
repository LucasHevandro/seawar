// Página de conferência dos sons (só no computador de quem desenvolve): toca cada efeito, ambiente e tema.
import { MAPS, SHOP_ITEMS } from '@seawar/shared';
import { AMMO_EXTRA, AMMO_RATE, SEAS, SeaAmbience, SeaMusic, sound, SoundBank } from '../src/sons.ts';

const EFFECTS = {
  'Canhões': [['Navio pequeno', 'canhao', { size: 0.6 }], ['Navio médio', 'canhao', { size: 1.1 }], ['Navio grande', 'canhao', { size: 1.8 }], ['Torre de ilha', 'torre']],
  'Tiro por munição': Object.keys({ ...AMMO_EXTRA, ...AMMO_RATE }).map((a) => [SHOP_ITEMS.find((i) => i.key === a)?.name ?? a, 'canhao', { size: 1, ammo: a }]),
  'Impactos': [['Casco', 'casco'], ['Crítico', 'critico'], ['Couraça', 'couraca'], ['Muralha da torre', 'pedra'], ['Errou, na água', 'agua'], ['Explosão', 'explosao'], ['Navio afundando', 'naufragio'], ['Torre caindo', 'torreCaiu']],
  'Armas e itens': [['Arpão', 'arpao'], ['Arpão acertou', 'arpaoAcerto'], ['Foguete', 'foguete'], ['Abordagem', 'abordagem'], ['Kit de reparo', 'remendo'], ['Reparando', 'martelo'], ['Escudo', 'escudo'], ['Amuleto', 'amuleto'], ['Fumaça', 'fumaca'], ['Gelo', 'gelo'], ['Fogo a bordo', 'queimando']],
  'Criaturas': [['Pequena', 'bicho', { size: 0.7, pitch: 1.2 }], ['Média', 'bicho', { size: 1.1 }], ['Enorme', 'bicho', { size: 1.8, pitch: 0.85 }], ['Morrendo', 'bichoMorto'], ['Chefão', 'chefe'], ['Trovão', 'trovao']],
  'Avisos': [['Notícia (tiro ao longe)', 'sino'], ['Alerta (dois tiros ao longe)', 'trompa'], ['Ilha conquistada', 'conquista'], ['Subiu de nível', 'nivel'], ['Chegada ao mar', 'chegada'], ['Boa notícia', 'bom'], ['Má notícia', 'ruim'], ['Moedas', 'moedas'], ['Caldeirão', 'caldeirao'], ['Botão', 'clique']],
};

let ac, bank, out, amb = null, tune = null, sea = 'principal', mood = 0, useAmb = true, useMusic = true;
function ready() {
  if (ac) return;
  ac = new AudioContext(); bank = new SoundBank(ac); bank.loadSfx();
  const limit = ac.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; limit.connect(ac.destination);
  out = ac.createGain(); out.gain.value = 0.56; out.connect(limit);
  setInterval(() => { amb?.tick(0.6); tune?.tick(); }, 200);
}
const stopSea = () => { amb?.stop(1); tune?.stop(1); amb = tune = null; };
const playSea = () => {
  ready(); stopSea();
  const g = (v) => { const n = ac.createGain(); n.gain.value = v; n.connect(out); return n; };
  if (useAmb) amb = new SeaAmbience(bank, g(0.5), sea, 1);
  if (useMusic) { tune = new SeaMusic(bank, g(0.4), sea, 1); tune.setMood(mood); }
};
const root = document.getElementById('painel');
const row = (title) => { const h = document.createElement('h2'), d = document.createElement('div'); h.textContent = title; d.className = 'linha'; root.append(h, d); return d; };
const btn = (box, text, run) => { const b = document.createElement('button'); b.textContent = text; b.onclick = () => run(b); box.append(b); return b; };

const seas = row('Mares: ambiente e música'), only = (b, box) => { for (const x of box.children) x.classList.toggle('on', x === b); };
for (const k of Object.keys(SEAS)) btn(seas, MAPS[k].name, (b) => { sea = k; only(b, seas); playSea(); });
btn(seas, 'Parar', () => { stopSea(); only(null, seas); });
const moods = row('Ânimo da música');
['Calma', 'Combate', 'Chefe'].forEach((n, i) => btn(moods, n, (b) => { mood = i; only(b, moods); tune?.setMood(i); }));
moods.children[0].classList.add('on');
const parts = row('O que tocar no mar');
for (const [n, set] of [['Ambiente', (v) => { useAmb = v; }], ['Música', (v) => { useMusic = v; }]]) {
  const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; c.onchange = () => { set(c.checked); if (amb || tune) playSea(); }; l.append(c, n); parts.append(l);
}
for (const [title, list] of Object.entries(EFFECTS)) { const box = row(title); for (const [n, k, o] of list) btn(box, n, () => { ready(); const go = (n) => { if (!sound(bank, k, out, ac.currentTime + 0.01, o) && n) setTimeout(go, 200, n - 1); }; go(25); }); }
