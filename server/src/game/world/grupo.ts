// Grupos de caça, regras de combate entre capitães e a divisão das recompensas.
import {
  isBeast,
  withArticle,
  BOARD, BOSS_SHARE_MIN, CARTAS, DESIGN_DROP, FESTA, GEM, LEAGUE, MAPS, MAX_PIECES, MAX_STOCK, SALVAGE, PARTY, PVP, RAID,
  REP, SEASON, SEASONS, factionHunting, openTest, piecesNeeded, partyShare, playerLevel, pvpBlock, pvpReward, rankFor, repTier, 
  splitReward, testGoalText, testProgress, unlocksAt, xpCap, ADMIRAL, type TestGoal, type DesignKey,
  type PartyMember,
} from '@seawar/shared';
import { STOCK_NAME, dist, rand, type PlayerShip, type NpcShip, type Ship } from './comum.ts';
import { Equipar } from './equipar.ts';

export abstract class Grupo extends Equipar {

  // ---------- grupo de caça ----------

  /** Capitães do grupo de `s` (só ele, se estiver sozinho). */
  partyOf(s: PlayerShip): PlayerShip[] {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (!party) return [s];
    return party.members.map((id) => this.shared.players.get(id)).filter((o): o is PlayerShip => o?.kind === 'player');
  }
  /** `o` é do mesmo grupo que o capitão `ownerId`? */
  protected allyOf(ownerId: number, o: Ship) {
    const owner = this.shared.players.get(ownerId);
    if (owner?.kind !== 'player' || o.kind !== 'player') return false;
    const rel = this.shared.clanRel(owner.clanId, o.clanId);
    return (owner.partyId != null && owner.partyId === o.partyId) || rel === 'mesmo' || rel === 'alianca';
  }
  /** Regras de PvP mais a do grupo: companheiro não se ataca. */
  protected pvpWhy(att: PlayerShip, vic: PlayerShip) {
    if (att.partyId != null && att.partyId === vic.partyId) return `${vic.name} é do seu grupo.`;
    const rel = this.shared.clanRel(att.clanId, vic.clanId);
    if (rel === 'mesmo') return `${vic.name} é do seu clã.`;
    if (rel === 'alianca') return `${vic.name} é de um clã aliado.`;
    if (rel === 'pacto') return `${vic.name} é de um clã com quem vocês têm pacto de não agressão.`;
    if (vic.safeT > 0) return `${vic.name} acabou de voltar ao mar: protegido por ${Math.ceil(vic.safeT)}s.`;
    return pvpBlock(this.map); // o mar inteiro vale
  }
  protected tellParty(partyId: number, text: string, kind?: 'bad' | 'good', except?: PlayerShip) {
    const party = this.shared.parties.get(partyId);
    if (!party) return;
    for (const id of party.members) {
      const m = this.shared.players.get(id);
      if (m?.kind === 'player' && m !== except) this.ev.notify(m, text, kind);
    }
  }

  commandPartyInvite(s: PlayerShip, targetId: number) {
    const t = this.ships.get(targetId);
    if (!t || t.kind !== 'player' || t === s) return;
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (party && party.leader !== s.id) { this.ev.notify(s, 'Só o líder do grupo pode convidar.', 'bad'); return; }
    if (t.partyId != null && t.partyId === s.partyId) { this.ev.notify(s, `${t.name} já está no seu grupo.`); return; }
    if (t.partyId != null) { this.ev.notify(s, `${t.name} já está em outro grupo.`, 'bad'); return; }
    if (party && party.members.length >= PARTY.max) { this.ev.notify(s, `O grupo já tem ${PARTY.max} capitães.`, 'bad'); return; }
    const mine = this.shared.invites.get(t.id) ?? new Map<number, number>();
    if ((mine.get(s.id) ?? 0) > this.time) { this.ev.notify(s, `Convite para ${t.name} ainda aguardando resposta.`); return; }
    mine.set(s.id, this.time + PARTY.inviteTtl);
    this.shared.invites.set(t.id, mine);
    this.ev.to(t, { type: 'partyInvite', from: s.id, name: s.name });
    this.ev.notify(s, `Convite enviado para ${t.name}.`);
  }

