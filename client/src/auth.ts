// Tela de entrada: login e criação de conta. O token vale só para esta aba (sessionStorage):
// recarregar a página não pede a senha de novo; sair do jogo ou fechar a aba, sim.
import { PASSWORD_MIN, type AuthResponse } from '@seawar/shared';
import { applyLang, t } from './i18n.ts';
import { saveSettings, settings } from './settings.ts';

const TOKEN_KEY = 'seawar.token';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

localStorage.removeItem(TOKEN_KEY); // até a 0.10.0 o login ficava guardado no navegador
export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const clearToken = () => sessionStorage.removeItem(TOKEN_KEY);

export async function logout() {
  const token = getToken();
  clearToken();
  if (token) await fetch('/api/logout', { method: 'POST', keepalive: true, headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
}

type Mode = 'login' | 'register' | 'recover';
let mode: Mode = 'login';

function setMode(m: Mode) {
  mode = m;
  $('tabLogin').classList.toggle('on', m !== 'register');
  $('tabRegister').classList.toggle('on', m === 'register');
  $<HTMLButtonElement>('authSubmit').textContent = t(m === 'login' ? 'ZARPAR' : m === 'register' ? 'CRIAR CONTA E ZARPAR' : 'TROCAR A SENHA E ZARPAR');
  $<HTMLInputElement>('password').placeholder = t(m === 'recover' ? 'Senha nova' : 'Senha');
  $<HTMLInputElement>('recCode').hidden = m !== 'recover';
  $<HTMLInputElement>('recCode').required = m === 'recover';
  $('forgotBtn').hidden = m === 'register';
  $('forgotBtn').textContent = t(m === 'recover' ? 'Voltar' : 'Esqueci a senha');
  $<HTMLInputElement>('password').autocomplete = m === 'login' ? 'current-password' : 'new-password';
  $('authHint').textContent = m === 'register'
    ? (settings.lang === 'en' ? `Name: 3 to 16 letters, digits or _. Password: at least ${PASSWORD_MIN} characters.` : `Nome: 3 a 16 letras, números ou _. Senha: pelo menos ${PASSWORD_MIN} caracteres.`)
    : '';
  showError('');
}

/** Mostra o código de recuperação e espera o jogador guardar. */
function showRecovery(code: string) {
  $('loginForm').hidden = true; $('recoveryBox').hidden = false;
  $('recoveryCode').textContent = code;
  $('recoveryCopy').textContent = t('Copiar');
  $('recoveryCopy').onclick = () => { navigator.clipboard?.writeText(code).then(() => { $('recoveryCopy').textContent = t('Copiado'); }, () => {}); };
  $('recoveryOk').focus();
  return new Promise<void>((ok) => { $('recoveryOk').onclick = () => { $('recoveryBox').hidden = true; $('loginForm').hidden = false; $('recoveryCode').textContent = ''; ok(); }; });
}

function showError(msg: string) { $('authError').textContent = msg; }

/** Mostra a tela de entrada e resolve com o token quando o jogador entrar. */
export function showLogin(message = ''): Promise<string> {
  $('login').hidden = false;
  document.body.classList.remove('playing');
  setMode(mode);
  showError(message);
  $<HTMLInputElement>('username').focus();
  return new Promise((resolve) => {
    $('tabLogin').onclick = () => setMode('login');
    $('tabRegister').onclick = () => setMode('register');
    $('forgotBtn').onclick = () => setMode(mode === 'recover' ? 'login' : 'recover');
    // idioma direto na tela de entrada
    const langBtns = document.querySelectorAll<HTMLButtonElement>('[data-loginlang]');
    const markLang = () => langBtns.forEach((b) => b.classList.toggle('on', b.dataset.loginlang === settings.lang));
    langBtns.forEach((b) => { b.onclick = () => { settings.lang = b.dataset.loginlang === 'en' ? 'en' : 'pt'; saveSettings(); applyLang(); setMode(mode); markLang(); }; });
    markLang();
    $<HTMLFormElement>('loginForm').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $<HTMLButtonElement>('authSubmit');
      const username = $<HTMLInputElement>('username').value.trim();
      const password = $<HTMLInputElement>('password').value;
      btn.disabled = true; showError('');
      try {
        const r = await fetch(`/api/${mode}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, ...(mode === 'recover' ? { code: $<HTMLInputElement>('recCode').value } : {}) }),
        });
        const data = (await r.json().catch(() => ({ ok: false, error: `Servidor indisponível (${r.status}).` }))) as AuthResponse;
        if (!data.ok) { showError(data.error); return; }
        sessionStorage.setItem(TOKEN_KEY, data.token);
        $<HTMLInputElement>('password').value = ''; $<HTMLInputElement>('recCode').value = '';
        if (data.recovery) await showRecovery(data.recovery);
        setMode('login');
        $('login').hidden = true;
        resolve(data.token);
      } catch {
        showError('Sem conexão com o servidor.');
      } finally { btn.disabled = false; }
    };
  });
}
