// O mar em si: estado, criação e retirada de navios, e como eles viajam nos snapshots.
import type { Spot } from '../../db/repo.ts';
import {
  BONUS_MAPS, BOSS_RESPAWN, FORTS, GLINT, MAPS, MONSTERS, MONSTER_KEYS, NO_ACH, NO_COINS, NO_COOLDOWNS, NO_PIECES,
  NO_SKILLS, RAID, RESPAWN_HP, RESPAWN_SAFE, SHIP_MODELS, WRECK, achDef, addBonus, batteryOf, bestBattery, bonusOf, cloneAch, cloneCrew, cloneDesigns, cloneGear, clonePresets, cloneSkills, cloneWorkshop,
  isBonusKey, missing, priceText, type Price, cloneMissions, newGear, newWorkshop, playerLevel, rankFor, shipStats, splitReward, gemBonus, achBonus, achSlots, masteryBonus, cloneStanding, grantSlots, leagueBonus, leagueSlots, newStanding, seaFortBonus, type BonusDef, type TestGoal, type DailyGoal, type PassKind, type TutorStep, type CoinKey,
  type FortKey, type MapDef, type MonsterKey, type RunSnap, type ShipSnap, type SkillState,
} from '@seawar/shared';
import { dist, clamp, rand, newShared, type Vec, type ShipBase, type PlayerShip, type PlayerInit, type NpcShip, type Ship, type WorldEvents, type PendingHit, type Mine, type SharedState, type Fort } from './comum.ts';

export abstract class Base {
  readonly ships = new Map<number, Ship>();
  protected pending: PendingHit[] = [];
  readonly mines: Mine[] = [];
  /** relógio da simulação, em segundos */
  get time() { return this.shared.time; }
  /** último abate recompensado de cada par atacante:vítima (contas), no relógio da simulação */
  protected pvpRecent = new Map<string, number>();
  /** sorteio das salvas (os testes trocam por um valor fixo) */
  rng: () => number = Math.random;
  /** segundos até o chefão aparecer (Infinity = desligado, como nos testes) */
  bossT = Infinity;
  /** navios piratas afundados desde o último almirante (neste mar) */
  pirateSunk = 0;
  /** ilha de clã deste mar */
  readonly forts = new Map<FortKey, Fort>();
  /** baús da Corrida das Pérolas boiando neste mar */
  readonly chests: { id: number; x: number; y: number }[] = [];
  /** brilhos com peças de mapa (mares permanentes) e o tempo até repor os que foram pegos */
  readonly glints: { id: number; x: number; y: number }[] = [];
  readonly wrecks: { id: number; x: number; y: number }[] = [];
  protected wreckT: number[] = [];
  protected glintT: number[] = [];

  /** `populate = false` cria um mar vazio (testes). */
  constructor(protected ev: WorldEvents, populate = true, readonly map: MapDef = MAPS.principal, readonly shared: SharedState = newShared()) {
    if (map.raid) this.bossT = RAID.bossEvery; // o superchefe do raide
    if (!populate || !map.persistent) return;
    for (const k of Object.keys(FORTS) as FortKey[]) if (FORTS[k].sea === map.key) this.spawnFort(k);
    for (const k of MONSTER_KEYS) {
      if ((MONSTERS[k].sea ?? 'principal') !== map.key) continue;
      for (let i = 0; i < MONSTERS[k].count; i++) {
        if (MONSTERS[k].pirate) this.spawnFleet(k); else this.spawnMonster(k);
      }
    }
    this.spawnGlints(GLINT.perSea);
    this.spawnWrecks(WRECK.perSea);
    if (map.key === 'principal') this.bossT = rand(BOSS_RESPAWN.firstMin, BOSS_RESPAWN.firstMax); // o Leviatã é do mar inicial
  }

  // ---------- criação ----------
  /** Onde o navio aparece: no Mar do Farol e nas instâncias, em volta do meio; nos mares de combate livre, em qualquer ponto aberto (ninguém fica esperando na chegada). */
  startSpot() {
    const a = rand(0, Math.PI * 2), p = this.map.persistent && this.map.pvp && !this.map.raid ? this.openSpot() : null;
    if (p) return { ...p, angle: a };
    const d = rand(60, 160);
    return { x: this.map.spawn.x + Math.cos(a) * d, y: this.map.spawn.y + Math.sin(a) * d, angle: a };
  }
  /** Ponto em mar aberto: longe das ilhas e das passagens (null = não achou). */
  protected openSpot(): Vec | null {
    for (let k = 0; k < 60; k++) {
      const p = { x: rand(200, this.map.w - 200), y: rand(200, this.map.h - 200) };
      if (this.map.islands.some((is) => dist(p, is) < is.r + 80)) continue;
      if (this.map.passages.some((g) => dist(p, g) < g.r + 150)) continue;
      return p;
    }
    return null;
  }
  /** Em combate não se troca de navio nem de equipamento (avisa e devolve true). */
  protected fighting(s: PlayerShip) {
    if (s.combatT <= 0) return false;
    this.ev.notify(s, 'Em combate não dá para mexer no navio: espere o canhoneio acabar.', 'bad');
    return true;
  }

