// Liga mensal e regata semanal: soma pontos no banco, fecha o ciclo, promove e entrega os prêmios (na hora, ou no próximo login).
import {
  DIVISIONS, DIVISION_KEYS, ELITE_DESIGNS, INSIGNIA_PER_PEARL, LEAGUE, MAX_COINS, MAX_PEARLS, PODIUM_PEARLS, coinName, dayKey, eliteLevel, leagueCut, leagueEnd, leagueKey, leagueMonth,
  nextDivision, playerLevel, seasonKey,
  REGATTA, MAPS, CENTER, MEDAL_ICON, courseLength, fmtRace, regattaCourse, regattaMedal,
  type DesignKey, type DivisionKey, type LeagueSnap, type LeagueStanding, type ServerMsg,
} from '@seawar/shared';
import type { LeaguePrize, LeagueRow, Progress, Repo } from '../db/repo.ts';
import type { PlayerShip } from './world.ts';

export interface LeagueHooks {
  online(accountId: number): PlayerShip | undefined;
  onlineAll(): PlayerShip[];
  send(p: PlayerShip, msg: ServerMsg): void;
  broadcast(msg: ServerMsg): void;
  /** o capitão ganhou pérolas: salvar */
  changed(p: PlayerShip): void;
  /** retrato para gravar junto com a entrega do prêmio */
  progress?(p: PlayerShip): Progress;
  /** fila da conta */
  order?(accountId: number, fn: () => Promise<void>): Promise<void>;
  /** a liga ou o bônus do mês mudou: recalcular o navio */
  restat?(p: PlayerShip): void;
  /** entrega um design (nada se já tinha) */
  design?(p: PlayerShip, k: DesignKey): void;
}

/** "2026-12-14" → "14/12" */
const dayMonth = (season: string) => `${season.slice(8, 10)}/${season.slice(5, 7)}`;

export class LeagueService {
  /** relógio em ms (os testes trocam) */
  now: () => number = Date.now;
  season: string;
  /** semana da regata */
  week: string;
  /** pontos do mês de quem está online */
  private pts = new Map<number, number>();
  private busy = false;

  constructor(private repo: Repo, private hooks: LeagueHooks) {
    this.season = leagueKey(this.now()); this.week = seasonKey(this.now());
  }

  /** Ao ligar: fecha os meses e as semanas que ficaram abertos (servidor desligado na virada). */
  async load() {
    this.season = leagueKey(this.now()); this.week = seasonKey(this.now());
    const open = await this.repo.openSeasons();
    for (const s of open.months) if (s < this.season) await this.close(s);
    for (const w of open.weeks) if (w < this.week) await this.closeWeek(w);
  }

  points(accountId: number) { return this.pts.get(accountId) ?? 0; }

  async onLogin(p: PlayerShip) {
    this.pts.set(p.accountId, (await this.repo.leagueMine(this.season, p.accountId)).points);
    this.setStanding(p, await this.repo.leagueStanding(p.accountId));
    this.giveDesigns(p);
    await this.deliver(p);
  }
  onLogout(accountId: number) { this.pts.delete(accountId); }

  private setStanding(p: PlayerShip, s: LeagueStanding) { p.league = s; this.hooks.restat?.(p); }
  /** Designs do Nível de Elite que o capitão já alcançou. */
  private giveDesigns(p: PlayerShip) { const lvl = eliteLevel(p.league.elite); for (const d of ELITE_DESIGNS) if (lvl >= d.level) this.hooks.design?.(p, d.design); }

  /** Pontos de elite: contam no mês e na carreira. */
  add(p: PlayerShip, points: number) {
    if (!(points > 0)) return;
    const n = Math.floor(points), was = this.points(p.accountId), lvl = eliteLevel(p.league.elite);
    this.pts.set(p.accountId, was + n);
    p.league.elite += n;
    this.repo.addLeaguePoints(this.season, p.accountId, n, dayKey(this.now())).catch((e) => console.error('[liga]', e));
    if (was < LEAGUE.active && was + n >= LEAGUE.active) {
      const d = DIVISIONS[p.league.div];
      this.hooks.send(p, { type: 'notice', text: `${d.icon} Você entrou na disputa da liga ${d.name} deste mês! Prêmio no fechamento: ${d.pearls} pérolas.`, kind: 'good' });
    }
    const now = eliteLevel(p.league.elite);
    if (now > lvl) { this.hooks.send(p, { type: 'notice', text: `✴ Nível de Elite ${now}!`, kind: 'good' }); this.giveDesigns(p); }
  }

