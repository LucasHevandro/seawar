// Aba Conta das opções: trocar a senha, criar outro código de recuperação e sair dos outros aparelhos.
import { PASSWORD_MIN } from '@seawar/shared';
import { getToken } from './auth.ts';
import { t } from './i18n.ts';

/** última resposta do servidor, mostrada na aba */
let note: { text: string; bad?: boolean; code?: string } | null = null;

export function accountTab() {
  return `
    <p class="shop-note">${t('A senha atual é pedida em qualquer mudança.')}</p>
    <div class="acc-form">
      <input id="accCurrent" type="password" maxlength="128" autocomplete="current-password" placeholder="${t('Senha atual')}">
      <input id="accNew" type="password" maxlength="128" autocomplete="new-password" placeholder="${t('Senha nova')}">
      <button class="shop-btn" data-account="password">${t('Trocar a senha')}</button>
    </div>
    <p class="shop-note">${t('Trocar a senha desconecta os outros aparelhos.')}</p>
    <h4>${t('Código de recuperação')}</h4>
    <p class="shop-note">${t('É o único jeito de voltar se você esquecer a senha. Um código novo cancela o anterior.')}</p>
    <button class="shop-btn" data-account="recovery">${t('Criar código novo')}</button>
    <h4>${t('Outros aparelhos')}</h4>
    <button class="shop-btn" data-account="logout-others">${t('Sair dos outros aparelhos')}</button>
    ${note ? `<p class="acc-note${note.bad ? ' bad' : ''}" role="status">${note.text}${note.code ? ` <b class="acc-code">${note.code}</b>` : ''}</p>` : ''}`;
}
export const clearAccountNote = () => { note = null; };

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
export async function accountAction(action: string, redraw: () => void) {
  const current = value('accCurrent'), password = value('accNew');
  if (!current && action !== 'logout-others') { note = { text: t('Escreva a senha atual.'), bad: true }; redraw(); return; }
  if (action === 'password' && password.length < PASSWORD_MIN) { note = { text: `${t('Mínimo de caracteres da senha nova')}: ${PASSWORD_MIN}.`, bad: true }; redraw(); return; }
  try {
    const r = await fetch(`/api/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify({ current, password }) });
    const d = await r.json() as { ok: boolean; error?: string; recovery?: string };
    note = !d.ok ? { text: (d.error ?? 'Erro.').replace(/[&<>]/g, (c) => ESC[c]!), bad: true }
      : d.recovery ? { text: t('Anote e guarde fora do jogo; ele não aparece de novo:'), code: d.recovery } : { text: t(action === 'password' ? 'Senha trocada.' : 'Os outros aparelhos foram desconectados.') };
  } catch { note = { text: t('Sem conexão com o servidor.'), bad: true }; }
  redraw();
}
