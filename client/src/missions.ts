// Janela Missões (quadro com lista e detalhes, missões do dia, temporada e histórico) e acompanhamento na tela.
// O servidor confere tudo; aqui só mostramos e enviamos aceitar, receber e abandonar.
import {
  DAILY, dailyCards, dailyDone, dailyGoals, dailyPearls, dailyText, FACTIONS, REP, repTier, MAX_ACTIVE_MISSIONS, MAX_LEVEL, MISSION_KEYS, MONSTERS, MONSTER_KEYS, SEA_NAMES, TESTS, goalText, levelCap, missionBlock, missionDef, openTest,
  COINS, DESIGNS, MASTERIES, MASTERY, MASTERY_SEAS, achGain, isMasterySea, masteryState, PASS, PASS_BATCHES, PASS_GOALS, PASS_MAX, PASS_STEPS, SEASONS, passOpen, passOpensAt, passPrize, passStep, passText, STORY_KEYS, focusOf, suggestMission, tutorNext, visitSpot, testGoalText, testProgress, unlocksAt, xpAt,
  type MeSnap, type PassPrize, type SeasonKey, type MissionDef, type MissionKey, type MonsterKey, type StockKey,
} from '@seawar/shared';
import { leagueState } from './league.ts';
import { $live } from './dom.ts';
import { heading } from './rumo.ts';
import { send } from './net.ts';
import { state } from './state.ts';
import { cena } from './cenas.ts';
import { itemIcon } from './figuras.ts';
import { t } from './i18n.ts';
import { openWindow } from './ui.ts';

const $ = (id: string) => document.getElementById(id)!;
const NAMES = Object.fromEntries(MONSTER_KEYS.map((k) => [k, MONSTERS[k].name])) as Record<MonsterKey, string>;
const STOCK_LABEL: Record<StockKey, string> = { ferro: 'balas de ferro', corrente: 'corrente', brasa: 'brasa', peconha: 'peçonha', sangria: 'sangradoras', presa: 'presa', geada: 'geada', cinza: 'cinza viva', centelha: 'centelha', lastro: 'lastro', kit: 'kit', mina: 'mina', foguete: 'foguete', escudo: 'escudo',
  amuleto: 'amuleto', fumaca: 'fumaça', sino: 'sino das marés', gelo: 'gelo', polvora: 'pólvora', placa: 'placas', marujo: 'marujos', sabre: 'sabres', bilhete: 'bilhete', arpao: 'arpões', arpao_longo: 'arpões de corda longa', arpao_farpado: 'arpões farpados', arpao_obsidiana: 'arpões de obsidiana', remendo: 'remendos', medalhao: 'medalhão' };
const coin = (n: number) => `<span class="coin"></span> ${n}`;

/** Prêmios em quadrinhos: figura, quantidade e o nome ao passar o mouse. */
function rewardHtml(d: MissionDef) {
  const tile = (icon: string, n: number, name: string) => `<div class="ms-prize" title="${name}"><span>${icon}</span><b>${n.toLocaleString('pt-BR')}</b><small>${name}</small></div>`;
  const r = d.reward, out = [tile('<span class="coin"></span>', r.gold, 'ouro'), tile('⭐', r.xp, 'experiência')];
  if (r.pearls) out.push(tile('<span class="pearl"></span>', r.pearls, 'pérolas'));
  for (const [k, n] of Object.entries(r.stock ?? {}) as [StockKey, number][]) out.push(tile(itemIcon(k), n, STOCK_LABEL[k]));
  if (r.rep && d.faction) out.push(tile('🤝', r.rep, 'reputação'));
  return `<div class="ms-prizes">${out.join('')}</div>`;
}
const bar = (cur: number, max: number) =>
  `<div class="m-bar"><i style="width:${Math.min(100, Math.round(cur / max * 100))}%"></i><span>${cur}/${max}</span></div>`;

/** Quanto da barra do nível já encheu, de 0 a 1. */
export const xpPart = (me: MeSnap) => (me.lvl >= MAX_LEVEL ? 1 : Math.max(0, Math.min(1, (me.xp - xpAt(me.lvl)) / (xpAt(me.lvl + 1) - xpAt(me.lvl)))));

