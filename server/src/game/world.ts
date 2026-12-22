// Simulação autoritativa do mar. Não sabe nada de rede nem de banco:
// avisa o que aconteceu pelos callbacks de WorldEvents.
// As regras ficam em world/, uma camada por assunto, cada uma sobre a anterior:
//   base → tesouros → oficina → loja → grupo → combate → itens → movimento → inimigos → instancias → World
// Uma camada usa livremente as de baixo; do que precisa das de cima, só o que `Base` declara como abstract.
import {
  BOARD, BOSS_RESPAWN, FORT_PERKS, HARPOON, MAPS, PASSIVE, RAID, REP, REPAIR, USE_KEYS, WARD, WEAPONS, WEAPON_FX, ammoFor, elementMul, factionHunting,
  isBeast, repTier, seaName, splitReward,
} from '@seawar/shared';
import { DT, SPECIAL_AMMO_NAME, dist, rand, type PlayerShip } from './world/comum.ts';
import { Instancias } from './world/instancias.ts';

export { DT, inHarbor, sameClanOnly, newShared } from './world/comum.ts';
export type { PlayerShip, PlayerInit, NpcShip, Ship, WorldEvents, Mine, SharedState, Fort } from './world/comum.ts';

/** Um mar completo. Aqui só o passo da simulação. */
export class World extends Instancias {

