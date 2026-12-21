// Janela Carreira: conquistas (progresso, pérolas, títulos) e a taverna do porto
// (oficiais contratados por tempo), e a reputação com as facções elementais.
import {
  ELEMENTS, FACTIONS, FACTION_KEYS, MISSION_KEYS, MONSTERS, MONSTER_KEYS, REP, missionDef, repTier,
  ACHIEVEMENTS, ACH_KEYS, achDef, HIRE, HIRES, HIRE_KEYS, addBonus, bonusText, hireBonus, perkBonus, workshopBonus,
  type AchKey, type AchMeasure, type Bonus, type BonusKey, type HireKey, type Hires,
} from '@seawar/shared';
import { clanState } from './clan.ts';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const coin = (n: number) => `<span class="coin"></span> ${fmt(n)}`;
const pearl = (n: number) => `<span class="pearl"></span> ${fmt(n)}`;

/** Oficiais ainda a bordo (o relógio do cliente decide só a exibição). */
const aboard = (h: Hires) => Object.fromEntries(Object.entries(h).filter(([, t]) => (t ?? 0) > Date.now())) as Hires;
/** Bônus de fora do navio, para as contas mostradas: benefícios do clã e oficiais. */
export function extraBonus(): Partial<Bonus> {
  const me = state.me;
  return addBonus(addBonus(perkBonus(clanState.clan?.perks ?? {}), hireBonus(me ? aboard(me.hi ?? {}) : {})), me?.ws ? workshopBonus(me.ws) : {});
}

type Tab = 'conquistas' | 'taverna' | 'faccoes';
let tab: Tab = 'conquistas';
let lastKey = '';

function value(m: AchMeasure) {
  const me = state.me!;
  return m === 'pvp' ? me.pk : m === 'nivel' ? me.lvl : me.ach.stats[m];
}
const left = (t: number) => { const min = Math.max(0, Math.ceil((t - Date.now()) / 60000)); return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`; };

export function renderCareer(force = false) {
  const me = state.me;
  if (!me || $('win-carreira').hidden) return;
  const key = JSON.stringify([tab, me.ach, me.hi, me.fr, me.gold, me.pearls, me.port, me.lvl, Math.floor(Date.now() / 30000)]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const tabs = `<div class="cl-tabs"><button data-ctab="conquistas" class="${tab === 'conquistas' ? 'on' : ''}">Conquistas</button><button data-ctab="taverna" class="${tab === 'taverna' ? 'on' : ''}">Taverna</button><button data-ctab="faccoes" class="${tab === 'faccoes' ? 'on' : ''}">Facções</button></div>`;
  $('careerBody').innerHTML = tabs + (tab === 'conquistas' ? achHtml() : tab === 'taverna' ? tavernHtml() : factionsHtml());
}

function achHtml() {
  const me = state.me!, done = new Set(me.ach.done);
  const title = me.ach.title ? achDef(me.ach.title).title ?? null : null;
  const rows = ACH_KEYS.map((k: AchKey) => {
    const d = ACHIEVEMENTS[k] as { name: string; desc: string; icon: string; measure: AchMeasure; goal: number; pearls: number; title?: string };
    const ok = done.has(k), v = Math.min(d.goal, value(d.measure)), pct = Math.round((v / d.goal) * 100);
    const tbtn = ok && d.title ? `<button class="shop-btn${me.ach.title === k ? ' on' : ''}" data-title="${k}">${me.ach.title === k ? 'Em uso' : 'Usar título'}</button>` : '';
    return `<div class="shop-row ach${ok ? ' done' : ''}"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name}${ok ? ' ✔' : ''}</b><small>${d.desc} Prêmio: ${pearl(d.pearls)}${d.title ? ` e o título «${d.title}»` : ''}.</small>
        <div class="cl-xp"><i style="width:${pct}%"></i></div><small>${fmt(v)} / ${fmt(d.goal)}</small></div>
      <div class="shop-buy">${tbtn}</div></div>`;
  }).join('');
  return `<p class="shop-note">${me.ach.done.length} de ${ACH_KEYS.length} conquistas. Título: <b>${title ? `«${title}»` : 'nenhum'}</b>${title ? ' <button class="shop-btn" data-title="">Tirar</button>' : ''}</p>${rows}`;
}

function tavernHtml() {
  const me = state.me!, on = aboard(me.hi ?? {}), n = Object.keys(on).length;
  const rows = HIRE_KEYS.map((k: HireKey) => {
    const d = HIRES[k], until = on[k], lvlOk = me.lvl >= d.level, full = !until && n >= HIRE.max;
    const renewed = until != null && until - Date.now() > HIRE.hours * 3600e3;
    const can = me.port && lvlOk && !full && !renewed;
    const why = !me.port ? 'Só no porto' : !lvlOk ? `Pede nível ${d.level}` : full ? `Cabem só ${HIRE.max} oficiais` : renewed ? 'Já renovado' : '';
    const bonus = (Object.entries(d.bonus) as [BonusKey, number][]).map(([s, v]) => bonusText(s, v)).join(', ');
    return `<div class="shop-row${until ? ' done' : ''}"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name}</b><small>${d.desc} ${bonus}. Nível ${d.level}.</small>
        ${until ? `<small class="have">A bordo por mais <b>${left(until)}</b></small>` : ''}</div>
      <div class="shop-buy">
        <button class="shop-btn" data-hire="${k}" data-pay="gold" ${can && me.gold >= d.gold ? '' : 'disabled'} title="${why}">${until ? 'Renovar' : 'Contratar'}<span>${coin(d.gold)}</span></button>
        <button class="shop-btn" data-hire="${k}" data-pay="pearls" ${can && me.pearls >= d.pearls ? '' : 'disabled'} title="${why}">${until ? 'Renovar' : 'Contratar'}<span>${pearl(d.pearls)}</span></button>
      </div></div>`;
  }).join('');
  return `<p class="shop-note">Oficiais embarcam por ${HIRE.hours} h (contadas no relógio, mesmo fora do jogo) e dão o bônus enquanto estão a bordo. Até ${HIRE.max} ao mesmo tempo. Renovar soma mais ${HIRE.hours} h. ${me.port ? '' : '<b>Contrate no porto.</b>'}</p>${rows}`;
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
    const h = el.closest<HTMLButtonElement>('[data-hire]');
    if (h && !h.disabled) send({ type: 'hire', key: h.dataset.hire as HireKey, pay: h.dataset.pay as 'gold' | 'pearls' });
  });
}
