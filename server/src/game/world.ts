// Simulação autoritativa do mar. Não sabe nada de rede nem de banco:
// avisa o que aconteceu pelos callbacks de WorldEvents.
import {
  AMMO, HARBOR, ISLANDS, MAX_PACKS_PER_BUY, MAX_STOCK, REPAIR, REPAIR_KIT, SHIP_MODELS, SHOP_ITEMS, TICK_RATE,
  UPGRADES, WORLD, XP_REWARD, levelForXp, shipStats, upgradeMax,
  type AmmoKey, type ServerMsg, type ShipModelDef, type ShipSnap, type Stock, type StockKey, type UpgradeKey, type Upgrades,
} from '@seawar/shared';

export const DT = 1 / TICK_RATE;

interface Vec { x: number; y: number }

interface ShipBase {
  id: number;
  name: string;
  model: string;
  x: number; y: number; angle: number; vx: number; vy: number;
  hp: number; maxHp: number; speed: number;
  destX: number | null; destY: number | null;
  targetId: number | null;
  cooldown: number; slowT: number; burnT: number; burnBy: number | null;
  dead: boolean; respawnT: number;
}
export interface PlayerShip extends ShipBase {
  kind: 'player';
  accountId: number;
  color: string;
  ammo: AmmoKey;
  chase: boolean;
  /** dispara no alvo quando ele está no alcance */
  attacking: boolean;
  repairing: boolean;
  /** segundos até sair de combate (0 = pode reparar) */
  combatT: number;
  def: ShipModelDef;
  /** multiplicador de dano (melhoria dos canhões) */
  dmgMul: number;
  stock: Stock;
  upgrades: Upgrades;
  /** segundos até poder usar outro kit de reparo */
  kitCd: number;
  gold: number; kills: number; deaths: number; xp: number; level: number;
}

export interface PlayerInit {
  accountId: number; name: string; color: string; model: string;
  gold: number; kills: number; deaths: number; xp: number;
  stock: Stock; upgrades: Upgrades;
}

const SPECIAL_AMMO_NAME: Partial<Record<AmmoKey, string>> = { corrente: 'corrente', brasa: 'brasa' };
export interface NpcShip extends ShipBase {
  kind: 'npc';
  home: Vec;
  wanderT: number;
  aggroRange: number; npcRange: number; npcDmg: number; npcCd: number;
}
export type Ship = PlayerShip | NpcShip;

export interface WorldEvents {
  /** Mensagem para todos os jogadores perto de `pos`. */
  near(pos: Vec, msg: ServerMsg): void;
  /** Ouro, abates ou mortes de um jogador mudaram (para salvar no banco). */
  progress(ship: PlayerShip): void;
  /** Aviso só para este jogador. */
  notify(ship: PlayerShip, text: string, kind?: 'bad' | 'good'): void;
}

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const inHarbor = (s: Vec) => dist(s, HARBOR) < HARBOR.r;

interface PendingHit { t: number; shooterId: number; targetId: number; dmg: number; ammo: AmmoKey }

export class World {
  readonly ships = new Map<number, Ship>();
  private pending: PendingHit[] = [];
  private nextId = 1;

  constructor(private ev: WorldEvents, npcCount = 18) {
    for (let i = 0; i < npcCount; i++) this.spawnNpc();
  }

  // ---------- criação ----------
  /** Nasce entre os píeres do porto (diagonais), nunca em cima deles. */
  harborSpawn() {
    const a = Math.PI / 4 + Math.floor(Math.random() * 4) * Math.PI / 2 + rand(-0.25, 0.25), d = rand(130, 190);
    return { x: HARBOR.x + Math.cos(a) * d, y: HARBOR.y + Math.sin(a) * d, angle: a };
  }

  private freeSpot(): Vec {
    for (let i = 0; i < 100; i++) {
      const p = { x: rand(200, WORLD.w - 200), y: rand(200, WORLD.h - 200) };
      if (dist(p, HARBOR) < HARBOR.r + 400) continue;
      if (ISLANDS.some((is) => dist(p, is) < is.r + 80)) continue;
      return p;
    }
    return { x: 300, y: 300 };
  }

