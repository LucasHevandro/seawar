// Ícones gravados: os emojis da interface viram silhuetas de latão velho, no lugar do desenho
// colorido do sistema. Vale para todo texto que entra na página (janelas, chat, avisos) e,
// pelo `engraveFilter`, para o que é desenhado no canvas.
import { iconForEmoji } from './icons.ts';

const EMOJI = /(\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\u20E3|\u200D\p{Extended_Pictographic}\uFE0F?)*)/gu;
const HAS = /\p{Extended_Pictographic}/u;
/** Filtro de canvas que transforma um emoji em silhueta clara cor de latão. */
export const engraveFilter = 'brightness(0) invert(0.82) sepia(0.55) saturate(0.7)';
export const hasEmoji = (t: string) => HAS.test(t);

const SKIP = 'script,style,textarea,input,select,option,.emo,[data-noengrave]';
function wrapText(n: Text) {
  const t = n.data;
  if (!HAS.test(t)) return;
  const parent = n.parentElement;
  if (!parent || parent.closest(SKIP)) return;
  const f = document.createDocumentFragment();
  let last = 0;
  t.replace(EMOJI, (m: string, _g: string, i: number) => {
    if (i > last) f.append(t.slice(last, i));
    const s = document.createElement('span'), drawn = iconForEmoji(m);
    if (drawn) { s.className = 'emo drawn'; s.innerHTML = drawn; s.setAttribute('aria-label', m); }
    else { s.className = 'emo'; s.textContent = m; }
    f.append(s);
    last = i + m.length;
    return m;
  });
  if (last < t.length) f.append(t.slice(last));
  n.replaceWith(f);
}
function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { wrapText(root as Text); return; }
  if (!(root instanceof Element) || root.closest(SKIP)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list: Text[] = [];
  while (w.nextNode()) list.push(w.currentNode as Text);
  for (const n of list) wrapText(n);
}

/** Liga a troca para a página inteira (chamar uma vez, no início). */
export function startEngrave() {
  walk(document.body);
  new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.type === 'characterData') wrapText(r.target as Text);
      else r.addedNodes.forEach(walk);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