/** Depois do nível 40: o grau de maestria em cada mar além das Cinzas. */
function masteryHtml(me: MeSnap) {
  const seas = MASTERY_SEAS.map((k) => {
    const { rank, have, need } = masteryState(k, me.ach.by), next = MASTERIES[k].gains.find((g) => g.at > rank);
    return `<li class="${need ? '' : 'ok'}"><div><b>${SEA_NAMES[k]}</b><small>Grau ${rank} de ${MASTERY.max}</small>${bar(need ? have : 1, need || 1).replace('1/1', '✔')}
      ${rank ? `<small>Neste mar: +${Math.round(rank * MASTERY.sea * 100)}% de dano e -${Math.round(rank * MASTERY.sea * 100)}% de dano sofrido</small>` : ''}
      ${next ? `<small>Para sempre no grau ${next.at}: ${achGain({ bonus: next.bonus })}</small>` : ''}</div></li>`;
  }).join('');
  return `<div class="m-path open"><b>Soberano dos Sete Mares</b><small>Agora a carreira segue nos mares além das Cinzas: cada caçada neles soma maestria, e cada grau paga pérolas e dobrões.</small><ol class="m-seas">${seas}</ol></div>`;
}
/** Maestria do mar em que o capitão está (null = nível abaixo do 40 ou outro mar). */
export function seaMastery(me: MeSnap) {
  return me.lvl >= MAX_LEVEL && isMasterySea(state.mapKey) ? masteryState(state.mapKey, me.ach.by) : null;
}

/** Caminho para o próximo nível: a barra de experiência e o Teste de Ascensão (o aberto ou o próximo). */
function pathHtml(me: MeSnap) {
  if (me.lvl >= MAX_LEVEL) return masteryHtml(me);
  const step = (ok: boolean, title: string, body: string) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✔' : '○'}</i><div><b>${title}</b>${body}</div></li>`;
  const tests = me.ms.tests ?? 0, test = openTest(me.xp, tests), next = TESTS[tests]!, prog = testProgress(next, me.ms);
  const have = me.xp - xpAt(me.lvl), need = xpAt(me.lvl + 1) - xpAt(me.lvl), opens = unlocksAt(next.level);
  const goals = test ? next.goals.map((g, i) => `<small>${testGoalText(g)}</small>${bar(prog[i]!, g.count)}`).join('')
    : `<small>${next.goals.map(testGoalText).join(' · ')}</small><small>Abre com a barra cheia no nível ${levelCap(tests)}</small>`;
  return `<div class="m-path${test ? ' open' : ''}"><b>Caminho para o nível ${me.lvl + 1}</b><ol>
    ${step(!!test, 'Experiência', bar(have, need))}
    ${!test && me.lvl < levelCap(tests) ? '' : step(false, `Teste de Ascensão do nível ${next.level}: ${next.name}`, `${test ? `<small>${next.desc}</small>` : ''}${goals}`)}</ol>
    ${!test && me.lvl < levelCap(tests) ? '' : `<small>Prêmio: ${coin(next.reward.gold)} · ${next.reward.pearls} pérolas${opens.length ? `. Abre: ${opens.join(', ')}` : ''}</small>`}</div>`;
}

/** As três missões do dia: contam e pagam sozinhas, então não têm botão. */
function dailyHtml(me: MeSnap) {
  const day = me.ms.day;
  if (!day) return `<p class="shop-note">As missões do dia começam no nível ${DAILY.minLevel}.</p>`;
  const n = dailyDone(day), pearls = dailyPearls(day.lvl), cards = dailyCards(day.lvl), all = n >= DAILY.slots;
  const row = (name: string, cur: number, max: number, prize: string) => `<div class="m-row${cur >= max ? '' : ' on'}"><div class="m-info"><b>${name}</b>${bar(cur, max)}<span class="m-reward">${prize}</span></div>
    <div class="m-btns">${cur >= max ? '<span class="m-done">✔ Paga</span>' : ''}</div></div>`;
  return `<p class="shop-note">Contam sozinhas, em qualquer ordem, e pagam na hora. Trocam à meia-noite de Brasília.</p>
    ${dailyGoals(day.d, day.lvl).map((g, i) => row(dailyText(g, SEA_NAMES), day.p[i] ?? 0, g.count, `<span class="pearl"></span> ${pearls}`)).join('')}
    <h4>Prêmio das três</h4>
    ${row(all ? 'Dia completo' : 'Cumpra as três hoje', n, DAILY.slots, `<span class="pearl"></span> ${pearls * DAILY.allMul}${cards ? ` · ${cards} cartas náuticas` : ''}`)}`;
}

