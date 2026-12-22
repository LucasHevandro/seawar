// Ordens de ataque, abordagem, tiros, dano e naufrágio.
import {
  ADMIRAL, AMMO, BOARD, HARPOON, PASSIVE, RAID, REP, REPAIR, SHIELD, SMOKE, WEAPON_FX, absorb, boardChance, boardCrew, boardDefense, boardPower,
  elementMul, factionHunting, hitChance, isAmmoKey, isBeast, monsterCombat, playerCombat, repTier, bigCrit, rollSalvo, respawnWait, splitReward, type AmmoDef, type AmmoKey,
  type CombatStats,
} from '@seawar/shared';
import { DT, SPECIAL_AMMO_NAME, dist, type Vec, type PlayerShip, type NpcShip, type Ship, type HitSource, type PendingHit } from './comum.ts';
import { Grupo } from './grupo.ts';

export abstract class Combate extends Grupo {
  /** Escolher um alvo só marca: os disparos começam com commandAttack. Trocar de alvo cessa o fogo. */
  commandTarget(s: PlayerShip, id: number | null) {
    if (s.dead) return;
    const t = id == null ? undefined : this.ships.get(id), next = t && t.id !== s.id && !t.dead ? t.id : null;
    if (next === s.targetId) return; // clicar de novo no mesmo alvo não interrompe o ataque
    if (s.chase) s.destX = s.destY = null; // ia atrás do alvo antigo
    s.targetId = next;
    s.chase = s.attacking = false;
  }
  commandAttack(s: PlayerShip, on: boolean) {
    if (s.dead) return;
    if (!on) { s.attacking = false; s.chase = false; return; }
    if (s.targetId == null) { this.ev.notify(s, 'Escolha um alvo antes de atacar.', 'bad'); return; }
    const t = this.ships.get(s.targetId);
    const fort = t ? this.fortOf(t) : undefined;
    const why = t?.kind === 'player' ? this.pvpWhy(s, t) : fort ? this.fortWhy(s, fort) : null;
    if (why) { this.ev.notify(s, why, 'bad'); return; }
    s.attacking = s.chase = true;
    this.stopRepair(s);
  }
  /** Lança os ganchos no navio pirata alvo (pouco casco e colado nele). A luta no convés dura BOARD.time. */
  commandBoard(s: PlayerShip) {
    if (s.dead || s.boarding) return;
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    const no = (why: string) => { this.ev.notify(s, why, 'bad'); };
    if (!t || t.dead || t.kind !== 'npc' || !t.def.pirate) return no('Escolha um navio pirata para abordar.');
    if (t.def.admiral) return no('Almirantes não se rendem: afunde a nau capitânia a canhão.');
    if (this.inPort(s)) return no('Não há abordagem dentro do porto.');
    if (s.boardCd > 0) return no(`Sua tripulação ainda se recupera: ${Math.ceil(s.boardCd)}s.`);
    if (t.hp > t.maxHp * BOARD.hpFrac) return no(`O ${t.name} ainda está forte: baixe o casco dele para menos de ${Math.round(BOARD.hpFrac * 100)}%.`);
    const d = dist(s, t);
    if (d > BOARD.approach) return no('Longe demais para abordar: chegue mais perto do navio.');
    if (d > BOARD.range) { // encosta sozinho e lança os ganchos ao chegar
      if (s.boardGoal !== t.id) this.ev.notify(s, `Encostando no ${t.name} para a abordagem...`);
      s.boardGoal = t.id; s.attacking = s.chase = false;
      return;
    }
    s.boardGoal = null;
    s.boarding = { id: t.id, t: BOARD.time };
    s.attacking = s.chase = false; s.destX = s.destY = null;
    s.combatT = REPAIR.combatLock;
    this.stopRepair(s);
    this.ev.notify(s, `Ganchos lançados! Luta no convés do ${t.name} (${Math.round(this.boardOdds(s, t) * 100)}% de chance)...`);
  }

