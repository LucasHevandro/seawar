// Oficina do navio, conquistas, oficiais, troféus, expedições, designs e o Caldeirão.
import {
  ACH_KEYS, BONUS_MAPS, CAPTAINS, CAULDRON, CAULDRON_ELITE, CREW, DECK, DECKS, DESIGNS, EXPEDITIONS, GEM, GEMS, GEM_KEYS, GEM_SLOTS, gemFusePrice, mulPrice, HIRE, HIRES, MAX_PIECES, MAX_STOCK,
  PETS, PIECES, PIECE_KINDS, TROPHIES, achDef, bonusName, cauldronCost, gemId, gemName, isAchKey, isCaptainKey, isDeckKey, isDesignKey, isExpeditionKey,
  isGemKey, isHireKey, isPetKey, isPieceKey, isTrophyKey, parseGem, pieceUpCost, piecesNeeded, priceWith, rollCauldron, shelvesFor, slotUpCost, swapDesign,
  tripHours, trophyUnlocked, type AchMeasure, type AchStat, type CauldronPrize, type CauldronPrizeKey, type DesignKey, type GemId, type GemKey,
  type Hires,
} from '@seawar/shared';
import { DT, STOCK_NAME, rand, type PlayerShip } from './comum.ts';
import { Tesouros } from './tesouros.ts';

export abstract class Oficina extends Tesouros {

