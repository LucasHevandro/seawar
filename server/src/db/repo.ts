// Interface de persistência. O jogo só conhece esta interface, então trocar
// SQLite por PostgreSQL é escrever outra implementação (ex.: db/postgres.ts)
// e escolhê-la em index.ts. Por isso todos os métodos são assíncronos.
import type { MissionState, ShipModelKey, Stock, Upgrades, WeaponKey, MapKey, ModuleState, SkillState } from '@seawar/shared';

export interface Account {
  id: number;
  username: string;
  passHash: string;
  createdAt: number;
}

export interface Progress {
  accountId: number;
  gold: number;
  kills: number;
  deaths: number;
  xp: number;
  stock: Stock;
  upgrades: Upgrades;
  color: string;
  /** navio em uso */
  shipModel: ShipModelKey;
  /** navios comprados (sempre inclui a chalupa) */
  fleet: ShipModelKey[];
  missions: MissionState;
  /** capitães afundados com recompensa (ranking de PvP) */
  pvpKills: number;
  /** armas compradas (sempre inclui a de bronze) */
  weapons: WeaponKey[];
  /** arma equipada */
  weapon: WeaponKey;
  /** mar permanente onde o capitão estava (volta lá ao entrar) */
  sea: MapKey;
  /** moeda rara */
  pearls: number;
  /** árvore de habilidades */
  skills: SkillState;
  /** módulos possuídos e encaixados em cada navio */
  modules: ModuleState;
}

export interface Repo {
  createAccount(username: string, passHash: string, progress: Omit<Progress, 'accountId'>): Promise<Account>;
  findAccountByUsername(username: string): Promise<Account | null>;
  getProgress(accountId: number): Promise<Progress | null>;
  saveProgress(p: Progress): Promise<void>;

  createSession(tokenHash: string, accountId: number, expiresAt: number): Promise<void>;
  /** Devolve a conta dona do token, se a sessão ainda for válida. */
  findSession(tokenHash: string, now: number): Promise<Account | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteExpiredSessions(now: number): Promise<void>;

  close(): Promise<void>;
}

export class UsernameTakenError extends Error {
  constructor() { super('username_taken'); }
}
