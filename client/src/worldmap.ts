// Mapa-múndi: carta das rotas em cima (clique num mar para escolher) e a ficha do mar escolhido embaixo.
import { esc } from './dom.ts';
import {
  TESTS, admiralQuota, BONUS_KEYS, BONUS_MAPS, BONUS_RULES, COINS, FORTS, FORT_KEYS, MAPS, MONSTERS, MONSTER_KEYS, PATCH, SEA_KEYS, TOWERS,
  passageSide, pieceOf, piecesNeeded, seaBlock, type MapKey, type MeSnap,
} from '@seawar/shared';
import { clanState } from './clan.ts';
import { seaSeal } from './minimap.ts';
import { state } from './state.ts';

const fmt = (n: number) => n.toLocaleString('pt-BR');

const body = document.getElementById('worldBody') as HTMLElement;
const SEAS = SEA_KEYS.filter((k) => MAPS[k].grid); // a Baía do Motim (raide) não entra na carta
const COLS = Math.max(...SEAS.map((k) => MAPS[k].grid![0])) + 1, ROWS = Math.max(...SEAS.map((k) => MAPS[k].grid![1])) + 1;
const short = (k: MapKey) => MAPS[k].name.replace(/^Mar d[aeo]s? /, '');
/** Centro do selo de um mar, em % da carta. */
const at = (k: MapKey) => { const [c, r] = MAPS[k].grid!; return { x: (c + 0.5) / COLS * 100, y: (r + 0.36) / ROWS * 100 }; };

let tab: 'mares' | 'bonus' = 'mares', picked: MapKey = 'principal';

export function openWorldMap() {
  picked = MAPS[state.mapKey].grid ? state.mapKey : 'principal';
  tab = 'mares';
  render();
}

body.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sea], [data-wmtab]');
  if (!b) return;
  if (b.dataset.sea) picked = b.dataset.sea as MapKey; else tab = b.dataset.wmtab as typeof tab;
  render();
  body.querySelector<HTMLElement>(b.dataset.sea ? `[data-sea=${picked}]` : `[data-wmtab=${tab}]`)?.focus({ preventScroll: true }); // o teclado continua de onde estava
});

function render() {
  const me = state.me;
  if (!me) return;
  body.innerHTML = `<div class="cl-tabs"><button data-wmtab="mares" class="${tab === 'mares' ? 'on' : ''}">Mares</button><button data-wmtab="bonus" class="${tab === 'bonus' ? 'on' : ''}">Mapas bônus</button></div>
    ${tab === 'mares' ? chart(me) + sheet(me, picked) : bonus(me)}`;
}

// ---------- carta das rotas ----------
function chart(me: MeSnap) {
  const lines = SEAS.flatMap((k) => MAPS[k].passages.filter((p) => MAPS[p.to].grid && SEAS.indexOf(p.to) > SEAS.indexOf(k)).map((p) => {
    const a = at(k), b = at(p.to), open = !seaBlock(k, me.lvl) && !seaBlock(p.to, me.lvl);
    return `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%"${open ? ' class="open"' : ''}/>`;
  })).join('');
  return `<div class="wm-chart"><svg aria-hidden="true">${lines}</svg>${SEAS.map((k) => {
    const p = at(k), here = k === state.mapKey, shut = !!seaBlock(k, me.lvl);
    return `<button class="wm-node${here ? ' here' : ''}${shut ? ' shut' : ''}${k === picked ? ' on' : ''}" data-sea="${k}" style="left:${p.x}%;top:${p.y}%">
      <img src="${seaSeal(k)}" alt="">${here ? '<i title="Você está aqui">⚓</i>' : shut ? '<i title="Bloqueado">🔒</i>' : ''}
      <b>${short(k)}</b><small>Nível ${MAPS[k].minLevel}${MAPS[k].pvp ? ' · ⚔' : ' · 🕊'}</small></button>`;
  }).join('')}</div>`;
}

/** Mares a atravessar até o destino, só pelos liberados (null = sem caminho). */
function route(me: MeSnap, to: MapKey): MapKey[] | null {
  const from = state.mapKey, prev = new Map<MapKey, MapKey>([[from, from]]), queue: MapKey[] = [from];
  for (let k = queue.shift(); k && k !== to; k = queue.shift())
    for (const p of MAPS[k].passages) if (!prev.has(p.to) && !seaBlock(p.to, me.lvl)) { prev.set(p.to, k); queue.push(p.to); }
  if (!prev.has(to)) return null;
  const path: MapKey[] = [];
  for (let k = to; k !== from; k = prev.get(k)!) path.unshift(k);
  return path;
}

