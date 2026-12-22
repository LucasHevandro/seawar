// Tradutor de textos prontos: recebe a frase em português, como o jogo a escreveu, e devolve em inglês.
// O dicionário tem frases inteiras e modelos com campos ("Faltam {} de ouro."). O que o campo trouxer
// (nome de item, de mar…) é traduzido também; nomes de capitães e números passam iguais.
interface Model { literal: string; weight: number; re: RegExp; en: string[] }
const LETTER = /\p{L}/u;

export function makeTranslator(dict: Record<string, string>) {
  const exact = new Map<string, string>(), models: Model[] = [], parts: [string, string, number][] = [];
  for (const [pt, en] of Object.entries(dict)) {
    if (!pt.includes('{}')) { exact.set(pt, en); continue; }
    const seg = pt.split('{}'), out = en.split('{}');
    const literal = seg.reduce((a, b) => (b.trim().length > a.trim().length ? b : a), '');
    if (seg.some((s) => LETTER.test(s))) models.push({ literal, weight: seg.join('').length, en: out,
      re: new RegExp(`^${seg.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)')}$`) });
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
    for (const m of models) {
      if (!s.includes(m.literal)) continue;
      const f = m.re.exec(s);
      if (f) return m.en.map((e, i) => (i ? field(f[i]!, depth) : '') + e).join('');
    }
    // ícone ou sinal em volta: "🔨 Reparo", "(Nível 3)"
    const w = /^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u.exec(s);
    if (w && (w[1] || w[3]) && w[2]) { const r = core(w[2], depth); if (r !== null) return w[1] + r + w[3]; }
    // lista: "3 minas, 2 kits de reparo"
    for (const sep of [' · ', ', ', ' e ']) {
      if (!s.includes(sep)) continue;
      const list = s.split(sep), done = list.map((x) => core(x, depth));
      if (done.some((x) => x !== null)) return done.map((x, i) => x ?? list[i]!).join(sep === ' e ' ? ' and ' : sep);
    }
    const n = /^([\d.,+%×-]+) ([\s\S]+)$/.exec(s); // "5 kits de reparo"
    if (n) { const r = exact.get(n[2]!); if (r !== undefined) return `${n[1]} ${r}`; }
    return null;
  };
  const field = (s: string, depth: number): string => (depth > 3 || !LETTER.test(s) ? s : keepSpace(s, depth + 1));
  const keepSpace = (raw: string, depth: number) => {
    const s = raw.trim(), at = raw.indexOf(s), r = s ? core(s.replace(/\s+/g, ' '), depth) : null;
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
