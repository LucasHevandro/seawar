// Compras e melhorias: munição, habilidades, módulos, equipamento, missões e estaleiro.
import {
  COINS, DESIGNS, ELEMENTS, EXTENSIONS, FACTIONS, FORGE, LEAGUE, MAPS, MAX_ACTIVE_MISSIONS, MAX_COINS, MAX_CRYSTALS, MAX_EXT, MAX_MODULES,
  MAX_PACKS_PER_BUY, MAX_PEARLS, MAX_PIECES, MAX_STOCK, MODULES, REGION_SHOP, REP, SEASON, SEASONS,
  SEASON_COINS, SHIP_MODELS, SHOP_ITEMS, SKILLS, SKILL_SHEETS, UPGRADES, CANNONS, CANNON_MAX_LEVEL, MAX_CANNONS, batteryOf, bestBattery, bonusOf, cannonSlots, cannonUpCost, countCannons, bonusText, coinName, extFitted, extSlots,
  fittedCount, forgeCost, isExtKey, isRegionOfferKey, isCannonKey, missionBlock, missionDef, modSlots, priceWith, repTier, respecCost, seasonOfCoin, shipStats, skillBlock,
  spentPoints, upgradeMax, type BonusMapKey, type CoinKey, type FactionKey, type MissionKey, type ModuleKey,
  type ShipModelKey, type SkillKey, type StockKey, type UpgradeKey, type CannonKey,
} from '@seawar/shared';
import { STOCK_NAME, type PlayerShip, type NpcShip } from './comum.ts';
import { Oficina } from './oficina.ts';

export abstract class Loja extends Oficina {

