// Janela Carreira: diário de conquistas (metas da carreira e de cada mar, bônus, títulos) e a reputação com as facções elementais.
import {
  ELEMENTS, FACTIONS, FACTION_KEYS, MISSION_KEYS, MONSTERS, MONSTER_KEYS, REP, missionDef, repTier,
  ACH_KEYS, ACH_SEAS, MAPS, achBonus, masteryBonus, achDef, achGain, achSlots, achValue, eliteLevel, leagueBonus, seaFortBonus, addBonus, clanBonusOf, gemBonus,
  type MapKey,
  type AchKey, type Bonus,
} from '@seawar/shared';
import { clanState } from './clan.ts';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const pearl = (n: number) => `<span class="pearl"></span> ${fmt(n)}`;

/** Bônus de fora do navio, para as contas mostradas: clã, fortes deste mar, gemas, conquistas e liga. */
export function extraBonus(): Partial<Bonus> {
  const me = state.me;
  const clan = clanBonusOf(clanState.clan?.perks ?? {}, clanState.clan?.forts.length ?? 0);
  if (!me) return clan;
  return [seaFortBonus(clanState.clan?.forts ?? [], state.mapKey), gemBonus(me.ws), achBonus(me.ach.done), masteryBonus(me.ach.mae), leagueBonus(me.lg, Date.now())].reduce(addBonus, clan);
}

type Tab = 'conquistas' | 'faccoes';
let tab: Tab = 'conquistas';
/** Escolhe a aba antes de abrir a janela. */
export const showCareer = (t: string) => { tab = t as Tab; };
let lastKey = '';

