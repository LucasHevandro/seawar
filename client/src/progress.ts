// Janela Talentos: 15 talentos de 20 pontos, comprados com ouro, pérolas e dobrões. A primeira aba mostra um pergaminho
// lacrado por ramo; cada um abre a sua trilha, em que o talento seguinte pede pontos no anterior.
// Só redesenha quando algo muda, para os cliques não se perderem entre um snapshot e outro.
import {
  BRANCHES, BRANCH_KEYS, DOMINANTS, DOMINANT_AT, SKILLS, SKILL_GATE, SKILL_KEYS, SKILL_MAX, bonusText, branchPart, branchPoints, skillCost, skillOpen, skillText, spentPoints,
  type Bonus, type BonusKey, type BranchKey, type SkillKey,
} from '@seawar/shared';
import { canPay, lackText, payOk, priceHtml, walletHtml } from './carteira.ts';
import { pergaminho } from './cenas.ts';
import { t } from './i18n.ts';
import { send } from './net.ts';
import { state } from './state.ts';
import { openWindow } from './ui.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pearl = (n: number) => `<span class="pearl"></span> ${n.toLocaleString('pt-BR')}`;
const ICON: Record<SkillKey, string> = { bateria: '💥', recarga: '⏱', mira: '🎯', critico: '✨', alcance: '🔭', encaixes: '⛓', madeira: '🧱', costado: '🛡', leme: '🧭', carpintaria: '🔨', vento: '💨', monstros: '🔱', faro: '💰', lendas: '👑', estaleiro: '🤝' };
/** Aba da janela → ramo. */
const TAB: Record<string, BranchKey> = { dano: 'artilharia', defensivo: 'casco', financeiro: 'corsario' };
const TAB_OF = Object.fromEntries(Object.entries(TAB).map(([a, b]) => [b, a])) as Record<BranchKey, string>;
/** Onde cada talento fica na carta, em % da largura e da altura. */
const AT: Record<SkillKey, [number, number]> = {
  mira: [15, 28], alcance: [15, 74], recarga: [50, 24], critico: [50, 74], bateria: [84, 50],
  madeira: [14, 18], costado: [14, 50], vento: [14, 82], carpintaria: [50, 31], leme: [50, 71], encaixes: [84, 50],
  monstros: [15, 50], faro: [48, 50], lendas: [83, 26], estaleiro: [83, 76],
};
const picked: Partial<Record<BranchKey, SkillKey>> = {};
/** quantos pontos um clique em Comprar leva */
let step = 1;

/** Próximo ponto que muda alguma coisa: os talentos de slots só contam os inteiros. */
const nextGain = (k: SkillKey, r: number) => { let n = r + 1; while (n < SKILL_MAX && skillText(k, n) === skillText(k, r)) n++; return n; };
const bonusList = (b: Partial<Bonus>) => (Object.entries(b) as [BonusKey, number][]).map(([k, v]) => bonusText(k, v)).join(', ');
const listOf = (br: BranchKey) => SKILL_KEYS.filter((k) => SKILLS[k].branch === br);
const pct = (v: number) => `${Math.floor(v * 100 + 1e-9)}%`;

/** Os três pergaminhos. */
function coverHtml() {
  const ranks = state.me!.sk.ranks;
  return `<div class="tp-cover"><div class="nv-strip tv-strip"><span title="Pontos comprados em todos os ramos">🎖 <b>${spentPoints(ranks)}/${SKILL_KEYS.length * SKILL_MAX}</b></span><span class="tl-wallet">${walletHtml()}</span></div>
    <div class="tp-rolls">${BRANCH_KEYS.map((br) => { const part = branchPart(ranks, br); return `<button class="tp-roll" data-roll="${TAB_OF[br]}" title="${BRANCHES[br].desc}">${pergaminho(br)}
      <span class="tp-in"><b>${BRANCHES[br].name}</b><small>${BRANCHES[br].desc}</small><span class="tp-bar"><u style="width:${part * 100}%"></u></span><i>${branchPoints(ranks, br)}/${listOf(br).length * SKILL_MAX}</i><span class="tp-dots">${DOMINANT_AT.map((at) => `<em class="${part >= at ? 'on' : ''}"></em>`).join('')}</span></span></button>`; }).join('')}</div>
    <p class="nv-tip">Escolha um pergaminho para abrir a trilha dele. Os pontos comprados valem em todos os seus navios.</p></div>`;
}

