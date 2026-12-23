// Interface de persistência. O jogo só conhece esta interface, então trocar
// SQLite por PostgreSQL é escrever outra implementação (ex.: db/postgres.ts)
// e escolhê-la em index.ts. Por isso todos os métodos são assíncronos.
import type { MarketSort, MarketTrade, MissionState, ShipModelKey, Stock, Upgrades, MapKey, ModuleState, SkillState, ClanRank, FortKey, GearState, Coins, Pieces, ClanPerks, TowerKey, AchState, Hires, Workshop, Rep, StockKey, LeagueStanding, DivisionKey, CrewState, DesignState, ClanBond } from '@seawar/shared';

export interface Account {
  id: number;
  username: string;
  passHash: string;
  createdAt: number;
  /** última troca de nome (ms); 0 = nunca */
  renamedAt: number;
  /** hash do código de recuperação (null = nunca criou) */
  recoveryHash: string | null;
  /** punições em vigor até (ms); 0 = nenhuma */
  bannedUntil: number; banReason: string; mutedUntil: number;
}

/** Denúncia de um capitão contra outro, com as últimas falas dele. */
export interface ReportRow { id: number; at: number; reporterName: string; target: number; targetName: string; reason: string; context: string }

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
  /** mar permanente onde o capitão estava (volta lá ao entrar) */
  sea: MapKey;
  /** ponto do mar onde parou (ausente ou null = volta pelo meio do mar, com o casco cheio) */
  spot?: Spot | null;
  /** moeda rara */
  pearls: number;
  /** árvore de habilidades */
  skills: SkillState;
  /** módulos possuídos e encaixados em cada navio */
  modules: ModuleState;
  /** cristais e equipamento (ausentes = nada) */
  crystals?: number;
  gear?: GearState;
  /** moedas regionais e peças de mapa (ausentes = nada) */
  coins?: Coins;
  pieces?: Pieces;
  /** conquistas e oficiais contratados (ausentes = nada) */
  ach?: AchState;
  hires?: Hires;
  rep?: Rep;
  crew?: CrewState; designs?: DesignState;
  /** oficina: conveses, gemas e mascotes (ausente = nada) */
  workshop?: Workshop;
}

/** Onde e como o navio ficou ao sair: posição, rumo e a parte (0 a 1) que restava do casco e da Couraça. */
export interface Spot { x: number; y: number; angle: number; hp: number; ward: number }

export interface ClanRow { id: number; name: string; tag: string; color: string; createdAt: number; gold: number; pearls: number; motd: string;
  /** experiência do clã e graus dos benefícios */
  xp: number; perks: ClanPerks;
  /** imposto (%) sobre o ouro de caça dos membros */
  tax: number;
  /** dobrões no cofre (renda e pedágio dos fortes) */
  dobrao: number }
export interface ClanMemberRow { accountId: number; clanId: number; rank: ClanRank; joinedAt: number; name: string; contribGold?: number; contribPearls?: number }
export interface ClanRelationRow { a: number; b: number; kind: ClanBond; since: number }
/** dono de um forte; since = quando trocou de dono, paidAt = último pagamento ao cofre (ms) */
export interface FortRow { key: FortKey; clanId: number | null; since: number; paidAt: number; tower: TowerKey | null; towerLvl: number }

/** `days`: dias do mês em que fez pontos */
export interface LeagueRow { accountId: number; name: string; points: number; days: number; div: DivisionKey }
export interface LeaguePrize { pearls: number; dobrao: number; insignia: number; text: string }

export interface Repo {
  createAccount(username: string, passHash: string, progress: Omit<Progress, 'accountId'>): Promise<Account>;
  /** Troca o nome (UsernameTakenError se já for de alguém). */
  renameAccount(accountId: number, username: string, at: number): Promise<void>;
  findAccountByUsername(username: string): Promise<Account | null>;
  getProgress(accountId: number): Promise<Progress | null>;
  saveProgress(p: Progress): Promise<void>;

  createSession(tokenHash: string, accountId: number, expiresAt: number): Promise<void>;
  /** Devolve a conta dona do token, se a sessão ainda for válida. */
  findSession(tokenHash: string, now: number): Promise<Account | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteExpiredSessions(now: number): Promise<void>;
  /** Derruba as sessões da conta (menos `except`, se dado). */
  deleteSessionsOf(accountId: number, except?: string): Promise<void>;
  /** Troca a senha, o código de recuperação ou os dois na mesma gravação. */
  setCredentials(accountId: number, c: { passHash?: string; recoveryHash?: string }): Promise<void>;

  // ---------- moderação ----------
  /** until 0 = sem punição */
  setBan(accountId: number, until: number, reason: string): Promise<void>;
  setMute(accountId: number, until: number): Promise<void>;
  addReport(r: { at: number; reporter: number; reporterName: string; target: number; targetName: string; reason: string; context: string }): Promise<void>;
  /** denúncias em aberto, as mais antigas primeiro */
  openReports(limit: number): Promise<ReportRow[]>;
  closeReports(target: number): Promise<number>;
  addModLog(at: number, moderator: string, action: string, target: string, detail: string): Promise<void>;

  /** Copia o banco inteiro para um arquivo, sem parar o jogo. */
  backup(file: string): Promise<void>;

