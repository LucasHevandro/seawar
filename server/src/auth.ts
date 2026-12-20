import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { NO_SKILLS, NO_UPGRADES, PASSWORD_MIN, PLAYER_COLORS, START_MODEL, START_STOCK, START_WEAPON, USERNAME_RE } from '@seawar/shared';
import { config } from './config.ts';
import { UsernameTakenError, type Account, type Repo } from './db/repo.ts';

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

export type AuthResult = { ok: true; token: string; account: Account } | { ok: false; error: string };

export class AuthService {
  constructor(private repo: Repo) {}

  validate(username: unknown, password: unknown): string | null {
    if (typeof username !== 'string' || !USERNAME_RE.test(username))
      return 'O nome deve ter de 3 a 16 caracteres: letras, números ou _.';
    if (typeof password !== 'string' || password.length < PASSWORD_MIN || password.length > 128)
      return `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres.`;
    return null;
  }

  async register(username: string, password: string): Promise<AuthResult> {
    const invalid = this.validate(username, password);
    if (invalid) return { ok: false, error: invalid };
    try {
      const account = await this.repo.createAccount(username, await hashPassword(password), {
        gold: 0, kills: 0, deaths: 0, xp: 0, pvpKills: 0, stock: { ...START_STOCK }, upgrades: { ...NO_UPGRADES }, shipModel: START_MODEL, fleet: [START_MODEL], weapons: [START_WEAPON], weapon: START_WEAPON, missions: { active: {}, done: [] }, sea: 'principal', pearls: 0, skills: { ...NO_SKILLS, ranks: {} }, modules: { owned: {}, fit: {} },
        color: PLAYER_COLORS[crypto.randomInt(PLAYER_COLORS.length)]!,
      });
      return { ok: true, token: await this.newSession(account.id), account };
    } catch (e) {
      if (e instanceof UsernameTakenError) return { ok: false, error: 'Esse nome de capitão já existe.' };
      throw e;
    }
  }

  async login(username: string, password: string): Promise<AuthResult> {
    const fail = { ok: false as const, error: 'Nome ou senha incorretos.' };
    if (typeof username !== 'string' || typeof password !== 'string') return fail;
    const account = await this.repo.findAccountByUsername(username);
    if (!account || !(await verifyPassword(password, account.passHash))) return fail;
    return { ok: true, token: await this.newSession(account.id), account };
  }

  async accountForToken(token: unknown): Promise<Account | null> {
    if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
    return this.repo.findSession(hashToken(token), Date.now());
  }

  async logout(token: string) { await this.repo.deleteSession(hashToken(token)); }

  private async newSession(accountId: number) {
    const token = crypto.randomBytes(32).toString('base64url');
    await this.repo.createSession(hashToken(token), accountId, Date.now() + config.sessionDays * 86_400_000);
    return token;
  }
}