/** Temporada no ar e o passe do capitão nela, se já abriu. */
function season(me: MeSnap) {
  const now = leagueState.events.season?.active, pass = me.ms.pass;
  return now ? { ...now, pass: pass?.k === now.key ? pass : undefined } : null;
}
const brDate = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
const PASS_STOCK: Partial<Record<StockKey, string>> = { kit: 'kits de reparo', geada: 'balas de geada', sangria: 'balas sangradoras', brasa: 'balas de brasa', peconha: 'balas de peçonha' };
/** Um prêmio do passe: ícone, quantidade e o nome por extenso. */
function prizeOf(g: PassPrize, k: SeasonKey): [string, string, string] {
  if (g.kind === 'design') { const d = DESIGNS[SEASONS[k].design].name; return ['🎨', 'Design', d]; }
  if (g.kind === 'pearls') return ['<span class="pearl"></span>', String(g.n), 'pérolas'];
  if (g.kind === 'cards') return ['🗺', String(g.n), 'cartas náuticas'];
  if (g.kind === 'stock') return ['📦', String(g.n), PASS_STOCK[g.item] ?? STOCK_LABEL[g.item]];
  const c = g.kind === 'dobrao' ? 'dobrao' : SEASONS[k].coin;
  return [`<span class="obsidian coin-${c}"></span>`, String(g.n), COINS[c].name[1]];
}
/** Passe da temporada: os degraus com os prêmios e as missões, leva por leva. Tudo conta e paga sozinho. */
function seasonHtml(me: MeSnap) {
  const ss = season(me);
  if (!ss) {
    const next = leagueState.events.season?.next;
    return `<p class="shop-note">Nenhuma temporada no ar agora.</p>${next ? `<p class="shop-note">A próxima: ${SEASONS[next.key].name}, em ${brDate(next.start)}.</p>` : ''}`;
  }
  const d = SEASONS[ss.key], pass = ss.pass, now = Date.now();
  const head = `<b>${d.icon} <span>${d.name}</span></b><small>Até ${brDate(ss.end - 1)}</small>`;
  if (!pass) return `<div class="m-path open">${head}</div><p class="shop-note">O passe da temporada abre no nível ${PASS.minLevel}.</p>`;
  const at = passStep(pass.pts), full = at >= PASS_STEPS;
  const steps = Array.from({ length: PASS_STEPS }, (_, i) => {
    const [icon, n, name] = prizeOf(passPrize(ss.key, i, me.lvl), ss.key);
    return `<li class="${i < pass.n ? 'ok' : i === at ? 'now' : ''}"><em>${i + 1}</em><b>${icon} ${n}</b><small>${name}</small></li>`;
  }).join('');
  const batches = Array.from({ length: PASS_BATCHES }, (_, b) => {
    const first = b * PASS.batchSize, open = passOpen(ss.key, first, now);
    const rows = PASS_GOALS.slice(first, first + PASS.batchSize).map((g, j) => {
      const cur = pass.p[first + j] ?? 0, ok = cur >= g.count;
      return `<div class="m-row${ok ? '' : ' on'}"><div class="m-info"><b>${passText(g, ss.key)}</b>${bar(cur, g.count)}</div><div class="m-btns">${ok ? '<span class="m-done">✔ Cumprida</span>' : `<span class="m-reward">${PASS.goal} pontos</span>`}</div></div>`;
    }).join('');
    return `<h4>Leva ${b + 1}</h4>${open ? rows : `<p class="shop-note">🔒 Abre em ${brDate(passOpensAt(ss.key, b, now))}</p>`}`;
  }).join('');
  return `<div class="m-path open">${head}
      <small>${full ? 'Passe completo. Bons ventos até a próxima temporada!' : `Degrau ${at} de ${PASS_STEPS}`}</small>${bar(full ? PASS_MAX : pass.pts - at * PASS.step, full ? PASS_MAX : PASS.step)}</div>
    <ol class="m-pass">${steps}</ol>
    <p class="shop-note">De graça para todos: conta e paga sozinho. Cada missão do dia dá ${PASS.daily} pontos, e cada criatura da temporada, ${PASS.boss}. O que não for alcançado até o fim se perde.</p>
    ${batches}`;
}

