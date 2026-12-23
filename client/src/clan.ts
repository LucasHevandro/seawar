// Clã no cliente: janela (fundar, membros, cofre, diplomacia, fortes, diário), convite recebido
// e as relações usadas pelo desenho (aliado, inimigo de guerra).
import { esc } from './dom.ts';
import {
  CLAN, CLAN_COLORS, FORTS, FORT_KEYS, FORT, MAPS, RANK_NAME, clanNameError, clanTagError, isOfficer,
  CLAN_XP, CLAN_MAX_LEVEL, PERKS, PERK_KEYS, PERK_MAX, TOWERS, TOWER_KEYS, clanLevel, clanNextXp, bonusText, towerCost,
  MERC, PROPOSAL_NAME, TAX, TOWER, towerFx, towerUpCost, FORT_PERKS, fortDiscount,
  type PerkKey, type TowerKey,
  type ClanListEntry, type ClanRelation, type ClanSnap, type FortKey, type FortOwner,
} from '@seawar/shared';
import { send } from './net.ts';
import { t as tr } from './i18n.ts';
import { state } from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const coin = (n: number) => `<span class="coin"></span> ${fmt(n)}`;
const pearl = (n: number) => `<span class="pearl"></span> ${fmt(n)}`;
const dob = (n: number) => `<span class="obsidian coin-dobrao"></span> ${fmt(n)}`;

export const clanState = {
  clan: null as ClanSnap | null,
  list: [] as ClanListEntry[],
  forts: Object.fromEntries(FORT_KEYS.map((k) => [k, null])) as Record<FortKey, FortOwner | null>,
};

/** Relação do meu clã com o clã `id` (de um capitão ou do dono de um forte). */
export function clanRel(id: number | undefined): ClanRelation | null {
  const c = clanState.clan;
  if (!c || id == null) return null;
  if (id === c.id) return 'mesmo';
  return c.relations.find((r) => r.id === id)?.kind ?? null;
}

type Tab = 'membros' | 'cofre' | 'beneficios' | 'diplomacia' | 'fortes' | 'diario';
let tab: Tab = 'membros';
let colorPick = 0;

export function setClan(c: ClanSnap | null) {
  const had = clanState.clan;
  clanState.clan = c;
  if (!c && had) tab = 'membros';
  renderClan();
}
export function setClanList(list: ClanListEntry[], forts: Record<FortKey, FortOwner | null>) {
  clanState.list = list; clanState.forts = forts;
  renderClan();
}

/** Redesenha a janela (se aberta), guardando o que estava digitado. */
export function renderClan() {
  const body = $('clanBody');
  if (!body || $('win-cla').hidden) return;
  const keep = new Map([...body.querySelectorAll<HTMLInputElement>('input[id]')].map((i) => [i.id, i.value]));
  const focus = document.activeElement instanceof HTMLInputElement && body.contains(document.activeElement) ? document.activeElement : null;
  const sel = focus ? [focus.id, focus.selectionStart, focus.selectionEnd] as const : null;
  const c = clanState.clan;
  body.innerHTML = c ? clanHtml(c) : foundHtml();
  for (const [id, v] of keep) { const i = document.getElementById(id) as HTMLInputElement | null; if (i) i.value = v; }
  if (sel) { // continua digitando de onde parou
    const i = document.getElementById(sel[0]) as HTMLInputElement | null;
    if (i) { i.focus(); try { i.setSelectionRange(sel[1], sel[2]); } catch { /* campo numérico */ } }
  }
}
let lastMoney = '';
/** A cada snapshot: só redesenha se mudou o que a janela mostra do capitão. */
export function updateClanWindow() {
  const me = state.me;
  const k = me ? `${me.gold}:${me.pearls}:${me.lvl}` : '';
  if (k === lastMoney) return;
  lastMoney = k;
  renderClan();
}

