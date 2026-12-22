// Quadro de missões (janela) e acompanhamento na tela, abaixo da carta náutica.
// O servidor confere tudo; aqui só mostramos e enviamos aceitar, receber e abandonar.
import {
  FACTIONS, REP, repTier, MAX_ACTIVE_MISSIONS, MISSION_KEYS, MONSTERS, MONSTER_KEYS, goalText, missionDef,
  type MissionDef, type MissionKey, type MonsterKey, type StockKey,
} from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';

const $ = (id: string) => document.getElementById(id)!;
const NAMES = Object.fromEntries(MONSTER_KEYS.map((k) => [k, MONSTERS[k].name])) as Record<MonsterKey, string>;
const STOCK_LABEL: Record<StockKey, string> = { corrente: 'corrente', brasa: 'brasa', peconha: 'peçonha', sangria: 'sangradoras', presa: 'presa', geada: 'geada', centelha: 'centelha', lastro: 'lastro', kit: 'kit', mina: 'mina', foguete: 'foguete', escudo: 'escudo',
  amuleto: 'amuleto', fumaca: 'fumaça', sino: 'sino das marés', gelo: 'gelo', polvora: 'pólvora', placa: 'placas', marujo: 'marujos', sabre: 'sabres', bilhete: 'bilhete', arpao: 'arpões', medalhao: 'medalhão' };
const coin = (n: number) => `<span class="coin"></span> ${n}`;

function rewardHtml(d: MissionDef) {
  const extra = Object.entries(d.reward.stock ?? {}).map(([k, n]) => `${n} ${STOCK_LABEL[k as StockKey]}`);
  if (d.reward.pearls) extra.push(`${d.reward.pearls} pérolas`);
  if (d.reward.rep && d.faction) extra.push(`${d.reward.rep} de reputação`);
  return `<span class="m-reward">${coin(d.reward.gold)} · ${d.reward.xp} XP${extra.length ? ' · ' + extra.join(' · ') : ''}</span>`;
}
const bar = (cur: number, max: number) =>
  `<div class="m-bar"><i style="width:${Math.round(cur / max * 100)}%"></i><span>${cur}/${max}</span></div>`;

/** Assinatura do que a janela mostra: só redesenha quando algo muda. */
let lastSig = '';
type MTab = 'ativas' | 'livres' | 'presas' | 'cumpridas';
let mTab: MTab = 'livres';
/** Ao abrir: mostra as ativas, se houver; senão, o que dá para aceitar. */
export function openMissions() { mTab = Object.keys(state.me?.ms.active ?? {}).length ? 'ativas' : 'livres'; renderMissions(true); }