  /** Ponto válido para a criatura: no mapa, fora das ilhas e longe das passagens. */
  protected validSpot(p: Vec) {
    return p.x >= 150 && p.y >= 150 && p.x <= this.map.w - 150 && p.y <= this.map.h - 150
      && !this.map.islands.some((is) => dist(p, is) < is.r + 80)
      && !this.map.passages.some((g) => dist(p, g) < g.r + 250);
  }

  /**
   * Ponto livre em qualquer parte do mar, para todo tipo de criatura e navio. Entre `picks` candidatos,
   * fica com o mais longe dos outros (poucos candidatos = mais acaso).
   */
  freeSpot(picks = 30): Vec {
    const others = [...this.ships.values()].filter((o) => o.kind === 'npc' && !o.dead);
    let best: Vec | null = null, bestGap = -1;
    for (let i = 0, found = 0; i < 600 && found < picks; i++) {
      const p = { x: rand(150, this.map.w - 150), y: rand(150, this.map.h - 150) };
      if (!this.validSpot(p)) continue;
      found++;
      const gap = others.reduce((g, o) => Math.min(g, dist(p, o)), Infinity);
      if (gap > bestGap) { best = p; bestGap = gap; }
    }
    return best ?? { x: this.map.spawn.x, y: this.map.spawn.y };
  }

  protected base(): Omit<ShipBase, 'id' | 'name' | 'model' | 'hp' | 'maxHp' | 'speed'> {
    return { x: 0, y: 0, angle: 0, vx: 0, vy: 0, destX: null, destY: null, targetId: null,
             cooldown: 0, slowT: 0, slowTo: 1, burnT: 0, burnDps: 0, burnBy: null, poisonT: 0, poisonDps: 0, poisonBy: null, freezeT: 0, dead: false, respawnT: 0 };
  }

  addPlayer(p: PlayerInit): PlayerShip {
    const def = SHIP_MODELS[p.model];
    const skills: SkillState = cloneSkills(p.skills ?? NO_SKILLS);
    const gear = cloneGear(p.gear ?? newGear());
    const own = { clanId: p.clanId ?? null, ws: p.workshop ? cloneWorkshop(p.workshop) : newWorkshop(), ach: cloneAch(p.ach ?? NO_ACH), league: cloneStanding(p.league ?? newStanding()) };
    this.grant(own, gear);
    gear.cn.fit[p.model] ??= bestBattery(gear.cn, p.model); // navio que ainda não tinha canhões
    const bonus = bonusOf(skills, p.model, gear, this.extraBonus(own));
    const level = playerLevel(p.xp, p.missions.tests), rank = rankFor(level), st = shipStats(def, bonus);
    const s: PlayerShip = {
      ...this.base(), ...this.startSpot(), id: this.shared.nextId++, kind: 'player',
      accountId: p.accountId, name: p.name, color: p.color, model: p.model, fleet: [...p.fleet],
      missions: cloneMissions(p.missions),
      hp: st.maxHp, maxHp: st.maxHp, speed: st.speed, bat: batteryOf(gear.cn, gear.wl, p.model), def, ward: st.maxWard, maxWard: st.maxWard,
      ammo: 'ferro', attacking: false, repairing: false, combatT: 0,
      harpoonCd: 0, harpoon: 'arpao', boarding: null, boardCd: 0, hookT: 0, boardSafe: 0, forgeT: 0, ironT: 0, repairDue: 0, repairPaid: 0,
      stock: { ...p.stock }, itemCd: { ...NO_COOLDOWNS }, shieldT: 0, safeT: 0, smokeT: 0, mendT: 0, passives: new Set(), partyId: null,
      gold: p.gold, kills: p.kills, deaths: p.deaths, xp: p.xp, level, rank, pvpKills: p.pvpKills,
      pearls: p.pearls ?? 0, skills, presets: clonePresets(p.presets ?? {}), bonus, gear,
      coins: { ...NO_COINS, ...p.coins }, pieces: { ...NO_PIECES, ...p.pieces }, heat: 0, bonusCd: null, regatta: null,
      ...own, rep: { ...p.rep }, eliteShots: 0, crew: cloneCrew(p.crew ?? {}),
      designs: cloneDesigns(p.designs ?? { owned: [], on: null }), clanTag: p.clanTag ?? null,
    };
    if (p.spot) this.resume(s, p.spot);
    this.ships.set(s.id, s);
    this.shared.players.set(s.id, s);
    return s;
  }

