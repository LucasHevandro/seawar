// Liga a simulação (World) aos jogadores conectados e ao banco.
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  isWeaponKey,
  AMMO, CHAT_MAX, MAPS, VIEW_RADIUS, type MapDef, isAmmoKey, isMissionKey, isUseKey, USE_KEYS, isShipKey, isStockKey, isUpgradeKey,
  type ClientMsg, type ItemCooldowns, type MineSnap, type MiniEntry, type ServerMsg,
} from '@seawar/shared';
import type { AuthService } from '../auth.ts';
import type { Repo } from '../db/repo.ts';
import { World, newShared, type PlayerShip, type Ship, type WorldEvents } from '../game/world.ts';

interface Conn { ws: WebSocket; ship: PlayerShip | null; lastMsg: number; burst: number; lastChat: number }

/** Recargas com uma casa decimal, para o snapshot ficar pequeno. */
const cds = (c: ItemCooldowns) => Object.fromEntries(USE_KEYS.map((k) => [k, +c[k].toFixed(1)])) as ItemCooldowns;

export class GameServer {
  /** o mar principal */
  readonly world: World;
  /** mares de instância em andamento (Mar das Brumas) */
  private instances = new Set<World>();
  /** em que mar está cada capitão */
  private seaOf = new Map<PlayerShip, World>();
  private shared = newShared();
  private conns = new Set<Conn>();
  private dirty = new Set<PlayerShip>();
  private tickCount = 0;

  constructor(private repo: Repo, private auth: AuthService) {
    this.world = this.makeWorld(MAPS.principal, true);
  }

  private makeWorld(map: MapDef, populate: boolean) {
    const ref: { w?: World } = {};
    const ev: WorldEvents = {
      near: (pos, msg) => this.near(ref.w!, pos, msg),
      progress: (ship) => this.dirty.add(ship),
      broadcast: (msg) => this.broadcast(msg),
      notify: (ship, text, kind) => this.sendTo(ship, { type: 'notice', text, ...(kind ? { kind } : {}) }),
      to: (ship, msg) => this.sendTo(ship, msg),
      exit: (ship) => this.moveTo(ship, this.world),
    };
    return (ref.w = new World(ev, populate, map, this.shared));
  }

  private sea(s: PlayerShip) { return this.seaOf.get(s) ?? this.world; }

  /** Leva o capitão para outro mar e avisa o cliente para trocar o mapa. */
  private moveTo(s: PlayerShip, to: World) {
    const from = this.sea(s);
    if (from === to) return;
    from.detach(s.id);
    to.attach(s);
    this.seaOf.set(s, to);
    this.sendMap(s, to.map);
    if (from !== this.world && from.ships.size === 0) this.instances.delete(from);
  }

  private sendMap(s: PlayerShip, m: MapDef) {
    this.sendTo(s, { type: 'map', key: m.key, name: m.name, world: { w: m.w, h: m.h }, islands: m.islands, harbor: m.harbor });
  }

  /** O líder abre o Mar das Brumas: cria a instância e leva o grupo que está no porto. */
  private openBonus(s: PlayerShip) {
    if (this.sea(s) !== this.world) return;
    const crew = this.world.bonusCrew(s);
    if (!crew) return;
    const inst = this.makeWorld(MAPS.brumas, false);
    this.instances.add(inst);
    for (const m of crew) this.moveTo(m, inst);
    inst.startRun(crew);
  }

  /** Capitão saiu do jogo: deixa o mar em que estava. */
  private dropShip(s: PlayerShip) {
    const sea = this.sea(s);
    sea.removeShip(s.id);
    this.seaOf.delete(s);
    if (sea !== this.world && sea.ships.size === 0) this.instances.delete(sea);
  }

  attach(http: HttpServer) {
    const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
    wss.on('connection', (ws) => this.onConnection(ws));
  }

  // ---------- ciclo ----------
  tick() {
    this.world.tick();
    for (const w of [...this.instances]) {
      w.tick();
      if (![...w.ships.values()].some((o) => o.kind === 'player')) this.instances.delete(w);
    }
    this.tickCount++;
    this.sendSnapshots();
  }

