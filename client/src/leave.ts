// Sair do jogo: contagem que dá para cancelar, desconexão e a janela final (entrar de novo ou fechar a página).
import { toast } from './hud.ts';
import { t } from './i18n.ts';
import { send } from './net.ts';
import { state } from './state.ts';

const SECONDS = 10;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** 'sair' termina na janela de despedida; 'conta' volta direto à tela de entrada. As duas encerram o login. */
export type LeaveKind = 'sair' | 'conta';
let timer = 0;
let hooks: { leave(kind: LeaveKind): void; reconnect(): void };

/** Atacando, ou com o combate ainda quente (atirou, levou tiro, arpoou ou abordou há pouco). */
const fighting = () => !!state.me && (state.me.combat > 0 || !!state.me.att);

/** Chame a cada snapshot: entrar em combate cancela a saída. */
export function checkLeave() {
  if (timer && fighting()) { cancelLeave(); toast(t('Saída cancelada: você entrou em combate.'), 'bad'); }
}

/** Para o navio e começa a contagem (o jogo continua valendo enquanto ela corre). */
export function requestLeave(kind: LeaveKind) {
  if (timer) return;
  if (fighting()) { toast(t('Em combate: espere a luta acabar para sair.'), 'bad'); return; }
  send({ type: 'stop' });
  document.querySelectorAll<HTMLElement>('.window').forEach((w) => { w.hidden = true; });
  const end = Date.now() + SECONDS * 1000; // pelo relógio: a aba em segundo plano atrasa os temporizadores
  const tick = () => {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 0) { cancelLeave(); hooks.leave(kind); return; }
    $('leaveCount').textContent = String(left);
    $('leaveBar').style.width = `${Math.max(0, (end - Date.now()) / (SECONDS * 10))}%`;
  };
  $('leaveTitle').textContent = t(kind === 'conta' ? 'Saindo da conta' : 'Saindo do jogo');
  $('leaving').hidden = false;
  timer = window.setInterval(tick, 100);
  tick();
}

/** Para a contagem; devolve se havia uma. */
export function cancelLeave() {
  if (!timer) return false;
  clearInterval(timer); timer = 0;
  $('leaving').hidden = true;
  return true;
}

export function showLeft() {
  $('leftNote').textContent = t('Seu progresso está salvo. Para voltar ao mar, entre de novo com a sua conta.');
  $('leftTitle').textContent = t('Você saiu do jogo');
  $('closeBtn').hidden = false;
  $('left').hidden = false;
  $('reconnectBtn').focus();
}

export function initLeave(h: typeof hooks) {
  hooks = h;
  $('exitBtn').onclick = (e) => { (e.currentTarget as HTMLElement).blur(); requestLeave('sair'); };
  $('leaveCancel').onclick = () => cancelLeave();
  $('reconnectBtn').onclick = () => { $('left').hidden = true; hooks.reconnect(); };
  $('closeBtn').onclick = () => {
    window.close();
    // o navegador não deixa a página fechar uma aba que o jogador abriu: aí o jogo se encerra e diz como fechá-la
    setTimeout(() => {
      $('leftTitle').textContent = t('Até a próxima, capitão!');
      $('leftNote').textContent = t('O jogo foi encerrado. O navegador só deixa você mesmo fechar esta aba: aperte Ctrl + W ou o ✕ dela.');
      $('closeBtn').hidden = true;
    }, 300);
  };
}
