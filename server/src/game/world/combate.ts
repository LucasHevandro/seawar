// Ordens de ataque, abordagem, tiros, dano e naufrágio.
import {
  admiralQuota, AMMO, BOARD, BURN, HARPOON, HARPOONS, type HarpoonKey, PASSIVE, REP, REPAIR, SHIELD, SMOKE, absorb, dmgMul, plainSalvo, boardChance, boardFrac, crewAboard, boardDefense, boardPower,
  elementMul, extraReach, factionHunting, masteryEdge, hitChance, isAmmoKey, isBeast, monsterCombat, playerCombat, repTier, bigCrit, rollSalvo, respawnWait, splitReward, type AmmoKey,
  type CombatStats,
} from '@seawar/shared';
import { DT, STOCK_NAME, NO_IRON, AMMO_NAME, dist, type Vec, type PlayerShip, type NpcShip, type Ship, type HitSource, type PendingHit } from './comum.ts';
import { Grupo } from './grupo.ts';

export abstract class Combate extends Grupo {
  /** Escolher um alvo só marca: os disparos começam com commandAttack. Trocar de alvo cessa o fogo. */
  commandTarget(s: PlayerShip, id: number | null) {
    if (s.dead) return;
    const t = id == null ? undefined : this.ships.get(id), next = t && t.id !== s.id && !t.dead ? t.id : null;
    if (next === s.targetId) return; // clicar de novo no mesmo alvo não interrompe o ataque
    s.targetId = next;
    s.attacking = false;
  }
  commandAttack(s: PlayerShip, on: boolean) {
    if (s.dead) return;
    if (!on) { s.attacking = false; return; }
    if (s.targetId == null) { this.ev.notify(s, 'Escolha um alvo antes de atacar.', 'bad'); return; }
    const t = this.ships.get(s.targetId);
    if (!t || t.dead || dist(s, t) > this.reach(s, t)) return; // fora do alcance a ordem não faz nada: chegar perto é com o capitão
    const fort = this.fortOf(t);
    const why = t.kind === 'player' ? this.pvpWhy(s, t) : fort ? this.fortWhy(s, fort) : null;
    if (why) { this.ev.notify(s, why, 'bad'); return; }
    s.attacking = true; s.safeT = 0; // quem ataca abre mão da proteção
    this.stopRepair(s);
    this.tutorStep(s, 'atacar');
  }
  /** Alcance contra este alvo: o do arpão nos monstros, o da munição no resto. */
  protected reach(s: PlayerShip, t: Ship) { return t.kind === 'npc' && isBeast(t.def) ? HARPOONS[s.harpoon].range : AMMO[s.ammo].range + extraReach(s.bat, s.bonus); }
  /** Lança os ganchos no alvo: pirata, almirante ou outro capitão, com pouco casco e colado nele. A luta no convés dura BOARD.time. */
  commandBoard(s: PlayerShip) {
    if (s.dead || s.boarding) return;
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    const no = (why: string) => { this.ev.notify(s, why, 'bad'); };
    if (!t || t.dead || (t.kind === 'npc' && !t.def.pirate)) return no('Escolha um navio pirata ou outro capitão para abordar.');
    const why = t.kind === 'player' ? this.pvpWhy(s, t) : null;
    if (why) return no(why);
    if (t.kind === 'player' && t.boardSafe > 0) return no(`A tripulação de ${t.name} acabou de repelir uma abordagem: espere ${Math.ceil(t.boardSafe)}s.`);
    const frac = boardFrac(t.kind === 'player' ? 'capitao' : t.def.admiral ? 'almirante' : 'pirata');
    if (s.boardCd > 0) return no(`Sua tripulação ainda se recupera: ${Math.ceil(s.boardCd)}s.`);
    if (t.hp > t.maxHp * frac) return no(`O navio ainda está forte: baixe o casco dele para menos de ${Math.round(frac * 100)}%.`);
    if (dist(s, t) > BOARD.range) return no('Longe demais para abordar: encoste no navio.');
    s.safeT = 0;
    s.boarding = { id: t.id, t: BOARD.time };
    s.attacking = false; s.destX = s.destY = null;
    s.combatT = REPAIR.combatLock;
    this.stopRepair(s);
    this.ev.notify(s, `Ganchos lançados! Luta no convés de ${t.name} (${Math.round(this.boardOdds(s, t) * 100)}% de chance)...`);
    if (t.kind === 'player') { t.combatT = REPAIR.combatLock; this.stopRepair(t, 'Reparo interrompido: seu navio está sendo abordado.'); this.ev.notify(t, `${s.name} lançou ganchos no seu navio! Seus marujos defendem o convés.`, 'bad'); }
  }