  commandPartyAnswer(s: PlayerShip, fromId: number, accept: boolean) {
    const mine = this.shared.invites.get(s.id), until = mine?.get(fromId);
    mine?.delete(fromId);
    const from = this.shared.players.get(fromId);
    if (until == null || until < this.time || !from || from.kind !== 'player') {
      if (accept) this.ev.notify(s, 'O convite venceu.', 'bad');
      return;
    }
    if (!accept) { this.ev.notify(from, `${s.name} recusou o convite.`); return; }
    if (s.partyId != null) { this.ev.notify(s, 'Saia do seu grupo antes de entrar em outro.', 'bad'); return; }
    let party = from.partyId != null ? this.shared.parties.get(from.partyId) : undefined;
    if (party && party.leader !== from.id) { this.ev.notify(s, 'Quem convidou não lidera mais o grupo.', 'bad'); return; }
    if (party && party.members.length >= PARTY.max) { this.ev.notify(s, 'O grupo ficou cheio.', 'bad'); return; }
    if (!party) {
      party = { id: this.shared.nextPartyId++, leader: from.id, members: [from.id] };
      this.shared.parties.set(party.id, party);
      from.partyId = party.id;
    }
    party.members.push(s.id);
    s.partyId = party.id;
    this.shared.invites.delete(s.id); // entrou: os outros convites caem
    // companheiros que se miravam param de atirar
    for (const m of this.partyOf(s)) {
      const t = m.targetId != null ? this.shared.players.get(m.targetId) : undefined;
      if (t?.kind === 'player' && t.partyId === party.id) { m.targetId = null; m.attacking = false; }
    }
    this.tellParty(party.id, `${s.name} entrou no grupo.`, 'good', s);
    this.ev.notify(s, `Você entrou no grupo de ${from.name}. A recompensa das criaturas é dividida entre quem estiver perto.`, 'good');
  }

  commandPartyLeave(s: PlayerShip) {
    if (s.partyId == null) return;
    this.leaveParty(s, 'saiu do grupo');
    this.ev.notify(s, 'Você saiu do grupo.');
  }

  commandPartyKick(s: PlayerShip, id: number) {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    const t = this.shared.players.get(id);
    if (!party || party.leader !== s.id || !t || t.kind !== 'player' || t.partyId !== party.id || t === s) return;
    this.leaveParty(t, 'foi retirado do grupo');
    this.ev.notify(t, `${s.name} tirou você do grupo.`, 'bad');
  }

  protected leaveParty(s: PlayerShip, why: string) {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    s.partyId = null;
    if (!party) return;
    party.members = party.members.filter((id) => id !== s.id);
    if (party.members.length <= 1) { // sozinho não é grupo
      for (const id of party.members) {
        const m = this.shared.players.get(id);
        if (m?.kind === 'player') { m.partyId = null; this.ev.notify(m, `${s.name} ${why}. O grupo se desfez.`); }
      }
      this.shared.parties.delete(party.id);
      return;
    }
    let text = `${s.name} ${why}.`;
    if (party.leader === s.id) {
      party.leader = party.members[0]!;
      text += ` ${this.shared.players.get(party.leader)?.name ?? '?'} agora lidera o grupo.`;
    }
    this.tellParty(party.id, text);
  }

  /** O grupo de `s` como o cliente vê (undefined fora de grupo). */
  partySnap(s: PlayerShip): PartyMember[] | undefined {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (!party) return undefined;
    return this.partyOf(s).map((m) => ({ id: m.id, n: m.name, c: m.color, lv: m.level, hp: Math.ceil(m.hp), mhp: m.maxHp,
      x: Math.round(m.x), y: Math.round(m.y), lead: m.id === party.leader ? 1 : 0, d: m.dead ? 1 : 0, ...(this.ships.get(m.id) === m ? {} : { o: 1 as const }) }));
  }

