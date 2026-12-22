// Busca e filtro por seção para janelas de lista (loja do porto e mercado).
// A barra fica fora do corpo da janela, então sobrevive aos redesenhos; depois de cada
// redesenho, chame applySearch(corpo) para reaplicar o que está digitado.

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

interface Bar { q: HTMLInputElement; cat: HTMLSelectElement; onQuery?: (q: string) => void }
const bars = new Map<HTMLElement, Bar>();

/** Põe a barra de busca logo acima do corpo da janela. */
export function attachSearch(body: HTMLElement, placeholder: string, onQuery?: (q: string) => void) {
  if (bars.has(body)) return;
  const bar = document.createElement('div');
  bar.className = 'list-search';
  bar.innerHTML = `<input type="search" placeholder="${placeholder}" aria-label="${placeholder}"><select aria-label="Seção"><option value="">Todas as seções</option></select>`;
  body.before(bar);
  const b: Bar = { q: bar.querySelector('input')!, cat: bar.querySelector('select')!, onQuery };
  b.cat.hidden = !!onQuery; // a janela tem categorias próprias
  bars.set(body, b);
  b.q.oninput = b.cat.onchange = () => { applySearch(body); body.scrollTop = 0; };
  b.q.onkeydown = (e) => { if (e.key === 'Escape') { b.q.value = ''; applySearch(body); } e.stopPropagation(); };
}

/** Mostra só as linhas que batem com o texto e a seção escolhida; esconde seções vazias. */
export function applySearch(body: HTMLElement) {
  const b = bars.get(body);
  if (!b) return;
  b.onQuery?.(b.q.value.trim());
  const q = norm(b.q.value.trim()), cat = b.cat.value, filtering = !!q || !!cat;
  const nodes = [...body.querySelectorAll<HTMLElement>('h4, .shop-row, .shop-note, .mk-sell')];
  // refaz a lista de seções (o corpo pode ter mudado)
  const titles = nodes.filter((n) => n.tagName === 'H4' && !n.parentElement?.closest('[hidden]')).map((h) => h.textContent!.replace(/\s*\(\d+\)$/, '').trim());
  const opts = [...new Set(titles)];
  if (opts.join('|') !== [...b.cat.options].slice(1).map((o) => o.value).join('|')) {
    b.cat.innerHTML = `<option value="">Todas as seções</option>${opts.map((t) => `<option value="${t.replace(/"/g, '&quot;')}">${t}</option>`).join('')}`;
    b.cat.value = opts.includes(cat) ? cat : '';
  }
  // agrupa por seção, na ordem do documento
  type Sec = { h: HTMLElement | null; title: string; rows: HTMLElement[]; extra: HTMLElement[] };
  const secs: Sec[] = [{ h: null, title: '', rows: [], extra: [] }];
  for (const n of nodes) {
    if (n.tagName === 'H4') secs.push({ h: n, title: n.textContent!.replace(/\s*\(\d+\)$/, '').trim(), rows: [], extra: [] });
    else if (n.classList.contains('shop-row')) secs.at(-1)!.rows.push(n);
    else secs.at(-1)!.extra.push(n);
  }
  for (const s of secs) {
    const inCat = !cat || s.title === cat;
    let any = false;
    for (const r of s.rows) {
      const ok = inCat && (!q || norm(r.textContent ?? '').includes(q));
      r.hidden = !ok; any ||= ok;
    }
    if (s.h) s.h.hidden = filtering && !any && !(inCat && !q);
    for (const e of s.extra) e.hidden = filtering && (!inCat || (!!q && s.h !== null));
  }
  let empty = body.querySelector<HTMLElement>('.search-empty');
  const none = filtering && !secs.some((s) => s.rows.some((r) => !r.hidden && !r.parentElement?.closest('[hidden]')));
  if (none && !empty) { empty = document.createElement('p'); empty.className = 'shop-note search-empty'; empty.textContent = 'Nada encontrado.'; body.prepend(empty); }
  if (empty) empty.hidden = !none;
}
