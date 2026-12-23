import { OPTIONAL_ME, RARE_ME, TICK_RATE, type MeDelta, type MeSnap } from '@seawar/shared';
// Liga a simulação (World) aos jogadores conectados e ao banco.
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { RADAR_RADIUS, extraReach, splitShip, cloneWorkshop, cloneCrew, cloneDesigns, RENAME_WAIT, USERNAME_RE, type AccountInfo, cloneSkills, clonePresets, cloneAch,
  isCannonKey, isSkillKey, FORTS,
  AMMO, CHAT_MAX, MAPS, isBonusKey, isHarpoonKey, type BonusMapKey, SEA_KEYS, VIEW_RADIUS, homeSea, playerLevel, cloneMissions, type MapDef, type MapKey, isAmmoKey, isMissionKey, isFocus, isUseKey, isPassiveKey, cloneGear, USE_KEYS, isShipKey, isStockKey,
  type ClientMsg, type ItemCooldowns, type MineSnap, type ChartMark, type RankEntry, type ServerMsg,
} from '@seawar/shared';
import type { AuthService } from '../auth.ts';
import { UsernameTakenError, type Account, type Progress, type Repo } from '../db/repo.ts';
import { alertOwner } from '../alerta.ts';
import { cleanChat, nameProblem } from '../filtro.ts';
import { ModerationService, banText } from '../game/moderation.ts';
import { config } from '../config.ts';
import { clientIp } from './ip.ts';
import { ClanService } from '../game/clans.ts';
import { EventService } from '../game/events.ts';
import { LeagueService } from '../game/league.ts';
import { MarketService } from '../game/market.ts';
import { World, newShared, type PlayerShip, type Ship, type WorldEvents } from '../game/world.ts';

interface Conn { ws: WebSocket; ship: PlayerShip | null;
  /** já mandou o token (um pedido de entrada por conexão) */
  authing: boolean;
  ip: string;
  /** respondeu ao último ping */
  alive: boolean;
  mutedUntil: number;
  /** sessão com que entrou (para derrubar quando ela for encerrada) */
  session: string;
  /** ranking que este cliente já tem */
  rank: string;
  /** último aviso de excesso de comandos (ms) */
  warned: number;
  /** o que este cliente já sabe de cada navio à vista */
  seen: Map<number, { live: string; rare: string }>;
  lastMsg: number; burst: number; lastChat: number;
  /** o que este cliente já sabe de `me`: valores simples como são, o resto em JSON */
  known: Map<string, unknown> }
/** Conexão com mais que isto na fila está atrasada: pula snapshots até ela alcançar. */
const MAX_BACKLOG = 64 * 1024;

const mates = (a: PlayerShip, b: PlayerShip) => a.clanId != null && a.clanId === b.clanId;

/** Quem cai lutando fica no mar até o combate esfriar, no máximo este tempo (ms). */
const LINGER_MS = 30_000;
const PING_MS = 15_000;

/** Recargas com uma casa decimal, para o snapshot ficar pequeno. */
const cds = (c: ItemCooldowns) => Object.fromEntries(USE_KEYS.map((k) => [k, +c[k].toFixed(1)])) as ItemCooldowns;

/** Moedas que um pedido nunca pode deixar inválidas. */
const WALLET = ['gold', 'pearls'] as const;

const accInfo = (a: Account): AccountInfo => ({ id: a.id, since: a.createdAt, rename: a.renamedAt ? a.renamedAt + RENAME_WAIT : 0 });

const TICK_MS = 1000 / TICK_RATE;
/** De quantos em quantos ticks as partes grandes são conferidas em quem não teve mudança avisada. */
const RARE_EVERY = 10;
const RARE = new Set<string>(RARE_ME), ALWAYS = new Set<string>(['id', ...OPTIONAL_ME]);
/** Só o que mudou em `me` para este cliente. `rare`: conferir também as partes grandes (transformá-las em texto é o que mais custa). */
function onlyChanged(c: Conn, me: MeSnap, rare: boolean): MeDelta {
  const out: Record<string, unknown> = {};
  for (const k in me) {
    const v = me[k as keyof MeSnap];
    if (ALWAYS.has(k)) { out[k] = v; continue; }
    if (!rare && RARE.has(k)) continue;
    const mark = typeof v === 'object' && v !== null ? JSON.stringify(v) : v;
    if (c.known.has(k) && c.known.get(k) === mark) continue;
    c.known.set(k, mark); out[k] = v;
  }
  return out as unknown as MeDelta;
}

export class GameServer {
  /** o mar principal */
  readonly world: World;
  /** mares de instância em andamento (os mapas bônus) */
  private instances = new Set<World>();
  /** em que mar está cada capitão */
  private seaOf = new Map<PlayerShip, World>();
  private shared = newShared();
  private conns = new Set<Conn>();
  /** a conexão de cada capitão conectado, e o capitão de cada conta */
  private connOf = new Map<PlayerShip, Conn>();
  private online = new Map<number, PlayerShip>();
  /** caíram no meio do combate: o navio segue no mar até esta hora (ms) */
  private linger = new Map<PlayerShip, number>();
  private dirty = new Set<PlayerShip>();
  /** mudaram desde o último snapshot: as partes grandes de `me` são conferidas já no próximo */
  private stale = new Set<PlayerShip>();
  /** O progresso deste capitão mudou: gravar e mostrar a ele. */
  private mark(p: PlayerShip) { this.dirty.add(p); this.stale.add(p); }
  /** quem saiu e a gravação falhou: tenta de novo a cada `flush`, e vale mais que o banco se ele voltar antes */
  private unsaved = new Map<number, Progress>();
  /** fila por conta: entrar, sair e gravar acontecem um de cada vez */
  private queues = new Map<number, Promise<unknown>>();
  /** último aviso de erro de cada parte, para não encher o log */
  private lastErr = new Map<string, number>();
  private tickCount = 0;

