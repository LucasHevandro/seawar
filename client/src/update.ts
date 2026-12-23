// Atualização do jogo com gente a bordo: o servidor avisa que vai reiniciar, a tela espera ele voltar e, se a versão
// publicada for outra, a página se recarrega sozinha. Se nem assim a versão nova chegar, o jogo fica travado até atualizar.
import { t } from './i18n.ts';

declare const __BUILD__: string; // trocado pelo Vite (client/vite.config.ts)

/** Identidade deste build ("0.10.0-abc"), a mesma que o servidor lê em dist/build.json. Vazia em desenvolvimento. */
export const BUILD: string = __BUILD__;
/** build que esta aba já tentou buscar com uma recarga */
const TRIED = 'seawar.atualizou';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function show(title: string, text: string, stuck = false) {
  $('updTitle').textContent = t(title);
  $('updText').textContent = t(text);
  $('updWait').hidden = stuck; $('updBtn').hidden = !stuck;
  $('updating').hidden = false;
  if (stuck) $('updBtn').focus();
}
/** O servidor saiu do ar: por uma atualização anunciada ou por queda de rede. */
export function showWaiting(planned: boolean) {
  if (planned) show('Atualização do jogo', 'Uma versão nova está sendo instalada. Seu progresso está salvo e o jogo volta sozinho em instantes.');
  else show('Conexão perdida', 'Tentando voltar ao mar…');
}
export const hideWaiting = () => { $('updating').hidden = true; };

/** O servidor recusou esta página por ser de outra versão. */
export function updateTo(build: string) {
  const locked = () => show('Atualize para continuar', 'Há uma versão nova do jogo e esta página não conseguiu carregá-la sozinha.', true);
  if (sessionStorage.getItem(TRIED) === build) { locked(); return; }
  sessionStorage.setItem(TRIED, build);
  show('Atualização do jogo', 'Versão nova pronta. Recarregando a página…');
  setTimeout(() => location.reload(), 1500);
  setTimeout(locked, 10_000); // a recarga não aconteceu
}
/** Entrou no jogo: a versão que acabou de chegar, se foi por uma atualização. */
export function justUpdated(): string | null {
  hideWaiting();
  if (sessionStorage.getItem(TRIED) === null) return null;
  sessionStorage.removeItem(TRIED);
  return BUILD.split('-')[0] || null;
}
export function initUpdate() {
  // endereço diferente: não reaproveita a cópia guardada da página
  $('updBtn').onclick = () => location.replace(`${location.pathname}?atualizar=${Date.now().toString(36)}`);
}