  /** Abate de capitão: recompensa pela força do nível da vítima, uma vez a cada PVP.repeatCooldown pelo mesmo adversário. */
  private pruneT = 0;
  /** Esquece os abates que já não contam para o intervalo (uma vez por minuto). */
  protected prunePvp() {
    if (this.time < this.pruneT) return;
    this.pruneT = this.time + 60;
    for (const [k, at] of this.pvpRecent) if (this.time - at >= PVP.repeatCooldown) this.pvpRecent.delete(k);
  }
  protected rewardPvp(killer: PlayerShip, victim: PlayerShip, boarded = false) {
    const key = `${killer.accountId}:${victim.accountId}`, last = this.pvpRecent.get(key);
    this.ev.notify(victim, `Você foi afundado pelo capitão ${killer.name}.`, 'bad');
    if (last != null && this.time - last < PVP.repeatCooldown) {
      this.ev.notify(killer, `Você afundou ${victim.name} de novo. Sem recompensa por enquanto (${Math.ceil((PVP.repeatCooldown - (this.time - last)) / 60)} min).`);
      return;
    }
    this.pvpRecent.set(key, this.time);
    const base = pvpReward(victim.rank), mul = boarded ? BOARD.captain.bonus : 1, r = { gold: Math.round(base.gold * mul), xp: Math.round(base.xp * mul) };
    killer.gold += r.gold;
    killer.pvpKills++;
    this.checkAch(killer);
    this.ev.score?.(killer, LEAGUE.pvp(victim.rank));
    this.ev.notify(killer, `Você afundou o capitão ${victim.name}: ${r.gold} de ouro, ${r.xp} XP.`, 'good');
    this.gainXp(killer, r.xp);
    this.ev.progress(killer);
  }

