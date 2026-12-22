// Compras e melhorias do porto: munição, habilidades, módulos, equipamento, missões e estaleiro.
import {
  COINS, DESIGNS, ELEMENTS, EXTENSIONS, EXT_SLOTS, FACTIONS, FORGE, LEAGUE, MAPS, MAX_ACTIVE_MISSIONS, MAX_COINS, MAX_CRYSTALS, MAX_EXT, MAX_MODULES,
  MAX_PACKS_PER_BUY, MAX_PEARLS, MAX_PIECES, MAX_STOCK, MODULES, MODULE_SLOTS, PRESET_NAMES, PRESET_NAME_MAX, REGION_SHOP, REP, SEASON, SEASONS,
  SEASON_COINS, SHIP_MODELS, SHOP_ITEMS, SKILLS, SKILL_SHEETS, UPGRADES, WEAPONS, WEAPON_SWAP_DELAY, WEAPON_UP, bonusOf, bonusText, coinName, extFitted,
  fittedCount, forgeCost, isExtKey, isRegionOfferKey, isWeaponKey, missionBlock, missionDef, priceWith, repTier, respecCost, seasonOfCoin, shipStats, skillBlock,
  spentPoints, upgradeMax, weaponUpCost, type BonusMapKey, type CoinKey, type EquipPreset, type FactionKey, type MissionKey, type ModuleKey,
  type ShipModelKey, type SkillKey, type StockKey, type UpgradeKey, type WeaponKey,
} from '@seawar/shared';
import { STOCK_NAME, type PlayerShip, type NpcShip } from './comum.ts';
import { Oficina } from './oficina.ts';

export abstract class Loja extends Oficina {

