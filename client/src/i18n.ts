// Idioma: o jogo é escrito em português. Em inglês, um tradutor observa a página e troca cada texto
// que aparece, inclusive os avisos do servidor e os nomes desenhados no mar. Só as mensagens
// escritas por capitães ficam como vieram. O dicionário (en.json) só é baixado por quem usa inglês.
import { HAS } from './engrave.ts';
import { settings } from './settings.ts';
import { makeTranslator } from './traduzir.ts';

let en: ((pt: string) => string) | null = null;
const active = () => settings.lang === 'en' && en !== null;

/** Texto no idioma escolhido (sem tradução: o original em português). */
export function t(pt: string): string { return active() ? en!(pt) : pt; }

/** O que já foi traduzido na página, para poder voltar ao português. */
const texts = new Map<Text, { pt: string; en: string }>();
const attrs = new Map<Element, Map<string, { pt: string; en: string }>>();
/** Textos com ícone: o gravador os refaz em pedaços, então o original fica no elemento inteiro. */
const withIcon = new Map<Element, { pt: string; en: string }>();
const letters = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '');
const NAMES = ['title', 'placeholder', 'aria-label'];
/** Falas de capitães e o que o jogador digita não se traduzem. */
const untouched = (el: Element | null) => !el || !!el.closest('.msg:not(.sys):not(.cb), textarea, script, style, [data-raw]');

function doText(n: Text) {
  const v = n.nodeValue ?? '';
  if (texts.get(n)?.en === v || untouched(n.parentElement)) return; // foi o próprio tradutor que escreveu
  const r = en!(v);
  if (r === v) texts.delete(n);
  else {
    if (HAS.test(v) && n.parentElement?.childNodes.length === 1) withIcon.set(n.parentElement, { pt: v, en: letters(r) });
    texts.set(n, { pt: v, en: r }); n.nodeValue = r;
  }
}
function doAttr(el: Element, name: string) {
  const v = el.getAttribute(name), known = attrs.get(el);
  if (!v || known?.get(name)?.en === v || untouched(el)) return;
  const r = en!(v);
  if (r === v) return;
  if (known) known.set(name, { pt: v, en: r }); else attrs.set(el, new Map([[name, { pt: v, en: r }]]));
  el.setAttribute(name, r);
}
function doTree(root: Node) {
  if (root instanceof Text) { doText(root); return; }
  if (!(root instanceof Element)) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) doText(n as Text);
  for (const el of [root, ...root.querySelectorAll(NAMES.map((n) => `[${n}]`).join(','))]) for (const n of NAMES) if (el.hasAttribute(n)) doAttr(el, n);
}
const watcher = new MutationObserver((list) => {
  if (!active()) return;
  for (const m of list) {
    if (m.type === 'characterData') doText(m.target as Text);
    else if (m.type === 'attributes') doAttr(m.target as Element, m.attributeName!);
    else m.addedNodes.forEach(doTree);
  }
  if (texts.size > 4000) forget();
});
/** Esquece o que já saiu da página. */
function forget() {
  for (const n of texts.keys()) if (!n.isConnected) texts.delete(n);
  for (const el of withIcon.keys()) if (!el.isConnected) withIcon.delete(el);
  for (const el of attrs.keys()) if (!el.isConnected) attrs.delete(el);
}

/** Perguntas do navegador e textos desenhados no mar passam pelo tradutor também. */
let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  const { confirm, alert, prompt } = window;
  window.confirm = (m) => confirm(m && t(m));
  window.alert = (m) => alert(typeof m === 'string' ? t(m) : m);
  window.prompt = (m, d) => prompt(m && t(m), d);
  const c = CanvasRenderingContext2D.prototype, { fillText, strokeText, measureText } = c;
  c.fillText = function (s, ...a) { fillText.call(this, t(s), ...a); };
  c.strokeText = function (s, ...a) { strokeText.call(this, t(s), ...a); };
  c.measureText = function (s) { return measureText.call(this, t(s)); };
}

/** Aplica o idioma à página inteira (chame no início e quando o jogador trocar). */
export async function applyLang() {
  document.documentElement.lang = settings.lang === 'en' ? 'en' : 'pt-BR';
  if (settings.lang !== 'en') {
    watcher.disconnect();
    for (const [n, x] of texts) if (n.nodeValue === x.en) n.nodeValue = x.pt;
    for (const [el, m] of attrs) for (const [name, x] of m) if (el.getAttribute(name) === x.en) el.setAttribute(name, x.pt);
    for (const [el, x] of withIcon) if (letters(el.textContent ?? '') === x.en) el.textContent = x.pt;
    texts.clear(); attrs.clear(); withIcon.clear();
    return;
  }
  if (!en) {
    try { en = makeTranslator((await import('./en.json')).default); } catch { return; } // sem o dicionário, fica em português
    if (settings.lang !== ('en' as string)) return; // trocou de ideia enquanto baixava
  }
  hook();
  doTree(document.body);
  watcher.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: NAMES });
}
