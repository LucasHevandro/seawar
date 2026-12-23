// Quadro de missões (janela) e acompanhamento na tela, abaixo da carta náutica.
// O servidor confere tudo; aqui só mostramos e enviamos aceitar, receber e abandonar.
import {
  DAILY, dailyCards, dailyDone, dailyGoals, dailyPearls, dailyText, FACTIONS, REP, repTier, MAX_ACTIVE_MISSIONS, MAX_LEVEL, MISSION_KEYS, MONSTERS, MONSTER_KEYS, SEA_NAMES, TESTS, goalText, levelCap, missionBlock, missionDef, openTest,
  COINS, DESIGNS, MASTERIES, MASTERY, MASTERY_SEAS, achGain, isMasterySea, masteryState, PASS, PASS_BATCHES, PASS_GOALS, PASS_MAX, PASS_STEPS, SEASONS, passOpen, passOpensAt, passPrize, passStep, passText, STORY_KEYS, storyNext, focusOf, suggestMission, tutorNext, visitSpot, testGoalText, testProgress, unlocksAt, xpAt,
  type MeSnap, type PassPrize, type SeasonKey, type MissionDef, type MissionKey, type MonsterKey, type StockKey,
} from '@seawar/shared';
import { leagueState } from './league.ts';
import { $live } from './dom.ts';
import { heading } from './rumo.ts';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = (id: string) => document.getElementById(id)!;
const NAMES = Object.fromEntries(MONSTER_KEYS.map((k) => [k, MONSTERS[k].name])) as Record<MonsterKey, string>;
const STOCK_LABEL: Record<StockKey, string> = { ferro: 'balas de ferro', corrente: 'corrente', brasa: 'brasa', peconha: 'peçonha', sangria: 'sangradoras', presa: 'presa', geada: 'geada', cinza: 'cinza viva', centelha: 'centelha', lastro: 'lastro', kit: 'kit', mina: 'mina', foguete: 'foguete', escudo: 'escudo',
  amuleto: 'amuleto', fumaca: 'fumaça', sino: 'sino das marés', gelo: 'gelo', polvora: 'pólvora', placa: 'placas', marujo: 'marujos', sabre: 'sabres', bilhete: 'bilhete', arpao: 'arpões', arpao_longo: 'arpões de corda longa', arpao_farpado: 'arpões farpados', arpao_obsidiana: 'arpões de obsidiana', remendo: 'remendos', medalhao: 'medalhão' };
const coin = (n: number) => `<span class="coin"></span> ${n}`;

