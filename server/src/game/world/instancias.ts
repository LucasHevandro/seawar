// Passagens entre mares e mapas bônus: Coração das Brumas, raides e arenas.
import {
  BONUS_MAPS, BONUS_RULES, CARTAS, DESIGN_DROP, LEAGUE, MAPS, MAX_STOCK, RAID, arrivalAt, bonusName, passageAt, pieceOf, seaBlock, seaName, type BonusMapKey,
  type DesignKey, type RunSnap,
} from '@seawar/shared';
import { DT, STOCK_NAME, cap, dist, rand, type PlayerShip } from './comum.ts';
import { Inimigos } from './inimigos.ts';

export abstract class Instancias extends Inimigos {

  // ---------- passagens entre mares ----------
  /** Encostado na borda, o capitão pede para viajar ao mar vizinho: precisa de nível e estar fora de combate. */
  commandCross(s: PlayerShip) {
    if (s.dead) return;
    const g = passageAt(this.map, s);
    if (!g) { this.ev.notify(s, 'Para viajar, encoste na borda do mar que leva a outro mapa.', 'bad'); return; }
    const why = seaBlock(g.to, s.level)
      ?? (s.combatT > 0 ? 'Em combate não dá para viajar: espere o canhoneio acabar.' : null);
    if (why) { this.ev.notify(s, why, 'bad'); return; }
    s.attacking = false; s.targetId = null;
    this.ev.travel?.(s, g.to, arrivalAt(this.map, g, s));
  }

  /** Por que o líder não pode abrir este mapa bônus agora (null = pode). Não gasta nada. */
  bonusBlock(s: PlayerShip, key: BonusMapKey): string | null {
    const def = BONUS_MAPS[key];
    if (!this.map.persistent || s.dead) return `Você já está numa expedição.`;
    if (s.combatT > 0) return 'Em combate não dá para partir: espere o canhoneio acabar.';
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (party && !def.solo && party.leader !== s.id) return `Só o líder do grupo abre ${bonusName(key)}.`;
    if (s.level < def.minLevel) return `${cap(bonusName(key))} é para capitães a partir do nível ${def.minLevel}.`;
    if (def.minCrew) {
      const here = this.partyOf(s).filter((m) => m === s || (this.ships.get(m.id) === m && !m.dead && m.combatT <= 0 && m.level >= def.minLevel)).length;
      if (here < def.minCrew) return `${cap(bonusName(key))} é um mapa de grupo: pede ${def.minCrew} capitães do grupo neste mar, fora de combate, nível ${def.minLevel}+ (agora: ${here}).`;
    }
    if (s.missions.runs?.[key]) return null; // retoma a que ficou no meio: já está paga
    if ('ticket' in def.cost) {
      if (s.stock.bilhete <= 0) return 'Você precisa de um Bilhete das Brumas (à venda na loja).';
    } else if (s.pieces[pieceOf(key)] < def.cost.pieces) {
      return pieceOf(key) === 'naufragios' ? `Faltam cartas náuticas: você tem ${s.pieces.naufragios}/${def.cost.pieces}. Elas vêm da caça nos mares de nível ${CARTAS.minLevel} em diante e dos brilhos.`
        : `Faltam peças: você tem ${s.pieces[key]}/${def.cost.pieces} do mapa ${bonusName(key, 'do')}. Elas vêm dos brilhos no mar.`;
    }
    return null;
  }

  /** O líder abre o mapa bônus: paga o bilhete ou as peças e devolve quem vai junto (o grupo que está neste mar). */
  bonusCrew(s: PlayerShip, key: BonusMapKey = 'coracao'): PlayerShip[] | null {
    const def = BONUS_MAPS[key], why = this.bonusBlock(s, key);
    if (why) { this.ev.notify(s, why, 'bad'); return null; }
    const ready = (m: PlayerShip) => m === s || (this.ships.get(m.id) === m && !m.dead && m.combatT <= 0 && m.level >= def.minLevel);
    const group = def.solo ? [s] : this.partyOf(s), crew = group.filter(ready);
    for (const m of group) {
      if (!ready(m)) this.ev.notify(m, `${s.name} abriu ${bonusName(key)}, mas só entra quem está no mesmo mar, fora de combate, e tem nível ${def.minLevel}+.`, 'bad');
    }
    if (s.missions.runs?.[key]) return crew;
    if ('ticket' in def.cost) s.stock.bilhete--;
    else s.pieces[pieceOf(key)] -= def.cost.pieces;
    this.ev.progress(s);
    return crew;
  }

