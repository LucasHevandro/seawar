// Fortes, frotas piratas, almirantes, chefões, mercenários e como cada um decide o que fazer.
import {
  withArticle,
  ADMIRAL, AMMO, BONUS_RULES, FORT, FORTS, HARPOON, LEAGUE, MERC, MONSTERS, MONSTER_KEYS, PVP, ZONES, isBeast, isFriendlyRel, seaName, towerFx,
  type FortKey, type MonsterDef, type MonsterKey, type TowerKey,
} from '@seawar/shared';
import { DT, CALM, CHASE_MIN, dist, rand, type Vec, type PlayerShip, type NpcShip, type Ship, type Fort } from './comum.ts';
import { Movimento } from './movimento.ts';

export abstract class Inimigos extends Movimento {

  /** Põe o forte no lugar dele (sem dono). */
  spawnFort(key: FortKey): Fort {
    const def = FORTS[key], npc = this.spawnMonster(def.monster, def.at);
    npc.angle = Math.PI / 2; npc.wanderT = Infinity; npc.fortKey = key; npc.name = def.name;
    const f: Fort = { key, npc, owner: null, ownerTag: null, ownerColor: null, shieldT: 0, quietT: 0, tower: null, towerLvl: 1 };
    this.forts.set(key, f);
    return f;
  }
  /** Muda o dono (ao ligar o servidor, ou quando o clã some). shieldT: segundos de trégua. */
  setFortOwner(key: FortKey, clan: { id: number; tag: string; color: string } | null, shieldT = 0, tower: TowerKey | null = null, lvl = 1) {
    const f = this.forts.get(key);
    if (!f) return;
    f.owner = clan?.id ?? null; f.ownerTag = clan?.tag ?? null; f.ownerColor = clan?.color ?? null;
    f.shieldT = Math.max(0, shieldT);
    this.setFortTower(key, clan ? tower : null, lvl);
  }
  /** Torre do forte: muda o casco na hora (mantendo a fração de vida). */
  setFortTower(key: FortKey, tower: TowerKey | null, lvl = 1) {
    const f = this.forts.get(key);
    if (!f) return;
    f.tower = tower; f.towerLvl = tower ? lvl : 1;
    const n = f.npc, frac = n.maxHp > 0 ? n.hp / n.maxHp : 1;
    n.maxHp = Math.round(n.def.hp * (1 + towerFx(tower, f.towerLvl).hp));
    n.hp = Math.max(1, Math.round(n.maxHp * frac));
  }
  /** O clã do capitão é dono de algum forte neste mar? (benefícios de brilho e munição) */
  holdsFortHere(s: PlayerShip) { return s.clanId != null && [...this.forts.values()].some((f) => f.owner === s.clanId); }
  protected fortOf(s: Ship): Fort | undefined {
    return s.kind === 'npc' && s.fortKey ? this.forts.get(s.fortKey) : undefined;
  }
  /** null se o capitão pode atacar o forte; senão, o motivo. */
  fortWhy(att: PlayerShip, f: Fort): string | null {
    const name = FORTS[f.key].name;
    if (att.clanId == null) return 'Só capitães de clã atacam fortes.';
    if (att.level < PVP.minLevel) return `Fortes só a partir do nível ${PVP.minLevel}.`;
    const rel = f.owner != null ? this.shared.clanRel(att.clanId, f.owner) : null;
    if (rel === 'mesmo') return `O ${name} é do seu clã.`;
    if (rel === 'alianca') return `O ${name} é de um clã aliado.`;
    if (rel === 'pacto') return `O ${name} é de um clã com quem vocês têm pacto de não agressão.`;
    if (f.shieldT > 0) return `O ${name} está em trégua por mais ${Math.ceil(f.shieldT / 60)} min.`;
    return null;
  }
  /** O forte atira em quem o atacou e, se tiver dono, nos clãs em guerra com ele. */
  protected fortThink(s: NpcShip, f: Fort) {
    if (f.shieldT > 0) f.shieldT = Math.max(0, f.shieldT - DT);
    f.quietT += DT;
    const tw = towerFx(f.tower, f.towerLvl);
    if (f.quietT > FORT.regenDelay && s.hp < s.maxHp) {
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * FORT.regen * (1 + tw.regen) * DT);
      if (s.hp >= s.maxHp) s.dmgBy.clear();
    }
    s.destX = s.destY = null;
    const range = s.def.range * (1 + tw.range);
    const hostile = (o: Ship | undefined): o is PlayerShip => {
      if (!o || o.kind !== 'player' || o.dead || this.inPort(o) || dist(s, o) > range) return false;
      const rel = f.owner != null ? this.shared.clanRel(o.clanId, f.owner) : null;
      if (isFriendlyRel(rel)) return false;
      return s.dmgBy.has(o.id) || rel === 'guerra';
    };
    let t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!hostile(t)) {
      t = undefined; let best = Infinity;
      for (const o of this.ships.values()) if (hostile(o) && dist(s, o) < best) { best = dist(s, o); t = o; }
    }
    s.targetId = t?.id ?? null;
    if (t && s.cooldown <= 0) { this.fire(s, t, s.def.burns ? 'brasa' : 'ferro', s.def.dmg * (1 + tw.dmg)); s.cooldown = s.def.cooldown; }
  }
  /** Casco do forte chegou a zero: passa para o clã que mais bateu (sem contar o dono e aliados). */
  protected captureFort(s: NpcShip, f: Fort) {
    const byClan = new Map<number, number>(), helpers = new Map<number, PlayerShip[]>();
    for (const [id, d] of s.dmgBy) {
      const p = this.shared.players.get(id);
      if (!p || p.clanId == null) continue;
      const rel = f.owner != null ? this.shared.clanRel(p.clanId, f.owner) : null;
      if (isFriendlyRel(rel)) continue;
      byClan.set(p.clanId, (byClan.get(p.clanId) ?? 0) + d);
      helpers.set(p.clanId, [...(helpers.get(p.clanId) ?? []), p]);
    }
    let winner: number | null = null, best = 0;
    for (const [c, d] of byClan) if (d > best) { best = d; winner = c; }
    s.hp = s.maxHp; s.dmgBy.clear(); s.targetId = null; s.burnT = s.slowT = s.poisonT = s.freezeT = 0; s.cooldown = 3;
    for (const o of this.ships.values()) {
      if (o.targetId !== s.id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = o.chase = false;
    }
    this.ev.near(s, { type: 'blast', x: s.x, y: s.y, r: 200 });
    if (winner == null) return; // ninguém de clã derrubou: o forte só se reergue
    const team = helpers.get(winner)!;
    const first = team[0]!;
    this.setFortOwner(f.key, { id: winner, tag: first.clanTag ?? '?', color: first.color }, FORT.shield);
    f.quietT = 0;
    for (const p of team) {
      if (this.ships.get(p.id) !== p) continue;
      this.ev.notify(p, `Seu clã tomou o ${FORTS[f.key].name}! +${FORT.captureXp} XP.`, 'good');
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
      const m = this.spawnMonster(type, at ? (i === 0 ? at : this.nearSpot(at, def, 110)) : this.freeSpot(def));
      if (def.admiral) m.fleet = m.id; // a escolta entra nesta frota
      out.push(m);
    }
    return out;
  }
  /** Ponto válido perto de `c` (para companheiros de frota); sem nenhum, o próprio centro. */
  protected nearSpot(c: Vec, def: MonsterDef, r: number): Vec {
    for (let i = 0; i < 12; i++) {
      const a = rand(0, Math.PI * 2), d = rand(r * 0.6, r * 1.4), p = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
      if (this.validSpot(p, def)) return p;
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
      const e = this.spawnMonster(def.admiral!.escort, this.nearSpot(boss!, MONSTERS[def.admiral!.escort], 130));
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
    const where = this.map.key === 'principal' ? `no ${ZONES[boss.def.zone].name}` : seaName(this.map.key, 'no');
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `${withArticle(boss.name)} emergiu ${where}! Siga a ☠ na carta náutica e junte a frota.` });
  }

  /** Navios só brigam com quem atirou neles (ou na frota) e está fora do porto. */
  protected foeOf(s: NpcShip, o: Ship | undefined): o is PlayerShip {
    return !!o && o.kind === 'player' && !o.dead && !this.inPort(o) && s.dmgBy.has(o.id);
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
    if (!this.map.persistent || this.inPort(p) || p.dead || !this.ships.has(p.id)) return false;
    for (const o of [...this.ships.values()]) if (o.kind === 'npc' && o.merc?.owner === p.id) this.removeShip(o.id); // contrato novo troca a frota
    for (let i = 0; i < n; i++) {
      const a = p.angle + Math.PI + (i - (n - 1) / 2) * 0.9;
      const m = this.spawnMonster('mercenario', { x: p.x + Math.cos(a) * MERC.follow, y: p.y + Math.sin(a) * MERC.follow });
      m.temp = true; m.wanderT = Infinity; m.name = 'Mercenário'; // o cliente já mostra a sigla do clã
      m.merc = { owner: p.id, until: this.shared.time + seconds, tag: clan.tag, color: clan.color, slot: i };
    }
    return true;
  }
  /** Segue o capitão e, quando ele ataca, atira no alvo dele (o tiro conta como dele: regras de PvP e de forte valem). */
  protected mercThink(s: NpcShip) {
    const m = s.merc!, owner = this.ships.get(m.owner);
    if (!owner || owner.kind !== 'player' || owner.dead || this.shared.time >= m.until) {
      if (owner?.kind === 'player' && !owner.dead && m.slot === 0) this.ev.notify(owner, 'O contrato da frota mercenária acabou: os navios foram embora.');
      this.removeShip(s.id);
      return;
    }
    const t = owner.targetId != null ? this.ships.get(owner.targetId) : undefined;
    const valid = owner.attacking && t && !t.dead && !(t.kind === 'npc' && t.merc) && !this.inPort(t) && dist(owner, t) < 1200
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

  /** Navios das expedições: vagam e só revidam; miram quem mais os feriu (a postura de cerco atrai). */
  protected arenaThink(s: NpcShip) {
    let target: PlayerShip | undefined, threat = -1;
    for (const id of s.dmgBy.keys()) {
      const o = this.ships.get(id);
      if (!this.foeOf(s, o)) continue;
      const t = s.dmgBy.get(id)! * (o.siegeT > 0 ? BONUS_RULES.siegeThreat : 1);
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