  async snap(p: PlayerShip): Promise<LeagueSnap> {
    const { div } = p.league, mine = await this.repo.leagueMine(this.season, p.accountId);
    const top = await this.repo.leagueTable(this.season, LEAGUE.top, div);
    return {
      season: this.season, end: leagueEnd(this.season),
      top: top.map((r) => ({ name: r.name, points: r.points })),
      active: await this.repo.leagueActive(this.season, div, LEAGUE.active),
      me: { points: this.points(p.accountId), rank: await this.repo.leagueRank(this.season, p.accountId), days: mine.days },
      regatta: { top: (await this.repo.regattaTable(this.week, REGATTA.top)).map((r) => ({ name: r.name, ms: r.ms })), me: await this.repo.regattaMine(this.week, p.accountId), len: Math.round(this.courseLen()) },
    };
  }

  /** Comprimento do percurso da semana (o mesmo para todos). */
  private courseLen() { const m = MAPS.principal; return courseLength(regattaCourse(this.week, { w: m.w, h: m.h, islands: m.islands, start: CENTER }), CENTER); }
  /** Chegada da regata: guarda a marca da semana; melhorar a marca com medalha dá pérolas. */
  async regatta(p: PlayerShip, ms: number, len: number) {
    const { best, improved } = await this.repo.regattaRecord(this.week, p.accountId, ms);
    const { rank } = await this.repo.regattaMine(this.week, p.accountId);
    const medal = regattaMedal(ms / 1000, len);
    if (!improved) { this.hooks.send(p, { type: 'notice', text: `Sua melhor marca da semana continua ${fmtRace(best)} (${rank}º lugar).` }); this.hooks.send(p, { type: 'league', league: await this.snap(p) }); return; }
    const pearls = medal ? REGATTA.pearls[medal] : 0;
    if (pearls) { p.pearls = Math.min(MAX_PEARLS, p.pearls + pearls); this.hooks.changed(p); }
    this.hooks.send(p, { type: 'notice', kind: 'good', text: `🏁 Nova marca da semana: ${fmtRace(ms)}, ${rank}º lugar na regata${pearls ? `. ${MEDAL_ICON[medal!]} +${pearls} pérolas` : ''}. Os três primeiros da semana levam ${REGATTA.prizes.join(', ')} pérolas.` });
    if (rank === 1) this.hooks.broadcast({ type: 'announce', kind: 'good', text: `🚩 ${p.name} lidera a Regata das Boias da semana com ${fmtRace(ms)}!` });
    this.hooks.send(p, { type: 'league', league: await this.snap(p) });
  }

  /** Uma vez por segundo: virou o mês ou a semana? Fecha o que acabou. */
  async tick() {
    const month = leagueKey(this.now()), week = seasonKey(this.now());
    if ((month === this.season && week === this.week) || this.busy) return;
    this.busy = true;
    try {
      if (month !== this.season) {
        const old = this.season;
        this.season = month;
        for (const id of this.pts.keys()) this.pts.set(id, 0);
        await this.close(old);
      }
      if (week !== this.week) { const old = this.week; this.week = week; await this.closeWeek(old); }
    } finally { this.busy = false; }
  }