  // ---------- loja (só dentro do porto) ----------
  commandBuy(s: PlayerShip, key: StockKey, packs: number) {
    const item = SHOP_ITEMS.find((i) => i.key === key);
    if (!item || s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'A loja só atende dentro do porto.', 'bad'); return; }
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
    if (!this.inPort(s)) { this.ev.notify(s, 'Melhorias só são feitas no porto.', 'bad'); return; }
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
      if (!this.inPort(s)) { this.ev.notify(s, 'Trocar de folha de habilidades só no porto.', 'bad'); return; }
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
    if (!this.inPort(s)) { this.ev.notify(s, 'Redistribuir habilidades só no porto.', 'bad'); return; }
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
    if (!this.inPort(s)) { this.ev.notify(s, action === 'buy' ? 'O joalheiro só atende no porto.' : 'Módulos só se encaixam no porto.', 'bad'); return; }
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
    const n = MODULE_SLOTS[s.model], i = Math.floor(Number(slot));
    if (!(i >= 0 && i < n)) return;
    const slots = m.fit[s.model] ?? Array.from({ length: n }, () => null);
    if (action === 'unfit') {
      if (!slots[i]) return;
      slots[i] = null;
    } else {
      if (!key || !MODULES[key]) return;
      const free = (m.owned[key] ?? 0) - fittedCount(m, key) + (slots[i] === key ? 1 : 0);
      if (free <= 0) { this.ev.notify(s, `Nenhum ${MODULES[key].name} livre: tire de outro navio ou consiga mais um.`, 'bad'); return; }
      slots[i] = key;
    }
    m.fit[s.model] = slots;
    this.refreshStats(s);
    this.ev.progress(s);
  }

  // ---------- predefinições de equipamento ----------
  /** Guarda o que está encaixado no navio em uso (extensões e módulos), ou encaixa uma predefinição guardada. */
  commandPreset(s: PlayerShip, action: 'save' | 'load', slot: number, name?: string) {
    if (s.dead) return;
    const i = Math.floor(Number(slot));
    if (!(i >= 0 && i < PRESET_NAMES.length)) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'Predefinições de equipamento só se trocam no porto.', 'bad'); return; }
    const m = s.modules, g = s.gear;
    const pre = PRESET_NAMES.map((_, j) => m.pre?.[j] ?? null);
    if (action === 'save') {
      const n = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX) || pre[i]?.n || PRESET_NAMES[i]!;
      const p: EquipPreset = { n, ext: [...(g.ext.fit[s.model] ?? [])], mod: [...(m.fit[s.model] ?? [])] };
      if (!p.ext.some(Boolean) && !p.mod.some(Boolean)) { this.ev.notify(s, 'Nada encaixado neste navio para guardar.', 'bad'); return; }
      pre[i] = p; m.pre = pre;
      this.ev.notify(s, `Predefinição "${n}" guardada.`, 'good');
      this.ev.progress(s);
      return;
    }
    const p = pre[i];
    if (!p) { this.ev.notify(s, 'Predefinição vazia: encaixe as peças e guarde primeiro.', 'bad'); return; }
    // tira tudo deste navio e encaixa na ordem guardada, com o que estiver livre
    const en = EXT_SLOTS[s.model], mn = MODULE_SLOTS[s.model];
    g.ext.fit[s.model] = Array.from({ length: en }, () => null);
    m.fit[s.model] = Array.from({ length: mn }, () => null);
    const miss: string[] = [];
    p.ext.forEach((k, j) => {
      if (!k) return;
      if (j >= en) { miss.push(EXTENSIONS[k].name); return; }
      if ((g.ext.owned[k] ?? 0) - extFitted(g, k) > 0) g.ext.fit[s.model]![j] = k; else miss.push(EXTENSIONS[k].name);
    });
    p.mod.forEach((k, j) => {
      if (!k) return;
      if (j >= mn) { miss.push(MODULES[k].name); return; }
      if ((m.owned[k] ?? 0) - fittedCount(m, k) > 0) m.fit[s.model]![j] = k; else miss.push(MODULES[k].name);
    });
    this.refreshStats(s);
    this.ev.notify(s, miss.length ? `Predefinição "${p.n}" encaixada, mas faltou: ${miss.join(', ')} (em outro navio ou sem encaixe).` : `Predefinição "${p.n}" encaixada.`, miss.length ? undefined : 'good');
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
    if (!this.inPort(s)) return no('Armeiro e estaleiro só atendem no porto.');
    if (msg.action === 'weaponUp') {
      const k = msg.key;
      if (!isWeaponKey(k)) return;
      const w = WEAPONS[k];
      if (!s.weapons.includes(k)) return no(`Você ainda não tem: ${w.name}.`);
      const cur = g.wl[k] ?? 0, c = weaponUpCost(k, cur);
      if (!c) return no(`${w.name} já está no nível máximo (${WEAPON_UP.max}).`);
      if (s.level < c.level) return no(`${w.name} nível ${cur + 1} pede capitão nível ${c.level}.`);
      if (s.gold < c.gold) return no(`Ouro insuficiente: custa ${c.gold}.`);
      if (s.crystals < c.crystals) return no(`Cristais insuficientes: custa ${c.crystals}.`);
      s.gold -= c.gold; s.crystals -= c.crystals;
      g.wl[k] = cur + 1;
      this.refreshStats(s);
      this.ev.notify(s, `${w.name} subiu para o nível ${cur + 1}.`, 'good');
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
    const n = EXT_SLOTS[s.model], i = Math.floor(Number(msg.slot));
    if (!(i >= 0 && i < n)) return;
    const slots = g.ext.fit[s.model] ?? Array.from({ length: n }, () => null);
    if (msg.action === 'extUnfit') {
      if (!slots[i]) return;
      slots[i] = null;
    } else if (msg.action === 'extFit') {
      const k = msg.key;
      if (!isExtKey(k)) return;
      const free = (g.ext.owned[k] ?? 0) - extFitted(g, k) + (slots[i] === k ? 1 : 0);
      if (free <= 0) return no(`Nenhuma ${EXTENSIONS[k].name} livre: tire de outro navio ou compre outra.`);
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
    if (!this.inPort(s)) { this.ev.notify(s, 'O quadro de missões fica no porto.', 'bad'); return; }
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
      if (cur + 1 >= g.count) this.ev.notify(p, `Missão cumprida: ${def.name}! Receba a recompensa no porto.`, 'good');
    }
  }

  // ---------- estaleiro ----------
  /** Compra um navio novo (porto, nível e ouro) e já embarca nele. */
  commandBuyShip(s: PlayerShip, model: ShipModelKey) {
    const def = SHIP_MODELS[model];
    if (!def || s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'O estaleiro só atende dentro do porto.', 'bad'); return; }
    if (s.fleet.includes(model)) { this.commandSwitchShip(s, model); return; }
    if (s.level < def.level) { this.ev.notify(s, `${def.name}: requer nível ${def.level}.`, 'bad'); return; }
    if (s.gold < def.price) { this.ev.notify(s, `Ouro insuficiente: faltam ${def.price - s.gold}.`, 'bad'); return; }
    s.gold -= def.price;
    s.fleet.push(model);
    this.ev.notify(s, `Você comprou: ${def.name}!`, 'good');
    this.commandSwitchShip(s, model, true);
  }

  /** Compra uma arma no porto e já a equipa. */
  commandBuyWeapon(s: PlayerShip, key: WeaponKey) {
    const def = WEAPONS[key];
    if (!def || s.dead) return;
    if (s.weapons.includes(key)) { this.commandEquipWeapon(s, key); return; }
    if (!this.inPort(s)) { this.ev.notify(s, 'O armeiro só atende dentro do porto.', 'bad'); return; }
    if (s.level < def.level) { this.ev.notify(s, `${def.name}: requer nível ${def.level}.`, 'bad'); return; }
    if (s.gold < def.price) { this.ev.notify(s, `Ouro insuficiente: faltam ${def.price - s.gold}.`, 'bad'); return; }
    if (def.crystals && s.crystals < def.crystals) { this.ev.notify(s, `Cristais insuficientes: faltam ${def.crystals - s.crystals}.`, 'bad'); return; }
    if (def.coin && s.coins[def.coin.key] < def.coin.n) { this.ev.notify(s, `Faltam ${coinName(def.coin.key, def.coin.n - s.coins[def.coin.key])}.`, 'bad'); return; }
    s.gold -= def.price;
    if (def.crystals) s.crystals -= def.crystals;
    if (def.coin) s.coins[def.coin.key] -= def.coin.n;
    s.weapons.push(key);
    this.ev.notify(s, `Você comprou: ${def.name}!`, 'good');
    this.commandEquipWeapon(s, key);
    this.ev.progress(s);
  }

  /** Troca a arma equipada (em qualquer lugar); os canhões ficam alguns segundos sem disparar. */
  commandEquipWeapon(s: PlayerShip, key: WeaponKey) {
    const def = WEAPONS[key];
    if (!def || s.dead || s.weapon === key) return;
    if (!s.weapons.includes(key)) { this.ev.notify(s, `Você ainda não tem: ${def.name}. Compre no porto.`, 'bad'); return; }
    s.weapon = key;
    this.refreshStats(s); // o nível da arma entra nos bônus
    s.cooldown = Math.max(s.cooldown, WEAPON_SWAP_DELAY);
    this.ev.notify(s, `Arma equipada: ${def.name}.`);
    this.ev.progress(s);
  }

  /** Troca de navio no porto. O casco proporcional é mantido (o porto repara o resto). */
  commandSwitchShip(s: PlayerShip, model: ShipModelKey, quiet = false) {
    const def = SHIP_MODELS[model];
    if (!def || s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'Só dá para trocar de navio dentro do porto.', 'bad'); return; }
    if (!s.fleet.includes(model)) { this.ev.notify(s, `Você ainda não tem: ${def.name}.`, 'bad'); return; }
    if (s.model === model) return;
    const frac = s.hp / s.maxHp;
    s.model = model; s.def = def;
    s.bonus = bonusOf(s.skills, s.modules, model, s.gear, s.weapon, this.extraBonus(s)); // cada navio tem os próprios módulos e extensões
    const st = shipStats(def, s.rank, s.upgrades, s.bonus);
    s.maxHp = st.maxHp; s.speed = st.speed; s.dmgMul = st.dmgMul;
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

  /** Compra no mercado regional: só no porto do mar dono da moeda. */
  commandRegion(s: PlayerShip, offer: unknown) {
    if (!isRegionOfferKey(offer)) return;
    const o = REGION_SHOP[offer];
    if (!this.inPort(s) || (this.map.coin !== o.coin && !COINS[o.coin].anyPort)) { this.ev.notify(s, `Esse mercado fica no porto do ${MAPS[COINS[o.coin].sea].name}.`, 'bad'); return; }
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