function rewardHtml(d: MissionDef) {
  const extra = Object.entries(d.reward.stock ?? {}).map(([k, n]) => `${n} ${STOCK_LABEL[k as StockKey]}`);
  if (d.reward.pearls) extra.push(`${d.reward.pearls} pérolas`);
  if (d.reward.rep && d.faction) extra.push(`${d.reward.rep} de reputação`);
  return `<span class="m-reward">${coin(d.reward.gold)} · ${d.reward.xp} XP${extra.length ? ' · ' + extra.join(' · ') : ''}</span>`;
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

/** Diário: os capítulos já vividos, com o que se descobriu, e o capítulo aberto por cima. */
function storyHtml(me: MeSnap, row: (k: MissionKey) => string) {
  const next = storyNext(me.ms.done), past = STORY_KEYS.filter((k) => me.ms.done.includes(k));
  return `<div class="m-path open"><b>A luz roubada</b><small>${past.length} de ${STORY_KEYS.length} capítulos</small></div>
    ${next ? `<p class="m-tale">${missionDef(next).desc}</p>${row(next)}` : '<p class="m-tale">Fim da história. Obrigado por trazer a luz de volta, capitão.</p>'}
    ${past.length ? `<h4>Diário</h4>${past.reverse().map((k) => `<div class="m-tale"><b>${STORY_KEYS.indexOf(k) + 1}. <span>${missionDef(k).name}</span></b><br>${missionDef(k).fim}</div>`).join('')}` : ''}`;
}

/** Assinatura do que a janela mostra: só redesenha quando algo muda. */
let lastSig = '';
type MTab = 'historia' | 'dia' | 'temporada' | 'ativas' | 'livres' | 'presas' | 'cumpridas';
let mTab: MTab = 'livres';
/** Missão de facção só para quem já tem o respeito dela. */
const trusted = (me: MeSnap) => (k: MissionKey) => { const f = missionDef(k).faction; return !f || repTier(me.fr?.[f] ?? 0) >= REP.contracts; };
const suggestion = (me: MeSnap) => suggestMission(me.ms, me.lvl, trusted(me));
/** Ao abrir: mostra as ativas, se houver; senão, as do dia ou o que dá para aceitar. */
export function openMissions() { mTab = Object.keys(state.me?.ms.active ?? {}).length ? 'ativas' : state.me?.ms.day && dailyDone(state.me.ms.day) < DAILY.slots ? 'dia' : 'livres'; renderMissions(true); }

export function renderMissions(force = false) {
  const me = state.me;
  if (!me || $('win-missoes').hidden) return;
  const ss = season(me), sig = JSON.stringify([me.ms, me.lvl, me.xp, me.fr, ss?.key, me.lvl >= MAX_LEVEL && me.ach.by]);
  if (!force && sig === lastSig) return;
  lastSig = sig;
  const active = me.ms.active, nActive = Object.keys(active).length;
  const focus = focusOf(me.ms, me.xp), next = nActive ? null : suggestion(me);
  const row = (k: MissionKey) => {
    const d = missionDef(k), prog = active[k], done = me.ms.done.includes(k);
    const repLock = !!d.faction && repTier(me.fr?.[d.faction] ?? 0) < REP.contracts;
    const shut = missionBlock(k, me.lvl, me.ms.done), locked = !!shut || repLock;
    let btns = '';
    if (prog != null) {
      const ready = prog >= d.goal.count;
      btns = `<button class="shop-btn" data-m="claim" data-id="${k}" ${ready ? '' : 'disabled'}
                title="${ready ? '' : 'Ainda não cumprida'}">Receber</button>
              ${ready ? '' : focus === k ? '<span class="m-focus" title="A seta segue este objetivo">➤ Em destaque</span>' : `<button class="m-abandon m-follow" data-m="focus" data-id="${k}" title="Pôr em destaque: a seta passa a seguir esta missão">➤</button>`}
              <button class="m-abandon" data-m="abandon" data-id="${k}" title="Abandonar (perde o progresso)">✕</button>`;
    } else if (done) btns = '<span class="m-done">✔ Cumprida</span>';
    else if (locked) btns = `<span class="m-lock"${shut ? ` title="${shut}"` : ''}>🔒 ${shut ? `Nível ${d.level}` : REP.names[REP.contracts]}</span>`;
    else btns = `<button class="shop-btn" data-m="accept" data-id="${k}" ${nActive < MAX_ACTIVE_MISSIONS ? '' : 'disabled'}
                  title="${nActive >= MAX_ACTIVE_MISSIONS ? `No máximo ${MAX_ACTIVE_MISSIONS} ao mesmo tempo` : ''}">Aceitar</button>`;
    return `<div title="${d.desc.replace(/"/g, '&quot;')}" class="m-row${prog != null ? ' on' : ''}${locked && prog == null ? ' locked' : ''}${done ? ' done' : ''}">
      <div class="m-info"><b>${d.name}</b>${d.faction ? `<em class="faccao" title="Pede ser ${REP.names[REP.contracts]} da ${FACTIONS[d.faction].name}">${FACTIONS[d.faction].name}</em>` : d.repeat ? '<em>contrato</em>' : ''}
        <small class="m-goal">🎯 ${goalText(d.goal, NAMES, SEA_NAMES)}</small>
        ${prog != null ? bar(prog, d.goal.count) : ''}${rewardHtml(d)}</div>
      <div class="m-btns">${btns}</div></div>`;
  };
  const kind = (k: MissionKey): MTab => {
    const d = missionDef(k);
    if (active[k] != null) return 'ativas';
    if (me.ms.done.includes(k)) return 'cumpridas';
    return missionBlock(k, me.lvl) || (d.faction && repTier(me.fr?.[d.faction] ?? 0) < REP.contracts) ? 'presas' : 'livres';
  };
  const day = me.lvl >= DAILY.minLevel, pass = me.lvl >= PASS.minLevel; // antes disso, nem se fala nelas
  const TABS: [MTab, string, string][] = [
    ['historia', 'História', ''],
    ...(day ? [['dia', 'Do dia', '']] as [MTab, string, string][] : []),
    ...(pass ? [['temporada', 'Temporada', '']] as [MTab, string, string][] : []),
    ['ativas', 'Ativas', next ? 'Você está sem missão. Que tal esta?' : 'Nenhuma missão ativa. Aceite uma na aba Disponíveis.'],
    ['livres', 'Disponíveis', 'Nada disponível agora: suba de nível ou cumpra as ativas.'],
    ['cumpridas', 'Cumpridas', 'Nenhuma missão cumprida ainda.'],
  ];
  const of = (m: MTab) => MISSION_KEYS.filter((k) => (m === 'ativas' || !missionDef(k).fim) && kind(k) === m), list = mTab === 'historia' ? [] : of(mTab), later = MISSION_KEYS.map((k) => missionDef(k).level).filter((l) => l > me.lvl);
  const tale = list.filter((k) => missionDef(k).fim), story = list.filter((k) => !missionDef(k).fim && !missionDef(k).repeat && !missionDef(k).desafio), dares = list.filter((k) => missionDef(k).desafio), contracts = list.filter((k) => missionDef(k).repeat);
  $('missionsBody').innerHTML = `
    <div class="shop-status ok">Aceite, cumpra e receba em qualquer mar.
      <span class="gold">${nActive}/${MAX_ACTIVE_MISSIONS} ativas</span></div>
    ${pathHtml(me)}
    <div class="cl-tabs">${TABS.map(([m, n]) => `<button data-mtab="${m}" class="${m === mTab ? 'on' : ''}">${n}${m === 'temporada' ? (ss ? ` (${passStep(ss.pass?.pts ?? 0)}/${PASS_STEPS})` : '') : ` (${m === 'historia' ? `${STORY_KEYS.filter((k) => me.ms.done.includes(k)).length}/${STORY_KEYS.length}` : m === 'dia' ? `${me.ms.day ? dailyDone(me.ms.day) : 0}/${DAILY.slots}` : of(m).length})`}</button>`).join('')}</div>
    ${mTab === 'historia' ? storyHtml(me, row) : mTab === 'dia' ? dailyHtml(me) : mTab === 'temporada' ? seasonHtml(me) : list.length ? '' : `<p class="shop-note">${TABS.find(([m]) => m === mTab)![2]}</p>`}
    ${mTab === 'ativas' && next ? row(next) : ''}
    ${tale.length ? `<h4>História</h4>${tale.map(row).join('')}` : ''}
    ${story.length ? `<h4>Campanha</h4>${story.map(row).join('')}` : ''}
    ${dares.length ? `<h4>Desafios</h4>${dares.map(row).join('')}` : ''}
    ${contracts.length ? `<h4>Contratos (repetíveis)</h4>${contracts.map(row).join('')}` : ''}
    ${mTab === 'livres' && later.length ? `<p class="shop-note">Novas missões no nível ${Math.min(...later)}.</p>` : ''}`;
  $('missionsBody').querySelectorAll<HTMLButtonElement>('[data-mtab]').forEach((b) => { b.onclick = () => { mTab = b.dataset.mtab as MTab; renderMissions(true); }; });
  $('missionsBody').querySelectorAll<HTMLButtonElement>('[data-m]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.m === 'claim' && missionDef(b.dataset.id as MissionKey).fim) mTab = 'historia'; // o desfecho fica no diário
      if (b.dataset.m === 'focus') { send({ type: 'focus', id: b.dataset.id as MissionKey }); return; }
      send({ type: 'mission', action: b.dataset.m as 'accept' | 'claim' | 'abandon', id: b.dataset.id as MissionKey });
    };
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

