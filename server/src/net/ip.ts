import type { IncomingMessage } from 'node:http';
import { config } from '../config.ts';

/**
 * Endereço de quem pediu. Atrás de um proxy (TRUST_PROXY), só vale o que o próprio proxy escreveu:
 * o Railway troca X-Real-IP pelo endereço verdadeiro; os outros acrescentam o deles ao FIM de
 * X-Forwarded-For. O começo da lista vem do navegador e pode ser inventado.
 */
export function clientIp(req: IncomingMessage): string {
  if (config.trustProxy) {
    const real = req.headers['x-real-ip'], fwd = req.headers['x-forwarded-for'];
    const ip = config.onRailway && typeof real === 'string' ? real : (Array.isArray(fwd) ? fwd.join(',') : fwd)?.split(',').at(-1);
    if (ip?.trim()) return ip.trim();
  }
  return req.socket.remoteAddress ?? '?';
}

/** Conta tentativas por chave numa janela de tempo. */
export class Limiter {
  private hits = new Map<string, { n: number; reset: number }>();
  constructor(private max: number, private windowMs: number, private now: () => number = Date.now) {}
  private live(key: string) {
    const a = this.hits.get(key);
    return a && a.reset > this.now() ? a : undefined;
  }
  /** true se a chave já passou do limite (não conta nada). */
  blocked(key: string) { return (this.live(key)?.n ?? 0) >= this.max; }
  /** Conta uma tentativa; true se ela passou do limite. */
  hit(key: string) {
    const over = this.blocked(key), a = this.live(key);
    if (a) a.n++;
    else {
      if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.reset <= this.now()) this.hits.delete(k);
      this.hits.set(key, { n: 1, reset: this.now() + this.windowMs });
    }
    return over;
  }
  clear(key: string) { this.hits.delete(key); }
}
