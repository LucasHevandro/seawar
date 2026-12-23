// O que boia no mar (baús, brilhos, destroços), criaturas de evento e a Regata das Boias.
import {
  withArticle,
  BONUS_MAPS, CARTAS, FESTA, FORT_PERKS, GLINT, MAX_PIECES, MAX_STOCK, MEDAL_ICON, PEARL_RACE, PIECE_KINDS, REGATTA, WRECK, courseLength, fmtRace,
  piecesNeeded, regattaCourse, regattaMedal, regattaTimes, seaName, seasonKey, type MonsterKey, type StockKey,
} from '@seawar/shared';
import { DT, STOCK_NAME, dist, rand, type Vec, type PlayerShip, type NpcShip } from './comum.ts';
import { Base } from './base.ts';

export abstract class Tesouros extends Base {

  // ---------- eventos ----------
  /** Criatura de evento (Kraken): nasce num ponto qualquer e avisa todos os mares. */
  spawnEventMonster(type: MonsterKey, at?: Vec): NpcShip {
    const m = this.spawnMonster(type, at);
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `${withArticle(m.name)} subiu ${seaName(this.map.key, 'no')}! Siga a ☠ na carta náutica.` });
    return m;
  }
  /** Criatura de evento viva (de um tipo, se dado). */
  eventMonsterAlive(type?: MonsterKey) { return [...this.ships.values()].some((o) => o.kind === 'npc' && o.def.event && (!type || o.type === type) && !o.dead); }
  /** Fim do evento: a criatura volta ao fundo. */
  removeEventMonsters(type?: MonsterKey) {
    for (const o of [...this.ships.values()]) if (o.kind === 'npc' && o.def.event && (!type || o.type === type)) this.removeShip(o.id);
  }
  /** Corrida das Pérolas: espalha baús longe das ilhas. */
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
    this.dailyStep(s, (g) => g.kind === 'wreck');
    this.seasonStep(s, 'wreck');
    this.ev.progress(s);
  }
  protected pickGlint(s: PlayerShip) {
    const i = this.glints.findIndex((g) => dist(g, s) < GLINT.pickup);
    if (i < 0) return;
    this.glints.splice(i, 1);
    if (this.map.persistent) this.glintT.push(rand(GLINT.respawn[0], GLINT.respawn[1]));
    const fort = this.holdsFortHere(s);
    this.glintReward(s, fort);
    this.testStep(s, (g) => g.kind === 'glint');
    this.dailyStep(s, (g) => g.kind === 'glint');
    this.seasonStep(s, 'glint');
    // forte do clã neste mar: às vezes o brilho rende duas vezes
    if (fort && Math.random() < FORT_PERKS.glintExtra) { this.ev.notify(s, '🏰 O forte do seu clã guarda este mar: o brilho rendeu em dobro.', 'good'); this.glintReward(s, fort); }
    this.ev.progress(s);
  }
  protected glintReward(s: PlayerShip, fort: boolean) {
    const open = PIECE_KINDS.filter((k) => s.level >= BONUS_MAPS[k].minLevel && s.pieces[k] < MAX_PIECES);
    if (!open.length) {
      const g = Math.floor(rand(GLINT.gold[0], GLINT.gold[1] + 1) * (fort ? 1 + FORT_PERKS.glintGold : 1));
      s.gold += g;
      const next = Math.min(...PIECE_KINDS.map((k) => BONUS_MAPS[k].minLevel));
      this.ev.notify(s, `O brilho era só um punhado de moedas: ${g} de ouro. Peças de mapa aparecem a partir do nível ${next}.`, 'good');
    } else {
      const k = open[Math.floor(Math.random() * open.length)]!, need = piecesNeeded(k);
      if (k === 'naufragios' && Math.random() >= CARTAS.glint) {
        const g = Math.floor(rand(GLINT.gold[0], GLINT.gold[1] + 1) * (fort ? 1 + FORT_PERKS.glintGold : 1));
        s.gold += g;
        this.ev.notify(s, `O brilho era um punhado de moedas: ${g} de ouro.`, 'good');
        return;
      }
      s.pieces[k]++;
      this.ev.notify(s, `${k === 'naufragios' ? 'Carta náutica' : 'Peça de mapa'}: ${BONUS_MAPS[k].name} (${s.pieces[k]}/${need}).${s.pieces[k] === need ? ' Mapa completo! Abra pela barra, em Outros itens.' : ''}`, 'good');
    }
  }
  clearChests() { this.chests.length = 0; }
  protected pickChest(s: PlayerShip) {
    const i = this.chests.findIndex((c) => dist(c, s) < PEARL_RACE.pickup);
    if (i < 0) return;
    const c = this.chests.splice(i, 1)[0]!;
    const got = this.addPearls(s, Math.floor(rand(PEARL_RACE.pearls[0], PEARL_RACE.pearls[1] + 1)));
    this.ev.notify(s, `Baú das pérolas: ${got} e ${this.addCoins(s, 'ficha', FESTA.chest)}!`, 'good');
    this.ev.progress(s);
  }

  // ---------- Regata das Boias ----------
  /** Larga (na boia do meio do Mar do Farol) ou desiste da regata. */
  commandRegatta(s: PlayerShip, action: 'start' | 'stop') {
    if (action === 'stop') {
      if (!s.regatta) return;
      s.regatta = null;
      this.ev.notify(s, 'Você desistiu da regata.');
      return;
    }
    if (s.dead) return;
    if (s.regatta) { this.ev.notify(s, 'Você já está na regata: siga as boias.', 'bad'); return; }
    if (this.map.key !== 'principal') { this.ev.notify(s, 'A Regata das Boias larga do meio do Mar do Farol.', 'bad'); return; }
    if (dist(s, this.map.spawn) > REGATTA.radius * 2) { this.ev.notify(s, 'A largada é na boia do meio do mar: chegue perto dela para correr.', 'bad'); return; }
    if (s.bonusCd) { this.ev.notify(s, 'Termine a viagem para o mapa bônus antes.', 'bad'); return; }
    const pts = regattaCourse(seasonKey(Date.now()), { w: this.map.w, h: this.map.h, islands: this.map.islands, start: this.map.spawn });
    const len = courseLength(pts, this.map.spawn), times = regattaTimes(len);
    s.regatta = { i: 0, t: 0, pts, len, lim: times.limit };
    this.ev.notify(s, `🚩 Largada! Passe pelas ${pts.length - 1} boias na ordem e volte à largada. Ouro em ${fmtRace(times.ouro * 1000)}, prata em ${fmtRace(times.prata * 1000)}, bronze em ${fmtRace(times.bronze * 1000)}.`, 'good');
  }
  protected tickRegatta(s: PlayerShip) {
    const r = s.regatta!;
    if (s.dead) { s.regatta = null; this.ev.notify(s, 'Seu navio afundou: a regata acabou.', 'bad'); return; }
    r.t += DT;
    if (r.t > r.lim) { s.regatta = null; this.ev.notify(s, 'O tempo da regata acabou. Tente de novo pela largada.', 'bad'); return; }
    const b = r.pts[r.i]!;
    if (dist(s, b) > REGATTA.radius) return;
    r.i++;
    if (r.i < r.pts.length) {
      this.ev.notify(s, r.i === r.pts.length - 1 ? `🚩 Boia ${r.i}/${r.pts.length - 1}! Agora volte à largada.` : `🚩 Boia ${r.i}/${r.pts.length - 1} · ${fmtRace(r.t * 1000)}`);
      return;
    }
    // chegada
    s.regatta = null;
    const ms = Math.round(r.t * 1000), medal = regattaMedal(r.t, r.len);
    const gold = Math.round((REGATTA.gold + REGATTA.goldPerRank * s.rank) * (medal === 'ouro' ? 2 : medal === 'prata' ? 1.5 : medal === 'bronze' ? 1.2 : 1));
    s.gold += gold;
    this.ev.notify(s, `🏁 Chegada em ${fmtRace(ms)}${medal ? ` ${MEDAL_ICON[medal]} medalha de ${medal}` : ''}! ${gold} de ouro.`, 'good');
    this.ev.regatta?.(s, ms, r.len);
    this.ev.progress(s);
  }
}