  /** Chance de tomar o navio: diferença de nível + habilidade Abordador. */
  protected boardOdds(s: PlayerShip, t: NpcShip) { return boardChance(this.boardPowerOf(s), boardDefense(t.def.power), s.bonus.board); }
  /** Valor de abordagem agora: posto + marujos que cabem no navio + sabres. */
  boardPowerOf(s: PlayerShip) { const c = boardCrew(s.stock.marujo, s.stock.sabre, s.def.crew); return boardPower(s.rank, c.crew, c.sabres); }
  /** Marujos (e sabres junto) que caem na luta. */
  protected boardLoss(s: PlayerShip, frac: number) {
    const c = boardCrew(s.stock.marujo, s.stock.sabre, s.def.crew);
    const men = Math.ceil(c.crew * frac), blades = Math.ceil(c.sabres * frac);
    s.stock.marujo -= men; s.stock.sabre -= blades;
    this.ev.progress(s);
    return men ? ` Caíram ${men} marujo${men === 1 ? '' : 's'}${blades ? ` e ${blades} sabre${blades === 1 ? '' : 's'}` : ''}.` : '';
  }

  /** Abordagem em andamento: segura os dois navios; no fim, toma o navio ou a tripulação é repelida. */
  protected tickBoarding(s: PlayerShip) {
    const b = s.boarding!, t = this.ships.get(b.id);
    if (!t || t.dead || t.kind !== 'npc' || dist(s, t) > BOARD.range * 1.4) {
      s.boarding = null; s.boardCd = 5;
      this.ev.notify(s, 'A abordagem falhou: o navio escapou dos ganchos.', 'bad');
      return;
    }
    s.destX = s.destY = null; s.combatT = REPAIR.combatLock;
    t.heldT = 0.3;
    b.t -= DT;
    if (b.t > 0) return;
    s.boarding = null; s.boardCd = BOARD.cooldown;
    if (this.rng() < this.boardOdds(s, t)) {
      this.ev.notify(s, `Você tomou o ${t.name}! O porão dele é seu.${this.boardLoss(s, BOARD.winLoss)}`, 'good');
      this.sink(t, s.id, true);
    } else {
      const lost = Math.round(s.maxHp * BOARD.failDmg);
      s.hp = Math.max(1, s.hp - lost);
      this.ev.near(s, { type: 'hit', id: s.id, dmg: lost, ammo: 'ferro' });
      this.ev.notify(s, `Sua tripulação foi repelida do ${t.name} (-${lost} de casco).${this.boardLoss(s, BOARD.failLoss)}`, 'bad');
    }
  }

  commandAmmo(s: PlayerShip, ammo: AmmoKey) {
    if (s.dead) return;
    if (ammo !== 'ferro' && s.stock[ammo] <= 0) {
      this.ev.notify(s, `Sem ${SPECIAL_AMMO_NAME[ammo]}. Compre na loja do porto.`, 'bad');
      return;
    }
    s.ammo = ammo;
  }

  /** Canhões Estandarte: cada salva de elite enche a carga; cheia, ergue o Grito de Guerra para o capitão e o grupo por perto. */
  protected chargeRally(s: PlayerShip) {
    const fx = WEAPON_FX.estandarte;
    s.rally = Math.min(1, s.rally + fx.perSalvo);
    if (s.rally < 1 - 1e-9) return;
    s.rally = 0;
    const crew = s.partyId == null ? [s] : this.partyOf(s).filter((p) => !p.dead && this.ships.get(p.id) === p && dist(p, s) <= fx.range);
    for (const p of crew) {
      p.rallyT = fx.time;
      this.ev.notify(p, p === s ? 'Grito de Guerra! Mais dano e acerto para você e o grupo.' : `${s.name} ergueu o Grito de Guerra: mais dano e acerto!`, 'good');
    }
  }