  private base(): Omit<ShipBase, 'id' | 'name' | 'model' | 'hp' | 'maxHp' | 'speed'> {
    return { x: 0, y: 0, angle: 0, vx: 0, vy: 0, destX: null, destY: null, targetId: null,
             cooldown: 0, slowT: 0, burnT: 0, burnBy: null, dead: false, respawnT: 0 };
  }

  addPlayer(p: PlayerInit): PlayerShip {
    const def = SHIP_MODELS[p.model] ?? SHIP_MODELS.sloop!;
    const level = levelForXp(p.xp), st = shipStats(def, level, p.upgrades);
    const s: PlayerShip = {
      ...this.base(), ...this.harborSpawn(), id: this.nextId++, kind: 'player',
      accountId: p.accountId, name: p.name, color: p.color, model: p.model,
      hp: st.maxHp, maxHp: st.maxHp, speed: st.speed, dmgMul: st.dmgMul, def,
      ammo: 'ferro', chase: false, attacking: false, repairing: false, combatT: 0,
      stock: { ...p.stock }, upgrades: { ...p.upgrades }, kitCd: 0,
      gold: p.gold, kills: p.kills, deaths: p.deaths, xp: p.xp, level,
    };
    this.ships.set(s.id, s);
    return s;
  }

  /** Recalcula casco, velocidade e dano após subir de nível ou comprar melhoria. O casco ganho já vem reparado. */
  private refreshStats(s: PlayerShip) {
    const st = shipStats(s.def, s.level, s.upgrades);
    const extra = st.maxHp - s.maxHp;
    s.maxHp = st.maxHp; s.speed = st.speed; s.dmgMul = st.dmgMul;
    if (!s.dead) s.hp = Math.min(s.maxHp, s.hp + Math.max(0, extra));
  }

  removeShip(id: number) {
    this.ships.delete(id);
    for (const o of this.ships.values()) if (o.targetId === id) o.targetId = null;
  }

  private spawnNpc() {
    const p = this.freeSpot();
    const s: NpcShip = {
      ...this.base(), id: this.nextId++, kind: 'npc', model: 'serpent', name: 'Serpe Coralina',
      x: p.x, y: p.y, hp: 60, maxHp: 60, speed: 110, home: { ...p },
      wanderT: 0, aggroRange: 320, npcRange: 220, npcDmg: 7, npcCd: 2,
    };
    this.ships.set(s.id, s);
  }

  // ---------- comandos dos jogadores ----------
  commandMove(s: PlayerShip, x: number, y: number) {
    if (s.dead || !Number.isFinite(x) || !Number.isFinite(y)) return;
    s.destX = clamp(x, 0, WORLD.w); s.destY = clamp(y, 0, WORLD.h);
    s.chase = false;
    this.stopRepair(s);
  }
  /** Escolher um alvo já começa o ataque (e o navio vai atrás dele). */
  commandTarget(s: PlayerShip, id: number | null) {
    if (s.dead) return;
    const t = id == null ? undefined : this.ships.get(id);
    s.targetId = t && t.id !== s.id && !t.dead ? t.id : null;
    s.chase = s.attacking = s.targetId != null;
    if (s.attacking) this.stopRepair(s);
  }
  commandAttack(s: PlayerShip, on: boolean) {
    if (s.dead) return;
    if (!on) { s.attacking = false; s.chase = false; return; }
    if (s.targetId == null) { this.ev.notify(s, 'Escolha um alvo antes de atacar.', 'bad'); return; }
    s.attacking = s.chase = true;
    this.stopRepair(s);
  }
  commandAmmo(s: PlayerShip, ammo: AmmoKey) {
    if (s.dead) return;
    if (ammo !== 'ferro' && s.stock[ammo] <= 0) {
      this.ev.notify(s, `Sem balas de ${SPECIAL_AMMO_NAME[ammo]}. Compre na loja do porto.`, 'bad');
      return;
    }
    s.ammo = ammo;
  }

