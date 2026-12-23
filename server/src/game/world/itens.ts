// Consumíveis da barra, minas, itens passivos e o reparo em alto-mar.
import {
  AMULET, BELL, MEND, BONUS_RULES, FROST, MINE, REPAIR, REPAIR_KIT, ROCKET, SHIELD, SMOKE, USE_COOLDOWN, isBeast, splitReward, type PassiveKey, type UseKey,
  dmgMul, plainSalvo, repairGold,
} from '@seawar/shared';
import { DT, USE_NAME, dist, type PlayerShip, type Ship } from './comum.ts';
import { Combate } from './combate.ts';

export abstract class Itens extends Combate {

  // ---------- consumíveis da barra ----------
  /** Usa um item do porão. Cada item tem recarga própria; a recarga só começa se o uso deu certo. */
  commandUse(s: PlayerShip, item: UseKey) {
    if (s.dead) return;
    const name = USE_NAME[item];
    if (s.stock[item] <= 0) { this.ev.notify(s, `Sem ${name.plural}. Compre na loja.`, 'bad'); return; }
    if (s.itemCd[item] > 0) { this.ev.notify(s, `${name.one} em recarga: ${Math.ceil(s.itemCd[item])}s.`, 'bad'); return; }
    const ok = item === 'kit' ? this.useKit(s) : item === 'mina' ? this.useMine(s) : item === 'foguete' ? this.useRocket(s)
      : item === 'escudo' ? this.useShield(s) : item === 'amuleto' ? this.useAmulet(s) : item === 'fumaca' ? this.useSmoke(s) : item === 'sino' ? this.useBell(s) : item === 'remendo' ? this.useMend(s) : this.useFrost(s);
    if (!ok) return;
    if (item === 'mina' || item === 'foguete' || item === 'gelo') s.safeT = 0; // atacar encerra a proteção de quem renasceu
    s.stock[item]--;
    s.itemCd[item] = USE_COOLDOWN[item];
    this.ev.progress(s);
  }
  /** Kit de reparo: cura na hora, funciona em combate. */
  protected useKit(s: PlayerShip) {
    // mapa de grupo: o kit também conserta os companheiros por perto (quem cura)
    const mates = this.bonusDef?.minCrew ? this.partyOf(s).filter((m) => m !== s && this.ships.get(m.id) === m && !m.dead && m.hp < m.maxHp && dist(m, s) <= BONUS_RULES.kitRange) : [];
    if (s.hp >= s.maxHp && !mates.length) { this.ev.notify(s, 'O casco já está inteiro.'); return false; }
    s.hp = Math.min(s.maxHp, s.hp + s.maxHp * REPAIR_KIT.heal);
    this.ev.near(s, { type: 'fx', kind: 'kit', id: s.id });
    for (const m of mates) {
      m.hp = Math.min(m.maxHp, m.hp + m.maxHp * REPAIR_KIT.heal * BONUS_RULES.kitShare);
      this.ev.near(m, { type: 'fx', kind: 'kit', id: m.id });
      this.ev.notify(m, `${s.name} consertou o seu casco.`, 'good');
    }
    return true;
  }
  /** Canhão de reparo: conserta o aliado marcado ou, sem um, o mais avariado por perto. */
  protected useMend(s: PlayerShip) {
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined, no = (why: string) => { this.ev.notify(s, why, 'bad'); return false; };
    const can = (o: Ship): o is PlayerShip => o.kind === 'player' && o !== s && !o.dead && o.hp < o.maxHp && dist(o, s) <= MEND.range && this.allyOf(s.id, o);
    let m: PlayerShip | null = null;
    if (t?.kind === 'player' && this.allyOf(s.id, t)) { // marcou um aliado: é nele, ou o motivo de não dar
      if (t.hp >= t.maxHp) return no(`O casco de ${t.name} já está inteiro.`);
      if (dist(s, t) > MEND.range) return no(`Longe demais para o remendo (${Math.round(dist(s, t))} de ${MEND.range}).`);
      if (t.mendT > 0) return no(`O remendo no casco de ${t.name} ainda está fresco: ${Math.ceil(t.mendT)}s.`);
      m = t;
    } else for (const o of this.ships.values()) if (can(o) && o.mendT <= 0 && (!m || o.hp / o.maxHp < m.hp / m.maxHp)) m = o;
    if (!m) return no('Nenhum companheiro de grupo ou de clã avariado por perto.');
    const flight = dist(s, m) / MEND.speed;
    m.mendT = MEND.fresh;
    const was = m.hp;
    m.hp = Math.min(m.maxHp, m.hp + this.mendOf(s, m));
    if (m.combatT > 0) { s.combatT = Math.max(s.combatT, REPAIR.combatLock); this.stopRepair(s, 'Reparo interrompido: você entrou no combate.'); } // ajudar quem luta é lutar
    this.ev.notify(s, `Remendo no casco de ${m.name}: +${Math.round(m.hp - was)}.`, 'good');
    this.ev.near(s, { type: 'mend', from: s.id, to: m.id, x1: s.x, y1: s.y, x2: m.x, y2: m.y, flight });
    this.ev.notify(m, `${s.name} consertou o seu casco.`, 'good');
    return true;
  }
  /** Casco que um remendo de `s` devolve a `m`. */
  mendOf(s: PlayerShip, m: PlayerShip) { return Math.round(Math.min(m.maxHp * MEND.heal, s.maxHp * MEND.cap) * (1 + s.bonus.repair)); }
  /** Mina: cai na água atrás do navio e arma depois de um instante. */
  protected useMine(s: PlayerShip) {
    const mine = this.mines.filter((m) => m.owner === s.id);
    if (mine.length >= MINE.maxPerPlayer) this.mines.splice(this.mines.indexOf(mine[0]!), 1); // a mais antiga afunda
    this.mines.push({ id: this.shared.nextId++, owner: s.id, x: s.x - Math.cos(s.angle) * 45, y: s.y - Math.sin(s.angle) * 45, armT: MINE.arm, life: MINE.life });
    return true;
  }
  /** Foguete: tiro longo no alvo atual, independente da recarga dos canhões. */
  protected useRocket(s: PlayerShip) {
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead) { this.ev.notify(s, 'Escolha um alvo para o foguete.', 'bad'); return false; }
    if (t.kind === 'npc' && isBeast(t.def)) { this.ev.notify(s, 'Foguete não fere monstro: só o arpão.', 'bad'); return false; }
    const why = t.kind === 'player' ? this.pvpWhy(s, t) : null;
    if (why) { this.ev.notify(s, why, 'bad'); return false; }
    const d = dist(s, t);
    if (d > ROCKET.range) { this.ev.notify(s, `Alvo longe demais para o foguete (${Math.round(d)} de ${ROCKET.range}).`, 'bad'); return false; }
    const flight = d / ROCKET.speed;
    this.pending.push({ t: flight, shooterId: s.id, targetId: t.id, dmg: ROCKET.salvos * plainSalvo(s.bat), ammo: 'foguete' });
    this.ev.near(s, { type: 'rocket', from: s.id, to: t.id, x1: s.x, y1: s.y, x2: t.x, y2: t.y, flight });
    s.combatT = REPAIR.combatLock;
    this.stopRepair(s, 'Reparo interrompido: você disparou.');
    return true;
  }
  /** Escudo: metade do dano por alguns segundos. */
  protected useShield(s: PlayerShip) {
    s.shieldT = SHIELD.time;
    this.ev.near(s, { type: 'fx', kind: 'escudo', id: s.id });
    return true;
  }

  /** Amuleto: recarrega parte da Couraça na hora. */
  protected useAmulet(s: PlayerShip) {
    if (s.ward >= s.maxWard) { this.ev.notify(s, 'A Couraça já está cheia.'); return false; }
    s.ward = Math.min(s.maxWard, s.ward + s.maxWard * AMULET.ward);
    this.ev.near(s, { type: 'fx', kind: 'amuleto', id: s.id });
    return true;
  }
  /** Fumaça: quem atira no navio erra muito mais por alguns segundos. */
  protected useSmoke(s: PlayerShip) {
    s.smokeT = SMOKE.time;
    this.ev.near(s, { type: 'fx', kind: 'fumaca', id: s.id });
    return true;
  }
  /** Sino das Marés: salta na direção do destino (ou à frente), até BELL.range, sem cair numa ilha. */
  useBell(s: PlayerShip) {
    if (s.freezeT > 0) { this.ev.notify(s, 'O gelo prende o navio: o redemoinho não o leva.', 'bad'); return false; }
    if (s.boarding || s.hookT > 0) { this.ev.notify(s, 'Não dá para saltar no meio de uma abordagem.', 'bad'); return false; }
    const going = s.destX != null && s.destY != null && Math.hypot(s.destX - s.x, s.destY - s.y) > 10;
    const ang = going ? Math.atan2(s.destY! - s.y, s.destX! - s.x) : s.angle;
    const want = going ? Math.min(BELL.range, Math.hypot(s.destX! - s.x, s.destY! - s.y)) : BELL.range;
    const m = 60;
    for (let d = Math.max(want, BELL.min); d >= BELL.min; d -= 40) {
      const q = { x: s.x + Math.cos(ang) * d, y: s.y + Math.sin(ang) * d };
      if (q.x < m || q.y < m || q.x > this.map.w - m || q.y > this.map.h - m) continue;
      if (this.map.islands.some((is) => dist(q, is) < is.r + 60)) continue;
      this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) });
      s.x = q.x; s.y = q.y; s.vx = s.vy = 0;
      if (going && Math.hypot(s.destX! - q.x, s.destY! - q.y) < 30) s.destX = s.destY = null;
      this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) });
      return true;
    }
    this.ev.notify(s, 'Não há mar livre para saltar nessa direção.', 'bad');
    return false;
  }
  /** Gelo: prende o alvo no lugar (menos tempo em capitães e chefões). */

  protected useFrost(s: PlayerShip) {
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead) { this.ev.notify(s, 'Escolha um alvo para a corrente de gelo.', 'bad'); return false; }
    if (this.fortOf(t)) { this.ev.notify(s, 'Fortes não se movem: o gelo não faz efeito.', 'bad'); return false; }
    const why = t.kind === 'player' ? this.pvpWhy(s, t) : null;
    if (why) { this.ev.notify(s, why, 'bad'); return false; }
    const d = dist(s, t);
    if (d > FROST.range) { this.ev.notify(s, `Alvo longe demais para o gelo (${Math.round(d)} de ${FROST.range}).`, 'bad'); return false; }
    t.freezeT = Math.max(t.freezeT, t.kind === 'player' ? FROST.player : splitReward(t.def) ? FROST.boss : FROST.npc);
    t.vx = t.vy = 0;
    if (t.kind === 'player') { t.combatT = REPAIR.combatLock; this.ev.notify(t, `${s.name} prendeu seu navio no gelo!`, 'bad'); }
    s.combatT = REPAIR.combatLock;
    this.stopRepair(s, 'Reparo interrompido: você atacou.');
    this.ev.near(t, { type: 'fx', kind: 'gelo', id: t.id, from: s.id });
    return true;
  }
  /** Liga ou desliga pólvora e placas. */
  commandPassive(s: PlayerShip, item: PassiveKey, on: boolean) {
    if (on === s.passives.has(item)) return;
    const name = item === 'polvora' ? 'Pólvora fina' : 'Placas de blindagem';
    if (!on) { s.passives.delete(item); this.ev.notify(s, `${name}: desligada${item === 'placa' ? 's' : ''}.`); return; }
    s.passives.add(item);
    if (s.stock[item] <= 0) this.ev.notify(s, `${name} ligada${item === 'placa' ? 's' : ''}, mas não há no porão. Compre na loja.`, 'bad');
    else this.ev.notify(s, item === 'polvora' ? 'Pólvora fina ligada: gasta 1 por salva.' : 'Placas de blindagem ligadas: gastam 1 por golpe recebido.', 'good');
  }

  /** Minas: armam, envelhecem e explodem quando um navio de outro capitão chega perto. */
  protected tickMines() {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i]!;
      m.life -= DT;
      if (m.life <= 0) { this.mines.splice(i, 1); continue; }
      if (m.armT > 0) { m.armT -= DT; continue; }
      let hit = false;
      for (const o of this.ships.values()) {
        if (o.id !== m.owner && !o.dead && !(o.kind === 'npc' && isBeast(o.def)) && !this.allyOf(m.owner, o) && dist(o, m) < MINE.trigger) { hit = true; break; }
      }
      if (!hit) continue;
      this.mines.splice(i, 1);
      this.ev.near(m, { type: 'blast', x: m.x, y: m.y, r: MINE.blast });
      const owner = this.ships.get(m.owner), full = MINE.salvos * (owner?.kind === 'player' ? plainSalvo(owner.bat) : 1000);
      for (const o of [...this.ships.values()]) {
        const d = dist(o, m);
        if (o.id === m.owner || o.dead || d > MINE.blast || this.allyOf(m.owner, o)) continue;
        this.damage(o, full * dmgMul(0, this.combatOf(o).dr) * (1 - 0.5 * d / MINE.blast), owner ? m.owner : null, 'mina', m);
      }
    }
  }
  /** Reparo em alto-mar: o navio para, larga o ataque e recupera o casco aos poucos. */
  commandRepair(s: PlayerShip) {
    if (s.dead) return;
    if (s.repairing) { this.stopRepair(s); return; } // o mesmo comando para o conserto
    if (s.hp >= s.maxHp) { this.ev.notify(s, 'O casco já está inteiro.'); return; }
    if (s.combatT > 0) { this.ev.notify(s, `Em combate: espere ${Math.ceil(s.combatT)}s para reparar.`, 'bad'); return; }
    s.repairing = true; s.repairPaid = 0;
    s.attacking = false;
    s.destX = s.destY = null;
  }
  /** Um passo do reparo. O casco recuperado custa ouro; sem ouro, segue de graça e mais devagar. */
  protected tickRepair(s: PlayerShip) {
    const step = s.maxHp * REPAIR.ratePerSec * (1 + s.bonus.repair) * DT, due = repairGold(1, s.level) * Math.max(0, 1 - s.bonus.price);
    const heal = Math.min(s.maxHp - s.hp, due > 0 && s.gold <= 0 ? step * REPAIR.broke : step);
    s.hp += heal;
    if (due > 0 && s.gold > 0) {
      s.repairDue += heal * due;
      const pay = Math.min(s.gold, Math.floor(s.repairDue));
      if (pay > 0) {
        s.gold -= pay; s.repairPaid += pay; s.repairDue -= pay;
        if (!s.gold) this.ev.notify(s, 'O ouro acabou: o reparo segue de graça, mais devagar.', 'bad');
      }
    }
    if (s.hp >= s.maxHp - 1e-6) { s.hp = s.maxHp; this.stopRepair(s); }
  }
  /** Encerra o reparo e diz o que ele custou. */
  protected stopRepair(s: PlayerShip, why?: string) {
    if (!s.repairing) return;
    s.repairing = false; s.repairDue = 0;
    const paid = s.repairPaid; s.repairPaid = 0;
    if (paid) this.ev.progress(s);
    if (s.hp >= s.maxHp) this.ev.notify(s, paid ? `Reparo concluído por ${paid} de ouro.` : 'Reparo concluído.', 'good');
    else if (paid) this.ev.notify(s, `Reparo interrompido: ${paid} de ouro pelo que foi feito.`);
    if (why) this.ev.notify(s, why, 'bad');
  }
}