/** Lugares que as missões ativas mandam visitar neste mar. */
export const visitSpots = () => (Object.entries(state.me?.ms.active ?? {}) as [MissionKey, number][]).flatMap(([k, n]) => visitSpot(k, n, state.mapKey) ?? []);

/** Diário: os capítulos já vividos, com o que se descobriu. */
function storyHtml(me: MeSnap) {
  const past = STORY_KEYS.filter((k) => me.ms.done.includes(k));
  return `<p class="nv-lead"><b>A luz roubada</b> · ${past.length} de ${STORY_KEYS.length} capítulos</p>
    ${past.length === STORY_KEYS.length ? '<p class="m-tale">Fim da história. Obrigado por trazer a luz de volta, capitão.</p>' : ''}
    ${past.length ? past.reverse().map((k) => `<div class="m-tale"><b>${STORY_KEYS.indexOf(k) + 1}. <span>${missionDef(k).name}</span></b><br>${missionDef(k).fim}</div>`).join('') : '<p class="nv-note">O diário começa quando você cumprir o primeiro capítulo da história.</p>'}`;
}

// ---------- o que a janela lembra ----------
/** Assinatura do que a janela mostra: só redesenha quando algo muda. */
let lastSig = '';
type Kind = 'historia' | 'campanha' | 'desafio' | 'contrato';
const KINDS: [Kind, string, string][] = [['historia', '📖', 'História'], ['campanha', '🧭', 'Campanha'], ['desafio', '☠', 'Desafios'], ['contrato', '📜', 'Contratos']];
const kindOf = (k: MissionKey): Kind => { const d = missionDef(k); return d.fim ? 'historia' : d.desafio ? 'desafio' : d.repeat ? 'contrato' : 'campanha'; };
const KIND_NAME: Record<Kind, string> = { historia: 'Capítulo da história', campanha: 'Missão de campanha', desafio: 'Desafio', contrato: 'Contrato: pode ser refeito' };
const hiddenKinds = new Set<Kind>();
let onlyOpen = true;
/** O que está aberto na coluna da direita: uma missão ou o caminho para o próximo nível. */
let pick: MissionKey | 'caminho' | null = null;
type HTab = 'ativas' | 'concluidas' | 'canceladas' | 'diario';
let hTab: HTab = 'ativas';

/** Missão de facção só para quem já tem o respeito dela. */
const trusted = (me: MeSnap) => (k: MissionKey) => { const f = missionDef(k).faction; return !f || repTier(me.fr?.[f] ?? 0) >= REP.contracts; };
const suggestion = (me: MeSnap) => suggestMission(me.ms, me.lvl, trusted(me));
/** Por que ainda não dá para aceitar (vazio = dá). */
const shutBy = (me: MeSnap, k: MissionKey) => missionBlock(k, me.lvl, me.ms.done) ?? (trusted(me)(k) ? '' : `Pede ser ${REP.names[REP.contracts]} da ${FACTIONS[missionDef(k).faction!].name}.`);
/** O que faz mais sentido mostrar: pronta para receber, em destaque, ativa, sugerida. */
function bestPick(me: MeSnap): MissionKey | 'caminho' {
  const on = Object.keys(me.ms.active) as MissionKey[], focus = focusOf(me.ms, me.xp);
  return on.find((k) => me.ms.active[k]! >= missionDef(k).goal.count) ?? (focus === 'teste' ? 'caminho' : focus) ?? on[0] ?? suggestion(me) ?? 'caminho';
}
/** Ao abrir a janela, em qualquer aba. */
export function openMissions() { if (state.me) pick = bestPick(state.me); renderMissions(true); }