// ---------- sem clã ----------
function foundHtml() {
  const me = state.me, lvlOk = (me?.lvl ?? 0) >= CLAN.foundLevel, goldOk = (me?.gold ?? 0) >= CLAN.foundGold;
  return `
    <p class="shop-note">Clãs dividem um cofre, um chat (aba Clã, ou <b>/c texto</b>), fazem alianças e guerras e disputam os fortes dos mares.</p>
    <h4>Fundar um clã</h4>
    <div class="cl-form">
      <input id="clName" maxlength="20" placeholder="Nome do clã (3 a 20)">
      <input id="clTag" maxlength="4" placeholder="Sigla" class="cl-tag-in">
    </div>
    <div class="cl-colors">${CLAN_COLORS.map((col, i) => `<button class="cl-color${i === colorPick ? ' on' : ''}" data-color="${i}" style="background:${col} !important" title="Cor da bandeira"></button>`).join('')}</div>
    <div class="cl-found"><button class="shop-btn" id="clFound" ${lvlOk && goldOk ? '' : 'disabled'}>Fundar<span>${coin(CLAN.foundGold)}</span></button>
      <small>${lvlOk ? '' : `Exige nível ${CLAN.foundLevel}. `}${goldOk ? '' : `Custa ${fmt(CLAN.foundGold)} de ouro.`}${lvlOk && goldOk ? 'Você será o líder.' : ''}</small></div>
    <p class="shop-note">Para entrar num clã existente, peça um convite a um líder ou oficial.</p>
    ${listHtml()}`;
}

function listHtml() {
  const rows = clanState.list.map((e) => `<tr><td><span class="flag sm" style="background:${esc(e.color)}"></span> <b>[${esc(e.tag)}]</b> ${esc(e.name)}</td>
    <td>${e.lvl}</td><td>${e.members}</td><td>${e.forts ? `🏰 ${e.forts}` : ''}</td></tr>`).join('');
  return `<h4>Clãs dos mares</h4>${rows ? `<table><tr><th>Clã</th><th>Nível</th><th>Capitães</th><th>Fortes</th></tr>${rows}</table>` : '<p class="shop-note">Nenhum clã fundado ainda.</p>'}`;
}