  /** Caça ao monstro: chega ao alcance e arpoa, com recarga própria; gasta 1 do estoque por tiro. */
  protected harpoonAt(s: PlayerShip, t: NpcShip) {
    const d = dist(s, t);
    if (s.chase) {
      if (d > HARPOON.range * 0.85) { s.destX = t.x; s.destY = t.y; }
      else s.destX = s.destY = null;
    }
    if (s.harpoonCd > 0 || d > HARPOON.range || this.inPort(s)) return;
    if (s.stock.arpao <= 0) {
      s.attacking = s.chase = false; s.destX = s.destY = null;
      this.ev.notify(s, `Sem arpões no porão: só eles ferem monstros. O porto completa até ${HARPOON.reserve} de graça.`, 'bad');
      return;
    }
    s.stock.arpao--;
    let dmg = HARPOON.dmg * s.dmgMul * (1 + s.bonus.harpoon);
    // a ponta leva a munição escolhida: presa e elementais gastam 1 bala por arpão
    const a = AMMO[s.ammo];
    if (s.ammo !== 'ferro' && (a.beast || (a.element && t.def.element)) && s.stock[s.ammo] > 0) {
      s.stock[s.ammo]--;
      dmg *= (a.beast ?? 1) * (t.def.element ? elementMul(a.element, t.def.element) : 1);
    }
    if (t.def.element && repTier(s.rep[factionHunting(t.def.element)] ?? 0) >= REP.dmgTier) dmg *= 1 + REP.dmg; // facção Honrada: as presas dela sofrem mais
    s.harpoonCd = HARPOON.cooldown * (1 - s.bonus.cooldown);
    s.combatT = REPAIR.combatLock;
    this.throwHarpoon(s, t, s.id, dmg, this.combatOf(s));
    this.ev.progress(s);
  }
  protected throwHarpoon(from: Ship, t: NpcShip, shooterId: number, dmg: number, att: CombatStats) {
    const flight = dist(from, t) / HARPOON.speed;
    this.pending.push({ t: flight, shooterId, targetId: t.id, dmg, ammo: 'arpao', att });
    this.ev.near(from, { type: 'harpoon', from: from.id, to: t.id, x1: from.x, y1: from.y, x2: t.x, y2: t.y, flight });
  }

  protected fire(shooter: Ship, target: Ship, ammo: AmmoKey, dmgOverride?: number, def: AmmoDef = AMMO[ammo], splash?: number, accBonus = 0) {
    const d = dist(shooter, target), flight = d / def.speed;
    const at = splash ? { x: target.x, y: target.y } : undefined; // morteiro mira o ponto, não o navio
    this.pending.push({ t: flight, shooterId: shooter.id, targetId: target.id, dmg: dmgOverride ?? def.dmg, ammo, at, splash, att: accBonus ? { ...this.combatOf(shooter), acc: this.combatOf(shooter).acc + accBonus } : this.combatOf(shooter) });
    this.ev.near(shooter, { type: 'shot', from: shooter.id, to: target.id, x1: shooter.x, y1: shooter.y, x2: target.x, y2: target.y, flight, ammo,
      ...(splash ? { splash } : {}) });
  }

  /** Bala de morteiro caiu: atinge quem estiver na área (menos quem atirou); dano cai até a metade na borda. */
  protected splash(h: PendingHit) {
    const at = h.at!, r = h.splash!;
    this.ev.near(at, { type: 'blast', x: at.x, y: at.y, r });
    for (const o of [...this.ships.values()]) {
      if (o.id === h.shooterId || o.dead) continue;
      const d = dist(o, at);
      if (d > r) continue;
      this.hitWith(o, h, h.dmg * (1 - 0.5 * d / r), at);
    }
  }

