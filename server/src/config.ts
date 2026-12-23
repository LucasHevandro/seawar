import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');

// "npm start" passa --production (funciona igual no Windows e no Linux, sem depender de NODE_ENV).
const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

/** Identidade do cliente compilado (client/vite.config.ts a grava junto do build). Vazia = não confere a versão. */
function clientBuild() {
  if (!production) return '';
  try { return String((JSON.parse(fs.readFileSync(path.join(ROOT, 'client', 'dist', 'build.json'), 'utf8')) as { id?: string }).id ?? ''); } catch { return ''; }
}

export const config = {
  // Em produção, a hospedagem costuma definir PORT. Em dev o Vite repassa para a 3000
  // (ver client/vite.config.ts), então ignoramos PORT — que pode ser a porta do próprio Vite.
  port: Number(production ? process.env.PORT : process.env.GAME_PORT) || 3000,
  production,

  /** Arquivo SQLite. Em produção futura, troque o repositório por PostgreSQL (veja db/repo.ts). */
  dbFile: process.env.DB_FILE || path.join(ROOT, 'data', 'seawar.db'),
  /** Build do cliente servido em produção (npm run build). */
  clientDist: path.join(ROOT, 'client', 'dist'),
  clientBuild: clientBuild(),
  /** Onde a ferramenta de sprites grava (somente desenvolvimento). */
  assetsDir: path.join(ROOT, 'client', 'public', 'assets'),
  /** Pasta das cópias de segurança e quantas guardar. */
  backupDir: process.env.BACKUP_DIR || path.join(path.dirname(process.env.DB_FILE || path.join(ROOT, 'data', 'seawar.db')), 'backups'),
  backupEveryMs: 12 * 3_600_000,
  backupKeep: 14,
  /** Capitães que moderam o jogo (nomes separados por vírgula). */
  admins: (process.env.ADMINS ?? '').split(',').map((n) => n.trim().toLowerCase()).filter(Boolean),
  /** Conexões de jogo abertas ao mesmo tempo: por endereço e no total. */
  maxConnsPerIp: Number(process.env.MAX_CONNS_PER_IP) || 12,
  maxConns: Number(process.env.MAX_CONNS) || 500,
  /** O Railway define estas variáveis sozinho. */
  onRailway: !!(process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_ENVIRONMENT_ID),
  /** Atrás de um proxy reverso (Nginx, Caddy, Railway…): usa o endereço que o proxy informa (veja net/ip.ts). */
  trustProxy: process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true',
  sessionDays: 30,
  saveIntervalMs: 5_000,
  /** endereço que recebe avisos de problema grave (vazio = nenhum) */
  alertWebhook: process.env.ALERT_WEBHOOK ?? '',
  /** Só em desenvolvimento: liga este evento ao subir o servidor (mare_dourada, kraken ou perolas), para testar. */
  eventNow: production ? undefined : process.env.SEAWAR_EVENT,
  /** Só em desenvolvimento: força a temporada (geada, regata, farol, brumas ou nenhuma). */
  seasonNow: production ? undefined : process.env.SEAWAR_SEASON,
};
