// Eventos agendados: começam e terminam sozinhos nos horários de EVENTS (Brasília).
import {
  EVENTS, GOLD_TIDE_MUL, activeSlot, nextSlot, SEASON, SEASONS, activeSeason, seasonSnap,
  type EventKey, type EventSlot, type EventsSnap, type ServerMsg, type SeasonKey,
} from '@seawar/shared';
import type { SharedState, World } from './world.ts';

export interface EventHooks {
  /** mares permanentes */
  seas(): World[];
  /** mar onde o Kraken sobe */
  home(): World;
  broadcast(msg: ServerMsg): void;
  shared: SharedState;
  /** troca a moeda de temporada que sobrou de quem está online */
  convertLeftovers?(): void;
}

const same = (a: EventSlot | null, b: EventSlot | null) => !!a && !!b && a.key === b.key && a.start === b.start;

export class EventService {
  /** relógio em ms (os testes trocam) */
  now: () => number = Date.now;
  active: EventSlot | null = null;
  /** evento ligado à mão (testes e SEAWAR_EVENT em desenvolvimento) */
  private forced: EventSlot | null = null;
  /** ocorrência que já acabou antes da hora (Kraken derrotado): não recomeça */
  private finished: EventSlot | null = null;
  /** temporada ligada à mão (testes e SEAWAR_SEASON em desenvolvimento); null = nenhuma */
  forcedSeason: SeasonKey | null | undefined = undefined;
  /** quando a criatura da temporada sobe de novo (ms) */
  private seasonBossAt = 0;

  constructor(private hooks: EventHooks) {}

  /** Liga um evento agora, pela duração normal dele. */
  startNow(key: EventKey) {
    const now = this.now();
    this.forced = { key, start: now, end: now + EVENTS[key].minutes * 60_000 };
    this.tick();
  }

  snap(): EventsSnap {
    const now = this.now(), next = nextSlot(now);
    const ss = seasonSnap(now), sk = this.season();
    return { active: this.active ? { key: this.active.key, end: this.active.end } : null, next: next ? { key: next.key, start: next.start } : null,
      season: sk ? { active: { key: sk, end: ss.active?.key === sk ? ss.active.end : now + 86400e3 }, next: ss.next } : { active: null, next: ss.next } };
  }

  season(): SeasonKey | null { return this.forcedSeason !== undefined ? this.forcedSeason : activeSeason(this.now()); }
  /** Temporada: liga e desliga, sobe a criatura de tempos em tempos e troca a moeda que sobrou. */
  private seasonTick(now: number) {
    const sk = this.season(), sh = this.hooks.shared;
    if (sk !== (sh.season ?? null)) {
      const before = sh.season ?? null;
      sh.season = sk;
      if (before) {
        this.hooks.home().removeEventMonsters(SEASONS[before].boss);
        this.hooks.broadcast({ type: 'announce', text: `${SEASONS[before].icon} ${SEASONS[before].name} terminou. A moeda que sobrou vira ouro.` });
        this.hooks.convertLeftovers?.();
      }
      if (sk) this.hooks.broadcast({ type: 'announce', kind: 'good', text: `${SEASONS[sk].icon} ${SEASONS[sk].name} começou! ${SEASONS[sk].desc}` });
      this.seasonBossAt = now + 5 * 60_000;
      this.hooks.broadcast({ type: 'events', events: this.snap() });
    }
    if (!sk || now < this.seasonBossAt) return;
    this.seasonBossAt = now + SEASON.bossEvery * 60_000;
    if (!this.hooks.home().eventMonsterAlive(SEASONS[sk].boss)) this.hooks.home().spawnEventMonster(SEASONS[sk].boss);
  }

  /** Uma vez por segundo. */
  tick() {
    const now = this.now();
    this.seasonTick(now);
    if (this.forced && this.forced.end <= now) this.forced = null;
    let slot = this.forced ?? activeSlot(now);
    if (same(slot, this.finished)) slot = null;
    if (!slot && !this.active) return;
    if (same(slot, this.active)) {
      // o Kraken afundou: a caçada termina antes da hora
      if (this.active!.key === 'kraken' && !this.hooks.home().eventMonsterAlive('kraken')) {
        this.finished = this.active;
        if (this.forced && same(this.forced, this.active)) this.forced = null;
        this.stop(this.active!, true);
        this.active = null;
        this.hooks.broadcast({ type: 'events', events: this.snap() });
      }
      return;
    }
    if (this.active) this.stop(this.active, false);
    this.active = slot;
    if (slot) this.start(slot);
    this.hooks.broadcast({ type: 'events', events: this.snap() });
  }

  private start(s: EventSlot) {
    const def = EVENTS[s.key];
    this.hooks.broadcast({ type: 'announce', kind: 'good', text: `${def.icon} ${def.name} começou! ${def.desc}` });
    if (s.key === 'mare_dourada') this.hooks.shared.goldMul = GOLD_TIDE_MUL;
    if (s.key === 'kraken') this.hooks.home().spawnEventMonster('kraken');
    if (s.key === 'perolas') for (const w of this.hooks.seas()) w.spawnChests();
  }

  private stop(s: EventSlot, won: boolean) {
    const def = EVENTS[s.key];
    if (s.key === 'mare_dourada') this.hooks.shared.goldMul = 1;
    if (s.key === 'kraken') {
      const alive = this.hooks.home().eventMonsterAlive('kraken');
      this.hooks.home().removeEventMonsters('kraken');
      if (alive) this.hooks.broadcast({ type: 'announce', text: '🐙 O Kraken voltou para o fundo do mar. Fica para a próxima caçada.' });
    }
    if (s.key === 'perolas') for (const w of this.hooks.seas()) w.clearChests();
    if (!won && s.key !== 'kraken') this.hooks.broadcast({ type: 'announce', text: `${def.icon} ${def.name} terminou.` });
  }
}