// ---------- ficha do mar ----------
function sheet(me: MeSnap, k: MapKey) {
  const m = MAPS[k], why = seaBlock(k, me.lvl), path = why || k === state.mapKey ? null : route(me, k);
  let status = '<span class="wm-st">Liberado</span>';
  if (k === state.mapKey) status = '<span class="wm-st here">⚓ Você está aqui</span>';
  else if (why) status = `<span class="wm-st shut">🔒 ${esc(why)}</span>`;
  else if (path) {
    const side = passageSide(MAPS[state.mapKey], MAPS[state.mapKey].passages.find((p) => p.to === path[0])!);
    status = `<span class="wm-st">Como chegar: borda <b>${side}</b>${path.length > 1 ? ` · ${path.map(short).join(' → ')}` : ''}</span>`;
  }
  const live = MONSTER_KEYS.filter((t) => (MONSTERS[t].sea ?? 'principal') === k).sort((a, b) => MONSTERS[a].power - MONSTERS[b].power);
  const row = (name: string, right: string, sub = '', cls = '') => `<li class="${cls}"><span>${name}${sub ? `<small>${sub}</small>` : ''}</span><em>${right}</em></li>`;
  const foe = (t: (typeof live)[number]) => row(MONSTERS[t].name, `🛡️ ${fmt(MONSTERS[t].hp)}`, `nível ${MONSTERS[t].power}`);
  // chefões e criaturas de evento não moram no mar (count 0); os almirantes entram à parte
  const beasts = live.filter((t) => MONSTERS[t].count > 0 && !MONSTERS[t].pirate).map(foe).join('');
  const ships = live.filter((t) => MONSTERS[t].count > 0 && MONSTERS[t].pirate).map(foe)
    .concat(live.filter((t) => MONSTERS[t].admiral).map((t) => row(`⚑ ${MONSTERS[t].name}`, `🛡️ ${fmt(MONSTERS[t].hp)}`, `surge após ${admiralQuota(k)} piratas afundados`, 'adm'))).join('');
  const forts = FORT_KEYS.filter((f) => FORTS[f].sea === k).map((f) => {
    const o = clanState.forts[f];
    return row(FORTS[f].name, o ? `<span class="flag sm" style="background:${esc(o.color)}"></span> [${esc(o.tag)}]${o.tower ? ` ${TOWERS[o.tower].icon}` : ''}` : '<span class="wm-none">sem dono</span>');
  }).join('');
  const test = m.raid ? undefined : TESTS.find((t) => t.level === m.minLevel);
  const patch = m.patches?.[0]?.kind, extra = [
    test ? `🏴‍☠️ Abre com o Teste de Ascensão: <b>${esc(test.name)}</b>${why ? '' : ' (vencido)'}` : '',
    m.pvp ? '⚔ Combate livre entre capitães' : '🕊 Mar de paz: capitães não se enfrentam',
    patch ? `${patch === 'algas' ? '🌿' : '❄'} <b>${PATCH[patch].name}</b>: ${patch === 'algas' ? 'prendem o casco' : 'empurram o navio'} (${PATCH[patch].mul > 1 ? '+' : ''}${Math.round((PATCH[patch].mul - 1) * 100)}% de velocidade)` : '',
    m.coin ? `<span class="obsidian coin-${m.coin}"></span> Moeda do mercado deste mar: <b>${COINS[m.coin].name[1]}</b>` : '',
  ].filter(Boolean);
  const col = (title: string, hint: string, list: string) => `<section><h4>${title}<small>${hint}</small></h4><ul>${list || '<li class="wm-none">Nenhum neste mar</li>'}</ul></section>`;
  return `<div class="wm-sheet"><div class="wm-top"><h3>${m.name}</h3>${status}</div>
    <div class="wm-cols">${col('Criaturas', 'só arpão', beasts)}${col('Navios piratas', 'só canhão', ships)}${col('Fortes', 'dono', forts)}</div>
    ${extra.length ? `<p class="wm-extra">${extra.map((x) => `<span>${x}</span>`).join('')}</p>` : ''}</div>
    <p class="wm-note">Para mudar de mar, encoste na borda com a seta na carta náutica e aperte Viajar. Não dá para viajar em combate.</p>`;
}

// ---------- mapas bônus ----------
function bonus(me: MeSnap) {
  return `<div class="wm-bonus">${BONUS_KEYS.map((k) => {
    const d = BONUS_MAPS[k], ticket = 'ticket' in d.cost, need = ticket ? 1 : piecesNeeded(k), have = ticket ? me.stock.bilhete : me.pc[pieceOf(k)], shut = me.lvl < d.minLevel;
    return `<article class="${shut ? 'shut' : ''}"><img src="${seaSeal(k)}" alt=""><div><h4>${d.icon} ${d.name}</h4>
      <p>${d.solo ? 'Solo · ' : ''}${d.waves.length} ondas · ${d.timeLimit / 60} min · ${shut ? `🔒 nível ${d.minLevel}` : `nível ${d.minLevel}+`}</p>
      <div class="wm-pc"><i style="width:${Math.min(100, have / need * 100)}%"></i></div>
      <small>${ticket ? `Bilhete das Brumas: você tem <b>${have}</b>` : `${pieceOf(k) === 'naufragios' ? 'Cartas náuticas' : 'Peças do mapa'}: <b>${have}/${need}</b>`}${have >= need && !shut ? ' · pronto para abrir' : ''}</small></div></article>`;
  }).join('')}</div>
  <p class="wm-note">As peças vêm dos brilhos dourados no mar (pontos amarelos no minimapa); as cartas náuticas, que abrem o Cemitério e a Fenda, também da caça nos mares de nível 10 em diante. Com o mapa completo, abra na barra, em Outros itens: a partida leva ${BONUS_RULES.countdown}s, e sair também.</p>`;
}