  /** mares permanentes, ligados pelas passagens */
  private seas = new Map<MapKey, World>();
  /** de que mar cada capitão saiu para entrar numa instância (volta para lá) */
  private origin = new Map<PlayerShip, World>();

  /** clãs, cofres, diplomacia e ilhas */
  readonly clans: ClanService;
  /** liga mensal e regata da semana */
  readonly league: LeagueService;
  readonly market: MarketService;
  /** denúncias, silêncio e banimento */
  readonly moderation: ModerationService;
  /** eventos agendados */
  readonly events: EventService;

  /** Versão publicada do cliente: página de outra versão não entra (vazia = aceita qualquer uma). */
  clientBuild = config.clientBuild;

  constructor(private repo: Repo, private auth: AuthService) {
    for (const k of SEA_KEYS) this.seas.set(k, this.makeWorld(MAPS[k], true));
    this.world = this.seas.get('principal')!;
    const order = (id: number, fn: () => Promise<void>) => this.inOrder(id, fn);
    auth.revoked = (match) => {
      for (const c of this.conns) if (c.ship && match(c.ship.accountId, c.session)) { this.send(c.ws, { type: 'kicked', reason: 'Sua sessão foi encerrada.' }); c.ws.close(4003); }
    };
    this.clans = new ClanService(repo, {
      online: (id) => this.shipOf(id),
      byName: (name) => { return this.byName(name); },
      send: (p, msg) => this.sendTo(p, msg),
      broadcast: (msg) => this.broadcast(msg),
      progress: (p) => this.progressOf(p),
      changed: (p) => this.mark(p), order,
      fortOwner: (key, clan, shieldT, towers) => this.seas.get(FORTS[key].sea)?.setFortOwner(key, clan, shieldT, towers),
      fortTower: (key, slot, tower) => this.seas.get(FORTS[key].sea)?.setTower(key, slot, tower),
      fortQuiet: (key) => this.seas.get(FORTS[key].sea)?.fortQuiet(key) ?? Infinity,
      mercs: (p, clan, n, sec) => this.sea(p).spawnMercs(p, clan, n, sec),
      restat: (p) => this.sea(p).clanChanged(p),
    });
    this.shared.clanRel = this.clans.relation;
    this.shared.clanBonus = this.clans.bonus;
    this.shared.clanTax = this.clans.taxOf;
    this.shared.clanForts = this.clans.fortsOf;
    this.shared.fortToll = this.clans.toll;
    const onlineAll = () => [...this.online.values()];
    this.league = new LeagueService(repo, {
      online: (id) => this.shipOf(id), onlineAll,
      send: (p, msg) => this.sendTo(p, msg), broadcast: (msg) => this.broadcast(msg), changed: (p) => this.mark(p),
      progress: (p) => this.progressOf(p), order,
      restat: (p) => this.sea(p).clanChanged(p), design: (p, k) => { if (this.sea(p).addDesign(p, k)) this.mark(p); },
    });
    this.market = new MarketService(repo, {
      online: (id) => this.shipOf(id), send: (p, msg) => this.sendTo(p, msg), changed: (p) => this.mark(p),
      progress: (p) => this.progressOf(p), order,
    });
    this.moderation = new ModerationService(repo, config.admins, {
      send: (p, msg) => this.sendTo(p, msg), broadcast: (msg) => this.broadcast(msg),
      kick: (id, reason) => this.kick(id, reason),
      muted: (id, until) => { const s = this.online.get(id), c = s && this.connOf.get(s); if (c) c.mutedUntil = until; },
    });
    this.events = new EventService({ seas: () => [...this.seas.values()], home: () => this.world, broadcast: (msg) => this.broadcast(msg), shared: this.shared,
      convertLeftovers: () => { for (const s of this.online.values()) this.sea(s).convertSeasonCoins(s); } });
  }

  /** Lê clãs e donos das ilhas do banco (antes de abrir as conexões). */
  async load() { await this.clans.load(); await this.league.load(); }

  private shipOf(accountId: number) { return this.online.get(accountId); }
  private byName(name: string) { const n = name.toLowerCase(); for (const s of this.online.values()) if (s.name.toLowerCase() === n) return s; return undefined; }

  private makeWorld(map: MapDef, populate: boolean) {
    const ref: { w?: World } = {};
    const ev: WorldEvents = {
      near: (pos, msg) => this.near(ref.w!, pos, msg),
      progress: (ship) => this.mark(ship),
      broadcast: (msg) => this.broadcast(msg),
      notify: (ship, text, kind) => this.sendTo(ship, { type: 'notice', text, ...(kind ? { kind } : {}) }),
      to: (ship, msg) => this.sendTo(ship, msg),
      exit: (ship) => this.moveTo(ship, this.origin.get(ship) ?? this.world),
      enterBonus: (leader, crew, key) => this.openBonus(leader, crew, key),
      travel: (ship, to, at) => { const w = this.seas.get(to); if (w) this.moveTo(ship, w, at); },
      fortTaken: (key, clanId) => this.clans.fortTaken(key, clanId),
      towerDown: (key, slot, tower, by) => this.clans.towerDown(key, slot, tower, by),
      score: (ship, points) => this.league.add(ship, points),
      regatta: (ship, ms, len) => { this.league.regatta(ship, ms, len).catch((e) => console.error('[regata]', e)); },
      clanXp: (ship, xp) => this.clans.addXp(ship, xp),
    };
    return (ref.w = new World(ev, populate, map, this.shared));
  }

