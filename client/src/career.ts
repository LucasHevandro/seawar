// Janela Carreira: conquistas (progresso, pérolas, títulos) e a taverna do porto
// (oficiais contratados por tempo), e a reputação com as facções elementais.
import {
  ELEMENTS, FACTIONS, FACTION_KEYS, MISSION_KEYS, MONSTERS, MONSTER_KEYS, REP, missionDef, repTier,
  ACHIEVEMENTS, ACH_KEYS, achDef, HIRE, HIRES, HIRE_KEYS, addBonus, bonusText, hireBonus, perkBonus, clanBonusOf, workshopBonus,
  TROPHIES, TROPHY_KEYS, shelvesFor, trophyBonus, trophyUnlocked, trophyValue,
  CAPTAINS, CAPTAIN_KEYS, EXPEDITIONS, EXPEDITION_KEYS, CREW, tripHours,
  type TrophyKey, type CaptainKey, type ExpeditionKey,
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
  return addBonus(addBonus(addBonus(clanBonusOf(clanState.clan?.perks ?? {}, clanState.clan?.forts.length ?? 0), hireBonus(me ? aboard(me.hi ?? {}) : {})), me?.ws ? workshopBonus(me.ws) : {}), trophyBonus(me?.tr ?? []));
}

type Tab = 'conquistas' | 'trofeus' | 'taverna' | 'liga' | 'faccoes';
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
  const key = JSON.stringify([tab, me.ach, me.hi, me.fr, me.tr, me.cw, me.gold, me.pearls, me.port, me.lvl, Math.floor(Date.now() / 30000)]);
  if (!force && key === lastKey) return;
  lastKey = key;
  const names: [Tab, string][] = [['conquistas', 'Conquistas'], ['trofeus', 'Troféus'], ['taverna', 'Taverna'], ['liga', 'Liga de Capitães'], ['faccoes', 'Facções']];
  const tabs = `<div class="cl-tabs">${names.map(([k, n]) => `<button data-ctab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  $('careerBody').innerHTML = tabs + (tab === 'conquistas' ? achHtml() : tab === 'trofeus' ? trophiesHtml() : tab === 'taverna' ? tavernHtml() : tab === 'liga' ? crewHtml() : factionsHtml());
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

function trophiesHtml() {
  const me = state.me!, shelf = me.tr ?? [], max = shelvesFor(me.lvl), prog = { stats: me.ach.stats, pvp: me.pk, level: me.lvl };
  const slots = Array.from({ length: 5 }, (_, i) => {
    const k = shelf[i];
    if (i >= max) return `<div class="tr-slot locked" title="Abre no nível ${i === 3 ? 40 : 55}">🔒<small>nível ${i === 3 ? 40 : 55}</small></div>`;
    return k ? `<div class="tr-slot on" title="${TROPHIES[k].name}">${TROPHIES[k].icon}<small>${TROPHIES[k].name}</small></div>` : '<div class="tr-slot">—<small>vazia</small></div>';
  }).join('');
  const rows = TROPHY_KEYS.map((k: TrophyKey) => {
    const d = TROPHIES[k], ok = trophyUnlocked(k, prog), on = shelf.includes(k), v = Math.min(trophyValue(k, prog), d.goal);
    const bonus = (Object.entries(d.bonus) as [BonusKey, number][]).map(([s, n]) => bonusText(s, n)).join(', ');
    return `<div class="shop-row${on ? ' done' : ''}${ok ? '' : ' locked'}"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name}</b><small>${d.desc} Na estante: ${bonus}.</small>
        ${ok ? '' : `<div class="cl-xp"><i style="width:${Math.round((v / d.goal) * 100)}%"></i></div><small>${fmt(v)} / ${fmt(d.goal)}</small>`}</div>
      <div class="shop-buy">${!ok ? '<small class="cl-need">bloqueado</small>' : on ? `<button class="shop-btn on" data-trophy="${k}" data-on="0">Tirar da estante</button>`
        : `<button class="shop-btn" data-trophy="${k}" data-on="1" ${shelf.length < max ? '' : 'disabled'}>Pôr na estante</button>`}</div></div>`;
  }).join('');
  return `<p class="shop-note">Marcos de longo prazo viram troféus. Cada troféu na estante dá um bônus permanente. ${max} estantes agora (mais uma no nível 40 e outra no 55).</p>
    <div class="tr-shelf">${slots}</div>${rows}`;
}