  // ---------- oficina: conveses, gemas e mascotes ----------
  protected addGem(p: PlayerShip, k: GemKey, lvl: number) {
    const id = gemId(k, lvl), have = p.ws.bag[id] ?? 0;
    if (have >= GEM.maxBag) return null;
    p.ws.bag[id] = have + 1;
    return `gema ${gemName(id)}`;
  }
  protected randomGem(p: PlayerShip, lvl: number) { return this.addGem(p, GEM_KEYS[Math.floor(Math.random() * GEM_KEYS.length)]!, lvl); }
  commandWorkshop(s: PlayerShip, msg: { action: string; deck?: unknown; slot?: unknown; piece?: unknown; gem?: unknown; id?: unknown; n?: unknown; pet?: unknown }) {
    if (s.dead) return;
    const w = s.ws, no = (t: string) => { this.ev.notify(s, t, 'bad'); };
    const done = (t?: string) => { this.refreshStats(s); if (t) this.ev.notify(s, t, 'good'); this.ev.progress(s); };
    // mascote sobe e desce em qualquer lugar
    if (msg.action === 'petUse') {
      if (!isPetKey(msg.pet) || !w.pets.includes(msg.pet)) return;
      w.on = msg.pet; return done(`${PETS[msg.pet].name} a bordo.`);
    }
    if (msg.action === 'petOff') { w.on = null; return done(); }
    const slot = Math.floor(Number(msg.slot));
    switch (msg.action) {
      case 'slotUp': {
        if (!isDeckKey(msg.deck) || !(slot >= 0 && slot < DECK.slots)) return;
        const cur = w.slots[msg.deck][slot]!, c = slotUpCost(cur);
        if (!c) return no('Esse encaixe já está no nível máximo.');
        if (s.level < c.level) return no(`O encaixe nível ${cur + 1} pede capitão nível ${c.level}.`);
        if (s.gold < c.gold) return no(`Ouro insuficiente: custa ${c.gold}.`);
        if (s.crystals < c.crystals) return no(`Cristais insuficientes: custa ${c.crystals}.`);
        s.gold -= c.gold; s.crystals -= c.crystals; w.slots[msg.deck][slot] = cur + 1;
        return done(`${DECKS[msg.deck].name}: encaixe ${slot + 1} ${cur ? `no nível ${cur + 1}` : 'aberto'}.`);
      }
      case 'pieceBuy': {
        if (!isPieceKey(msg.piece)) return;
        if (w.pieces[msg.piece]) return no('Você já tem essa peça. Suba o nível dela.');
        const price = priceWith(DECK.pieceGold, s.bonus);
        if (s.gold < price) return no(`Ouro insuficiente: custa ${price}.`);
        s.gold -= price; w.pieces[msg.piece] = 1;
        return done(`Peça comprada: ${PIECES[msg.piece].name}. Encaixe no ${DECKS[PIECES[msg.piece].deck].name}.`);
      }
      case 'pieceUp': {
        if (!isPieceKey(msg.piece)) return;
        const cur = w.pieces[msg.piece] ?? 0, c = pieceUpCost(cur);
        if (!cur) return no('Compre a peça primeiro.');
        if (!c) return no('Essa peça já está no nível máximo.');
        if (s.gold < c.gold) return no(`Ouro insuficiente: custa ${c.gold}.`);
        if (s.crystals < c.crystals) return no(`Cristais insuficientes: custa ${c.crystals}.`);
        s.gold -= c.gold; s.crystals -= c.crystals; w.pieces[msg.piece] = cur + 1;
        return done(`${PIECES[msg.piece].name} subiu para o nível ${cur + 1}.`);
      }
      case 'pieceFit': case 'pieceUnfit': {
        if (!isDeckKey(msg.deck) || !(slot >= 0 && slot < DECK.slots)) return;
        const d = msg.deck;
        if (msg.action === 'pieceUnfit') { w.fit[d][slot] = null; return done(); }
        if (!isPieceKey(msg.piece) || !w.pieces[msg.piece]) return;
        if (PIECES[msg.piece].deck !== d) return no(`${PIECES[msg.piece].name} não encaixa no ${DECKS[d].name}.`);
        if (!w.slots[d][slot]) return no('Abra o encaixe primeiro.');
        const was = w.fit[d].indexOf(msg.piece);
        if (was >= 0) w.fit[d][was] = null; // mudar de encaixe no mesmo convés
        w.fit[d][slot] = msg.piece;
        return done();
      }
      case 'gemBuy': {
        if (!isGemKey(msg.gem)) return;
        const id = gemId(msg.gem, 1), n = msg.n === undefined ? 1 : Number(msg.n), have = w.bag[id] ?? 0;
        if (!GEM.packs.includes(n)) return;
        if (have + n > GEM.maxBag) return no('Você já tem gemas demais dessa.');
        if (!this.pay(s, { pearls: GEM.pearls * n })) return;
        w.bag[id] = have + n;
        return done(`Você comprou: ${n}× ${gemName(id)}.`);
      }
      case 'gemFuse': {
        const g = parseGem(msg.id);
        if (!g) return;
        const id = gemId(g.k, g.lvl);
        if (g.lvl >= GEM.maxLevel) return no('Essa gema já está no nível máximo.');
        if (g.lvl >= GEM.highLevel && s.level < GEM.highPlayer) return no(`Gemas acima do nível ${GEM.highLevel} pedem capitão nível ${GEM.highPlayer}.`);
        if ((w.bag[id] ?? 0) < GEM.fuse) return no(`Fundir pede ${GEM.fuse} gemas iguais guardadas.`);
        const next = gemId(g.k, g.lvl + 1), want = msg.n === undefined ? 1 : Math.floor(Number(msg.n));
        if (!(want >= 1)) return;
        const n = Math.min(want, Math.floor(w.bag[id]! / GEM.fuse), GEM.maxBag - (w.bag[next] ?? 0)); // várias de uma vez
        if (n < 1) return no('Você já tem gemas demais do nível seguinte.');
        if (!this.pay(s, mulPrice(gemFusePrice(g.lvl), n))) return;
        w.bag[id] = w.bag[id]! - GEM.fuse * n;
        if (!w.bag[id]) delete w.bag[id];
        w.bag[next] = (w.bag[next] ?? 0) + n;
        return done(`Fundiu ${GEM.fuse * n} gemas: ${n}× ${gemName(next)}.`);
      }
      case 'gemFit': case 'gemUnfit': {
        const arr = w.ship, type = GEM.slots[slot];
        if (!type) return;
        const back = (id: GemId | null) => { if (id) w.bag[id] = (w.bag[id] ?? 0) + 1; };
        if (msg.action === 'gemUnfit') { back(arr[slot]!); arr[slot] = null; return done(); }
        const g = parseGem(msg.id);
        if (!g) return;
        const id = gemId(g.k, g.lvl);
        if (!w.bag[id]) return no('Essa gema não está guardada.');
        if (GEMS[g.k].slot !== type) return no(`${GEMS[g.k].name} só cabe em encaixe de ${GEM_SLOTS[GEMS[g.k].slot]}.`);
        w.bag[id]! -= 1;
        if (!w.bag[id]) delete w.bag[id];
        back(arr[slot]!);
        arr[slot] = id;
        return done();
      }
      case 'petBuy': {
        if (!isPetKey(msg.pet)) return;
        const d = PETS[msg.pet];
        if (w.pets.includes(msg.pet)) return no(`Você já tem: ${d.name}.`);
        if (s.level < d.level) return no(`${d.name} pede capitão nível ${d.level}.`);
        if (s.pearls < d.pearls) return no(`Faltam ${d.pearls - s.pearls} pérolas.`);
        s.pearls -= d.pearls; w.pets.push(msg.pet); w.on ??= msg.pet;
        return done(`${d.name} agora é seu${w.on === msg.pet ? ' e já está a bordo' : ''}.`);
      }
    }
  }

