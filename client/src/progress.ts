// Janela "Habilidades e módulos": árvore de habilidades (um ponto por nível) e encaixes do navio em uso.
// Só redesenha quando algo muda, para os cliques não se perderem entre um snapshot e outro.
import {
  BRANCHES, BRANCH_KEYS, MODULES, MODULE_KEYS, MODULE_SLOTS, SHIP_MODELS, SKILLS, SKILL_KEYS,
  bonusOf, bonusText, branchPoints, fittedCount, respecCost, skillBlock, skillPoints, spentPoints,
  type BonusKey, type ModuleKey, type SkillKey,
} from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pearl = (n: number) => `<span class="pearl"></span> ${n}`;

let lastKey = '';
/** Módulo escolhido para encaixar (clique no módulo e depois no encaixe). */
let picked: ModuleKey | null = null;

export function renderProgress(force = false) {
  const me = state.me;
  if (!me || $('win-progresso').hidden) return;
  const key = JSON.stringify([me.sk, me.mods, me.lvl, me.pearls, me.port, me.model, picked]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const sk = me.sk, pts = skillPoints(me.lvl), used = spentPoints(sk.ranks), free = pts - used;
  const cost = respecCost(sk.respecs);
  const b = bonusOf(sk, me.mods, me.model);
  const total = (Object.keys(b) as BonusKey[]).filter((k) => b[k] > 0).map((k) => `<span>${bonusText(k, b[k])}</span>`).join('');

  const branches = BRANCH_KEYS.map((br) => {
    const inBranch = branchPoints(sk.ranks, br);
    const cells = SKILL_KEYS.filter((k) => SKILLS[k].branch === br).map((k) => {
      const d = SKILLS[k], r = sk.ranks[k] ?? 0, why = skillBlock(sk, me.lvl, k);
      const locked = inBranch < d.req;
      return `<button class="sk${r ? ' has' : ''}${locked ? ' locked' : ''}${r >= d.max ? ' max' : ''}" data-skill="${k}" ${why ? 'data-why="1"' : ''}
        title="${d.name}\n${bonusText(d.stat, d.per)} por ponto (máx. ${d.max})${d.req ? `\nLibera com ${d.req} pontos em ${BRANCHES[br].name}` : ''}${why ? `\n${why}` : ''}">
        <b>${d.name}</b><small>${bonusText(d.stat, d.per * Math.max(1, r))}</small><i>${r}/${d.max}</i></button>`;
    }).join('');
    return `<div class="sk-branch"><h5>${BRANCHES[br].name} <small>${inBranch} pts</small></h5><p>${BRANCHES[br].desc}</p>${cells}</div>`;
  }).join('');

  const n = MODULE_SLOTS[me.model], fit = me.mods.fit[me.model] ?? [];
  const slots = Array.from({ length: n }, (_, i) => {
    const m = fit[i];
    return `<button class="mod-slot${m ? ' full' : ''}${picked ? ' target' : ''}" data-slot="${i}" title="${m ? `${MODULES[m].name}: ${MODULES[m].desc}\nClique para tirar` : picked ? 'Clique para encaixar' : 'Encaixe vazio: escolha um módulo abaixo'}">
      ${m ? `<span class="mod-ico">${MODULES[m].icon}</span><small>${MODULES[m].name}</small>` : '<span class="mod-ico empty">+</span><small>vazio</small>'}</button>`;
  }).join('');
  const owned = MODULE_KEYS.filter((k) => (me.mods.owned[k] ?? 0) > 0);
  const inv = owned.length ? owned.map((k) => {
    const d = MODULES[k], have = me.mods.owned[k] ?? 0, freeN = have - fittedCount(me.mods, k);
    return `<button class="mod-item${picked === k ? ' on' : ''}${d.rare ? ' rare' : ''}" data-mod="${k}" ${freeN <= 0 ? 'disabled' : ''}
      title="${d.name}${d.rare ? ' (raro)' : ''}\n${d.desc}\n${Object.entries(d.bonus).map(([s, v]) => bonusText(s as BonusKey, v)).join(', ')}">
      <span class="mod-ico">${d.icon}</span><small>${d.name}</small><i>${freeN}/${have} livre${freeN === 1 ? '' : 's'}</i></button>`;
  }).join('') : '<p class="shop-note">Nenhum módulo ainda. Piratas às vezes deixam um; almirantes sempre deixam um raro. O joalheiro da loja vende por pérolas.</p>';

  $('progressBody').innerHTML = `
    <div class="pg-head"><span>Pontos livres: <b>${free}</b> de ${pts}</span><span>${pearl(me.pearls)} pérolas</span></div>
    <div class="sk-grid">${branches}</div>
    <div class="pg-reset"><button class="shop-btn" id="skReset" ${used === 0 || me.port !== 1 || me.pearls < cost ? 'disabled' : ''}
      title="${me.port !== 1 ? 'Só no porto' : used === 0 ? 'Nenhum ponto gasto' : ''}">Redistribuir<span>${cost ? pearl(cost) : 'grátis'}</span></button>
      <small>${cost ? `A próxima custa ${cost} pérolas.` : 'A primeira redistribuição é grátis.'} Só no porto.</small></div>
    <h4>Módulos · ${SHIP_MODELS[me.model].name} (${n} encaixe${n === 1 ? '' : 's'})</h4>
    <p class="shop-note">${me.port === 1 ? (picked ? `Escolha o encaixe para ${MODULES[picked].name}.` : 'Clique num módulo e depois num encaixe. Cada navio guarda os próprios módulos.') : 'Encaixar e tirar módulos só no porto.'}</p>
    <div class="mod-slots">${slots}</div>
    <div class="mod-inv">${inv}</div>
    ${total ? `<h4>Bônus somados</h4><div class="pg-total">${total}</div>` : ''}`;

  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((el) => {
    el.onclick = () => send({ type: 'skill', action: 'learn', key: el.dataset.skill as SkillKey });
  });
  $('skReset').onclick = () => { if (confirm(`Devolver todos os pontos${cost ? ` por ${cost} pérolas` : ' (grátis)'}?`)) send({ type: 'skill', action: 'reset' }); };
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-mod]').forEach((el) => {
    el.onclick = () => { const k = el.dataset.mod as ModuleKey; picked = picked === k ? null : k; renderProgress(true); };
  });
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((el) => {
    el.onclick = () => {
      const slot = Number(el.dataset.slot);
      if (picked) { send({ type: 'module', action: 'fit', key: picked, slot }); picked = null; }
      else if (fit[slot]) send({ type: 'module', action: 'unfit', slot });
      renderProgress(true);
    };
  });
}

/** Ao abrir a janela. */
export function openProgress() { picked = null; renderProgress(true); }