function crewHtml() {
  const me = state.me!, cw = me.cw ?? {};
  const rows = CAPTAIN_KEYS.map((k: CaptainKey) => {
    const d = CAPTAINS[k], m = cw[k];
    if (!m) {
      const can = me.port && me.lvl >= d.level && (d.gold ? me.gold >= d.gold : me.pearls >= (d.pearls ?? 0));
      return `<div class="shop-row locked"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
        <div class="shop-info"><b>${d.name}</b><small>${d.desc} Nível ${d.level}.</small></div>
        <div class="shop-buy"><button class="shop-btn" data-crew="recruit" data-cap="${k}" ${can ? '' : 'disabled'}>Recrutar<span>${d.gold ? coin(d.gold) : pearl(d.pearls ?? 0)}</span></button></div></div>`;
    }
    const t = m.trip, back = t && t.end <= Date.now();
    const xp = m.lvl >= CREW.maxLevel ? 'nível máximo' : `${m.xp} / ${CREW.xpPerLevel} exp`;
    const action = t ? (back ? `<button class="shop-btn on" data-crew="collect" data-cap="${k}" ${me.port ? '' : 'disabled'}>Receber</button>`
        : `<small class="have">${EXPEDITIONS[t.exp].icon} ${EXPEDITIONS[t.exp].name}: volta em <b>${left(t.end)}</b></small>`)
      : `<select data-crewexp="${k}">${EXPEDITION_KEYS.filter((e) => me.lvl >= EXPEDITIONS[e].level && m.lvl >= EXPEDITIONS[e].capLevel)
          .map((e: ExpeditionKey) => `<option value="${e}">${EXPEDITIONS[e].icon} ${EXPEDITIONS[e].name} (${tripHours(k, e)} h)</option>`).join('')}</select>
        <button class="shop-btn" data-crew="send" data-cap="${k}" ${me.port ? '' : 'disabled'}>Enviar</button>`;
    return `<div class="shop-row${t ? ' done' : ''}"><div class="shop-ico"><span class="shop-emoji">${d.icon}</span></div>
      <div class="shop-info"><b>${d.name} <em class="rep-tier t${Math.min(4, Math.floor(m.lvl / 2))}">Nv ${m.lvl}</em></b><small>${d.desc} ${xp}.</small></div>
      <div class="shop-buy crew-act">${action}</div></div>`;
  }).join('');
  const exps = EXPEDITION_KEYS.map((e) => { const x = EXPEDITIONS[e]; return `${x.icon} <b>${x.name}</b> ${x.hours} h · nível ${x.level} · capitão Nv ${x.capLevel}`; }).join('<br>');
  return `<p class="shop-note">Capitães da sua Liga viajam sozinhos, mesmo com você fora do jogo, e voltam com ouro, pérolas, moedas e peças. Cada viagem dá experiência ao capitão (+${Math.round(CREW.perLevel * 100)}% de recompensa por nível). ${me.port ? '' : '<b>Envie e receba no porto.</b>'}</p>
    ${rows}<p class="shop-note">${exps}</p>`;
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
    const tr = el.closest<HTMLButtonElement>('[data-trophy]');
    if (tr && !tr.disabled) { send({ type: 'trophy', key: tr.dataset.trophy as TrophyKey, on: tr.dataset.on === '1' }); return; }
    const cr = el.closest<HTMLButtonElement>('[data-crew]');
    if (cr && !cr.disabled) {
      const key = cr.dataset.cap as CaptainKey;
      if (cr.dataset.crew === 'send') { const exp = ($('careerBody').querySelector<HTMLSelectElement>(`[data-crewexp="${key}"]`))?.value as ExpeditionKey | undefined; if (exp) send({ type: 'crew', action: 'send', key, exp }); }
      else send({ type: 'crew', action: cr.dataset.crew as 'recruit' | 'collect', key });
      return;
    }
    const h = el.closest<HTMLButtonElement>('[data-hire]');
    if (h && !h.disabled) send({ type: 'hire', key: h.dataset.hire as HireKey, pay: h.dataset.pay as 'gold' | 'pearls' });
  });
}