export function renderMissions(force = false) {
  const me = state.me;
  if (!me || $('win-missoes').hidden) return;
  const sig = JSON.stringify([me.ms, me.lvl, me.port, me.fr]);
  if (!force && sig === lastSig) return;
  lastSig = sig;
  const inPort = me.port === 1, active = me.ms.active, nActive = Object.keys(active).length;
  const row = (k: MissionKey) => {
    const d = missionDef(k), prog = active[k], done = me.ms.done.includes(k);
    const repLock = !!d.faction && repTier(me.fr?.[d.faction] ?? 0) < REP.contracts;
    const locked = me.lvl < d.level || repLock;
    let btns = '';
    if (prog != null) {
      const ready = prog >= d.goal.count;
      btns = `<button class="shop-btn" data-m="claim" data-id="${k}" ${ready && inPort ? '' : 'disabled'}
                title="${ready ? (inPort ? '' : 'Receba no porto') : 'Ainda não cumprida'}">Receber</button>
              <button class="m-abandon" data-m="abandon" data-id="${k}" title="Abandonar (perde o progresso)">✕</button>`;
    } else if (done) btns = '<span class="m-done">✔ Cumprida</span>';
    else if (locked) btns = `<span class="m-lock">🔒 ${me.lvl < d.level ? `Nível ${d.level}` : REP.names[REP.contracts]}</span>`;
    else btns = `<button class="shop-btn" data-m="accept" data-id="${k}" ${inPort && nActive < MAX_ACTIVE_MISSIONS ? '' : 'disabled'}
                  title="${!inPort ? 'Aceite no porto' : nActive >= MAX_ACTIVE_MISSIONS ? `No máximo ${MAX_ACTIVE_MISSIONS} ao mesmo tempo` : ''}">Aceitar</button>`;
    return `<div title="${d.desc.replace(/"/g, '&quot;')}" class="m-row${prog != null ? ' on' : ''}${locked && prog == null ? ' locked' : ''}${done ? ' done' : ''}">
      <div class="m-info"><b>${d.name}</b>${d.faction ? `<em class="faccao" title="Pede ser ${REP.names[REP.contracts]} da ${FACTIONS[d.faction].name}">${FACTIONS[d.faction].name}</em>` : d.repeat ? '<em>contrato</em>' : d.prova ? '<em class="prova">prova</em>' : ''}
        <small class="m-goal">🎯 ${goalText(d.goal, NAMES)}</small>
        ${prog != null ? bar(prog, d.goal.count) : ''}${rewardHtml(d)}</div>
      <div class="m-btns">${btns}</div></div>`;
  };
  const kind = (k: MissionKey): MTab => {
    const d = missionDef(k);
    if (active[k] != null) return 'ativas';
    if (me.ms.done.includes(k)) return 'cumpridas';
    return me.lvl < d.level || (d.faction && repTier(me.fr?.[d.faction] ?? 0) < REP.contracts) ? 'presas' : 'livres';
  };
  const TABS: [MTab, string, string][] = [
    ['ativas', 'Ativas', 'Nenhuma missão ativa. Aceite uma na aba Disponíveis.'],
    ['livres', 'Disponíveis', 'Nada disponível agora: suba de nível ou cumpra as ativas.'],
    ['presas', 'Bloqueadas', 'Nenhuma missão bloqueada.'],
    ['cumpridas', 'Cumpridas', 'Nenhuma missão cumprida ainda.'],
  ];
  const of = (m: MTab) => MISSION_KEYS.filter((k) => kind(k) === m), list = of(mTab);
  const story = list.filter((k) => !missionDef(k).repeat), contracts = list.filter((k) => missionDef(k).repeat);
  $('missionsBody').innerHTML = `
    <div class="shop-status ${inPort ? 'ok' : 'away'}">${inPort ? '⚓ Quadro de missões do porto.' : '⛵ Aceite e receba no porto; o progresso conta em qualquer mar.'}
      <span class="gold">${nActive}/${MAX_ACTIVE_MISSIONS} ativas</span></div>
    <div class="cl-tabs">${TABS.map(([m, n]) => `<button data-mtab="${m}" class="${m === mTab ? 'on' : ''}">${n} (${of(m).length})</button>`).join('')}</div>
    ${list.length ? '' : `<p class="shop-note">${TABS.find(([m]) => m === mTab)![2]}</p>`}
    ${story.length ? `<h4>Jornada</h4>${story.map(row).join('')}` : ''}
    ${contracts.length ? `<h4>Contratos (repetíveis)</h4>${contracts.map(row).join('')}` : ''}`;
  $('missionsBody').querySelectorAll<HTMLButtonElement>('[data-mtab]').forEach((b) => { b.onclick = () => { mTab = b.dataset.mtab as MTab; renderMissions(true); }; });
  $('missionsBody').querySelectorAll<HTMLButtonElement>('[data-m]').forEach((b) => {
    b.onclick = () => send({ type: 'mission', action: b.dataset.m as 'accept' | 'claim' | 'abandon', id: b.dataset.id as MissionKey });
  });
}

/** Lista curta das missões ativas, sempre visível. */
let lastTrack = '';
export function updateMissionTracker() {
  const me = state.me, el = $('missionTracker');
  if (!me) return;
  const keys = Object.keys(me.ms.active) as MissionKey[];
  const sig = JSON.stringify(me.ms.active);
  if (sig === lastTrack) return;
  lastTrack = sig;
  $('missionPanel').hidden = keys.length === 0;
  el.innerHTML = keys.map((k) => {
    const d = missionDef(k), p = me.ms.active[k]!, ok = p >= d.goal.count;
    return `<div class="t-row${ok ? ' ok' : ''}"><b>${d.name}</b><span>${ok ? '✔ receba no porto' : `${p}/${d.goal.count}`}</span></div>`;
  }).join('');
}

/** Sinal sobre o quadro de missões do porto: pronta para entregar, disponível ou em andamento. */
export function missionMark(): 'pronta' | 'nova' | 'andamento' | null {
  const me = state.me;
  if (!me) return null;
  const active = me.ms.active, keys = Object.keys(active) as MissionKey[];
  if (keys.some((k) => active[k]! >= missionDef(k).goal.count)) return 'pronta';
  if (keys.length < MAX_ACTIVE_MISSIONS && MISSION_KEYS.some((k) => active[k] == null && me.lvl >= missionDef(k).level && (missionDef(k).repeat || !me.ms.done.includes(k)))) return 'nova';
  return keys.length ? 'andamento' : null;
}
