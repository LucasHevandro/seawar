// Compras: munição, talentos, equipamento, missões e estaleiro.
import {
  COINS, DESIGNS, ELEMENTS, EXTENSIONS, FACTIONS, MAPS, MAX_ACTIVE_MISSIONS, MAX_COINS, MAX_EXT,
  MAX_PACKS_PER_BUY, MAX_PEARLS, MAX_PIECES, MAX_STOCK, REGION_SHOP, REP, SEASON, SEASONS,
  SEASON_COINS, SHIP_MODELS, SHOP_ITEMS, SKILLS, SKILL_MAX, CANNONS, CANNON_MAX_LEVEL, MAX_CANNONS, batteryOf, bestBattery, bonusOf, cannonSlots, cannonUpCost, cannonUpLevel, countCannons, coinName, cutPrice, extId, extName, extPrice, extUpPrice, fitCannons, meltable, mulPrice, parseExt, RIGS, RIG_STEPS, isRigKey, rigNext, priceText, skillCost, skillSlots, skillText,
  DAILY, SKILL_GATE, bonusText, dominantsOf, skillOpen, type BonusKey, logMission, SEA_NAMES, dailyCards, dailyDone, dailyGoals, dailyPearls, dailyText, dayKey, newDaily, type DailyGoal, MASTERY, MASTERY_SEAS, masteryPoints, masteryRank, PASS, PASS_GOALS, PASS_MAX, PASS_STEPS, newPass, passId, passOpen, passPrize, passStep, passText, type PassKind, type SeasonKey, TUTOR_REWARD, TUTOR_STEPS, tutorNext, tutorPrey, type TutorStep, isRegionOfferKey, isCannonKey, missionBlock, missionDef, visitSpot, VISIT_RADIUS, priceWith, repTier, seasonOfCoin, shipStats,
  GUIDE_LEVEL, openTest, seekOf, suggestMission, type Focus, type MonsterKey,
  type ExtId, type BonusMapKey, type CoinKey, type FactionKey, type MissionKey,
  type ShipModelKey, type SkillKey, type StockKey, type CannonKey,
} from '@seawar/shared';
import { STOCK_NAME, dist, type PlayerShip, type NpcShip, type Vec } from './comum.ts';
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
    if (item.pearls || item.dobrao) { // munição de elite: em pérolas ou dobrões, por pacote inteiro
      const price = item.price * Math.ceil(qty / item.pack), cost = item.dobrao ? { dobrao: price } : { pearls: price };
      if (!this.pay(s, cost)) return;
      s.stock[key] += qty;
      this.ev.notify(s, `Comprou ${qty}× ${item.name} por ${priceText(cost)}.`, 'good');
      this.tutorStep(s, 'loja');
      this.ev.progress(s);
      return;
    }
    const price = priceWith(Math.ceil(item.price * qty / item.pack), s.bonus);
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: custa ${price}.`, 'bad'); return; }
    s.gold -= price;
    s.stock[key] += qty;
    this.ev.notify(s, `Comprou ${qty}× ${item.name} por ${price} de ouro.`, 'good');
    this.tutorStep(s, 'loja');
    this.ev.progress(s);
  }

  // ---------- talentos ----------
  /** Compra pontos de um talento, em qualquer lugar. */
  commandSkill(s: PlayerShip, key: SkillKey, count: unknown = 1) {
    const d = SKILLS[key], have = s.skills.ranks[key] ?? 0, n = Math.min(Math.floor(Number(count)), SKILL_MAX - have);
    if (!d || s.dead || !(Number(count) >= 1)) return;
    if (n <= 0) { this.ev.notify(s, `${d.name} já está no máximo.`, 'bad'); return; }
    if (!skillOpen(s.skills.ranks, key)) { this.ev.notify(s, `${d.name} abre com ${SKILL_GATE} pontos no talento anterior da trilha.`, 'bad'); return; }
    if (!this.pay(s, skillCost(have, n))) return;
    const before = dominantsOf(s.skills.ranks, d.branch).length;
    s.skills.ranks[key] = have + n;
    s.gear.cn.t = skillSlots(s.skills.ranks, 'gun'); s.gear.ext.t = skillSlots(s.skills.ranks, 'ext');
    this.refreshStats(s);
    this.ev.notify(s, `Talento ${d.name}: ${have + n}/${SKILL_MAX}, ${skillText(key, have + n)}.`, 'good');
    for (const x of dominantsOf(s.skills.ranks, d.branch).slice(before)) this.ev.notify(s, `Talento Dominante: ${x.name}! ${Object.entries(x.bonus).map(([b, v]) => bonusText(b as BonusKey, v)).join(', ')}.`, 'good');
    this.ev.progress(s);
  }

  // ---------- equipamento ----------
  commandGear(s: PlayerShip, msg: { action: string; key?: unknown; n?: unknown }) {
    if (s.dead) return;
    const no = (t: string) => { this.ev.notify(s, t, 'bad'); };
    const g = s.gear, k = msg.key, n = Math.floor(Number(msg.n));
    if (msg.action === 'cannonUp') {
      if (!isCannonKey(k)) return;
      const d = CANNONS[k], cur = g.wl[k] ?? 0, price = cannonUpCost(k, cur);
      if (!g.cn.own[k]) return no(`Você ainda não tem: ${d.name}.`);
      if (price == null) return no(`${d.name} já está no nível máximo (${CANNON_MAX_LEVEL}).`);
      if (s.level < cannonUpLevel(k, cur)) return no(`O nível ${cur + 1} do ${d.name} pede capitão nível ${cannonUpLevel(k, cur)}.`);
      if (!this.pay(s, price)) return;
      g.wl[k] = cur + 1;
      this.refreshStats(s);
      this.ev.notify(s, `${d.name} subiu para o nível ${cur + 1}. Vale para todas as peças iguais.`, 'good');
    } else if (msg.action === 'cannonMelt') {
      if (!isCannonKey(k) || !(n >= 1)) return;
      const q = Math.min(n, meltable(g.cn, s.model, k));
      if (q <= 0) return no(k === 'ferro' ? 'Só dá para desmanchar canhões guardados, e os 20 de ferro da chalupa ficam sempre.' : 'Só dá para desmanchar canhões guardados: tire do navio primeiro.');
      const got = q * CANNONS[k].melt[g.wl[k] ?? 0]!;
      g.cn.own[k]! -= q;
      if (!g.cn.own[k]) delete g.cn.own[k];
      for (const ship of Object.keys(g.cn.fit) as ShipModelKey[]) g.cn.fit[ship] = fitCannons(g.cn, ship, g.cn.fit[ship]); // os outros navios não ficam com peças que sumiram
      this.ev.notify(s, `Desmanchou ${q}× ${CANNONS[k].name}: ${this.addCoins(s, 'sucata', got)}.`, 'good');
    } else if (msg.action === 'extBuy') {
      const p = parseExt(k), id = k as ExtId;
      if (!p || !(n >= 1)) return;
      const d = EXTENSIONS[p.k], q = Math.min(n, MAX_EXT - (g.ext.owned[id] ?? 0));
      if (q <= 0) return no('Você já tem peças demais desse tipo.');
      if (s.level < d.level) return no(`${d.name} pede capitão nível ${d.level}.`);
      if (!this.pay(s, mulPrice(extPrice(p.k, p.lvl), q))) return;
      g.ext.owned[id] = (g.ext.owned[id] ?? 0) + q;
      this.ev.notify(s, `Você comprou: ${q}× ${extName(id)}. Encaixe em Navio › Equipamento.`, 'good');
    } else if (msg.action === 'extUp') {
      const p = parseExt(k), id = k as ExtId;
      if (!p || !(n >= 1)) return;
      const price = extUpPrice(p.k, p.lvl);
      if (!price) return no('Essa peça já está no nível máximo.');
      const next = extId(p.k, p.lvl + 1), q = Math.min(n, g.ext.owned[id] ?? 0, MAX_EXT - (g.ext.owned[next] ?? 0));
      if (q <= 0) return no('Nenhuma peça dessas na armazenagem.');
      if (!this.pay(s, mulPrice(price, q))) return;
      g.ext.owned[id]! -= q; g.ext.owned[next] = (g.ext.owned[next] ?? 0) + q;
      if (!g.ext.owned[id]) delete g.ext.owned[id];
      for (const ship of Object.keys(g.ext.fit) as ShipModelKey[]) { // as que estavam no navio continuam nele, já no nível novo
        const fit = g.ext.fit[ship]!, lost = Math.max(0, (fit[id] ?? 0) - (g.ext.owned[id] ?? 0));
        if (!lost) continue;
        if (!(fit[id] = fit[id]! - lost)) delete fit[id];
        fit[next] = (fit[next] ?? 0) + lost;
      }
      this.refreshStats(s);
      this.ev.notify(s, `Melhorou ${q}× ${EXTENSIONS[p.k].name} para o nível ${p.lvl + 1}.`, 'good');
    } else if (msg.action === 'rigUp') {
      if (!isRigKey(k)) return;
      const d = RIGS[k], cur = g.rig.own[k] ?? 0, next = rigNext(cur);
      if (!next) return no(`${d.name} já está no nível máximo (${RIG_STEPS.length}).`);
      if (s.level < next.level) return no(`O nível ${cur + 1} de ${d.name} pede capitão nível ${next.level}.`);
      if (!this.pay(s, next.price)) return;
      g.rig.own[k] = cur + 1;
      const fit = (g.rig.fit[s.model] ??= {});
      if (!cur) fit[d.slot] ??= k; // a peça nova já entra se o encaixe está vazio
      this.refreshStats(s);
      this.ev.notify(s, cur ? `${d.name} subiu para o nível ${cur + 1}.` : fit[d.slot] === k ? `Você comprou: ${d.name}. Já está no navio.` : `Você comprou: ${d.name}. Troque em Navio › Equipamento.`, 'good');
    } else return;
    this.ev.progress(s);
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

  // ---------- quadro de missões ----------
  commandMission(s: PlayerShip, action: 'accept' | 'claim' | 'abandon', id: MissionKey) {
    const def = missionDef(id), ms = s.missions, prog = ms.active[id];
    if (action === 'abandon') {
      if (prog == null) return;
      delete ms.active[id];
      logMission(ms, id, this.now(), true);
      if (ms.foc === id) delete ms.foc;
      this.ev.notify(s, `Missão abandonada: ${def.name}.`);
      this.ev.progress(s);
      return;
    }
    if (action === 'accept') {
      if (prog != null) return;
      if (ms.done.includes(id)) { this.ev.notify(s, 'Você já cumpriu esta missão.', 'bad'); return; }
      const why = missionBlock(id, s.level, ms.done);
      if (why) { this.ev.notify(s, why, 'bad'); return; }
      if (def.faction && repTier(s.rep[def.faction] ?? 0) < REP.contracts) {
        this.ev.notify(s, `${def.name}: requer ser ${REP.names[REP.contracts]} da ${FACTIONS[def.faction].name}.`, 'bad'); return;
      }
      if (Object.keys(ms.active).length >= MAX_ACTIVE_MISSIONS) {
        this.ev.notify(s, `No máximo ${MAX_ACTIVE_MISSIONS} missões ao mesmo tempo.`, 'bad'); return;
      }
      ms.active[id] = 0; ms.foc = id; (ms.at ??= {})[id] = this.now();
      this.ev.notify(s, `Missão aceita: ${def.name}.`, 'good');
      this.tutorStep(s, 'missao');
      this.ev.progress(s);
      return;
    }
    // receber a recompensa
    if (prog == null) return;
    if (prog < def.goal.count) { this.ev.notify(s, `Ainda falta: ${prog}/${def.goal.count}.`, 'bad'); return; }
    delete ms.active[id];
    logMission(ms, id, this.now());
    if (ms.foc === id) delete ms.foc;
    if (!def.repeat) ms.done.push(id);
    if (def.fim) this.ev.notify(s, def.fim, 'good');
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
    this.gainXp(s, def.reward.xp);
    this.tutorStep(s, 'receber');
    this.ev.progress(s);
  }

  // ---------- primeiros passos ----------
  /** Marca um passo do roteiro de capitão novo. Vale em qualquer ordem, mesmo pulado; o último paga o prêmio. */
  tutorStep(s: PlayerShip, step: TutorStep) {
    const t = s.missions.tut;
    if (!t || t.d.includes(step)) return;
    t.d.push(step);
    if (t.d.length >= TUTOR_STEPS.length) {
      delete t.off;
      s.gold += TUTOR_REWARD.gold;
      const story = suggestMission(s.missions, s.level); // a história começa onde o roteiro acaba
      if (story && missionDef(story).fim && Object.keys(s.missions.active).length < MAX_ACTIVE_MISSIONS) { s.missions.active[story] = 0; s.missions.foc = story; (s.missions.at ??= {})[story] = this.now(); }
      this.ev.notify(s, `Primeiros passos concluídos: ${TUTOR_REWARD.gold} de ouro e ${this.addPearls(s, TUTOR_REWARD.pearls)}.`, 'good');
    }
    this.ev.progress(s);
  }
  /** Onde está a caça mais próxima que o roteiro ou o objetivo em destaque pede, mesmo fora da vista (null = nada a apontar). */
  tutorGuide(s: PlayerShip): [number, number] | null {
    const first = tutorPrey(s.missions), seek = first || s.level > GUIDE_LEVEL || !this.map.persistent ? null : seekOf(s.missions, s.xp);
    const wants = first ? (t: MonsterKey) => t === first : seek && (!seek.sea || seek.sea === this.map.key) ? seek.prey : undefined;
    let best: Vec | null = null, d = Infinity;
    if (wants) for (const o of this.ships.values()) if (o.kind === 'npc' && !o.dead && !o.merc && !o.def.fort && wants(o.type, o.def) && dist(s, o) < d) { best = o; d = dist(s, o); }
    return best && [Math.round(best.x), Math.round(best.y)];
  }
  /** Põe um objetivo em destaque: a seta passa a segui-lo. */
  commandFocus(s: PlayerShip, id: Focus) {
    if (id === 'teste' ? !openTest(s.xp, s.missions.tests) : s.missions.active[id] == null) return;
    s.missions.foc = id;
    this.ev.progress(s);
  }
  /** Pula o roteiro ou o retoma de onde parou. */
  commandTutor(s: PlayerShip, on: boolean) {
    const t = s.missions.tut;
    if (!t || !tutorNext(t) || on === !t.off) return;
    if (on) delete t.off; else t.off = true;
    this.ev.progress(s);
  }

  // ---------- missões do dia ----------
  /** Abre as missões de hoje, se as salvas forem de outro dia. Vira à meia-noite de Brasília, com o capitão no mar ou não. */
  protected rollDaily(s: PlayerShip) {
    this.rollPass(s);
    if (s.level < DAILY.minLevel) return;
    if (s.level >= MASTERY.level && MASTERY_SEAS.some((k) => masteryRank(masteryPoints(k, s.ach.by)) > (s.ach.mae?.[k] ?? 0))) this.checkAch(s); // graus de caçadas antigas
    const today = dayKey(this.now());
    if (s.missions.day?.d !== today) s.missions.day = newDaily(today, s.level);
  }
  /** Conta um passo nas missões do dia. Cada uma paga na hora; a última também paga o prêmio das três. */
  protected dailyStep(s: PlayerShip, match: (g: DailyGoal) => boolean) {
    this.rollDaily(s);
    const day = s.missions.day;
    if (!day) return;
    dailyGoals(day.d, day.lvl).forEach((g, i) => {
      if (day.p[i]! >= g.count || !match(g)) return;
      if (++day.p[i]! < g.count) return;
      const done = dailyDone(day), pearls = dailyPearls(day.lvl);
      this.ev.notify(s, `Missão do dia cumprida (${done}/${DAILY.slots}): ${dailyText(g, SEA_NAMES)}. Prêmio: ${this.addPearls(s, pearls)}.`, 'good');
      this.passPoints(s, PASS.daily);
      if (done < DAILY.slots) return;
      const cards = Math.min(dailyCards(day.lvl), MAX_PIECES - s.pieces.naufragios);
      s.pieces.naufragios += Math.max(0, cards);
      const all = this.addPearls(s, pearls * DAILY.allMul);
      this.ev.notify(s, cards > 0 ? `As três missões do dia cumpridas! ${all} e ${cards} cartas náuticas.` : `As três missões do dia cumpridas! ${all}.`, 'good');
      this.seasonStep(s, 'daily');
    });
  }

  // ---------- passe da temporada ----------
  /** Abre o passe desta temporada, se o salvo for de outra. */
  private rollPass(s: PlayerShip) {
    const k = this.shared.season;
    if (!k || s.level < PASS.minLevel) return;
    const now = this.now(), old = s.missions.pass;
    if (old?.k !== k || old.id !== passId(k, now)) s.missions.pass = newPass(k, now);
  }
  /** Conta um passo nas missões abertas da temporada. */
  protected seasonStep(s: PlayerShip, kind: PassKind, n = 1) {
    const k = this.shared.season;
    this.rollPass(s);
    const pass = s.missions.pass;
    if (!k || !pass || pass.k !== k) return;
    const now = this.now();
    PASS_GOALS.forEach((g, i) => {
      if (g.kind !== kind || pass.p[i]! >= g.count || !passOpen(k, i, now)) return;
      pass.p[i] = Math.min(g.count, pass.p[i]! + n);
      if (pass.p[i]! < g.count) return;
      this.ev.notify(s, `Missão da temporada cumprida: ${passText(g, k)}. ${PASS.goal} pontos no passe.`, 'good');
      this.passPoints(s, PASS.goal);
    });
    if (kind === 'boss') this.passPoints(s, PASS.boss);
  }
  /** Soma pontos ao passe e paga os degraus alcançados. */
  private passPoints(s: PlayerShip, n: number) {
    const k = this.shared.season, pass = s.missions.pass;
    if (!k || !pass || pass.k !== k) return;
    pass.pts = Math.min(PASS_MAX, pass.pts + n);
    while (pass.n < passStep(pass.pts)) {
      const text = this.payPass(s, k, pass.n++);
      this.ev.notify(s, `Passe da temporada, degrau ${pass.n} de ${PASS_STEPS}: ${text}.`, 'good');
    }
  }
  private payPass(s: PlayerShip, k: SeasonKey, step: number): string {
    const g = passPrize(k, step, s.level);
    if (g.kind === 'coin') return this.addCoins(s, SEASONS[k].coin, g.n);
    if (g.kind === 'dobrao') return this.addCoins(s, 'dobrao', g.n);
    if (g.kind === 'pearls') return this.addPearls(s, g.n);
    if (g.kind === 'cards') { s.pieces.naufragios = Math.min(MAX_PIECES, s.pieces.naufragios + g.n); return `${g.n} cartas náuticas`; }
    if (g.kind === 'stock') { s.stock[g.item] = Math.min(MAX_STOCK, s.stock[g.item] + g.n); return `${g.n} ${STOCK_NAME[g.item][1]}`; }
    // o design: quem já o tem leva pérolas no lugar
    return this.addDesign(s, SEASONS[k].design) || this.addPearls(s, 3 * dailyPearls(s.level));
  }

  /** Conta uma criatura afundada nas missões ativas do capitão. */
  protected missionProgress(p: PlayerShip, victim: NpcShip, boarded = false) {
    for (const id of Object.keys(p.missions.active) as MissionKey[]) {
      const def = missionDef(id), g = def.goal, cur = p.missions.active[id]!;
      if (cur >= g.count) continue;
      if ('sea' in g && g.sea && g.sea !== this.map.key) continue;
      if (g.kind === 'visit') continue;
      const counts = g.kind === 'board' ? boarded && !!victim.def.pirate && !victim.merc : g.kind === 'boss' ? !!victim.def.boss : g.kind === 'admiral' ? !!victim.def.admiral : g.kind === 'pirate' ? !!victim.def.pirate && !victim.merc
        : g.element ? victim.def.element === g.element : g.monster ? g.monster === victim.type : !victim.def.pirate; // "criaturas" não conta navios
      if (!counts) continue;
      this.missionStep(p, id);
    }
  }
  /** Soma um passo a uma missão ativa e avisa quando ela se cumpre. */
  private missionStep(p: PlayerShip, id: MissionKey) {
    const def = missionDef(id), n = p.missions.active[id] = p.missions.active[id]! + 1;
    if (n >= def.goal.count) this.ev.notify(p, `Missão cumprida: ${def.name}! Receba a recompensa na janela de Missões.`, 'good');
  }
  /** Lugares da história: conta o próximo quando o navio passa por ele. */
  tickVisits(p: PlayerShip) {
    for (const id in p.missions.active) {
      const k = id as MissionKey, prog = p.missions.active[k]!, at = visitSpot(k, prog, this.map.key);
      if (!at || dist(p, at) > VISIT_RADIUS) continue;
      this.missionStep(p, k);
      const left = missionDef(k).goal.count - prog - 1;
      if (left) this.ev.notify(p, left === 1 ? 'Lugar encontrado. Falta 1.' : `Lugar encontrado. Faltam ${left}.`, 'good');
      this.ev.progress(p);
    }
  }

  // ---------- estaleiro ----------
  /** Compra um navio novo (nível e preço) e já embarca nele. */
  commandBuyShip(s: PlayerShip, model: ShipModelKey) {
    const def = SHIP_MODELS[model];
    if (!def || s.dead) return;
    if (s.fleet.includes(model)) { this.commandSwitchShip(s, model); return; }
    if (s.level < def.level) { this.ev.notify(s, `${def.name}: requer nível ${def.level}.`, 'bad'); return; }
    if (!this.pay(s, cutPrice(def.price, s.bonus.price))) return;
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
    if (!this.pay(s, mulPrice(d.price, n))) return;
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
    s.bonus = bonusOf(s.skills, model, s.gear, this.extraBonus(s)); // cada navio tem os próprias extensões
    const st = shipStats(def, s.bonus);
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
    if (g.pearls) this.addPearls(s, g.pearls);
    this.ev.notify(s, `Compra feita: ${o.name} por ${coinName(o.coin, o.price)}.`, 'good');
    this.ev.progress(s);
  }
}