  // ---------- simulação ----------
  tick() {
    this.prunePvp();
    if (this.map.key === 'principal') this.shared.time += DT;
    this.tickRun();
    this.tickHires();
    if (this.glintT.length) this.tickGlints();
    if (this.wreckT.length) this.tickWrecks();
    if (this.bossT !== Infinity && !this.bossAlive()) {
      this.bossT -= DT;
      if (this.bossT <= 0) { this.spawnBoss(); this.bossT = this.map.raid ? RAID.bossEvery : rand(BOSS_RESPAWN.min, BOSS_RESPAWN.max); }
    }
    for (const s of this.ships.values()) {
      if (s.dead) {
        s.respawnT -= DT;
        if (s.respawnT > 0) continue;
        if (s.kind === 'npc' && (splitReward(s.def) || s.temp || !this.map.persistent)) this.removeShip(s.id); // chefão e almirante voltam por evento; escoltas e instâncias não renascem
        else if (s.kind === 'player' && !this.map.persistent) {
          // afundou na instância: volta ao porto (o mar principal o recebe já inteiro)
          s.respawnT = Infinity; // um aviso só, mesmo se a troca de mar demorar
          this.ev.notify(s, 'Seu navio afundou nas Brumas. A corrente levou você de volta ao porto.', 'bad');
          this.ev.exit?.(s);
        } else if (s.kind === 'player' && this.map.raid) {
          // afundou no raide: volta ao Mar do Farol e precisa de outro medalhão
          s.respawnT = Infinity;
          this.ev.notify(s, `Seu navio afundou ${seaName(this.map.key, 'no')}. Para voltar, use outro Medalhão do Motim.`, 'bad');
          this.ev.travel?.(s, 'principal', MAPS.principal.harbor!);
        } else this.respawn(s);
        continue;
      }
      s.cooldown -= DT;
      if (s.slowT > 0) s.slowT -= DT;
      if (s.burnT > 0) {
        s.burnT -= DT;
        this.damage(s, 2.5 * DT, s.burnBy, null);
        if (s.dead) continue;
      }
      if (s.poisonT > 0) {
        s.poisonT -= DT;
        this.damage(s, s.poisonDps * DT, s.poisonBy, null);
        if (s.dead) continue;
      }
      if (s.freezeT > 0) s.freezeT = Math.max(0, s.freezeT - DT);
      if (s.kind === 'npc') this.npcThink(s);
      else this.playerThink(s);
      this.move(s);
    }
    this.tickMines();
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const h = this.pending[i]!;
      h.t -= DT;
      if (h.t > 0) continue;
      this.pending.splice(i, 1);
      if (h.at && h.splash) { this.splash(h); continue; }
      const t = this.ships.get(h.targetId);
      if (t && !t.dead) this.hitWith(t, h, h.dmg);
    }
  }

  protected playerThink(s: PlayerShip) {
    if (s.combatT > 0) s.combatT = Math.max(0, s.combatT - DT);
    for (const k of USE_KEYS) if (s.itemCd[k] > 0) s.itemCd[k] = Math.max(0, s.itemCd[k] - DT);
    if (s.harpoonCd > 0) s.harpoonCd = Math.max(0, s.harpoonCd - DT);
    if (s.boardCd > 0) s.boardCd = Math.max(0, s.boardCd - DT);
    if (s.shieldT > 0) s.shieldT = Math.max(0, s.shieldT - DT);
    if (s.smokeT > 0) s.smokeT = Math.max(0, s.smokeT - DT);
    if (s.siegeT > 0) s.siegeT = Math.max(0, s.siegeT - DT);
    if (s.rallyT > 0) s.rallyT = Math.max(0, s.rallyT - DT);
    if (s.stock.arpao < HARPOON.reserve && this.inPort(s)) s.stock.arpao = HARPOON.reserve;
    if (this.inPort(s)) s.hp = Math.min(s.maxHp, s.hp + Math.max(15, s.maxHp * 0.04) * DT); // porto repara o casco (cerca de 25 s do zero ao cheio)
    if (s.bonusCd && this.tickBonusCd(s)) return; // partiu ou saiu: o navio já está em outro mar
    if (this.chests.length && !s.dead) this.pickChest(s);
    if (this.glints.length && !s.dead) this.pickGlint(s);
    if (s.regatta) this.tickRegatta(s);
    if (this.wrecks.length && !s.dead) this.pickWreck(s);
    if (s.combatT <= 0 && s.ward < s.maxWard) s.ward = Math.min(s.maxWard, s.ward + s.maxWard * (this.inPort(s) ? WARD.regenPort : WARD.regen) * DT);
    if (s.repairing) {
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * REPAIR.ratePerSec * (1 + s.bonus.repair) * DT);
      if (s.hp >= s.maxHp) { s.repairing = false; this.ev.notify(s, 'Reparo concluído.', 'good'); }
      return;
    }
    if (s.boarding) { this.tickBoarding(s); return; }
    if (s.boardGoal != null) {
      const g = this.ships.get(s.boardGoal);
      if (!g || g.dead || g.kind !== 'npc' || s.targetId !== g.id) s.boardGoal = null;
      else if (dist(s, g) <= BOARD.range) this.commandBoard(s);
      else { s.destX = g.x; s.destY = g.y; return; }
    }
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead || !s.attacking) return;
    if (t.kind === 'npc' && isBeast(t.def)) { this.harpoonAt(s, t); return; } // monstro: só o arpão
    if (t.kind === 'player') { // o alvo fugiu para a zona segura (ou o atacante entrou nela): cessar fogo
      const why = this.pvpWhy(s, t);
      if (why) { s.attacking = s.chase = false; s.destX = s.destY = null; this.ev.notify(s, `Cessar fogo: ${why}`, 'bad'); return; }
    }
    const a = ammoFor(s.ammo, s.weapon);
    // persegue até entrar no alcance (clicar no mar cancela)
    if (s.chase) {
      if (dist(s, t) > a.range * 0.85) { s.destX = t.x; s.destY = t.y; }
      else s.destX = s.destY = null;
    }
    if (!this.inPort(s) && dist(s, t) <= a.range && s.cooldown <= 0) {
      if (s.ammo !== 'ferro') {
        // munição especial gasta estoque; acabou, volta para o ferro
        if (s.stock[s.ammo] <= 0) {
          this.ev.notify(s, `Acabaram as ${SPECIAL_AMMO_NAME[s.ammo]}. Voltando ao ferro.`, 'bad');
          s.ammo = 'ferro';
          return;
        }
        if (!(this.holdsFortHere(s) && Math.random() < FORT_PERKS.ammoSave)) { s.stock[s.ammo]--; this.ev.progress(s); } // forte do clã aqui: às vezes a bala sai de graça
      }
      let dmg = a.dmg * s.dmgMul, powder = false;
      if (t.kind === 'npc' && t.def.element) {
        dmg *= elementMul(a.element, t.def.element); // munição elemental contra o elemento da criatura
        const f = factionHunting(t.def.element);
        if (repTier(s.rep[f] ?? 0) >= REP.dmgTier) dmg *= 1 + REP.dmg; // facção Honrada: as presas dela sofrem mais
      }
      if (s.passives.has('polvora') && s.stock.polvora > 0) {
        s.stock.polvora--; powder = true; dmg *= 1 + PASSIVE.polvora.dmg;
        if (s.stock.polvora === 0) this.ev.notify(s, 'Acabou a pólvora fina.', 'bad');
        this.ev.progress(s);
      }
      const sp = WEAPONS[s.weapon].special;
      if (s.rallyT > 0) dmg *= 1 + WEAPON_FX.estandarte.dmg;
      if (sp === 'cometa' && a.elite) dmg *= 1 + WEAPON_FX.cometa.elite;
      this.fire(s, t, s.ammo, dmg, a, WEAPONS[s.weapon].splash, powder ? PASSIVE.polvora.acc : 0);
      if (sp === 'cerco') s.siegeT = WEAPON_FX.cerco.time;
      if (sp === 'estandarte' && a.elite) this.chargeRally(s);
      s.cooldown = a.cooldown * (1 - s.bonus.cooldown);
      s.combatT = REPAIR.combatLock;
    }
  }
}