  /**
   * Recompensa de uma criatura. Normal: tudo para quem afundou (ou, se ninguém, para quem mais bateu).
   * Chefão: ouro e XP divididos pelo dano de cada um (mínimo BOSS_SHARE_MIN), e cada um rola o saque.
   */
  protected rewardMonster(s: NpcShip, killer: PlayerShip | undefined, boarded = false) {
    const def = s.def;
    const shares = new Map<PlayerShip, number>();
    /** quem rola o saque (no chefão, todos) */
    let looter: PlayerShip | null = null;
    const present = (id: number) => { const p = this.ships.get(id); return p?.kind === 'player' ? p : undefined; };
    if (splitReward(def)) {
      const total = [...s.dmgBy.values()].reduce((a, b) => a + b, 0);
      for (const [id, dmg] of s.dmgBy) {
        const p = present(id);
        if (p && total > 0 && dmg / total >= BOSS_SHARE_MIN) shares.set(p, dmg);
      }
      const sum = [...shares.values()].reduce((a, b) => a + b, 0);
      for (const [p, dmg] of shares) shares.set(p, dmg / sum);
    } else {
      let who = killer;
      if (!who) {
        const top = [...s.dmgBy].sort((a, b) => b[1] - a[1])[0];
        who = top ? present(top[0]) : undefined;
      }
      if (who) {
        // grupo: quem está perto divide, com bônus por companheiro
        const crew = this.partyOf(who).filter((p) => !p.dead && this.ships.get(p.id) === p && dist(p, s) <= PARTY.shareRange);
        const each = partyShare(crew.length);
        for (const p of crew) shares.set(p, each);
        looter = who;
      }
    }
    // almirante: uma gema melhor vai para quem mais bateu, e o último disparo rende uma parte a mais do prêmio
    const top = def.admiral ? [...shares].sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;
    if (def.admiral && killer && present(killer.id)) shares.set(killer, (shares.get(killer) ?? 0) + ADMIRAL.lastShot);
    const full = boarded && !def.admiral; // pirata comum tomado: saque em dobro
    const mul = full ? BOARD.bonus : boarded ? BOARD.admiral.bonus : 1; // navio tomado: o porão inteiro (o do almirante se divide)
    const gold = Math.floor(rand(def.gold[0], def.gold[1] + 1) * mul * this.shared.goldMul);
    const xp = Math.floor(rand(def.xp[0], def.xp[1] + 1) * mul);
    const made = { gold: 0, dobrao: 0 }; // o que esta caça rendeu, para o pedágio dos fortes
    for (const [p, share] of shares) {
      const g = Math.max(1, Math.round(gold * share * (1 + p.bonus.gold))), x = Math.max(1, Math.round(xp * share * (1 + p.bonus.xp + p.bat.xp)));
      const tax = this.shared.clanTax?.(p.accountId, g) ?? 0;
      p.gold += g - tax; made.gold += g;
      const parts = [`${g - tax} de ouro${tax ? ` (+${tax} ao cofre do clã)` : ''}`, `${x} XP`];
      for (const drop of full ? [...def.loot, ...def.loot] : def.loot) {
        if (looter && p !== looter) break;
        if (Math.random() >= drop.chance * (1 + p.bonus.loot)) continue;
        const qty = Math.min(Math.floor(rand(drop.min, drop.max + 1)), MAX_STOCK - p.stock[drop.item]);
        if (qty <= 0) continue;
        p.stock[drop.item] += qty;
        parts.push(`${qty} ${STOCK_NAME[drop.item][qty === 1 ? 0 : 1]}`);
      }
      if (def.pearls) parts.push(this.addPearls(p, Math.max(1, Math.round(rand(def.pearls[0], def.pearls[1]) * share * mul * (1 + p.bonus.pearls))))); // também se dividem
      const metal = SALVAGE[s.type];
      if (metal) for (const k of ['sucata', 'dobrao'] as const) { const r = metal[k]; if (!r) continue; const n = Math.max(1, Math.round(rand(r[0], r[1]) * share * mul)); parts.push(this.addCoins(p, k, n)); if (k === 'dobrao') made.dobrao += n; }
      // carta náutica: na caça de nível 10 em diante, às vezes, para quem saqueia
      if (p === looter && !def.fort && def.power >= CARTAS.minLevel && p.level >= CARTAS.minLevel && p.pieces.naufragios < MAX_PIECES && Math.random() < CARTAS.hunt) {
        p.pieces.naufragios++; parts.push(`1 carta náutica (${p.pieces.naufragios}/${piecesNeeded('naufragios')})`);
      }
      const coin = MAPS[def.sea ?? this.map.key].coin;
      const prey = def.element ? factionHunting(def.element) : null;
      const coinMul = (full ? 2 : 1) * (prey ? 1 + REP.coin[repTier(p.rep[prey] ?? 0)] : 1);
      if (def.coin && coin) parts.push(this.addCoins(p, coin, Math.floor(rand(def.coin[0], def.coin[1] + 1) * coinMul)));
      if (prey) parts.push(this.addRep(p, prey, REP.perKill(def.power)));
      // fichas de festa: o Kraken paga a todos; na Maré Dourada, às vezes, quem saqueia
      let flakes = 0; // moedas da temporada nesta caçada
      if (def.season && this.shared.season) { flakes = Math.floor(rand(SEASON.boss[0], SEASON.boss[1] + 1)); parts.push(this.addCoins(p, SEASONS[this.shared.season].coin, flakes)); }
      else if (def.event) parts.push(this.addCoins(p, 'ficha', Math.floor(rand(FESTA.kraken[0], FESTA.kraken[1] + 1))));
      else if (this.shared.goldMul > 1 && p === looter && !def.fort && Math.random() < FESTA.tide) parts.push(this.addCoins(p, 'ficha', 1));
      // temporada: quem saqueia pode levar a moeda dela (mais chance nas presas de nível alto)
      if (this.shared.season && !def.season && !def.fort && p === looter && Math.random() < SEASON.drop + SEASON.dropPerLevel * def.power) {
        const n = 1 + Math.floor(def.power / 20);
        parts.push(this.addCoins(p, SEASONS[this.shared.season].coin, n)); flakes += n;
      }
      if (def.season && this.shared.season && Math.random() < 0.1) { const got = this.addDesign(p, SEASONS[this.shared.season].design); if (got) parts.push(got); }
      { // gemas: chefões e almirantes dão uma a cada um; o resto, às vezes, a quem saqueia
        const gem = splitReward(def) ? this.randomGem(p, GEM.drop(def.power) + (Math.random() < GEM.bossUp ? 1 : 0))
          : p === looter && !def.fort && Math.random() < (def.pirate ? GEM.pirate : GEM.creature(def.power)) ? this.randomGem(p, GEM.drop(def.power)) : null;
        if (gem) parts.push(gem);
      }
      if (def.admiral && Math.random() < RAID.medalDrop && p.stock.medalhao < MAX_STOCK) { p.stock.medalhao++; parts.push('1 Medalhão do Motim'); }
      { // designs: o superchefe do raide (garantido para quem mais bateu) e os almirantes
        const dz: DesignKey | null = s.type === 'rei_motim' ? 'motim' : def.admiral ? 'capitania' : null;
        const best = [...shares].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (dz && (Math.random() < DESIGN_DROP[dz as keyof typeof DESIGN_DROP] || (dz === 'motim' && p === best))) { const got = this.addDesign(p, dz); if (got) parts.push(got); }
      }
      if (p === top) {
        const got = this.randomGem(p, GEM.drop(def.power) + 1);
        if (got) parts.push(got);
      }
      if (def.admiral && p === killer) parts.push(`último disparo: +${Math.round(ADMIRAL.lastShot * 100)}% do prêmio`);
      this.ev.notify(p, `${p === looter || !looter ? (boarded && p === looter ? 'Porão tomado' : 'Saque') : 'Parte do grupo'}: ${parts.join(', ')}.`, 'good');
      this.missionProgress(p, s, boarded && p === (looter ?? killer));
      if (isBeast(def)) this.tutorStep(p, 'afundar');
      this.dailyStep(p, (g) => (g.kind === 'beast' ? g.monster === s.type : g.kind === 'pirate' ? !!def.pirate && !s.merc && g.sea === this.map.key : g.kind === 'board' && boarded && p === (looter ?? killer)));
      if (!def.fort && !s.merc) {
        this.seasonStep(p, def.pirate ? 'pirate' : 'beast');
        if (def.pirate && boarded && p === (looter ?? killer)) this.seasonStep(p, 'board');
      }
      if (flakes) this.seasonStep(p, 'coin', flakes);
      if (def.season) this.seasonStep(p, 'boss');
      p.ach.by[s.type] = (p.ach.by[s.type] ?? 0) + 1;
      if (!def.fort) this.bumpAch(p, def.admiral ? 'almirantes' : def.boss || def.event ? 'chefoes' : def.pirate ? 'piratas' : 'criaturas');
      if (splitReward(def)) this.ev.score?.(p, def.admiral ? LEAGUE.admiral : LEAGUE.boss);
      this.testStep(p, (g) => g.kind === 'sink' && g.monster === s.type);
      this.gainXp(p, x); // depois do saque, para o aviso de nível novo aparecer por último
      this.ev.progress(p);
    }
    if (made.gold && this.map.persistent) this.shared.fortToll?.(this.map.key, made.gold, made.dobrao);
    if (splitReward(def)) {
      const who = [...shares.keys()].map((p) => p.name);
      this.ev.broadcast({ type: 'announce', kind: 'good',
        text: who.length ? `${withArticle(def.name)} afundou! Glória a ${who.join(', ')}.` : `${withArticle(def.name)} afundou.` });
    }
    s.dmgBy.clear();
  }

