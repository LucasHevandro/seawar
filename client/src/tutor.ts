// Primeiros passos do capitão novo: um quadro ao lado da carta náutica diz o que fazer agora, uma seta aponta a
// criatura mais próxima e o botão certo pulsa. O servidor marca os passos; aqui só se ensina.
import { HARPOONS, MONSTERS, SHOP_ITEMS, TUTOR_STEPS, isBeast, missionDef, tutorNext, tutorPrey, type MeSnap, type MissionKey, type MonsterKey, type TutorStep } from '@seawar/shared';
import { live } from './dom.ts';
import { t } from './i18n.ts';
import { send } from './net.ts';
import { keyLabel, settings, type KeyAction } from './settings.ts';
import { heading } from './rumo.ts';
import { cam, canvas, clearView, renderPos, state, toScreen } from './state.ts';

const $ = (id: string) => document.getElementById(id)!;
const NAME: Record<TutorStep, string> = {
  navegar: 'Navegue', atacar: 'Arpoe uma criatura', afundar: 'Afunde a criatura', loja: 'Compre arpões', missao: 'Aceite uma missão', receber: 'Cumpra e receba',
};
const FIRST: MissionKey = 'primeira_cacada';
const ARROW_PRICE = SHOP_ITEMS.find((i) => i.key === 'arpao')!.price;
const key = (a: KeyAction) => (settings.keys[a] ? keyLabel(settings.keys[a]) : '—');
const beastOf = (m: string) => { const d = Object.hasOwn(MONSTERS, m) ? MONSTERS[m as MonsterKey] : null; return d && isBeast(d) ? d : null; };

/** A criatura mais próxima do navio (só as do tipo pedido, se houver). */
function nearest(only?: MonsterKey) {
  const me = state.ships.get(state.myId ?? -1);
  let best: { id: number; d: number } | null = null;
  if (me) for (const [id, s] of state.ships) {
    if (s.info.k !== 1 || s.info.d || !beastOf(s.info.m) || (only && s.info.m !== only)) continue;
    const d = Math.hypot(s.next.x - me.next.x, s.next.y - me.next.y);
    if (!best || d < best.d) best = { id, d };
  }
  return best;
}

/** Onde a seta fica na tela, e se a criatura está à vista. */
function spot(at: number | [number, number], now: number) {
  const s = typeof at === 'number' ? state.ships.get(at) : null;
  if (s === undefined) return null;
  const p = s ? renderPos(s, now) : { x: (at as number[])[0]!, y: (at as number[])[1]! }, W = canvas.width, H = canvas.height, v = clearView();
  const flat = (o: { x: number; y: number }, z = 0) => { const q = toScreen(o.x, o.y, z); return { x: (q.x - W / 2) * cam.zoom + W / 2, y: (q.y - H / 2) * cam.zoom + H / 2 }; };
  const { x, y } = flat(p, 110), me = state.ships.get(state.myId ?? -1), far = me ? Math.hypot(p.x - renderPos(me, now).x, p.y - renderPos(me, now).y) : 0;
  if (x > v.l && x < v.r && y > v.t && y < v.b) return { x, y, seen: true, dir: 0, far };
  // fora da área livre: na direção do alvo a partir do navio, onde a linha encosta na borda dela
  const from = me ? flat(renderPos(me, now), 30) : { x: W / 2, y: H / 2 }, dx = x - from.x, dy = y - from.y, room = (o: number, d: number, a: number, b: number) => (d > 0 ? (b - o) / d : d < 0 ? (a - o) / d : 1);
  const k = Math.max(0, Math.min(1, room(from.x, dx, v.l, v.r), room(from.y, dy, v.t, v.b)));
  return { x: from.x + dx * k, y: from.y + dy * k, seen: false, dir: Math.atan2(dy, dx), far };
}