  private sea(s: PlayerShip) { return this.seaOf.get(s) ?? this.world; }

  /** Leva o capitão para outro mar e avisa o cliente para trocar o mapa. */
  private moveTo(s: PlayerShip, to: World, at?: { x: number; y: number }) {
    const from = this.sea(s);
    if (from === to) return;
    from.detach(s.id);
    to.attach(s, at);
    this.seaOf.set(s, to);
    if (to.map.persistent) this.origin.delete(s);
    this.sendMap(s, to.map);
    this.dirty.add(s); // o mar fica salvo
    if (!from.map.persistent && from.ships.size === 0) this.instances.delete(from);
  }

  private sendMap(s: PlayerShip, m: MapDef) {
    const c = this.connOf.get(s);
    if (c) { c.seen.clear(); c.rank = ''; } // o cliente esquece os navios e o ranking do mar antigo
    this.sendTo(s, { type: 'map', key: m.key, name: m.name, world: { w: m.w, h: m.h }, islands: m.islands, passages: m.passages });
  }

  /** A contagem do líder acabou (já pago): cria a instância do mapa bônus e leva o grupo que está no mesmo mar. */
  private openBonus(s: PlayerShip, crew: PlayerShip[], key: BonusMapKey) {
    const from = this.sea(s);
    if (!from.map.persistent) return;
    const inst = this.makeWorld(MAPS[key], false);
    this.instances.add(inst);
    for (const m of crew) { this.moveTo(m, inst); this.origin.set(m, from); }
    inst.startRun(crew, s);
  }

  /** Capitão saiu do jogo: deixa o mar em que estava. */
  private dropShip(s: PlayerShip) {
    const sea = this.sea(s);
    sea.removeShip(s.id);
    this.seaOf.delete(s);
    this.origin.delete(s);
    if (!sea.map.persistent && sea.ships.size === 0) this.instances.delete(sea);
  }

  attach(http: HttpServer) {
    const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
    wss.on('connection', (ws, req) => {
      const ip = clientIp(req);
      let same = 0;
      for (const c of this.conns) if (c.ip === ip) same++;
      if (same >= config.maxConnsPerIp || this.conns.size >= config.maxConns) { ws.on('error', () => {}); ws.close(4429, 'cheio'); return; }
      this.onConnection(ws, ip);
    });
    // conexão que caiu sem avisar (internet, celular dormindo) não responde ao ping
    const timer = setInterval(() => this.pingAll(), PING_MS);
    timer.unref();
    http.on('close', () => clearInterval(timer));
  }
  /** Derruba quem não respondeu ao ping anterior e manda outro. */
  pingAll() {
    for (const c of this.conns) {
      if (!c.alive) { c.ws.terminate(); continue; }
      c.alive = false;
      c.ws.ping();
    }
  }
  /** Fecha a conexão da conta e tira o navio do mar, mesmo em combate. */
  kick(accountId: number, reason: string) {
    const s = this.online.get(accountId) ?? [...this.linger.keys()].find((x) => x.accountId === accountId), c = s && this.connOf.get(s);
    if (c) { this.send(c.ws, { type: 'kicked', reason }); c.ws.close(4003); }
    if (s) this.leave(s);
  }

  // ---------- ciclo ----------
  /** Roda uma parte do jogo; se ela falhar, registra o erro (no máximo um a cada 10 s) e o resto continua. */
  private safely(part: string, fn: () => void) {
    try { fn(); } catch (e) {
      const now = Date.now();
      if (now - (this.lastErr.get(part) ?? 0) < 10_000) return;
      this.lastErr.set(part, now);
      console.error(`[${part}]`, e);
    }
  }
  /** Um de cada vez para a mesma conta. */
  private inOrder<T>(accountId: number, fn: () => Promise<T>): Promise<T> {
    const p = (this.queues.get(accountId) ?? Promise.resolve()).then(fn, fn);
    this.queues.set(accountId, p);
    const done = () => { if (this.queues.get(accountId) === p) this.queues.delete(accountId); };
    p.then(done, done);
    return p;
  }

  tick() {
    for (const w of this.seas.values()) this.safely(`mar ${w.map.key}`, () => w.tick());
    for (const w of [...this.instances]) {
      this.safely(`mar ${w.map.key}`, () => w.tick());
      if (![...w.ships.values()].some((o) => o.kind === 'player')) this.instances.delete(w);
    }
    for (const [s, until] of this.linger) if (s.combatT <= 0 || s.dead || Date.now() > until) this.leave(s);
    this.tickCount++;
    if (this.tickCount % 20 === 0) {
      this.safely('clã', () => this.clans.tick());
      this.safely('eventos', () => this.events.tick());
      this.league.tick().catch((e) => console.error('[liga]', e));
      this.market.tick().catch((e) => console.error('[mercado]', e));
    }
    this.safely('snapshot', () => this.sendSnapshots());
  }

  /** Grava no banco o progresso que mudou. Chamado a cada poucos segundos e ao desligar. */
  async flush() {
    const batch = [...this.dirty];
    this.dirty.clear();
    for (const s of batch) {
      if (!this.seaOf.has(s)) continue; // saiu enquanto os outros eram gravados: a saída já gravou
      // a falha de um não pode levar a gravação dos outros junto
      try { await this.saveShip(s); } catch (e) { void alertOwner('save', 'falha ao gravar o progresso dos capitães.'); this.safely('save', () => { throw e; }); if (this.seaOf.has(s)) this.dirty.add(s); }
      await new Promise<void>((r) => setImmediate(r)); // cada gravação espera o disco: entre uma e outra, o mar anda
    }
    for (const id of [...this.unsaved.keys()]) {
      await this.inOrder(id, async () => {
        const p = this.unsaved.get(id);
        if (!p) return;
        await this.repo.saveProgress(p);
        this.unsaved.delete(id);
      }).catch((e) => this.safely('save', () => { throw e; }));
    }
  }

