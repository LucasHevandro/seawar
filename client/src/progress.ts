// Aba Habilidades: a árvore (um ponto por nível, mais 3 por Teste de Ascensão), as folhas e a forja.
// Só redesenha quando algo muda, para os cliques não se perderem entre um snapshot e outro.
import {
  BRANCHES, BRANCH_KEYS, FORGE, SKILLS, SKILL_KEYS, SKILL_SHEETS, bonusText, branchPoints, forgeCost, respecCost, sheetRanks, skillBlock, skillPoints, spentPoints, type SkillKey,
} from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pearl = (n: number) => `<span class="pearl"></span> ${n.toLocaleString('pt-BR')}`;

let lastKey = '';
const crystal = (n: number) => `<span class="crystal"></span> ${n}`;

export function renderProgress(force = false) {
  const me = state.me;
  if (!me || $('win-progresso').hidden) return;
  const key = JSON.stringify([me.sk, me.mods, me.lvl, me.rk, me.pearls, me.combat > 0, me.model, me.gear, me.cr]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const sk = me.sk, pts = skillPoints(me.rk, me.gear.forged), used = spentPoints(sk.ranks), free = pts - used, fcost = forgeCost(me.gear.forged);
  const cost = respecCost(sk.respecs);

  const branches = BRANCH_KEYS.map((br) => {
    const inBranch = branchPoints(sk.ranks, br);
    const cells = SKILL_KEYS.filter((k) => SKILLS[k].branch === br).map((k) => {
      const d = SKILLS[k], r = sk.ranks[k] ?? 0, why = skillBlock(sk, me.rk, k, me.gear.forged);
      const locked = inBranch < d.req;
      return `<button class="sk${r ? ' has' : ''}${locked ? ' locked' : ''}${r >= d.max ? ' max' : ''}" data-skill="${k}" ${why ? 'data-why="1"' : ''}
        title="${d.name}\n${bonusText(d.stat, d.per)} por ponto (máx. ${d.max})${d.req ? `\nLibera com ${d.req} pontos em ${BRANCHES[br].name}` : ''}${why ? `\n${why}` : ''}">
        <b>${d.name}</b><small>${bonusText(d.stat, d.per * Math.max(1, r))}</small><i>${r}/${d.max}</i></button>`;
    }).join('');
    return `<div class="sk-branch"><h5>${BRANCHES[br].name} <small>${inBranch} pts</small></h5><p>${BRANCHES[br].desc}</p>${cells}</div>`;
  }).join('');

  $('progressBody').innerHTML = `
    <div class="pg-head"><span>Pontos livres: <b>${free}</b> de ${pts}${me.gear.forged ? ` (${me.gear.forged} forjados)` : ''}</span>
      <button class="shop-btn" id="forge" ${fcost == null || me.cr < fcost ? 'disabled' : ''} title="Forja um ponto de habilidade extra com cristais (até ${FORGE.max}).">${fcost == null ? 'Forja completa' : `Forjar ponto ${me.gear.forged + 1}/${FORGE.max}<span>${crystal(fcost)}</span>`}</button>
      <span>${pearl(me.pearls)} · ${crystal(me.cr)}</span></div>
    <div class="sk-sheets" title="Cada folha tem todos os seus pontos, distribuídos à parte. Trocar é grátis, fora de combate.">${SKILL_SHEETS.map((nm, i) => { const on = i === (sk.sheet ?? 0), p = spentPoints(sheetRanks(sk, i)); return `<button class="shop-btn${on ? ' on' : ''}" data-sheet="${i}" ${on || me.combat > 0 ? 'disabled' : ''}>${nm}<span>${p} pts</span></button>`; }).join('')}<small>${me.combat <= 0 ? 'Troque de folha conforme a atividade (caça, guerra, comércio).' : 'Em combate não dá para trocar de folha.'}</small></div>
    <div class="sk-grid">${branches}</div>
    <div class="pg-reset"><button class="shop-btn" id="skReset" ${used === 0 || me.combat > 0 || me.pearls < cost ? 'disabled' : ''}
      title="${me.combat > 0 ? 'Só fora de combate' : used === 0 ? 'Nenhum ponto gasto' : 'Devolve os pontos da folha em uso'}">Redistribuir<span>${cost ? pearl(cost) : 'grátis'}</span></button>
      <small>${cost ? `A próxima custa ${cost} pérolas.` : 'A primeira redistribuição é grátis.'} Só fora de combate.</small></div>`;

  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((el) => {
    el.onclick = () => send({ type: 'skill', action: 'learn', key: el.dataset.skill as SkillKey });
  });
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-sheet]').forEach((el) => {
    el.onclick = () => send({ type: 'skill', action: 'sheet', sheet: Number(el.dataset.sheet) });
  });
  $('forge').onclick = () => { if (fcost != null && confirm(`Forjar um ponto de habilidade por ${fcost} cristais?`)) send({ type: 'gear', action: 'forge' }); };
  $('skReset').onclick = () => { if (confirm(`Devolver todos os pontos${cost ? ` por ${cost} pérolas` : ' (grátis)'}?`)) send({ type: 'skill', action: 'reset' }); };
}

/** Ao abrir a janela. */
export function openProgress() { renderProgress(true); }