  /** Atributos de combate do navio agora (arma, melhorias e modelo). */
  combatOf(s: Ship): CombatStats {
    if (s.kind !== 'player') return monsterCombat(s.def);
    const c = playerCombat(s.def, s.upgrades, s.weapon, s.bonus);
    if (s.smokeT > 0) c.dodge += SMOKE.dodge;
    if (s.siegeT > 0) c.dr = Math.min(0.75, c.dr + WEAPON_FX.cerco.dr);
    if (s.rallyT > 0) c.acc += WEAPON_FX.estandarte.acc;
    return c;
  }

  /** Bala ou salva chegou: rola acerto e crítico contra a esquiva do alvo. */
  protected hitWith(target: Ship, h: PendingHit, total: number, from?: Vec) {
    if (target.dead || this.inPort(target)) return;
    if (!h.att) { this.damage(target, total, h.shooterId, h.ammo, from); return; }
    const dodge = this.combatOf(target).dodge, r = rollSalvo(total, h.att, dodge, this.rng);
    if (r.hits === 0) {
      this.provoke(target, h.shooterId); // errou, mas foi um ataque
      if (target.kind === 'player' && !this.pvpBlocked(target, h.shooterId, from)) target.combatT = REPAIR.combatLock;
      // a parte da falha que vem da esquiva do alvo aparece como "Esquivou"
      // (a salva toda erra só se cada canhão errar)
      const guns = Math.max(1, h.att.guns), missNo = (1 - hitChance(h.att.acc, 0)) ** guns, missDodge = (1 - hitChance(h.att.acc, dodge)) ** guns;
      const dodged = dodge > 0 && missDodge > 0 && this.rng() < (missDodge - missNo) / missDodge;
      this.ev.near(target, { type: 'hit', id: target.id, dmg: 0, ammo: h.ammo, miss: 1, ...(dodged ? { dg: 1 as const } : {}) });
      return;
    }
    this.damage(target, r.dmg, h.shooterId, h.ammo, from, bigCrit(r));
  }

  protected pvpBlocked(target: PlayerShip, shooterId: number | null, from?: Vec) {
    if (shooterId == null) return false;
    const att = this.ships.get(shooterId);
    return att?.kind === 'player' && !!this.pvpWhy(att, target);
  }

  protected damage(target: Ship, amount: number, shooterId: number | null, ammo: HitSource | null, from?: Vec, crit = false) {
    if (target.dead || this.inPort(target)) return;
    if (target.kind === 'npc' && target.merc) return; // mercenários não afundam: vão embora quando o contrato acaba
    if (target.kind === 'player' && this.pvpBlocked(target, shooterId, from)) return; // regra de PvP vale até para tiros já no ar
    if (target.kind === 'npc' && isBeast(target.def) && ammo && ammo !== 'arpao') return; // couro de monstro: só o arpão entra
    const fort = this.fortOf(target);
    if (fort) {
      const att = shooterId != null ? this.ships.get(shooterId) : undefined;
      if (att?.kind !== 'player' || this.fortWhy(att, fort)) return; // só capitão de clã, fora da trégua, fere o forte
      fort.quietT = 0;
    }
    if (target.kind === 'player' && target.shieldT > 0) amount *= SHIELD.pass;
    if (ammo && target.kind === 'player' && target.passives.has('placa') && target.stock.placa > 0) { // placa segura parte de cada golpe
      amount *= 1 - PASSIVE.placa.cut;
      if (--target.stock.placa === 0) this.ev.notify(target, 'Acabaram as placas de blindagem.', 'bad');
      this.ev.progress(target);
    }
    // redução de dano; nos capitães a Couraça segura parte do resto
    let warded = 0;
    if (target.kind === 'player') {
      const a = absorb(amount, this.combatOf(target).dr, target.ward);
      warded = a.ward; target.ward -= a.ward; amount = a.hp;
    } else amount *= 1 - this.combatOf(target).dr;
    target.hp -= amount;
    if (target.kind === 'npc' && shooterId != null && this.ships.get(shooterId)?.kind === 'player') {
      target.dmgBy.set(shooterId, (target.dmgBy.get(shooterId) ?? 0) + Math.min(amount, target.hp + amount));
      this.provoke(target, shooterId);
    }
    if (target.kind === 'player') {
      target.combatT = REPAIR.combatLock;
      this.stopRepair(target, 'Reparo interrompido: seu navio foi atingido.');
    }
    if (ammo) {
      const a = isAmmoKey(ammo) ? AMMO[ammo] : null;
      if (a?.slow) target.slowT = a.slow;
      if (a?.burn) { target.burnT = a.burn; target.burnBy = shooterId; }
      const shooter = shooterId != null ? this.ships.get(shooterId) : undefined;
      if (a?.poison) {
        target.poisonT = a.poison; target.poisonBy = shooterId;
        target.poisonDps = (a.poisonDps ?? 0) * (shooter?.kind === 'player' ? shooter.dmgMul : 1);
      }
      if (a?.drain && shooter && !shooter.dead && !fort) shooter.hp = Math.min(shooter.maxHp, shooter.hp + (amount + warded) * a.drain);
      this.ev.near(target, { type: 'hit', id: target.id, dmg: Math.round(amount + warded), ammo, ...(crit ? { crit: 1 as const } : {}), ...(warded >= 1 ? { wd: Math.round(warded) } : {}) });
    }
    if (target.hp <= 0) this.sink(target, shooterId);
  }