  /** Ao desligar: grava todos os conectados, mesmo sem mudança de progresso, para guardar onde cada um está. */
  /** Avisa todos os conectados (também quem está na entrada) que o servidor vai reiniciar. */
  announceRestart() { for (const c of this.conns) this.send(c.ws, { type: 'restart' }); }

  async flushAll() {
    for (const s of this.seaOf.keys()) this.dirty.add(s);
    for (let i = 0; i < 3; i++) {
      await this.flush();
      if (!this.dirty.size && !this.unsaved.size) return;
    }
    console.error(`[save] ${this.dirty.size + this.unsaved.size} capitães ficaram sem gravar ao desligar`);
  }

  /** Mar permanente do capitão (de uma instância, o mar de onde ele saiu) e o ponto em que está. */
  private homeOf(s: PlayerShip): Pick<Progress, 'sea' | 'spot'> {
    const w = this.sea(s);
    return { sea: (w.map.persistent ? w : this.origin.get(s) ?? this.world).map.key, spot: w.spotOf(s) };
  }

  /** Grava o capitão na vez dele, com o que ele tiver nessa hora: um retrato antigo desfaria uma compra feita no meio. */
  private saveShip(s: PlayerShip) {
    return this.inOrder(s.accountId, async () => { if (this.seaOf.has(s)) await this.repo.saveProgress(this.progressOf(s)); }); // se saiu, a saída já gravou
  }
  /** Grava quem está saindo (`home` é lido antes de tirar o navio do mundo); se falhar, o retrato fica guardado para outra tentativa. */
  private async saveLeaving(s: PlayerShip, home: Pick<Progress, 'sea' | 'spot'>) {
    const p = this.progressOf(s, home);
    try { await this.repo.saveProgress(p); } catch (e) { console.error('[save]', e); void alertOwner('save', 'falha ao gravar o progresso dos capitães.'); this.unsaved.set(s.accountId, p); }
  }
  private progressOf(s: PlayerShip, home = this.homeOf(s)): Progress {
    return ({ accountId: s.accountId, gold: s.gold, kills: s.kills, deaths: s.deaths, xp: s.xp,
      stock: { ...s.stock }, color: s.color, shipModel: s.model, fleet: [...s.fleet], pvpKills: s.pvpKills, ...home, pearls: s.pearls, skills: cloneSkills(s.skills),
      presets: clonePresets(s.presets), gear: cloneGear(s.gear), coins: { ...s.coins }, pieces: { ...s.pieces }, ach: cloneAch(s.ach), workshop: cloneWorkshop(s.ws), rep: { ...s.rep }, crew: cloneCrew(s.crew), designs: cloneDesigns(s.designs), missions: cloneMissions(s.missions) });
  }