// ---------- com clã ----------
function clanHtml(c: ClanSnap) {
  const off = isOfficer(c.rank);
  const tabs: [Tab, string][] = [['membros', 'Membros'], ['cofre', 'Cofre'], ['beneficios', 'Benefícios'], ['diplomacia', 'Diplomacia'], ['fortes', 'Fortes'], ['diario', 'Diário']];
  const lvl = clanLevel(c.xp), next = clanNextXp(c.xp), base = CLAN_XP.levels[lvl - 1]!;
  const pct = next == null ? 100 : Math.round(((c.xp - base) / (next - base)) * 100);
  const pending = c.proposals.length;
  return `
    <div class="cl-head"><span class="flag" style="background:${esc(c.color)}"></span><div><b>[${esc(c.tag)}] ${esc(c.name)}</b><br>
      <small>Você é ${RANK_NAME[c.rank]} · ${c.members.length}/${CLAN.maxMembers} capitães · ${c.members.filter((m) => m.online).length} no mar</small></div>
      <div class="cl-lvl" title="${next == null ? 'Nível máximo' : `${fmt(c.xp)} / ${fmt(next)} XP do clã`}"><b>Nível ${lvl}</b><div class="cl-xp"><i style="width:${pct}%"></i></div></div></div>
    ${c.motd || off ? `<div class="cl-motd">${off ? `<input id="clMotd" maxlength="${CLAN.motdMax}" placeholder="Recado do dia para o clã" value="${esc(c.motd)}"><button class="shop-btn" data-cl="motd">Salvar</button>` : `📜 ${esc(c.motd)}`}</div>` : ''}
    <div class="cl-tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${n}${k === 'diplomacia' && pending ? ` <b class="cl-dot">${pending}</b>` : ''}</button>`).join('')}</div>
    <div class="cl-body">${tab === 'membros' ? membersHtml(c) : tab === 'cofre' ? bankHtml(c) : tab === 'beneficios' ? perksHtml(c) : tab === 'diplomacia' ? diploHtml(c) : tab === 'fortes' ? fortsHtml(c) : logHtml(c)}</div>`;
}

function membersHtml(c: ClanSnap) {
  const off = isOfficer(c.rank), lead = c.rank === 'lider';
  const rows = c.members.map((m) => {
    const me = m.name === state.myName;
    const btn: string[] = [];
    if (!me && lead && m.rank === 'membro') btn.push(`<button data-cl="promote" data-id="${m.id}" title="Fazer oficial">▲</button>`);
    if (!me && lead && m.rank === 'oficial') btn.push(`<button data-cl="demote" data-id="${m.id}" title="Voltar a marujo">▼</button>`);
    if (!me && lead) btn.push(`<button data-cl="lead" data-id="${m.id}" title="Passar a liderança">★</button>`);
    if (!me && off && (lead || m.rank === 'membro')) btn.push(`<button data-cl="kick" data-id="${m.id}" title="Expulsar">✕</button>`);
    return `<tr class="${m.online ? '' : 'off'}"><td>${m.online ? '🟢' : '⚫'} ${esc(m.name)}${m.lvl ? ` <small>Nv ${m.lvl}</small>` : ''}</td><td>${RANK_NAME[m.rank]}</td><td class="cl-contrib" title="Depósitos e imposto que este capitão já deu ao cofre">${coin(m.cg ?? 0)}${m.cp ? ` ${pearl(m.cp)}` : ''}</td><td class="cl-acts">${btn.join('')}</td></tr>`;
  }).join('');
  return `
    ${off ? `<div class="cl-form"><input id="clInvite" maxlength="16" placeholder="Nome do capitão (online)"><button class="shop-btn" data-cl="invite">Convidar</button></div>` : ''}
    <table><tr><th>Capitão</th><th>Cargo</th><th>Contribuição</th><th></th></tr>${rows}</table>
    <div class="cl-bottom">${c.rank === 'lider' ? `<button class="shop-btn danger" data-cl="disband">Dissolver o clã</button>` : ''}
      ${c.rank !== 'lider' || c.members.length === 1 ? `<button class="shop-btn danger" data-cl="leave">Sair do clã</button>` : ''}</div>`;
}

function bankHtml(c: ClanSnap) {
  const me = state.me, off = isOfficer(c.rank);
  return `
    <div class="cl-bank"><span>${coin(c.gold)}</span><span>${pearl(c.pearls)}</span><span>${dob(c.dobrao)}</span></div>
    <p class="shop-note">Todos podem depositar ouro e pérolas. Só líder e oficiais sacam. Os fortes do clã pagam o cofre a cada ${FORT.incomeEvery / 3600} h, e o pedágio entra na hora. Os dobrões vêm só dos fortes.</p>
    <div class="cl-form"><input id="clGold" type="number" min="0" placeholder="Ouro"><input id="clPearls" type="number" min="0" placeholder="Pérolas">${off ? '<input id="clDob" type="number" min="0" placeholder="Dobrões (saque)">' : ''}</div>
    <div class="cl-form"><button class="shop-btn" data-cl="deposit">Depositar</button>${off ? '<button class="shop-btn" data-cl="withdraw">Sacar</button>' : ''}
      <small>Você tem ${coin(me?.gold ?? 0)} · ${pearl(me?.pearls ?? 0)}</small></div>
    <h4>Imposto</h4>
    <p class="shop-note">${c.tax}% do ouro de caça de cada membro vai direto ao cofre. O teto é ${TAX.base}% mais 1 por forte do clã (agora ${c.taxMax}%, até ${TAX.max}%).</p>
    ${c.rank === 'lider' ? `<div class="cl-form"><input id="clTax" type="number" min="0" max="${c.taxMax}" value="${c.tax}"><button class="shop-btn" data-cl="tax">Definir imposto</button></div>` : ''}
    <h4>Frota mercenária</h4>
    <div class="shop-row"><div class="shop-ico"><span class="shop-emoji">⚓</span></div>
      <div class="shop-info"><b>${MERC.ships} navios mercenários</b><small>Escoltam quem contratou por ${MERC.minutes} min e atiram no alvo dele (criaturas, piratas, fortes e capitães que ele pode atacar). Não afundam. Clã nível ${MERC.clanLevel}; um contrato a cada ${MERC.cooldown} min.</small>
        ${c.mercAt ? `<small class="have">Disponível de novo em ${Math.ceil((c.mercAt - Date.now()) / 60000)} min</small>` : ''}</div>
      <div class="shop-buy"><button class="shop-btn" data-cl="mercs" ${off && !c.mercAt && clanLevel(c.xp) >= MERC.clanLevel && c.gold >= MERC.gold && c.pearls >= MERC.pearls ? '' : 'disabled'}>Contratar<span>${coin(MERC.gold)} ${pearl(MERC.pearls)}</span></button>
        ${clanLevel(c.xp) < MERC.clanLevel ? `<small class="cl-need">clã nível ${MERC.clanLevel}</small>` : ''}</div></div>
    <h4>Movimento</h4>${logHtml(c, /depositou|sacou|rendeu|Pedágio|imposto|mercen/)}`;
}

function diploHtml(c: ClanSnap) {
  const off = isOfficer(c.rank);
  const props = c.proposals.map((p) => `<div class="cl-prop">[${esc(p.tag)}] ${esc(p.name)} propõe <b>${PROPOSAL_NAME[p.kind]}</b>.
    ${off ? `<button class="shop-btn" data-cl="answer" data-id="${p.from}" data-ok="1">Aceitar</button><button class="shop-btn" data-cl="answer" data-id="${p.from}" data-ok="0">Recusar</button>` : ''}</div>`).join('');
  const rels = c.relations.map((r) => `<tr><td><b>[${esc(r.tag)}]</b> ${esc(r.name)}</td><td class="${r.kind === 'guerra' ? 'cl-war' : r.kind === 'pacto' ? 'cl-pact' : 'cl-ally'}">${r.kind === 'guerra' ? '⚔ Guerra' : r.kind === 'pacto' ? '📜 Pacto' : '🤝 Aliança'}</td>
    <td>${off ? r.kind === 'guerra' ? `<button class="shop-btn" data-cl="peace" data-tag="${esc(r.tag)}">Propor paz</button>` : `<button class="shop-btn" data-cl="${r.kind === 'pacto' ? 'unpact' : 'unally'}" data-tag="${esc(r.tag)}">Romper</button>` : ''}</td></tr>`).join('');
  return `
    ${props ? `<h4>Propostas recebidas</h4>${props}` : ''}
    <h4>Relações</h4>${rels ? `<table>${rels}</table>` : '<p class="shop-note">Nenhuma aliança, pacto nem guerra.</p>'}
    <p class="shop-note">Aliados não se atacam e são protegidos pelos fortes uns dos outros. No Mar do Farol ninguém se enfrenta, nem em guerra; nos outros mares o combate é livre, e o forte inimigo atira em vocês. Num <b>pacto de não agressão</b> os clãs não se atacam (navios nem fortes), mas não dividem nada. Até ${CLAN.maxAllies} aliados e ${CLAN.maxPacts} pactos.</p>
    ${off ? `<div class="cl-form"><input id="clDiplo" maxlength="4" placeholder="Sigla" class="cl-tag-in">
      <button class="shop-btn" data-cl="ally">Propor aliança</button><button class="shop-btn" data-cl="pact">Propor pacto</button><button class="shop-btn danger" data-cl="war">Declarar guerra</button></div>` : ''}
    ${listHtml()}`;
}

function perksHtml(c: ClanSnap) {
  const off = isOfficer(c.rank), lvl = clanLevel(c.xp);
  const rows = PERK_KEYS.map((k: PerkKey) => {
    const d = PERKS[k], cur = c.perks[k] ?? 0, max = cur >= PERK_MAX;
    const need = max ? 0 : d.level[cur]!, cost = max ? null : d.cost[cur]!;
    const can = !max && off && lvl >= need && c.gold >= cost!.gold && c.pearls >= cost!.pearls;
    const why = max ? 'Grau máximo' : !off ? 'Só líder e oficiais compram' : lvl < need ? `Pede clã nível ${need}` : !can ? 'O cofre não tem o bastante' : '';
    return `<div class="shop-row"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name}</b><small>${d.desc} ${cur ? `Agora: ${bonusText(d.stat, d.per * cur)}.` : ''} Cada grau: ${bonusText(d.stat, d.per)}.</small>
        <div class="pips">${Array.from({ length: PERK_MAX }, (_, i) => `<i class="${i < cur ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="shop-buy"><button class="shop-btn" data-cl="perk" data-perk="${k}" ${can ? '' : 'disabled'} title="${why}">${max ? 'Completo' : `Grau ${cur + 1}<span>${coin(cost!.gold)} ${pearl(cost!.pearls)}</span>`}</button>
        ${!max && lvl < need ? `<small class="cl-need">clã nível ${need}</small>` : ''}</div></div>`;
  }).join('');
  return `<p class="shop-note">O clã ganha ${Math.round(CLAN_XP.share * 100)}% da experiência que cada membro ganha e sobe até o nível ${CLAN_MAX_LEVEL}. Os benefícios são comprados com o cofre e valem para todos os membros, em qualquer mar.</p>
    <div class="cl-bank"><span>${coin(c.gold)}</span><span>${pearl(c.pearls)}</span></div>${rows}`;
}

