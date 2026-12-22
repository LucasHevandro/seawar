// Por enquanto o jogo é só para computador: no celular aparece um aviso no lugar da entrada,
// e as artes nem são baixadas.
import { isPhone, type Device } from './celular-regra.ts';
import { applyLang } from './i18n.ts';
import { saveSettings, settings } from './settings.ts';

const thisDevice = (): Device => ({
  ua: navigator.userAgent,
  mobile: (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile,
  coarse: matchMedia('(pointer: coarse)').matches,
  hover: matchMedia('(any-hover: hover)').matches,
  shortSide: Math.min(screen.width, screen.height),
});

export const onPhone = () => isPhone(thisDevice());

export function showPhoneNotice() {
  const $ = (id: string) => document.getElementById(id)!;
  $('loginForm').hidden = true; $('phoneBox').hidden = false; $('login').hidden = false;
  const langs = document.querySelectorAll<HTMLButtonElement>('[data-loginlang]');
  const mark = () => langs.forEach((b) => b.classList.toggle('on', b.dataset.loginlang === settings.lang));
  langs.forEach((b) => { b.onclick = () => { settings.lang = b.dataset.loginlang === 'en' ? 'en' : 'pt'; saveSettings(); void applyLang(); mark(); }; });
  mark();
}
