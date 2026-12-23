// Janela Oficina: gemas (encaixes por tipo e fusão), mascotes e designs.
// O servidor confere tudo (ouro, pérolas, dobrões); aqui só mostramos e pedimos.
import {
  GEM, GEMS, GEM_KEYS, GEM_SLOTS, gemFreeSlot, gemFusePrice, gemStat, mulPrice, PETS, PET_KEYS, bonusText, gemName, parseGem,
  DESIGNS, DESIGN_KEYS, type DesignKey,
  type GemId, type GemKey, type PetKey, type Workshop,
} from '@seawar/shared';
import { canPay, lackText, payOk, priceHtml } from './carteira.ts';
import { send } from './net.ts';
import { state } from './state.ts';
import { designIcon } from './navios.ts';
import { pearlOk } from './settings.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const coin = (n: number) => `<span class="coin"></span> ${fmt(n)}`;
const pearl = (n: number) => `<span class="pearl"></span> ${fmt(n)}`;
const gemDot = (id: GemId) => { const g = parseGem(id)!; return `<span class="gem" style="background:${GEMS[g.k].color}"><i>${g.lvl}</i></span>`; };
const gemText = (id: GemId) => { const b = gemStat(id); return bonusText(b.stat, b.v); };

type Tab = 'gemas' | 'mascotes' | 'designs';
let tab: Tab = 'gemas';
let lastKey = '';