interface Hint { text: string; /** o que pulsa: o primeiro seletor que estiver à vista */ glow?: string[]; /** o que a seta aponta: um navio à vista ou um ponto do mar */ mark?: number | [number, number] }
const open = (win: string) => !$(win).hidden;
/** Caçar: escolher, chegar perto e disparar. */
function hunt(me: MeSnap): Hint {
  const near = nearest(tutorPrey(me.ms) ?? undefined), mine = state.ships.get(state.myId ?? -1), t = me.target != null ? state.ships.get(me.target) : undefined;
  if (t && !t.info.d && beastOf(t.info.m) && mine) {
    if (me.att) return { text: 'Seu navio arpoa sozinho. Fique perto até a criatura afundar.', mark: me.target! };
    if (Math.hypot(t.next.x - mine.next.x, t.next.y - mine.next.y) > HARPOONS[me.harp].range) return { text: 'Chegue mais perto: clique no mar ao lado dela, até ela entrar no círculo tracejado.', mark: me.target! };
    return { text: `Aperte ${key('attack')} ou o botão Arpoar.`, glow: ['#tAttack'], mark: me.target! };
  }
  if (near && !spot(near.id, performance.now())?.seen) return { text: 'Navegue na direção da seta: há uma criatura para aquele lado.', mark: near.id };
  if (!near && me.tu) return { text: 'Navegue na direção da seta: há uma criatura para aquele lado.', mark: me.tu };
  return near ? { text: 'Clique na criatura apontada pela seta para marcá-la.', mark: near.id } : { text: 'Nenhuma criatura à vista: navegue um pouco até encontrar uma.' };
}
function hint(step: TutorStep, me: MeSnap): Hint {
  switch (step) {
    case 'navegar': return { text: 'Clique em qualquer ponto do mar: o navio vai até lá. A roda do mouse aproxima a câmera.' };
    case 'atacar': case 'afundar': return hunt(me);
    case 'loja':
      if (me.gold < ARROW_PRICE) return { ...hunt(me), text: `Só o arpão fere criaturas, e ele gasta. Junte ${ARROW_PRICE} de ouro caçando para comprar mais.` };
      return { text: `Só o arpão fere criaturas, e ele gasta. Abra a Loja (${key('shop')}) e compre mais em Munição e arpões.`, glow: open('win-loja') ? ['#shopBody [data-stock="arpao"].pick [data-buy="1"]', '#shopBody [data-scat]:not([hidden]) [data-tile="stock:arpao"]', '#shopBody [data-cat="municao"]'] : ['#shopBtn'] };
    case 'missao': return { text: `Missões dão ouro e experiência. Abra Missões (${key('missions')}) e aceite Primeira caçada.`, glow: open('win-missoes') ? [`#missionsBody [data-m="accept"][data-id="${FIRST}"]`, `#missionsBody [data-mpick="${FIRST}"]`, '#win-missoes [data-wtab="missoes"]'] : ['#menu [data-open="missoes"]'] };
    case 'receber': {
      const list = Object.entries(me.ms.active) as [MissionKey, number][], ready = list.find(([k, n]) => n >= missionDef(k).goal.count);
      if (ready) return { text: `Missão cumprida! Abra Missões (${key('missions')}) e aperte Receber.`, glow: open('win-missoes') ? ['#missionsBody [data-m="claim"]:not(:disabled)', '#missionsBody [data-mpick].ready', '#win-missoes [data-wtab="missoes"]'] : ['#menu [data-open="missoes"]'] };
      const [k, n] = list[0] ?? [];
      if (!k) return { text: `Você está sem missão: abra Missões (${key('missions')}) e aceite uma.`, glow: open('win-missoes') ? ['#missionsBody [data-m="accept"]:not(:disabled)', '#missionsBody .ms-rows .free', '#win-missoes [data-wtab="missoes"]'] : ['#menu [data-open="missoes"]'] };
      const g = missionDef(k).goal;
      return g.kind === 'kill' ? { ...hunt(me), text: `Continue a missão: ${n} de ${g.count}. A seta aponta a próxima criatura.` } : { text: `Continue a missão: ${n} de ${g.count}. A janela Missões diz o que falta.` };
    }
  }
}