  // ---------- clãs (lidos inteiros ao ligar o servidor; depois só gravados) ----------
  listClans(): Promise<ClanRow[]>;
  listClanMembers(): Promise<ClanMemberRow[]>;
  listClanRelations(): Promise<ClanRelationRow[]>;
  listForts(): Promise<FortRow[]>;
  /** diário mais recente primeiro */
  clanLog(clanId: number, limit: number): Promise<{ at: number; text: string }[]>;
  /** Cria o clã com o fundador como líder e grava o progresso dele (o custo) na mesma transação. */
  createClan(c: Omit<ClanRow, 'id'>, founder: Progress): Promise<number>;
  /** Grava cofre e recado; com `progress`, grava também o capitão na mesma transação (depósito/saque). */
  saveClan(c: ClanRow, progress?: Progress): Promise<void>;
  deleteClan(id: number): Promise<void>;
  setClanMember(accountId: number, clanId: number, rank: ClanRank, joinedAt: number): Promise<void>;
  removeClanMember(accountId: number): Promise<void>;
  /** Soma ao que o membro já deu ao cofre (depósitos e imposto). */
  addClanContrib(accountId: number, gold: number, pearls: number): Promise<void>;
  /** Regata: guarda o tempo se for o melhor do capitão na semana. */
  regattaRecord(season: string, accountId: number, ms: number): Promise<{ best: number; improved: boolean }>;
  regattaTable(season: string, limit?: number): Promise<{ accountId: number; name: string; ms: number }[]>;
  regattaMine(season: string, accountId: number): Promise<{ best: number | null; rank: number | null }>;
  /** kind null apaga a relação */
  setClanRelation(a: number, b: number, kind: ClanBond | null, since: number): Promise<void>;
  addClanLog(clanId: number, at: number, text: string, keep: number): Promise<void>;
  setFort(f: FortRow): Promise<void>;

  // ---------- liga ----------
  /** Soma pontos de elite no mês e na carreira (`day`: dia de Brasília) e devolve o total do mês. */
  addLeaguePoints(season: string, accountId: number, points: number, day: string): Promise<number>;
  /** Liga, pontos da carreira e bônus do mês. */
  leagueStanding(accountId: number): Promise<LeagueStanding>;
  /** pontos e dias ativos do capitão no mês */
  leagueMine(season: string, accountId: number): Promise<{ points: number; days: number }>;
  /** Classificação do mês, só de uma liga se dada (mais pontos primeiro; empate: conta mais antiga). */
  leagueTable(season: string, limit?: number, div?: DivisionKey): Promise<LeagueRow[]>;
  /** quantos capitães desta liga têm ao menos `min` pontos no mês */
  leagueActive(season: string, div: DivisionKey, min: number): Promise<number>;
  /** posição do capitão na liga dele (1 = primeiro) */
  leagueRank(season: string, accountId: number): Promise<number | null>;
  /** meses com pontos e semanas com regata que ainda não foram fechados */
  openSeasons(): Promise<{ months: string[]; weeks: string[] }>;
  /** Fecha o mês (ou a semana da regata): guarda os prêmios e as ligas novas (false se já estava fechado). */
  closeSeason(season: string, rewards: (LeaguePrize & { accountId: number })[], at: number, moves?: { accountId: number; div: DivisionKey; buff?: LeagueStanding['buff'] }[]): Promise<boolean>;
  /** Prêmios esperando o capitão (e apaga a fila). */
  /** Retira os prêmios guardados; `credit` os soma ao capitão e devolve o progresso dele, gravado na mesma transação. */
  takeLeagueRewards(accountId: number, credit?: (list: LeaguePrize[]) => Progress): Promise<LeaguePrize[]>;

  // ---------- mercado dos capitães ----------
  /** anúncios abertos, os mais novos primeiro */
  marketOpen(f: MarketFilter): Promise<{ rows: MarketRow[]; total: number }>;
  marketGet(id: number): Promise<MarketRow | null>;
  /** negócios fechados do capitão, os mais novos primeiro */
  marketTrades(accountId: number, limit: number): Promise<MarketTrade[]>;
  /** quantos anúncios abertos o capitão tem */
  marketCount(seller: number): Promise<number>;
  /** Abre o anúncio e grava o vendedor (já sem os itens) na mesma transação. */
  marketAdd(row: Omit<MarketRow, 'id' | 'state' | 'buyer'>, seller: Progress): Promise<number>;
  /** Fecha a compra se o anúncio ainda está aberto e grava o comprador (já pago) junto. null = já não estava aberto. */
  marketBuy(id: number, buyer: Progress, at: number): Promise<MarketRow | null>;
  /** O vendedor tira o anúncio: os itens ficam esperando no balcão. */
  marketCancel(id: number, seller: number): Promise<boolean>;
  /** Anúncios abertos antes de `before` vencem (itens voltam ao balcão). Devolve os vendedores. */
  marketExpire(before: number): Promise<number[]>;
  /** vendas e itens devolvidos esperando o vendedor */
  marketPending(seller: number): Promise<MarketRow[]>;
  /** Dá baixa nestes anúncios do balcão e grava o vendedor (já com o ouro e os itens) junto. false = algo mudou. */
  marketCollect(seller: number, ids: number[], progress: Progress): Promise<boolean>;

  close(): Promise<void>;
}

/** Anúncio: aberto, vendido (ouro esperando), devolvido (itens esperando) ou recolhido. */
export interface MarketFilter {
  limit: number; offset?: number; sort?: MarketSort; item?: StockKey;
  /** busca: um destes itens, ou vendedor com este trecho no nome */
  text?: { items: StockKey[]; seller: string };
}

export interface MarketRow {
  id: number; seller: number; sellerName: string; item: StockKey; qty: number; price: number;
  createdAt: number; state: 'open' | 'sold' | 'back' | 'done'; buyer: number | null;
}

export class UsernameTakenError extends Error {
  constructor() { super('username_taken'); }
}
/** nome ou sigla de clã já usados */
export class ClanTakenError extends Error {
  constructor() { super('clan_taken'); }
}
