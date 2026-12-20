// Liga a simulação (World) aos jogadores conectados e ao banco.
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  isWeaponKey,
  AMMO, CHAT_MAX, HARBOR, ISLANDS, VIEW_RADIUS, WORLD, isAmmoKey, isMissionKey, isUseKey, USE_KEYS, isShipKey, isStockKey, isUpgradeKey,
  type ClientMsg, type ItemCooldowns, type MineSnap, type MiniEntry, type ServerMsg,
} from '@seawar/shared';
import type { AuthService } from '../auth.ts';
import type { Repo } from '../db/repo.ts';
import { World, inHarbor, type PlayerShip } from '../game/world.ts';

interface Conn { ws: WebSocket; ship: PlayerShip | null; lastMsg: number; burst: number; lastChat: number }

/** Recargas com uma casa decimal, para o snapshot ficar pequeno. */
const cds = (c: ItemCooldowns) => Object.fromEntries(USE_KEYS.map((k) => [k, +c[k].toFixed(1)])) as ItemCooldowns;

export class GameServer {
  readonly world: World;
  private conns = new Set<Conn>();
  private dirty = new Set<PlayerShip>();
  private tickCount = 0;

  constructor(private repo: Repo, private auth: AuthService) {
    this.world = new World({
      near: (pos, msg) => this.near(pos, msg),
      progress: (ship) => this.dirty.add(ship),
      broadcast: (msg) => this.broadcast(msg),
      notify: (ship, text, kind) => this.sendTo(ship, { type: 'notice', text, ...(kind ? { kind } : {}) }),
      to: (ship, msg) => this.sendTo(ship, msg),
    });
  }

  attach(http: HttpServer) {
    const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
    wss.on('connection', (ws) => this.onConnection(ws));
  }

  // ---------- ciclo ----------
  tick() {
    this.world.tick();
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
        this.world.removeShip(s.id);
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
      this.world.removeShip(old.id);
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
    this.send(c.ws, { type: 'welcome', id: c.ship.id, name: c.ship.name, world: WORLD, islands: ISLANDS, harbor: HARBOR, ammo: AMMO });
  }

  private handle(c: Conn, me: PlayerShip, msg: ClientMsg, now: number) {
    switch (msg.type) {
      case 'move': this.world.commandMove(me, Number(msg.x), Number(msg.y)); break;
      case 'target': this.world.commandTarget(me, typeof msg.id === 'number' ? msg.id : null); break;
      case 'ammo': if (isAmmoKey(msg.ammo)) this.world.commandAmmo(me, msg.ammo); break;
      case 'attack': this.world.commandAttack(me, msg.on === true); break;
      case 'repair': this.world.commandRepair(me); break;
      case 'buy': if (isStockKey(msg.item)) this.world.commandBuy(me, msg.item, Number(msg.packs)); break;
      case 'upgrade': if (isUpgradeKey(msg.key)) this.world.commandUpgrade(me, msg.key); break;
      case 'use': if (isUseKey(msg.item)) this.world.commandUse(me, msg.item); break;
        case 'buyShip': if (isShipKey(msg.model)) this.world.commandBuyShip(me, msg.model); break;
        case 'mission': if (isMissionKey(msg.id)) this.world.commandMission(me, msg.action, msg.id); break;
        case 'weapon':
          if (!isWeaponKey(msg.key)) return;
          if (msg.action === 'buy') this.world.commandBuyWeapon(me, msg.key);
          else if (msg.action === 'equip') this.world.commandEquipWeapon(me, msg.key);
          break;
        case 'switchShip': if (isShipKey(msg.model)) this.world.commandSwitchShip(me, msg.model); break;
      case 'chat': {
        const text = String(msg.text ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
        if (!text || now - c.lastChat < 700) return;
        c.lastChat = now;
        if (msg.ch === 'grupo') {
          if (me.partyId == null) { this.sendTo(me, { type: 'notice', text: 'Você não está em um grupo.', kind: 'bad' }); return; }
          for (const m of this.world.partyOf(me)) this.sendTo(m, { type: 'chat', from: me.name, color: me.color, text, ch: 'grupo' });
        } else this.broadcast({ type: 'chat', from: me.name, color: me.color, text });
        break;
      }
      case 'party': {
        const id = 'id' in msg ? Number(msg.id) : 'from' in msg ? Number(msg.from) : NaN;
        if (msg.action === 'leave') this.world.commandPartyLeave(me);
        else if (!Number.isInteger(id)) return;
        else if (msg.action === 'invite') this.world.commandPartyInvite(me, id);
        else if (msg.action === 'kick') this.world.commandPartyKick(me, id);
        else if (msg.action === 'accept' || msg.action === 'decline') this.world.commandPartyAnswer(me, id, msg.action === 'accept');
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

  private near(pos: { x: number; y: number }, msg: ServerMsg) {
    const data = JSON.stringify(msg);
    for (const c of this.conns) {
      if (c.ship && World.distance(c.ship, pos) < VIEW_RADIUS + 200 && c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
    }
  }

  private sendSnapshots() {
    const ships = [...this.world.ships.values()];
    let mini: MiniEntry[] | undefined, boss: [number, number] | undefined;
    if (this.tickCount % 10 === 0) { // minimapa e ranking: 2x por segundo
      mini = ships.filter((s): s is PlayerShip => s.kind === 'player')
        .map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), n: p.name, k: p.kills, c: p.color, pk: p.pvpKills, lv: p.level }));
      const b = ships.find((s) => s.kind === 'npc' && s.def.boss && !s.dead);
      if (b) boss = [Math.round(b.x), Math.round(b.y)];
    }
    for (const c of this.conns) {
      const me = c.ship;
      if (!me) continue;
      const visible = ships.filter((s) => World.distance(me, s) < VIEW_RADIUS).map(World.pack);
      this.send(c.ws, {
        type: 'snap', t: Date.now(), ships: visible,
        mines: this.world.mines.filter((m) => World.distance(me, m) < VIEW_RADIUS)
          .map((m): MineSnap => [m.id, Math.round(m.x), Math.round(m.y), m.owner === me.id ? 1 : 0]),
        me: { id: me.id, gold: me.gold, kills: me.kills, ammo: me.ammo, target: me.targetId,
              cd: Math.max(0, me.cooldown), respawn: me.dead ? Math.ceil(me.respawnT) : 0,
              xp: me.xp, lvl: me.level, att: me.attacking ? 1 : 0, rep: me.repairing ? 1 : 0,
              combat: +me.combatT.toFixed(1), stock: me.stock, up: me.upgrades,
              icd: cds(me.itemCd), port: inHarbor(me) ? 1 : 0, fleet: me.fleet, model: me.model, ms: me.missions, pt: this.world.partySnap(me), wp: me.weapons, wpn: me.weapon },
        ...(mini ? { mini, online: mini.length, ...(boss ? { boss } : {}) } : {}),
      });
    }
  }
}