  /** Um capitão atacou este NPC: ele passa a revidar (e, com almirante, a escolta também). */
  protected provoke(target: Ship, shooterId: number | null) {
    if (target.kind !== 'npc' || shooterId == null || this.ships.get(shooterId)?.kind !== 'player') return;
    target.calmT = 0;
    if (!target.def.pirate || target.merc) return;
    if (!target.dmgBy.has(shooterId)) target.dmgBy.set(shooterId, 0);
    if (target.fleet != null) this.alertFleet(target, shooterId);
  }
  /** Atacaram um navio da frota: os companheiros perto vêm defender. */
  protected alertFleet(hurt: NpcShip, shooterId: number) {
    for (const o of this.ships.values()) {
      if (o.kind !== 'npc' || o === hurt || o.dead || o.fleet !== hurt.fleet || o.targetId != null || dist(o, hurt) > 1200) continue;
      if (!o.dmgBy.has(shooterId)) o.dmgBy.set(shooterId, 0);
      o.targetId = shooterId;
    }
  }

  protected sink(s: Ship, killerId: number | null, boarded = false) {
    const fort = this.fortOf(s);
    if (fort && s.kind === 'npc') { this.captureFort(s, fort); return; }
    s.dead = true; s.hp = 0; s.targetId = null; s.destX = s.destY = null;
    const killer = killerId != null ? this.ships.get(killerId) : undefined;
    if (killer?.kind === 'player') killer.kills++;
    if (s.kind === 'npc') {
      this.rewardMonster(s, killer?.kind === 'player' ? killer : undefined, boarded);
      if (s.def.pirate && !s.def.admiral && this.map.persistent && ++this.pirateSunk >= (this.map.raid ? RAID.quota : ADMIRAL.quota) && !this.admiralAlive()) this.spawnAdmiral();
    }
    else if (killer?.kind === 'player') this.rewardPvp(killer, s);
    if (s.kind === 'player') { s.deaths++; s.attacking = s.chase = s.repairing = false; s.shieldT = s.smokeT = s.siegeT = s.rallyT = s.rally = 0; this.ev.progress(s); }
    s.poisonT = s.burnT = s.freezeT = 0;
    for (const o of this.ships.values()) {
      if (o.targetId !== s.id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = o.chase = false;
    }
    this.ev.near(s, { type: 'sunk', id: s.id, by: killer?.name });
    s.respawnT = s.kind === 'npc' ? (splitReward(s.def) || s.temp || !this.map.persistent ? 3 : respawnWait(s.def, Math.random())) : 5;
  }
}
