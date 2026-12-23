// Clã no cliente: janela (fundar, membros, cofre, diplomacia, ilhas, diário), convite recebido
// e as relações usadas pelo desenho (aliado, inimigo de guerra).
import { esc } from './dom.ts';
import {
  CLAN, CLAN_COLORS, FORTS, FORT_KEYS, FORT, MAPS, RANK_NAME, clanNameError, clanTagError, isOfficer,
  CLAN_XP, CLAN_MAX_LEVEL, PERKS, PERK_KEYS, PERK_MAX, TOWERS, TOWER_KEYS, clanLevel, clanNextXp, bonusText, towerCost,
  MERC, MONSTERS, PROPOSAL_NAME, TAX, towerUpCost, FORT_PERKS, garrison, slotAt,
  type PerkKey, type TowerKey,
  type ClanListEntry, type ClanRelation, type ClanSnap, type FortKey, type FortOwner,
} from '@seawar/shared';
import { send } from './net.ts';
import { t as tr } from './i18n.ts';
import { proj, state } from './state.ts';
import { Sprites } from './sprites.ts';
import { FORT_STONE, KEEP_ART, fortArt, seaFort } from './ilhas.ts';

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

/** Relação do meu clã com o clã `id` (de um capitão ou do dono de uma ilha). */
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
    <p class="shop-note">Clãs dividem um cofre, um chat (aba Clã, ou <b>/c texto</b>), fazem alianças e guerras e disputam as ilhas dos mares.</p>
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
  return `<h4>Clãs dos mares</h4>${rows ? `<table><tr><th>Clã</th><th>Nível</th><th>Capitães</th><th>Ilhas</th></tr>${rows}</table>` : '<p class="shop-note">Nenhum clã fundado ainda.</p>'}`;
}