  /** Chance de tomar o navio: valor de abordagem contra a defesa do pirata ou o valor de abordagem do outro capitão. */
  boardOdds(s: PlayerShip, t: Ship) {
    if (t.kind === 'player') return boardChance(this.boardPowerOf(s), this.boardPowerOf(t), s.bonus.board - t.bonus.board);
    return boardChance(this.boardPowerOf(s), boardDefense(t.def.power) * (t.def.admiral ? BOARD.admiral.def : 1), s.bonus.board);
  }
  /** Piratas a bordo: os que o capitão escolheu na Taverna. */
  crewOf(s: PlayerShip) { return crewAboard(s.gear.crew?.[s.model], s.stock, s.def.crew); }
  /** Valor de abordagem agora: força do nível + marujos a bordo + sabres. */
  boardPowerOf(s: PlayerShip) { const c = this.crewOf(s); return boardPower(s.rank, c.crew, c.sabres); }
  /** Marujos (e sabres junto) que caem na luta. */
  protected boardLoss(s: PlayerShip, frac: number) {
    const c = this.crewOf(s);
    const men = Math.ceil(c.crew * frac), blades = Math.ceil(c.sabres * frac);
    s.stock.marujo -= men; s.stock.sabre -= blades;
    this.ev.progress(s);
    return men ? ` Caíram ${men} marujo${men === 1 ? '' : 's'}${blades ? ` e ${blades} sabre${blades === 1 ? '' : 's'}` : ''}.` : '';
  }

  /** Abordagem em andamento: segura os dois navios; no fim, toma o navio ou a tripulação é repelida. */
  protected tickBoarding(s: PlayerShip) {
    const b = s.boarding!, t = this.ships.get(b.id);
    if (!t || t.dead || dist(s, t) > BOARD.range * 1.4 || (t.kind === 'player' && !!this.pvpWhy(s, t))) {
      s.boarding = null; s.boardCd = 5;
      this.ev.notify(s, 'A abordagem falhou: o navio escapou dos ganchos.', 'bad');
      return;
    }
    s.destX = s.destY = null; s.combatT = REPAIR.combatLock;
    if (t.kind === 'npc') t.heldT = 0.3; else { t.hookT = 0.3; t.combatT = REPAIR.combatLock; }
    b.t -= DT;
    if (b.t > 0) return;
    s.boarding = null; s.boardCd = BOARD.cooldown;
    if (this.rng() < this.boardOdds(s, t)) {
      this.ev.notify(s, t.kind === 'player' ? `Você tomou o navio de ${t.name}!${this.boardLoss(s, BOARD.winLoss)}` : `Você tomou o ${t.name}! O porão dele é seu.${this.boardLoss(s, BOARD.winLoss)}`, 'good');
      if (t.kind === 'player') this.ev.notify(t, `${s.name} tomou o seu navio na abordagem.${this.boardLoss(t, BOARD.failLoss)}`, 'bad');
      this.sink(t, s.id, true);
    } else {
      const lost = Math.round(s.maxHp * BOARD.failDmg * (t.kind === 'npc' && t.def.admiral ? BOARD.admiral.fail : 1));
      s.hp = Math.max(1, s.hp - lost);
      this.ev.near(s, { type: 'hit', id: s.id, dmg: lost, ammo: 'ferro' });
      this.ev.notify(s, `Sua tripulação foi repelida por ${t.name} (-${lost} de casco).${this.boardLoss(s, BOARD.failLoss)}`, 'bad');
      if (t.kind === 'player') { t.boardSafe = BOARD.captain.safe; this.ev.notify(t, `Sua tripulação repeliu a abordagem de ${s.name}!${this.boardLoss(t, BOARD.winLoss)}`, 'good'); }
    }
  }

  commandAmmo(s: PlayerShip, ammo: AmmoKey) {
    if (s.dead) return;
    if (s.stock[ammo] <= 0) {
      this.ev.notify(s, ammo === 'ferro' ? NO_IRON : `Sem ${AMMO_NAME[ammo]}. Compre na loja.`, 'bad');
      return;
    }
    s.ammo = ammo;
  }

