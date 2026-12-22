// Ícones gravados: os emojis da interface viram silhuetas de latão velho, no lugar do desenho
// colorido do sistema. Vale para todo texto que entra na página (janelas, chat, avisos) e,
// pelo `engraveFilter`, para o que é desenhado no canvas.
import { iconForEmoji } from './icons.ts';

const EMOJI = /(\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\u20E3|\u200D\p{Extended_Pictographic}\uFE0F?)*)/gu;
export const HAS = /\p{Extended_Pictographic}/u;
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

// ---------- canvas: texto com ícones desenhados no lugar dos emojis ----------
const imgCache = new Map<string, HTMLImageElement | null>();
/** Imagem do ícone para o canvas, na cor pedida (null: sem desenho, usa a silhueta). */
function iconImage(e: string, color: string): HTMLImageElement | null {
  const key = e + color;
  if (imgCache.has(key)) return imgCache.get(key)!;
  const svg = iconForEmoji(e);
  let img: HTMLImageElement | null = null;
  if (svg) {
    img = new Image();
    const src = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" ')
      .replace('stroke="currentColor"', `stroke="${color}"`).replace('stroke-width="1.6"', 'stroke-width="2.1"');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
  }
  imgCache.set(key, img);
  return img;
}
/** Os ícones deste texto já podem ser desenhados? (carregam em segundo plano) */
export function iconsReady(t: string, iconColor = '#c9b48a') {
  return pieces(t).every((p) => { const img = isEmo(p) ? iconImage(p, iconColor) : null; return !img || (img.complete && img.naturalWidth > 0); });
}
const pieces = (t: string) => t.split(EMOJI).filter((p) => p !== '');
const isEmo = (p: string) => HAS.test(p);
/** Largura do texto com os ícones (cada ícone ocupa `size` px). */
export function measureIcons(ctx: CanvasRenderingContext2D, t: string, size: number) {
  let w = 0;
  for (const p of pieces(t)) w += isEmo(p) && iconForEmoji(p) ? size + 1 : ctx.measureText(p).width;
  return w;
}
/** Escreve o texto trocando emojis por ícones de traço; devolve a largura usada. */
export function fillIcons(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, color: string, size: number, iconColor = '#c9b48a') {
  let px = x;
  const align = ctx.textAlign; ctx.textAlign = 'left';
  for (const p of pieces(t)) {
    if (isEmo(p)) {
      const img = iconImage(p, iconColor);
      if (img && img.complete && img.naturalWidth) ctx.drawImage(img, px, y - size * 0.82, size, size);
      if (img) { px += size + 1; continue; }
      ctx.save(); ctx.filter = engraveFilter; ctx.fillStyle = color; ctx.fillText(p, px, y); ctx.restore();
      px += ctx.measureText(p).width;
    } else {
      ctx.fillStyle = color; ctx.fillText(p, px, y);
      px += ctx.measureText(p).width;
    }
  }
  ctx.textAlign = align;
  return px - x;
}
