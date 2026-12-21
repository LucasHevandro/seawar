// Caldeirão das Marés (janela): o capitão joga pérolas e a roleta gira até o prêmio sorteado.
// O sorteio é do servidor; aqui a roleta só anima até parar no que já saiu.
import { CAULDRON, CAULDRON_KEYS, CAULDRON_PRIZES, cauldronCost, type CauldronPrize } from '@seawar/shared';
import { send } from './net.ts';
import { pearlOk } from './settings.ts';
import { state } from './state.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** prêmios do último lance (a lista aparece quando a roleta para) */
let last: CauldronPrize[] = [];
let spinning = false;

export function openCauldron() { renderCauldron(); }

export function renderCauldron() {
  const me = state.me;
  if (!me || $('win-caldeirao').hidden || spinning) return;
  const total = CAULDRON_KEYS.reduce((t, k) => t + CAULDRON_PRIZES[k].weight, 0);
  $('cauldronBody').innerHTML = `
    <p class="shop-note">Jogue pérolas no caldeirão e a maré devolve um prêmio. O design <b>Espuma das Marés</b> só sai daqui.</p>
    <div class="cauldron">
      <div class="cauldron-pot" id="cauldronPot"><div class="steam"></div><div class="steam s2"></div><div class="steam s3"></div><span><svg viewBox="0 0 64 64" width="58" height="58"><ellipse cx="32" cy="56" rx="20" ry="4" fill="#0006"/><path d="M10 26h44l-4 22a8 8 0 0 1-8 6H22a8 8 0 0 1-8-6z" fill="#2b2f36" stroke="#111" stroke-width="2"/><ellipse cx="32" cy="26" rx="23" ry="6" fill="#3a4049" stroke="#111" stroke-width="2"/><ellipse cx="32" cy="26" rx="19" ry="4" fill="#3ad0c0"/><circle cx="26" cy="25" r="2" fill="#bff6ee"/><circle cx="37" cy="26" r="1.5" fill="#bff6ee"/><path d="M9 30q-5 2-3 7M55 30q5 2 3 7" stroke="#2b2f36" stroke-width="3" fill="none"/><path d="M20 54l-3 5M44 54l3 5" stroke="#111" stroke-width="3"/></svg></span></div>
      <div class="cauldron-reel" id="cauldronReel"><div class="reel-strip" id="reelStrip">${CAULDRON_KEYS.map((k) => `<div class="reel-cell">${CAULDRON_PRIZES[k].icon}</div>`).join('')}</div><i class="reel-mark"></i></div>
    </div>
    <div class="cauldron-btns">
      <button class="shop-btn" data-throw="1" ${me.pearls < cauldronCost(1) || me.lvl < CAULDRON.level ? 'disabled' : ''}>Um lance · <span class="pearl"></span> ${cauldronCost(1)}</button>
      <button class="shop-btn" data-throw="10" ${me.pearls < cauldronCost(10) || me.lvl < CAULDRON.level ? 'disabled' : ''}>Dez lances · <span class="pearl"></span> ${cauldronCost(10)}</button>
    </div>
    ${me.lvl < CAULDRON.level ? `<p class="shop-note bad">Abre no nível ${CAULDRON.level}.</p>` : ''}
    <div id="cauldronResult" class="cauldron-result">${last.map((p) => `<div class="${CAULDRON_PRIZES[p.k].rare ? 'rare' : ''}">${CAULDRON_PRIZES[p.k].icon} ${esc(p.text)}</div>`).join('')}</div>
    <details class="cauldron-odds"><summary>Chances</summary>${CAULDRON_KEYS.map((k) => `<div>${CAULDRON_PRIZES[k].icon} ${CAULDRON_PRIZES[k].name} <b>${(CAULDRON_PRIZES[k].weight / total * 100).toFixed(1)}%</b></div>`).join('')}</details>`;
  $('cauldronBody').querySelectorAll<HTMLButtonElement>('[data-throw]').forEach((b) => {
    b.onclick = () => {
      const n = Number(b.dataset.throw) === 10 ? 10 : 1;
      if (!pearlOk(cauldronCost(n), n === 10 ? 'dez lances no Caldeirão das Marés' : 'um lance no Caldeirão das Marés')) return;
      send({ type: 'cauldron', n });
    };
  });
}

/** O servidor sorteou: gira a roleta até o prêmio mais raro do lance e mostra a lista. */
export function cauldronResult(prizes: CauldronPrize[]) {
  last = prizes;
  if ($('win-caldeirao').hidden) { renderCauldron(); return; }
  const best = prizes.reduce((a, p) => CAULDRON_PRIZES[p.k].weight < CAULDRON_PRIZES[a.k].weight ? p : a, prizes[0]!);
  const strip = document.getElementById('reelStrip'), pot = document.getElementById('cauldronPot');
  if (!strip) { renderCauldron(); return; }
  spinning = true;
  pot?.classList.add('boil');
  // a fita repete os ícones várias vezes e para no prêmio
  const cells = 6 * CAULDRON_KEYS.length, stop = 5 * CAULDRON_KEYS.length + CAULDRON_KEYS.indexOf(best.k);
  strip.innerHTML = Array.from({ length: cells }, (_, i) => `<div class="reel-cell">${CAULDRON_PRIZES[CAULDRON_KEYS[i % CAULDRON_KEYS.length]!].icon}</div>`).join('');
  strip.style.transition = 'none'; strip.style.transform = 'translateX(0)';
  void strip.offsetWidth;
  const cell = (strip.firstElementChild as HTMLElement | null)?.offsetWidth || 56, view = strip.parentElement!.clientWidth;
  strip.style.transition = 'transform 2.2s cubic-bezier(.12,.7,.18,1)';
  strip.style.transform = `translateX(${-(stop * cell - view / 2 + cell / 2)}px)`;
  setTimeout(() => { spinning = false; renderCauldron(); }, 2400);
}
