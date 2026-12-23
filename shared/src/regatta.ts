// Regata das Boias: minigame solo no Mar do Farol. Sai da boia do meio do mar, passa pelas boias na ordem e
// volta ao farol contra o relógio. O servidor mede o tempo; o melhor de cada capitão na semana
// da liga entra num ranking próprio, e os três primeiros levam pérolas quando a semana fecha.
import type { Circle } from './constants.ts';

export const REGATTA = {
  /** boias no percurso (a última é a própria largada: a chegada) */
  buoys: 8,
  /** distância para contar a passagem pela boia */
  radius: 90,
  /** distância entre uma boia e a seguinte */
  gap: [520, 820] as [number, number],
  /** margem da borda do mar e folga das ilhas */
  margin: 260, islandGap: 140,
  /** velocidades de referência (unidades por segundo) para as medalhas e o tempo-limite */
  medal: { ouro: 165, prata: 135, bronze: 105 },
  limitSpeed: 55,
  /** ouro na chegada (sempre) */
  gold: 3000, goldPerRank: 150,
  /** pérolas quando melhora a própria marca da semana, pela medalha */
  pearls: { ouro: 400, prata: 200, bronze: 100 },
  /** insígnias da liga por pérola do prêmio da semana */
  insignia: 0.03,
  /** prêmio dos três primeiros da semana, em pérolas */
  prizes: [3000, 2000, 1000],
  /** linhas do ranking */
  top: 10,
} as const;
export type RegattaMedal = keyof typeof REGATTA.medal;
export const MEDAL_ICON: Record<RegattaMedal, string> = { ouro: '🥇', prata: '🥈', bronze: '🥉' };

/** Sorteio repetível (mesma semente, mesmo percurso para todos). */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Percurso do dia: boias em volta do meio do mar, longe das ilhas; a última é a chegada, na boia de largada. */
export function regattaCourse(day: string, sea: { w: number; h: number; islands: readonly Circle[]; start: { x: number; y: number } }): { x: number; y: number }[] {
  const r = rng(`regata:${day}`), m = REGATTA.margin;
  const free = (p: { x: number; y: number }) => p.x > m && p.y > m && p.x < sea.w - m && p.y < sea.h - m
    && !sea.islands.some((is) => Math.hypot(p.x - is.x, p.y - is.y) < is.r + REGATTA.islandGap)
    && Math.hypot(p.x - sea.start.x, p.y - sea.start.y) > 380;
  const pts: { x: number; y: number }[] = [];
  let at = { x: sea.start.x, y: sea.start.y }, ang = r() * Math.PI * 2;
  for (let guard = 0; pts.length < REGATTA.buoys - 1 && guard < 200; guard++) {
    let next: { x: number; y: number } | null = null;
    for (let tries = 0; tries < 60 && !next; tries++) {
      // vira aos poucos, para o percurso dar a volta e terminar perto da largada
      const a = ang + (r() - 0.3) * 1.6, d = REGATTA.gap[0] + r() * (REGATTA.gap[1] - REGATTA.gap[0]);
      const q = { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d };
      if (free(q) && pts.every((p) => Math.hypot(p.x - q.x, p.y - q.y) > 300)) { next = q; ang = a + 0.55; }
    }
    if (!next) { ang += 1.2; continue; } // sem lugar nessa direção: vira e tenta de novo
    pts.push({ x: Math.round(next.x), y: Math.round(next.y) });
    at = next;
  }
  pts.push({ x: sea.start.x, y: sea.start.y });
  return pts;
}

/** Comprimento do percurso saindo da largada. */
export function courseLength(pts: { x: number; y: number }[], from: { x: number; y: number }) {
  let d = 0, at = from;
  for (const p of pts) { d += Math.hypot(p.x - at.x, p.y - at.y); at = p; }
  return d;
}
/** Tempo (s) de cada medalha e o limite, pelo comprimento do percurso. */
export function regattaTimes(len: number) {
  return { ouro: len / REGATTA.medal.ouro, prata: len / REGATTA.medal.prata, bronze: len / REGATTA.medal.bronze, limit: len / REGATTA.limitSpeed + 30 };
}
export function regattaMedal(sec: number, len: number): RegattaMedal | null {
  const t = regattaTimes(len);
  return sec <= t.ouro ? 'ouro' : sec <= t.prata ? 'prata' : sec <= t.bronze ? 'bronze' : null;
}
/** "1:23.4" */
export const fmtRace = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor(ms / 100) % 10}`;

/** Corrida em andamento, como o capitão recebe. */
export interface RegattaRun { i: number; t: number; pts: { x: number; y: number }[]; lim: number }
/** Ranking da semana. */
export interface RegattaSnap { top: { name: string; ms: number }[]; me: { best: number | null; rank: number | null }; len: number }
