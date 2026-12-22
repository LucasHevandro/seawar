import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { NO_SKILLS, NO_UPGRADES, PASSWORD_MIN, PLAYER_COLORS, START_MODEL, START_STOCK, START_WEAPON, USERNAME_RE } from '@seawar/shared';
import { config } from './config.ts';
import { UsernameTakenError, type Account, type Repo } from './db/repo.ts';
import { nameProblem } from './filtro.ts';
import { banText } from './game/moderation.ts';
import { Limiter } from './net/ip.ts';

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

// Formato guardado: scrypt$<salt base64>$<hash base64>
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, hashB64] = stored.split('$');
  if (algo !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// O token só existe no cliente; o banco guarda o hash (vazamento do banco não entrega sessões)
export const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

/** Código de recuperação: 80 bits, em letras e números que não se confundem. */
const CODE = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 16 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + CODE[crypto.randomInt(CODE.length)]).join('');
/** Como o jogador digitar (minúsculas, sem traços) dá no mesmo. */
const codeHash = (code: string) => hashToken(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));

export type AuthResult = { ok: true; token: string; account: Account; recovery?: string } | { ok: false; error: string };

export class AuthService {
  /** erros de senha por conta, venham de onde vierem */
  private fails = new Limiter(15, 10 * 60_000);
  /** conferido quando a conta não existe, para a resposta demorar o mesmo */
  private decoy = hashPassword(crypto.randomBytes(16).toString('hex'));
  /** sessões que acabaram de ser encerradas: quem cuida das conexões fecha as que batem */
  revoked: (match: (accountId: number, session: string) => boolean) => void = () => {};
  constructor(private repo: Repo) {}
  /** Identifica a sessão de um token sem guardar o token. */
  sessionId(token: string) { return hashToken(token); }

  validate(username: unknown, password: unknown): string | null {
    if (typeof username !== 'string' || !USERNAME_RE.test(username))
      return 'O nome deve ter de 3 a 16 caracteres: letras, números ou _.';
    if (typeof password !== 'string' || password.length < PASSWORD_MIN || password.length > 128)
      return `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres.`;
    return null;
  }

  async register(username: string, password: string): Promise<AuthResult> {
    const invalid = this.validate(username, password) ?? nameProblem(username);
    if (invalid) return { ok: false, error: invalid };
    try {
      const account = await this.repo.createAccount(username, await hashPassword(password), {
        gold: 0, kills: 0, deaths: 0, xp: 0, pvpKills: 0, stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES }, shipModel: START_MODEL, fleet: [START_MODEL], weapons: [START_WEAPON], weapon: START_WEAPON, missions: { active: {}, done: [] }, sea: 'principal', pearls: 0, skills: { ...NO_SKILLS, ranks: {} }, modules: { owned: {}, fit: {} },
        color: PLAYER_COLORS[crypto.randomInt(PLAYER_COLORS.length)]!,
      });
      const recovery = newCode();
      await this.repo.setCredentials(account.id, { recoveryHash: codeHash(recovery) });
      return { ok: true, token: await this.newSession(account.id), account, recovery };
    } catch (e) {
      if (e instanceof UsernameTakenError) return { ok: false, error: 'Esse nome de capitão já existe.' };
      throw e;
    }
  }

  async login(username: string, password: string): Promise<AuthResult> {
    const fail = { ok: false as const, error: 'Nome ou senha incorretos.' };
    if (typeof username !== 'string' || typeof password !== 'string') return fail;
    const account = await this.repo.findAccountByUsername(username), wait = this.tooManyFails(username);
    if (wait) return wait;
    if (!(await verifyPassword(password, account?.passHash ?? await this.decoy)) || !account) { this.fails.hit(username.toLowerCase()); return fail; }
    this.fails.clear(username.toLowerCase());
    const ban = banText(account);
    if (ban) return { ok: false, error: ban };
    return { ok: true, token: await this.newSession(account.id), account };
  }
  private tooManyFails(username: string): { ok: false; error: string } | null {
    return this.fails.blocked(username.toLowerCase()) ? { ok: false, error: 'Muitas tentativas nesta conta. Espere alguns minutos.' } : null;
  }

  /** Esqueceu a senha: o código de recuperação cria outra, derruba as sessões e é trocado por um novo. */
  async recover(username: string, code: string, password: string): Promise<AuthResult> {
    const invalid = this.validate(username, password);
    if (invalid) return { ok: false, error: invalid };
    const account = await this.repo.findAccountByUsername(username), wait = this.tooManyFails(username);
    if (wait) return wait;
    const given = Buffer.from(codeHash(code)), saved = Buffer.from(account?.recoveryHash ?? hashToken(''));
    if (!account?.recoveryHash || !crypto.timingSafeEqual(given, saved)) { this.fails.hit(username.toLowerCase()); return { ok: false, error: 'Nome ou código incorretos.' }; }
    const ban = banText(account);
    if (ban) return { ok: false, error: ban };
    const recovery = newCode();
    await this.repo.setCredentials(account.id, { passHash: await hashPassword(password), recoveryHash: codeHash(recovery) });
    await this.dropSessions(account.id);
    return { ok: true, token: await this.newSession(account.id), account, recovery };
  }

  /** Troca a senha de quem está dentro (pede a atual) e derruba os outros aparelhos. */
  async changePassword(token: string, current: string, password: string): Promise<{ ok: true; account: Account } | { ok: false; error: string }> {
    const r = await this.confirm(token, current);
    if (!r.ok) return r;
    const invalid = this.validate(r.account.username, password);
    if (invalid) return { ok: false, error: invalid };
    await this.repo.setCredentials(r.account.id, { passHash: await hashPassword(password) });
    await this.dropSessions(r.account.id, hashToken(token));
    return r;
  }
  /** Código de recuperação novo (o anterior deixa de valer). */
  async renewRecovery(token: string, current: string): Promise<{ ok: true; recovery: string } | { ok: false; error: string }> {
    const r = await this.confirm(token, current);
    if (!r.ok) return r;
    const recovery = newCode();
    await this.repo.setCredentials(r.account.id, { recoveryHash: codeHash(recovery) });
    return { ok: true, recovery };
  }
  private async confirm(token: string, password: string): Promise<{ ok: true; account: Account } | { ok: false; error: string }> {
    const account = await this.accountForToken(token);
    if (!account) return { ok: false, error: 'Sessão inválida ou expirada. Entre de novo.' };
    const wait = this.tooManyFails(account.username);
    if (wait) return wait;
    if (!(await verifyPassword(password, account.passHash))) { this.fails.hit(account.username.toLowerCase()); return { ok: false, error: 'Senha atual incorreta.' }; }
    return { ok: true, account };
  }

  async accountForToken(token: unknown): Promise<Account | null> {
    if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
    return this.repo.findSession(hashToken(token), Date.now());
  }

  async logout(token: string) {
    const h = hashToken(token);
    await this.repo.deleteSession(h);
    this.revoked((_id, session) => session === h);
  }
  /** Encerra as sessões da conta nos outros aparelhos. */
  async logoutOthers(token: string): Promise<boolean> {
    const account = await this.accountForToken(token);
    if (account) await this.dropSessions(account.id, hashToken(token));
    return !!account;
  }
  private async dropSessions(accountId: number, keep = '') {
    await this.repo.deleteSessionsOf(accountId, keep);
    this.revoked((id, session) => id === accountId && session !== keep);
  }

  private async newSession(accountId: number) {
    const token = crypto.randomBytes(32).toString('base64url');
    await this.repo.createSession(hashToken(token), accountId, Date.now() + config.sessionDays * 86_400_000);
    return token;
  }
}