  // ---------- loja (só dentro do porto) ----------
  commandBuy(s: PlayerShip, key: StockKey, packs: number) {
    const item = SHOP_ITEMS.find((i) => i.key === key);
    if (!item || s.dead) return;
    if (!inHarbor(s)) { this.ev.notify(s, 'A loja só atende dentro do porto.', 'bad'); return; }
    const n = Math.floor(packs);
    if (!(n >= 1 && n <= MAX_PACKS_PER_BUY)) return;
    const qty = Math.min(item.pack * n, MAX_STOCK - s.stock[key]);
    if (qty <= 0) { this.ev.notify(s, 'O porão está cheio desse item.', 'bad'); return; }
    const price = Math.ceil(item.price * qty / item.pack);
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: custa ${price}.`, 'bad'); return; }
    s.gold -= price;
    s.stock[key] += qty;
    this.ev.notify(s, `Comprou ${qty}× ${item.name} por ${price} de ouro.`, 'good');
    this.ev.progress(s);
  }

  commandUpgrade(s: PlayerShip, key: UpgradeKey) {
    const def = UPGRADES[key];
    if (!def || s.dead) return;
    if (!inHarbor(s)) { this.ev.notify(s, 'Melhorias só são feitas no porto.', 'bad'); return; }
    const lvl = s.upgrades[key];
    if (lvl >= upgradeMax(key)) { this.ev.notify(s, `${def.name} já está no máximo.`); return; }
    const price = def.costs[lvl]!;
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: custa ${price}.`, 'bad'); return; }
    s.gold -= price;
    s.upgrades[key] = lvl + 1;
    this.refreshStats(s);
    this.ev.notify(s, `${def.name}: nível ${lvl + 1}.`, 'good');
    this.ev.progress(s);
  }

  /** Kit de reparo: cura na hora, funciona em combate, tem recarga. */
  commandUseKit(s: PlayerShip) {
    if (s.dead) return;
    if (s.stock.kit <= 0) { this.ev.notify(s, 'Sem kits de reparo. Compre na loja do porto.', 'bad'); return; }
    if (s.kitCd > 0) { this.ev.notify(s, `Kit de reparo em recarga: ${Math.ceil(s.kitCd)}s.`, 'bad'); return; }
    if (s.hp >= s.maxHp) { this.ev.notify(s, 'O casco já está inteiro.'); return; }
    s.stock.kit--;
    s.kitCd = REPAIR_KIT.cooldown;
    s.hp = Math.min(s.maxHp, s.hp + s.maxHp * REPAIR_KIT.heal);
    this.ev.progress(s);
  }
  /** Reparo em alto-mar: o navio para, larga o ataque e recupera o casco aos poucos. */
  commandRepair(s: PlayerShip) {
    if (s.dead || s.repairing) return;
    if (s.hp >= s.maxHp) { this.ev.notify(s, 'O casco já está inteiro.'); return; }
    if (s.combatT > 0) { this.ev.notify(s, `Em combate: espere ${Math.ceil(s.combatT)}s para reparar.`, 'bad'); return; }
    s.repairing = true;
    s.attacking = s.chase = false;
    s.destX = s.destY = null;
  }
  private stopRepair(s: PlayerShip, why?: string) {
    if (!s.repairing) return;
    s.repairing = false;
    if (why) this.ev.notify(s, why, 'bad');
  }

  // ---------- simulação ----------
  tick() {
    for (const s of this.ships.values()) {
      if (s.dead) {
        s.respawnT -= DT;
        if (s.respawnT <= 0) this.respawn(s);
        continue;
      }
      s.cooldown -= DT;
      if (s.slowT > 0) s.slowT -= DT;
      if (s.burnT > 0) {
        s.burnT -= DT;
        this.damage(s, 2.5 * DT, s.burnBy, null);
        if (s.dead) continue;
      }
      if (s.kind === 'npc') this.npcThink(s);
      else this.playerThink(s);
      this.move(s);
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const h = this.pending[i]!;
      h.t -= DT;
      if (h.t > 0) continue;
      this.pending.splice(i, 1);
      const t = this.ships.get(h.targetId);
      if (t && !t.dead) this.damage(t, h.dmg, h.shooterId, h.ammo);
    }
  }

  private playerThink(s: PlayerShip) {
    if (s.combatT > 0) s.combatT = Math.max(0, s.combatT - DT);
    if (s.kitCd > 0) s.kitCd = Math.max(0, s.kitCd - DT);
    if (inHarbor(s)) s.hp = Math.min(s.maxHp, s.hp + 15 * DT); // porto repara o casco
    if (s.repairing) {
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * REPAIR.ratePerSec * DT);
      if (s.hp >= s.maxHp) { s.repairing = false; this.ev.notify(s, 'Reparo concluído.', 'good'); }
      return;
    }
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead || !s.attacking) return;
    const a = AMMO[s.ammo];
    // persegue até entrar no alcance (clicar no mar cancela)
    if (s.chase) {
      if (dist(s, t) > a.range * 0.85) { s.destX = t.x; s.destY = t.y; }
      else s.destX = s.destY = null;
    }
    if (!inHarbor(s) && dist(s, t) <= a.range && s.cooldown <= 0) {
      if (s.ammo !== 'ferro') {
        // munição especial gasta estoque; acabou, volta para o ferro
        if (s.stock[s.ammo] <= 0) {
          this.ev.notify(s, `Acabaram as balas de ${SPECIAL_AMMO_NAME[s.ammo]}. Voltando ao ferro.`, 'bad');
          s.ammo = 'ferro';
          return;
        }
        s.stock[s.ammo]--;
        this.ev.progress(s);
      }
      this.fire(s, t, s.ammo, a.dmg * s.dmgMul);
      s.cooldown = a.cooldown;
      s.combatT = REPAIR.combatLock;
    }
  }

  private npcThink(s: NpcShip) {
    let target = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!target || target.dead || inHarbor(target) || dist(s, target) > s.aggroRange * 1.8) {
      target = undefined; s.targetId = null;
      for (const o of this.ships.values()) {
        if (o.kind !== 'player' || o.dead || inHarbor(o)) continue;
        if (dist(s, o) < s.aggroRange) { target = o; s.targetId = o.id; break; }
      }
    }
    if (target) {
      const d = dist(s, target);
      if (d > s.npcRange * 0.8) { s.destX = target.x; s.destY = target.y; } else s.destX = s.destY = null;
      if (d < s.npcRange && s.cooldown <= 0) { this.fire(s, target, 'ferro', s.npcDmg); s.cooldown = s.npcCd; }
    } else {
      s.wanderT -= DT;
      if (s.wanderT <= 0) {
        s.wanderT = rand(3, 7);
        s.destX = clamp(s.home.x + rand(-300, 300), 100, WORLD.w - 100);
        s.destY = clamp(s.home.y + rand(-300, 300), 100, WORLD.h - 100);
      }
    }
  }

  private move(s: Ship) {
    if (s.destX == null || s.destY == null) { s.vx *= 0.9; s.vy *= 0.9; }
    else {
      const dx = s.destX - s.x, dy = s.destY - s.y, d = Math.hypot(dx, dy);
      if (d < 12) { s.destX = s.destY = null; }
      else {
        // gira aos poucos em direção ao destino (sensação de navio)
        let diff = Math.atan2(dy, dx) - s.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        s.angle += clamp(diff, -3 * DT, 3 * DT);
        // reduz na chegada: sem isso o raio de curva fica maior que a distância
        // ao destino e o navio fica orbitando o ponto
        const arrive = clamp(d / 110, 0.15, 1);
        const sp = s.speed * (s.slowT > 0 ? 0.45 : 1) * (Math.abs(diff) > 1.2 ? 0.4 : 1) * arrive;
        s.vx = Math.cos(s.angle) * sp; s.vy = Math.sin(s.angle) * sp;
      }
    }
    s.x = clamp(s.x + s.vx * DT, 40, WORLD.w - 40);
    s.y = clamp(s.y + s.vy * DT, 40, WORLD.h - 40);
    for (const is of ISLANDS) { // empurra para fora das ilhas
      const d = dist(s, is), min = is.r + 30;
      if (d < min && d > 0) { s.x = is.x + (s.x - is.x) / d * min; s.y = is.y + (s.y - is.y) / d * min; }
    }
  }

  private fire(shooter: Ship, target: Ship, ammo: AmmoKey, dmgOverride?: number) {
    const a = AMMO[ammo], d = dist(shooter, target), flight = d / a.speed;
    this.pending.push({ t: flight, shooterId: shooter.id, targetId: target.id, dmg: dmgOverride ?? a.dmg, ammo });
    this.ev.near(shooter, { type: 'shot', from: shooter.id, to: target.id, x1: shooter.x, y1: shooter.y, x2: target.x, y2: target.y, flight, ammo });
  }

  private damage(target: Ship, amount: number, shooterId: number | null, ammo: AmmoKey | null) {
    if (target.dead || inHarbor(target)) return;
    target.hp -= amount;
    if (target.kind === 'player') {
      target.combatT = REPAIR.combatLock;
      this.stopRepair(target, 'Reparo interrompido: seu navio foi atingido.');
    }
    if (ammo) {
      const a = AMMO[ammo];
      if (a.slow) target.slowT = a.slow;
      if (a.burn) { target.burnT = a.burn; target.burnBy = shooterId; }
      this.ev.near(target, { type: 'hit', id: target.id, dmg: Math.round(amount), ammo });
    }
    if (target.hp <= 0) this.sink(target, shooterId);
  }

  private sink(s: Ship, killerId: number | null) {
    s.dead = true; s.hp = 0; s.targetId = null; s.destX = s.destY = null;
    const killer = killerId != null ? this.ships.get(killerId) : undefined;
    if (killer?.kind === 'player') {
      killer.kills++;
      killer.gold += s.kind === 'npc' ? Math.floor(rand(15, 35)) : 50;
      this.gainXp(killer, s.kind === 'npc' ? Math.floor(rand(XP_REWARD.npcMin, XP_REWARD.npcMax + 1)) : XP_REWARD.player);
      this.ev.progress(killer);
    }
    if (s.kind === 'player') { s.deaths++; s.attacking = s.chase = s.repairing = false; this.ev.progress(s); }
    for (const o of this.ships.values()) {
      if (o.targetId !== s.id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = o.chase = false;
    }
    this.ev.near(s, { type: 'sunk', id: s.id, by: killer?.name });
    s.respawnT = s.kind === 'npc' ? 15 : 5;
  }

  private gainXp(s: PlayerShip, amount: number) {
    s.xp += amount;
    const lvl = levelForXp(s.xp);
    if (lvl === s.level) return;
    s.level = lvl;
    this.refreshStats(s);
    this.ev.notify(s, `Nível ${lvl}! O casco ficou mais resistente (${s.maxHp}).`, 'good');
  }

  private respawn(s: Ship) {
    s.dead = false; s.hp = s.maxHp; s.slowT = s.burnT = 0; s.vx = s.vy = 0;
    if (s.kind === 'player') Object.assign(s, this.harborSpawn());
    else { const p = this.freeSpot(); s.x = p.x; s.y = p.y; s.home = p; }
  }

  // ---------- serialização ----------
  static pack(s: Ship): ShipSnap {
    return {
      id: s.id, k: s.kind === 'npc' ? 1 : 0, m: s.model, n: s.name,
      x: Math.round(s.x), y: Math.round(s.y), a: +s.angle.toFixed(2),
      hp: Math.ceil(s.hp), mhp: s.maxHp, d: s.dead ? 1 : 0,
      sl: s.slowT > 0 ? 1 : 0, br: s.burnT > 0 ? 1 : 0,
      ...(s.kind === 'player' ? { c: s.color } : {}),
    };
  }

  static distance = dist;
}
