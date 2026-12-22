// Quadro de missões do porto. Aceita e recebe no porto; o progresso conta em qualquer lugar.
import { levelForXp, MAX_LEVEL, type Stock } from './constants.ts';
import type { MonsterKey } from './monsters.ts';
import { ELEMENTS, FACTIONS, type ElementKey, type FactionKey } from './factions.ts';

export type MissionGoal =
  /** afundar criaturas de um tipo (ou de qualquer tipo, sem `monster`) */
  | { kind: 'kill'; monster?: MonsterKey; count: number; element?: ElementKey }
  /** estar entre os que afundaram o chefão (dano mínimo de BOSS_SHARE_MIN) */
  | { kind: 'boss'; count: number }
  /** afundar (ou tomar) navios piratas de qualquer frota */
  | { kind: 'pirate'; count: number }
  /** estar entre os que afundaram um almirante */
  | { kind: 'admiral'; count: number };

export interface MissionDef {
  name: string;
  desc: string;
  /** nível do capitão para aceitar */
  level: number;
  goal: MissionGoal;
  reward: { gold: number; xp: number; stock?: Partial<Stock>; pearls?: number; rep?: number };
  /** contrato de facção: pede o patamar REP.contracts dela e a recompensa `rep` vai para ela */
  faction?: FactionKey;
  /** contrato: pode ser feito de novo depois de receber */
  repeat?: boolean;
  /** Prova de capitão: o nível para em `level` até ela ser recebida */
  prova?: true;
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
    reward: { gold: 1500, xp: 1000, stock: { kit: 3 }, pearls: 3 },
  },
  // ---------- provas de capitão (o nível para até passar) ----------
  prova_travessia: {
    name: 'Prova da Travessia', level: 10, prova: true,
    desc: 'O almirantado só abre a passagem para o Mar das Correntes a quem domina o Mar Bravo. Afunde Serpes de Brasa e volte ao porto. Enquanto isso, seu nível para no 10 (a experiência continua guardada).',
    goal: { kind: 'kill', monster: 'brasa', count: 6 },
    reward: { gold: 700, xp: 300, stock: { kit: 2 }, pearls: 3 },
  },
  prova_tormenta: {
    name: 'Prova da Tormenta', level: 20, prova: true,
    desc: 'Só quem venceu as Hidras dos Recifes aguenta o Mar da Tormenta. Afunde algumas e volte a um porto. Enquanto isso, seu nível para no 20.',
    goal: { kind: 'kill', monster: 'hidra', count: 5 },
    reward: { gold: 2000, xp: 800, stock: { escudo: 2 }, pearls: 6 },
  },
  prova_cinzas: {
    name: 'Prova das Cinzas', level: 30, prova: true,
    desc: 'Além da Tormenta fica o Mar das Cinzas, e o almirantado só deixa passar quem derrubou Colossos. Afunde alguns e volte a um porto. Enquanto isso, seu nível para no 30.',
    goal: { kind: 'kill', monster: 'colosso', count: 3 },
    reward: { gold: 4000, xp: 1500, stock: { kit: 3 }, pearls: 8 },
  },
  prova_miragens: {
    name: 'Prova das Miragens', level: 40, prova: true,
    desc: 'Depois das Cinzas, o mar vira areia e luz. O almirantado só abre a passagem a quem derrubou Titãs de Obsidiana. Afunde alguns e volte a um porto. Enquanto isso, seu nível para no 40.',
    goal: { kind: 'kill', monster: 'tita', count: 4 },
    reward: { gold: 8000, xp: 3000, stock: { escudo: 3 }, pearls: 12 },
  },
  prova_eclipse: {
    name: 'Prova do Eclipse', level: 50, prova: true,
    desc: 'O Mar do Eclipse não perdoa. Só passa quem dissipou Espíritos das Dunas. Afunde alguns e volte a um porto. Enquanto isso, seu nível para no 50.',
    goal: { kind: 'kill', monster: 'espirito', count: 4 },
    reward: { gold: 15000, xp: 6000, stock: { kit: 4, escudo: 3 }, pearls: 20 },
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
  contrato_correntes: {
    name: 'Contrato: rotas das Correntes', level: 11, repeat: true,
    desc: 'As Enguias de Corrente atacam os barcos de pesca. Diminua o cardume.',
    goal: { kind: 'kill', monster: 'enguia', count: 6 },
    reward: { gold: 1300, xp: 1000, stock: { corrente: 30 } },
  },
  contrato_tormenta: {
    name: 'Contrato: olho da tormenta', level: 21, repeat: true,
    desc: 'Serpes do Trovão afundaram um comboio inteiro. O almirantado paga bem.',
    goal: { kind: 'kill', monster: 'trovao', count: 5 },
    reward: { gold: 2600, xp: 2200, stock: { foguete: 6 } },
  },
  contrato_sargaco: {
    name: 'Contrato: rede no sargaço', level: 16, repeat: true,
    desc: 'As Águas-vivas Gigantes prendem as redes dos pescadores do Sargaço. Limpe o caminho.',
    goal: { kind: 'kill', monster: 'medusa', count: 7 },
    reward: { gold: 1800, xp: 1500, stock: { corrente: 30 } },
  },
  contrato_degelo: {
    name: 'Contrato: orcas no degelo', level: 26, repeat: true,
    desc: 'Orcas Glaciais cercam os quebra-gelos do porto do Degelo. O almirantado paga por cada uma a menos.',
    goal: { kind: 'kill', monster: 'orca', count: 6 },
    reward: { gold: 3400, xp: 2800, stock: { escudo: 1 } },
  },
  contrato_cinzas: {
    name: 'Contrato: vidro e fogo', level: 31, repeat: true,
    desc: 'Os vidreiros do porto das Cinzas pagam por cada Serpe de Cinza a menos no caminho dos barcos.',
    goal: { kind: 'kill', monster: 'cinzenta', count: 8 },
    reward: { gold: 4500, xp: 3200, stock: { escudo: 1 } },
  },
  contrato_piratas: {
    name: 'Contrato: rota dos corsários', level: 6, repeat: true,
    desc: 'Frotas piratas saqueiam os mercantes do Mar Aberto. Afunde ou tome os navios.',
    goal: { kind: 'pirate', count: 6 },
    reward: { gold: 500, xp: 400, stock: { arpao: 25 } },
  },
  cabeca_almirante: {
    name: 'A cabeça do almirante', level: 12,
    desc: 'Quando os piratas perdem navios demais, um almirante vem cobrar. Ajude a afundá-lo.',
    goal: { kind: 'admiral', count: 1 },
    reward: { gold: 1800, xp: 1200, stock: { escudo: 2 }, pearls: 3 },
  },
  contrato_brasas: {
    name: 'Contrato: brasas apagadas', level: 9, repeat: true,
    desc: 'Serpes de Brasa queimaram dois mercantes. Cobre a dívida.',
    goal: { kind: 'kill', monster: 'brasa', count: 5 },
    reward: { gold: 800, xp: 600, stock: { brasa: 20 } },
  },
  // ---------- contratos de facção (pedem o patamar Aliado) ----------
  contrato_pedra: {
    name: 'Pacto: aterrar o raio', level: 31, repeat: true, faction: 'pedra',
    desc: 'O Pacto da Pedra Funda paga por cada fera de raio que voltar ao fundo.',
    goal: { kind: 'kill', element: 'raio', count: 15 },
    reward: { gold: 9000, xp: 4000, stock: { lastro: 60 }, rep: 150 },
  },
  contrato_relampago: {
    name: 'Coro: quebrar a pedra', level: 33, repeat: true, faction: 'relampago',
    desc: 'O Coro do Relâmpago quer as feras de terra longe das rotas de cinza.',
    goal: { kind: 'kill', element: 'terra', count: 12 },
    reward: { gold: 10000, xp: 4500, stock: { centelha: 60 }, rep: 150 },
  },
  contrato_geada: {
    name: 'Vigília: apagar o fogo', level: 35, repeat: true, faction: 'geada',
    desc: 'A Vigília da Geada paga por feras de fogo apagadas.',
    goal: { kind: 'kill', element: 'fogo', count: 12 },
    reward: { gold: 11000, xp: 5000, stock: { geada: 60 }, rep: 150 },
  },
  contrato_fornalha: {
    name: 'Fornalha: derreter o gelo', level: 52, repeat: true, faction: 'fornalha',
    desc: 'A Ordem da Fornalha forja com o que sobra das feras de gelo do Eclipse.',
    goal: { kind: 'kill', element: 'gelo', count: 12 },
    reward: { gold: 20000, xp: 9000, stock: { brasa: 80 }, rep: 200, pearls: 4 },
  },
} satisfies Record<string, MissionDef>;