  /** Usa um Medalhão do Motim num mar permanente e leva o capitão à Baía do Motim. */
  commandRaid(s: PlayerShip) {
    const m = MAPS.motim;
    if (s.dead || !this.map.persistent || this.map.raid) { this.ev.notify(s, 'O medalhão só vale em mar aberto, fora das expedições.', 'bad'); return; }
    if (s.combatT > 0) { this.ev.notify(s, 'Em combate não dá para partir: espere o canhoneio acabar.', 'bad'); return; }
    if (s.level < m.minLevel) { this.ev.notify(s, `${seaName('motim', 'O')} é para capitães a partir do nível ${m.minLevel}.`, 'bad'); return; }
    if (s.stock.medalhao <= 0) { this.ev.notify(s, 'Você precisa de um Medalhão do Motim (loja, Loja da Fenda ou almirantes).', 'bad'); return; }
    if (!this.ev.travel) return;
    s.stock.medalhao--;
    this.ev.notify(s, `Medalhão aceito: rumo ${seaName('motim', 'ao')}. A cada ${RAID.quota} amotinados afundados o Capitão Motineiro aparece.`, 'good');
    this.ev.progress(s);
    this.ev.travel(s, 'motim', m.spawn);
  }

  /** Pedido de entrar, sair (na expedição) ou cancelar a contagem. */
  commandBonus(s: PlayerShip, action: 'enter' | 'leave' | 'cancel', key: BonusMapKey = 'coracao') {
    if (action === 'cancel') {
      if (s.bonusCd) { s.bonusCd = null; this.ev.notify(s, 'Contagem cancelada.'); }
      return;
    }
    if (s.bonusCd) { this.ev.notify(s, `Contagem em andamento: ${Math.ceil(s.bonusCd.t)}s.`, 'bad'); return; }
    const n = BONUS_RULES.countdown;
    if (action === 'leave') {
      const def = this.bonusDef;
      if (!def || s.dead) return;
      s.bonusCd = { k: 'sair', m: def.key, t: n };
      this.ev.notify(s, `Deixando ${bonusName(def.key)} em ${n}s.`);
      return;
    }
    const why = this.bonusBlock(s, key);
    if (why) { this.ev.notify(s, why, 'bad'); return; }
    const def = BONUS_MAPS[key];
    s.bonusCd = { k: 'entrar', m: key, t: n };
    this.ev.notify(s, `${def.name}: partida em ${n}s. Fique fora de combate.`, 'good');
    if (!def.solo) for (const m of this.partyOf(s)) {
      if (m !== s && this.ships.get(m.id) === m) this.ev.notify(m, `${s.name} parte para ${bonusName(key)} em ${n}s: quem estiver neste mar, fora de combate, vai junto.`, 'good');
    }
  }

  /** Conta a partida ou a saída. Devolve true se o navio deixou este mar. */
  protected tickBonusCd(s: PlayerShip): boolean {
    const c = s.bonusCd!, def = BONUS_MAPS[c.m];
    if (s.dead) { s.bonusCd = null; return false; }
    if (c.k === 'entrar' && s.combatT > 0) {
      s.bonusCd = null;
      this.ev.notify(s, `Você entrou em combate: a partida para ${bonusName(c.m)} foi cancelada.`, 'bad');
      return false;
    }
    c.t -= DT;
    if (c.t > 0) return false;
    s.bonusCd = null;
    if (c.k === 'sair') {
      this.ev.notify(s, `Você deixou ${bonusName(c.m)}.`);
      this.ev.exit?.(s);
      return true;
    }
    const crew = this.bonusCrew(s, c.m);
    if (!crew || !this.ev.enterBonus) return false;
    this.ev.enterBonus(s, crew, c.m);
    return true;
  }

