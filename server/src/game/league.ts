// Liga semanal: soma pontos no banco, fecha a temporada e entrega os prêmios (na hora, ou no próximo login).
import {
  DIVISIONS, INSIGNIA_PER_PEARL, LEAGUE, MAX_COINS, MAX_PEARLS, coinName, divisionOf, seasonEnd, seasonKey, seasonPrize,
  REGATTA, MAPS, HARBOR, MEDAL_ICON, courseLength, fmtRace, regattaCourse, regattaMedal,
  type LeagueSnap, type ServerMsg,
} from '@seawar/shared';
import type { Progress, Repo } from '../db/repo.ts';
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
}

/** "2026-12-14" → "14/12" */
const dayMonth = (season: string) => `${season.slice(8, 10)}/${season.slice(5, 7)}`;

export class LeagueService {
  /** relógio em ms (os testes trocam) */
  now: () => number = Date.now;
  season: string;
  /** pontos da temporada atual de quem está online */
  private pts = new Map<number, number>();
  private busy = false;

  constructor(private repo: Repo, private hooks: LeagueHooks) {
    this.season = seasonKey(this.now());
  }

  /** Ao ligar: fecha temporadas passadas que ficaram abertas (servidor desligado na virada). */
  async load() {
    this.season = seasonKey(this.now());
    for (const s of await this.repo.openSeasons()) if (s < this.season) await this.close(s);
  }

  points(accountId: number) { return this.pts.get(accountId) ?? 0; }

  async onLogin(p: PlayerShip) {
    this.pts.set(p.accountId, await this.repo.leaguePoints(this.season, p.accountId));
    await this.deliver(p);
  }
  onLogout(accountId: number) { this.pts.delete(accountId); }

  add(p: PlayerShip, points: number) {
    if (!(points > 0)) return;
    const before = this.points(p.accountId), after = before + Math.floor(points);
    this.pts.set(p.accountId, after);
    this.repo.addLeaguePoints(this.season, p.accountId, points).catch((e) => console.error('[liga]', e));
    const d0 = divisionOf(before), d1 = divisionOf(after);
    if (d1 && d1 !== d0) {
      const d = DIVISIONS[d1];
      this.hooks.send(p, { type: 'notice', text: `${d.icon} Você chegou à divisão ${d.name} da liga! Prêmio no fim da temporada: ${d.pearls} pérolas.`, kind: 'good' });
    }
  }

  async snap(p: PlayerShip): Promise<LeagueSnap> {
    const top = await this.repo.leagueTable(this.season, LEAGUE.top);
    return {
      season: this.season, end: seasonEnd(this.now()),
      top: top.map((r) => ({ name: r.name, points: r.points })),
      me: { points: this.points(p.accountId), rank: await this.repo.leagueRank(this.season, p.accountId) },
      regatta: { top: (await this.repo.regattaTable(this.season, REGATTA.top)).map((r) => ({ name: r.name, ms: r.ms })), me: await this.repo.regattaMine(this.season, p.accountId), len: Math.round(this.courseLen()) },
    };
  }

  /** Comprimento do percurso da semana (o mesmo para todos). */
  private courseLen() { const m = MAPS.principal; return courseLength(regattaCourse(this.season, { w: m.w, h: m.h, islands: m.islands, harbor: HARBOR }), HARBOR); }
  /** Chegada da regata: guarda a marca da semana; melhorar a marca com medalha dá pérolas. */
  async regatta(p: PlayerShip, ms: number, len: number) {
    const { best, improved } = await this.repo.regattaRecord(this.season, p.accountId, ms);
    const { rank } = await this.repo.regattaMine(this.season, p.accountId);
    const medal = regattaMedal(ms / 1000, len);
    if (!improved) { this.hooks.send(p, { type: 'notice', text: `Sua melhor marca da semana continua ${fmtRace(best)} (${rank}º lugar).` }); this.hooks.send(p, { type: 'league', league: await this.snap(p) }); return; }
    const pearls = medal ? REGATTA.pearls[medal] : 0;
    if (pearls) { p.pearls = Math.min(MAX_PEARLS, p.pearls + pearls); this.hooks.changed(p); }
    this.hooks.send(p, { type: 'notice', kind: 'good', text: `🏁 Nova marca da semana: ${fmtRace(ms)}, ${rank}º lugar na regata${pearls ? `. ${MEDAL_ICON[medal!]} +${pearls} pérola${pearls === 1 ? '' : 's'}` : ''}. Os três primeiros da semana levam ${REGATTA.prizes.join(', ')} pérolas.` });
    if (rank === 1) this.hooks.broadcast({ type: 'announce', kind: 'good', text: `🚩 ${p.name} lidera a Regata das Boias da semana com ${fmtRace(ms)}!` });
    this.hooks.send(p, { type: 'league', league: await this.snap(p) });
  }

