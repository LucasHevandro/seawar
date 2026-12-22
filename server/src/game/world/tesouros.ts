// O que boia no mar (baús, brilhos, destroços), criaturas de evento e a Regata das Boias.
import {
  withArticle,
  BONUS_MAPS, FESTA, FORT_PERKS, GLINT, LEAGUE, MAX_PIECES, MAX_STOCK, MEDAL_ICON, PEARL_RACE, PIECE_MAPS, REGATTA, WRECK, ZONES, courseLength, fmtRace,
  piecesNeeded, regattaCourse, regattaMedal, regattaTimes, seaName, seasonKey, type MonsterKey, type StockKey,
} from '@seawar/shared';
import { DT, STOCK_NAME, dist, rand, type Vec, type PlayerShip, type NpcShip } from './comum.ts';
import { Base } from './base.ts';

export abstract class Tesouros extends Base {

  // ---------- eventos ----------
  /** Criatura de evento (Kraken): nasce na zona dela e avisa todos os mares. */
  spawnEventMonster(type: MonsterKey, at?: Vec): NpcShip {
    const m = this.spawnMonster(type, at);
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `${withArticle(m.name)} subiu no ${ZONES[m.def.zone].name} ${seaName(this.map.key, 'do')}! Siga a ☠ na carta náutica.` });
    return m;
  }
  /** Criatura de evento viva (de um tipo, se dado). */
  eventMonsterAlive(type?: MonsterKey) { return [...this.ships.values()].some((o) => o.kind === 'npc' && o.def.event && (!type || o.type === type) && !o.dead); }
  /** Fim do evento: a criatura volta ao fundo. */
  removeEventMonsters(type?: MonsterKey) {
    for (const o of [...this.ships.values()]) if (o.kind === 'npc' && o.def.event && (!type || o.type === type)) this.removeShip(o.id);
  }
  /** Ponto em mar aberto: longe do porto, das ilhas e das passagens (null = não achou). */
  protected openSpot(): Vec | null {
    const h = this.map.harbor;
    for (let k = 0; k < 60; k++) {
      const p = { x: rand(200, this.map.w - 200), y: rand(200, this.map.h - 200) };
      if (h && dist(p, h) < h.r + 250) continue;
      if (this.map.islands.some((is) => dist(p, is) < is.r + 80)) continue;
      if (this.map.passages.some((g) => dist(p, g) < g.r + 150)) continue;
      return p;
    }
    return null;
  }
  /** Corrida das Pérolas: espalha baús fora do porto e das ilhas. */
  spawnChests(n: number = PEARL_RACE.chestsPerSea) {
    for (let i = 0; i < n; i++) {
      const p = this.openSpot();
      if (p) this.chests.push({ id: this.shared.nextId++, ...p });
    }
  }
  /** Brilhos no mar: cada um guarda uma peça de mapa. */
  spawnGlints(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.openSpot();
      if (p) this.glints.push({ id: this.shared.nextId++, ...p });
    }
  }
  protected tickGlints() {
    for (let i = this.glintT.length - 1; i >= 0; i--) {
      if ((this.glintT[i]! -= DT) > 0) continue;
      this.glintT.splice(i, 1);
      this.spawnGlints(1);
    }
  }
  /** Destroços boiando (mares permanentes). */
  spawnWrecks(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.openSpot();
      if (p) this.wrecks.push({ id: this.shared.nextId++, ...p });
    }
  }
  protected tickWrecks() {
    for (let i = this.wreckT.length - 1; i >= 0; i--) {
      if ((this.wreckT[i]! -= DT) > 0) continue;
      this.wreckT.splice(i, 1);
      this.spawnWrecks(1);
    }
  }
  protected pickWreck(s: PlayerShip) {
    const i = this.wrecks.findIndex((w) => dist(w, s) < WRECK.pickup);
    if (i < 0) return;
    this.wrecks.splice(i, 1);
    if (this.map.persistent) this.wreckT.push(rand(WRECK.respawn[0], WRECK.respawn[1]));
    const g = Math.floor(rand(WRECK.gold[0], WRECK.gold[1] + 1) + WRECK.goldPerLevel * this.map.minLevel);
    s.gold += g;
    const parts = [`${g} de ouro`];
    const add = (k: StockKey, n: number) => { const q = Math.min(n, MAX_STOCK - s.stock[k]); if (q > 0) { s.stock[k] += q; parts.push(`${q} ${STOCK_NAME[k][q === 1 ? 0 : 1]}`); } };
    if (Math.random() < WRECK.kit) add('kit', 1);
    if (Math.random() < WRECK.marujo) add('marujo', Math.floor(rand(1, 4)));
    if (Math.random() < WRECK.ammo) add((['corrente', 'brasa', 'peconha'] as const)[Math.floor(Math.random() * 3)]!, Math.floor(rand(10, 26)));
    this.ev.notify(s, `📦 Destroços recolhidos: ${parts.join(', ')}.`, 'good');
    this.ev.progress(s);
  }
  protected pickGlint(s: PlayerShip) {
    const i = this.glints.findIndex((g) => dist(g, s) < GLINT.pickup);
    if (i < 0) return;
    this.glints.splice(i, 1);
    if (this.map.persistent) this.glintT.push(rand(GLINT.respawn[0], GLINT.respawn[1]));
    const fort = this.holdsFortHere(s);
    this.glintReward(s, fort);
    // forte do clã neste mar: às vezes o brilho rende duas vezes
    if (fort && Math.random() < FORT_PERKS.glintExtra) { this.ev.notify(s, '🏰 O forte do seu clã guarda este mar: o brilho rendeu em dobro.', 'good'); this.glintReward(s, fort); }
    this.ev.progress(s);
  }
  protected glintReward(s: PlayerShip, fort: boolean) {
    const open = PIECE_MAPS.filter((k) => s.level >= BONUS_MAPS[k].minLevel && s.pieces[k] < MAX_PIECES);
    if (!open.length) {
      const g = Math.floor(rand(GLINT.gold[0], GLINT.gold[1] + 1) * (fort ? 1 + FORT_PERKS.glintGold : 1));
      s.gold += g;
      const next = Math.min(...PIECE_MAPS.map((k) => BONUS_MAPS[k].minLevel));
      this.ev.notify(s, `O brilho era só um punhado de moedas: ${g} de ouro. Peças de mapa aparecem a partir do nível ${next}.`, 'good');
    } else {
      const k = open[Math.floor(Math.random() * open.length)]!, need = piecesNeeded(k);
      s.pieces[k]++;
      this.ev.notify(s, `Peça de mapa: ${BONUS_MAPS[k].name} (${s.pieces[k]}/${need}).${s.pieces[k] === need ? ' Mapa completo! Abra pela barra (Mapa bônus) quando estiver no porto.' : ''}`, 'good');
    }
  }
  clearChests() { this.chests.length = 0; }
  protected pickChest(s: PlayerShip) {
    const i = this.chests.findIndex((c) => dist(c, s) < PEARL_RACE.pickup);
    if (i < 0) return;
    const c = this.chests.splice(i, 1)[0]!;
    const got = this.addPearls(s, Math.floor(rand(PEARL_RACE.pearls[0], PEARL_RACE.pearls[1] + 1)));
    this.ev.notify(s, `Baú das pérolas: ${got} e ${this.addCoins(s, 'ficha', FESTA.chest)}!`, 'good');
    this.ev.score?.(s, LEAGUE.chest);
    this.ev.progress(s);
  }

  // ---------- Regata das Boias ----------
  /** Larga (no porto do Mar do Farol) ou desiste da regata. */
  commandRegatta(s: PlayerShip, action: 'start' | 'stop') {
    if (action === 'stop') {
      if (!s.regatta) return;
      s.regatta = null;
      this.ev.notify(s, 'Você desistiu da regata.');
      return;
    }
    if (s.dead) return;
    if (s.regatta) { this.ev.notify(s, 'Você já está na regata: siga as boias.', 'bad'); return; }
    if (this.map.key !== 'principal' || !this.map.harbor) { this.ev.notify(s, 'A Regata das Boias larga do porto do Mar do Farol.', 'bad'); return; }
    if (!this.inPort(s)) { this.ev.notify(s, 'A largada é no porto: volte ao farol para correr.', 'bad'); return; }
    if (s.bonusCd) { this.ev.notify(s, 'Termine a viagem para o mapa bônus antes.', 'bad'); return; }
    const pts = regattaCourse(seasonKey(Date.now()), { w: this.map.w, h: this.map.h, islands: this.map.islands, harbor: this.map.harbor });
    const len = courseLength(pts, this.map.harbor), times = regattaTimes(len);
    s.regatta = { i: 0, t: 0, pts, len, lim: times.limit };
    this.ev.notify(s, `🚩 Largada! Passe pelas ${pts.length - 1} boias na ordem e volte ao farol. Ouro em ${fmtRace(times.ouro * 1000)}, prata em ${fmtRace(times.prata * 1000)}, bronze em ${fmtRace(times.bronze * 1000)}.`, 'good');
  }
  protected tickRegatta(s: PlayerShip) {
    const r = s.regatta!;
    if (s.dead) { s.regatta = null; this.ev.notify(s, 'Seu navio afundou: a regata acabou.', 'bad'); return; }
    r.t += DT;
    if (r.t > r.lim) { s.regatta = null; this.ev.notify(s, 'O tempo da regata acabou. Tente de novo pelo porto.', 'bad'); return; }
    const b = r.pts[r.i]!;
    // a chegada é entrar no porto: o farol fica em cima do píer
    if (r.i === r.pts.length - 1 ? !this.inPort(s) : dist(s, b) > REGATTA.radius) return;
    r.i++;
    if (r.i < r.pts.length) {
      this.ev.notify(s, r.i === r.pts.length - 1 ? `🚩 Boia ${r.i}/${r.pts.length - 1}! Agora volte ao farol.` : `🚩 Boia ${r.i}/${r.pts.length - 1} · ${fmtRace(r.t * 1000)}`);
      return;
    }
    // chegada
    s.regatta = null;
    const ms = Math.round(r.t * 1000), medal = regattaMedal(r.t, r.len);
    const gold = Math.round((REGATTA.gold + REGATTA.goldPerLevel * s.level) * (medal === 'ouro' ? 2 : medal === 'prata' ? 1.5 : medal === 'bronze' ? 1.2 : 1));
    s.gold += gold;
    this.ev.notify(s, `🏁 Chegada em ${fmtRace(ms)}${medal ? ` ${MEDAL_ICON[medal]} medalha de ${medal}` : ''}! ${gold} de ouro.`, 'good');
    this.ev.regatta?.(s, ms, r.len);
    this.ev.progress(s);
  }
}