  /** O progresso salvo de quem abriu a expedição: ondas vencidas e tempo que resta. */
  private saveRun(s: PlayerShip) {
    const r = this.run!;
    s.missions.runs = { ...s.missions.runs, [this.bonusDef!.key]: { w: r.st === 'onda' ? r.wave - 1 : r.wave, t: Math.max(1, Math.floor(r.t)) } };
    this.ev.progress(s);
  }
  private forgetRun(s: PlayerShip) {
    if (!s.missions.runs?.[this.bonusDef!.key]) return;
    const { [this.bonusDef!.key]: _gone, ...rest } = s.missions.runs;
    s.missions.runs = rest;
    this.ev.progress(s);
  }
  /**
   * Um capitão está deixando a expedição em andamento. Quem a abriu guarda o progresso, menos se afundou
   * ou se o grupo continua lá dentro: aí ela segue com eles, e guardar também renderia dois baús pelo mesmo mapa.
   */
  protected quitRun(s: PlayerShip) {
    const r = this.run!, def = this.bonusDef;
    if (!def || r.owner !== s.accountId || r.st === 'vitoria' || r.st === 'derrota') return;
    if (s.dead) { this.forgetRun(s); return; }
    if (this.crewHere().some((p) => p !== s && !p.dead)) {
      this.forgetRun(s);
      this.ev.notify(s, 'A expedição continua com o seu grupo. Para entrar de novo, abra outra.');
      return;
    }
    this.saveRun(s);
    this.ev.notify(s, `Expedição salva (${s.missions.runs![def.key]!.w}/${def.waves.length} ondas vencidas): ${bonusName(def.key)} espera por você, sem pagar de novo.`, 'good');
  }

  /** Começa a expedição com estes capitães (já presos a este mar), ou retoma a que `owner` deixou no meio. */
  startRun(crew: PlayerShip[], owner = crew[0]!) {
    const def = this.bonusDef!, saved = owner.missions.runs?.[def.key];
    this.run = { wave: saved?.w ?? 0, st: 'pausa', next: 5, t: saved?.t ?? def.timeLimit, owner: owner.accountId, crew: new Set(crew.map((s) => s.id)),
      scale: 1 + BONUS_RULES.hpPerExtra * (crew.length - 1), endT: 0 };
    this.saveRun(owner); // desde já: se o servidor cair, o mapa pago não se perde
    if (saved) {
      for (const s of crew) this.ev.notify(s, `${def.name}: expedição retomada, com ${saved.w}/${def.waves.length} ondas vencidas. Restam ${Math.ceil(saved.t / 60)} minutos.`, 'good');
      return;
    }
    for (const s of crew) {
      this.ev.notify(s, `${def.name}: ${def.waves.length} ondas e um baú no fim. ${def.solo ? 'Você tem' : 'Vocês têm'} ${def.timeLimit / 60} minutos.`, 'good');
    }
  }

  protected crewHere() {
    return [...this.ships.values()].filter((o): o is PlayerShip => o.kind === 'player');
  }

  protected tickRun() {
    const r = this.run;
    if (!r) return;
    const def = this.bonusDef!, crew = this.crewHere();
    if (r.st === 'vitoria' || r.st === 'derrota') {
      r.endT -= DT;
      if (r.endT <= 0) { r.endT = Infinity; for (const p of crew) this.ev.exit?.(p); }
      return;
    }
    r.t -= DT;
    if (r.t <= 0) { this.endRun(false, `O tempo acabou: ${bonusName(def.key)} engoliu a expedição.`); return; }
    if (!crew.some((p) => !p.dead)) { this.endRun(false, `Toda a frota afundou ${bonusName(def.key, 'no')}.`); return; }
    if (r.st === 'pausa') {
      r.next -= DT;
      if (r.next <= 0) this.spawnWave();
    } else if (![...this.ships.values()].some((o) => o.kind === 'npc' && !o.dead)) {
      const wc = def.waveCoin;
      if (r.wave >= def.waves.length) { // a última onda também paga, junto do baú
        if (wc) for (const p of crew) if (!p.dead) this.ev.notify(p, `Onda ${r.wave} vencida! +${this.addCoins(p, wc.key, wc.n)}.`, 'good');
        this.endRun(true);
        return;
      }
      r.st = 'pausa'; r.next = def.pause ?? BONUS_RULES.pause;
      const owner = crew.find((p) => p.accountId === r.owner);
      if (owner) this.saveRun(owner);
      for (const p of crew) {
        const got = wc && !p.dead ? ` +${this.addCoins(p, wc.key, wc.n)}.` : '';
        this.ev.notify(p, `Onda ${r.wave} vencida!${got} A próxima vem em ${r.next}s.`, 'good');
        if (got) this.ev.progress(p);
      }
    }
  }