// ---------- quadro: lista e detalhes ----------
function boardHtml(me: MeSnap) {
  const active = me.ms.active, on = Object.keys(active) as MissionKey[], focus = focusOf(me.ms, me.xp);
  if (!pick || (pick !== 'caminho' && active[pick] == null && me.ms.done.includes(pick))) pick = bestPick(me);
  const rest = MISSION_KEYS.filter((k) => active[k] == null && !me.ms.done.includes(k) && !hiddenKinds.has(kindOf(k)));
  const free = rest.filter((k) => !shutBy(me, k)), shut = rest.filter((k) => shutBy(me, k)).sort((a, b) => missionDef(a).level - missionDef(b).level);
  const order = KINDS.map(([k]) => k), list = [...free.sort((a, b) => order.indexOf(kindOf(a)) - order.indexOf(kindOf(b)) || missionDef(a).level - missionDef(b).level), ...(onlyOpen ? [] : shut)];
  const row = (k: MissionKey) => {
    const d = missionDef(k), prog = active[k], ready = prog != null && prog >= d.goal.count, locked = prog == null && !!shutBy(me, k);
    return `<button class="ms-row${pick === k ? ' on' : ''}${ready ? ' ready' : ''}${locked ? ' locked' : ' free'}" data-mpick="${k}"><span class="ms-ico">${KINDS.find(([x]) => x === kindOf(k))![1]}</span>
      <span class="ms-txt"><b>${d.name}</b><small>${ready ? '✔ pronta: receba' : prog != null ? `${prog}/${d.goal.count}` : `Nível ${d.level}`}</small></span>${focus === k && !ready ? '<i title="A seta segue este objetivo">➤</i>' : locked ? '<i>🔒</i>' : ''}</button>`;
  };
  const test = openTest(me.xp, me.ms.tests), end = me.lvl >= MAX_LEVEL;
  const later = shut.length ? missionDef(shut[0]!).level : 0;
  return `<section class="ms-list"><h4>Missões ativas <small>${on.length}/${MAX_ACTIVE_MISSIONS}</small></h4><div class="ms-active">
      <button class="ms-row${pick === 'caminho' ? ' on' : ''}${test ? ' ready' : ''}" data-mpick="caminho"><span class="ms-ico">🎖</span><span class="ms-txt"><b>${end ? 'Maestria dos mares' : test ? 'Teste de Ascensão' : `Caminho para o nível ${me.lvl + 1}`}</b><small>${end ? 'nível máximo' : test ? `nível ${test.level}` : `XP ${Math.floor(xpPart(me) * 100)}%`}</small></span></button>
      ${on.map(row).join('')}</div>
    <h4>Quadro de avisos</h4><div class="ms-kinds">${KINDS.map(([k, ic, n]) => `<button data-mkind="${k}" class="${hiddenKinds.has(k) ? '' : 'on'}" aria-pressed="${!hiddenKinds.has(k)}" title="${n}">${ic}</button>`).join('')}</div>
    <label class="ms-only"><input type="checkbox" id="msOnly" ${onlyOpen ? 'checked' : ''}> <span>Só as que posso aceitar</span></label>
    <div class="ms-rows" data-keep="mlist">${list.map(row).join('') || '<p class="nv-note">Nada aqui agora: suba de nível, cumpra as ativas ou ligue outros tipos.</p>'}${onlyOpen && later > me.lvl ? `<p class="nv-note">Novas missões no nível ${later}.</p>` : ''}</div></section>
    <section class="ms-info">${pick === 'caminho' ? `<div class="ms-scroll" data-keep="mdet">${pathHtml(me)}</div>${test && focus !== 'teste' ? '<button class="shop-btn nv-btn wide" data-m="focus" data-id="teste">Pôr em destaque</button>' : ''}` : detailHtml(me, pick, on.length, focus === pick)}</section>`;
}
function detailHtml(me: MeSnap, k: MissionKey, nActive: number, focused: boolean) {
  const d = missionDef(k), prog = me.ms.active[k], on = prog != null, ready = on && prog >= d.goal.count, shut = on ? '' : shutBy(me, k), full = !on && nActive >= MAX_ACTIVE_MISSIONS;
  const big = (act: string, label: string, off = false) => `<button class="shop-btn nv-btn go wide ms-go" data-m="${act}" data-id="${k}" ${off ? 'disabled' : ''}>${label}</button>`;
  return `<h3>${d.name}</h3><p class="ms-kind">${KIND_NAME[kindOf(k)]}${d.faction ? ` · <span>${FACTIONS[d.faction].name}</span>` : ''}</p>
    <div class="ms-scroll" data-keep="mdet"><p class="ms-desc">${d.desc}</p>
      <h5>Objetivo</h5><p class="ms-goal">🎯 <span>${goalText(d.goal, NAMES, SEA_NAMES)}</span></p>${bar(prog ?? 0, d.goal.count)}
      <h5>Recompensa garantida</h5>${rewardHtml(d)}</div>
    ${shut ? `<p class="ms-shut">🔒 <span>${shut}</span></p>` : full ? `<p class="ms-shut">No máximo ${MAX_ACTIVE_MISSIONS} missões ao mesmo tempo.</p>` : ''}
    ${on ? `${ready ? big('claim', 'Receber') : focused ? '<p class="ms-shut">➤ <span>Em destaque: a seta segue este objetivo.</span></p>' : `<button class="shop-btn nv-btn wide" data-m="focus" data-id="${k}">Pôr em destaque</button>`}
      ${ready ? '' : `<button class="shop-btn nv-btn red wide" data-m="abandon" data-id="${k}">Abandonar missão</button>`}` : big('accept', 'Aceitar missão', !!shut || full)}`;
}

