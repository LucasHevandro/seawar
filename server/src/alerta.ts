// Aviso de problema grave para quem cuida do servidor (Discord, Slack ou outro webhook que aceite JSON).
// Sem ALERT_WEBHOOK, nada sai daqui: fica só no registro.
import { config } from './config.ts';

const last = new Map<string, number>();
const EVERY_MS = 10 * 60_000;

/** `kind` agrupa avisos iguais (no máximo um a cada 10 minutos). Nunca lança erro. */
export async function alertOwner(kind: string, text: string, now = Date.now()): Promise<boolean> {
  if (!config.alertWebhook || now - (last.get(kind) ?? -Infinity) < EVERY_MS) return false;
  last.set(kind, now);
  const msg = `⚠ Seawar: ${text}`.slice(0, 500);
  try {
    const r = await fetch(config.alertWebhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: msg, text: msg }), signal: AbortSignal.timeout(4000) });
    return r.ok;
  } catch { return false; }
}
