// Simulação autoritativa do mar. Não sabe nada de rede nem de banco:
// avisa o que aconteceu pelos callbacks de WorldEvents.
// As regras ficam em world/, uma camada por assunto, cada uma sobre a anterior:
//   base → tesouros → oficina → loja → grupo → combate → itens → movimento → inimigos → instancias → World
// Uma camada usa livremente as de baixo; do que precisa das de cima, só o que `Base` declara como abstract.
import {
  AMMO, BOSS_RESPAWN, OVERLOAD, FORT_PERKS, HARPOON, IRON, LEAGUE, MAPS, PASSIVE, RAID, REP, REPAIR, USE_KEYS, WARD, elementMul, reloadOf, salvoDmg, factionHunting,
  isBeast, repTier, seaName, splitReward,
} from '@seawar/shared';
import { DT, AMMO_NAME, NO_IRON, dist, rand, type PlayerShip } from './world/comum.ts';
import { Instancias } from './world/instancias.ts';

export { DT, sameClanOnly, newShared } from './world/comum.ts';
export type { PlayerShip, PlayerInit, NpcShip, Ship, WorldEvents, Mine, SharedState, Fort } from './world/comum.ts';

/** Um mar completo. Aqui só o passo da simulação. */
export class World extends Instancias {

  // ---------- simulação ----------
  /** segundos até conferir de novo se o dia virou */
  private dayT = 0;