  /** Uma vez por segundo: virou a semana? Fecha a temporada que acabou. */
  async tick() {
    const k = seasonKey(this.now());
    if (k === this.season || this.busy) return;
    this.busy = true;
    try {
      const old = this.season;
      this.season = k;
      for (const id of this.pts.keys()) this.pts.set(id, 0);
      await this.close(old);
    } finally { this.busy = false; }
  }

  private async close(season: string) {
    const table = await this.repo.leagueTable(season);
    const rewards = table.map((r, i) => {
      const pearls = seasonPrize(r.points, i + 1), d = divisionOf(r.points);
      return { accountId: r.accountId, pearls,
        text: `Liga da semana de ${dayMonth(season)}: ${i + 1}º lugar com ${r.points} pontos${d ? `, divisão ${DIVISIONS[d].name}` : ''}. Prêmio: ${pearls} pérola${pearls === 1 ? '' : 's'}.` };
    }).filter((r) => r.pearls > 0);
    // três primeiros da regata da semana
    (await this.repo.regattaTable(season, REGATTA.prizes.length)).forEach((r, i) => rewards.push({ accountId: r.accountId, pearls: REGATTA.prizes[i]!,
      text: `Regata das Boias da semana de ${dayMonth(season)}: ${i + 1}º lugar com ${fmtRace(r.ms)}. Prêmio: ${REGATTA.prizes[i]} pérolas.` }));
    if (!(await this.repo.closeSeason(season, rewards, this.now()))) return;
    const champ = table[0];
    if (champ) this.hooks.broadcast({ type: 'announce', kind: 'good', text: `🏆 A liga da semana de ${dayMonth(season)} terminou! Campeão: ${champ.name}, com ${champ.points} pontos.` });
    for (const p of this.hooks.onlineAll()) await this.deliver(p).catch((e) => console.error('[liga]', e));
  }

  /** Entrega os prêmios guardados para este capitão. */
  private deliver(p: PlayerShip): Promise<void> {
    return this.hooks.order ? this.hooks.order(p.accountId, () => this.pay(p)) : this.pay(p);
  }
  private async pay(p: PlayerShip) {
    if (this.hooks.online(p.accountId) !== p) return; // saiu: fica para o próximo login
    const { progress } = this.hooks, before = { pearls: p.pearls, insignia: p.coins.insignia };
    const credit = (rows: { pearls: number }[]) => {
      for (const r of rows) {
        p.pearls = Math.min(MAX_PEARLS, p.pearls + r.pearls);
        p.coins.insignia = Math.min(MAX_COINS, p.coins.insignia + r.pearls * INSIGNIA_PER_PEARL);
      }
    };
    let list: { pearls: number; text: string }[];
    // o prêmio some da fila e entra no capitão na mesma gravação: ou os dois, ou nenhum
    try { list = await this.repo.takeLeagueRewards(p.accountId, progress && ((rows) => { credit(rows); return progress(p); })); } catch (e) {
      p.pearls = before.pearls; p.coins.insignia = before.insignia;
      throw e;
    }
    if (!list.length) return;
    if (!progress) credit(list);
    for (const r of list) {
      const ins = r.pearls * INSIGNIA_PER_PEARL;
      this.hooks.send(p, { type: 'notice', text: `🏆 ${r.text} E mais ${coinName('insignia', ins)} para o Salão da Liga.`, kind: 'good' });
    }
    this.hooks.changed(p);
  }
}
