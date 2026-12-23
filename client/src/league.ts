// Liga e eventos no cliente: janela da liga (tecla L), quadro do evento sob a carta náutica e baús da Corrida das Pérolas.
import { esc } from './dom.ts';
import { CENTER,
  REGATTA, MEDAL_ICON, fmtRace, regattaMedal, regattaTimes, DIVISIONS, DIVISION_KEYS, ELITE_DESIGNS, ELITE_MAX, DESIGNS, EVENTS, SEASONS, LEAGUE, PODIUM_PEARLS, eliteAt, eliteLevel, eventSlots, leagueCut, leagueMonth, nextDivision, newStanding,
  type DivisionDef, type EventsSnap, type LeagueSnap,
} from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';
import { t } from './i18n.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const pearl = (n: number) => `<span class="pearl"></span> ${fmt(n)}`;
const dob = (n: number) => `<span class="obsidian coin-dobrao"></span> ${fmt(n)}`;
/** hora de Brasília "HH:MM" */
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
function left(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}:${String(s % 60).padStart(2, '0')}`;
}

export const leagueState = {
  league: null as LeagueSnap | null,
  events: { active: null, next: null } as EventsSnap,
  /** baús por perto: [id, x, y] */
  chests: [] as [number, number, number][],
};

export function setLeague(l: LeagueSnap) { leagueState.league = l; renderLeague(); }
export function setEvents(e: EventsSnap) { leagueState.events = e; updateEventBar(); renderLeague(); }

// ---------- faixa do evento ----------
let lastBar = '';
export function updateEventBar() {
  const e = leagueState.events, now = Date.now(), bar = $('eventBar');
  let html = '';
  if (e.active) { const d = EVENTS[e.active.key]; html = `<b title="${esc(d.desc)}">${d.icon} ${d.name}</b><span class="ev-when">termina em ${left(e.active.end - now)}</span>`; }
  else if (e.next) { const d = EVENTS[e.next.key]; html = `<b title="${esc(d.desc)}">${d.icon} ${d.name}</b><span class="ev-when">às ${hhmm(e.next.start)}</span>`; }
  // cabeçalho diz o que é: sem ele, o nome do evento parecia nome de mapa
  const head = e.active ? 'Evento agora' : e.next ? 'Próximo evento' : 'Temporada', ss = e.season?.active;
  let season = '';
  if (ss) { // com evento marcado, a temporada fica só no ícone (detalhes ao passar o mouse)
    const d = SEASONS[ss.key], end = new Date(ss.end - 1).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    season = `<span class="ev-season" title="${esc(`${d.name}, até ${end}. ${d.desc}`)}">${d.icon}</span>`;
    if (!html) html = `<b title="${esc(d.desc)}">${d.name}</b><span class="ev-when">até ${end}</span>`;
  }
  if (html) html = `<div class="ev-head"><span>${t(head)}</span>${season}</div><div class="ev-row">${html}</div>`;
  bar.hidden = !html;
  bar.classList.toggle('live', !!e.active);
  if (html !== lastBar) { const grip = bar.querySelector('.grip'); bar.innerHTML = html; if (grip) bar.append(grip); lastBar = html; }
}

// ---------- janela ----------
let refresh = 0;
export function openLeague() {
  send({ type: 'league' });
  clearInterval(refresh);
  refresh = window.setInterval(() => { if ($('win-liga').hidden) clearInterval(refresh); else send({ type: 'league' }); }, 10_000);
  renderLeague();
}

/** Regata das Boias: largada, marca da semana, medalhas e ranking próprio. */
function regattaHtml(l: LeagueSnap | null) {
  const rg = l?.regatta, me = state.me, running = !!me?.rg, t = rg ? regattaTimes(rg.len) : null;
  const mine = state.myId != null ? state.ships.get(state.myId)?.next : undefined;
  const canStart = !!me && !!mine && state.mapKey === 'principal' && !running && Math.hypot(mine.x - CENTER.x, mine.y - CENTER.y) <= REGATTA.radius * 2;
  const rows = (rg?.top ?? []).map((r, i) => `<tr${r.name === state.myName ? ' class="on"' : ''}><td>${i + 1}</td><td>${esc(r.name)}</td><td>${(() => { const m = rg ? regattaMedal(r.ms / 1000, rg.len) : null; return m ? MEDAL_ICON[m] : ''; })()} ${fmtRace(r.ms)}</td><td>${i < REGATTA.prizes.length ? pearl(REGATTA.prizes[i]!) : ''}</td></tr>`).join('');
  return `<h4>🚩 Regata das Boias</h4>
    <p class="shop-note">Minigame da semana: saia da boia no meio do Mar do Farol, passe pelas ${REGATTA.buoys - 1} boias na ordem e volte à largada. O percurso é o mesmo para todos e muda na segunda-feira.
      ${t ? `Medalhas: ${MEDAL_ICON.ouro} ${fmtRace(t.ouro * 1000)} · ${MEDAL_ICON.prata} ${fmtRace(t.prata * 1000)} · ${MEDAL_ICON.bronze} ${fmtRace(t.bronze * 1000)}.` : ''}
      Melhorar a sua marca com medalha dá ${REGATTA.pearls.ouro}, ${REGATTA.pearls.prata} ou ${REGATTA.pearls.bronze} pérolas; os três primeiros da semana levam ${REGATTA.prizes.join(', ')}.</p>
    <div class="rg-start"><button class="shop-btn" data-rg="${running ? 'stop' : 'start'}" ${running || canStart ? '' : 'disabled'}>${running ? 'Desistir' : 'Largar'}</button>
      <small>${running ? 'Você está correndo: siga as boias.' : canStart ? 'Pronto para largar.' : 'A largada é na boia do meio do Mar do Farol.'}${rg?.me.best ? ` Sua marca: <b>${fmtRace(rg.me.best)}</b>${rg.me.rank ? ` (${rg.me.rank}º)` : ''}.` : ''}</small></div>
    ${rows ? `<table><tr><th>#</th><th>Capitão</th><th>Tempo</th><th>Prêmio</th></tr>${rows}</table>` : '<p class="shop-note">Ninguém correu ainda nesta semana.</p>'}`;
}

export function renderLeague() {
  const body = $('leagueBody');
  if (!body || $('win-liga').hidden) return;
  const l = leagueState.league, me = state.me, lg = me?.lg ?? newStanding(), pts = me?.lp ?? l?.me.points ?? 0, now = Date.now();
  const d = DIVISIONS[lg.div], nextKey = nextDivision(lg.div), next = nextKey ? DIVISIONS[nextKey] : null, days = l?.me.days ?? 0, rank = l?.me.rank ?? null;
  const lvl = eliteLevel(lg.elite), from = eliteAt(lvl), to = eliteAt(lvl + 1), cut = leagueCut(l?.active ?? 0);
  const buffText = (b: DivisionDef['buff']) => `+${fmt(b.hull)} de casco e de Couraça, +${b.gun} slots de canhão, +${b.ext} de extensão e +${fmt(b.elite)} de dano por salva de elite`;
  const goal = (ok: boolean, text: string) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✔' : '○'}</i> <span>${text}</span></li>`;
  const top = (l?.top ?? []).map((r, i) => `<tr class="${r.name === state.myName ? 'on' : ''}${i + 1 === cut ? ' cut' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${i < cut && r.points >= LEAGUE.active ? '▲' : ''}</td><td>${fmt(r.points)}</td></tr>`).join('');
  const slots = eventSlots(now).filter((s) => s.end > now).slice(0, 6);
  body.innerHTML = `
    <div class="lg-head">
      <div><b>Liga de ${l ? leagueMonth(l.season) : '…'}</b><br><small>${l ? `termina em ${left(l.end - now)} (dia 1º, 00:00)` : 'carregando…'}</small></div>
      <div class="lg-me"><span class="lg-div" style="color:${d.color}">${d.icon} ${d.name}</span>
        <small>${fmt(pts)} pontos de elite${rank ? ` · ${rank}º lugar` : ''}</small></div>
    </div>
    <p class="shop-note"><b>+${Math.round(d.dmg * 100)}% de dano</b> enquanto estiver nesta liga. ${lg.buff && lg.buff.until > now ? `<b>Bônus do mês:</b> ${buffText(DIVISIONS[lg.buff.div].buff)}, por mais ${left(lg.buff.until - now)}.` : 'Sem bônus do mês: ele vai para o terço de cima de cada liga no fechamento.'}</p>
    <h4>${next ? `Para subir à ${next.icon} ${next.name}` : 'Você está na liga mais alta'}</h4>
    <ul class="lg-goals">
      ${goal(pts >= LEAGUE.active, `Ser ativo: ${fmt(Math.min(pts, LEAGUE.active))}/${LEAGUE.active} pontos no mês`)}
      ${goal(!!rank && pts >= LEAGUE.active && rank <= cut, l?.active ? cut === 1 ? `Ficar em primeiro dos ${l.active} ativos da ${d.name}` : `Ficar entre os ${cut} primeiros dos ${l.active} ativos da ${d.name}` : `Ficar no terço de cima dos ativos da ${d.name}`)}
      ${next ? goal(pts >= next.need.points, `${fmt(Math.min(pts, next.need.points))}/${fmt(next.need.points)} pontos no mês`) + goal(days >= next.need.days, `${Math.min(days, next.need.days)}/${next.need.days} dias com pontos no mês`) + (next.need.level > 1 ? goal((me?.lvl ?? 0) >= next.need.level, `Nível ${next.need.level}`) : '') : ''}
    </ul>
    <h4>✴ Nível de Elite ${lvl}</h4>
    <div class="lg-bar"><div style="width:${lvl >= ELITE_MAX ? 100 : Math.round(((lg.elite - from) / (to - from)) * 100)}%"></div><span>${lvl >= ELITE_MAX ? 'Nível máximo!' : `${fmt(lg.elite)} / ${fmt(to)} pontos de elite na carreira`}</span></div>
    <p class="shop-note">Nunca zera, e libera designs: ${ELITE_DESIGNS.map((e) => `<span class="lg-dz${lvl >= e.level ? ' ok' : ''}">${lvl >= e.level ? '✔ ' : ''}<b>${e.level}</b> <span>${DESIGNS[e.design].name}</span></span>`).join(' ')}</p>
    <h4>As quatro ligas</h4>
    <div class="lg-divs">${DIVISION_KEYS.map((k) => { const v = DIVISIONS[k]; return `<div class="${k === lg.div ? 'on' : ''}" title="Bônus do mês: ${buffText(v.buff)}"><b style="color:${v.color}">${v.icon} ${v.name}</b><small>+${Math.round(v.dmg * 100)}% de dano</small><span>${pearl(v.pearls)}</span>${v.dobrao ? `<span>${dob(v.dobrao)}</span>` : ''}<small>+${fmt(v.buff.hull)} casco e Couraça</small><small>+${v.buff.gun} canhões, +${v.buff.ext} extensões</small><small>+${fmt(v.buff.elite)} por salva de elite</small></div>`; }).join('')}</div>
    <p class="shop-note">Pontos de elite: 1 a cada ${fmt(LEAGUE.balls)} balas de elite disparadas, almirantes (${LEAGUE.admiral}), chefões e o Kraken (${LEAGUE.boss}), capitães (${LEAGUE.pvp(1)} a ${LEAGUE.pvp(64)}), ilhas de clã (${LEAGUE.fort}) e expedições (${LEAGUE.bonus}).</p>
    <p class="shop-note">No fechamento, todo capitão ativo recebe o prêmio da liga em que está; o terço de cima ganha o bônus do mês e sobe se cumprir as metas. Ninguém é rebaixado. Os três com mais pontos do jogo levam mais ${PODIUM_PEARLS.map(fmt).join(', ')} pérolas.</p>
    <h4>Classificação da ${d.name}</h4>
    ${top ? `<table class="lg-top"><tr><th>#</th><th>Capitão</th><th>Sobe</th><th>Pontos</th></tr>${top}</table>` : '<p class="lg-none">Ninguém pontuou ainda nesta liga.</p>'}
    ${regattaHtml(l)}
    <h4>Eventos (horário de Brasília)</h4>
    <div class="lg-events">${slots.map((s) => { const d = EVENTS[s.key], live = s.start <= now; return `<div class="${live ? 'live' : ''}" title="${esc(d.desc)}"><b>${hhmm(s.start)}</b> ${d.icon} ${d.name} <small>${live ? `agora · mais ${left(s.end - now)}` : `${d.minutes} min`}</small></div>`; }).join('')}</div>`;
  body.querySelector<HTMLButtonElement>('[data-rg]')?.addEventListener('click', (e) => {
    const a = (e.currentTarget as HTMLElement).dataset.rg as 'start' | 'stop';
    send({ type: 'regatta', action: a });
    if (a === 'start') $('win-liga').hidden = true; // a corrida começa: libera a tela
  });
}
