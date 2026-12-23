// Navegação: rumo, desvio de ilhas, e o deslocamento de cada navio.
import {
  patchMul,
} from '@seawar/shared';
import { DT, SKIRT, dist, clamp, type Vec, type PlayerShip, type Ship } from './comum.ts';
import { Itens } from './itens.ts';

export abstract class Movimento extends Itens {

  // ---------- comandos dos jogadores ----------
  commandMove(s: PlayerShip, x: number, y: number) {
    if (s.dead || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const p = this.shore({ x: clamp(x, 0, this.map.w), y: clamp(y, 0, this.map.h) }, s);
    s.destX = p.x; s.destY = p.y;
    this.tutorStep(s, 'navegar');
    if (s.boarding) { s.boarding = null; this.ev.notify(s, 'Abordagem cancelada: você soltou os ganchos.', 'bad'); }
    this.stopRepair(s);
  }
  /** Para o navio onde está, sem deslizar. */
  commandStop(s: PlayerShip) {
    s.destX = s.destY = null; s.vx = s.vy = 0;
  }
  /** Ponto sorteado no mar todo, com caminho reto livre de ilhas. */
  protected course(s: Vec): Vec | null {
    const blocks = this.map.islands.map((i) => ({ ...i, r: i.r + 70 }))
      .filter((c) => dist(s, c) > c.r); // o que já está em volta do navio não conta
    let spare: Vec | null = null;
    for (let k = 0; k < 30; k++) {
      const p = this.openSpot();
      if (!p || dist(p, s) < 500) continue;
      spare ??= p;
      const dx = p.x - s.x, dy = p.y - s.y, len = dx * dx + dy * dy;
      if (blocks.every((c) => { const t = clamp(((c.x - s.x) * dx + (c.y - s.y) * dy) / len, 0, 1); return Math.hypot(s.x + dx * t - c.x, s.y + dy * t - c.y) > c.r; })) return p;
    }
    return spare;
  }

  /** Clicou em terra: o destino passa a ser a praia mais próxima do clique (no meio da ilha, a do lado do navio). */
  protected shore(p: Vec, s: Vec): Vec {
    for (const is of this.map.islands) {
      const min = is.r + SKIRT, d = dist(p, is);
      if (d >= min) continue;
      const from = d > is.r * 0.35 ? p : s, a = Math.atan2(from.y - is.y, from.x - is.x);
      return { x: is.x + Math.cos(a) * min, y: is.y + Math.sin(a) * min };
    }
    return p;
  }
  /** Rumo até o destino: com uma ilha no caminho, sai pela tangente dela e acompanha a costa, pelo lado mais curto. */
  protected heading(s: Vec, to: Vec): number {
    const dx = to.x - s.x, dy = to.y - s.y, len = dx * dx + dy * dy, straight = Math.atan2(dy, dx);
    let first = 1, block: { x: number; y: number; r: number } | undefined, ring = 0;
    for (const is of this.map.islands) {
      const t = ((is.x - s.x) * dx + (is.y - s.y) * dy) / len;
      if (t <= 0 || t >= first && t > 1) continue; // ficou para trás, ou está depois do destino
      const r = clamp(dist(to, is) - 1, is.r + 32, is.r + SKIRT), k = Math.min(t, 1);
      if (Math.hypot(s.x + dx * k - is.x, s.y + dy * k - is.y) >= r) continue;
      if (!block || t < first) { block = is; first = t; ring = r; }
    }
    if (!block) return straight;
    const d = dist(s, block), center = Math.atan2(block.y - s.y, block.x - s.x);
    const turn = Math.atan2(Math.sin(straight - center), Math.cos(straight - center)), side = turn >= 0 ? 1 : -1;
    // longe: tangente do anel; colado: paralelo à costa, abrindo um pouco para voltar ao anel
    const off = d > ring ? Math.asin(ring / d) : Math.PI / 2 + Math.min(0.5, (ring - d) / 40);
    return center + side * off;
  }

  protected move(s: Ship) {
    if (s.kind === 'npc' && s.fortKey) return; // torre: fica na ilha
    if (s.freezeT > 0) { s.vx = s.vy = 0; return; } // preso no gelo
    if (s.kind === 'player' && s.hookT > 0) { s.vx = s.vy = 0; return; } // preso pelos ganchos
    if (s.destX == null || s.destY == null) { s.vx *= 0.9; s.vy *= 0.9; }
    else {
      const d = Math.hypot(s.destX - s.x, s.destY - s.y), player = s.kind === 'player';
      // o capitão navega sempre na mesma velocidade, na curva e na chegada; só as criaturas e navios do mar freiam ao chegar
      const arrive = player ? 1 : clamp(d / 110, 0.15, 1);
      const sp = s.speed * (s.slowT > 0 ? s.slowTo : 1) * arrive * patchMul(this.map, s); // algas prendem, o degelo empurra
      if (player && d <= Math.max(12, sp * DT)) { s.x = s.destX; s.y = s.destY; s.destX = s.destY = null; s.vx = s.vy = 0; } // para no ponto, sem passar dele
      else if (d < 12) { s.destX = s.destY = null; }
      else {
        // gira aos poucos em direção ao destino (sensação de navio)
        let diff = this.heading(s, { x: s.destX, y: s.destY }) - s.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        // perto do destino gira mais rápido: com o raio de curva maior que a distância, o navio ficaria orbitando o ponto
        const turn = Math.max(3, 2.5 * sp / d) * DT;
        s.angle += clamp(diff, -turn, turn);
        s.vx = Math.cos(s.angle) * sp; s.vy = Math.sin(s.angle) * sp;
      }
    }
    s.x = clamp(s.x + s.vx * DT, 40, this.map.w - 40);
    s.y = clamp(s.y + s.vy * DT, 40, this.map.h - 40);
    for (const is of this.map.islands) { // garantia: ninguém entra na ilha (o rumo já a contorna)
      const d = dist(s, is), min = is.r + 30;
      if (d < min && d > 0) { s.x = is.x + (s.x - is.x) / d * min; s.y = is.y + (s.y - is.y) / d * min; }
    }
  }
}