export function renderOficina(force = false) {
  const me = state.me;
  if (!me || $('win-oficina').hidden) return;
  const key = JSON.stringify([tab, me.ws, me.gold, me.pearls, me.lvl, me.dsn, me.co.dobrao, me.model]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const tabs: [Tab, string][] = [['gemas', 'Gemas'], ['mascotes', 'Mascotes'], ['designs', 'Designs']];
  $('oficinaBody').innerHTML = `<div class="cl-tabs">${tabs.map(([k, n]) => `<button data-otab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="of-wallet">${coin(me.gold)} · ${pearl(me.pearls)}${me.co.dobrao ? ` · ${priceHtml({ dobrao: me.co.dobrao })}` : ''}</div>
    ${tab === 'gemas' ? gemsHtml(me.ws) : tab === 'designs' ? designsHtml() : petsHtml(me.ws)}`;
}

function gemsHtml(w: Workshop) {
  const me = state.me!;
  const slots = GEM.slots.map((type, i) => { const id = w.ship[i]; return `<div class="of-gem"><em>${GEM_SLOTS[type]}</em>${id ? `${gemDot(id)} <b>${gemName(id)}</b><small>${gemText(id)}</small>
    <button class="shop-btn" data-gemunfit="1" data-slot="${i}">Tirar</button>` : '<small>vazio</small>'}</div>`; }).join('');
  const bag = gemList(w).map(([id, n]) => {
    const g = parseGem(id)!, shut = g.lvl >= GEM.highLevel && me.lvl < GEM.highPlayer, top = g.lvl >= GEM.maxLevel, price = gemFusePrice(g.lvl), can = fuseCount(id), type = GEM_SLOTS[GEMS[g.k].slot];
    const why = shut ? `Pede capitão nível ${GEM.highPlayer}` : n < GEM.fuse ? `Fundir pede ${GEM.fuse} gemas iguais guardadas.` : lackText(price) || `${GEM.fuse} viram 1 do nível ${g.lvl + 1}`;
    return `<div class="shop-row"><div class="shop-ico">${gemDot(id)}</div><div class="shop-info"><b>${gemName(id)} ×${n}</b><small>${gemText(id)}</small> <small>${type}</small></div>
      <div class="shop-buy">
        <button class="shop-btn" data-gemfit="${id}" ${gemFreeSlot(w.ship, id) >= 0 ? '' : 'disabled title="Sem encaixe livre desse tipo"'}>Encaixar</button>
        ${top ? '<small>máximo</small>' : `<button class="shop-btn" data-gemfuse="${id}" data-n="1" ${can ? '' : 'disabled'} title="${why}">Fundir<span>${priceHtml(price)}</span></button>
        ${can > 1 ? `<button class="shop-btn" data-gemfuse="${id}" data-n="${can}" title="Funde todas as que o seu dinheiro alcança">Fundir ${can}×<span>${priceHtml(mulPrice(price, can))}</span></button>` : ''}`}
      </div></div>`;
  }).join('');
  return `<p class="shop-note">Cada design tem cinco encaixes: dois de ataque, dois de defesa e um especial. Gemas caem de criaturas e piratas (às vezes), de chefões, almirantes e baús dos mapas bônus. ${GEM.fuse} gemas iguais se fundem numa do nível seguinte, até o ${GEM.maxLevel}; acima do ${GEM.highLevel}, só a partir do nível ${GEM.highPlayer} de capitão. A fusão custa ouro até o nível 4, pérolas do 5 ao 7 e dobrões do 8 ao 10.</p>
    <h4>No design em uso (${me.dsn.on ? DESIGNS[me.dsn.on].name : 'Original'})</h4><div class="of-gems">${slots}</div>
    <h4>Guardadas</h4>${bag || '<p class="shop-note">Nenhuma gema guardada.</p>'}
    <h4>Joalheiro</h4><div class="of-buy">${GEM_KEYS.map((k: GemKey) => `<div>${gemDot(`${k}:1`)}<span>${GEMS[k].name}<small>${gemText(`${k}:1`)}</small></span>${GEM.packs.map((n) => `<button class="shop-btn" data-gembuy="${k}" data-n="${n}" ${canPay({ pearls: GEM.pearls * n }) ? '' : 'disabled'}>+${n}<span>${pearl(GEM.pearls * n)}</span></button>`).join('')}</div>`).join('')}</div>`;
}
/** Gemas guardadas, por tipo e das mais fortes às mais fracas. */
const gemList = (w: Workshop) => (Object.entries(w.bag) as [GemId, number][]).filter(([, n]) => n > 0).sort(([a], [b]) => { const x = parseGem(a)!, y = parseGem(b)!; return GEM_KEYS.indexOf(x.k) - GEM_KEYS.indexOf(y.k) || y.lvl - x.lvl; });
/** Quantas fusões desta gema dá para pagar agora. */
function fuseCount(id: GemId) {
  const me = state.me!, g = parseGem(id)!, next = `${g.k}:${g.lvl + 1}` as GemId;
  if (g.lvl >= GEM.maxLevel || (g.lvl >= GEM.highLevel && me.lvl < GEM.highPlayer)) return 0;
  let n = Math.min(Math.floor((me.ws.bag[id] ?? 0) / GEM.fuse), GEM.maxBag - (me.ws.bag[next] ?? 0));
  while (n > 0 && !canPay(mulPrice(gemFusePrice(g.lvl), n))) n--;
  return n;
}

function designsHtml() {
  const me = state.me!, dsn = me.dsn ?? { owned: [], on: null };
  return `<p class="shop-note">Designs mudam o visual do navio (todos os modelos), e cada um guarda as próprias gemas. Saem de chefes, baús de mapas bônus e lojas de moeda. Trocar, só fora de combate.</p>
  <div class="shop-row${dsn.on ? '' : ' done'}"><div class="shop-ico"><span class="shop-emoji">⛵</span></div><div class="shop-info"><b>Original</b><small>As cores do seu navio, sem design.</small></div>
    <div class="shop-buy"><button class="shop-btn${dsn.on ? '' : ' on'}" data-design="">${dsn.on ? 'Usar' : 'Em uso'}</button></div></div>
  ${DESIGN_KEYS.map((k: DesignKey) => {
    const d = DESIGNS[k], has = dsn.owned.includes(k), on = dsn.on === k;
    return `<div class="shop-row${on ? ' done' : ''}${has ? '' : ' locked'}"><div class="shop-ico"><img class="design-pic" src="${designIcon(k, me.model)}" alt=""></div>
      <div class="shop-info"><b>${d.name}</b><small>${d.desc}</small><small class="have">${has ? 'Na coleção' : `Vem de: ${d.from}`}</small></div>
      <div class="shop-buy">${has ? `<button class="shop-btn${on ? ' on' : ''}" data-design="${k}">${on ? 'Em uso' : 'Usar'}</button>` : '<small class="cl-need">não tem</small>'}</div></div>`;
  }).join('')}`;
}

function petsHtml(w: Workshop) {
  const me = state.me!;
  return `<p class="shop-note">Um mascote segue o seu navio no mar. É só companhia: não muda os atributos. Troque quando quiser.</p>
  ${PET_KEYS.map((k: PetKey) => {
    const d = PETS[k], has = w.pets.includes(k), on = w.on === k;
    const btn = !has ? `<button class="shop-btn" data-petbuy="${k}" ${me.lvl >= d.level && me.pearls >= d.pearls ? '' : 'disabled'}>Comprar<span>${pearl(d.pearls)}</span></button>${me.lvl < d.level ? `<small class="cl-need">nível ${d.level}</small>` : ''}`
      : on ? `<button class="shop-btn on" data-petoff="1">A bordo · desembarcar</button>` : `<button class="shop-btn" data-petuse="${k}">Levar a bordo</button>`;
    return `<div class="shop-row${on ? ' done' : ''}"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name}</b><small>${d.desc}</small></div><div class="shop-buy">${btn}</div></div>`;
  }).join('')}`;
}

export function initOficina() {
  const body = $('oficinaBody');
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    const d = b.dataset, slot = Number(d.slot);
    if (d.otab) { tab = d.otab as Tab; renderOficina(true); return; }
    if (d.design != null) { send({ type: 'design', key: (d.design || null) as DesignKey | null }); return; }
    if (d.gembuy) { const n = Number(d.n), k = d.gembuy as GemKey; if (pearlOk(GEM.pearls * n, `${n}× ${GEMS[k].name}`)) send({ type: 'oficina', action: 'gemBuy', gem: k, n }); }
    else if (d.gemfuse) { const id = d.gemfuse as GemId, n = Number(d.n); if (payOk(mulPrice(gemFusePrice(parseGem(id)!.lvl), n), `Fundir ${gemName(id)}`)) send({ type: 'oficina', action: 'gemFuse', id, n }); }
    else if (d.gemunfit) send({ type: 'oficina', action: 'gemUnfit', slot });
    else if (d.gemfit) {
      const id = d.gemfit as GemId, i = gemFreeSlot(state.me!.ws.ship, id);
      if (i >= 0) send({ type: 'oficina', action: 'gemFit', slot: i, id });
    }
    else if (d.petbuy) { if (pearlOk(PETS[d.petbuy as PetKey].pearls, PETS[d.petbuy as PetKey].name)) send({ type: 'oficina', action: 'petBuy', pet: d.petbuy as PetKey }); }
    else if (d.petuse) send({ type: 'oficina', action: 'petUse', pet: d.petuse as PetKey });
    else if (d.petoff) send({ type: 'oficina', action: 'petOff' });
  });
}