  // ---------- conexões ----------
  private onConnection(ws: WebSocket, ip: string) {
    const c: Conn = { ws, ship: null, authing: false, ip, alive: true, mutedUntil: 0, session: '', rank: '', warned: 0, seen: new Map(), lastMsg: 0, burst: 0, lastChat: 0, known: new Map() };
    this.conns.add(c);
    // sem autenticar em 10s, cai
    const authTimer = setTimeout(() => { if (!c.ship) ws.close(4001, 'auth timeout'); }, 10_000);
    // sem isto, um quadro inválido (ou grande demais) viraria erro sem dono e derrubaria o servidor
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => { c.alive = true; });
    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - c.lastMsg < 1000) {
        if (++c.burst > 30) {
          if (c.ship && now - c.warned > 5000) { c.warned = now; this.send(ws, { type: 'notice', text: 'Muitos comandos de uma vez: alguns foram ignorados.', kind: 'bad' }); }
          return;
        }
      } else { c.burst = 0; c.lastMsg = now; }
      let msg: ClientMsg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (!c.ship) {
        if (msg.type !== 'auth' || c.authing) return;
        c.authing = true;
        this.authenticate(c, msg.token, msg.build)
          .catch((e) => { console.error('[entrada]', e); ws.close(4500); })
          .finally(() => clearTimeout(authTimer));
        return;
      }
      const me = c.ship, before = WALLET.map((k) => me[k]);
      this.safely(`mensagem ${String(msg.type).slice(0, 20)}`, () => this.handle(c, me, msg, now));
      // rede de segurança: conta nenhuma pode deixar o capitão com um valor que não é número
      WALLET.forEach((k, i) => { if (!Number.isFinite(me[k])) { me[k] = before[i]!; console.error(`[carteira] ${k} inválido depois de ${String(msg.type).slice(0, 20)} (${me.name})`); } });
    });
    ws.on('close', () => {
      clearTimeout(authTimer);
      this.conns.delete(c);
      const s = c.ship;
      if (!s) return;
      c.ship = null;
      this.unlink(s);
      // fugir fechando a aba não funciona, nem numa expedição: em combate, o navio fica parado no mar até a luta esfriar
      if (s.combatT > 0 && !s.dead) {
        this.sea(s).commandStop(s);
        s.attacking = false;
        this.linger.set(s, Date.now() + LINGER_MS);
        this.mark(s);
      } else this.leave(s);
    });
  }

  private link(c: Conn, s: PlayerShip) {
    c.ship = s;
    this.connOf.set(s, c); this.online.set(s.accountId, s);
  }
  /** O capitão ficou sem conexão. */
  private unlink(s: PlayerShip) {
    this.connOf.delete(s); this.online.delete(s.accountId);
    this.clans.onLogout(s.accountId);
    this.league.onLogout(s.accountId);
  }
  /** Tira o navio do mar e grava. */
  private leave(s: PlayerShip) {
    if (!this.seaOf.has(s)) return;
    const c = this.connOf.get(s);
    if (c) { c.ship = null; this.unlink(s); }
    const home = this.homeOf(s);
    this.dropShip(s);
    this.linger.delete(s);
    this.dirty.delete(s);
    void this.inOrder(s.accountId, () => this.saveLeaving(s, home));
  }

  private async authenticate(c: Conn, token: unknown, build: unknown) {
    if (this.clientBuild && build !== this.clientBuild) { // página aberta antes da atualização
      this.send(c.ws, { type: 'kicked', reason: 'O jogo foi atualizado. Recarregue a página (F5) para continuar.', build: this.clientBuild });
      c.ws.close(4010); return;
    }
    const account = await this.auth.accountForToken(token);
    if (!account) { this.send(c.ws, { type: 'auth_error', reason: 'Sessão inválida ou expirada. Entre de novo.' }); c.ws.close(4003); return; }
    c.session = this.auth.sessionId(String(token));
    await this.inOrder(account.id, () => this.enter(c, account));
  }

  /** Põe o capitão no mar. Só pela fila da conta: duas entradas ao mesmo tempo criariam dois navios. */
  private async enter(c: Conn, account: Account) {
    if (c.ws.readyState !== WebSocket.OPEN) return;
    const ban = banText(account);
    if (ban) { this.send(c.ws, { type: 'auth_error', reason: ban }); c.ws.close(4003); return; }
    c.mutedUntil = account.mutedUntil;
    // o navio desta conta já está no mar (outra janela aberta, ou caiu em combate): assume o comando dele
    const old = this.online.get(account.id) ?? [...this.linger.keys()].find((s) => s.accountId === account.id);
    if (old) {
      const other = this.connOf.get(old);
      if (other) {
        other.ship = null;
        this.send(other.ws, { type: 'kicked', reason: 'Sua conta entrou em outra janela.' });
        other.ws.close(4004);
        this.unlink(old);
      }
      this.linger.delete(old);
      this.link(c, old);
      this.welcome(c, old, account);
      return;
    }
    const kept = this.unsaved.get(account.id), progress = kept ?? await this.repo.getProgress(account.id);
    if (!progress) { c.ws.close(4500); return; }
    if (c.ws.readyState !== WebSocket.OPEN) return; // fechou enquanto o banco respondia
    // volta ao mar onde estava, se ainda tiver nível para ele
    const sea = this.seas.get(homeSea(progress.sea, playerLevel(progress.xp, progress.missions.tests))) ?? this.world;
    const ship = sea.addPlayer({
      spot: sea.map.key === progress.sea ? progress.spot : null,
      accountId: account.id, name: account.username, color: progress.color, model: progress.shipModel, fleet: progress.fleet, missions: progress.missions, pvpKills: progress.pvpKills,
      gold: progress.gold, kills: progress.kills, deaths: progress.deaths, xp: progress.xp,
      stock: progress.stock, pearls: progress.pearls, skills: progress.skills, presets: progress.presets,
      gear: progress.gear, coins: progress.coins, pieces: progress.pieces, ach: progress.ach, workshop: progress.workshop, rep: progress.rep, crew: progress.crew, designs: progress.designs, league: await this.repo.leagueStanding(account.id),
    });
    this.seaOf.set(ship, sea);
    this.link(c, ship);
    if (kept) { this.unsaved.delete(account.id); this.dirty.add(ship); } // agora quem grava é o navio
    this.welcome(c, ship, account);
  }

  /** O nome é o mesmo da entrada: precisa ser livre, sem ofensas e só muda de tempos em tempos. */
  private async rename(me: PlayerShip, raw: unknown) {
    const name = String(typeof raw === 'string' ? raw : '').trim(), old = me.name, no = (text: string) => this.sendTo(me, { type: 'notice', text, kind: 'bad' });
    if (name === old) return;
    if (!USERNAME_RE.test(name)) return no('O nome deve ter de 3 a 16 caracteres: letras, números ou _.');
    const bad = nameProblem(name);
    if (bad) return no(bad);
    // moderador é reconhecido pelo nome: nem larga o dele, nem alguém pega um
    if (config.admins.includes(old.toLowerCase())) return no('Nome de moderador não muda por aqui.');
    if (config.admins.includes(name.toLowerCase())) return no('Esse nome é reservado. Escolha outro.');
    const acc = await this.repo.findAccountByUsername(old), now = Date.now();
    if (!acc || acc.id !== me.accountId) return;
    const wait = acc.renamedAt ? acc.renamedAt + RENAME_WAIT - now : 0;
    if (wait > 0) return no(`Você já trocou de nome há pouco: espere mais ${Math.ceil(wait / 86_400_000)} dias.`);
    try { await this.repo.renameAccount(acc.id, name, now); } catch (e) { if (e instanceof UsernameTakenError) return no('Esse nome de capitão já existe.'); throw e; }
    me.name = name;
    this.clans.renamed(me);
    await this.repo.addModLog(now, name, 'nome', old, ''); // para a moderação saber quem era quem
    this.sendTo(me, { type: 'renamed', name, acc: accInfo({ ...acc, renamedAt: now }) });
    this.sendTo(me, { type: 'notice', text: `Agora você é ${name}. Use esse nome para entrar no jogo.`, kind: 'good' });
  }

  /** Manda ao cliente tudo de que ele precisa para começar. */
  private welcome(c: Conn, ship: PlayerShip, account: Account) {
    const sea = this.sea(ship);
    this.clans.onLogin(ship);
    this.shared.season = this.events.season();
    sea.convertSeasonCoins(ship);
    this.sendTo(ship, { type: 'events', events: this.events.snap() });
    this.league.onLogin(ship).catch((e) => console.error('[liga]', e));
    const m = MAPS.principal;
    this.send(c.ws, { type: 'welcome', id: ship.id, name: ship.name, world: { w: m.w, h: m.h }, islands: m.islands, passages: m.passages, ammo: AMMO, acc: accInfo(account) });
    if (sea !== this.world) this.sendMap(ship, sea.map);
  }

  private handle(c: Conn, me: PlayerShip, msg: ClientMsg, now: number) {
    const world = this.sea(me);
    switch (msg.type) {
      case 'cross': world.commandCross(me); break;
      case 'board': world.commandBoard(me); break;
      case 'skill':
        if (isSkillKey(msg.key)) world.commandSkill(me, msg.key, msg.n);
        break;
      case 'raid':
        world.commandRaid(me);
        break;
      case 'bonus':
        if (msg.action === 'enter' || msg.action === 'leave' || msg.action === 'cancel') world.commandBonus(me, msg.action, isBonusKey(msg.key) ? msg.key : 'coracao');
        break;
      case 'region':
        world.commandRegion(me, msg.offer);
        break;
      case 'title': world.commandTitle(me, msg.key); break;
      case 'crew': world.commandCrew(me, msg.action, msg.key, 'exp' in msg ? msg.exp : undefined); break;
      case 'design': world.commandDesign(me, msg.key); break;
      case 'cauldron': world.commandCauldron(me, msg.n); break;
      case 'regatta': if (msg.action === 'start' || msg.action === 'stop') world.commandRegatta(me, msg.action); break;
      case 'oficina': world.commandWorkshop(me, msg); break;
      case 'move': world.commandMove(me, Number(msg.x), Number(msg.y)); break;
      case 'stop': world.commandStop(me); break;
      case 'target': world.commandTarget(me, typeof msg.id === 'number' ? msg.id : null); break;
      case 'harpoon': if (isHarpoonKey(msg.key)) world.commandHarpoon(me, msg.key); break;
      case 'ammo': if (isAmmoKey(msg.ammo)) world.commandAmmo(me, msg.ammo); break;
      case 'attack': world.commandAttack(me, msg.on === true); break;
      case 'repair': world.commandRepair(me); break;
      case 'buy': if (isStockKey(msg.item)) world.commandBuy(me, msg.item, Number(msg.packs)); break;
      case 'use': if (isUseKey(msg.item)) world.commandUse(me, msg.item); break;
      case 'gear': world.commandGear(me, msg); break;
      case 'preset': world.commandPreset(me, msg.action, 'slot' in msg ? msg.slot : undefined, 'name' in msg ? msg.name : undefined); break;
      case 'equip': world.commandEquip(me, msg); break;
      case 'castle': world.commandCastle(me, msg); break;
      case 'profile': world.commandProfile(me, msg); break;
      case 'rename': this.inOrder(me.accountId, () => this.rename(me, msg.name)).catch((e) => console.error('[nome]', e)); break;
      case 'passive': if (isPassiveKey(msg.item)) world.commandPassive(me, msg.item, !!msg.on); break;
        case 'buyShip': if (isShipKey(msg.model)) world.commandBuyShip(me, msg.model); break;
        case 'mission': if (isMissionKey(msg.id)) world.commandMission(me, msg.action, msg.id); break;
        case 'focus': if (isFocus(msg.id)) world.commandFocus(me, msg.id); break;
        case 'tutor': world.commandTutor(me, msg.on === true); break;
        case 'cannon': if (isCannonKey(msg.key)) world.commandBuyCannon(me, msg.key, msg.n); break;
        case 'switchShip': if (isShipKey(msg.model)) world.commandSwitchShip(me, msg.model); break;
      case 'chat': {
        const text = cleanChat(String(msg.text ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX));
        if (!text || now - c.lastChat < 700) return;
        c.lastChat = now;
        if (text.startsWith('/')) { this.moderation.command(me, text).catch((e) => console.error('[moderação]', e)); return; }
        if (c.mutedUntil > now) { this.sendTo(me, { type: 'notice', text: `Você está silenciado por mais ${Math.ceil((c.mutedUntil - now) / 60_000)} min.`, kind: 'bad' }); return; }
        if (msg.ch !== 'privado' && msg.ch !== 'cla' && msg.ch !== 'grupo') this.moderation.heard(me, text);
        if (msg.ch === 'cla') {
          const crew = this.clans.onlineMembers(me);
          if (!crew.length) { this.sendTo(me, { type: 'notice', text: 'Você não está em um clã.', kind: 'bad' }); return; }
          for (const m of crew) this.sendTo(m, { type: 'chat', from: me.name, color: me.color, text, ch: 'cla' });
        } else if (msg.ch === 'grupo') {
          if (me.partyId == null) { this.sendTo(me, { type: 'notice', text: 'Você não está em um grupo.', kind: 'bad' }); return; }
          for (const m of world.partyOf(me)) this.sendTo(m, { type: 'chat', from: me.name, color: me.color, text, ch: 'grupo' });
        } else if (msg.ch === 'mapa') {
          for (const o of world.ships.values()) if (o.kind === 'player') this.sendTo(o, { type: 'chat', from: me.name, color: me.color, text, ch: 'mapa' });
        } else if (msg.ch === 'privado') {
          const name = String(msg.to ?? '').trim().toLowerCase();
          const to = this.byName(name);
          if (!to) { this.sendTo(me, { type: 'notice', text: `Nenhum capitão online chamado ${String(msg.to ?? '').slice(0, 20)}.`, kind: 'bad' }); return; }
          if (to === me) return;
          this.sendTo(to, { type: 'chat', from: me.name, color: me.color, text, ch: 'privado' });
          this.sendTo(me, { type: 'chat', from: me.name, color: me.color, text, ch: 'privado', to: to.name });
        } else this.broadcast({ type: 'chat', from: me.name, color: me.color, text });
        break;
      }
      case 'clan': this.clanMsg(me, msg); break;
      case 'market': {
        const fail = (e: unknown) => console.error('[mercado]', e);
        if (msg.action === 'list') this.market.search(me, msg).catch(fail);
        else if (msg.action === 'sell') this.market.sell(me, msg.item, Math.floor(Number(msg.qty)), Math.floor(Number(msg.price))).catch(fail);
        else if (msg.action === 'buy') this.market.buy(me, Math.floor(Number(msg.id))).catch(fail);
        else if (msg.action === 'cancel') this.market.cancel(me, Math.floor(Number(msg.id))).catch(fail);
        else if (msg.action === 'collect') this.market.collect(me).catch(fail);
        break;
      }
      case 'league': this.league.snap(me).then((league) => this.sendTo(me, { type: 'league', league })).catch((e) => console.error('[liga]', e)); break;
      case 'party': {
        const id = 'id' in msg ? Number(msg.id) : 'from' in msg ? Number(msg.from) : NaN;
        if (msg.action === 'leave') world.commandPartyLeave(me);
        else if (!Number.isInteger(id)) return;
        else if (msg.action === 'invite') world.commandPartyInvite(me, id);
        else if (msg.action === 'kick') world.commandPartyKick(me, id);
        else if (msg.action === 'accept' || msg.action === 'decline') world.commandPartyAnswer(me, id, msg.action === 'accept');
        break;
      }
    }
  }

  private clanMsg(me: PlayerShip, msg: Extract<ClientMsg, { type: 'clan' }>) {
    const cl = this.clans;
    switch (msg.action) {
      case 'create': this.inOrder(me.accountId, () => cl.create(me, String(msg.name ?? ''), String(msg.tag ?? ''), Number(msg.color))).catch((e) => console.error('[clã]', e)); break;
      case 'invite': cl.invite(me, String(msg.name ?? '')); break;
      case 'accept': case 'decline': cl.answer(me, msg.action === 'accept'); break;
      case 'leave': cl.leave(me); break;
      case 'disband': cl.disband(me); break;
      case 'kick': case 'promote': case 'demote': case 'lead': if (Number.isInteger(msg.member)) cl.manage(me, msg.action, msg.member); break;
      case 'deposit': cl.deposit(me, Number(msg.gold), Number(msg.pearls)); break;
      case 'withdraw': cl.withdraw(me, Number(msg.gold), Number(msg.pearls), Number(msg.dobrao)); break;
      case 'motd': cl.setMotd(me, String(msg.text ?? '')); break;
      case 'ally': case 'war': case 'peace': case 'unally': case 'pact': case 'unpact': cl.diplomacy(me, msg.action, String(msg.tag ?? '')); break;
      case 'answer': if (Number.isInteger(msg.clan)) cl.answerProposal(me, msg.clan, msg.accept === true); break;
      case 'list': this.sendTo(me, cl.listMsg()); break;
      case 'perk': cl.buyPerk(me, msg.perk); break;
      case 'tower': cl.buildTower(me, msg.fort, msg.slot, msg.tower); break;
      case 'towerUp': cl.upgradeTower(me, msg.fort, msg.slot); break;
      case 'towerUpAll': cl.upgradeAllTowers(me, msg.fort); break;
      case 'tax': cl.setTax(me, msg.rate); break;
      case 'mercs': cl.hireMercs(me); break;
    }
  }

  // ---------- envio ----------
  private sendTo(ship: PlayerShip, msg: ServerMsg) {
    const c = this.connOf.get(ship);
    if (c) this.send(c.ws, msg);
  }
  private send(ws: WebSocket, msg: ServerMsg) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); }

  private broadcast(msg: ServerMsg) {
    const data = JSON.stringify(msg);
    for (const c of this.conns) if (c.ship && c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
  }

  private near(world: World, pos: { x: number; y: number }, msg: ServerMsg) {
    const data = JSON.stringify(msg);
    for (const c of this.conns) {
      if (c.ship && this.sea(c.ship) === world && World.distance(c.ship, pos) < VIEW_RADIUS + 200 && c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
    }
  }

  /** A carta mostra quem é do grupo ou do clã em qualquer lugar; os outros, só de perto. */
  private onChart(me: PlayerShip, p: PlayerShip) {
    return World.distance(me, p) < RADAR_RADIUS || mates(me, p) || (me.partyId != null && me.partyId === p.partyId);
  }
  /** o último retrato de cada navio: igual, volta o mesmo objeto, e comparar com o que o cliente já tem não custa nada */
  private lastParts = new WeakMap<Ship, { live: string; rare: string }>();
  private partsOf(w: World, s: Ship) {
    const p = splitShip(w.pack(s)), old = this.lastParts.get(s);
    if (old && old.rare === p.rare) { if (old.live === p.live) return old; p.rare = old.rare; }
    this.lastParts.set(s, p);
    return p;
  }
  private sendSnapshots() {
    // cada mar monta sua lista uma vez por tick
    const lists = new Map<World, { ships: Ship[]; parts: Map<Ship, { live: string; rare: string }>; rank?: string; captains?: PlayerShip[]; boss?: [number, number] }>();
    const view = (w: World) => {
      let v = lists.get(w);
      if (v) return v;
      const ships = [...w.ships.values()];
      v = { ships, parts: new Map() };
      if (this.tickCount % 10 === 0) { // minimapa e ranking: 2x por segundo
        v.captains = ships.filter((s): s is PlayerShip => s.kind === 'player');
        v.rank = JSON.stringify(v.captains.map((p): RankEntry => ({ id: p.id, n: p.name, k: p.kills, c: p.color, pk: p.pvpKills, lv: p.level })));
        const b = ships.find((s) => s.kind === 'npc' && (s.def.boss || s.def.admiral || s.def.event) && !s.dead);
        if (b) v.boss = [Math.round(b.x), Math.round(b.y)];
      }
      lists.set(w, v);
      return v;
    };
    const online = this.shared.players.size;
    for (const c of this.conns) {
      const me = c.ship;
      if (!me || c.ws.bufferedAmount > MAX_BACKLOG) continue;
      const world = this.sea(me), { ships, parts, rank, captains, boss } = view(world);
      const visible: string[] = [], now = new Set<number>();
      for (const s of ships) {
        if (World.distance(me, s) >= VIEW_RADIUS) continue;
        let p = parts.get(s);
        if (!p) parts.set(s, p = this.partsOf(world, s)); // montado uma vez por tick, para todos que o veem
        now.add(s.id);
        const old = c.seen.get(s.id);
        if (old === p) { visible.push(String(s.id)); continue; }
        visible.push(old?.rare !== p.rare ? `${p.live.slice(0, -1)},"r":${p.rare}}` : old.live === p.live ? String(s.id) : p.live);
        c.seen.set(s.id, p);
      }
      for (const id of c.seen.keys()) if (!now.has(id)) c.seen.delete(id); // sumiu da vista: o cliente também o esquece
      const run = world.runSnap();
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      const prey = world.tutorGuide(me);
      const rest: Omit<Extract<ServerMsg, { type: 'snap' }>, 'ships'> = {
        type: 'snap', t: this.tickCount * TICK_MS,
        mines: world.mines.filter((m) => World.distance(me, m) < VIEW_RADIUS)
          .map((m): MineSnap => [m.id, Math.round(m.x), Math.round(m.y), m.owner === me.id ? 1 : 0]),
        me: onlyChanged(c, { id: me.id, gold: me.gold, kills: me.kills, ammo: me.ammo, harp: me.harpoon, target: me.targetId,
              cd: +Math.max(0, me.cooldown).toFixed(2), respawn: me.dead ? Math.ceil(me.respawnT) : 0,
              xp: me.xp, lvl: me.level, rk: me.rank, att: me.attacking ? 1 : 0, rep: me.repairing ? 1 : 0,
              combat: +me.combatT.toFixed(1), stock: me.stock,
              icd: cds(me.itemCd), fleet: me.fleet, model: me.model, ms: me.missions, ...(prey ? { tu: prey } : {}), ...(me.safeT > 0 && !me.dead ? { safe: Math.ceil(me.safeT) } : {}),
              pt: world.partySnap(me), ...(run ? { run } : {}),
              pearls: me.pearls, rx: extraReach(me.bat, me.bonus), ...(me.bat.over > 0 ? { ov: me.heat } : {}), sk: me.skills, ps: me.presets, lp: this.league.points(me.accountId), lg: me.league, pv: [...me.passives], gear: me.gear, co: me.coins, pc: me.pieces, ach: me.ach, fr: me.rep, spd: Math.round(me.speed), cw: me.crew, dsn: me.designs, pk: me.pvpKills, ws: me.ws, ...(me.bonusCd ? { bc: { k: me.bonusCd.k, m: me.bonusCd.m, t: Math.ceil(me.bonusCd.t) } } : {}), ...(me.regatta ? { rg: { i: me.regatta.i, t: +me.regatta.t.toFixed(1), pts: me.regatta.pts, lim: Math.round(me.regatta.lim) } } : {}), bp: world.boardPowerOf(me), hcd: +me.harpoonCd.toFixed(1), bcd: +me.boardCd.toFixed(1), ...(me.boarding ? { brd: +me.boarding.t.toFixed(1) } : {}) }, !c.known.size || this.stale.has(me) || (this.tickCount + c.ship!.id) % RARE_EVERY === 0),
        ...(captains ? { online, ...(boss ? { boss } : {}), mini: captains.filter((p) => p !== me && this.onChart(me, p)).map((p): ChartMark => (mates(me, p) ? [p.id, Math.round(p.x), Math.round(p.y), 1] : [p.id, Math.round(p.x), Math.round(p.y)])) } : {}),
        ...(world.glints.length ? { glints: world.glints.filter((k) => World.distance(me, k) < VIEW_RADIUS).map((k): [number, number, number] => [k.id, Math.round(k.x), Math.round(k.y)]) } : {}),
        ...(world.wrecks.length ? { wrecks: world.wrecks.filter((k) => World.distance(me, k) < VIEW_RADIUS).map((k): [number, number, number] => [k.id, Math.round(k.x), Math.round(k.y)]) } : {}),
        ...(world.chests.length ? { chests: world.chests.filter((k) => World.distance(me, k) < VIEW_RADIUS).map((k): [number, number, number] => [k.id, Math.round(k.x), Math.round(k.y)]) } : {}),
      };
      const news = rank && rank !== c.rank ? `"rank":${c.rank = rank},` : '';
      c.ws.send(`{"ships":[${visible.join(',')}],${news}${JSON.stringify(rest).slice(1)}`);
    }
    this.stale.clear();
  }
}