export function renderCareer(force = false) {
  const me = state.me;
  if (!me || $('win-carreira').hidden) return;
  const key = JSON.stringify([tab, me.ach, me.fr, eliteLevel(me.lg.elite), me.pk, me.lvl]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const names: [Tab, string][] = [['conquistas', 'Conquistas'], ['faccoes', 'Facções']];
  const tabs = `<div class="cl-tabs">${names.map(([k, n]) => `<button data-ctab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  $('careerBody').innerHTML = tabs + (tab === 'conquistas' ? achHtml() : factionsHtml());
}

/** Grupo do diário aberto: a carreira ou um mar. */
let diary: MapKey | 'carreira' = 'carreira';
function achHtml() {
  const me = state.me!, done = new Set(me.ach.done), who = { pvp: me.pk, level: me.lvl, elite: eliteLevel(me.lg.elite) };
  const title = me.ach.title ? achDef(me.ach.title).title ?? null : null, of = (g: typeof diary) => ACH_KEYS.filter((k) => (achDef(k).sea ?? 'carreira') === g);
  const groups = (['carreira', ...ACH_SEAS] as const).map((g) => { const l = of(g); return `<button data-diary="${g}" class="${diary === g ? 'on' : ''}"><span>${g === 'carreira' ? 'Carreira' : MAPS[g].name}</span> <small>${l.filter((k) => done.has(k)).length}/${l.length}</small></button>`; }).join('');
  const rows = of(diary).map((k) => {
    const d = achDef(k), gain = achGain(d);
    const ok = done.has(k), v = ok ? d.goal : Math.min(d.goal, achValue(k, me.ach, who)), pct = Math.round((v / d.goal) * 100);
    const tbtn = ok && d.title ? `<button class="shop-btn${me.ach.title === k ? ' on' : ''}" data-title="${k}">${me.ach.title === k ? 'Em uso' : 'Usar título'}</button>` : '';
    return `<div class="shop-row ach${ok ? ' done' : ''}"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name}${ok ? ' ✔' : ''}</b><small>${d.desc}${d.level && me.lvl < d.level ? ` A partir do nível ${d.level}.` : ''}</small>
        ${gain ? `<small class="have">Para sempre: ${gain}</small>` : ''}<small>Prêmio: ${pearl(d.pearls)}${d.title ? ` e o título «${d.title}»` : ''}</small>
        <div class="cl-xp"><i style="width:${pct}%"></i></div><small>${fmt(v)} / ${fmt(d.goal)}</small></div>
      <div class="shop-buy">${tbtn}</div></div>`;
  }).join('');
  const sum = achGain({ bonus: achBonus(me.ach.done), ...achSlots(me.ach.done) });
  return `<p class="shop-note">${me.ach.done.length} de ${ACH_KEYS.length} conquistas. Título: <b>${title ? `«${title}»` : 'nenhum'}</b>${title ? ' <button class="shop-btn" data-title="">Tirar</button>' : ''}</p>
    <p class="shop-note"><b>Bônus permanentes:</b> ${sum || 'nenhum ainda'}</p>
    <div class="ach-seas">${groups}</div>${rows}`;
}

function factionsHtml() {
  const me = state.me!, rep = me.fr ?? {};
  const rows = FACTION_KEYS.map((k) => {
    const d = FACTIONS[k], el = ELEMENTS[d.element], prey = ELEMENTS[el.opposite];
    const pts = rep[k] ?? 0, t = repTier(pts), next = REP.tiers[t + 1];
    const pct = next ? Math.round(((pts - REP.tiers[t]) / (next - REP.tiers[t])) * 100) : 100;
    const beasts = MONSTER_KEYS.filter((m) => MONSTERS[m].element === el.opposite && MONSTERS[m].count > 0).map((m) => MONSTERS[m].name).join(', ');
    const contract = MISSION_KEYS.find((m) => missionDef(m).faction === k);
    const perks = [
      REP.coin[t] ? `+${Math.round(REP.coin[t] * 100)}% de moeda regional nas presas` : '',
      t >= REP.contracts && contract ? `contrato «${missionDef(contract).name}» liberado` : '',
      t >= REP.dmgTier ? `+${Math.round(REP.dmg * 100)}% de dano nas presas` : '',
    ].filter(Boolean).join(' · ') || 'nenhum ainda';
    return `<div class="shop-row faction" style="--fc:${el.color}"><div class="shop-ico"><span class="shop-emoji">${el.icon}</span></div>
      <div class="shop-info"><b>${d.name} <em class="rep-tier t${t}">${REP.names[t]}</em></b><small>${d.desc}</small>
        <small>Caça criaturas de ${prey.icon} ${prey.name.toLowerCase()}: ${beasts || '—'}.</small>
        <div class="cl-xp"><i style="width:${pct}%"></i></div><small>${fmt(pts)}${next ? ` / ${fmt(next)} para ${REP.names[t + 1]}` : ' · patamar máximo'}</small>
        <small class="have">Benefícios: ${perks}</small></div></div>`;
  }).join('');
  return `<p class="shop-note">Do Mar das Cinzas em diante as criaturas têm elemento. Cada uma afundada dá reputação à facção que a caça.
    Patamares: ${REP.names.map((n, i) => `<b>${n}</b> ${fmt(REP.tiers[i])}`).join(' · ')}. <b>${REP.names[REP.contracts]}</b> libera o contrato da facção; <b>${REP.names[REP.dmgTier]}</b> dá mais dano nas presas.
    A munição do elemento oposto fere muito mais; a do mesmo elemento, menos.</p>${rows}`;
}

export function initCareer() {
  $('careerBody').addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const t = el.closest<HTMLButtonElement>('[data-ctab]');
    if (t) { tab = t.dataset.ctab as Tab; renderCareer(true); return; }
    const ti = el.closest<HTMLButtonElement>('[data-title]');
    if (ti) { send({ type: 'title', key: (ti.dataset.title || null) as AchKey | null }); return; }
    const di = el.closest<HTMLButtonElement>('[data-diary]');
    if (di) { diary = di.dataset.diary as typeof diary; renderCareer(true); return; }
  });
}
