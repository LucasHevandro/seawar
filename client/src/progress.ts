// Janela Talentos: 15 talentos de 20 pontos, comprados com ouro, pérolas e dobrões. Uma aba por ramo:
// a lista do ramo no meio e, à direita, o que o talento escolhido faz e quanto custa subir.
// Só redesenha quando algo muda, para os cliques não se perderem entre um snapshot e outro.
import { BRANCHES, SKILLS, SKILL_KEYS, SKILL_MAX, branchPoints, skillCost, skillText, spentPoints, type BranchKey, type SkillKey } from '@seawar/shared';
import { canPay, lackText, payOk, priceHtml, walletHtml } from './carteira.ts';
import { cena } from './cenas.ts';
import { t } from './i18n.ts';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pearl = (n: number) => `<span class="pearl"></span> ${n.toLocaleString('pt-BR')}`;
const ICON: Record<SkillKey, string> = { bateria: '💥', recarga: '⏱', mira: '🎯', critico: '✨', alcance: '🔭', encaixes: '⛓', madeira: '🧱', costado: '🛡', leme: '🧭', carpintaria: '🔨', vento: '💨', monstros: '🔱', faro: '💰', lendas: '👑', estaleiro: '🤝' };
/** Aba da janela → ramo. */
const TAB: Record<string, BranchKey> = { progresso: 'artilharia', manobra: 'casco', corsario: 'corsario' };
const picked: Partial<Record<BranchKey, SkillKey>> = {};

/** Próximo ponto que muda alguma coisa: os talentos de slots só contam os inteiros. */
const nextGain = (k: SkillKey, r: number) => { let n = r + 1; while (n < SKILL_MAX && skillText(k, n) === skillText(k, r)) n++; return n; };

let lastKey = '';
export function renderProgress(force = false) {
  const me = state.me, win = $('win-progresso');
  if (!me || win.hidden) return;
  const tab = win.dataset.tab ?? 'progresso', key = JSON.stringify([tab, me.sk, me.gold, me.pearls, me.co.dobrao, me.co.sucata]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const br = TAB[tab] ?? 'artilharia', ranks = me.sk.ranks, list = SKILL_KEYS.filter((k) => SKILLS[k].branch === br), k = picked[br] ??= list[0]!, r = ranks[k] ?? 0, full = r >= SKILL_MAX, up = nextGain(k, r);
  const pips = (n: number) => `<span class="tl-pips">${Array.from({ length: SKILL_MAX }, (_, i) => `<i class="${i < n ? 'on' : ''}${i === 4 || i === 13 ? ' cut' : ''}"></i>`).join('')}</span>`;
  const buy = (n: number) => { const p = skillCost(r, n), lack = lackText(p); return `<button class="shop-btn nv-btn go" data-skill="${k}" data-n="${n}" ${canPay(p) ? '' : 'disabled'} title="${lack || `${SKILLS[k].name} ${r + n}/${SKILL_MAX}`}"><b>+${n}</b><span>${priceHtml(p)}</span></button>`; };
  const gain = (title: string, text: string, cls = '') => `<div class="tl-gain ${cls}"><small>${title}</small><b>${text}</b></div>`;
  $('progressBody').innerHTML = `<div class="nv"><aside class="nv-pre">${cena('leme')}</aside><div class="nv-main">
    <div class="nv-strip tv-strip"><span title="Pontos neste ramo">⭐ <b>${branchPoints(ranks, br)}/${list.length * SKILL_MAX}</b></span><span title="Pontos comprados em todos os ramos">🎖 <b>${spentPoints(ranks)}/${SKILL_KEYS.length * SKILL_MAX}</b></span><span class="tl-wallet">${walletHtml()}</span></div>
    <div class="nv-cols tl-two"><section><h4>${BRANCHES[br].name}</h4><p class="nv-note">${BRANCHES[br].desc}</p><div class="ms-rows">${list.map((s) => { const n = ranks[s] ?? 0; return `<button class="ms-row tl-row${s === k ? ' on' : ''}${n >= SKILL_MAX ? ' full' : ''}" data-tpick="${s}"><span class="ms-ico">${ICON[s]}</span><span class="ms-txt"><b>${SKILLS[s].name}</b>${pips(n)}</span><i>${n}/${SKILL_MAX}</i></button>`; }).join('')}</div></section>
      <section><h4>Valores</h4><div class="tl-big">${ICON[k]}</div><h3 class="tv-name">${SKILLS[k].name}</h3>${pips(r)}
        <div class="ms-scroll">${gain('Agora', r ? skillText(k, r) : 'nenhum ponto')}${full ? gain('Completo', 'Nada mais a comprar', 'next') : gain(up > r + 1 ? `No ponto ${up}` : 'Próximo ponto', skillText(k, up), 'next') + (up < SKILL_MAX ? gain(`No ponto ${SKILL_MAX}`, skillText(k, SKILL_MAX), 'last') : '')}
        <p class="nv-note">Os pontos 1 a 5 custam ouro, do 6 ao 14 pérolas e do 15 ao 20 dobrões. Um talento não disputa pontos com os outros.</p></div>
        ${full ? '' : `<div class="tl-buys">${[...new Set([1, Math.min(5, SKILL_MAX - r)])].map(buy).join('')}</div>`}</section></div></div></div>`;
}

export function initProgress() {
  $('progressBody').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    if (b.dataset.tpick) { const k = b.dataset.tpick as SkillKey; picked[SKILLS[k].branch] = k; renderProgress(true); }
    else if (b.dataset.skill) {
      const k = b.dataset.skill as SkillKey, n = Number(b.dataset.n);
      if (payOk(skillCost(state.me!.sk.ranks[k] ?? 0, n), t(SKILLS[k].name))) send({ type: 'skill', key: k, n });
    }
  });
}
/** Ao abrir a janela. */
export function openProgress() { renderProgress(true); }