  /** Soma experiência e sobe de nível. Na porta de um Teste de Ascensão a barra trava: o que passar dela não conta. */
  protected gainXp(s: PlayerShip, amount: number) {
    const tests = s.missions.tests ?? 0, was = openTest(s.xp, tests);
    s.xp = Math.min(s.xp + amount, xpCap(tests));
    if (s.clanId != null && amount > 0) this.ev.clanXp?.(s, amount);
    this.levelUp(s);
    const test = openTest(s.xp, tests);
    if (test && !was) {
      s.missions.prog = test.goals.map(() => 0); s.missions.foc = 'teste';
      this.ev.notify(s, `Teste de Ascensão: ${test.name}! ${test.goals.map(testGoalText).join(' e ')} para chegar ao nível ${test.level}.`, 'good');
    }
  }

  /** Conta um passo do Teste de Ascensão aberto. Cumprido, paga o prêmio e sobe de nível na hora, onde o capitão estiver. */
  protected testStep(s: PlayerShip, match: (g: TestGoal) => boolean) {
    const test = openTest(s.xp, s.missions.tests);
    if (!test) return;
    const prog = testProgress(test, s.missions), before = prog.join();
    test.goals.forEach((g, i) => { if (match(g)) prog[i] = Math.min(g.count, prog[i]! + 1); });
    if (prog.join() === before) return;
    s.missions.prog = prog;
    if (test.goals.some((g, i) => prog[i]! < g.count)) return;
    s.missions.tests = (s.missions.tests ?? 0) + 1; s.missions.prog = [];
    s.gold += test.reward.gold;
    this.ev.notify(s, `Teste de Ascensão vencido: ${test.name}! ${test.reward.gold} de ouro, ${this.addPearls(s, test.reward.pearls)}.`, 'good');
    this.levelUp(s);
    this.ev.progress(s);
  }

  /** Nível novo pela experiência: o que ele abre. */
  protected levelUp(s: PlayerShip) {
    const level = playerLevel(s.xp, s.missions.tests), old = s.level;
    if (level === old) return;
    const opens: string[] = [];
    for (let l = old + 1; l <= level; l++) opens.push(...unlocksAt(l));
    s.level = level; s.rank = rankFor(level);
    this.refreshStats(s);
    this.ev.notify(s, `Nível ${level}!${opens.length ? ` Agora abertos: ${opens.join(', ')}.` : ''}`, 'good');
    this.checkAch(s);
  }
}
