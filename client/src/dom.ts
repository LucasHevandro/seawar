// Escrita econômica na página: a interface é atualizada várias vezes por segundo, mas quase nada
// muda de uma vez para a outra. Escrever o mesmo valor de novo ainda obriga o navegador a refazer
// o texto, os ícones e o layout; aqui só passa o que mudou.
class Live {
  private last = new Map<string, unknown>();
  constructor(private el: HTMLElement) {}
  private put(k: string, v: unknown, write: () => void) { if (this.last.get(k) !== v) { this.last.set(k, v); write(); } }
  // texto e HTML dividem a mesma lembrança: um apaga o outro (os ícones trocam o conteúdo depois, por isso não dá para reler)
  set textContent(v: string) { this.put('body', 't' + v, () => { this.el.textContent = v; }); }
  set innerHTML(v: string) { this.put('body', 'h' + v, () => { this.el.innerHTML = v; }); }
  set title(v: string) { if (this.el.title !== v) this.el.title = v; }
  set hidden(v: boolean) { if (this.el.hidden !== v) this.el.hidden = v; }
  set disabled(v: boolean) { const b = this.el as HTMLButtonElement; if (b.disabled !== v) b.disabled = v; }
  css(prop: 'width' | 'transform' | 'color' | 'background' | 'display', v: string) { this.put(prop, v, () => { this.el.style[prop] = v; }); }
  cls(name: string, on: boolean) { if (this.el.classList.contains(name) !== on) this.el.classList.toggle(name, on); }
  data(name: string, v: string) { if (this.el.dataset[name] !== v) this.el.dataset[name] = v; }
}
const cache = new WeakMap<HTMLElement, Live>();
/** Versão econômica de um elemento. Use só em quem é sempre escrito por aqui. */
export function live(el: HTMLElement) {
  let l = cache.get(el);
  if (!l) cache.set(el, l = new Live(el));
  return l;
}
export const $live = (id: string) => live(document.getElementById(id)!);

const HTML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Texto de fora (nomes, mensagens) dentro de HTML: sem isto, um nome viraria código na página. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => HTML[c]!);
