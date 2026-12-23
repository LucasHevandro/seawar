// Quadro de missões (janela) e acompanhamento na tela, abaixo da carta náutica.
// O servidor confere tudo; aqui só mostramos e enviamos aceitar, receber e abandonar.
import {
  DAILY, dailyCards, dailyDone, dailyGoals, dailyPearls, dailyText, FACTIONS, REP, repTier, MAX_ACTIVE_MISSIONS, MAX_LEVEL, MISSION_KEYS, MONSTERS, MONSTER_KEYS, SEA_NAMES, TESTS, goalText, levelCap, missionBlock, missionDef, openTest,
  STORY_KEYS, storyNext, visitSpot, testGoalText, testProgress, unlocksAt, xpAt,
  type MeSnap, type MissionDef, type MissionKey, type MonsterKey, type StockKey,
} from '@seawar/shared';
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

/** Caminho para o próximo nível: a barra de experiência e o Teste de Ascensão (o aberto ou o próximo). */
function pathHtml(me: MeSnap) {
  if (me.lvl >= MAX_LEVEL) return '<div class="m-path open"><b>Soberano dos Sete Mares</b><small>Você venceu todos os Testes de Ascensão. Os mares além das Cinzas estão abertos.</small></div>';
  const step = (ok: boolean, title: string, body: string) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✔' : '○'}</i><div><b>${title}</b>${body}</div></li>`;
  const tests = me.ms.tests ?? 0, test = openTest(me.xp, tests), next = TESTS[tests]!, prog = testProgress(next, me.ms);
  const have = me.xp - xpAt(me.lvl), need = xpAt(me.lvl + 1) - xpAt(me.lvl), opens = unlocksAt(next.level);
  const goals = test ? next.goals.map((g, i) => `<small>${testGoalText(g)}</small>${bar(prog[i]!, g.count)}`).join('')
    : `<small>${next.goals.map(testGoalText).join(' · ')}</small><small>Abre com a barra cheia no nível ${levelCap(tests)}</small>`;
  return `<div class="m-path${test ? ' open' : ''}"><b>Caminho para o nível ${me.lvl + 1}</b><ol>
    ${step(!!test, 'Experiência', bar(have, need))}
    ${step(false, `Teste de Ascensão do nível ${next.level}: ${next.name}`, `${test ? `<small>${next.desc}</small>` : ''}${goals}`)}</ol>
    <small>Prêmio: ${coin(next.reward.gold)} · ${next.reward.pearls} pérolas${opens.length ? `. Abre: ${opens.join(', ')}` : ''}</small></div>`;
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
type MTab = 'historia' | 'dia' | 'ativas' | 'livres' | 'presas' | 'cumpridas';
let mTab: MTab = 'livres';
/** Ao abrir: mostra as ativas, se houver; senão, o que dá para aceitar. */
export function openMissions() { mTab = Object.keys(state.me?.ms.active ?? {}).length ? 'ativas' : state.me?.ms.day && dailyDone(state.me.ms.day) < DAILY.slots ? 'dia' : 'livres'; renderMissions(true); }

export function renderMissions(force = false) {
  const me = state.me;
  if (!me || $('win-missoes').hidden) return;
  const sig = JSON.stringify([me.ms, me.lvl, me.xp, me.fr]);
  if (!force && sig === lastSig) return;
  lastSig = sig;
  const active = me.ms.active, nActive = Object.keys(active).length;
  const row = (k: MissionKey) => {
    const d = missionDef(k), prog = active[k], done = me.ms.done.includes(k);
    const repLock = !!d.faction && repTier(me.fr?.[d.faction] ?? 0) < REP.contracts;
    const shut = missionBlock(k, me.lvl, me.ms.done), locked = !!shut || repLock;
    let btns = '';
    if (prog != null) {
      const ready = prog >= d.goal.count;
      btns = `<button class="shop-btn" data-m="claim" data-id="${k}" ${ready ? '' : 'disabled'}
                title="${ready ? '' : 'Ainda não cumprida'}">Receber</button>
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
  const TABS: [MTab, string, string][] = [
    ['historia', 'História', ''],
    ['dia', 'Do dia', ''],
    ['ativas', 'Ativas', 'Nenhuma missão ativa. Aceite uma na aba Disponíveis.'],
    ['livres', 'Disponíveis', 'Nada disponível agora: suba de nível ou cumpra as ativas.'],
    ['presas', 'Bloqueadas', 'Nenhuma missão bloqueada.'],
    ['cumpridas', 'Cumpridas', 'Nenhuma missão cumprida ainda.'],
  ];
  const of = (m: MTab) => MISSION_KEYS.filter((k) => (m === 'ativas' || !missionDef(k).fim) && kind(k) === m), list = mTab === 'historia' ? [] : of(mTab);
  const tale = list.filter((k) => missionDef(k).fim), story = list.filter((k) => !missionDef(k).fim && !missionDef(k).repeat && !missionDef(k).desafio), dares = list.filter((k) => missionDef(k).desafio), contracts = list.filter((k) => missionDef(k).repeat);
  $('missionsBody').innerHTML = `
    <div class="shop-status ok">Aceite, cumpra e receba em qualquer mar.
      <span class="gold">${nActive}/${MAX_ACTIVE_MISSIONS} ativas</span></div>
    ${pathHtml(me)}
    <div class="cl-tabs">${TABS.map(([m, n]) => `<button data-mtab="${m}" class="${m === mTab ? 'on' : ''}">${n} (${m === 'historia' ? `${STORY_KEYS.filter((k) => me.ms.done.includes(k)).length}/${STORY_KEYS.length}` : m === 'dia' ? `${me.ms.day ? dailyDone(me.ms.day) : 0}/${DAILY.slots}` : of(m).length})</button>`).join('')}</div>
    ${mTab === 'historia' ? storyHtml(me, row) : mTab === 'dia' ? dailyHtml(me) : list.length ? '' : `<p class="shop-note">${TABS.find(([m]) => m === mTab)![2]}</p>`}
    ${tale.length ? `<h4>História</h4>${tale.map(row).join('')}` : ''}
    ${story.length ? `<h4>Campanha</h4>${story.map(row).join('')}` : ''}
    ${dares.length ? `<h4>Desafios</h4>${dares.map(row).join('')}` : ''}
    ${contracts.length ? `<h4>Contratos (repetíveis)</h4>${contracts.map(row).join('')}` : ''}`;
  $('missionsBody').querySelectorAll<HTMLButtonElement>('[data-mtab]').forEach((b) => { b.onclick = () => { mTab = b.dataset.mtab as MTab; renderMissions(true); }; });
  $('missionsBody').querySelectorAll<HTMLButtonElement>('[data-m]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.m === 'claim' && missionDef(b.dataset.id as MissionKey).fim) mTab = 'historia'; // o desfecho fica no diário
      send({ type: 'mission', action: b.dataset.m as 'accept' | 'claim' | 'abandon', id: b.dataset.id as MissionKey });
    };
  });
}

/** Lista curta das missões ativas, sempre visível. */
let lastTrack = '';
export function updateMissionTracker() {
  const me = state.me, el = $('missionTracker');
  if (!me) return;
  const keys = Object.keys(me.ms.active) as MissionKey[];
  const test = openTest(me.xp, me.ms.tests), pct = Math.floor(xpPart(me) * 100), ended = me.lvl >= MAX_LEVEL;
  const sig = JSON.stringify([me.ms, me.lvl, pct]);
  if (sig === lastTrack) return;
  lastTrack = sig;
  $('missionPanel').hidden = ended && keys.length === 0 && !(me.ms.day && dailyDone(me.ms.day) < DAILY.slots);
  const steps = test ? testProgress(test, me.ms) : [];
  const goal = ended ? '' : test
    ? `<div class="t-row t-path ok"><b>Teste de Ascensão</b><span>nível ${test.level}</span></div>${test.goals.map((g, i) => `<div class="t-row${steps[i]! >= g.count ? ' ok' : ''}"><b>${testGoalText(g)}</b><span>${steps[i]}/${g.count}</span></div>`).join('')}`
    : `<div class="t-row t-path"><b>Nível ${me.lvl}</b><span>XP ${pct}%</span></div>`;
  const day = me.ms.day, nDay = day ? dailyDone(day) : 0;
  const daily = day && nDay < DAILY.slots ? `<div class="t-row"><b>Missões do dia</b><span>${nDay}/${DAILY.slots}</span></div>` : '';
  el.innerHTML = goal + daily + keys.map((k) => {
    const d = missionDef(k), p = me.ms.active[k]!, ok = p >= d.goal.count;
    return `<div class="t-row${ok ? ' ok' : ''}"><b>${d.name}</b><span>${ok ? '✔ pronta: receba' : `${p}/${d.goal.count}`}</span></div>`;
  }).join('');
}