// ---------- histórico ----------
function historyHtml(me: MeSnap) {
  const log = me.ms.log ?? [], when = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const ended = log.filter((x) => !x.x), known = new Set(ended.map((x) => x.k));
  const rows: Record<Exclude<HTab, 'diario'>, [MissionKey, number | undefined][]> = {
    ativas: (Object.keys(me.ms.active) as MissionKey[]).map((k) => [k, me.ms.at?.[k]]),
    // as cumpridas antes de o histórico existir ficam no fim, sem data
    concluidas: [...ended.map((x): [MissionKey, number] => [x.k, x.t]), ...me.ms.done.filter((k) => !known.has(k)).reverse().map((k): [MissionKey, undefined] => [k, undefined])],
    canceladas: log.filter((x) => x.x).map((x) => [x.k, x.t]),
  };
  const tabs: [HTab, string][] = [['ativas', 'Ativas'], ['concluidas', 'Concluídas'], ['canceladas', 'Canceladas'], ['diario', 'Diário da história']];
  const table = (list: [MissionKey, number | undefined][]) => list.length ? `<table class="ms-table"><thead><tr><th>Nome da missão</th><th>Tipo</th><th>${hTab === 'ativas' ? 'Aceita em' : hTab === 'concluidas' ? 'Concluída em' : 'Cancelada em'}</th></tr></thead><tbody>${list.map(([k, t]) => `<tr><td>${missionDef(k).name}</td><td>${KINDS.find(([x]) => x === kindOf(k))![2]}</td><td>${when(t)}</td></tr>`).join('')}</tbody></table>`
    : `<p class="nv-note">${hTab === 'ativas' ? 'Nenhuma missão ativa.' : hTab === 'concluidas' ? 'Nenhuma missão cumprida ainda.' : 'Nenhuma missão cancelada.'}</p>`;
  return `<section class="ms-wide"><div class="nv-sub four">${tabs.map(([k, n]) => `<button data-mhist="${k}" class="${k === hTab ? 'on' : ''}">${n}</button>`).join('')}</div><div class="ms-scroll" data-keep="mhist">${hTab === 'diario' ? storyHtml(me) : table(rows[hTab])}</div></section>`;
}

export function renderMissions(force = false) {
  const me = state.me, win = $('win-missoes');
  if (!me || win.hidden) return;
  const tab = win.dataset.tab, ss = season(me), sig = JSON.stringify([tab, me.ms, me.lvl, me.xp, me.fr, ss?.key, me.lvl >= MAX_LEVEL && me.ach.by]);
  if (!force && sig === lastSig) return;
  lastSig = sig;
  const body = $('missionsBody'), keep = [...body.querySelectorAll<HTMLElement>('[data-keep]')].map((el) => [el.dataset.keep!, el.scrollTop] as const);
  const wide = (html: string) => `<section class="ms-wide"><div class="ms-scroll" data-keep="mwide">${html}</div></section>`;
  body.innerHTML = `<div class="nv ms"><aside class="nv-pre">${cena('quadro')}</aside><div class="nv-main"><div class="ms-cols">${tab === 'diarias' ? wide(dailyHtml(me)) : tab === 'temporada' ? wide(seasonHtml(me)) : tab === 'historico' ? historyHtml(me) : boardHtml(me)}</div></div></div>`;
  for (const [k, y] of keep) { const el = body.querySelector<HTMLElement>(`[data-keep="${k}"]`); if (el) el.scrollTop = y; }
}