  /** Recoloca o navio onde ele parou; se o ponto virou terra ou píer, no lugar navegável mais próximo. */
  protected resume(s: PlayerShip, at: Spot) {
    let p: Vec = { x: clamp(at.x, 40, this.map.w - 40), y: clamp(at.y, 40, this.map.h - 40) };
    if (this.map.islands.some((is) => dist(p, is) < is.r + 29)) p = this.shore(p, p);
    s.x = p.x; s.y = p.y; s.angle = at.angle;
    // o casco não volta cheio: senão bastaria reconectar no meio da luta para se reparar
    s.hp = Math.max(1, Math.round(s.maxHp * at.hp)); s.ward = Math.round(s.maxWard * at.ward);
  }
  /** Onde e como o navio está, para ser salvo (null = afundado: volta pelo meio do mar). */
  spotOf(s: PlayerShip): Spot | null {
    if (s.dead || !this.map.persistent) return null;
    return { x: Math.round(s.x), y: Math.round(s.y), angle: +s.angle.toFixed(2), hp: s.hp / s.maxHp, ward: s.maxWard ? s.ward / s.maxWard : 0 };
  }

  /** Recalcula casco, velocidade e bateria após mexer no navio. O casco ganho já vem reparado. */
  protected refreshStats(s: PlayerShip) {
    if (this.grant(s, s.gear)) this.ev.notify(s, 'O bônus do mês da liga acabou: o que não coube mais nos slots voltou para o depósito.');
    s.bonus = bonusOf(s.skills, s.model, s.gear, this.extraBonus(s));
    s.bat = batteryOf(s.gear.cn, s.gear.wl, s.model);
    const st = shipStats(s.def, s.bonus);
    const extra = st.maxHp - s.maxHp;
    s.maxHp = st.maxHp; s.speed = st.speed;
    if (!s.dead) s.hp = Math.min(s.maxHp, s.hp + Math.max(0, extra));
    s.ward = Math.min(st.maxWard, s.ward + Math.max(0, st.maxWard - s.maxWard)); s.maxWard = st.maxWard;
  }

  /** O clã, os benefícios dele ou a liga do capitão mudaram: recalcula os bônus. */
  clanChanged(s: PlayerShip) { this.refreshStats(s); }
  /** Bônus de fora do navio: clã, ilha deste mar, gemas, conquistas, maestria e liga. */
  extraBonus(s: Pick<PlayerShip, 'clanId' | 'ws' | 'ach' | 'league'>) {
    return [seaFortBonus(this.shared.clanForts(s.clanId), this.map.key), gemBonus(s.ws), achBonus(s.ach.done), masteryBonus(s.ach.mae), leagueBonus(s.league, this.now())]
      .reduce(addBonus, this.shared.clanBonus(s.clanId));
  }
  /** Slots das conquistas e do bônus do mês (true = diminuíram e algo saiu do navio). */
  private grant(s: Pick<PlayerShip, 'ach' | 'league'>, gear: PlayerShip['gear']) {
    const a = achSlots(s.ach.done), l = leagueSlots(s.league, this.now());
    return grantSlots(gear, a.gun + l.gun, a.ext + l.ext);
  }

  // ---------- pagamento ----------
  /** Cobra um preço em qualquer mistura de moedas: tudo ou nada, com aviso do que falta. */
  protected pay(s: PlayerShip, p: Price): boolean {
    const lack = missing(p, { gold: s.gold, pearls: s.pearls, dobrao: s.coins.dobrao, sucata: s.coins.sucata, planta: s.coins.planta });
    if (lack) { this.ev.notify(s, `Não dá para pagar: faltam ${priceText(lack)}.`, 'bad'); return false; }
    s.gold -= p.gold ?? 0; s.pearls -= p.pearls ?? 0; s.coins.dobrao -= p.dobrao ?? 0; s.coins.sucata -= p.sucata ?? 0; s.coins.planta -= p.planta ?? 0;
    return true;
  }