function fortsHtml(c: ClanSnap) {
  const off = isOfficer(c.rank);
  const rows = FORT_KEYS.map((k) => {
    const f = FORTS[k], o = clanState.forts[k], rel = o ? clanRel(o.clan) : null;
    const left = o && o.shield > Date.now() ? Math.ceil((o.shield - Date.now()) / 60000) : 0;
    const tw = o?.tower ? TOWERS[o.tower] : null, cost = towerCost(k);
    const build = rel === 'mesmo' && off ? `<div class="cl-towers">${TOWER_KEYS.map((t: TowerKey) => {
      const on = o?.tower === t, can = !on && c.gold >= cost.gold && c.pearls >= cost.pearls;
      return `<button class="shop-btn${on ? ' on' : ''}" data-cl="tower" data-fort="${k}" data-tower="${t}" ${can ? '' : 'disabled'} title="${esc(TOWERS[t].desc)}">${TOWERS[t].icon} ${TOWERS[t].name}${on ? '' : `<span>${coin(cost.gold)} ${pearl(cost.pearls)}</span>`}</button>`;
    }).join('')}${o?.tower ? (() => { const up = towerUpCost(k, o.lvl ?? 1); return up ? `<button class="shop-btn" data-cl="towerUp" data-fort="${k}" ${c.gold >= up.gold && c.pearls >= up.pearls ? '' : 'disabled'}>⬆ Nível ${(o.lvl ?? 1) + 1}<span>${coin(up.gold)} ${pearl(up.pearls)}</span></button>` : '<small class="have">Torre no nível máximo</small>'; })() : ''}</div>` : '';
    return `<div class="cl-fort${rel === 'mesmo' ? ' mine' : ''}"><b>🏰 ${f.name}</b> <small>${MAPS[f.sea].name}</small>${tw ? ` <span class="cl-tw" title="${esc(tw.desc)}">${tw.icon} ${tw.name} · nv ${o?.lvl ?? 1}</span>` : ''}<br>
      ${o ? `Dono: <span class="flag sm" style="background:${esc(o.color)}"></span> <b>[${esc(o.tag)}]</b> ${esc(o.name)}${left ? ` · trégua ${left} min` : ''}` : '<i>Sem dono</i>'}<br>
      <small>Rende ${coin(f.income.gold)} ${pearl(f.income.pearls)}${f.income.dobrao ? ` ${dob(f.income.dobrao)}` : ''} por hora ao cofre do dono${o?.tower === 'neutra' ? ` (+${Math.round(towerFx('neutra', o.lvl ?? 1).income * 100)}% com a Feitoria)` : ''}.</small>${build}</div>`;
  }).join('');
  const mine = FORT_KEYS.filter((k) => clanState.forts[k]?.clan === c.id);
  const upAll = off && mine.some((k) => clanState.forts[k]?.tower && towerUpCost(k, clanState.forts[k]!.lvl ?? 1));
  return `<p class="shop-note cl-perks">⚔ No mar de um forte do clã, todos os membros têm <b>+${Math.round(FORT_PERKS.sea * 100)}% de casco e de dano</b>, e o cofre recebe pedágio: ${Math.round(FORT_PERKS.toll * 100)}% do ouro e dos dobrões de toda a caça desse mar, dividido entre os fortes dele. O pedágio não sai de quem caçou.</p>
  <p class="shop-note cl-perks">🏰 Cada forte do clã dá a todos os membros ${Math.round(FORT_PERKS.pricePerFort * 100)}% de desconto na loja (até ${Math.round(FORT_PERKS.priceMax * 100)}%) e +1 ponto no teto do imposto. No mar de um forte do clã, os brilhos rendem ${Math.round(FORT_PERKS.glintGold * 100)}% mais ouro (às vezes em dobro) e ${Math.round(FORT_PERKS.ammoSave * 100)}% das balas especiais saem de graça.${mine.length ? ` Agora: ${mine.length} forte${mine.length === 1 ? '' : 's'}, ${Math.round(fortDiscount(mine.length) * 100)}% de desconto.` : ''}</p>
    ${upAll ? '<p class="shop-note"><button class="shop-btn" data-cl="towerUpAll">⬆ Melhorar todas as torres</button> sobe um nível em cada torre, das mais baratas às mais caras, enquanto o cofre pagar.</p>' : ''}
    <p class="shop-note">Ataque o forte com capitães do seu clã: o clã que mais causar dano quando o casco cair vira dono. Depois de trocar de dono, o forte fica ${FORT.shield / 60} min em trégua.
    O clã dono pode construir uma torre (com o cofre): canhões, muralha ou feitoria. Trocar custa de novo e volta ao nível 1. Cada nível (até ${TOWER.maxLevel}) soma metade do efeito. A torre cai se o forte for tomado.</p>${rows}`;
}

