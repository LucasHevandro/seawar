// Ilhas de clã, frotas piratas, almirantes, chefões, mercenários e como cada um decide o que fazer.
import {
  withArticle,
  ADMIRAL, AMMO, BONUS_RULES, FORT, FORTS, HARPOON, LEAGUE, MERC, MONSTERS, MONSTER_KEYS, isBeast, isFriendlyRel, seaName, towerFx,
  MAPS, TOWERS, garrison, noTowers, slotAt, starterTowers, type FortKey, type FortSlots, type FortTower, type MonsterKey,
} from '@seawar/shared';
import { DT, CALM, CHASE_MIN, dist, rand, type Vec, type PlayerShip, type NpcShip, type Ship, type Fort } from './comum.ts';
import { Movimento } from './movimento.ts';

export abstract class Inimigos extends Movimento {

  /** Põe a ilha de clã no lugar dela, guardada pelos piratas. */
  spawnFort(key: FortKey): Fort {
    const f: Fort = { key, npcs: noTowers().map(() => null), towers: noTowers(), owner: null, ownerTag: null, ownerColor: null, shieldT: 0, quietT: Infinity, siege: new Map(), lookT: 0, warned: new Set() };
    this.forts.set(key, f);
    this.setTowers(f, garrison());
    return f;
  }
  /** Muda o dono e as torres (ao ligar o servidor, na conquista, ou quando o clã some). shieldT: segundos de trégua. */
  setFortOwner(key: FortKey, clan: { id: number; tag: string; color: string } | null, shieldT = 0, towers: FortSlots = starterTowers()) {
    const f = this.forts.get(key);
    if (!f) return;
    f.owner = clan?.id ?? null; f.ownerTag = clan?.tag ?? null; f.ownerColor = clan?.color ?? null;
    f.shieldT = Math.max(0, shieldT); f.quietT = Infinity; f.siege.clear();
    this.setTowers(f, clan ? towers : garrison());
  }
  /** Todas as torres de uma vez, inteiras. */
  private setTowers(f: Fort, towers: FortSlots) {
    f.npcs.forEach((n, i) => { if (n) this.removeShip(n.id); f.npcs[i] = null; f.towers[i] = null; });
    towers.forEach((t, i) => { if (t) this.setTower(f.key, i, t); });
  }
  /** Constrói, troca ou melhora a torre de uma posição (a melhoria mantém a fração do casco). */
  setTower(key: FortKey, slot: number, tower: FortTower) {
    const f = this.forts.get(key);
    if (!f) return;
    const old = f.npcs[slot], same = old && f.towers[slot]?.k === tower.k, frac = same ? old.hp / old.maxHp : 1;
    if (old && !same) this.removeShip(old.id);
    const n = same ? old : this.spawnMonster(FORTS[key].monster, slotAt(key, slot));
    n.angle = Math.PI / 2; n.wanderT = Infinity; n.fortKey = key; n.slot = slot; n.name = TOWERS[tower.k].name;
    n.maxHp = Math.round(n.def.hp * towerFx(tower).hp); n.hp = Math.max(1, Math.round(n.maxHp * frac));
    f.npcs[slot] = n; f.towers[slot] = { ...tower };
  }
  /** O clã do capitão é dono da ilha deste mar? (benefícios de brilho e munição) */
  holdsFortHere(s: PlayerShip) { return s.clanId != null && [...this.forts.values()].some((f) => f.owner === s.clanId); }
  /** Segundos desde o último tiro numa torre da ilha. */
  fortQuiet(key: FortKey) { return this.forts.get(key)?.quietT ?? Infinity; }
  protected fortOf(s: Ship): Fort | undefined {
    return s.kind === 'npc' && s.fortKey ? this.forts.get(s.fortKey) : undefined;
  }
  /** null se o capitão pode atacar as torres da ilha; senão, o motivo. */
  fortWhy(att: PlayerShip, f: Fort): string | null {
    const name = FORTS[f.key].name, level = MAPS[FORTS[f.key].sea].minLevel;
    if (att.clanId == null) return 'Só capitães de clã atacam as torres de uma ilha.';
    if (att.level < level) return `Atacar esta ilha pede nível ${level}.`;
    const rel = f.owner != null ? this.shared.clanRel(att.clanId, f.owner) : null;
    if (rel === 'mesmo') return `A ${name} é do seu clã.`;
    if (rel === 'alianca') return `A ${name} é de um clã aliado.`;
    if (rel === 'pacto') return `A ${name} é de um clã com quem vocês têm pacto de não agressão.`;
    if (f.shieldT > 0) return `A ${name} está em trégua por mais ${Math.ceil(f.shieldT / 60)} min.`;
    return null;
  }
  /** Uma vez por passo, para cada ilha: trégua, reconstrução e fim do cerco. */
  protected fortStep(f: Fort) {
    if (f.shieldT > 0) f.shieldT = Math.max(0, f.shieldT - DT);
    f.quietT += DT;
    if (f.quietT > FORT.regenDelay) for (const n of f.npcs) if (n && n.hp < n.maxHp) { n.hp = Math.min(n.maxHp, n.hp + n.maxHp * FORT.regen * DT); if (n.hp >= n.maxHp) n.dmgBy.clear(); }
    if (f.siege.size && f.quietT > FORT.siegeEnd) { f.siege.clear(); if (f.owner == null) this.setTowers(f, garrison()); }
    if ((f.lookT -= DT) > 0) return;
    f.lookT = 1;
    // quem chega perto de uma ilha que vai atirar nele fica sabendo antes
    for (const o of this.ships.values()) {
      if (o.kind !== 'player') continue;
      const d = dist(o, FORTS[f.key].at);
      if (d > 1400) f.warned.delete(o.accountId);
      else if (d < 1050 && f.owner != null && f.shieldT <= 0 && !o.dead && !f.warned.has(o.accountId) && !isFriendlyRel(this.shared.clanRel(o.clanId, f.owner))) {
        f.warned.add(o.accountId);
        this.ev.notify(o, `Águas do clã [${f.ownerTag}]: as torres da ${FORTS[f.key].name} atiram em quem não é aliado.`, 'bad');
      }
    }
  }
  /** A torre atira em quem chega perto e não é do clã dono, aliado ou de pacto. Sem dono, só em quem atacou a ilha. Na trégua, em ninguém. */
  protected fortThink(s: NpcShip, f: Fort) {
    s.destX = s.destY = null;
    if (s.cooldown > 0) return;
    const fx = towerFx(f.towers[s.slot!]!), range = s.def.range * fx.range;
    let t: PlayerShip | undefined, best = range;
    if (f.shieldT <= 0) for (const o of this.ships.values()) {
      if (o.kind !== 'player' || o.dead || o.safeT > 0) continue;
      const d = dist(s, o);
      if (d > best || (f.owner == null ? !f.siege.has(o.accountId) : isFriendlyRel(this.shared.clanRel(o.clanId, f.owner)))) continue;
      best = d; t = o;
    }
    s.targetId = t?.id ?? null;
    s.cooldown = t ? s.def.cooldown : 0.5; // ninguém perto: olha de novo daqui a pouco
    if (t) this.fire(s, t, s.def.burns ? 'brasa' : 'ferro', s.def.dmg * fx.dmg);
  }
  /** Uma torre caiu. Sem nenhuma de pé, a ilha passa para o clã que mais bateu no cerco. */
  protected towerDown(s: NpcShip, f: Fort, killer: PlayerShip | null) {
    const slot = s.slot!, down = f.towers[slot]!;
    s.dead = true; s.hp = 0;
    f.npcs[slot] = null; f.towers[slot] = null;
    for (const o of this.ships.values()) {
      if (o.targetId !== s.id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = false;
    }
    this.ev.near(s, { type: 'blast', x: s.x, y: s.y, r: 200 });
    this.removeShip(s.id);
    if (f.npcs.some(Boolean)) { this.ev.towerDown?.(f.key, slot, down, killer); return; }
    const byClan = new Map<number, number>(), online = new Map([...this.shared.players.values()].map((p) => [p.accountId, p]));
    for (const [id, d] of f.siege) {
      const p = online.get(id);
      if (!p || p.clanId == null || (f.owner != null && isFriendlyRel(this.shared.clanRel(p.clanId, f.owner)))) continue;
      byClan.set(p.clanId, (byClan.get(p.clanId) ?? 0) + d);
    }
    let winner: number | null = null, best = 0;
    for (const [c, d] of byClan) if (d > best) { best = d; winner = c; }
    if (winner == null) { this.setTowers(f, f.owner == null ? garrison() : starterTowers()); f.siege.clear(); return; } // ninguém de clã derrubou: as torres se reerguem
    const team = [...f.siege.keys()].map((id) => online.get(id)).filter((p): p is PlayerShip => p?.clanId === winner), first = team[0]!;
    this.setFortOwner(f.key, { id: winner, tag: first.clanTag ?? '?', color: first.color }, FORT.shield);
    for (const p of team) {
      if (this.ships.get(p.id) !== p) continue;
      this.ev.notify(p, `Seu clã tomou a ${FORTS[f.key].name}! +${FORT.captureXp} XP.`, 'good');
      this.gainXp(p, FORT.captureXp);
      this.ev.score?.(p, LEAGUE.fort);
      this.bumpAch(p, 'fortes');
      this.ev.progress(p);
    }
    this.ev.fortTaken?.(f.key, winner, team);
  }

  /** Navios piratas de um tipo: cada um nasce longe dos outros e segue a própria rota (em `at`, nos testes, nascem perto). */
  spawnFleet(type: MonsterKey, at?: Vec, size?: number): NpcShip[] {
    const def = MONSTERS[type], [lo, hi] = def.pirate?.fleet ?? [1, 1];
    const n = size ?? Math.floor(rand(lo, hi + 1)), out: NpcShip[] = [];
    for (let i = 0; i < n; i++) {
      const m = this.spawnMonster(type, at ? (i === 0 ? at : this.nearSpot(at, 110)) : this.freeSpot());
      if (def.admiral) m.fleet = m.id; // a escolta entra nesta frota
      out.push(m);
    }
    return out;
  }
  /** Ponto válido perto de `c` (para companheiros de frota); sem nenhum, o próprio centro. */
  protected nearSpot(c: Vec, r: number): Vec {
    for (let i = 0; i < 12; i++) {
      const a = rand(0, Math.PI * 2), d = rand(r * 0.6, r * 1.4), p = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
      if (this.validSpot(p)) return p;
    }
    return { x: c.x + rand(-40, 40), y: c.y + rand(-40, 40) };
  }

  protected admiralAlive() {
    for (const s of this.ships.values()) if (s.kind === 'npc' && s.def.admiral && !s.dead) return true;
    return false;
  }
  /** A cota de piratas afundados chegou: o almirante do mar vem com escolta. */
  spawnAdmiral(): NpcShip | null {
    const key = MONSTER_KEYS.find((k) => MONSTERS[k].admiral && (MONSTERS[k].sea ?? 'principal') === this.map.key);
    if (!key) return null;
    const def = MONSTERS[key], [boss] = this.spawnFleet(key, undefined, 1);
    for (let i = 0; i < ADMIRAL.escort; i++) {
      const e = this.spawnMonster(def.admiral!.escort, this.nearSpot(boss!, 130));
      e.fleet = boss!.fleet; e.temp = true;
    }
    this.pirateSunk = 0;
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `O ${def.name} chegou ${seaName(this.map.key, 'ao')} com sua escolta! Os piratas querem vingança.` });
    return boss!;
  }

  protected bossAlive() {
    for (const s of this.ships.values()) if (s.kind === 'npc' && s.def.boss) return true;
    return false;
  }

  protected spawnBoss() {
    const boss = this.spawnMonster(this.map.raid ? 'rei_motim' : 'leviata');
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `${withArticle(boss.name)} emergiu ${seaName(this.map.key, 'no')}! Siga a ☠ na carta náutica e junte a frota.` });
  }

  /** Navios só brigam com quem atirou neles (ou na frota). */
  protected foeOf(s: NpcShip, o: Ship | undefined): o is PlayerShip {
    return !!o && o.kind === 'player' && !o.dead && o.safeT <= 0 && s.dmgBy.has(o.id);
  }

  protected npcThink(s: NpcShip) {
    if (s.merc) { this.mercThink(s); return; }
    const fort = this.fortOf(s);
    if (fort) { this.fortThink(s, fort); return; }
    if (isBeast(s.def)) { // monstro: parado, não revida
      s.targetId = null; s.destX = s.destY = null; s.vx = s.vy = 0;
      this.calmDown(s);
      return;
    }
    if (!this.map.persistent) { this.arenaThink(s); return; }
    if (s.heldT > 0) this.thinkHeld(s);
    else this.huntThink(s);
  }

  // ---------- frota mercenária ----------
  /** Põe a frota mercenária em volta do capitão. false fora do mar aberto. */
  spawnMercs(p: PlayerShip, clan: { tag: string; color: string }, n: number, seconds: number): boolean {
    if (!this.map.persistent || p.dead || !this.ships.has(p.id)) return false;
    for (const o of [...this.ships.values()]) if (o.kind === 'npc' && o.merc?.owner === p.id) this.removeShip(o.id); // contrato novo troca a frota
    for (let i = 0; i < n; i++) {
      const a = p.angle + Math.PI + (i - (n - 1) / 2) * 0.9;
      const m = this.spawnMonster('mercenario', { x: p.x + Math.cos(a) * MERC.follow, y: p.y + Math.sin(a) * MERC.follow });
      m.temp = true; m.wanderT = Infinity; m.name = 'Mercenário'; // o cliente já mostra a sigla do clã
      m.merc = { owner: p.id, until: this.shared.time + seconds, tag: clan.tag, color: clan.color, slot: i };
    }
    return true;
  }
  /** Segue o capitão e, quando ele ataca, atira no alvo dele (o tiro conta como dele: regras de PvP e de ilha valem). */
  protected mercThink(s: NpcShip) {
    const m = s.merc!, owner = this.ships.get(m.owner);
    if (!owner || owner.kind !== 'player' || owner.dead || this.shared.time >= m.until) {
      if (owner?.kind === 'player' && !owner.dead && m.slot === 0) this.ev.notify(owner, 'O contrato da frota mercenária acabou: os navios foram embora.');
      this.removeShip(s.id);
      return;
    }
    const t = owner.targetId != null ? this.ships.get(owner.targetId) : undefined;
    const valid = owner.attacking && t && !t.dead && !(t.kind === 'npc' && t.merc) && dist(owner, t) < 1200
      && (t.kind === 'npc' ? !this.fortOf(t) || !this.fortWhy(owner, this.fortOf(t)!) : !this.pvpWhy(owner, t));
    if (valid) {
      const d = dist(s, t);
      const reach = t.kind === 'npc' && isBeast(t.def) ? HARPOON.range : s.def.range;
      if (d > reach * 0.85) { s.destX = t.x; s.destY = t.y; } else s.destX = s.destY = null;
      s.targetId = t.id;
      if (d <= HARPOON.range && s.cooldown <= 0 && t.kind === 'npc' && isBeast(t.def)) {
        this.throwHarpoon(s, t, owner.id, s.def.dmg, this.combatOf(s));
        s.cooldown = s.def.cooldown;
      } else if (d <= s.def.range && s.cooldown <= 0 && !(t.kind === 'npc' && isBeast(t.def))) {
        const flight = d / AMMO.ferro.speed;
        this.pending.push({ t: flight, shooterId: owner.id, targetId: t.id, dmg: s.def.dmg, ammo: 'ferro', att: this.combatOf(s) });
        this.ev.near(s, { type: 'shot', from: s.id, to: t.id, x1: s.x, y1: s.y, x2: t.x, y2: t.y, flight, ammo: 'ferro' });
        s.cooldown = s.def.cooldown;
      }
      return;
    }
    s.targetId = null;
    const a = owner.angle + Math.PI + (m.slot - 1) * 0.9, gx = owner.x + Math.cos(a) * MERC.follow, gy = owner.y + Math.sin(a) * MERC.follow;
    if (Math.hypot(gx - s.x, gy - s.y) > 40) { s.destX = gx; s.destY = gy; } else s.destX = s.destY = null;
  }

  /** Preso pelos ganchos: não navega, mas os canhões continuam. */
  protected thinkHeld(s: NpcShip) {
    s.heldT -= DT;
    this.huntThink(s);
    s.destX = s.destY = null;
  }
  /** Navio: navega sem rumo pelo mar todo; atacado, revida até quem atirou sumir de vista. */
  protected huntThink(s: NpcShip) {
    const def = s.def, reach = Math.max(CHASE_MIN, def.aggro * 1.8);
    let target = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!this.foeOf(s, target) || dist(s, target) > reach) {
      if (s.targetId != null) { s.destX = s.destY = null; s.roaming = false; s.wanderT = 0; } // desistiu: volta a vagar
      target = undefined; s.targetId = null;
      let best = reach;
      for (const id of s.dmgBy.keys()) {
        const o = this.ships.get(id);
        if (this.foeOf(s, o) && dist(s, o) <= best) { target = o; best = dist(s, o); }
      }
      if (target) s.targetId = target.id;
    }
    if (!target) { this.calmDown(s); this.roam(s); return; }
    s.calmT = 0; s.roaming = false; s.wanderT = 0;
    const d = dist(s, target);
    if (d > def.range * 0.8) { s.destX = target.x; s.destY = target.y; } else s.destX = s.destY = null;
    if (d < def.range && s.cooldown <= 0) {
      this.fire(s, target, def.burns ? 'brasa' : 'ferro', def.dmg);
      s.cooldown = def.cooldown;
    }
  }
  /** Sem levar tiro por um tempo, esquece quem atacou e recupera o casco (fora das expedições). */
  protected calmDown(s: NpcShip) {
    if (s.def.admiral && !this.map.raid) return; // almirante ferido continua ferido e lembra quem o atacou: dá para vencê-lo em mais de uma investida
    if (!this.map.persistent || (s.hp >= s.maxHp && !s.dmgBy.size)) return;
    if ((s.calmT += DT) < CALM) return;
    s.dmgBy.clear();
    s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.05 * DT);
  }
  /** Sem rumo: cruza o mar de ponto em ponto, cada navio na sua rota. Só a escolta acompanha o almirante, em cunha. */
  protected roam(s: NpcShip) {
    if ((s.wanderT -= DT) > 0 && !(s.roaming && s.destX == null)) return;
    const lead = this.leaderOf(s);
    if (lead !== s) {
      const slot = s.id - lead.id, side = slot % 2 ? 1 : -1, back = 60 + 45 * Math.abs(slot), a = lead.angle;
      const g = { x: lead.x - Math.cos(a) * back - Math.sin(a) * side * 85, y: lead.y - Math.sin(a) * back + Math.cos(a) * side * 85 };
      if (dist(s, g) > 45) { s.destX = g.x; s.destY = g.y; } else s.destX = s.destY = null;
      s.wanderT = 0.5;
      return;
    }
    if (s.roaming) { s.roaming = false; s.wanderT = rand(1, 3); return; } // chegou: uma pausa e outro rumo
    const p = this.course(s);
    if (!p) { s.wanderT = 2; return; }
    s.destX = p.x; s.destY = p.y; s.roaming = true;
    s.wanderT = dist(s, p) / Math.max(20, s.speed) * 1.6 + 5; // preso em algum canto: troca de rumo
  }
  protected leaderOf(s: NpcShip): NpcShip {
    if (s.fleet == null) return s;
    let lead = s;
    for (const o of this.ships.values()) if (o.kind === 'npc' && !o.dead && o.fleet === s.fleet && o.id < lead.id) lead = o;
    return lead;
  }

  /** Navios das expedições: vagam e só revidam; miram quem mais os feriu. */
  protected arenaThink(s: NpcShip) {
    let target: PlayerShip | undefined, threat = -1;
    for (const id of s.dmgBy.keys()) {
      const o = this.ships.get(id);
      if (!this.foeOf(s, o)) continue;
      const t = s.dmgBy.get(id)!;
      if (t > threat) { threat = t; target = o; }
    }
    s.targetId = target?.id ?? null;
    if (!target) { this.roam(s); return; }
    s.roaming = false; s.wanderT = 0;
    const d = dist(s, target);
    if (d > s.def.range * 0.8) { s.destX = target.x; s.destY = target.y; } else s.destX = s.destY = null;
    if (d < s.def.range && s.cooldown <= 0) {
      this.fire(s, target, s.def.burns ? 'brasa' : 'ferro', s.def.dmg * BONUS_RULES.dmgMul);
      s.cooldown = s.def.cooldown;
    }
  }
}