// ---------- com clã ----------
function clanHtml(c: ClanSnap) {
  const off = isOfficer(c.rank);
  const tabs: [Tab, string][] = [['membros', 'Membros'], ['cofre', 'Cofre'], ['beneficios', 'Benefícios'], ['diplomacia', 'Diplomacia'], ['fortes', 'Ilhas'], ['diario', 'Diário']];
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
    <p class="shop-note">Todos podem depositar ouro e pérolas. Só líder e oficiais sacam. As ilhas do clã pagam o cofre a cada ${FORT.incomeEvery / 3600} h, e o pedágio entra na hora. Os dobrões vêm só das ilhas.</p>
    <div class="cl-form"><input id="clGold" type="number" min="0" placeholder="Ouro"><input id="clPearls" type="number" min="0" placeholder="Pérolas">${off ? '<input id="clDob" type="number" min="0" placeholder="Dobrões (saque)">' : ''}</div>
    <div class="cl-form"><button class="shop-btn" data-cl="deposit">Depositar</button>${off ? '<button class="shop-btn" data-cl="withdraw">Sacar</button>' : ''}
      <small>Você tem ${coin(me?.gold ?? 0)} · ${pearl(me?.pearls ?? 0)}</small></div>
    <h4>Imposto</h4>
    <p class="shop-note">${c.tax}% do ouro de caça de cada membro vai direto ao cofre. O teto é ${TAX.base}% mais 1 por ilha do clã (agora ${c.taxMax}%, até ${TAX.max}%).</p>
    ${c.rank === 'lider' ? `<div class="cl-form"><input id="clTax" type="number" min="0" max="${c.taxMax}" value="${c.tax}"><button class="shop-btn" data-cl="tax">Definir imposto</button></div>` : ''}
    <h4>Frota mercenária</h4>
    <div class="shop-row"><div class="shop-ico"><span class="shop-emoji">⚓</span></div>
      <div class="shop-info"><b>${MERC.ships} navios mercenários</b><small>Escoltam quem contratou por ${MERC.minutes} min e atiram no alvo dele (criaturas, piratas, torres e capitães que ele pode atacar). Não afundam. Clã nível ${MERC.clanLevel}; um contrato a cada ${MERC.cooldown} min.</small>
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
    <p class="shop-note">Aliados não se atacam e passam em paz pelas ilhas uns dos outros. No Mar do Farol ninguém se enfrenta, nem em guerra; nos outros mares o combate é livre, e as torres de uma ilha atiram em quem não é do clã dono, aliado ou de pacto. Num <b>pacto de não agressão</b> os clãs não se atacam (navios nem ilhas), mas não dividem nada. Até ${CLAN.maxAllies} aliados e ${CLAN.maxPacts} pactos.</p>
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

// ---------- ilhas de clã ----------
let isle: FortKey | null = null, slotPick = 0;
const price = (c: { gold: number; pearls: number }) => (c.gold ? coin(c.gold) : pearl(c.pearls));
/** Lado a lado: a lista dos oito mares, a ilha escolhida com as posições de torre e o que dá para fazer na posição marcada. */
function fortsHtml(c: ClanSnap) {
  isle ??= FORT_KEYS.find((k) => clanState.forts[k]?.clan === c.id) ?? seaFort(state.mapKey) ?? FORT_KEYS[0]!;
  const k = isle, f = FORTS[k], o = clanState.forts[k], rel = o ? clanRel(o.clan) : null, mine = rel === 'mesmo', off = mine && isOfficer(c.rank);
  const towers = o?.towers ?? garrison(), left = o && o.shield > Date.now() ? Math.ceil((o.shield - Date.now()) / 60000) : 0, up = towers.filter(Boolean).length;
  const list = FORT_KEYS.map((q) => { const w = clanState.forts[q]; return `<button class="il-row${q === k ? ' on' : ''}${w?.clan === c.id ? ' mine' : ''}" data-cl="isle" data-fort="${q}"><b>${MAPS[FORTS[q].sea].name}</b><small>${w ? `<span class="flag sm" style="background:${esc(w.color)}"></span> [${esc(w.tag)}]` : 'piratas'}</small></button>`; }).join('');
  const t = towers[slotPick] ?? null, cost = t && towerUpCost(k, t);
  const now = t ? `<div class="il-now"><b>${TOWERS[t.k].icon} ${TOWERS[t.k].name}</b> <small>nível ${t.l}</small>${off ? cost ? `<button class="shop-btn" data-cl="towerUp" ${c.gold >= cost.gold && c.pearls >= cost.pearls ? '' : 'disabled'}>⬆ Nível ${t.l + 1}<span>${price(cost)}</span></button>` : '<small class="have">Nível máximo</small>' : ''}</div>` : '<div class="il-now"><small>Posição vazia.</small></div>';
  const build = off ? `<div class="il-build">${TOWER_KEYS.filter((q) => q !== t?.k).map((q) => { const p = towerCost(k, q), d = TOWERS[q]; return `<button class="il-tw" data-cl="tower" data-tower="${q}" ${c.gold >= p.gold && c.pearls >= p.pearls ? '' : 'disabled'}><b>${d.icon} ${d.name}</b><span>${price(p)}</span><small>${d.desc}</small></button>`; }).join('')}</div>${t ? '<small>Trocar a torre custa o preço cheio e volta ao nível 1.</small>' : ''}` : `<small>${mine ? 'Só líder e oficiais constroem e melhoram torres.' : 'Derrube todas as torres desta ilha para tomá-la.'}</small>`;
  const shut = left ? `Em trégua por mais ${left} min` : '';
  return `<div class="il"><nav class="il-list">${list}</nav>
    <div class="il-view"><canvas id="ilCv" width="600" height="440"></canvas>${towers.map((q, i) => { const p = spot(k, i); return `<button class="il-slot${i === slotPick ? ' on' : ''}${q ? '' : ' free'}" data-cl="slot" data-slot="${i}" style="left:${p.x / 6}%;top:${p.y / 4.4}%" title="${q ? `${TOWERS[q.k].name}, nível ${q.l}` : 'Posição vazia'}">${q ? q.l : '+'}</button>`; }).join('')}
      <div class="il-name"><b>${f.name}</b><span>${o ? `<span class="flag sm" style="background:${esc(o.color)}"></span> [${esc(o.tag)}] ${esc(o.name)}` : 'Guardada por piratas'}</span><small>${shut || `Torres de pé: ${up}`}</small></div></div>
    <aside class="il-side"><h4>Posição ${slotPick + 1}</h4>${now}${build}</aside></div>
    <div class="il-foot"><span>Rende ${coin(f.income.gold)} ${pearl(f.income.pearls)}${f.income.dobrao ? ` ${dob(f.income.dobrao)}` : ''} por hora ao cofre do dono.</span>${off && towers.some((q) => q && towerUpCost(k, q)) ? '<button class="shop-btn" data-cl="towerUpAll">⬆ Melhorar todas</button>' : ''}</div>
    <details class="il-help"${helpOpen ? ' open' : ''}><summary>Como funciona</summary>
    <p class="shop-note">Cada mar, do Mar das Brumas em diante, tem uma ilha de clã. Ela passa para o clã que mais causar dano no cerco quando a última torre cair; vem com duas torres de vigia e ${FORT.shield / 60} min de trégua. As torres atiram em todo navio que não seja do clã dono, de um aliado ou de um pacto. As simples custam ouro e as mais fortes, pérolas. Ilha sob ataque não constrói nem melhora.</p>
    <p class="shop-note">No mar da ilha do clã, todos os membros têm <b>+${Math.round(FORT_PERKS.sea * 100)}% de casco e de dano</b>, os brilhos rendem ${Math.round(FORT_PERKS.glintGold * 100)}% mais ouro (às vezes em dobro) e ${Math.round(FORT_PERKS.ammoSave * 100)}% das balas especiais saem de graça. O cofre recebe pedágio: ${Math.round(FORT_PERKS.toll * 100)}% do ouro e dos dobrões da caça desse mar, sem tirar de quem caçou. Cada ilha dá ${Math.round(FORT_PERKS.pricePerFort * 100)}% de desconto na loja (até ${Math.round(FORT_PERKS.priceMax * 100)}%) e +1 ponto no teto do imposto.</p></details>`;
}
let helpOpen = false;
/** Onde cada posição cai no desenho da ilha (600 × 440). */
const VIEW = { x: 300, y: 252, s: 0.86 };
const spot = (k: FortKey, i: number) => { const p = slotAt(k, i), at = FORTS[k].at; return { x: VIEW.x + (p.x - at.x) * VIEW.s, y: VIEW.y + (p.y - at.y) * VIEW.s * proj.K }; };
/** Desenha a ilha escolhida com as mesmas folhas do mar; repete enquanto a aba está aberta, para a bandeira tremular e as folhas chegarem. */
function paintIsle() {
  const cv = document.getElementById('ilCv') as HTMLCanvasElement | null, k = isle;
  if (!cv || !k || !cv.offsetParent) return;
  const g = cv.getContext('2d')!, o = clanState.forts[k], sea = FORTS[k].sea, filter = FORT_STONE[sea], now = performance.now(), base = `fortaleza_${sea}`;
  const paint = (key: string, x: number, y: number, scale: number) => { if (Sprites.has(key)) Sprites.draw(g, key, x, y, { time: now, scale, tint: o?.color ?? null, ...(filter && key !== base ? { filter, pureTint: true } : {}) }); };
  const [c0, c1] = MAPS[sea].water, w = g.createRadialGradient(VIEW.x, VIEW.y, 60, VIEW.x, VIEW.y, 360); w.addColorStop(0, c0!); w.addColorStop(1, c1!);
  g.fillStyle = w; g.fillRect(0, 0, cv.width, cv.height);
  paint(base, VIEW.x, VIEW.y, VIEW.s);
  const towers = o?.towers ?? garrison();
  [...towers.map((t, i) => ({ t, ...spot(k, i) })), { t: null, x: VIEW.x, y: VIEW.y, keep: true }].sort((a, b) => a.y - b.y)
    .forEach((p) => { if ('keep' in p) paint(KEEP_ART, p.x, p.y, VIEW.s); else if (p.t) paint(fortArt(p.t.k, p.t.l), p.x, p.y, VIEW.s * MONSTERS[FORTS[k].monster].scale); });
}
setInterval(paintIsle, 160);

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
  $('clanBody').addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.isConnected && d.classList.contains('il-help')) helpOpen = d.open; }, true);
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
      case 'disband': if (confirm('Dissolver o clã? O cofre se perde e as ilhas voltam aos piratas.')) send({ type: 'clan', action: 'disband' }); break;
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
      case 'isle': isle = b.dataset.fort as FortKey; slotPick = 0; renderClan(); paintIsle(); break;
      case 'slot': slotPick = Number(b.dataset.slot); renderClan(); paintIsle(); break;
      case 'towerUpAll':
        if (isle && confirm('Subir um nível em todas as torres que o cofre puder pagar?')) send({ type: 'clan', action: 'towerUpAll', fort: isle });
        break;
      case 'towerUp': {
        const t = isle && clanState.forts[isle]?.towers[slotPick], cost = t && towerUpCost(isle!, t);
        if (cost && confirm(`Subir esta torre para o nível ${t.l + 1}? Sai do cofre do clã: ${cost.gold ? `${fmt(cost.gold)} de ouro` : `${fmt(cost.pearls)} pérolas`}.`)) send({ type: 'clan', action: 'towerUp', fort: isle!, slot: slotPick });
        break;
      }
      case 'answer': send({ type: 'clan', action: 'answer', clan: id, accept: b.dataset.ok === '1' }); break;
      case 'perk': send({ type: 'clan', action: 'perk', perk: b.dataset.perk as PerkKey }); break;
      case 'tower': {
        const q = b.dataset.tower as TowerKey, cost = isle && towerCost(isle, q);
        if (cost && confirm(`Construir ${TOWERS[q].name} na posição ${slotPick + 1}? Sai do cofre do clã: ${cost.gold ? `${fmt(cost.gold)} de ouro` : `${fmt(cost.pearls)} pérolas`}.`)) send({ type: 'clan', action: 'tower', fort: isle!, slot: slotPick, tower: q });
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