/** A trilha de um ramo: Dominantes à esquerda, a carta no meio e o talento escolhido à direita. */
function trailHtml(br: BranchKey) {
  const ranks = state.me!.sk.ranks, list = listOf(br), k = picked[br] ??= list.find((s) => !SKILLS[s].after)!, r = ranks[k] ?? 0, full = r >= SKILL_MAX, open = skillOpen(ranks, k), up = nextGain(k, r), part = branchPart(ranks, br);
  const gain = (title: string, text: string, cls = '') => `<div class="tl-gain ${cls}"><small>${title}</small><b>${text}</b></div>`;
  const line = (a: SkillKey, b: SkillKey) => { const on = (ranks[a] ?? 0) >= SKILL_GATE; return `<path class="${on ? 'on' : ''}" d="M${AT[a][0]} ${AT[a][1]}Q${(AT[a][0] + AT[b][0]) / 2} ${AT[a][1]} ${AT[b][0]} ${AT[b][1]}" vector-effect="non-scaling-stroke"/>`; };
  const node = (s: SkillKey) => { const n = ranks[s] ?? 0, ok = skillOpen(ranks, s); return `<button class="tp-node${s === k ? ' pick' : ''}${n >= SKILL_MAX ? ' full' : ''}${ok ? '' : ' shut'}" data-tpick="${s}" style="left:${AT[s][0]}%;top:${AT[s][1]}%;--p:${n / SKILL_MAX * 360}deg" title="${SKILLS[s].name}"><span>${ICON[s]}</span><i>${n}/${SKILL_MAX}</i><small>${SKILLS[s].name}</small></button>`; };
  const n = Math.min(step, SKILL_MAX - r), price = full ? {} : skillCost(r, n), lack = lackText(price);
  const pips = `<span class="tl-pips">${Array.from({ length: SKILL_MAX }, (_, i) => `<i class="${i < r ? 'on' : ''}${i === 4 || i === 13 ? ' cut' : ''}"></i>`).join('')}</span>`;
  return `<div class="tp">
    <aside class="tp-dom"><h4>Dominantes</h4><div class="tp-tube" title="Quanto deste pergaminho você já completou"><u style="height:${part * 100}%"></u><b>${pct(part)}</b>${DOMINANT_AT.map((at) => `<i style="bottom:${at * 100}%"></i>`).join('')}</div>
      <div class="tp-doms">${DOMINANTS[br].map((d, i) => `<div class="tp-d${part >= DOMINANT_AT[i]! ? ' on' : ''}"><small>${pct(DOMINANT_AT[i]!)}</small><b>${d.name}</b><span>${bonusList(d.bonus)}</span></div>`).reverse().join('')}</div></aside>
    <div class="tp-mid"><div class="nv-strip tv-strip"><span title="Pontos neste ramo">⭐ <b>${branchPoints(ranks, br)}/${list.length * SKILL_MAX}</b></span><span class="tl-wallet">${walletHtml()}</span></div>
      <div class="tp-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${list.flatMap((s) => (SKILLS[s].after ?? []).map((a) => line(a, s))).join('')}</svg>${list.map(node).join('')}</div>
      <p class="nv-tip">Cada talento abre com ${SKILL_GATE} pontos no anterior da linha.</p></div>
    <section class="tp-info"><div class="tl-big">${ICON[k]}</div><h3 class="tv-name">${SKILLS[k].name}</h3>${pips}
      <div class="ms-scroll">${gain('Agora', r ? skillText(k, r) : 'nenhum ponto')}${full ? gain('Completo', 'Nada mais a comprar', 'next') : gain(up > r + 1 ? `No ponto ${up}` : 'Próximo ponto', skillText(k, up), 'next') + (up < SKILL_MAX ? gain(`No ponto ${SKILL_MAX}`, skillText(k, SKILL_MAX), 'last') : '')}
      <p class="nv-note">Os pontos 1 a 5 custam ouro, do 6 ao 14 pérolas e do 15 ao 20 dobrões.</p></div>
      ${full ? '' : !open ? `<p class="ms-shut">🔒 <span>Pede ${SKILL_GATE} pontos em um destes:</span> ${SKILLS[k].after!.map((a) => `<b>${SKILLS[a].name}</b>`).join(', ')}</p>`
        : `<div class="nv-qty tp-step"><span>Pontos</span>${[1, 5, 10].map((x) => `<button data-tstep="${x}" class="${x === step ? 'on' : ''}">+${x}</button>`).join('')}</div>
        <button class="shop-btn nv-btn go wide" data-skill="${k}" data-n="${n}" ${canPay(price) ? '' : 'disabled'} title="${lack || `${SKILLS[k].name} ${r + n}/${SKILL_MAX}`}"><b>Comprar +${n}</b><span>${priceHtml(price)}</span></button>`}</section></div>`;
}

let lastKey = '';
export function renderProgress(force = false) {
  const me = state.me, win = $('win-progresso');
  if (!me || win.hidden) return;
  const tab = win.dataset.tab ?? 'progresso', key = JSON.stringify([tab, me.sk, me.gold, me.pearls, me.co.dobrao, me.co.sucata]);
  if (!force && key === lastKey) return;
  lastKey = key;
  $('progressBody').innerHTML = TAB[tab] ? trailHtml(TAB[tab]!) : coverHtml();
}

export function initProgress() {
  $('progressBody').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.roll) openWindow(d.roll);
    else if (d.tpick) { const k = d.tpick as SkillKey; picked[SKILLS[k].branch] = k; renderProgress(true); }
    else if (d.tstep) { step = Number(d.tstep); renderProgress(true); }
    else if (d.skill) {
      const k = d.skill as SkillKey, n = Number(d.n);
      if (payOk(skillCost(state.me!.sk.ranks[k] ?? 0, n), t(SKILLS[k].name))) send({ type: 'skill', key: k, n });
    }
  });
}
/** Ao abrir a janela. */
export function openProgress() { renderProgress(true); }