  // ---------- loja (em qualquer lugar do mar) ----------
  commandBuy(s: PlayerShip, key: StockKey, packs: number) {
    const item = SHOP_ITEMS.find((i) => i.key === key);
    if (!item || s.dead) return;
    const n = Math.floor(packs);
    if (!(n >= 1 && n <= MAX_PACKS_PER_BUY)) return;
    const qty = Math.min(item.pack * n, MAX_STOCK - s.stock[key]);
    if (qty <= 0) { this.ev.notify(s, 'O porão está cheio desse item.', 'bad'); return; }
    if (item.pearls) { // munição de elite: em pérolas, por pacote inteiro
      const packs = Math.ceil(qty / item.pack), price = item.price * packs;
      if (s.pearls < price) { this.ev.notify(s, `Pérolas insuficientes: custa ${price}.`, 'bad'); return; }
      s.pearls -= price;
      s.stock[key] += qty;
      this.ev.notify(s, `Comprou ${qty}× ${item.name} por ${price} pérola${price === 1 ? '' : 's'}.`, 'good');
      this.ev.progress(s);
      return;
    }
    const price = priceWith(Math.ceil(item.price * qty / item.pack), s.bonus);
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: custa ${price}.`, 'bad'); return; }
    s.gold -= price;
    s.stock[key] += qty;
    this.ev.notify(s, `Comprou ${qty}× ${item.name} por ${price} de ouro.`, 'good');
    this.ev.progress(s);
  }

  commandUpgrade(s: PlayerShip, key: UpgradeKey) {
    const def = UPGRADES[key];
    if (!def || s.dead) return;
    const lvl = s.upgrades[key];
    if (lvl >= upgradeMax(key)) { this.ev.notify(s, `${def.name} já está no máximo.`); return; }
    const price = priceWith(def.costs[lvl]!, s.bonus);
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: custa ${price}.`, 'bad'); return; }
    s.gold -= price;
    s.upgrades[key] = lvl + 1;
    this.refreshStats(s);
    this.ev.notify(s, `${def.name}: nível ${lvl + 1}.`, 'good');
    this.ev.progress(s);
  }

  // ---------- habilidades ----------
  commandSkill(s: PlayerShip, action: 'learn' | 'reset' | 'sheet', key?: SkillKey, sheet?: number) {
    if (s.dead) return;
    if (action === 'sheet') {
      const i = Math.floor(Number(sheet)), cur = s.skills.sheet ?? 0;
      if (!(i >= 0 && i < SKILL_SHEETS.length) || i === cur) return;
      if (this.fighting(s)) return;
      const sheets = SKILL_SHEETS.map((_, j) => (j === cur ? { ...s.skills.ranks } : s.skills.sheets?.[j] ?? null));
      const ranks = sheets[i] ?? {};
      sheets[i] = null;
      s.skills = { ranks, respecs: s.skills.respecs, ...(i ? { sheet: i } : {}), sheets };
      this.refreshStats(s);
      this.ev.notify(s, `${SKILL_SHEETS[i]} em uso.${spentPoints(ranks) ? '' : ' Ela está vazia: distribua os pontos na árvore.'}`, 'good');
      this.ev.progress(s);
      return;
    }
    if (action === 'learn') {
      if (!key || !SKILLS[key]) return;
      const why = skillBlock(s.skills, s.rank, key, s.gear.forged);
      if (why) { this.ev.notify(s, why, 'bad'); return; }
      const d = SKILLS[key], r = (s.skills.ranks[key] ?? 0) + 1;
      s.skills.ranks[key] = r;
      this.refreshStats(s);
      this.ev.notify(s, `${d.name} ${r}/${d.max}: ${bonusText(d.stat, d.per * r)}.`, 'good');
      this.ev.progress(s);
      return;
    }
    if (this.fighting(s)) return;
    if (spentPoints(s.skills.ranks) === 0) { this.ev.notify(s, 'Nenhum ponto gasto para redistribuir.'); return; }
    const cost = respecCost(s.skills.respecs);
    if (s.pearls < cost) { this.ev.notify(s, `Redistribuir custa ${cost} pérolas.`, 'bad'); return; }
    s.pearls -= cost;
    s.skills = { ...s.skills, ranks: {}, respecs: s.skills.respecs + 1 }; // só a folha em uso; as outras ficam como estão
    this.refreshStats(s);
    this.ev.notify(s, cost ? `Pontos devolvidos por ${cost} pérolas.` : 'Pontos devolvidos (a primeira vez é grátis).', 'good');
    this.ev.progress(s);
  }

  // ---------- módulos ----------
  commandModule(s: PlayerShip, action: 'buy' | 'fit' | 'unfit', key?: ModuleKey, slot?: number) {
    if (s.dead) return;
    if (action !== 'buy' && this.fighting(s)) return;
    const m = s.modules;
    if (action === 'buy') {
      const d = key ? MODULES[key] : undefined;
      if (!d || !key) return;
      if ((m.owned[key] ?? 0) >= MAX_MODULES) { this.ev.notify(s, 'Você já tem módulos demais desse tipo.', 'bad'); return; }
      if (s.pearls < d.pearls) { this.ev.notify(s, `${d.name} custa ${d.pearls} pérolas.`, 'bad'); return; }
      s.pearls -= d.pearls;
      m.owned[key] = (m.owned[key] ?? 0) + 1;
      this.ev.notify(s, `Você comprou: ${d.name}. Encaixe em Navio › Equipamento.`, 'good');
      this.ev.progress(s);
      return;
    }
    const n = modSlots(m, s.model), i = Math.floor(Number(slot));
    if (!(i >= 0 && i < n)) return;
    const slots = m.fit[s.model] ?? Array.from({ length: n }, () => null);
    if (action === 'unfit') {
      if (!slots[i]) return;
      slots[i] = null;
    } else {
      if (!key || !MODULES[key]) return;
      const free = (m.owned[key] ?? 0) - fittedCount(m, key, s.model) + (slots[i] === key ? 1 : 0);
      if (free <= 0) { this.ev.notify(s, `Nenhum ${MODULES[key].name} livre: consiga mais um.`, 'bad'); return; }
      slots[i] = key;
    }
    m.fit[s.model] = slots;
    this.refreshStats(s);
    this.ev.progress(s);
  }

  // ---------- equipamento ----------
  commandGear(s: PlayerShip, msg: { action: string; key?: unknown; slot?: unknown }) {
    if (s.dead) return;
    const no = (t: string) => { this.ev.notify(s, t, 'bad'); };
    const g = s.gear;
    if (msg.action === 'forge') {
      const cost = forgeCost(g.forged);
      if (cost == null) return no(`A forja já deu todos os ${FORGE.max} pontos extras.`);
      if (s.crystals < cost) return no(`Forjar um ponto custa ${cost} cristais.`);
      s.crystals -= cost; g.forged++;
      this.ev.notify(s, `Ponto de habilidade forjado (${g.forged}/${FORGE.max}). Gaste em Navio › Habilidades.`, 'good');
      this.ev.progress(s);
      return;
    }
    if ((msg.action === 'extFit' || msg.action === 'extUnfit') && this.fighting(s)) return;
    if (msg.action === 'cannonUp') {
      const k = msg.key;
      if (!isCannonKey(k)) return;
      const d = CANNONS[k], cur = g.wl[k] ?? 0, price = cannonUpCost(k, cur);
      if (!g.cn.own[k]) return no(`Você ainda não tem: ${d.name}.`);
      if (price == null) return no(`${d.name} já está no nível máximo (${CANNON_MAX_LEVEL}).`);
      if (s.gold < price) return no(`Ouro insuficiente: custa ${price}.`);
      s.gold -= price;
      g.wl[k] = cur + 1;
      this.refreshStats(s);
      this.ev.notify(s, `${d.name} subiu para o nível ${cur + 1}. Vale para todas as peças iguais.`, 'good');
      this.ev.progress(s);
      return;
    }
    if (msg.action === 'extBuy') {
      const k = msg.key;
      if (!isExtKey(k)) return;
      const d = EXTENSIONS[k];
      if ((g.ext.owned[k] ?? 0) >= MAX_EXT) return no('Você já tem peças demais desse tipo.');
      if (s.level < d.level) return no(`${d.name} pede capitão nível ${d.level}.`);
      const price = priceWith(d.gold, s.bonus);
      if (s.gold < price) return no(`Ouro insuficiente: custa ${price}.`);
      if (s.crystals < d.crystals) return no(`Cristais insuficientes: custa ${d.crystals}.`);
      s.gold -= price; s.crystals -= d.crystals;
      g.ext.owned[k] = (g.ext.owned[k] ?? 0) + 1;
      this.ev.notify(s, `Você comprou: ${d.name}. Encaixe em Navio › Equipamento.`, 'good');
      this.ev.progress(s);
      return;
    }
    const n = extSlots(g, s.model), i = Math.floor(Number(msg.slot));
    if (!(i >= 0 && i < n)) return;
    const slots = g.ext.fit[s.model] ?? Array.from({ length: n }, () => null);
    if (msg.action === 'extUnfit') {
      if (!slots[i]) return;
      slots[i] = null;
    } else if (msg.action === 'extFit') {
      const k = msg.key;
      if (!isExtKey(k)) return;
      const free = (g.ext.owned[k] ?? 0) - extFitted(g, k, s.model) + (slots[i] === k ? 1 : 0);
      if (free <= 0) return no(`Nenhuma ${EXTENSIONS[k].name} livre: compre outra.`);
      slots[i] = k;
    } else return;
    g.ext.fit[s.model] = slots;
    this.refreshStats(s);
    this.ev.progress(s);
  }
  protected addCrystals(p: PlayerShip, n: number) {
    const add = Math.min(n, MAX_CRYSTALS - p.crystals);
    p.crystals += add;
    return `${add} ${add === 1 ? 'cristal' : 'cristais'}`;
  }

  protected addCoins(p: PlayerShip, k: CoinKey, n: number) {
    const add = Math.min(n, MAX_COINS - p.coins[k]);
    p.coins[k] += add;
    return coinName(k, add);
  }
  /** Soma reputação com uma facção e avisa quando sobe de patamar. */
  addRep(p: PlayerShip, k: FactionKey, n: number) {
    const before = p.rep[k] ?? 0, after = Math.min(REP.max, before + n);
    p.rep[k] = after;
    const t0 = repTier(before), t1 = repTier(after);
    if (t1 > t0) {
      const extra = t1 === REP.contracts ? ' Contratos da facção liberados no quadro de missões.' : t1 === REP.dmgTier ? ` Mais dano nas criaturas de ${ELEMENTS[ELEMENTS[FACTIONS[k].element].opposite].name.toLowerCase()}.` : '';
      this.ev.notify(p, `${FACTIONS[k].name}: agora você é ${REP.names[t1]}!${extra}`, 'good');
    }
    return `${after - before} de reputação (${FACTIONS[k].name})`;
  }
  protected addPearls(p: PlayerShip, n: number) {
    const add = Math.min(n, MAX_PEARLS - p.pearls);
    p.pearls += add;
    return `${add} pérola${add === 1 ? '' : 's'}`;
  }
  protected addModule(p: PlayerShip, k: ModuleKey) {
    if ((p.modules.owned[k] ?? 0) >= MAX_MODULES) return null;
    p.modules.owned[k] = (p.modules.owned[k] ?? 0) + 1;
    return `módulo ${MODULES[k].name}`;
  }

  // ---------- quadro de missões ----------
  commandMission(s: PlayerShip, action: 'accept' | 'claim' | 'abandon', id: MissionKey) {
    const def = missionDef(id), ms = s.missions, prog = ms.active[id];
    if (action === 'abandon') {
      if (prog == null) return;
      delete ms.active[id];
      this.ev.notify(s, `Missão abandonada: ${def.name}.`);
      this.ev.progress(s);
      return;
    }
    if (action === 'accept') {
      if (prog != null) return;
      if (ms.done.includes(id)) { this.ev.notify(s, 'Você já cumpriu esta missão.', 'bad'); return; }
      const why = missionBlock(id, s.level, s.xp, ms.done);
      if (why) { this.ev.notify(s, why, 'bad'); return; }
      if (def.faction && repTier(s.rep[def.faction] ?? 0) < REP.contracts) {
        this.ev.notify(s, `${def.name}: requer ser ${REP.names[REP.contracts]} da ${FACTIONS[def.faction].name}.`, 'bad'); return;
      }
      if (Object.keys(ms.active).length >= MAX_ACTIVE_MISSIONS) {
        this.ev.notify(s, `No máximo ${MAX_ACTIVE_MISSIONS} missões ao mesmo tempo.`, 'bad'); return;
      }
      ms.active[id] = 0;
      this.ev.notify(s, `Missão aceita: ${def.name}.`, 'good');
      this.ev.progress(s);
      return;
    }
    // receber a recompensa
    if (prog == null) return;
    if (prog < def.goal.count) { this.ev.notify(s, `Ainda falta: ${prog}/${def.goal.count}.`, 'bad'); return; }
    delete ms.active[id];
    if (!def.repeat) ms.done.push(id);
    s.gold += def.reward.gold;
    const parts = [`${def.reward.gold} de ouro`, `${def.reward.xp} XP`];
    for (const [item, qty] of Object.entries(def.reward.stock ?? {}) as [StockKey, number][]) {
      const add = Math.min(qty, MAX_STOCK - s.stock[item]);
      if (add <= 0) continue;
      s.stock[item] += add;
      parts.push(`${add} ${STOCK_NAME[item][add === 1 ? 0 : 1]}`);
    }
    if (def.reward.pearls) parts.push(this.addPearls(s, def.reward.pearls));
    if (def.reward.rep && def.faction) parts.push(this.addRep(s, def.faction, def.reward.rep));
    this.ev.notify(s, `Recompensa de "${def.name}": ${parts.join(', ')}.`, 'good');
    this.ev.score?.(s, LEAGUE.mission);
    if (def.pirata) this.levelUp(s);
    this.gainXp(s, def.reward.xp);
    this.ev.progress(s);
  }

  /** Conta uma criatura afundada nas missões ativas do capitão. */
  protected missionProgress(p: PlayerShip, victim: NpcShip) {
    for (const id of Object.keys(p.missions.active) as MissionKey[]) {
      const def = missionDef(id), g = def.goal, cur = p.missions.active[id]!;
      if (cur >= g.count) continue;
      if ('sea' in g && g.sea && g.sea !== this.map.key) continue;
      const counts = g.kind === 'boss' ? !!victim.def.boss : g.kind === 'admiral' ? !!victim.def.admiral : g.kind === 'pirate' ? !!victim.def.pirate && !victim.merc
        : g.element ? victim.def.element === g.element : g.monster ? g.monster === victim.type : !victim.def.pirate; // "criaturas" não conta navios
      if (!counts) continue;
      p.missions.active[id] = cur + 1;
      if (cur + 1 >= g.count) this.ev.notify(p, `Missão cumprida: ${def.name}! Receba a recompensa na janela de Missões.`, 'good');
    }
  }

  // ---------- estaleiro ----------
  /** Compra um navio novo (nível e ouro) e já embarca nele. */
  commandBuyShip(s: PlayerShip, model: ShipModelKey) {
    const def = SHIP_MODELS[model];
    if (!def || s.dead) return;
    if (s.fleet.includes(model)) { this.commandSwitchShip(s, model); return; }
    if (s.level < def.level) { this.ev.notify(s, `${def.name}: requer nível ${def.level}.`, 'bad'); return; }
    if (s.gold < def.price) { this.ev.notify(s, `Ouro insuficiente: faltam ${def.price - s.gold}.`, 'bad'); return; }
    const pearls = def.pearls ?? 0;
    if (s.pearls < pearls) { this.ev.notify(s, `Faltam ${pearls - s.pearls} pérolas.`, 'bad'); return; }
    s.gold -= def.price; s.pearls -= pearls;
    s.fleet.push(model);
    this.ev.notify(s, `Você comprou: ${def.name}!`, 'good');
    this.ev.progress(s);
    this.commandSwitchShip(s, model, true);
  }

  /** Compra canhões. Os que cabem em slots vazios já vão para o navio (fora de combate). */
  commandBuyCannon(s: PlayerShip, key: CannonKey, count: unknown) {
    const d = CANNONS[key], g = s.gear.cn, have = g.own[key] ?? 0;
    const n = Math.min(Math.floor(Number(count)), MAX_CANNONS - have);
    if (!d || s.dead || !(Number(count) >= 1)) return;
    if (n <= 0) { this.ev.notify(s, 'Você já tem canhões demais desse tipo.', 'bad'); return; }
    if (s.level < d.level) { this.ev.notify(s, `${d.name}: requer nível ${d.level}.`, 'bad'); return; }
    const price = d.price * n;
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: faltam ${price - s.gold}.`, 'bad'); return; }
    s.gold -= price;
    g.own[key] = have + n;
    const fit = (g.fit[s.model] ??= {}), free = s.combatT > 0 ? 0 : Math.min(n, cannonSlots(g, s.model) - countCannons(fit));
    if (free > 0) { fit[key] = (fit[key] ?? 0) + free; this.refreshStats(s); }
    this.ev.notify(s, `Você comprou: ${n}× ${d.name}. ${free > 0 ? `Equipados agora: ${free}.` : 'Troque pelos do navio em Navio › Equipamento.'}`, 'good');
    this.ev.progress(s);
  }

  /** Troca de navio, fora de combate. O casco proporcional é mantido. */
  commandSwitchShip(s: PlayerShip, model: ShipModelKey, quiet = false) {
    const def = SHIP_MODELS[model];
    if (!def || s.dead) return;
    if (this.fighting(s)) return;
    if (!s.fleet.includes(model)) { this.ev.notify(s, `Você ainda não tem: ${def.name}.`, 'bad'); return; }
    if (s.model === model) return;
    const frac = s.hp / s.maxHp;
    s.model = model; s.def = def;
    if (!s.gear.cn.fit[model]) s.gear.cn.fit[model] = bestBattery(s.gear.cn, model); // primeira vez neste navio
    s.bat = batteryOf(s.gear.cn, s.gear.wl, model);
    s.bonus = bonusOf(s.skills, s.modules, model, s.gear, this.extraBonus(s)); // cada navio tem os próprios módulos e extensões
    const st = shipStats(def, s.upgrades, s.bonus);
    s.maxHp = st.maxHp; s.speed = st.speed;
    s.hp = Math.max(1, Math.round(st.maxHp * frac));
    s.maxWard = st.maxWard; s.ward = Math.min(s.ward, s.maxWard);
    if (!quiet) this.ev.notify(s, `Agora você comanda: ${def.name}.`, 'good');
    this.ev.progress(s);
  }
  /** Moeda de temporada que sobrou de uma temporada encerrada vira ouro (no login e quando a temporada acaba). */
  convertSeasonCoins(p: PlayerShip) {
    let gold = 0;
    const parts: string[] = [];
    for (const c of SEASON_COINS) {
      const n = p.coins[c];
      if (!n || seasonOfCoin(c) === this.shared.season) continue;
      gold += n * SEASON.leftoverGold; parts.push(coinName(c, n));
      p.coins[c] = 0;
    }
    if (!gold) return 0;
    p.gold += gold;
    this.ev.notify(p, `A temporada acabou: ${parts.join(', ')} viraram ${gold.toLocaleString('pt-BR')} de ouro.`, 'good');
    this.ev.progress(p);
    return gold;
  }

  /** Compra no mercado regional: só no mar dono da moeda. */
  commandRegion(s: PlayerShip, offer: unknown) {
    if (!isRegionOfferKey(offer)) return;
    const o = REGION_SHOP[offer];
    if (this.map.coin !== o.coin && !COINS[o.coin].anyPort) { this.ev.notify(s, `Esse mercado só atende no ${MAPS[COINS[o.coin].sea].name}.`, 'bad'); return; }
    const sk = seasonOfCoin(o.coin);
    if (sk && this.shared.season !== sk) { this.ev.notify(s, `O ${COINS[o.coin].shop} só abre durante ${SEASONS[sk].name}.`, 'bad'); return; }
    if (s.coins[o.coin] < o.price) { this.ev.notify(s, `Faltam ${coinName(o.coin, o.price - s.coins[o.coin])}.`, 'bad'); return; }
    const g = o.give;
    for (const [k, n] of Object.entries(g.stock ?? {}) as [StockKey, number][]) {
      if (s.stock[k] + n > MAX_STOCK) { this.ev.notify(s, 'Porão cheio para esse item.', 'bad'); return; }
    }
    for (const [k, n] of Object.entries(g.pieces ?? {}) as [BonusMapKey, number][]) {
      if (s.pieces[k] + n > MAX_PIECES) { this.ev.notify(s, 'Você já tem peças demais desse mapa.', 'bad'); return; }
    }
    if (g.design && s.designs.owned.includes(g.design)) { this.ev.notify(s, `Você já tem o design ${DESIGNS[g.design].name}.`, 'bad'); return; }
    s.coins[o.coin] -= o.price;
    if (g.design) this.addDesign(s, g.design);
    for (const [k, n] of Object.entries(g.stock ?? {}) as [StockKey, number][]) s.stock[k] += n;
    for (const [k, n] of Object.entries(g.pieces ?? {}) as [BonusMapKey, number][]) s.pieces[k] += n;
    if (g.crystals) this.addCrystals(s, g.crystals);
    if (g.pearls) this.addPearls(s, g.pearls);
    this.ev.notify(s, `Mercado das Cinzas: ${o.name} por ${coinName(o.coin, o.price)}.`, 'good');
    this.ev.progress(s);
  }
}
