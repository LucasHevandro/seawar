import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');

// "npm start" passa --production (funciona igual no Windows e no Linux, sem depender de NODE_ENV).
const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

export const config = {
  // Em produção, a hospedagem costuma definir PORT. Em dev o Vite repassa para a 3000
  // (ver client/vite.config.ts), então ignoramos PORT — que pode ser a porta do próprio Vite.
  port: Number(production ? process.env.PORT : process.env.GAME_PORT) || 3000,
  production,

  /** Arquivo SQLite. Em produção futura, troque o repositório por PostgreSQL (veja db/repo.ts). */
  dbFile: process.env.DB_FILE || path.join(ROOT, 'data', 'seawar.db'),
  /** Build do cliente servido em produção (npm run build). */
  clientDist: path.join(ROOT, 'client', 'dist'),
  /** Onde a ferramenta de sprites grava (somente desenvolvimento). */
  assetsDir: path.join(ROOT, 'client', 'public', 'assets'),
  /** Atrás de um proxy reverso (Nginx, Caddy, Render, Fly…): usa o IP de X-Forwarded-For no limite de tentativas de login. */
  trustProxy: process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true',
  sessionDays: 30,
  saveIntervalMs: 10_000,
  /** Só em desenvolvimento: liga este evento ao subir o servidor (mare_dourada, kraken ou perolas), para testar. */
  eventNow: production ? undefined : process.env.SEAWAR_EVENT,
  /** Só em desenvolvimento: força a temporada (geada, regata, farol, brumas ou nenhuma). */
  seasonNow: production ? undefined : process.env.SEAWAR_SEASON,
};
