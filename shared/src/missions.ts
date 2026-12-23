// Quadro de missões. Aceita, cumpre e recebe em qualquer lugar; o progresso conta em qualquer lugar.
import { MAX_LEVEL, xpGoal, type Stock } from './constants.ts';
import type { MapKey } from './maps.ts';
import type { MonsterKey } from './monsters.ts';
import { ELEMENTS, FACTIONS, type ElementKey, type FactionKey } from './factions.ts';

export type MissionGoal =
  /** afundar criaturas de um tipo (ou de qualquer tipo, sem `monster`; `sea`: só as daquele mar) */
  | { kind: 'kill'; monster?: MonsterKey; count: number; element?: ElementKey; sea?: MapKey }
  /** estar entre os que afundaram o chefão (dano mínimo de BOSS_SHARE_MIN) */
  | { kind: 'boss'; count: number }
  /** afundar (ou tomar) navios piratas, de qualquer frota ou só as do mar `sea` */
  | { kind: 'pirate'; count: number; sea?: MapKey }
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
  /** missão pirata do nível: abre com as outras missões do nível e a meta de experiência; recebê-la sobe de nível */
  pirata?: true;
  /** desafio: vale uma vez, mas não é exigido para subir de nível */
  desafio?: true;
}

export const MISSIONS = {
  // ---------- missões de nível: todas elas, mais a meta de experiência, liberam a missão pirata ----------
  // nível 1: Mar do Farol
  primeira_cacada: {
    name: 'Primeira caçada', level: 1,
    desc: 'As serpes rondam o Mar do Farol. Afunde algumas para provar seu valor.',
    goal: { kind: 'kill', monster: 'serpe', count: 6 },
    reward: { gold: 800, xp: 80, stock: { corrente: 400, arpao: 15 } },
  },
  mar_aberto: {
    name: 'Histórias de serpes', level: 1,
    desc: 'Serpes Abissais cruzam o Mar do Farol. Volte com histórias delas.',
    goal: { kind: 'kill', monster: 'abissal', count: 6 },
    reward: { gold: 3000, xp: 200, stock: { kit: 1, arpao: 20 } },
  },
  fogo_horizonte: {
    name: 'Fogo no horizonte', level: 1,
    desc: 'Serpes de Brasa incendeiam cascos. Apague algumas.',
    goal: { kind: 'kill', monster: 'brasa', count: 6 },
    reward: { gold: 7000, xp: 400, stock: { brasa: 600, arpao: 25 } },
  },
  pirata_farol: {
    name: 'Missão pirata: limpar o Farol', level: 1, pirata: true,
    desc: 'Os corsários cercam a saída para o Mar das Correntes. Afunde ou tome os navios deles: o almirantado abre a passagem.',
    goal: { kind: 'pirate', sea: 'principal', count: 5 },
    reward: { gold: 10000, xp: 400, stock: { kit: 2 }, pearls: 300 },
  },
  // nível 2: Mar das Correntes
  cardume_correntes: {
    name: 'Contra a corrente', level: 2,
    desc: 'As Enguias de Corrente caçam em cardume perto dos recifes. Abra caminho entre elas.',
    goal: { kind: 'kill', monster: 'enguia', count: 8 },
    reward: { gold: 12000, xp: 700, stock: { corrente: 600, arpao: 25 } },
  },
  guarda_recifes: {
    name: 'A guarda dos recifes', level: 2,
    desc: 'Serpes Recifais tomaram as rotas dos mercantes. Tire-as de lá.',
    goal: { kind: 'kill', monster: 'recifal', count: 6 },
    reward: { gold: 15000, xp: 800, stock: { kit: 1, arpao: 25 } },
  },
  muitas_cabecas: {
    name: 'Muitas cabeças', level: 2,
    desc: 'A Hidra dos Recifes não cai fácil. Afunde algumas.',
    goal: { kind: 'kill', monster: 'hidra', count: 4 },
    reward: { gold: 18000, xp: 1000, stock: { escudo: 1, arpao: 25 } },
  },
  pirata_correntes: {
    name: 'Missão pirata: as rotas das Correntes', level: 2, pirata: true,
    desc: 'Os Bucaneiros cobram pedágio de quem ruma ao sul. Acabe com a cobrança e o Mar do Sargaço se abre.',
    goal: { kind: 'pirate', sea: 'correntes', count: 6 },
    reward: { gold: 25000, xp: 1200, stock: { escudo: 1 }, pearls: 500 },
  },
  // nível 3: Mar do Sargaço
  redes_presas: {
    name: 'Redes presas', level: 3,
    desc: 'Águas-vivas Gigantes se enroscam nas redes dos pescadores. Limpe os bancos de sargaço.',
    goal: { kind: 'kill', monster: 'medusa', count: 10 },
    reward: { gold: 20000, xp: 1100, stock: { arpao: 40 } },
  },
  casco_contra_casco: {
    name: 'Casco contra casco', level: 3,
    desc: 'A Tartaruga Couraçada aguenta quase tudo. Mostre que não aguenta você.',
    goal: { kind: 'kill', monster: 'couracada', count: 6 },
    reward: { gold: 24000, xp: 1300, stock: { polvora: 50, arpao: 30 } },
  },
  mar_de_algas: {
    name: 'Mar limpo', level: 3,
    desc: 'O porto do Sargaço quer as rotas livres. Qualquer criatura deste mar conta.',
    goal: { kind: 'kill', sea: 'sargaco', count: 20 },
    reward: { gold: 24000, xp: 1300, stock: { kit: 2, arpao: 40 } },
  },
  pirata_sargaco: {
    name: 'Missão pirata: emboscada nas algas', level: 3, pirata: true,
    desc: 'Os Corsários das Algas se escondem onde os outros navios encalham. Ache-os e a rota da Tormenta fica livre.',
    goal: { kind: 'pirate', sea: 'sargaco', count: 7 },
    reward: { gold: 35000, xp: 1800, stock: { escudo: 2 }, pearls: 600 },
  },
  // nível 4: Mar da Tormenta
  rugido_trovao: {
    name: 'O rugido do trovão', level: 4,
    desc: 'As Serpes do Trovão afundaram um comboio inteiro. Vingue as tripulações.',
    goal: { kind: 'kill', monster: 'trovao', count: 10 },
    reward: { gold: 32000, xp: 1900, stock: { foguete: 6, arpao: 40 } },
  },
  fome_negra: {
    name: 'Fome negra', level: 4,
    desc: 'A Devoradora Negra engole escaleres inteiros. Afunde algumas.',
    goal: { kind: 'kill', monster: 'devoradora', count: 7 },
    reward: { gold: 38000, xp: 2200, stock: { kit: 2, arpao: 40 } },
  },
  derrubar_colossos: {
    name: 'Derrubar colossos', level: 4,
    desc: 'Nada na Tormenta é maior que um Colosso. Derrube alguns.',
    goal: { kind: 'kill', monster: 'colosso', count: 4 },
    reward: { gold: 45000, xp: 2600, stock: { placa: 25, arpao: 40 } },
  },
  pirata_tormenta: {
    name: 'Missão pirata: caça aos Caçadores', level: 4, pirata: true,
    desc: 'Os Caçadores da Tormenta espreitam a rota do gelo. Vire a caça contra eles e siga para o Mar do Degelo.',
    goal: { kind: 'pirate', sea: 'tormenta', count: 8 },
    reward: { gold: 60000, xp: 3000, stock: { escudo: 2, kit: 2 }, pearls: 800 },
  },
  // nível 5: Mar do Degelo
  dentes_gelo: {
    name: 'Dentes no gelo', level: 5,
    desc: 'Orcas Glaciais cercam os quebra-gelos. Abra o cerco.',
    goal: { kind: 'kill', monster: 'orca', count: 10 },
    reward: { gold: 45000, xp: 2500, stock: { arpao: 50 } },
  },
  lanca_narval: {
    name: 'Lança de narval', level: 5,
    desc: 'O Narval Lanceiro fura cascos de ferro. Traga algumas lanças.',
    goal: { kind: 'kill', monster: 'narval', count: 6 },
    reward: { gold: 52000, xp: 2900, stock: { escudo: 1, arpao: 40 } },
  },
  aguas_degelo: {
    name: 'Águas do degelo', level: 5,
    desc: 'O porto do Degelo paga por mar seguro. Qualquer criatura deste mar conta.',
    goal: { kind: 'kill', sea: 'degelo', count: 22 },
    reward: { gold: 52000, xp: 2900, stock: { kit: 2, arpao: 50 } },
  },
  pirata_degelo: {
    name: 'Missão pirata: os baleeiros renegados', level: 5, pirata: true,
    desc: 'Os Baleeiros Renegados fecham a volta para o Mar das Cinzas. Afunde ou tome os navios deles.',
    goal: { kind: 'pirate', sea: 'degelo', count: 8 },
    reward: { gold: 80000, xp: 4000, stock: { escudo: 2, kit: 2 }, pearls: 1000 },
  },
  // nível 6: Mar das Cinzas
  serpes_cinza: {
    name: 'Cinza e vidro', level: 6,
    desc: 'As Serpes de Cinza cobrem o mar de vidro moído. Reduza o ninho.',
    goal: { kind: 'kill', monster: 'cinzenta', count: 10 },
    reward: { gold: 65000, xp: 3000, stock: { lastro: 1000, arpao: 50 } },
  },
  coracao_vulcao: {
    name: 'Coração de vulcão', level: 6,
    desc: 'Feras Vulcânicas esquentam a água até ferver. Apague algumas.',
    goal: { kind: 'kill', monster: 'vulcanica', count: 8 },
    reward: { gold: 75000, xp: 3500, stock: { geada: 1000, arpao: 50 } },
  },
  pele_obsidiana: {
    name: 'Pele de obsidiana', level: 6,
    desc: 'O Titã de Obsidiana é pedra viva. Quebre alguns.',
    goal: { kind: 'kill', monster: 'tita', count: 4 },
    reward: { gold: 90000, xp: 4000, stock: { centelha: 1000, arpao: 50 } },
  },
  pirata_cinzas: {
    name: 'Missão pirata: apagar os Incendiários', level: 6, pirata: true,
    desc: 'Os Incendiários queimam quem tenta chegar ao Mar das Miragens. Apague a frota deles.',
    goal: { kind: 'pirate', sea: 'cinzas', count: 10 },
    reward: { gold: 120000, xp: 5000, stock: { escudo: 3 }, pearls: 1200 },
  },
  // nível 7: Mar das Miragens
  luz_na_areia: {
    name: 'Luz na areia', level: 7,
    desc: 'As Serpes das Miragens parecem reflexo até morder. Afunde algumas.',
    goal: { kind: 'kill', monster: 'miragem', count: 10 },
    reward: { gold: 130000, xp: 6000, stock: { geada: 1200, arpao: 60 } },
  },
  carapaca_dourada: {
    name: 'Carapaça dourada', level: 7,
    desc: 'Escaravelhos de Areia arrastam barcos para o fundo. Dê o troco.',
    goal: { kind: 'kill', monster: 'escaravelho', count: 8 },
    reward: { gold: 150000, xp: 7000, stock: { centelha: 1200, arpao: 60 } },
  },
  dissipar_espiritos: {
    name: 'Dissipar espíritos', level: 7,
    desc: 'Os Espíritos das Dunas guardam a porta do Eclipse. Dissipe alguns.',
    goal: { kind: 'kill', monster: 'espirito', count: 4 },
    reward: { gold: 180000, xp: 8000, stock: { lastro: 1200, arpao: 60 } },
  },
  pirata_miragens: {
    name: 'Missão pirata: corsários das dunas', level: 7, pirata: true,
    desc: 'Os Corsários das Dunas vendem mapas falsos do Eclipse. Afunde a frota e fique com o verdadeiro.',
    goal: { kind: 'pirate', sea: 'miragens', count: 10 },
    reward: { gold: 250000, xp: 10000, stock: { kit: 4, escudo: 3 }, pearls: 2000 },
  },
  // nível 8: Mar do Eclipse (o último, por enquanto)
  caca_sombras: {
    name: 'Caça às sombras', level: 8,
    desc: 'As Sombras Abissais apagam as lanternas dos navios. Acenda a caçada.',
    goal: { kind: 'kill', monster: 'sombra', count: 12 },
    reward: { gold: 300000, xp: 12000, stock: { brasa: 1600, arpao: 80 } },
  },
  leviatas_eclipse: {
    name: 'Leviatãs do Eclipse', level: 8,
    desc: 'Os Leviatãs do Eclipse são o fim de muitas frotas. Seja o fim de alguns deles.',
    goal: { kind: 'kill', monster: 'leviata_eclipse', count: 4 },
    reward: { gold: 400000, xp: 15000, stock: { escudo: 3, arpao: 80 } },
  },
  noite_sem_fim: {
    name: 'Noite sem fim', level: 8,
    desc: 'O último porto do mundo quer rotas abertas. Qualquer criatura deste mar conta.',
    goal: { kind: 'kill', sea: 'eclipse', count: 28 },
    reward: { gold: 400000, xp: 15000, stock: { kit: 4, arpao: 80 } },
  },
  pirata_eclipse: {
    name: 'Missão pirata: as Naus Espectrais', level: 8, pirata: true,
    desc: 'As Naus Espectrais são a última frota pirata sem dono. Afunde-as e seu nome fica na história.',
    goal: { kind: 'pirate', sea: 'eclipse', count: 12 },
    reward: { gold: 800000, xp: 20000, stock: { kit: 6, escudo: 5 }, pearls: 4000 },
  },
  // ---------- desafios (uma vez só, não contam para subir de nível) ----------
  lenda_leviata: {
    name: 'A lenda do Leviatã', level: 1, desafio: true,
    desc: 'Quando o Leviatã Ancestral emergir no Mar do Farol, junte-se à frota que o afundar.',
    goal: { kind: 'boss', count: 1 },
    reward: { gold: 15000, xp: 1000, stock: { kit: 3 }, pearls: 300 },
  },
  cabeca_almirante: {
    name: 'A cabeça do almirante', level: 2, desafio: true,
    desc: 'Quando os piratas perdem navios demais, um almirante vem cobrar. Ajude a afundá-lo.',
    goal: { kind: 'admiral', count: 1 },
    reward: { gold: 18000, xp: 1200, stock: { escudo: 2 }, pearls: 300 },
  },
  // ---------- contratos (repetíveis) ----------
  contrato_coralinas: {
    name: 'Contrato: águas limpas', level: 1, repeat: true,
    desc: 'Os pescadores pagam por cada serpe a menos perto da costa.',
    goal: { kind: 'kill', monster: 'serpe', count: 8 },
    reward: { gold: 900, xp: 70 },
  },
  contrato_cacador: {
    name: 'Contrato: caçador de monstros', level: 1, repeat: true,
    desc: 'Qualquer criatura serve. O almirantado quer números.',
    goal: { kind: 'kill', count: 25 },
    reward: { gold: 3000, xp: 250, stock: { kit: 1 } },
  },
  contrato_abissais: {
    name: 'Contrato: patrulha do Farol', level: 1, repeat: true,
    desc: 'Mantenha as rotas do Mar do Farol livres de Serpes Abissais.',
    goal: { kind: 'kill', monster: 'abissal', count: 6 },
    reward: { gold: 4000, xp: 300, stock: { corrente: 400 } },
  },
  contrato_correntes: {
    name: 'Contrato: rotas das Correntes', level: 2, repeat: true,
    desc: 'As Enguias de Corrente atacam os barcos de pesca. Diminua o cardume.',
    goal: { kind: 'kill', monster: 'enguia', count: 6 },
    reward: { gold: 13000, xp: 1000, stock: { corrente: 600 } },
  },
  contrato_tormenta: {
    name: 'Contrato: olho da tormenta', level: 4, repeat: true,
    desc: 'Serpes do Trovão afundaram um comboio inteiro. O almirantado paga bem.',
    goal: { kind: 'kill', monster: 'trovao', count: 5 },
    reward: { gold: 26000, xp: 2200, stock: { foguete: 6 } },
  },
  contrato_sargaco: {
    name: 'Contrato: rede no sargaço', level: 3, repeat: true,
    desc: 'As Águas-vivas Gigantes prendem as redes dos pescadores do Sargaço. Limpe o caminho.',
    goal: { kind: 'kill', monster: 'medusa', count: 7 },
    reward: { gold: 18000, xp: 1500, stock: { corrente: 600 } },
  },
  contrato_degelo: {
    name: 'Contrato: orcas no degelo', level: 5, repeat: true,
    desc: 'Orcas Glaciais cercam os quebra-gelos do porto do Degelo. O almirantado paga por cada uma a menos.',
    goal: { kind: 'kill', monster: 'orca', count: 6 },
    reward: { gold: 34000, xp: 2800, stock: { escudo: 1 } },
  },
  contrato_cinzas: {
    name: 'Contrato: vidro e fogo', level: 6, repeat: true,
    desc: 'Os vidreiros do porto das Cinzas pagam por cada Serpe de Cinza a menos no caminho dos barcos.',
    goal: { kind: 'kill', monster: 'cinzenta', count: 8 },
    reward: { gold: 45000, xp: 3200, stock: { escudo: 1 } },
  },
  contrato_piratas: {
    name: 'Contrato: rota dos corsários', level: 1, repeat: true,
    desc: 'Frotas piratas saqueiam os mercantes do Mar do Farol. Afunde ou tome os navios.',
    goal: { kind: 'pirate', count: 6 },
    reward: { gold: 5000, xp: 400, stock: { arpao: 25 } },
  },
  contrato_brasas: {
    name: 'Contrato: brasas apagadas', level: 1, repeat: true,
    desc: 'Serpes de Brasa queimaram dois mercantes. Cobre a dívida.',
    goal: { kind: 'kill', monster: 'brasa', count: 5 },
    reward: { gold: 8000, xp: 600, stock: { brasa: 400 } },
  },
  // ---------- contratos de facção (pedem o patamar Aliado) ----------
  contrato_pedra: {
    name: 'Pacto: aterrar o raio', level: 6, repeat: true, faction: 'pedra',
    desc: 'O Pacto da Pedra Funda paga por cada fera de raio que voltar ao fundo.',
    goal: { kind: 'kill', element: 'raio', count: 15 },
    reward: { gold: 90000, xp: 4000, stock: { lastro: 1200 }, rep: 150 },
  },
  contrato_relampago: {
    name: 'Coro: quebrar a pedra', level: 6, repeat: true, faction: 'relampago',
    desc: 'O Coro do Relâmpago quer as feras de terra longe das rotas de cinza.',
    goal: { kind: 'kill', element: 'terra', count: 12 },
    reward: { gold: 100000, xp: 4500, stock: { centelha: 1200 }, rep: 150 },
  },
  contrato_geada: {
    name: 'Vigília: apagar o fogo', level: 6, repeat: true, faction: 'geada',
    desc: 'A Vigília da Geada paga por feras de fogo apagadas.',
    goal: { kind: 'kill', element: 'fogo', count: 12 },
    reward: { gold: 110000, xp: 5000, stock: { geada: 1200 }, rep: 150 },
  },
  contrato_fornalha: {
    name: 'Fornalha: derreter o gelo', level: 8, repeat: true, faction: 'fornalha',
    desc: 'A Ordem da Fornalha forja com o que sobra das feras de gelo do Eclipse.',
    goal: { kind: 'kill', element: 'gelo', count: 12 },
    reward: { gold: 200000, xp: 9000, stock: { brasa: 1600 }, rep: 200, pearls: 400 },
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

// ---------- subir de nível ----------
/** Missão pirata de cada nível, do 1 ao último. */
export const PIRATE_MISSIONS = MISSION_KEYS.filter((k) => missionDef(k).pirata).sort((a, b) => missionDef(a).level - missionDef(b).level);
/** Nível do capitão: um a mais por missão pirata recebida, em ordem. */
export function playerLevel(done: readonly MissionKey[]): number {
  let lvl = 1;
  while (lvl < MAX_LEVEL && done.includes(PIRATE_MISSIONS[lvl - 1]!)) lvl++;
  return lvl;
}
/** Missões exigidas para a missão pirata do nível. */
export const levelMissions = (lvl: number) => MISSION_KEYS.filter((k) => { const d = missionDef(k); return d.level === lvl && !d.repeat && !d.desafio && !d.pirata; });
export interface LevelPath { need: MissionKey[]; missing: MissionKey[]; goal: number; xpOk: boolean; pirate: MissionKey; open: boolean }
/** O que falta para subir do nível `lvl`. */
export function levelPath(lvl: number, xp: number, done: readonly MissionKey[]): LevelPath {
  const need = levelMissions(lvl), missing = need.filter((k) => !done.includes(k)), goal = xpGoal(lvl), xpOk = xp >= goal;
  return { need, missing, goal, xpOk, pirate: PIRATE_MISSIONS[lvl - 1]!, open: xpOk && missing.length === 0 };
}
/** Por que o capitão não pode aceitar a missão pelo nível dele (null = pode). */
export function missionBlock(k: MissionKey, lvl: number, xp: number, done: readonly MissionKey[]): string | null {
  const d = missionDef(k);
  if (lvl < d.level) return `${d.name}: requer nível ${d.level}.`;
  if (!d.pirata) return null;
  const p = levelPath(d.level, xp, done);
  if (p.missing.length) return `${d.name}: falta receber ${p.missing.length} ${p.missing.length === 1 ? 'missão' : 'missões'} do nível ${d.level}.`;
  return p.xpOk ? null : `${d.name}: faltam ${p.goal - xp} de experiência para a meta do nível ${d.level}.`;
}

/** Texto curto do objetivo, para a interface. */
export function goalText(g: MissionGoal, names: Record<MonsterKey, string>, seaNames: Record<MapKey, string>): string {
  if (g.kind === 'boss') return 'Ajude a afundar o chefão';
  if (g.kind === 'admiral') return 'Ajude a afundar um almirante pirata';
  if (g.kind === 'pirate') return g.sea ? `Afunde ou tome ${g.count} navios piratas · ${seaNames[g.sea]}` : `Afunde ou tome ${g.count} navios piratas`;
  if (g.element) return `Afunde ${g.count} criaturas de ${ELEMENTS[g.element].name.toLowerCase()} ${ELEMENTS[g.element].icon}`;
  if (g.sea) return `Afunde ${g.count} criaturas · ${seaNames[g.sea]}`;
  return g.monster ? `Afunde ${g.count} × ${names[g.monster]}` : `Afunde ${g.count} criaturas`;
}

/** Nome curto da facção de um contrato (para a janela de missões). */
export const contractFaction = (k: MissionKey): string | null => { const f = missionDef(k).faction; return f ? FACTIONS[f].name : null; };