  protected spawnWave() {
    const r = this.run!, def = this.bonusDef!;
    r.wave++; r.st = 'onda';
    const wave = def.waves[r.wave - 1]!, c = this.map.spawn;
    for (const [type, n] of wave.monsters) {
      for (let i = 0; i < n; i++) {
        let p = { x: c.x + 800, y: c.y };
        for (let k = 0; k < 50; k++) { // em volta do centro, fora dos rochedos
          const a = rand(0, Math.PI * 2), d = rand(700, 1000);
          const q = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
          if (q.x < 120 || q.y < 120 || q.x > this.map.w - 120 || q.y > this.map.h - 120) continue;
          if (this.map.islands.some((is) => dist(q, is) < is.r + 60)) continue;
          p = q; break;
        }
        const m = this.spawnMonster(type, p);
        m.hp = m.maxHp = Math.round(m.def.hp * r.scale);
      }
    }
    for (const p of this.crewHere()) this.ev.notify(p, `Onda ${r.wave}/${def.waves.length}: ${wave.name}.`, 'bad');
  }

  /** Fim da expedição. Vitória: cada capitão presente abre o baú. */
  protected endRun(win: boolean, text?: string) {
    const r = this.run!, def = this.bonusDef!;
    r.st = win ? 'vitoria' : 'derrota';
    r.endT = BONUS_RULES.exitDelay;
    for (const p of this.crewHere()) if (p.accountId === r.owner) this.forgetRun(p);
    for (const o of [...this.ships.values()]) if (o.kind === 'npc') this.removeShip(o.id);
    for (const p of this.crewHere()) {
      p.bonusCd = null;
      if (!win) { this.ev.notify(p, `${text ?? 'A expedição falhou.'} Voltando ao mar.`, 'bad'); continue; }
      const c = def.chest, gold = Math.floor(rand(c.gold[0], c.gold[1] + 1)), xp = Math.floor(rand(c.xp[0], c.xp[1] + 1));
      p.gold += gold;
      const parts = [`${gold} de ouro`, `${xp} XP`];
      for (const drop of c.items) {
        if (Math.random() >= drop.chance) continue;
        const qty = Math.min(Math.floor(rand(drop.min, drop.max + 1)), MAX_STOCK - p.stock[drop.item]);
        if (qty <= 0) continue;
        p.stock[drop.item] += qty;
        parts.push(`${qty} ${STOCK_NAME[drop.item][qty === 1 ? 0 : 1]}`);
      }
      parts.push(this.addPearls(p, Math.floor(rand(c.pearls[0], c.pearls[1] + 1))));
      for (const [lvl, chance] of c.gems ?? [[2, 1], [1, 1]]) { const gem = Math.random() < chance ? this.randomGem(p, lvl) : null; if (gem) parts.push(gem); }
      for (const { key, n } of c.coins ?? []) parts.push(this.addCoins(p, key, Math.floor(rand(n[0], n[1] + 1))));
      const dz: DesignKey | null = def.key === 'abismo' ? 'abismo' : def.key === 'fenda' ? 'brasa' : null;
      if (dz && Math.random() < DESIGN_DROP[dz as keyof typeof DESIGN_DROP]) { const got = this.addDesign(p, dz); if (got) parts.push(got); }
      this.ev.notify(p, `${def.win} Baú: ${parts.join(', ')}.`, 'good');
      this.ev.score?.(p, LEAGUE.bonus);
      this.bumpAch(p, 'expedicoes');
      this.testStep(p, (g) => g.kind === 'bonus' && g.map === def.key);
      this.gainXp(p, xp);
      this.ev.progress(p);
    }
  }

  /** Placar da expedição para o cliente. */
  runSnap(): RunSnap | undefined {
    const r = this.run, def = this.bonusDef;
    if (!r || !def) return undefined;
    const wave = def.waves[Math.max(0, r.wave - 1)]!;
    return { k: def.key, wave: r.wave, waves: def.waves.length, name: r.wave ? wave.name : 'Preparem-se',
      left: [...this.ships.values()].filter((o) => o.kind === 'npc' && !o.dead).length,
      t: Math.max(0, Math.ceil(r.t)), next: r.st === 'pausa' ? Math.ceil(r.next) : r.st === 'onda' ? 0 : Math.ceil(r.endT), st: r.st };
  }
}
