// Aba Talentos: 15 talentos de 20 pontos, comprados com ouro, pérolas e dobrões.
// Só redesenha quando algo muda, para os cliques não se perderem entre um snapshot e outro.
import { BRANCHES, BRANCH_KEYS, SKILLS, SKILL_KEYS, SKILL_MAX, branchPoints, skillCost, skillText, spentPoints, type SkillKey } from '@seawar/shared';
import { canPay, lackText, payOk, priceHtml, walletHtml } from './carteira.ts';
import { t } from './i18n.ts';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pearl = (n: number) => `<span class="pearl"></span> ${n.toLocaleString('pt-BR')}`;

/** Próximo ponto que muda alguma coisa: os talentos de slots só contam os inteiros. */
const nextGain = (k: SkillKey, r: number) => { let n = r + 1; while (n < SKILL_MAX && skillText(k, n) === skillText(k, r)) n++; return n; };

let lastKey = '';
export function renderProgress(force = false) {
  const me = state.me;
  if (!me || $('win-progresso').hidden) return;
  const key = JSON.stringify([me.sk, me.gold, me.pearls, me.co.dobrao, me.co.sucata]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const ranks = me.sk.ranks, at = $('progressBody').scrollTop;
  const buy = (k: SkillKey, r: number, n: number) => {
    const p = skillCost(r, n), lack = lackText(p);
    return `<button class="shop-btn" data-skill="${k}" data-n="${n}" ${canPay(p) ? '' : 'disabled'} title="${lack || `${SKILLS[k].name} ${r + n}/${SKILL_MAX}`}">+${n}<span>${priceHtml(p)}</span></button>`;
  };
  $('progressBody').innerHTML = `
    <div class="pg-head"><span>Pontos comprados: <b>${spentPoints(ranks)}</b> de ${SKILL_KEYS.length * SKILL_MAX}</span><span>${walletHtml()}</span></div>
    <p class="shop-note">Cada talento vai até 20 e não disputa pontos com os outros. Os pontos 1 a 5 custam ouro, do 6 ao 14 pérolas e do 15 ao 20 dobrões.</p>
    <div class="sk-grid">${BRANCH_KEYS.map((br) => `<div class="sk-branch"><h5>${BRANCHES[br].name} <small>${branchPoints(ranks, br)}/${SKILL_KEYS.filter((k) => SKILLS[k].branch === br).length * SKILL_MAX}</small></h5><p>${BRANCHES[br].desc}</p>
      ${SKILL_KEYS.filter((k) => SKILLS[k].branch === br).map((k) => {
        const r = ranks[k] ?? 0, up = nextGain(k, r), full = r >= SKILL_MAX, five = Math.min(5, SKILL_MAX - r);
        return `<div class="tl${r ? ' has' : ''}${full ? ' max' : ''}"><b>${SKILLS[k].name}</b><i>${r}/${SKILL_MAX}</i><div class="tl-bar"><u style="width:${r / SKILL_MAX * 100}%"></u></div>
          <small>${r ? skillText(k, r) : 'nenhum ponto'}</small>${full ? '<small class="tl-next">completo</small>' : `<small class="tl-next" title="No ponto 20: ${skillText(k, SKILL_MAX)}">${up > r + 1 ? `no ponto ${up}` : 'próximo'}: ${skillText(k, up)}</small><div class="tl-buy">${buy(k, r, 1)}${five > 1 ? buy(k, r, five) : ''}</div>`}</div>`;
      }).join('')}</div>`).join('')}</div>`;
  $('progressBody').scrollTop = at;
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((el) => {
    el.onclick = () => {
      const k = el.dataset.skill as SkillKey, n = Number(el.dataset.n);
      if (payOk(skillCost(state.me!.sk.ranks[k] ?? 0, n), t(SKILLS[k].name))) send({ type: 'skill', key: k, n });
    };
  });
}

/** Ao abrir a janela. */
export function openProgress() { renderProgress(true); }
