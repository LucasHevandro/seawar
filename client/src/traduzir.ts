// Tradutor de textos prontos: recebe a frase em português, como o jogo a escreveu, e devolve em inglês.
// O dicionário tem frases inteiras e modelos com campos ("Faltam {} de ouro."). O que o campo trouxer
// (nome de item, de mar…) é traduzido também; nomes de capitães e números passam iguais.
/** Ícone ou marca na frente do texto. */
const ICON = /^[^\p{L}\p{N}[({+\-«"]+/u;
interface Model { seg: string[]; literal: string; weight: number; weak: boolean; re: RegExp; en: string[] }
const LETTER = /\p{L}/u;
/** Cara de nome de capitão: uma palavra só, com maiúscula, algarismo ou _. */
const NAME = /^(?=.*[A-Z0-9_])[A-Za-z0-9_]+$/;

/** Nome próprio com artigo na frente: "a Fenda Vulcânica", "no Mar das Cinzas". */
const ARTICLE = /^([oa]|[dn][oa]|ao|à) (?=\p{Lu})/iu;
const THE: Record<string, string> = { o: 'the', a: 'the', do: 'of the', da: 'of the', no: 'in the', na: 'in the', ao: 'to the', à: 'to the' };
/** Horário na frente das linhas do registro de combate. */
const CLOCK = /^\d\d:\d\d:\d\d /;

const SENTENCE = /(?<=[.!?]) /, count = (s: string) => s.split('{}').length;
/** O dicionário e, com menos prioridade, os pedaços em que a página mostra uma frase:
    sem o ícone da frente, sem o campo da ponta e cada frase sozinha. */
function variants(dict: Record<string, string>): [string, string][] {
  const all: [string, string][] = Object.entries(dict).map(([pt, en]) => [pt.replace(/\{\w+\}/g, '{}'), en.replace(/\{\w+\}/g, '{}')]);
  const extra: [string, string][] = [];
  for (const [pt, en] of all) {
    const icon = ICON.exec(pt)?.[0], a = pt.split(SENTENCE), b = en.split(SENTENCE);
    if (icon && en.startsWith(icon) && pt[icon.length] !== '{') extra.push([pt.slice(icon.length), en.slice(icon.length)]);
    if (/^\{\} ?\p{L}/u.test(pt) && /^\{\} ?\p{L}/u.test(en) && pt.length > 20) extra.push([pt.replace(/^\{\} ?/, ''), en.replace(/^\{\} ?/, '')]);
    if (pt.endsWith(' {}') && en.endsWith(' {}') && pt.length > 20) extra.push([pt.slice(0, -3), en.slice(0, -3)]);
    if (a.length > 1 && a.length === b.length && a.every((s, i) => count(s) === count(b[i]!))) a.forEach((s, i) => { if (s.length > 8) extra.push([s, b[i]!]); });
  }
  return [...all, ...extra];
}

export function makeTranslator(dict: Record<string, string>) {
  const exact = new Map<string, string>(), models: Model[] = [], parts: [string, string, number][] = [];
  for (const [pt, en] of variants(dict)) {
    if (!pt.includes('{}')) { if (!exact.has(pt)) exact.set(pt, en); continue; }
    const seg = pt.split('{}'), out = en.split('{}');
    const literal = seg.reduce((a, b) => (b.trim().length > a.trim().length ? b : a), '');
    if (seg.some((s) => LETTER.test(s))) models.push({ seg, literal, weight: seg.join('').length, en: out,
      weak: seg.join('').replace(/[^\p{L}]/gu, '').length < 6,
      re: new RegExp(`^${seg.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).reduce((a, s, i) => a + (s === '' && i < seg.length - 1 && /\p{L}$/u.test(seg[i - 1]!) ? '(s?)' : seg[i] === '' && i < seg.length - 1 ? '([\\d.,]+|[\\s\\S]*?)' : '([\\s\\S]*?)') + s)}$`) });
    // na página, o campo pode ser um elemento (um ícone, um <b>) e a frase chega em pedaços
    if (seg.length === out.length) seg.forEach((s, i) => { if (s.trim().length > 2 && LETTER.test(s) && out[i]!.trim()) parts.push([s.trim(), out[i]!.trim(), seg.length]); });
  }
  parts.sort((a, b) => a[2] - b[2]);
  for (const [pt, en] of parts) if (!exact.has(pt)) exact.set(pt, en);
  models.sort((a, b) => b.weight - a.weight); // o modelo mais específico primeiro

  const cache = new Map<string, string>();
  const core = (s: string, depth: number): string | null => {
    const hit = exact.get(s);
    if (hit !== undefined) return hit;
    // "velocidade" e "Velocidade" são a mesma palavra
    const c = s[0]!, up = c.toUpperCase(), low = c.toLowerCase(), other = exact.get((c === up ? low : up) + s.slice(1));
    if (other !== undefined && up !== low) return (c === up ? other[0]!.toUpperCase() : other[0]!.toLowerCase()) + other.slice(1);
    const clock = CLOCK.exec(s)?.[0];
    if (clock) { const r = core(s.slice(clock.length), depth); return r === null ? null : clock + r; }
    const art = ARTICLE.exec(s), named = art && exact.get(s.slice(art[0].length));
    if (art && named) { const the = THE[art[1]!.toLowerCase()]!; return `${art[1] === art[1]!.toLowerCase() ? the : the[0]!.toUpperCase() + the.slice(1)} ${named}`; }
    const tail = /^(.+) \(([^()]+)\)$/.exec(s); // "Kit de reparo (6)"
    if (tail && /^[\d.,/]+$/.test(tail[2]!)) { const r = core(tail[1]!, depth); if (r !== null) return `${r} (${tail[2]})`; }
    // ícone na frente: "⚓ Bem-vindo a bordo…" vale o mesmo modelo que sem ele
    const icon = ICON.exec(s)?.[0] ?? '', bare = s.slice(icon.length);
    if (icon) { const r = exact.get(bare); if (r !== undefined) return icon + r; }
    // começa com uma frase conhecida: ela sai inteira, e o resto se traduz à parte
    const [first, ...rest] = s.split(SENTENCE), known = rest.length ? exact.get(first!) : undefined;
    const split = () => `${known} ${core(rest.join(' '), depth) ?? rest.join(' ')}`;
    for (const m of models) {
      if (known !== undefined && m.weight <= first!.length) return split(); // só um modelo maior que a frase ganha dela
      if (!s.includes(m.literal)) continue;
      let f = m.re.exec(s), lead = '';
      if (!f && icon) { f = m.re.exec(bare); lead = icon; }
      const r = f && fill(m, f, depth);
      if (r) return lead + r;
    }
    if (known !== undefined) return split();
    const listed = (sep: string) => {
      if (!s.includes(sep)) return null;
      const list = s.split(sep), done = list.map((x) => core(x, depth));
      return done.some((x) => x !== null) ? done.map((x, i) => x ?? list[i]!).join(sep === ' e ' ? ' and ' : sep) : null;
    };
    const items = listed(' · ');
    if (items !== null) return items;
    const note = /^(.+) \(([^()]+)\)$/.exec(s); // "Tesouro comum (+3% ouro das caçadas)"
    if (note) { const x = core(note[1]!, depth), y = core(note[2]!, depth); if (x !== null || y !== null) return `${x ?? note[1]} (${y ?? note[2]})`; }
    // sinal em volta: "(Nível 3)"
    const w = /^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u.exec(s);
    if (w && (w[1] || w[3]) && w[2]) { const r = core(w[2], depth); if (r !== null) return w[1] + r + w[3]; }
    // várias frases seguidas
    for (const cut of [SENTENCE, /(?<=:) /]) {
      const phrases = s.split(cut);
      if (phrases.length < 2) continue;
      const done = phrases.map((x) => core(x, depth));
      if (done.some((x) => x !== null)) return done.map((x, i) => x ?? phrases[i]!).join(' ');
    }
    // lista: "3 minas, 2 kits de reparo"
    for (const sep of [', ', ' e ']) { const r = listed(sep); if (r !== null) return r; }
    const n = /^([\d.,+%×-]+) ([\s\S]+)$/.exec(s); // "5 kits de reparo"
    if (n) { const r = core(n[2]!, depth); if (r !== null) return `${n[1]} ${r}`; }
    return null;
  };
  /** Monta a frase; recusa o modelo quando sobra num campo algo que não é número, nome nem texto conhecido. */
  const fill = (m: Model, f: RegExpExecArray, depth: number): string | null => {
    // campos vizinhos ("no {} {}"): o corte certo é o que deixa um nome conhecido no primeiro
    for (let i = 1; i < f.length - 1; i++) {
      if (m.seg[i] !== ' ' || !LETTER.test(f[i]!) || exact.has(f[i]!)) continue;
      const words = `${f[i]} ${f[i + 1]}`.split(' ');
      for (let k = 1; k < words.length; k++) {
        const a = words.slice(0, k).join(' '), b = words.slice(k).join(' ');
        if (exact.has(a) && field(b, depth) !== b) { f[i] = a; f[i + 1] = b; break; }
      }
    }
    let out = m.en[0]!;
    for (let i = 1; i < f.length; i++) {
      const raw = f[i]!, r = field(raw, depth);
      if (r === raw && /\p{L}{2}/u.test(raw) && ((m.weak && !NAME.test(raw)) || raw.length > 24 || /[.!?:·%] /.test(raw))) return null;
      out += r + m.en[i]!;
    }
    return out;
  };
  const field = (s: string, depth: number): string => (depth > 3 || !LETTER.test(s) ? s : keepSpace(s, depth + 1));
  const keepSpace = (raw: string, depth: number) => {
    const s = raw.trim(), at = raw.indexOf(s);
    if (/\n(?! )/.test(s) && !exact.has(s.replace(/\s+/g, ' '))) return raw.split('\n').map((l): string => keepSpace(l, depth)).join('\n');
    const r = s ? core(s.replace(/\s+/g, ' '), depth) : null;
    return r === null ? raw : raw.slice(0, at) + r + raw.slice(at + s.length);
  };
  return (raw: string): string => {
    if (!LETTER.test(raw)) return raw;
    let r = cache.get(raw);
    if (r === undefined) {
      if (cache.size > 4000) cache.clear();
      cache.set(raw, r = keepSpace(raw, 0));
    }
    return r;
  };
}