function logHtml(c: ClanSnap, only?: RegExp) {
  const lines = c.log.filter((l) => !only || only.test(l.text));
  if (!lines.length) return '<p class="shop-note">Nada por aqui ainda.</p>';
  return `<div class="cl-log">${lines.map((l) => `<div><small>${new Date(l.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small> ${esc(l.text)}</div>`).join('')}</div>`;
}

// ---------- convite ----------
let inviteTimer = 0;
export function showClanInvite(clan: string, tag: string, from: string) {
  $('clText').innerHTML = `<b>${esc(from)}</b> convida você para o clã <b>[${esc(tag)}] ${esc(clan)}</b>.`;
  $('clanInvite').hidden = false;
  clearTimeout(inviteTimer);
  inviteTimer = window.setTimeout(() => { $('clanInvite').hidden = true; }, CLAN.inviteTtl * 1000);
}

/** Botão "Convidar ao clã" no quadro do alvo. */
export function updateClanInviteButton(target: { k: number; n: string; ci?: number } | undefined) {
  const c = clanState.clan;
  $('tClan').hidden = !(c && isOfficer(c.rank) && target && target.k === 0 && target.ci == null && target.n !== state.myName);
  $('tReport').hidden = !(target && target.k === 0 && target.n !== state.myName);
}

const val = (id: string) => ($(id) as HTMLInputElement | null)?.value ?? '';

export function initClan() {
  $('clanBody').addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const t = el.closest<HTMLButtonElement>('.cl-tabs button');
    if (t) { tab = t.dataset.tab as Tab; renderClan(); return; }
    const col = el.closest<HTMLButtonElement>('[data-color]');
    if (col) { colorPick = Number(col.dataset.color); renderClan(); return; }
    if (el.closest('#clFound')) {
      const name = val('clName').replace(/\s+/g, ' ').trim(), tag = val('clTag').trim().toUpperCase();
      const why = clanNameError(name) ?? clanTagError(tag);
      if (why) { alert(why); return; }
      send({ type: 'clan', action: 'create', name, tag, color: colorPick });
      return;
    }
    const b = el.closest<HTMLButtonElement>('[data-cl]');
    if (!b) return;
    const a = b.dataset.cl!, id = Number(b.dataset.id);
    switch (a) {
      case 'invite': { const n = val('clInvite').trim(); if (n) { send({ type: 'clan', action: 'invite', name: n }); ($('clInvite') as HTMLInputElement).value = ''; } break; }
      case 'promote': case 'demote': send({ type: 'clan', action: a, member: id }); break;
      case 'lead': if (confirm('Passar a liderança do clã? Você vira oficial.')) send({ type: 'clan', action: 'lead', member: id }); break;
      case 'kick': if (confirm('Expulsar este capitão do clã?')) send({ type: 'clan', action: 'kick', member: id }); break;
      case 'leave': if (confirm('Sair do clã?')) send({ type: 'clan', action: 'leave' }); break;
      case 'disband': if (confirm('Dissolver o clã? O cofre se perde e os fortes ficam sem dono.')) send({ type: 'clan', action: 'disband' }); break;
      case 'motd': send({ type: 'clan', action: 'motd', text: val('clMotd') }); break;
      case 'deposit': case 'withdraw':
        send({ type: 'clan', action: a, gold: Number(val('clGold')) || 0, pearls: Number(val('clPearls')) || 0, ...(a === 'withdraw' ? { dobrao: Number(val('clDob')) || 0 } : {}) });
        if ($('clDob')) ($('clDob') as HTMLInputElement).value = '';
        ($('clGold') as HTMLInputElement).value = ''; ($('clPearls') as HTMLInputElement).value = '';
        break;
      case 'ally': case 'war': case 'pact': {
        const tag = val('clDiplo').trim().toUpperCase();
        if (!tag) return;
        if (a === 'war' && !confirm(`Declarar guerra a [${tag}]? Os capitães dos dois clãs passam a se enfrentar em qualquer mar.`)) return;
        send({ type: 'clan', action: a, tag });
        break;
      }
      case 'peace': case 'unally': case 'unpact': send({ type: 'clan', action: a, tag: b.dataset.tag! }); break;
      case 'tax': send({ type: 'clan', action: 'tax', rate: Math.floor(Number(val('clTax')) || 0) }); break;
      case 'mercs': if (confirm(`Contratar a frota mercenária? Sai ${fmt(MERC.gold)} de ouro e ${MERC.pearls} pérolas do cofre e os navios zarpam ao seu lado agora.`)) send({ type: 'clan', action: 'mercs' }); break;
      case 'towerUpAll':
        if (confirm('Subir um nível em todas as torres que o cofre puder pagar?')) send({ type: 'clan', action: 'towerUpAll' });
        break;
      case 'towerUp': {
        const k = b.dataset.fort as FortKey, o = clanState.forts[k], cost = o?.tower ? towerUpCost(k, o.lvl ?? 1) : null;
        if (cost && confirm(`Subir a torre do ${FORTS[k].name} para o nível ${(o!.lvl ?? 1) + 1}? Sai ${fmt(cost.gold)} de ouro e ${cost.pearls} pérolas do cofre.`)) send({ type: 'clan', action: 'towerUp', fort: k });
        break;
      }
      case 'answer': send({ type: 'clan', action: 'answer', clan: id, accept: b.dataset.ok === '1' }); break;
      case 'perk': send({ type: 'clan', action: 'perk', perk: b.dataset.perk as PerkKey }); break;
      case 'tower': {
        const k = b.dataset.fort as FortKey, t = b.dataset.tower as TowerKey;
        if (confirm(`Construir ${TOWERS[t].name} no ${FORTS[k].name}? Sai do cofre do clã${clanState.forts[k]?.tower ? ' e substitui a torre atual' : ''}.`)) send({ type: 'clan', action: 'tower', fort: k, tower: t });
        break;
      }
    }
  });
  $('tReport').addEventListener('click', () => {
    const s = state.me?.target != null ? state.ships.get(state.me.target) : undefined;
    if (!s || s.info.k !== 0) return;
    const why = prompt(`${tr('Denunciar')} ${s.info.n}: ${tr('o que aconteceu?')}`)?.trim();
    if (why) send({ type: 'chat', text: `/denunciar ${s.info.n} ${why}` });
  });
  $('tClan').addEventListener('click', () => {
    const t = state.me?.target != null ? state.ships.get(state.me.target)?.info : undefined;
    if (t) send({ type: 'clan', action: 'invite', name: t.n });
  });
  const answer = (accept: boolean) => { $('clanInvite').hidden = true; send({ type: 'clan', action: accept ? 'accept' : 'decline' }); };
  $('ciYes').addEventListener('click', () => answer(true));
  $('ciNo').addEventListener('click', () => answer(false));
}
