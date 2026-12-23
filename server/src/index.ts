import { TICK_RATE, isEventKey, isSeasonKey } from '@seawar/shared';
import { startClock } from './clock.ts';
import { backupIfDue } from './backup.ts';
import { alertOwner } from './alerta.ts';
import { AuthService } from './auth.ts';
import { config } from './config.ts';
import { SqliteRepo } from './db/sqlite.ts';
import { GameServer } from './net/game-server.ts';
import { createHttpServer } from './net/http.ts';

// Para usar PostgreSQL no futuro: implemente Repo em db/postgres.ts e troque aqui.
const repo = new SqliteRepo(config.dbFile);
const auth = new AuthService(repo);
const game = new GameServer(repo, auth);
await game.load();
if (isEventKey(config.eventNow)) game.events.startNow(config.eventNow);
if (config.seasonNow) game.events.forcedSeason = isSeasonKey(config.seasonNow) ? config.seasonNow : null;
const http = createHttpServer(auth);
game.attach(http);

const stopClock = startClock(1000 / TICK_RATE, () => game.tick());
const saveTimer = setInterval(() => game.flush().catch((e) => console.error('[save]', e)), config.saveIntervalMs);
const backup = () => backupIfDue(config.backupDir, (f) => repo.backup(f), config.backupEveryMs, config.backupKeep)
  .then((f) => { if (f) console.log(`[cópia] ${f}`); }, (e) => { console.error('[cópia]', e); void alertOwner('copia', 'a cópia de segurança do banco falhou.'); });
void backup();
const backupTimer = setInterval(backup, 3_600_000);
const cleanupTimer = setInterval(() => repo.deleteExpiredSessions(Date.now()), 3_600_000);

http.listen(config.port, () => {
  console.log(`Servidor de jogo em http://localhost:${config.port}  (WebSocket em /ws, banco: ${config.dbFile})`);
});

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('Salvando progresso e desligando…');
  game.announceRestart();
  stopClock(); clearInterval(saveTimer); clearInterval(cleanupTimer); clearInterval(backupTimer);
  http.close();
  try { await game.flushAll(); } finally { await repo.close(); process.exit(0); }
}
// Uma promessa sem dono só é registrada; um erro fora de controle grava todo mundo e sai (a hospedagem religa).
process.on('unhandledRejection', (e) => console.error('[promessa]', e));
process.on('uncaughtException', (e) => {
  console.error('[erro fatal]', e);
  setTimeout(() => process.exit(1), 8000).unref();
  const told = alertOwner('fatal', 'erro fatal; o servidor gravou todos e vai reiniciar. Veja o registro.');
  game.flushAll().catch((x) => console.error('[save]', x)).then(() => told).finally(() => process.exit(1));
});
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
