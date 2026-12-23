// Liga e eventos no cliente: janela da liga (tecla L), quadro do evento sob a carta náutica e baús da Corrida das Pérolas.
import { esc } from './dom.ts';
import { CENTER,
  REGATTA, MEDAL_ICON, fmtRace, regattaMedal, regattaTimes, DIVISIONS, DIVISION_KEYS, EVENTS, SEASONS, LEAGUE, PODIUM_PEARLS, divisionOf, eventSlots,
  type EventsSnap, type LeagueSnap,
} from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';
import { t } from './i18n.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pearl = (n: number) => `<span class="pearl"></span> ${n}`;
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
    <p class="shop-note">Minigame da semana: saia da boia no meio do Mar do Farol, passe pelas ${REGATTA.buoys - 1} boias na ordem e volte à largada. O percurso é o mesmo para todos até a liga virar.
      ${t ? `Medalhas: ${MEDAL_ICON.ouro} ${fmtRace(t.ouro * 1000)} · ${MEDAL_ICON.prata} ${fmtRace(t.prata * 1000)} · ${MEDAL_ICON.bronze} ${fmtRace(t.bronze * 1000)}.` : ''}
      Melhorar a sua marca com medalha dá ${REGATTA.pearls.ouro}, ${REGATTA.pearls.prata} ou ${REGATTA.pearls.bronze} pérolas; os três primeiros da semana levam ${REGATTA.prizes.join(', ')}.</p>
    <div class="rg-start"><button class="shop-btn" data-rg="${running ? 'stop' : 'start'}" ${running || canStart ? '' : 'disabled'}>${running ? 'Desistir' : 'Largar'}</button>
      <small>${running ? 'Você está correndo: siga as boias.' : canStart ? 'Pronto para largar.' : 'A largada é na boia do meio do Mar do Farol.'}${rg?.me.best ? ` Sua marca: <b>${fmtRace(rg.me.best)}</b>${rg.me.rank ? ` (${rg.me.rank}º)` : ''}.` : ''}</small></div>
    ${rows ? `<table><tr><th>#</th><th>Capitão</th><th>Tempo</th><th>Prêmio</th></tr>${rows}</table>` : '<p class="shop-note">Ninguém correu ainda nesta semana.</p>'}`;
}

export function renderLeague() {
  const body = $('leagueBody');
  if (!body || $('win-liga').hidden) return;
  const l = leagueState.league, me = state.me, pts = me?.lp ?? l?.me.points ?? 0, now = Date.now();
  const div = divisionOf(pts), nextKey = DIVISION_KEYS.find((k) => DIVISIONS[k].min > pts);
  const from = div ? DIVISIONS[div].min : 0, to = nextKey ? DIVISIONS[nextKey].min : pts;
  const frac = nextKey ? (pts - from) / Math.max(1, to - from) : 1;
  const top = (l?.top ?? []).map((r, i) => {
    const d = divisionOf(r.points);
    return `<tr${r.name === state.myName ? ' class="on"' : ''}><td>${i + 1}</td><td>${esc(r.name)}</td><td>${d ? `${DIVISIONS[d].icon} ${DIVISIONS[d].name}` : '—'}</td><td>${r.points}</td></tr>`;
  }).join('');
  const slots = eventSlots(now).filter((s) => s.end > now).slice(0, 6);
  body.innerHTML = `
    <div class="lg-head">
      <div><b>Temporada da semana</b><br><small>${l ? `termina em ${left(l.end - now)} (segunda, 00:00)` : 'carregando…'}</small></div>
      <div class="lg-me"><span class="lg-div" style="color:${div ? DIVISIONS[div].color : '#bbb'}">${div ? `${DIVISIONS[div].icon} ${DIVISIONS[div].name}` : 'Sem divisão'}</span>
        <small>${pts} pontos${l?.me.rank ? ` · ${l.me.rank}º lugar` : ''}</small></div>
    </div>
    <div class="lg-bar"><div style="width:${Math.round(frac * 100)}%"></div><span>${nextKey ? `${to - pts} pontos para ${DIVISIONS[nextKey].icon} ${DIVISIONS[nextKey].name}` : 'Divisão máxima!'}</span></div>
    <h4>Prêmios no fim da temporada</h4>
    <div class="lg-divs">${DIVISION_KEYS.map((k) => `<div class="${k === div ? 'on' : ''}"><b style="color:${DIVISIONS[k].color}">${DIVISIONS[k].icon} ${DIVISIONS[k].name}</b><small>${DIVISIONS[k].min}+ pts</small><span>${pearl(DIVISIONS[k].pearls)}</span></div>`).join('')}</div>
    <p class="shop-note">Pódio: mais ${PODIUM_PEARLS.join(', ')} pérolas para 1º, 2º e 3º. Pontos: criaturas (1 ou mais pela força; piratas valem 50% a mais), chefões, almirantes e o Kraken (${LEAGUE.boss}), capitães (${LEAGUE.pvp(5)}+), fortes (${LEAGUE.fort}), Brumas (${LEAGUE.brumas}), missões (${LEAGUE.mission}) e baús (${LEAGUE.chest}). Quem estiver fora do jogo na virada recebe o prêmio ao entrar.</p>
    <h4>Classificação</h4>
    ${top ? `<table><tr><th>#</th><th>Capitão</th><th>Divisão</th><th>Pontos</th></tr>${top}</table>` : '<p class="shop-note">Ninguém pontuou ainda nesta temporada.</p>'}
    ${regattaHtml(l)}
    <h4>Eventos (horário de Brasília)</h4>
    <div class="lg-events">${slots.map((s) => { const d = EVENTS[s.key], live = s.start <= now; return `<div class="${live ? 'live' : ''}" title="${esc(d.desc)}"><b>${hhmm(s.start)}</b> ${d.icon} ${d.name} <small>${live ? `agora · mais ${left(s.end - now)}` : `${d.minutes} min`}</small></div>`; }).join('')}</div>`;
  body.querySelector<HTMLButtonElement>('[data-rg]')?.addEventListener('click', (e) => {
    const a = (e.currentTarget as HTMLElement).dataset.rg as 'start' | 'stop';
    send({ type: 'regatta', action: a });
    if (a === 'start') $('win-liga').hidden = true; // a corrida começa: libera a tela
  });
}