  /** Escolhe o tipo de arpão. */
  commandHarpoon(s: PlayerShip, key: HarpoonKey) {
    if (s.dead) return;
    if (s.stock[key] <= 0) { this.ev.notify(s, `Sem ${STOCK_NAME[key][1]}. Compre na loja.`, 'bad'); return; }
    s.harpoon = key;
  }

  /** Caça ao monstro: arpoa quando está no alcance, com recarga própria; gasta 1 do estoque por tiro. */
  protected harpoonAt(s: PlayerShip, t: NpcShip) {
    const d = dist(s, t);
    if (s.harpoonCd > 0 || d > HARPOONS[s.harpoon].range) return;
    if (s.stock[s.harpoon] <= 0) {
      // acabou o especial: volta para o comum (e, se ele não alcança, espera o navio chegar)
      if (s.harpoon !== 'arpao') { this.ev.notify(s, `Acabaram os ${STOCK_NAME[s.harpoon][1]}: voltando aos arpões comuns.`, 'bad'); s.harpoon = 'arpao'; return; }
      s.attacking = false;
      this.ev.notify(s, `Sem arpões no porão: só eles ferem monstros. Fora de combate, a tripulação forja até ${HARPOON.reserve} de graça.`, 'bad');
      return;
    }
    s.stock[s.harpoon]--;
    let dmg = HARPOON.salvos * HARPOONS[s.harpoon].dmg * plainSalvo(s.bat) * (1 + s.bonus.harpoon);
    // a ponta leva a munição escolhida: presa e elementais gastam por arpão o mesmo que uma salva
    const a = AMMO[s.ammo], tip = Math.max(1, s.bat.n);
    if (s.ammo !== 'ferro' && (a.beast || (a.element && t.def.element)) && s.stock[s.ammo] >= tip) {
      s.stock[s.ammo] -= tip;
      dmg *= (a.beast ?? 1) * (t.def.element ? elementMul(a.element, t.def.element) : 1);
    }
    if (t.def.element && repTier(s.rep[factionHunting(t.def.element)] ?? 0) >= REP.dmgTier) dmg *= 1 + REP.dmg; // facção Honrada: as presas dela sofrem mais
    s.harpoonCd = HARPOON.cooldown * (1 - s.bonus.cooldown);
    s.combatT = REPAIR.combatLock;
    this.throwHarpoon(s, t, s.id, dmg, this.combatOf(s), s.harpoon);
    this.ev.progress(s);
  }
  protected throwHarpoon(from: Ship, t: NpcShip, shooterId: number, dmg: number, att: CombatStats, key: HarpoonKey = 'arpao') {
    const flight = dist(from, t) / HARPOON.speed;
    this.pending.push({ t: flight, shooterId, targetId: t.id, dmg, ammo: 'arpao', att });
    this.ev.near(from, { type: 'harpoon', key, from: from.id, to: t.id, x1: from.x, y1: from.y, x2: t.x, y2: t.y, flight });
  }

  protected fire(shooter: Ship, target: Ship, ammo: AmmoKey, dmg: number, att: CombatStats = this.combatOf(shooter)) {
    const flight = dist(shooter, target) / AMMO[ammo].speed;
    this.pending.push({ t: flight, shooterId: shooter.id, targetId: target.id, dmg, ammo, att });
    this.ev.near(shooter, { type: 'shot', from: shooter.id, to: target.id, x1: shooter.x, y1: shooter.y, x2: target.x, y2: target.y, flight, ammo });
  }

  /** Atributos de combate do navio agora (bateria, talentos, extensões, gemas e o resto). */
  combatOf(s: Ship): CombatStats {
    if (s.kind !== 'player') return monsterCombat(s.def);
    const c = playerCombat(s.bat, s.bonus);
    if (s.smokeT > 0) c.dodge += SMOKE.dodge;
    return c;
  }