  /** Fecha o mês: em cada liga, o terço de cima dos ativos ganha o bônus do mês seguinte e, se cumprir a meta, sobe. */
  private async close(season: string) {
    const all = (await this.repo.leagueTable(season)).filter((r) => r.points >= LEAGUE.active);
    const until = leagueEnd(season, 1), moves: { accountId: number; div: DivisionKey; buff?: LeagueStanding['buff'] }[] = [], rewards: (LeaguePrize & { accountId: number })[] = [];
    for (const div of DIVISION_KEYS) {
      const rows = all.filter((r) => r.div === div), cut = leagueCut(rows.length), next = nextDivision(div);
      for (const [i, r] of rows.entries()) {
        const up = i < cut && next && await this.meets(r, next) ? next : null, now = up ?? div, won = i < cut && until > this.now();
        moves.push({ accountId: r.accountId, div: now, ...(won ? { buff: { div: now, until } } : {}) });
        const pearls = DIVISIONS[div].pearls + (PODIUM_PEARLS[all.indexOf(r)] ?? 0), { dobrao } = DIVISIONS[div];
        rewards.push({ accountId: r.accountId, pearls, dobrao, insignia: Math.round(pearls * INSIGNIA_PER_PEARL),
          text: `Liga de ${leagueMonth(season)}: ${i + 1}º lugar da ${DIVISIONS[div].name}, com ${r.points} pontos de elite.${up ? ` Você subiu para a liga ${DIVISIONS[up].name}!` : ''}${won ? ' Bônus do mês ligado.' : ''}` });
      }
    }
    if (!(await this.repo.closeSeason(season, rewards, this.now(), moves))) return;
    const champ = all[0];
    if (champ) this.hooks.broadcast({ type: 'announce', kind: 'good', text: `🏆 A liga de ${leagueMonth(season)} terminou! Campeão: ${champ.name}, com ${champ.points} pontos de elite.` });
    for (const p of this.hooks.onlineAll()) {
      const m = moves.find((x) => x.accountId === p.accountId);
      this.setStanding(p, { div: m?.div ?? p.league.div, elite: p.league.elite, ...(m?.buff ? { buff: m.buff } : {}) });
    }
    await this.deliverAll();
  }
  /** O capitão cumpre a meta de pontos, dias e nível desta liga? */
  private async meets(r: LeagueRow, div: DivisionKey) {
    const { need } = DIVISIONS[div];
    return r.points >= need.points && r.days >= need.days && (need.level <= 1 || (await this.levelOf(r.accountId)) >= need.level);
  }
  private async levelOf(accountId: number) {
    const on = this.hooks.online(accountId);
    if (on) return on.level;
    const p = await this.repo.getProgress(accountId);
    return p ? playerLevel(p.xp, p.missions.tests) : 1;
  }

  /** Fecha a semana da regata: os três primeiros levam pérolas. */
  private async closeWeek(week: string) {
    const rows = await this.repo.regattaTable(week, REGATTA.prizes.length);
    const rewards = rows.map((r, i) => ({ accountId: r.accountId, pearls: REGATTA.prizes[i]!, dobrao: 0, insignia: Math.round(REGATTA.prizes[i]! * REGATTA.insignia),
      text: `Regata das Boias da semana de ${dayMonth(week)}: ${i + 1}º lugar com ${fmtRace(r.ms)}.` }));
    if (rewards.length && await this.repo.closeSeason(week, rewards, this.now())) await this.deliverAll();
  }
  private async deliverAll() { for (const p of this.hooks.onlineAll()) await this.deliver(p).catch((e) => console.error('[liga]', e)); }

  /** Entrega os prêmios guardados para este capitão. */
  private deliver(p: PlayerShip): Promise<void> {
    return this.hooks.order ? this.hooks.order(p.accountId, () => this.pay(p)) : this.pay(p);
  }
  private async pay(p: PlayerShip) {
    if (this.hooks.online(p.accountId) !== p) return; // saiu: fica para o próximo login
    const { progress } = this.hooks, before = { pearls: p.pearls, insignia: p.coins.insignia, dobrao: p.coins.dobrao };
    const credit = (rows: LeaguePrize[]) => {
      for (const r of rows) {
        p.pearls = Math.min(MAX_PEARLS, p.pearls + r.pearls);
        p.coins.insignia = Math.min(MAX_COINS, p.coins.insignia + r.insignia);
        p.coins.dobrao = Math.min(MAX_COINS, p.coins.dobrao + r.dobrao);
      }
    };
    let list: LeaguePrize[];
    // o prêmio some da fila e entra no capitão na mesma gravação: ou os dois, ou nenhum
    try { list = await this.repo.takeLeagueRewards(p.accountId, progress && ((rows) => { credit(rows); return progress(p); })); } catch (e) {
      p.pearls = before.pearls; p.coins.insignia = before.insignia; p.coins.dobrao = before.dobrao;
      throw e;
    }
    if (!list.length) return;
    if (!progress) credit(list);
    for (const r of list) {
      if (!r.pearls && !r.dobrao && !r.insignia) { this.hooks.send(p, { type: 'notice', text: r.text, kind: 'good' }); continue; } // só um recado guardado
      this.hooks.send(p, { type: 'notice', text: `🏆 ${r.text} Prêmio: ${r.pearls} pérolas, ${r.dobrao ? `${coinName('dobrao', r.dobrao)}, ` : ''}${coinName('insignia', r.insignia)}.`, kind: 'good' });
    }
    this.hooks.changed(p);
  }
}
