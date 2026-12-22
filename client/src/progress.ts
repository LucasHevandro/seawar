// Janela "Habilidades e módulos": árvore de habilidades (um ponto por nível) e encaixes do navio em uso.
// Só redesenha quando algo muda, para os cliques não se perderem entre um snapshot e outro.
import {
  BRANCHES, BRANCH_KEYS, MODULES, MODULE_KEYS, MODULE_SLOTS, SHIP_MODELS, SKILLS, SKILL_KEYS,
  bonusOf, bonusText, branchPoints, fittedCount, respecCost, skillBlock, skillPoints, spentPoints,
  EXTENSIONS, EXT_KEYS, EXT_SLOTS, FORGE, extFitted, forgeCost, SKILL_SHEETS, PRESET_NAMES, PRESET_NAME_MAX, sheetRanks,
  type BonusKey, type ModuleKey, type SkillKey, type ExtKey,
} from '@seawar/shared';
import { send } from './net.ts';
import { extraBonus } from './career.ts';
import { state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pearl = (n: number) => `<span class="pearl"></span> ${n}`;

let lastKey = '';
/** Módulo escolhido para encaixar (clique no módulo e depois no encaixe). */
let picked: ModuleKey | null = null;
/** Extensão escolhida para encaixar. */
let pickedExt: ExtKey | null = null;
const crystal = (n: number) => `<span class="crystal"></span> ${n}`;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function renderProgress(force = false) {
  const me = state.me;
  if (!me || $('win-progresso').hidden) return;
  const key = JSON.stringify([me.sk, me.mods, me.lvl, me.pearls, me.port, me.model, picked, pickedExt, me.gear, me.cr, me.wpn]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const sk = me.sk, pts = skillPoints(me.lvl, me.gear.forged), used = spentPoints(sk.ranks), free = pts - used, fcost = forgeCost(me.gear.forged);
  const cost = respecCost(sk.respecs);
  const b = bonusOf(sk, me.mods, me.model, me.gear, me.wpn, extraBonus());
  const total = (Object.keys(b) as BonusKey[]).filter((k) => b[k] > 0).map((k) => `<span>${bonusText(k, b[k])}</span>`).join('');

  const branches = BRANCH_KEYS.map((br) => {
    const inBranch = branchPoints(sk.ranks, br);
    const cells = SKILL_KEYS.filter((k) => SKILLS[k].branch === br).map((k) => {
      const d = SKILLS[k], r = sk.ranks[k] ?? 0, why = skillBlock(sk, me.lvl, k, me.gear.forged);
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

  const en = EXT_SLOTS[me.model], efit = me.gear.ext.fit[me.model] ?? [];
  const extSlots = Array.from({ length: en }, (_, i) => {
    const e = efit[i];
    return `<button class="mod-slot${e ? ' full' : ''}${pickedExt ? ' target' : ''}" data-extslot="${i}" title="${e ? `${EXTENSIONS[e].name}: ${EXTENSIONS[e].desc}\nClique para tirar` : pickedExt ? 'Clique para encaixar' : 'Encaixe vazio: escolha uma extensão abaixo'}">
      ${e ? `<span class="mod-ico">${EXTENSIONS[e].icon}</span><small>${EXTENSIONS[e].name}</small>` : '<span class="mod-ico empty">+</span><small>vazio</small>'}</button>`;
  }).join('');
  const extOwned = EXT_KEYS.filter((k) => (me.gear.ext.owned[k] ?? 0) > 0);
  const extInv = extOwned.length ? extOwned.map((k) => {
    const d = EXTENSIONS[k], have = me.gear.ext.owned[k] ?? 0, freeN = have - extFitted(me.gear, k);
    return `<button class="mod-item${pickedExt === k ? ' on' : ''}" data-ext="${k}" ${freeN <= 0 ? 'disabled' : ''}
      title="${d.name}\n${d.desc}\n${Object.entries(d.bonus).map(([s, v]) => bonusText(s as BonusKey, v)).join(', ')}">
      <span class="mod-ico">${d.icon}</span><small>${d.name}</small><i>${freeN}/${have} livre${freeN === 1 ? '' : 's'}</i></button>`;
  }).join('') : '<p class="shop-note">Nenhuma extensão ainda. Compre na loja do porto.</p>';

  $('progressBody').innerHTML = `
    <div class="v-skills"><div class="pg-head"><span>Pontos livres: <b>${free}</b> de ${pts}${me.gear.forged ? ` (${me.gear.forged} forjados)` : ''}</span>
      <button class="shop-btn" id="forge" ${fcost == null || me.cr < fcost ? 'disabled' : ''} title="Forja um ponto de habilidade extra com cristais (até ${FORGE.max}).">${fcost == null ? 'Forja completa' : `Forjar ponto ${me.gear.forged + 1}/${FORGE.max}<span>${crystal(fcost)}</span>`}</button>
      <span>${pearl(me.pearls)} · ${crystal(me.cr)}</span></div>
    <div class="sk-sheets" title="Cada folha tem todos os seus pontos, distribuídos à parte. Trocar é grátis, no porto.">${SKILL_SHEETS.map((nm, i) => { const on = i === (sk.sheet ?? 0), p = spentPoints(sheetRanks(sk, i)); return `<button class="shop-btn${on ? ' on' : ''}" data-sheet="${i}" ${on || me.port !== 1 ? 'disabled' : ''}>${nm}<span>${p} pts</span></button>`; }).join('')}<small>${me.port === 1 ? 'Troque de folha conforme a atividade (caça, guerra, comércio).' : 'Trocar de folha só no porto.'}</small></div>
    <div class="sk-grid">${branches}</div>
    <div class="pg-reset"><button class="shop-btn" id="skReset" ${used === 0 || me.port !== 1 || me.pearls < cost ? 'disabled' : ''}
      title="${me.port !== 1 ? 'Só no porto' : used === 0 ? 'Nenhum ponto gasto' : 'Devolve os pontos da folha em uso'}">Redistribuir<span>${cost ? pearl(cost) : 'grátis'}</span></button>
      <small>${cost ? `A próxima custa ${cost} pérolas.` : 'A primeira redistribuição é grátis.'} Só no porto.</small></div>
    </div><div class="v-equip">
    <h4>Módulos · ${SHIP_MODELS[me.model].name} (${n} encaixe${n === 1 ? '' : 's'})</h4>
    <p class="shop-note${me.port !== 1 || picked ? ' keep' : ''}">${me.port === 1 ? (picked ? `Escolha o encaixe para ${MODULES[picked].name}.` : 'Clique num módulo e depois num encaixe. Cada navio guarda os próprios módulos.') : 'Encaixar e tirar módulos só no porto.'}</p>
    <div class="mod-slots">${slots}</div>
    <div class="mod-inv">${inv}</div>
    <h4>Extensões · ${SHIP_MODELS[me.model].name} (${en} encaixe${en === 1 ? '' : 's'})</h4>
    <p class="shop-note${me.port !== 1 || pickedExt ? ' keep' : ''}">${me.port === 1 ? (pickedExt ? `Escolha o encaixe para ${EXTENSIONS[pickedExt].name}.` : 'Clique numa extensão e depois num encaixe. Compre no porto, na loja.') : 'Encaixar e tirar extensões só no porto.'}</p>
    <div class="mod-slots">${extSlots}</div>
    <div class="mod-inv">${extInv}</div>
    ${total ? `<h4>Bônus somados</h4><div class="pg-total">${total}</div>` : ''}
    <h4>Predefinições de equipamento</h4>
    <p class="shop-note">Guarde as extensões e os módulos encaixados neste navio e troque de uma vez entre velocidade, defesa e dano. Só no porto.</p>
    <div class="eq-presets">${PRESET_NAMES.map((def, i) => { const p = me.mods.pre?.[i]; const parts = p ? [...p.ext, ...p.mod].filter(Boolean).length : 0; return `<div class="eq-pre"><b>${p ? esc(p.n) : def}</b><small>${p ? `${parts} peça${parts === 1 ? '' : 's'}` : 'vazia'}</small>
      <button class="shop-btn" data-preload="${i}" ${p && me.port === 1 ? '' : 'disabled'}>Encaixar</button><button class="shop-btn" data-presave="${i}" ${me.port === 1 ? '' : 'disabled'}>Guardar atual</button></div>`; }).join('')}</div>
    </div>`;

  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((el) => {
    el.onclick = () => send({ type: 'skill', action: 'learn', key: el.dataset.skill as SkillKey });
  });
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-sheet]').forEach((el) => {
    el.onclick = () => send({ type: 'skill', action: 'sheet', sheet: Number(el.dataset.sheet) });
  });
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-preload]').forEach((el) => {
    el.onclick = () => send({ type: 'preset', action: 'load', slot: Number(el.dataset.preload) });
  });
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-presave]').forEach((el) => {
    el.onclick = () => {
      const i = Number(el.dataset.presave), cur = me.mods.pre?.[i]?.n ?? PRESET_NAMES[i]!;
      const name = prompt('Nome da predefinição (guarda o que está encaixado agora):', cur);
      if (name != null) send({ type: 'preset', action: 'save', slot: i, name: name.slice(0, PRESET_NAME_MAX) });
    };
  });
  $('forge').onclick = () => { if (fcost != null && confirm(`Forjar um ponto de habilidade por ${fcost} cristais?`)) send({ type: 'gear', action: 'forge' }); };
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-ext]').forEach((el) => {
    el.onclick = () => { const k = el.dataset.ext as ExtKey; pickedExt = pickedExt === k ? null : k; picked = null; renderProgress(true); };
  });
  $('progressBody').querySelectorAll<HTMLButtonElement>('[data-extslot]').forEach((el) => {
    el.onclick = () => {
      const slot = Number(el.dataset.extslot);
      if (pickedExt) { send({ type: 'gear', action: 'extFit', key: pickedExt, slot }); pickedExt = null; }
      else if (efit[slot]) send({ type: 'gear', action: 'extUnfit', slot });
      renderProgress(true);
    };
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
export function openProgress() { picked = pickedExt = null; renderProgress(true); }