export type MissionKey = keyof typeof MISSIONS;
export const MISSION_KEYS = Object.keys(MISSIONS) as MissionKey[];
export const isMissionKey = (k: unknown): k is MissionKey => typeof k === 'string' && Object.hasOwn(MISSIONS, k);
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

/** Provas de capitão, do nível mais baixo ao mais alto. */
export const PROVAS = MISSION_KEYS.filter((k) => missionDef(k).prova).sort((a, b) => missionDef(a).level - missionDef(b).level);
/** Nível máximo enquanto a próxima prova não for recebida. */
export function levelCap(done: readonly MissionKey[]): number {
  for (const k of PROVAS) if (!done.includes(k)) return missionDef(k).level;
  return MAX_LEVEL;
}
/** Nível do capitão: o da experiência, travado na próxima prova pendente. */
export const playerLevel = (xp: number, done: readonly MissionKey[]) => Math.min(levelForXp(xp), levelCap(done));

/** Texto curto do objetivo, para a interface. */
export function goalText(g: MissionGoal, names: Record<MonsterKey, string>): string {
  if (g.kind === 'boss') return 'Ajude a afundar o chefão';
  if (g.kind === 'admiral') return 'Ajude a afundar um almirante pirata';
  if (g.kind === 'pirate') return `Afunde ou tome ${g.count} navios piratas`;
  if (g.element) return `Afunde ${g.count} criaturas de ${ELEMENTS[g.element].name.toLowerCase()} ${ELEMENTS[g.element].icon}`;
  return g.monster ? `Afunde ${g.count} × ${names[g.monster]}` : `Afunde ${g.count} criaturas`;
}

/** Nome curto da facção de um contrato (para a janela de missões). */
export const contractFaction = (k: MissionKey): string | null => { const f = missionDef(k).faction; return f ? FACTIONS[f].name : null; };