  /** Bala ou salva chegou: rola acerto e crítico contra a esquiva do alvo. */
  protected hitWith(target: Ship, h: PendingHit, total: number, from?: Vec) {
    if (target.dead || (target.kind === 'player' && target.safeT > 0)) return;
    const def = this.combatOf(target), dodge = def.dodge;
    if (!h.att) { this.damage(target, total * dmgMul(0, def.dr), h.shooterId, h.ammo, from); return; }
    const r = rollSalvo(total, h.att, def, this.rng);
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

  /** Tira do alvo um dano já descontada a prevenção dele. */
  protected damage(target: Ship, amount: number, shooterId: number | null, ammo: HitSource | null, from?: Vec, crit = false) {
    if (target.dead) return;
    if (target.kind === 'player' && target.safeT > 0) return; // acabou de renascer
    if (target.kind === 'npc' && target.merc) return; // mercenários não afundam: vão embora quando o contrato acaba
    if (target.kind === 'player' && this.pvpBlocked(target, shooterId, from)) return; // regra de PvP vale até para tiros já no ar
    if (target.kind === 'npc' && isBeast(target.def) && ammo && ammo !== 'arpao') return; // couro de monstro: só o arpão entra
    const fort = this.fortOf(target);
    if (fort) {
      const att = shooterId != null ? this.ships.get(shooterId) : undefined;
      if (att?.kind !== 'player' || this.fortWhy(att, fort)) return; // só capitão de clã, fora da trégua, fere a torre
      fort.quietT = 0;
      fort.siege.set(att.accountId, (fort.siege.get(att.accountId) ?? 0) + Math.min(amount, target.hp));
    }
    { // maestria: neste mar, o capitão fere mais quem vive nele e sofre menos
      const by = shooterId != null ? this.ships.get(shooterId) : undefined;
      if (target.kind === 'npc' && !fort && by?.kind === 'player') amount *= 1 + masteryEdge(by.ach.mae, this.map.key);
      else if (target.kind === 'player' && by?.kind === 'npc' && !by.merc && !by.def.fort) amount *= 1 - masteryEdge(target.ach.mae, this.map.key);
    }
    if (target.kind === 'player' && target.shieldT > 0) amount *= SHIELD.pass;
    if (ammo && target.kind === 'player' && target.passives.has('placa') && target.stock.placa > 0) { // placa segura parte de cada golpe
      amount *= 1 - PASSIVE.placa.cut;
      if (--target.stock.placa === 0) this.ev.notify(target, 'Acabaram as placas de blindagem.', 'bad');
      this.ev.progress(target);
    }
    let warded = 0; // nos capitães, a Couraça segura parte
    if (target.kind === 'player') {
      const a = absorb(amount, target.ward, ammo && isAmmoKey(ammo) ? AMMO[ammo].siege : 0);
      warded = a.ward; target.ward -= a.ward; amount = a.hp;
    }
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
      const shooter = shooterId != null ? this.ships.get(shooterId) : undefined, blow = amount + warded;
      if (a?.slow && (target.slowT <= 0 || a.slowTo! <= target.slowTo)) { target.slowT = a.slow; target.slowTo = a.slowTo!; } // a lentidão mais forte prevalece
      if (ammo === 'brasa' && shooter?.kind === 'npc') { target.burnT = BURN.time; target.burnDps = blow * BURN.part; target.burnBy = shooterId; }
      if (a?.poison) {
        target.poisonT = a.poison; target.poisonBy = shooterId;
        target.poisonDps = blow * a.poisonPart!;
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
    if (fort && s.kind === 'npc') { const by = killerId != null ? this.ships.get(killerId) : undefined; this.towerDown(s, fort, by?.kind === 'player' ? by : null); return; }
    s.dead = true; s.hp = 0; s.targetId = null; s.destX = s.destY = null;
    const killer = killerId != null ? this.ships.get(killerId) : undefined;
    if (killer?.kind === 'player') killer.kills++;
    if (s.kind === 'npc') {
      this.rewardMonster(s, killer?.kind === 'player' ? killer : undefined, boarded);
      if (s.def.pirate && !s.def.admiral && this.map.persistent && ++this.pirateSunk >= admiralQuota(this.map.key) && !this.admiralAlive()) this.spawnAdmiral();
    }
    else if (killer?.kind === 'player') this.rewardPvp(killer, s, boarded);
    if (s.kind === 'player') { s.deaths++; s.attacking = s.repairing = false; s.shieldT = s.smokeT = s.hookT = 0; s.boarding = null; this.ev.progress(s); }
    s.poisonT = s.burnT = s.freezeT = 0;
    for (const o of this.ships.values()) {
      if (o.targetId !== s.id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = false;
    }
    this.ev.near(s, { type: 'sunk', id: s.id, by: killer?.name });
    s.respawnT = s.kind === 'npc' ? (splitReward(s.def) || s.temp || !this.map.persistent ? 3 : respawnWait(s.def, Math.random())) : 5;
  }
}
