// Quadro de missões do porto. Aceita e recebe no porto; o progresso conta em qualquer lugar.
import type { Stock } from './constants.ts';
import type { MonsterKey } from './monsters.ts';

export type MissionGoal =
  /** afundar criaturas de um tipo (ou de qualquer tipo, sem `monster`) */
  | { kind: 'kill'; monster?: MonsterKey; count: number }
  /** estar entre os que afundaram o chefão (dano mínimo de BOSS_SHARE_MIN) */
  | { kind: 'boss'; count: number };

export interface MissionDef {
  name: string;
  desc: string;
  /** nível do capitão para aceitar */
  level: number;
  goal: MissionGoal;
  reward: { gold: number; xp: number; stock?: Partial<Stock> };
  /** contrato: pode ser feito de novo depois de receber */
  repeat?: boolean;
}

export const MISSIONS = {
  // ---------- jornada (uma vez só) ----------
  primeira_cacada: {
    name: 'Primeira caçada', level: 1,
    desc: 'As serpes rondam as Águas Calmas. Afunde algumas para provar seu valor.',
    goal: { kind: 'kill', monster: 'serpe', count: 3 },
    reward: { gold: 60, xp: 50, stock: { corrente: 20 } },
  },
  mar_aberto: {
    name: 'Rumo ao Mar Aberto', level: 4,
    desc: 'Além do anel amarelo vivem as Serpes Abissais. Volte com histórias delas.',
    goal: { kind: 'kill', monster: 'abissal', count: 2 },
    reward: { gold: 250, xp: 150, stock: { kit: 1 } },
  },
  fogo_horizonte: {
    name: 'Fogo no horizonte', level: 8,
    desc: 'No Mar Bravo, Serpes de Brasa incendeiam cascos. Apague algumas.',
    goal: { kind: 'kill', monster: 'brasa', count: 3 },
    reward: { gold: 600, xp: 400, stock: { brasa: 30 } },
  },
  lenda_leviata: {
    name: 'A lenda do Leviatã', level: 10,
    desc: 'Quando o Leviatã Ancestral emergir, junte-se à frota que o afundar.',
    goal: { kind: 'boss', count: 1 },
    reward: { gold: 1500, xp: 1000, stock: { kit: 3 } },
  },
  // ---------- contratos (repetíveis) ----------
  contrato_coralinas: {
    name: 'Contrato: águas limpas', level: 1, repeat: true,
    desc: 'Os pescadores pagam por cada serpe a menos perto do porto.',
    goal: { kind: 'kill', monster: 'serpe', count: 8 },
    reward: { gold: 90, xp: 70 },
  },
  contrato_cacador: {
    name: 'Contrato: caçador de monstros', level: 3, repeat: true,
    desc: 'Qualquer criatura serve. O almirantado quer números.',
    goal: { kind: 'kill', count: 25 },
    reward: { gold: 300, xp: 250, stock: { kit: 1 } },
  },
  contrato_abissais: {
    name: 'Contrato: patrulha do Mar Aberto', level: 5, repeat: true,
    desc: 'Mantenha as rotas do Mar Aberto livres de Serpes Abissais.',
    goal: { kind: 'kill', monster: 'abissal', count: 6 },
    reward: { gold: 400, xp: 300, stock: { corrente: 20 } },
  },
  contrato_brasas: {
    name: 'Contrato: brasas apagadas', level: 9, repeat: true,
    desc: 'Serpes de Brasa queimaram dois mercantes. Cobre a dívida.',
    goal: { kind: 'kill', monster: 'brasa', count: 5 },
    reward: { gold: 800, xp: 600, stock: { brasa: 20 } },
  },
} satisfies Record<string, MissionDef>;

export type MissionKey = keyof typeof MISSIONS;
export const MISSION_KEYS = Object.keys(MISSIONS) as MissionKey[];
export const isMissionKey = (k: unknown): k is MissionKey => typeof k === 'string' && k in MISSIONS;
export const missionDef = (k: MissionKey): MissionDef => MISSIONS[k];

/** Quantas missões ao mesmo tempo. */
export const MAX_ACTIVE_MISSIONS = 3;

/** Estado salvo: missões em andamento (com o progresso) e as de jornada já recebidas. */
export interface MissionState {
  active: Partial<Record<MissionKey, number>>;
  done: MissionKey[];
}
export const NO_MISSIONS: MissionState = { active: {}, done: [] };

/** Limpa o que vem do banco: chaves conhecidas, progresso dentro do objetivo, sem passar do limite. */
export function normalizeMissions(raw: unknown): MissionState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { active?: unknown; done?: unknown };
  const done = Array.isArray(o.done) ? [...new Set(o.done.filter(isMissionKey))].filter((k) => !missionDef(k).repeat) : [];
  const active: MissionState['active'] = {};
  const a = (o.active && typeof o.active === 'object' ? o.active : {}) as Record<string, unknown>;
  for (const k of MISSION_KEYS) {
    if (!(k in a) || done.includes(k) || Object.keys(active).length >= MAX_ACTIVE_MISSIONS) continue;
    active[k] = Math.max(0, Math.min(missionDef(k).goal.count, Math.floor(Number(a[k]) || 0)));
  }
  return { active, done };
}

/** Texto curto do objetivo, para a interface. */
export function goalText(g: MissionGoal, names: Record<MonsterKey, string>): string {
  if (g.kind === 'boss') return 'Ajude a afundar o chefão';
  return g.monster ? `Afunde ${g.count} × ${names[g.monster]}` : `Afunde ${g.count} criaturas`;
}