  // ---------- relógio real ----------
  /** em ms (os testes trocam): expedições e o bônus do mês da liga vencem por ele */
  now: () => number = Date.now;
  protected clockT = 1;

  /** Capitão desconectou: sai do mar e do grupo. */
  removeShip(id: number) {
    const gone = this.ships.get(id);
    if (gone?.kind === 'player') {
      if (gone.partyId != null) this.leaveParty(gone, 'saiu do mar');
      this.shared.players.delete(id);
    }
    this.detach(id);
  }

  /** Tira o navio deste mar sem desconectar (vai para outro mar): continua no grupo. */
  detach(id: number) {
    const s = this.ships.get(id);
    if (this.run && s?.kind === 'player') this.quitRun(s);
    this.ships.delete(id);
    for (let i = this.mines.length - 1; i >= 0; i--) if (this.mines[i]!.owner === id) this.mines.splice(i, 1);
    for (let i = this.pending.length - 1; i >= 0; i--) if (this.pending[i]!.targetId === id) this.pending.splice(i, 1);
    for (const o of this.ships.values()) {
      if (o.targetId !== id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = false;
    }
  }

  /** Recebe um capitão vindo de outro mar, no ponto de chegada deste. */
  attach(s: PlayerShip, at?: Vec) {
    Object.assign(s, at ? { x: at.x, y: at.y } : this.startSpot());
    s.vx = s.vy = 0; s.destX = s.destY = null; s.targetId = null;
    s.attacking = s.repairing = false; s.regatta = null; // trocar de mar encerra a regata
    s.dead = false; s.respawnT = 0; s.slowT = s.burnT = s.poisonT = s.freezeT = 0; s.burnBy = s.poisonBy = null;
    if (s.hp <= 0) { s.hp = Math.ceil(s.maxHp * RESPAWN_HP); s.ward = s.maxWard; s.safeT = RESPAWN_SAFE; }
    // o bônus da ilha é de cada mar: o casco muda de tamanho sem reparar nem ferir o navio
    const hp = s.hp / s.maxHp, ward = s.maxWard ? s.ward / s.maxWard : 0;
    this.refreshStats(s);
    s.hp = Math.max(1, Math.round(s.maxHp * hp)); s.ward = Math.round(s.maxWard * ward);
    this.ships.set(s.id, s);
    this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) });
  }

  /** Cria uma criatura num ponto qualquer do mar (ou em `at`, nos testes). */
  spawnMonster(type: MonsterKey, at?: Vec): NpcShip {
    const def = MONSTERS[type], p = at ?? this.freeSpot();
    const s: NpcShip = {
      ...this.base(), id: this.shared.nextId++, kind: 'npc', type, def, model: type, name: def.name,
      x: p.x, y: p.y, angle: rand(0, Math.PI * 2), hp: def.hp, maxHp: def.hp, speed: def.speed,
      wanderT: 0, roaming: false, calmT: 0, dmgBy: new Map(), fleet: null, temp: false, heldT: 0,
    };
    this.ships.set(s.id, s);
    return s;
  }

  // ---------- Mar das Brumas ----------
  /** expedição em andamento (só nas instâncias do mapa bônus) */
  run: { wave: number; st: RunSnap['st']; next: number; t: number; crew: Set<number>; scale: number; endT: number; /** conta de quem abriu: é dela o progresso salvo */ owner: number } | null = null;

  /**
   * Quem entra nas Brumas com `s`: ele e os companheiros que estão no mesmo mar, fora de combate (nível mínimo).
   * Gasta o bilhete do líder. null = não pode (o motivo já foi avisado).
   */
  /** Mapa bônus desta instância (null nos mares permanentes). */
  get bonusDef(): BonusDef | null { return isBonusKey(this.map.key) ? BONUS_MAPS[this.map.key] : null; }

  protected respawn(s: Ship) {
    s.dead = false; s.hp = s.kind === 'player' ? Math.ceil(s.maxHp * RESPAWN_HP) : s.maxHp; s.slowT = s.burnT = s.poisonT = s.freezeT = 0; s.vx = s.vy = 0;
    if (s.kind === 'player') { Object.assign(s, this.startSpot()); s.ward = s.maxWard; s.safeT = RESPAWN_SAFE; this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) }); }
    else {
      const p = this.freeSpot(4); // num ponto qualquer do mar, só não em cima de outra
      s.x = p.x; s.y = p.y; s.dmgBy.clear(); s.heldT = 0; s.destX = s.destY = null; s.wanderT = 0; s.roaming = false; s.calmT = 0;
    }
  }

  // ---------- serialização ----------
  /** Como o navio vai no snapshot (torres levam dono e trégua). */
  pack = (s: Ship): ShipSnap => {
    const f = this.fortOf(s);
    if (f) return { ...Base.pack(s), fo: 1, ...(f.towers[(s as NpcShip).slot!] ? { tw: f.towers[(s as NpcShip).slot!]!.k, twl: f.towers[(s as NpcShip).slot!]!.l } : {}), ...(f.owner != null ? { ci: f.owner, cl: f.ownerTag ?? '', c: f.ownerColor ?? '#ccc' } : {}), ...(f.shieldT > 0 ? { sh: 1 as const } : {}) };
    return Base.pack(s);
  };
  static pack(s: Ship): ShipSnap {
    return {
      id: s.id, k: s.kind === 'npc' ? 1 : 0, m: s.model, n: s.name,
      x: Math.round(s.x), y: Math.round(s.y), a: +s.angle.toFixed(2),
      hp: Math.ceil(s.hp), mhp: s.maxHp, d: s.dead ? 1 : 0,
      sl: s.slowT > 0 ? 1 : 0, br: s.burnT > 0 ? 1 : 0,
      ...(s.freezeT > 0 ? { fz: 1 as const } : {}), ...(s.poisonT > 0 ? { pz: 1 as const } : {}), ...(s.kind === 'player' && s.smokeT > 0 ? { sm: 1 as const } : {}), ...(s.kind === 'player' && s.safeT > 0 ? { gd: 1 as const } : {}),
      ...(s.kind === 'player' ? { c: s.color, ...(s.designs.on ? { dz: s.designs.on } : {}), ...(s.gear.rig.fit[s.model]?.proa ? { pr: s.gear.rig.fit[s.model]!.proa } : {}), lv: s.level, ...(s.ach.title ? { ti: achDef(s.ach.title).title } : {}), ...(s.ws.on ? { pe: s.ws.on } : {}), ...(s.league.div !== 'bronze' ? { dv: s.league.div } : {}), wd: Math.ceil(s.ward), mwd: s.maxWard, ...(s.shieldT > 0 ? { sh: 1 as const } : {}), ...(s.repairing ? { rp: 1 as const } : {}), ...(s.clanId != null ? { ci: s.clanId, cl: s.clanTag ?? '' } : {}) } : { lv: s.def.power, ...(s.merc ? { c: s.merc.color, cl: s.merc.tag, mc: 1 as const } : s.def.pirate ? { c: s.def.pirate.color } : {}), ...(splitReward(s.def) ? { b: 1 as const } : {}) }),
    };
  }

  static distance = dist;

  // ---------- o que o mar pede às camadas de cima ----------
  abstract spawnFort(key: FortKey): Fort;
  abstract spawnFleet(type: MonsterKey, at?: Vec, size?: number): NpcShip[];
  abstract spawnGlints(n: number): void;
  abstract spawnWrecks(n: number): void;
  protected abstract shore(p: Vec, s: Vec): Vec;
  protected abstract addPearls(p: PlayerShip, n: number): string;
  protected abstract addCoins(p: PlayerShip, k: CoinKey, n: number): string;
  protected abstract leaveParty(s: PlayerShip, why: string): void;
  abstract holdsFortHere(s: PlayerShip): boolean;
  protected abstract fortOf(s: Ship): Fort | undefined;
  abstract fortWhy(att: PlayerShip, f: Fort): string | null;
  protected abstract stopRepair(s: PlayerShip, why?: string): void;
  protected abstract gainXp(s: PlayerShip, amount: number): void;
  protected abstract quitRun(s: PlayerShip): void;
  abstract tutorStep(s: PlayerShip, step: TutorStep): void;
  protected abstract dailyStep(s: PlayerShip, match: (g: DailyGoal) => boolean): void;
  protected abstract seasonStep(s: PlayerShip, kind: PassKind, n?: number): void;
  protected abstract testStep(s: PlayerShip, match: (g: TestGoal) => boolean): void;
  protected abstract towerDown(s: NpcShip, f: Fort, killer: PlayerShip | null): void;
  protected abstract admiralAlive(): boolean;
  abstract spawnAdmiral(): NpcShip | null;
}
