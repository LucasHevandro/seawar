// Grupo de caça no cliente: painel dos companheiros, convite recebido e botão de convidar no alvo.
import { PARTY } from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** `id` é um companheiro de grupo (e não eu)? */
export const isMate = (id: number) => id !== state.myId && !!state.me?.pt?.some((m) => m.id === id);

let lastHtml = '';
/** Painel do grupo, abaixo do painel do capitão. */
export function renderParty() {
  const pt = state.me?.pt, el = $('party');
  if (!pt) { el.hidden = true; lastHtml = ''; return; }
  const iLead = pt.some((m) => m.lead && m.id === state.myId);
  const html = `<div class="pt-head"><span>⚓ Grupo de caça <small>${pt.length}/${PARTY.max}</small></span><button data-pt="leave" title="Sair do grupo">Sair</button></div>${
    pt.map((m) => {
      const pct = Math.max(0, Math.min(100, (m.hp / m.mhp) * 100));
      const me = m.id === state.myId;
      return `<div class="pt-row${m.d ? ' dead' : ''}${me ? ' me' : ''}">
        <span class="flag sm" style="background:${esc(m.c)}"></span>
        <span class="pt-name">${m.lead ? '<b title="Líder">★</b> ' : ''}${esc(m.n)}</span>
        <span class="pt-lv">${m.o ? '<span title="Em outro mar">🌫️</span> ' : ''}Nv ${m.lv}</span>
        ${iLead && !me ? `<button data-pt="kick" data-id="${m.id}" title="Tirar do grupo">✕</button>` : ''}
        <div class="pt-bar"><div style="width:${m.d ? 0 : pct}%"></div></div>
      </div>`;
    }).join('')}`;
  el.hidden = false;
  if (html === lastHtml) return;
  lastHtml = html;
  el.innerHTML = html;
}

/** Botão "Convidar para o grupo" no quadro do alvo, quando o alvo é um capitão de fora do grupo. */
export function updateInviteButton(targetId: number | null, isCaptain: boolean) {
  const pt = state.me?.pt;
  const canInvite = isCaptain && targetId != null && targetId !== state.myId && !isMate(targetId)
    && (!pt || (pt.length < PARTY.max && pt.some((m) => m.lead && m.id === state.myId)));
  $('tInvite').hidden = !canInvite;
}

let inviteTimer = 0;
/** Convite recebido: caixa com Aceitar/Recusar que some quando o convite vence. */
export function showInvite(from: number, name: string) {
  const box = $('partyInvite');
  box.dataset.from = String(from);
  $('piText').innerHTML = `<b>${esc(name)}</b> convida você para um grupo de caça.`;
  box.hidden = false;
  clearTimeout(inviteTimer);
  inviteTimer = window.setTimeout(() => { box.hidden = true; }, PARTY.inviteTtl * 1000);
}

export function initParty() {
  $('party').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pt]');
    if (!b) return;
    if (b.dataset.pt === 'leave') send({ type: 'party', action: 'leave' });
    else if (b.dataset.pt === 'kick') send({ type: 'party', action: 'kick', id: Number(b.dataset.id) });
  });
  $('tInvite').addEventListener('click', () => {
    const t = state.me?.target;
    if (t != null) send({ type: 'party', action: 'invite', id: t });
  });
  const answer = (accept: boolean) => {
    const box = $('partyInvite');
    box.hidden = true;
    send({ type: 'party', action: accept ? 'accept' : 'decline', from: Number(box.dataset.from) });
  };
  $('piYes').addEventListener('click', () => answer(true));
  $('piNo').addEventListener('click', () => answer(false));
}
