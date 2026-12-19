// Tela de entrada: login e criação de conta. O token fica no localStorage.
import { PASSWORD_MIN, type AuthResponse } from '@seawar/shared';

const TOKEN_KEY = 'seawar.token';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export async function logout() {
  const token = getToken();
  clearToken();
  if (token) await fetch('/api/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
}

type Mode = 'login' | 'register';
let mode: Mode = 'login';

function setMode(m: Mode) {
  mode = m;
  $('tabLogin').classList.toggle('on', m === 'login');
  $('tabRegister').classList.toggle('on', m === 'register');
  $<HTMLButtonElement>('authSubmit').textContent = m === 'login' ? 'ZARPAR' : 'CRIAR CONTA E ZARPAR';
  $<HTMLInputElement>('password').autocomplete = m === 'login' ? 'current-password' : 'new-password';
  $('authHint').textContent = m === 'register'
    ? `Nome: 3 a 16 letras, números ou _. Senha: pelo menos ${PASSWORD_MIN} caracteres.`
    : '';
  showError('');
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
    $<HTMLFormElement>('loginForm').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $<HTMLButtonElement>('authSubmit');
      const username = $<HTMLInputElement>('username').value.trim();
      const password = $<HTMLInputElement>('password').value;
      btn.disabled = true; showError('');
      try {
        const r = await fetch(mode === 'login' ? '/api/login' : '/api/register', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }),
        });
        const data = (await r.json().catch(() => ({ ok: false, error: `Servidor indisponível (${r.status}).` }))) as AuthResponse;
        if (!data.ok) { showError(data.error); return; }
        localStorage.setItem(TOKEN_KEY, data.token);
        $<HTMLInputElement>('password').value = '';
        $('login').hidden = true;
        resolve(data.token);
      } catch {
        showError('Sem conexão com o servidor.');
      } finally { btn.disabled = false; }
    };
  });
}
