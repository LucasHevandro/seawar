// Eventos agendados: começam e terminam sozinhos nos horários de EVENTS (Brasília).
import {
  EVENTS, GOLD_TIDE_MUL, activeSlot, nextSlot,
  type EventKey, type EventSlot, type EventsSnap, type ServerMsg,
} from '@seawar/shared';
import type { SharedState, World } from './world.ts';

export interface EventHooks {
  /** mares permanentes */
  seas(): World[];
  /** mar onde o Kraken sobe */
  home(): World;
  broadcast(msg: ServerMsg): void;
  shared: SharedState;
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

  constructor(private hooks: EventHooks) {}

  /** Liga um evento agora, pela duração normal dele. */
  startNow(key: EventKey) {
    const now = this.now();
    this.forced = { key, start: now, end: now + EVENTS[key].minutes * 60_000 };
    this.tick();
  }

  snap(): EventsSnap {
    const now = this.now(), next = nextSlot(now);
    return { active: this.active ? { key: this.active.key, end: this.active.end } : null, next: next ? { key: next.key, start: next.start } : null };
  }

  /** Uma vez por segundo. */
  tick() {
    const now = this.now();
    if (this.forced && this.forced.end <= now) this.forced = null;
    let slot = this.forced ?? activeSlot(now);
    if (same(slot, this.finished)) slot = null;
    if (!slot && !this.active) return;
    if (same(slot, this.active)) {
      // o Kraken afundou: a caçada termina antes da hora
      if (this.active!.key === 'kraken' && !this.hooks.home().eventMonsterAlive()) {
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
      const alive = this.hooks.home().eventMonsterAlive();
      this.hooks.home().removeEventMonsters();
      if (alive) this.hooks.broadcast({ type: 'announce', text: '🐙 O Kraken voltou para o fundo do mar. Fica para a próxima caçada.' });
    }
    if (s.key === 'perolas') for (const w of this.hooks.seas()) w.clearChests();
    if (!won && s.key !== 'kraken') this.hooks.broadcast({ type: 'announce', text: `${def.icon} ${def.name} terminou.` });
  }
}