  // ---------- conquistas ----------
  protected achValue(s: PlayerShip, m: AchMeasure) { return m === 'pvp' ? s.pvpKills : m === 'nivel' ? s.level : s.ach.stats[m]; }
  /** Soma ao contador e confere as conquistas. */
  protected bumpAch(s: PlayerShip, k: AchStat, n = 1) { s.ach.stats[k] += n; this.checkAch(s); }
  /** Paga as conquistas recém-cumpridas (pérolas e, às vezes, um título). */
  checkAch(s: PlayerShip) {
    let any = false;
    for (const k of ACH_KEYS) {
      if (s.ach.done.includes(k)) continue;
      const d = achDef(k);
      if (this.achValue(s, d.measure) < d.goal) continue;
      s.ach.done.push(k); any = true;
      const got = this.addPearls(s, d.pearls);
      this.ev.notify(s, `🏆 Conquista: ${d.name}! +${got}.${d.title ? ` Título liberado: «${d.title}» (Carreira › Conquistas).` : ''}`, 'good');
    }
    if (any) this.ev.progress(s);
  }
  /** Usa o título de uma conquista feita (null = nenhum). */
  commandTitle(s: PlayerShip, key: unknown) {
    if (key == null) { s.ach.title = null; this.ev.progress(s); return; }
    if (!isAchKey(key) || !s.ach.done.includes(key) || !achDef(key).title) { this.ev.notify(s, 'Esse título ainda não é seu.', 'bad'); return; }
    s.ach.title = key;
    this.ev.notify(s, `Título: «${achDef(key).title}».`, 'good');
    this.ev.progress(s);
  }
  /** Contrata (ou renova) um oficial na taverna, pagando em ouro ou pérolas. */
  commandHire(s: PlayerShip, key: unknown, pay: unknown) {
    if (!isHireKey(key)) return;
    const d = HIRES[key], now = this.now(), cur = s.hires[key] ?? 0;
    if (s.level < d.level) { this.ev.notify(s, `O ${d.name} só embarca com capitães a partir do nível ${d.level}.`, 'bad'); return; }
    const aboard = Object.values(s.hires).filter((t) => (t ?? 0) > now).length;
    if (cur <= now && aboard >= HIRE.max) { this.ev.notify(s, `Cabem só ${HIRE.max} oficiais a bordo. Espere um contrato acabar.`, 'bad'); return; }
    if (cur - now > HIRE.hours * 3600e3) { this.ev.notify(s, `O contrato do ${d.name} já está renovado.`, 'bad'); return; }
    if (pay === 'pearls') {
      if (s.pearls < d.pearls) { this.ev.notify(s, `Faltam ${d.pearls - s.pearls} pérolas.`, 'bad'); return; }
      s.pearls -= d.pearls;
    } else {
      if (s.gold < d.gold) { this.ev.notify(s, `Faltam ${d.gold - s.gold} de ouro.`, 'bad'); return; }
      s.gold -= d.gold;
    }
    s.hires[key] = Math.max(now, cur) + HIRE.hours * 3600e3;
    this.refreshStats(s);
    this.ev.notify(s, `${d.name} a bordo${cur > now ? ' (contrato renovado)' : ''} por mais ${HIRE.hours} h.`, 'good');
    this.ev.progress(s);
  }
  // ---------- troféus, Liga de Capitães e designs ----------
  /** Design novo na coleção (null se já tinha). */
  addDesign(p: PlayerShip, k: DesignKey) {
    if (p.designs.owned.includes(k)) return null;
    p.designs.owned.push(k);
    this.ev.notify(p, `🎨 Design novo: ${DESIGNS[k].name}! Use em Navio › Oficina, aba Designs.`, 'good');
    return `o design ${DESIGNS[k].name}`;
  }
  /** Caldeirão das Marés: lances de pérolas por prêmios sorteados. */
  commandCauldron(s: PlayerShip, n: unknown) {
    const no = (t: string) => this.ev.notify(s, t, 'bad');
    const count = n === 10 ? 10 : 1, cost = cauldronCost(count);
    if (s.level < CAULDRON.level) return no(`O caldeirão só aceita capitães a partir do nível ${CAULDRON.level}.`);
    if (s.pearls < cost) return no(`Faltam pérolas: o lance custa ${cost}.`);
    s.pearls -= cost;
    const prizes: CauldronPrize[] = [];
    for (let i = 0; i < count; i++) {
      const k = rollCauldron(Math.random());
      prizes.push({ k, text: this.cauldronPrize(s, k) });
    }
    this.ev.to(s, { type: 'cauldron', prizes });
    this.ev.progress(s);
  }
  protected cauldronPrize(s: PlayerShip, k: CauldronPrizeKey): string {
    const r = (a: number, b: number) => Math.floor(rand(a, b + 1));
    switch (k) {
      case 'ouro': { const g = r(8000, 25000) + s.rank * 600; s.gold += g; return `${g} de ouro`; }
      case 'cristais': { const c = r(3, 8); s.crystals += c; return `${c} cristais`; }
      case 'kit': { const q = Math.min(r(2, 4), MAX_STOCK - s.stock.kit); s.stock.kit += q; return `${q} kits de reparo`; }
      case 'elite': {
        const a = CAULDRON_ELITE[Math.floor(Math.random() * CAULDRON_ELITE.length)]!, q = Math.min(r(400, 800), MAX_STOCK - s.stock[a]);
        s.stock[a] += q; return `${q} ${STOCK_NAME[a][1]}`;
      }
      case 'peca': {
        const open = PIECE_KINDS.filter((m) => s.level >= BONUS_MAPS[m].minLevel && s.pieces[m] < MAX_PIECES);
        if (!open.length) { s.crystals += 4; return '4 cristais (nenhum mapa bônus aberto para o seu nível)'; }
        const m = open[Math.floor(Math.random() * open.length)]!; s.pieces[m]++;
        return `${m === 'naufragios' ? '1 carta náutica' : `1 peça ${bonusName(m, 'do')}`} (${s.pieces[m]}/${piecesNeeded(m)})`;
      }
      case 'gema': return this.randomGem(s, 1) ?? (s.crystals += 3, '3 cristais (a bolsa de gemas está cheia)');
      case 'gema_rara': return this.randomGem(s, 2) ?? (s.crystals += 8, '8 cristais (a bolsa de gemas está cheia)');
      case 'perolas': { s.pearls += 2000; return '2000 pérolas'; }
      case 'design': {
        if (s.designs.owned.includes('espuma_mares')) { s.pearls += CAULDRON.designRefund; return `${CAULDRON.designRefund} pérolas (você já tinha o design Espuma das Marés)`; }
        return this.addDesign(s, 'espuma_mares') ?? 'o design Espuma das Marés';
      }
    }
  }
  commandDesign(s: PlayerShip, key: unknown) {
    if (key !== null && (!isDesignKey(key) || !s.designs.owned.includes(key))) return;
    if (key === s.designs.on || this.fighting(s)) return; // as gemas mudam junto
    swapDesign(s.designs, s.ws, key);
    this.refreshStats(s);
    if (key) this.ev.notify(s, `Design em uso: ${DESIGNS[key].name}.`, 'good');
    this.ev.progress(s);
  }
  /** Põe ou tira um troféu da estante. */
  commandTrophy(s: PlayerShip, key: unknown, on: boolean) {
    if (!isTrophyKey(key)) return;
    const shelf = s.trophies, i = shelf.indexOf(key);
    if (!on) { if (i >= 0) { shelf.splice(i, 1); this.refreshStats(s); this.ev.progress(s); } return; }
    if (i >= 0) return;
    if (!trophyUnlocked(key, { stats: s.ach.stats, pvp: s.pvpKills, level: s.level })) { this.ev.notify(s, `${TROPHIES[key].name}: ainda não liberado. ${TROPHIES[key].desc}`, 'bad'); return; }
    if (shelf.length >= shelvesFor(s.level)) { this.ev.notify(s, `As estantes estão cheias (${shelvesFor(s.level)}). Tire um troféu antes.`, 'bad'); return; }
    shelf.push(key);
    this.refreshStats(s);
    this.ev.notify(s, `${TROPHIES[key].icon} ${TROPHIES[key].name} na estante.`, 'good');
    this.ev.progress(s);
  }
  /** Liga de Capitães: contratar, mandar em expedição e receber na volta. */
  commandCrew(s: PlayerShip, action: unknown, key: unknown, exp?: unknown) {
    if (!isCaptainKey(key) || s.dead) return;
    const d = CAPTAINS[key], m = s.crew[key], no = (t: string) => this.ev.notify(s, t, 'bad');
    if (action === 'recruit') {
      if (m) return;
      if (s.level < d.level) { no(`${d.name} só navega com capitães a partir do nível ${d.level}.`); return; }
      if (d.gold && s.gold < d.gold) { no(`Faltam ${d.gold - s.gold} de ouro.`); return; }
      if (d.pearls && s.pearls < d.pearls) { no(`Faltam ${d.pearls - s.pearls} pérolas.`); return; }
      s.gold -= d.gold ?? 0; s.pearls -= d.pearls ?? 0;
      s.crew[key] = { lvl: 1, xp: 0 };
      this.ev.notify(s, `${d.icon} ${d.name} entrou para a sua Liga de Capitães.`, 'good');
    } else if (action === 'send') {
      if (!m || !isExpeditionKey(exp)) return;
      const e = EXPEDITIONS[exp];
      if (m.trip) { no(`${d.name} já está em viagem.`); return; }
      if (s.level < e.level) { no(`${e.name} pede capitão de nível ${e.level}.`); return; }
      if (m.lvl < e.capLevel) { no(`${e.name} pede ${d.name} no nível ${e.capLevel} (agora ${m.lvl}).`); return; }
      m.trip = { exp, end: this.now() + tripHours(key, exp) * 3600e3 };
      this.ev.notify(s, `${d.name} partiu: ${e.name}, volta em ${tripHours(key, exp)} h.`, 'good');
    } else if (action === 'collect') {
      if (!m?.trip) return;
      if (m.trip.end > this.now()) { no(`${d.name} ainda está em viagem.`); return; }
      const e = EXPEDITIONS[m.trip.exp], mul = 1 + CREW.perLevel * (m.lvl - 1);
      const r = (a: [number, number], extra = 1) => Math.floor(rand(a[0], a[1] + 1) * mul * extra);
      const gold = r(e.gold, d.perk === 'gold' ? 1.3 : 1), loot = d.perk === 'loot' ? 1.3 : 1;
      s.gold += gold;
      const parts = [`${gold} de ouro`];
      if (e.pearls) parts.push(this.addPearls(s, r(e.pearls) + (d.perk === 'pearls' ? 200 : 0)));
      if (e.crystals) parts.push(this.addCrystals(s, r(e.crystals, loot)));
      if (e.coin) parts.push(this.addCoins(s, e.coin.key, r(e.coin.n, loot)));
      for (const it of e.items ?? []) {
        const q = Math.min(r([it.min, it.max], loot), MAX_STOCK - s.stock[it.item]);
        if (q > 0) { s.stock[it.item] += q; parts.push(`${q} ${STOCK_NAME[it.item][q === 1 ? 0 : 1]}`); }
      }
      if (e.piece && Math.random() < e.piece.chance * loot) {
        const { map, n } = e.piece, got = Math.min(n, MAX_PIECES - s.pieces[map]);
        if (got > 0) { s.pieces[map] += got; parts.push(map === 'naufragios' ? `${got} cartas náuticas` : `${got} peças ${bonusName(map, 'do')}`); }
      }
      if (e.gem && Math.random() < e.gem * loot) { const g = this.randomGem(s, 2); if (g) parts.push(g); }
      delete m.trip;
      if (m.lvl < CREW.maxLevel) {
        m.xp += e.xp;
        while (m.xp >= CREW.xpPerLevel && m.lvl < CREW.maxLevel) { m.xp -= CREW.xpPerLevel; m.lvl++; parts.push(`${d.name} subiu para o nível ${m.lvl}`); }
        if (m.lvl >= CREW.maxLevel) m.xp = 0;
      }
      this.ev.notify(s, `${d.icon} ${d.name} voltou de ${e.name}: ${parts.join(', ')}.`, 'good');
    } else return;
    this.ev.progress(s);
  }

  /** Uma vez por segundo: contratos vencidos saem do navio; conquistas de nível e PvP. */
  protected tickHires() {
    if ((this.hireCheckT -= DT) > 0) return;
    this.hireCheckT = 1;
    const now = this.now();
    for (const o of this.ships.values()) {
      if (o.kind !== 'player') continue;
      let gone = false;
      for (const k of Object.keys(o.hires) as (keyof Hires)[]) {
        if ((o.hires[k] ?? 0) > now) continue;
        delete o.hires[k]; gone = true;
        this.ev.notify(o, `O contrato do ${HIRES[k].name} acabou: ele desembarcou.`);
      }
      if (gone) { this.refreshStats(o); this.ev.progress(o); }
      this.checkAch(o);
    }
  }
}