export function initMissions() {
  const body = $('missionsBody');
  body.addEventListener('change', (e) => { const el = e.target as HTMLInputElement; if (el.id === 'msOnly') { onlyOpen = el.checked; renderMissions(true); } });
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'), d = b?.dataset;
    if (!b || !d || b.disabled) return;
    if (d.mpick) { pick = d.mpick as MissionKey | 'caminho'; body.querySelector('[data-keep="mdet"]')?.scrollTo(0, 0); }
    else if (d.mhist) hTab = d.mhist as HTab;
    else if (d.mkind) { const k = d.mkind as Kind; if (!hiddenKinds.delete(k)) hiddenKinds.add(k); }
    else if (d.m) {
      const id = d.id as MissionKey;
      if (d.m === 'focus') { send({ type: 'focus', id: d.id as MissionKey | 'teste' }); return; }
      if (d.m === 'abandon' && (state.me!.ms.active[id] ?? 0) > 0 && !confirm(`${t('Abandonar esta missão? O progresso dela se perde.')} ${t(missionDef(id).name)}`)) return;
      send({ type: 'mission', action: d.m as 'accept' | 'claim' | 'abandon', id });
      if (d.m === 'claim' && missionDef(id).fim) { hTab = 'diario'; openWindow('historico'); } // o desfecho fica no diário
      return;
    } else return;
    renderMissions(true);
  });
}

/** Lista curta das missões ativas, sempre visível. */
let lastTrack = '';
export function updateMissionTracker() {
  const me = state.me, el = $('missionTracker');
  if (!me) return;
  const keys = Object.keys(me.ms.active) as MissionKey[], focus = focusOf(me.ms, me.xp), next = keys.length || tutorNext(me.ms.tut) && !me.ms.tut!.off ? null : suggestion(me);
  const way = heading(), hint = $('focusHint');
  if (hint) $live('focusHint').textContent = way?.text ?? '';
  const test = openTest(me.xp, me.ms.tests), pct = Math.floor(xpPart(me) * 100), ended = me.lvl >= MAX_LEVEL;
  const ss = season(me), nPass = passStep(ss?.pass?.pts ?? 0), going = !!ss?.pass && nPass < PASS_STEPS;
  const mast = seaMastery(me), sig = JSON.stringify([me.ms, me.lvl, pct, ss?.key, mast, focus, next]);
  if (sig === lastTrack) return;
  lastTrack = sig;
  $('missionPanel').hidden = ended && keys.length === 0 && !next && !(me.ms.day && dailyDone(me.ms.day) < DAILY.slots) && !going && !mast;
  const steps = test ? testProgress(test, me.ms) : [], hintRow = '<div class="t-hint" id="focusHint"></div>';
  const goal = ended ? (mast ? `<div class="t-row t-path"><b>Maestria</b><span>grau ${mast.rank}${mast.need ? ` · ${mast.have}/${mast.need}` : ''}</span></div>` : '') : test
    ? `<div class="t-row t-path ok${focus === 'teste' ? ' focus' : ''}" data-focus="teste"><b>Teste de Ascensão</b><span>nível ${test.level}</span></div>${test.goals.map((g, i) => `<div class="t-row t-goal${steps[i]! >= g.count ? ' ok' : ''}${focus === 'teste' ? ' focus' : ''}"><b>${testGoalText(g)}</b><span>${steps[i]}/${g.count}</span></div>`).join('')}${focus === 'teste' ? hintRow : ''}`
    : `<div class="t-row t-path"><b>Nível ${me.lvl}</b><span>XP ${pct}%</span></div>`;
  const day = me.ms.day, nDay = day ? dailyDone(day) : 0;
  const daily = day && nDay < DAILY.slots ? `<div class="t-row"><b>Missões do dia</b><span>${nDay}/${DAILY.slots}</span></div>` : '';
  const pass = going ? `<div class="t-row"><b>Passe da temporada</b><span>${nPass}/${PASS_STEPS}</span></div>` : '';
  el.innerHTML = goal + daily + pass + keys.map((k) => {
    const d = missionDef(k), p = me.ms.active[k]!, ok = p >= d.goal.count;
    return `<div class="t-row${ok ? ' ok' : ''}${focus === k ? ' focus' : ''}"${ok ? '' : ` data-focus="${k}"`} title="${ok ? 'Abre a janela Missões' : focus === k ? 'A seta segue este objetivo' : 'Clique: pôr em destaque'}"><b>${d.name}</b><span>${ok ? '✔ pronta: receba' : `${p}/${d.goal.count}`}</span></div>${focus === k ? hintRow : ''}`;
  }).join('') + (next ? `<div class="t-next"><small>Sugestão</small><b>${missionDef(next).name}</b><button data-take="${next}">Aceitar</button></div>` : '');
  if (way && $('focusHint')) $('focusHint').textContent = way.text;
}