  tick() {
    if ((this.dayT -= DT) <= 0) { this.dayT = 1; for (const s of this.ships.values()) if (s.kind === 'player') this.rollDaily(s); }
    this.prunePvp();
    if (this.map.key === 'principal') this.shared.time += DT;
    this.tickRun();
    this.tickClock();
    if (this.glintT.length) this.tickGlints();
    if (this.wreckT.length) this.tickWrecks();
    if (this.bossT !== Infinity && !this.bossAlive()) {
      this.bossT -= DT;
      if (this.bossT <= 0) { this.spawnBoss(); this.bossT = this.map.raid ? RAID.bossEvery : rand(BOSS_RESPAWN.min, BOSS_RESPAWN.max); }
    }
    for (const f of this.forts.values()) this.fortStep(f);
    for (const s of this.ships.values()) {
      if (s.dead) {
        s.respawnT -= DT;
        if (s.respawnT > 0) continue;
        if (s.kind === 'npc' && (splitReward(s.def) || s.temp || !this.map.persistent)) this.removeShip(s.id); // chefão e almirante voltam por evento; escoltas e instâncias não renascem
        else if (s.kind === 'player' && !this.map.persistent) {
          // afundou na instância: volta ao mar de onde veio (o mar principal o recebe já inteiro)
          s.respawnT = Infinity; // um aviso só, mesmo se a troca de mar demorar
          this.ev.notify(s, 'Seu navio afundou na expedição. A corrente levou você de volta ao mar aberto.', 'bad');
          this.ev.exit?.(s);
        } else if (s.kind === 'player' && this.map.raid) {
          // afundou no raide: volta ao Mar do Farol e precisa de outro medalhão
          s.respawnT = Infinity;
          this.ev.notify(s, `Seu navio afundou ${seaName(this.map.key, 'no')}. Para voltar, use outro Medalhão do Motim.`, 'bad');
          this.ev.travel?.(s, 'principal', MAPS.principal.spawn);
        } else this.respawn(s);
        continue;
      }
      s.cooldown -= DT;
      if (s.slowT > 0) s.slowT -= DT;
      if (s.burnT > 0) {
        s.burnT -= DT;
        this.damage(s, s.burnDps * DT, s.burnBy, null);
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
    if (s.safeT > 0) s.safeT = Math.max(0, s.safeT - DT);
    if (s.hookT > 0) s.hookT = Math.max(0, s.hookT - DT);
    if (s.boardSafe > 0) s.boardSafe = Math.max(0, s.boardSafe - DT);
    if (s.mendT > 0) s.mendT = Math.max(0, s.mendT - DT);
    if (s.smokeT > 0) s.smokeT = Math.max(0, s.smokeT - DT);
    if (s.stock.arpao >= HARPOON.reserve || s.combatT > 0) s.forgeT = 0;
    else if ((s.forgeT += DT) >= HARPOON.forge) { s.forgeT = 0; s.stock.arpao++; }
    const iron = s.bat.n * IRON.salvos; // balas de ferro de graça: ninguém fica sem ter como lutar
    if (s.stock.ferro >= iron || s.combatT > 0) s.ironT = 0;
    else if ((s.ironT += DT) >= IRON.forge) { s.ironT = 0; s.stock.ferro = Math.min(iron, s.stock.ferro + s.bat.n); }
    if (s.bonusCd && this.tickBonusCd(s)) return; // partiu ou saiu: o navio já está em outro mar
    if (this.chests.length && !s.dead) this.pickChest(s);
    if (this.glints.length && !s.dead) this.pickGlint(s);
    if (!s.dead) this.tickVisits(s);
    if (s.regatta) this.tickRegatta(s);
    if (this.wrecks.length && !s.dead) this.pickWreck(s);
    if (s.combatT <= 0 && s.ward < s.maxWard) s.ward = Math.min(s.maxWard, s.ward + s.maxWard * WARD.regen * DT);
    if (s.repairing) {
      this.tickRepair(s);
      return;
    }
    if (s.boarding) { this.tickBoarding(s); return; }
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead || !s.attacking) return;
    if (t.kind === 'npc' && isBeast(t.def)) { this.harpoonAt(s, t); return; } // monstro: só o arpão
    if (t.kind === 'player') { // virou companheiro ou aliado no meio da luta: cessar fogo
      const why = this.pvpWhy(s, t);
      if (why) { s.attacking = false; this.ev.notify(s, `Cessar fogo: ${why}`, 'bad'); return; }
    }
    if (!s.bat.n) { s.attacking = false; this.ev.notify(s, 'Nenhum canhão equipado: encaixe em Navio › Equipamento.', 'bad'); return; }
    const a = AMMO[s.ammo];
    // o navio não persegue: saiu do alcance, os canhões esperam ele voltar
    if (dist(s, t) <= this.reach(s, t) && s.cooldown <= 0) {
      let guns = s.bat.n;
      {
        // uma bala por canhão; acabou a especial, volta para o ferro
        if (s.stock[s.ammo] <= 0) {
          if (s.ammo === 'ferro') { s.attacking = false; this.ev.notify(s, NO_IRON, 'bad'); return; }
          this.ev.notify(s, `Acabaram as ${AMMO_NAME[s.ammo]}. Voltando ao ferro.`, 'bad');
          s.ammo = 'ferro';
          return;
        }
        guns = Math.min(guns, s.stock[s.ammo]); // no fim do estoque, só parte da bateria dispara
        if (!(this.holdsFortHere(s) && Math.random() < FORT_PERKS.ammoSave)) { s.stock[s.ammo] -= guns; this.ev.progress(s); } // ilha do clã aqui: às vezes a salva sai de graça
      }
      const att = { ...this.combatOf(s), guns };
      let dmg = salvoDmg({ ...s.bat, n: guns }, a);
      if (a.elite) {
        dmg += s.bonus.elite * guns / s.bat.n;
        s.eliteShots += guns; // munição de elite rende pontos de elite
        const pts = Math.floor(s.eliteShots / LEAGUE.balls);
        if (pts) { s.eliteShots -= pts * LEAGUE.balls; this.ev.score?.(s, pts); }
      }
      if (a.wood && t.kind === 'npc' && t.def.pirate) dmg *= 1 + a.wood;
      if (a.siege && t.kind === 'npc' && t.def.admiral) dmg *= 1 + a.siege;
      if (a.elite && s.bat.over > 0) { // canhões soberanos: a cada dez salvas de elite, a seguinte vai em sobrecarga
        if (s.heat >= OVERLOAD.every) { dmg *= 1 + s.bat.over; s.heat = 0; } else s.heat++;
      }
      if (t.kind === 'npc' && t.def.element) {
        dmg *= elementMul(a.element, t.def.element); // munição elemental contra o elemento da criatura
        const f = factionHunting(t.def.element);
        if (repTier(s.rep[f] ?? 0) >= REP.dmgTier) dmg *= 1 + REP.dmg; // facção Honrada: as presas dela sofrem mais
      }
      if (s.passives.has('polvora') && s.stock.polvora > 0) {
        s.stock.polvora--; dmg *= 1 + PASSIVE.polvora.dmg; att.acc += PASSIVE.polvora.acc;
        if (s.stock.polvora === 0) this.ev.notify(s, 'Acabou a pólvora fina.', 'bad');
        this.ev.progress(s);
      }
      this.fire(s, t, s.ammo, dmg, att);
      s.cooldown = reloadOf(s.bat, s.bonus.cooldown);
      s.combatT = REPAIR.combatLock;
    }
  }
}