  /** Grava no banco o progresso que mudou. Chamado a cada poucos segundos e ao desligar. */
  async flush() {
    const batch = [...this.dirty];
    this.dirty.clear();
    for (const s of batch) await this.saveShip(s);
  }

  private saveShip(s: PlayerShip) {
    return this.repo.saveProgress({ accountId: s.accountId, gold: s.gold, kills: s.kills, deaths: s.deaths, xp: s.xp,
      stock: { ...s.stock }, upgrades: { ...s.upgrades }, color: s.color, shipModel: s.model, fleet: [...s.fleet], weapons: [...s.weapons], weapon: s.weapon, pvpKills: s.pvpKills, missions: { active: { ...s.missions.active }, done: [...s.missions.done] } });
  }

  // ---------- conexões ----------
  private onConnection(ws: WebSocket) {
    const c: Conn = { ws, ship: null, lastMsg: 0, burst: 0, lastChat: 0 };
    this.conns.add(c);
    // sem autenticar em 10s, cai
    const authTimer = setTimeout(() => { if (!c.ship) ws.close(4001, 'auth timeout'); }, 10_000);
    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - c.lastMsg < 1000) { if (++c.burst > 30) return; } else { c.burst = 0; c.lastMsg = now; }
      let msg: ClientMsg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (!c.ship) {
        if (msg.type === 'auth') this.authenticate(c, msg.token).finally(() => clearTimeout(authTimer));
        return;
      }
      this.handle(c, c.ship, msg, now);
    });
    ws.on('close', () => {
      clearTimeout(authTimer);
      this.conns.delete(c);
      if (c.ship) {
        const s = c.ship;
        this.dropShip(s);
        this.dirty.delete(s);
        this.saveShip(s).catch((e) => console.error('[save]', e));
      }
    });
  }

  private async authenticate(c: Conn, token: unknown) {
    const account = await this.auth.accountForToken(token);
    if (!account) { this.send(c.ws, { type: 'auth_error', reason: 'Sessão inválida ou expirada. Entre de novo.' }); c.ws.close(4003); return; }
    if (c.ws.readyState !== WebSocket.OPEN) return;
    // a mesma conta conectada em outro lugar: salva e derruba a conexão antiga
    // antes de ler o progresso, para a nova não carregar dados velhos
    for (const other of [...this.conns]) {
      if (other === c || other.ship?.accountId !== account.id) continue;
      const old = other.ship;
      other.ship = null;
      this.dropShip(old);
      this.dirty.delete(old);
      await this.saveShip(old);
      this.send(other.ws, { type: 'kicked', reason: 'Sua conta entrou em outra janela.' });
      other.ws.close(4004);
    }
    if (c.ws.readyState !== WebSocket.OPEN) return;
    const progress = await this.repo.getProgress(account.id);
    if (!progress) { c.ws.close(4500); return; }
    c.ship = this.world.addPlayer({
      accountId: account.id, name: account.username, color: progress.color, model: progress.shipModel, fleet: progress.fleet, weapons: progress.weapons, weapon: progress.weapon, missions: progress.missions, pvpKills: progress.pvpKills,
      gold: progress.gold, kills: progress.kills, deaths: progress.deaths, xp: progress.xp,
      stock: progress.stock, upgrades: progress.upgrades,
    });
    this.seaOf.set(c.ship, this.world);
    const m = MAPS.principal;
    this.send(c.ws, { type: 'welcome', id: c.ship.id, name: c.ship.name, world: { w: m.w, h: m.h }, islands: m.islands, harbor: m.harbor!, ammo: AMMO });
  }

  private handle(c: Conn, me: PlayerShip, msg: ClientMsg, now: number) {
    const world = this.sea(me);
    switch (msg.type) {
      case 'bonus':
        if (msg.action === 'enter') this.openBonus(me);
        else if (msg.action === 'leave' && world !== this.world) {
          this.sendTo(me, { type: 'notice', text: 'Você deixou o Mar das Brumas.' });
          this.moveTo(me, this.world);
        }
        break;
      case 'move': world.commandMove(me, Number(msg.x), Number(msg.y)); break;
      case 'target': world.commandTarget(me, typeof msg.id === 'number' ? msg.id : null); break;
      case 'ammo': if (isAmmoKey(msg.ammo)) world.commandAmmo(me, msg.ammo); break;
      case 'attack': world.commandAttack(me, msg.on === true); break;
      case 'repair': world.commandRepair(me); break;
      case 'buy': if (isStockKey(msg.item)) world.commandBuy(me, msg.item, Number(msg.packs)); break;
      case 'upgrade': if (isUpgradeKey(msg.key)) world.commandUpgrade(me, msg.key); break;
      case 'use': if (isUseKey(msg.item)) world.commandUse(me, msg.item); break;
        case 'buyShip': if (isShipKey(msg.model)) world.commandBuyShip(me, msg.model); break;
        case 'mission': if (isMissionKey(msg.id)) world.commandMission(me, msg.action, msg.id); break;
        case 'weapon':
          if (!isWeaponKey(msg.key)) return;
          if (msg.action === 'buy') world.commandBuyWeapon(me, msg.key);
          else if (msg.action === 'equip') world.commandEquipWeapon(me, msg.key);
          break;
        case 'switchShip': if (isShipKey(msg.model)) world.commandSwitchShip(me, msg.model); break;
      case 'chat': {
        const text = String(msg.text ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
        if (!text || now - c.lastChat < 700) return;
        c.lastChat = now;
        if (msg.ch === 'grupo') {
          if (me.partyId == null) { this.sendTo(me, { type: 'notice', text: 'Você não está em um grupo.', kind: 'bad' }); return; }
          for (const m of world.partyOf(me)) this.sendTo(m, { type: 'chat', from: me.name, color: me.color, text, ch: 'grupo' });
        } else this.broadcast({ type: 'chat', from: me.name, color: me.color, text });
        break;
      }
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

  // ---------- envio ----------
  private sendTo(ship: PlayerShip, msg: ServerMsg) {
    const c = [...this.conns].find((x) => x.ship === ship);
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

  private sendSnapshots() {
    // cada mar monta sua lista uma vez por tick
    const lists = new Map<World, { ships: Ship[]; mini?: MiniEntry[]; boss?: [number, number] }>();
    const view = (w: World) => {
      let v = lists.get(w);
      if (v) return v;
      const ships = [...w.ships.values()];
      v = { ships };
      if (this.tickCount % 10 === 0) { // minimapa e ranking: 2x por segundo
        v.mini = ships.filter((s): s is PlayerShip => s.kind === 'player')
          .map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), n: p.name, k: p.kills, c: p.color, pk: p.pvpKills, lv: p.level }));
        const b = ships.find((s) => s.kind === 'npc' && s.def.boss && !s.dead);
        if (b) v.boss = [Math.round(b.x), Math.round(b.y)];
      }
      lists.set(w, v);
      return v;
    };
    const online = this.shared.players.size;
    for (const c of this.conns) {
      const me = c.ship;
      if (!me) continue;
      const world = this.sea(me), { ships, mini, boss } = view(world);
      const visible = ships.filter((s) => World.distance(me, s) < VIEW_RADIUS).map(World.pack);
      const run = world.runSnap();
      this.send(c.ws, {
        type: 'snap', t: Date.now(), ships: visible,
        mines: world.mines.filter((m) => World.distance(me, m) < VIEW_RADIUS)
          .map((m): MineSnap => [m.id, Math.round(m.x), Math.round(m.y), m.owner === me.id ? 1 : 0]),
        me: { id: me.id, gold: me.gold, kills: me.kills, ammo: me.ammo, target: me.targetId,
              cd: Math.max(0, me.cooldown), respawn: me.dead ? Math.ceil(me.respawnT) : 0,
              xp: me.xp, lvl: me.level, att: me.attacking ? 1 : 0, rep: me.repairing ? 1 : 0,
              combat: +me.combatT.toFixed(1), stock: me.stock, up: me.upgrades,
              icd: cds(me.itemCd), port: world.inPort(me) ? 1 : 0, fleet: me.fleet, model: me.model, ms: me.missions,
              pt: world.partySnap(me), wp: me.weapons, wpn: me.weapon, ...(run ? { run } : {}) },
        ...(mini ? { mini, online, ...(boss ? { boss } : {}) } : {}),
      });
    }
  }
}
