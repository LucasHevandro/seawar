// Moderação pelo chat: qualquer capitão denuncia; os nomes de ADMINS punem, avisam e leem as denúncias.
import type { ServerMsg } from '@seawar/shared';
import { Limiter } from '../net/ip.ts';
import type { Account, Repo } from '../db/repo.ts';
import type { PlayerShip } from './world.ts';

export interface ModerationHooks {
  send(p: PlayerShip, msg: ServerMsg): void;
  broadcast(msg: ServerMsg): void;
  /** fecha as conexões da conta */
  kick(accountId: number, reason: string): void;
  /** o silêncio da conta mudou (vale já para quem está conectado) */
  muted(accountId: number, until: number): void;
}

const MIN = 60_000, DAY = 86_400_000, FOREVER = 100 * 365 * DAY;
const HELP = 'Moderação: /silenciar Nome minutos · /falar Nome · /expulsar Nome motivo · /banir Nome dias motivo (0 dias = para sempre) · /desbanir Nome · /denuncias · /resolver Nome · /aviso texto';
const when = (at: number) => new Date(at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
/** Texto do banimento para quem tenta entrar. */
export const banText = (a: Account, now = Date.now()) => a.bannedUntil <= now ? null
  : `Conta suspensa ${a.bannedUntil - now > 50 * 365 * DAY ? 'para sempre' : `até ${when(a.bannedUntil)}`}${a.banReason ? `: ${a.banReason}` : '.'}`;

export class ModerationService {
  /** últimas falas públicas, para dar contexto às denúncias */
  private said: { id: number; text: string }[] = [];
  private reports = new Limiter(5, 10 * MIN);
  constructor(private repo: Repo, private admins: readonly string[], private hooks: ModerationHooks) {}

  isAdmin(p: PlayerShip) { return this.admins.includes(p.name.toLowerCase()); }
  heard(p: PlayerShip, text: string) {
    this.said.push({ id: p.accountId, text });
    if (this.said.length > 500) this.said.shift();
  }
  private say(p: PlayerShip, text: string, kind?: 'good' | 'bad') { this.hooks.send(p, { type: 'notice', text, ...(kind ? { kind } : {}) }); }

  /** Trata um comando do chat (texto que começa com "/"). */
  async command(p: PlayerShip, text: string) {
    const [cmd = '', name = '', ...rest] = text.slice(1).split(' '), c = cmd.toLowerCase();
    if (c === 'denunciar') return this.report(p, name, rest.join(' '));
    if (!this.isAdmin(p)) return this.say(p, `Comando desconhecido: /${cmd.slice(0, 20)}. Os comandos estão em Opções › Chat.`, 'bad');
    if (c === 'denuncias') return this.list(p);
    if (c === 'aviso') {
      const t = [name, ...rest].join(' ').trim();
      if (t) { this.hooks.broadcast({ type: 'announce', text: `📢 ${t}` }); await this.log(p, 'aviso', '', t); }
      return;
    }
    if (!['silenciar', 'falar', 'expulsar', 'banir', 'desbanir', 'resolver'].includes(c)) return this.say(p, HELP);
    const target = name ? await this.repo.findAccountByUsername(name) : null;
    if (!target) return this.say(p, `Nenhuma conta chamada ${name.slice(0, 20) || '?'}.`, 'bad');
    if (this.admins.includes(target.username.toLowerCase())) return this.say(p, 'Moderadores não punem uns aos outros.', 'bad');
    const now = Date.now(), n = Number(rest[0]);
    if (c === 'silenciar') {
      if (!(n > 0)) return this.say(p, 'Diga por quantos minutos: /silenciar Nome 30', 'bad');
      const until = now + Math.min(n * MIN, 365 * DAY);
      await this.repo.setMute(target.id, until);
      this.hooks.muted(target.id, until);
      this.say(p, `${target.username} não fala até ${when(until)}.`, 'good');
    } else if (c === 'falar') {
      await this.repo.setMute(target.id, 0);
      this.hooks.muted(target.id, 0);
      this.say(p, `${target.username} pode falar de novo.`, 'good');
    } else if (c === 'expulsar') {
      this.hooks.kick(target.id, `Você foi desconectado pela moderação${rest.length ? `: ${rest.join(' ')}` : '.'}`);
      this.say(p, `${target.username} foi desconectado.`, 'good');
    } else if (c === 'banir') {
      if (!(n >= 0)) return this.say(p, 'Diga por quantos dias (0 = para sempre): /banir Nome 7 motivo', 'bad');
      const until = now + (n === 0 ? FOREVER : Math.min(n * DAY, FOREVER)), reason = rest.slice(1).join(' ').slice(0, 120);
      await this.repo.setBan(target.id, until, reason);
      await this.repo.deleteSessionsOf(target.id);
      this.hooks.kick(target.id, banText({ ...target, bannedUntil: until, banReason: reason })!);
      this.say(p, `${target.username} foi banido${n === 0 ? ' para sempre' : ` até ${when(until)}`}.`, 'good');
    } else if (c === 'desbanir') {
      await this.repo.setBan(target.id, 0, '');
      this.say(p, `${target.username} pode entrar de novo.`, 'good');
    } else {
      const closed = await this.repo.closeReports(target.id);
      this.say(p, closed === 1 ? `1 denúncia contra ${target.username} encerrada.` : `${closed} denúncias contra ${target.username} encerradas.`, 'good');
    }
    await this.log(p, c, target.username, rest.join(' '));
  }

  private async report(p: PlayerShip, name: string, reason: string) {
    if (!name || !reason.trim()) return this.say(p, 'Escreva assim: /denunciar Nome motivo', 'bad');
    const target = await this.repo.findAccountByUsername(name);
    if (!target) return this.say(p, `Nenhum capitão chamado ${name.slice(0, 20)}.`, 'bad');
    if (target.id === p.accountId) return;
    if (this.reports.hit(String(p.accountId))) return this.say(p, 'Você já mandou várias denúncias. Espere alguns minutos.', 'bad');
    const context = this.said.filter((s) => s.id === target.id).slice(-5).map((s) => s.text).join(' | ');
    await this.repo.addReport({ at: Date.now(), reporter: p.accountId, reporterName: p.name, target: target.id, targetName: target.username, reason: reason.slice(0, 160), context });
    this.say(p, `Denúncia contra ${target.username} enviada à moderação. Para não ver mais as mensagens: /ignorar ${target.username}`, 'good');
  }
  private async list(p: PlayerShip) {
    const rows = await this.repo.openReports(10);
    if (!rows.length) return this.say(p, 'Nenhuma denúncia em aberto.');
    for (const r of rows) this.say(p, `${when(r.at)} · ${r.targetName}, por ${r.reporterName}: ${r.reason}${r.context ? ` — falou: "${r.context}"` : ''}`);
  }
  private log(p: PlayerShip, action: string, target: string, detail: string) { return this.repo.addModLog(Date.now(), p.name, action, target, detail.slice(0, 200)); }
}