let last = '', was: TutorStep | null = null, finished = false, sailed = false, glowing: Element[] = [], mark: Hint['mark'] | null = null, label = '';
/** O roteiro ainda está ensinando? */
export const tutoring = () => was != null;
/** Entrou outro capitão: esquece o quadro final do anterior. */
export function resetTutor() { was = null; finished = sailed = false; last = ''; $('intro').hidden = true; }
/** A cada leitura do servidor: o passo de agora, a dica do momento e o que pulsa. */
export function updateTutor() {
  const me = state.me, box = $('tutor');
  if (!me) return;
  const t = me.ms.tut, step = t && !t.off ? tutorNext(t) : null;
  if (was && t && !tutorNext(t)) finished = true; // acabou de cumprir o último
  was = step;
  // primeira vez no mar: a abertura vem antes do roteiro
  const intro = step === 'navegar' && !sailed;
  live($('intro')).hidden = !intro;
  const h: Hint | null = step && !intro ? hint(step, me) : null;
  box.hidden = !h && !finished;
  const way = h || intro || me.att ? null : heading(); // sem roteiro, a seta segue o objetivo em destaque (e sai da frente no meio da luta)
  mark = h?.mark ?? way?.mark ?? null; label = h ? '' : way?.label ?? '';
  const glow = (h?.glow ?? []).map((q) => document.querySelector(q)).find(Boolean) ?? null;
  for (const el of glowing) if (el !== glow) el.classList.remove('tut-glow');
  glowing = glow ? [glow] : [];
  glow?.classList.add('tut-glow');
  const sig = JSON.stringify([step, h?.text, t?.d.length, finished]);
  if (sig === last) return;
  last = sig;
  $('tutorBody').innerHTML = step && h
    ? `<div class="tu-head"><b>Primeiros passos</b><span>${t!.d.length + 1}/${TUTOR_STEPS.length}</span></div>
      <div class="tu-dots">${TUTOR_STEPS.map((k) => `<i class="${t!.d.includes(k) ? 'ok' : k === step ? 'on' : ''}" title="${NAME[k]}"></i>`).join('')}</div>
      <h5>${NAME[step]}</h5><p>${h.text}</p><button data-tu="skip" title="Dá para retomar em Opções › Jogo">Pular</button>`
    : finished ? `<div class="tu-head"><b>Você já sabe o básico</b></div>
      <ul><li>Piratas atiram de volta e andam em bando: vá contra eles com o casco cheio.</li>
      <li>Casco furado? Saia da luta, pare o navio e aperte ${key('repair')} para reparar.</li>
      <li>Encha a barra de experiência para subir de nível e abrir navios, canhões e mares novos.</li></ul><button data-tu="close">Entendi</button>` : '';
}

let tagText = '', tagHalf = 60;
/** A seta acompanha a criatura quadro a quadro; fora da tela, fica na borda, do lado dela. */
export function moveTutorArrow(now: number) {
  const el = $('tutorArrow'), at = mark != null ? spot(mark, now) : null;
  el.hidden = !at;
  if (!at) return;
  el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
  live($('tutorDir')).css('transform', `rotate(${(at.seen ? 0 : at.dir - Math.PI / 2).toFixed(2)}rad)`);
  // longe: o nome e a distância, do lado de dentro da seta
  const tag = $('tutorTag'), text = at.seen ? '' : `${label ? `${t(label)} · ` : ''}${(Math.round(at.far / 20) * 20).toLocaleString('pt-BR')} m`;
  live(tag).textContent = text; live(tag).hidden = !text;
  if (text && text !== tagText) { tagText = text; tagHalf = tag.offsetWidth / 2; }
  live(tag).css('transform', `translate(-50%, -50%) translate(${Math.round(-Math.cos(at.dir) * (tagHalf + 42))}px, ${Math.round(-Math.sin(at.dir) * 54)}px)`);
}

export const tutorPaused = () => { const t = state.me?.ms.tut; return !!t?.off && !!tutorNext(t); };
export const resumeTutor = () => send({ type: 'tutor', on: true });
export function initTutor() {
  const go = () => { sailed = true; updateTutor(); };
  $('introGo').onclick = go;
  addEventListener('keydown', (e) => { // com a abertura na tela, as teclas do jogo esperam
    if ($('intro').hidden) return;
    e.stopImmediatePropagation(); if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); go(); }
  }, true);
  $('tutorBody').addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-tu]')?.dataset.tu;
    if (act === 'skip') send({ type: 'tutor', on: false });
    if (act === 'close') { finished = false; last = ''; updateTutor(); }
  });
}
