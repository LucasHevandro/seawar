// Quadro de missões. Aceita, cumpre e recebe em qualquer lugar; o progresso conta em qualquer lugar.
import type { Stock } from './constants.ts';
import type { MapKey } from './maps.ts';
import { goldPart, round2, type MonsterKey } from './monsters.ts';
import { normalizeRuns, type SavedRuns } from './bonus.ts';
import { normalizeDaily, type DailyState } from './daily.ts';
import { clonePass, normalizePass, type PassState } from './passe.ts';
import { normalizeTutor, tutorNext, type TutorState } from './tutor.ts';
import { HISTORIA } from './historia.ts';
import { ELEMENTS, FACTIONS, type ElementKey, type FactionKey } from './factions.ts';

export type MissionGoal =
  /** afundar criaturas de um tipo (ou de qualquer tipo, sem `monster`; `sea`: só as daquele mar) */
  | { kind: 'kill'; monster?: MonsterKey; count: number; element?: ElementKey; sea?: MapKey }
  /** estar entre os que afundaram o chefão (dano mínimo de BOSS_SHARE_MIN) */
  | { kind: 'boss'; count: number }
  /** afundar (ou tomar) navios piratas, de qualquer frota ou só as do mar `sea` */
  | { kind: 'pirate'; count: number; sea?: MapKey }
  /** estar entre os que afundaram um almirante (só o do mar `sea`, se houver) */
  | { kind: 'admiral'; count: number; sea?: MapKey }
  /** tomar navios piratas na abordagem, no mar `sea` */
  | { kind: 'board'; count: number; sea: MapKey }
  /** passar pelos lugares, na ordem; o progresso é quantos já foram (count = quantos são) */
  | { kind: 'visit'; count: number; sea: MapKey; places: { x: number; y: number }[] };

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
  /** desafio: vale uma vez e depende de um inimigo que não está sempre no mar */
  desafio?: true;
  /** capítulo da história: o que se descobre ao receber, e o capítulo que vem antes */
  fim?: string;
  after?: string;
}

export const MISSIONS = {
  // ---------- campanha: uma vez cada, na faixa de nível do mar; rende boa experiência, mas não é exigida para subir ----------
  // Mar do Farol (níveis 1 a 4)
  primeira_cacada: {
    name: 'Primeira caçada', level: 1,
    desc: 'As serpes rondam o Mar do Farol. Afunde algumas para provar seu valor.',
    goal: { kind: 'kill', monster: 'serpe', count: 6 },
    reward: { gold: 1500, xp: 300, stock: { corrente: 400, arpao: 15 } },
  },
  pirata_farol: {
    name: 'Limpar o Farol', level: 2,
    desc: 'Os corsários cercam a saída do Mar do Farol. Afunde ou tome os navios deles.',
    goal: { kind: 'pirate', sea: 'principal', count: 5 },
    reward: { gold: 8000, xp: 800, stock: { kit: 2 }, pearls: 300 },
  },
  mar_aberto: {
    name: 'Histórias de serpes', level: 3,
    desc: 'Serpes Abissais cruzam o Mar do Farol. Volte com histórias delas.',
    goal: { kind: 'kill', monster: 'abissal', count: 6 },
    reward: { gold: 6000, xp: 1500, stock: { kit: 1, arpao: 20 } },
  },
  // Mar das Brumas (5 a 9)
  nevoa_baixa: {
    name: 'Névoa baixa', level: 5,
    desc: 'As Serpes da Névoa só aparecem quando já estão no costado. Afunde algumas antes que elas achem você.',
    goal: { kind: 'kill', monster: 'neblina', count: 8 },
    reward: { gold: 9000, xp: 3000, stock: { kit: 1, arpao: 25 } },
  },
  pirata_brumas: {
    name: 'Bandeiras rubras', level: 6,
    desc: 'Os Saqueadores Rubros usam a névoa para emboscar mercantes. Afunde ou tome os navios deles.',
    goal: { kind: 'pirate', sea: 'brumas', count: 6 },
    reward: { gold: 18000, xp: 5000, stock: { escudo: 1 }, pearls: 600 },
  },
  fogo_horizonte: {
    name: 'Fogo no horizonte', level: 7,
    desc: 'Serpes de Brasa incendeiam cascos no Mar das Brumas. Apague algumas.',
    goal: { kind: 'kill', monster: 'brasa', count: 6 },
    reward: { gold: 16000, xp: 6500, stock: { brasa: 600, arpao: 25 } },
  },
  // Mar das Correntes (10 a 19)
  cardume_correntes: {
    name: 'Contra a corrente', level: 10,
    desc: 'As Enguias de Corrente caçam em cardume perto dos recifes. Abra caminho entre elas.',
    goal: { kind: 'kill', monster: 'enguia', count: 10 },
    reward: { gold: 30000, xp: 14000, stock: { corrente: 600, arpao: 25 } },
  },
  pirata_correntes: {
    name: 'As rotas das Correntes', level: 12,
    desc: 'Os Bucaneiros cobram pedágio de quem ruma à Tormenta. Acabe com a cobrança.',
    goal: { kind: 'pirate', sea: 'correntes', count: 8 },
    reward: { gold: 50000, xp: 22000, stock: { escudo: 1 }, pearls: 1200 },
  },
  guarda_recifes: {
    name: 'A guarda dos recifes', level: 14,
    desc: 'Serpes Recifais tomaram as rotas dos mercantes. Tire-as de lá.',
    goal: { kind: 'kill', monster: 'recifal', count: 8 },
    reward: { gold: 45000, xp: 26000, stock: { kit: 1, arpao: 25 } },
  },
  muitas_cabecas: {
    name: 'Muitas cabeças', level: 17,
    desc: 'A Hidra dos Recifes não cai fácil. Afunde algumas.',
    goal: { kind: 'kill', monster: 'hidra', count: 5 },
    reward: { gold: 60000, xp: 36000, stock: { escudo: 1, arpao: 25 } },
  },
  // Mar da Tormenta (20 a 29)
  rugido_trovao: {
    name: 'O rugido do trovão', level: 20,
    desc: 'As Serpes do Trovão afundaram um comboio inteiro. Vingue as tripulações.',
    goal: { kind: 'kill', monster: 'trovao', count: 10 },
    reward: { gold: 90000, xp: 70000, stock: { foguete: 6, arpao: 40 } },
  },
  pirata_tormenta: {
    name: 'Apagar os Incendiários', level: 22,
    desc: 'Os Incendiários queimam quem tenta chegar ao Mar das Cinzas. Apague a frota deles.',
    goal: { kind: 'pirate', sea: 'tormenta', count: 10 },
    reward: { gold: 140000, xp: 95000, stock: { escudo: 2, kit: 2 }, pearls: 3000 },
  },
  fome_negra: {
    name: 'Fome negra', level: 24,
    desc: 'A Devoradora Negra engole escaleres inteiros. Afunde algumas.',
    goal: { kind: 'kill', monster: 'devoradora', count: 8 },
    reward: { gold: 120000, xp: 110000, stock: { kit: 2, arpao: 40 } },
  },
  derrubar_colossos: {
    name: 'Derrubar colossos', level: 27,
    desc: 'Nada na Tormenta é maior que um Colosso. Derrube alguns.',
    goal: { kind: 'kill', monster: 'colosso', count: 5 },
    reward: { gold: 160000, xp: 140000, stock: { placa: 25, arpao: 40 } },
  },
  // Mar das Cinzas (30 a 40)
  serpes_cinza: {
    name: 'Cinza e vidro', level: 30,
    desc: 'As Serpes de Cinza cobrem o mar de vidro moído. Reduza o ninho.',
    goal: { kind: 'kill', monster: 'cinzenta', count: 10 },
    reward: { gold: 200000, xp: 200000, stock: { lastro: 1000, arpao: 50 } },
  },
  pirata_cinzas: {
    name: 'Os que não descansam', level: 32,
    desc: 'Os Corsários Afogados voltaram do fundo para cobrar o que o mar levou. Mande-os de volta.',
    goal: { kind: 'pirate', sea: 'cinzas', count: 10 },
    reward: { gold: 320000, xp: 270000, stock: { escudo: 3 }, pearls: 7000 },
  },
  coracao_vulcao: {
    name: 'Coração de vulcão', level: 34,
    desc: 'Feras Vulcânicas esquentam a água até ferver. Apague algumas.',
    goal: { kind: 'kill', monster: 'vulcanica', count: 8 },
    reward: { gold: 240000, xp: 240000, stock: { geada: 1000, arpao: 50 } },
  },
  pele_obsidiana: {
    name: 'Pele de obsidiana', level: 36,
    desc: 'O Titã de Obsidiana é pedra viva. Quebre alguns.',
    goal: { kind: 'kill', monster: 'tita', count: 5 },
    reward: { gold: 280000, xp: 270000, stock: { centelha: 1000, arpao: 50 } },
  },
  // mares além das Cinzas (nível 40)
  redes_presas: {
    name: 'Redes presas', level: 40,
    desc: 'Águas-vivas Gigantes se enroscam nas redes dos pescadores. Limpe os bancos de sargaço.',
    goal: { kind: 'kill', monster: 'medusa', count: 10 },
    reward: { gold: 300000, xp: 100000, stock: { arpao: 40 } },
  },
  casco_contra_casco: {
    name: 'Casco contra casco', level: 40,
    desc: 'A Tartaruga Couraçada aguenta quase tudo. Mostre que não aguenta você.',
    goal: { kind: 'kill', monster: 'couracada', count: 6 },
    reward: { gold: 320000, xp: 100000, stock: { polvora: 50, arpao: 30 } },
  },
  mar_de_algas: {
    name: 'Mar limpo', level: 40,
    desc: 'O porto do Sargaço quer as rotas livres. Qualquer criatura deste mar conta.',
    goal: { kind: 'kill', sea: 'sargaco', count: 20 },
    reward: { gold: 320000, xp: 100000, stock: { kit: 2, arpao: 40 } },
  },
  pirata_sargaco: {
    name: 'Emboscada nas algas', level: 40,
    desc: 'Os Corsários das Algas se escondem onde os outros navios encalham. Ache-os.',
    goal: { kind: 'pirate', sea: 'sargaco', count: 7 },
    reward: { gold: 450000, xp: 120000, stock: { escudo: 2 }, pearls: 8000 },
  },
  dentes_gelo: {
    name: 'Dentes no gelo', level: 40,
    desc: 'Orcas Glaciais cercam os quebra-gelos. Abra o cerco.',
    goal: { kind: 'kill', monster: 'orca', count: 10 },
    reward: { gold: 360000, xp: 100000, stock: { arpao: 50 } },
  },
  lanca_narval: {
    name: 'Lança de narval', level: 40,
    desc: 'O Narval Lanceiro fura cascos de ferro. Traga algumas lanças.',
    goal: { kind: 'kill', monster: 'narval', count: 6 },
    reward: { gold: 380000, xp: 100000, stock: { escudo: 1, arpao: 40 } },
  },
  aguas_degelo: {
    name: 'Águas do degelo', level: 40,
    desc: 'O porto do Degelo paga por mar seguro. Qualquer criatura deste mar conta.',
    goal: { kind: 'kill', sea: 'degelo', count: 22 },
    reward: { gold: 380000, xp: 100000, stock: { kit: 2, arpao: 50 } },
  },
  pirata_degelo: {
    name: 'Os baleeiros renegados', level: 40,
    desc: 'Os Baleeiros Renegados fecham as rotas do gelo. Afunde ou tome os navios deles.',
    goal: { kind: 'pirate', sea: 'degelo', count: 8 },
    reward: { gold: 520000, xp: 120000, stock: { escudo: 2, kit: 2 }, pearls: 9000 },
  },
  luz_na_areia: {
    name: 'Luz na areia', level: 40,
    desc: 'As Serpes das Miragens parecem reflexo até morder. Afunde algumas.',
    goal: { kind: 'kill', monster: 'miragem', count: 10 },
    reward: { gold: 420000, xp: 120000, stock: { geada: 1200, arpao: 60 } },
  },
  carapaca_dourada: {
    name: 'Carapaça dourada', level: 40,
    desc: 'Escaravelhos de Areia arrastam barcos para o fundo. Dê o troco.',
    goal: { kind: 'kill', monster: 'escaravelho', count: 8 },
    reward: { gold: 450000, xp: 120000, stock: { centelha: 1200, arpao: 60 } },
  },
  dissipar_espiritos: {
    name: 'Dissipar espíritos', level: 40,
    desc: 'Os Espíritos das Dunas guardam a porta do Eclipse. Dissipe alguns.',
    goal: { kind: 'kill', monster: 'espirito', count: 4 },
    reward: { gold: 480000, xp: 120000, stock: { lastro: 1200, arpao: 60 } },
  },
  pirata_miragens: {
    name: 'Corsários das dunas', level: 40,
    desc: 'Os Corsários das Dunas vendem mapas falsos do Eclipse. Afunde a frota e fique com o verdadeiro.',
    goal: { kind: 'pirate', sea: 'miragens', count: 10 },
    reward: { gold: 650000, xp: 140000, stock: { kit: 4, escudo: 3 }, pearls: 12000 },
  },
  caca_sombras: {
    name: 'Caça às sombras', level: 40,
    desc: 'As Sombras Abissais apagam as lanternas dos navios. Acenda a caçada.',
    goal: { kind: 'kill', monster: 'sombra', count: 12 },
    reward: { gold: 600000, xp: 150000, stock: { brasa: 1600, arpao: 80 } },
  },
  leviatas_eclipse: {
    name: 'Leviatãs do Eclipse', level: 40,
    desc: 'Os Leviatãs do Eclipse são o fim de muitas frotas. Seja o fim de alguns deles.',
    goal: { kind: 'kill', monster: 'leviata_eclipse', count: 4 },
    reward: { gold: 700000, xp: 150000, stock: { escudo: 3, arpao: 80 } },
  },
  noite_sem_fim: {
    name: 'Noite sem fim', level: 40,
    desc: 'O último porto do mundo quer rotas abertas. Qualquer criatura deste mar conta.',
    goal: { kind: 'kill', sea: 'eclipse', count: 28 },
    reward: { gold: 700000, xp: 150000, stock: { kit: 4, arpao: 80 } },
  },
  pirata_eclipse: {
    name: 'As Naus Espectrais', level: 40,
    desc: 'As Naus Espectrais são a última frota pirata sem dono. Afunde-as e seu nome fica na história.',
    goal: { kind: 'pirate', sea: 'eclipse', count: 12 },
    reward: { gold: 1200000, xp: 200000, stock: { kit: 6, escudo: 5 }, pearls: 20000 },
  },
  // ---------- desafios (uma vez só) ----------
  lenda_leviata: {
    name: 'A lenda do Leviatã', level: 1, desafio: true,
    desc: 'Quando o Leviatã Ancestral emergir no Mar do Farol, junte-se à frota que o afundar.',
    goal: { kind: 'boss', count: 1 },
    reward: { gold: 20000, xp: 3000, stock: { kit: 3 }, pearls: 300 },
  },
  cabeca_almirante: {
    name: 'A cabeça do almirante', level: 5, desafio: true,
    desc: 'Quando os piratas perdem navios demais, um almirante vem cobrar. Ajude a afundá-lo.',
    goal: { kind: 'admiral', count: 1 },
    reward: { gold: 30000, xp: 6000, stock: { escudo: 2 }, pearls: 1000 },
  },
  // ---------- contratos (repetíveis) ----------
  contrato_coralinas: {
    name: 'Contrato: águas limpas', level: 1, repeat: true,
    desc: 'Os pescadores pagam por cada serpe a menos perto da costa.',
    goal: { kind: 'kill', monster: 'serpe', count: 8 },
    reward: { gold: 2500, xp: 350 },
  },
  contrato_piratas: {
    name: 'Contrato: rota dos corsários', level: 2, repeat: true,
    desc: 'Frotas piratas saqueiam os mercantes. Afunde ou tome os navios, em qualquer mar.',
    goal: { kind: 'pirate', count: 6 },
    reward: { gold: 6000, xp: 700, stock: { arpao: 25 } },
  },
  contrato_abissais: {
    name: 'Contrato: patrulha do Farol', level: 3, repeat: true,
    desc: 'Mantenha as rotas do Mar do Farol livres de Serpes Abissais.',
    goal: { kind: 'kill', monster: 'abissal', count: 6 },
    reward: { gold: 4000, xp: 600, stock: { corrente: 400 } },
  },
  contrato_cacador: {
    name: 'Contrato: caçador de monstros', level: 1, repeat: true,
    desc: 'Qualquer criatura serve. O almirantado quer números.',
    goal: { kind: 'kill', count: 25 },
    reward: { gold: 9000, xp: 1200, stock: { kit: 1 } },
  },
  contrato_brasas: {
    name: 'Contrato: brasas apagadas', level: 7, repeat: true,
    desc: 'Serpes de Brasa queimaram dois mercantes. Cobre a dívida.',
    goal: { kind: 'kill', monster: 'brasa', count: 5 },
    reward: { gold: 9000, xp: 1500, stock: { brasa: 400 } },
  },
  contrato_correntes: {
    name: 'Contrato: rotas das Correntes', level: 10, repeat: true,
    desc: 'As Enguias de Corrente atacam os barcos de pesca. Diminua o cardume.',
    goal: { kind: 'kill', monster: 'enguia', count: 6 },
    reward: { gold: 16000, xp: 2700, stock: { corrente: 600 } },
  },
  contrato_tormenta: {
    name: 'Contrato: olho da tormenta', level: 20, repeat: true,
    desc: 'Serpes do Trovão afundaram um comboio inteiro. O almirantado paga bem.',
    goal: { kind: 'kill', monster: 'trovao', count: 5 },
    reward: { gold: 35000, xp: 7500, stock: { foguete: 6 } },
  },
  contrato_cinzas: {
    name: 'Contrato: vidro e fogo', level: 30, repeat: true,
    desc: 'Os vidreiros do porto das Cinzas pagam por cada Serpe de Cinza a menos no caminho dos barcos.',
    goal: { kind: 'kill', monster: 'cinzenta', count: 8 },
    reward: { gold: 90000, xp: 28000, stock: { escudo: 1 } },
  },
  contrato_sargaco: {
    name: 'Contrato: rede no sargaço', level: 40, repeat: true,
    desc: 'As Águas-vivas Gigantes prendem as redes dos pescadores do Sargaço. Limpe o caminho.',
    goal: { kind: 'kill', monster: 'medusa', count: 7 },
    reward: { gold: 110000, xp: 40000, stock: { corrente: 600 } },
  },
  contrato_degelo: {
    name: 'Contrato: orcas no degelo', level: 40, repeat: true,
    desc: 'Orcas Glaciais cercam os quebra-gelos do porto do Degelo. O almirantado paga por cada uma a menos.',
    goal: { kind: 'kill', monster: 'orca', count: 6 },
    reward: { gold: 130000, xp: 45000, stock: { escudo: 1 } },
  },
  // ---------- contratos de facção (pedem o patamar Aliado) ----------
  contrato_pedra: {
    name: 'Pacto: aterrar o raio', level: 30, repeat: true, faction: 'pedra',
    desc: 'O Pacto da Pedra Funda paga por cada fera de raio que voltar ao fundo.',
    goal: { kind: 'kill', element: 'raio', count: 15 },
    reward: { gold: 180000, xp: 55000, stock: { lastro: 1200 }, rep: 150 },
  },
  contrato_relampago: {
    name: 'Coro: quebrar a pedra', level: 30, repeat: true, faction: 'relampago',
    desc: 'O Coro do Relâmpago quer as feras de terra longe das rotas de cinza.',
    goal: { kind: 'kill', element: 'terra', count: 12 },
    reward: { gold: 190000, xp: 55000, stock: { centelha: 1200 }, rep: 150 },
  },
  contrato_geada: {
    name: 'Vigília: apagar o fogo', level: 30, repeat: true, faction: 'geada',
    desc: 'A Vigília da Geada paga por feras de fogo apagadas.',
    goal: { kind: 'kill', element: 'fogo', count: 12 },
    reward: { gold: 190000, xp: 55000, stock: { geada: 1200 }, rep: 150 },
  },
  contrato_fornalha: {
    name: 'Fornalha: derreter o gelo', level: 40, repeat: true, faction: 'fornalha',
    desc: 'A Ordem da Fornalha forja com o que sobra das feras de gelo do Eclipse.',
    goal: { kind: 'kill', element: 'gelo', count: 12 },
    reward: { gold: 400000, xp: 100000, stock: { brasa: 1600 }, rep: 200, pearls: 400 },
  },
  ...HISTORIA,
} satisfies Record<string, MissionDef>;

export type MissionKey = keyof typeof MISSIONS;
export const MISSION_KEYS = Object.keys(MISSIONS) as MissionKey[];
// contratos podem ser refeitos sem fim: o ouro deles cai nos mares altos junto com o da caça (veja goldPart)
for (const k of MISSION_KEYS) { const m: MissionDef = MISSIONS[k]; if (m.repeat) m.reward.gold = round2(m.reward.gold * goldPart({ power: m.level, pirate: true })); }
export const isMissionKey = (k: unknown): k is MissionKey => typeof k === 'string' && Object.hasOwn(MISSIONS, k);
export const missionDef = (k: MissionKey): MissionDef => MISSIONS[k];

/** Quantas missões ao mesmo tempo. */
export const MAX_ACTIVE_MISSIONS = 3;

/** Estado salvo: missões em andamento (com o progresso) e as de jornada já recebidas. */
export interface MissionState {
  active: Partial<Record<MissionKey, number>>;
  done: MissionKey[];
  /** Testes de Ascensão vencidos e o progresso do teste aberto, uma casa por objetivo (veja ascensao.ts) */
  tests?: number;
  prog?: number[];
  /** missões do dia (veja daily.ts) */
  day?: DailyState;
  /** passe da temporada (veja passe.ts) */
  pass?: PassState;
  /** primeiros passos (veja tutor.ts) */
  tut?: TutorState;
  /** expedições paradas no meio (veja SavedRun em bonus.ts) */
  runs?: SavedRuns;
  /** objetivo que o capitão pôs em destaque (veja rumo.ts) */
  foc?: Focus;
  /** quando cada missão ativa foi aceita (ms) */
  at?: Partial<Record<MissionKey, number>>;
  /** histórico: as últimas recebidas e abandonadas, da mais nova para a mais antiga */
  log?: MissionLog[];
}
/** Linha do histórico. `x`: abandonada (sem ele, cumprida). */
export interface MissionLog { k: MissionKey; t: number; x?: 1 }
export const MISSION_LOG_MAX = 40;
/** Anota no histórico o fim de uma missão e esquece quando ela foi aceita. */
export function logMission(m: MissionState, k: MissionKey, t: number, dropped = false) {
  if (m.at) { delete m.at[k]; if (!Object.keys(m.at).length) delete m.at; }
  m.log = [{ k, t, ...(dropped ? { x: 1 as const } : {}) }, ...(m.log ?? [])].slice(0, MISSION_LOG_MAX);
}
/** Missão ativa ou o Teste de Ascensão. */
export type Focus = MissionKey | 'teste';
export const isFocus = (k: unknown): k is Focus => k === 'teste' || isMissionKey(k);
export const cloneMissions = (m: MissionState): MissionState => ({ active: { ...m.active }, done: [...m.done], ...(m.foc ? { foc: m.foc } : {}), ...(m.at ? { at: { ...m.at } } : {}), ...(m.log ? { log: m.log.map((x) => ({ ...x })) } : {}), tests: m.tests ?? 0, prog: [...(m.prog ?? [])], ...(m.day ? { day: { ...m.day, p: [...m.day.p] } } : {}), ...(m.pass ? { pass: clonePass(m.pass) } : {}), ...(m.tut ? { tut: { ...m.tut, d: [...m.tut.d] } } : {}), ...(m.runs ? { runs: structuredClone(m.runs) } : {}) });
export const NO_MISSIONS: MissionState = { active: {}, done: [] };

/** Limpa o que vem do banco: chaves conhecidas, progresso dentro do objetivo, sem passar do limite. */
export function normalizeMissions(raw: unknown): MissionState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { active?: unknown; done?: unknown; tests?: unknown; prog?: unknown; day?: unknown; tut?: unknown; runs?: unknown; pass?: unknown; foc?: unknown; at?: unknown; log?: unknown };
  const runs = normalizeRuns(o.runs);
  const pass = normalizePass(o.pass), day = normalizeDaily(o.day), tut = normalizeTutor(o.tut);
  const int = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  const done = Array.isArray(o.done) ? [...new Set(o.done.filter(isMissionKey))].filter((k) => !missionDef(k).repeat) : [];
  const active: MissionState['active'] = {};
  const a = (o.active && typeof o.active === 'object' ? o.active : {}) as Record<string, unknown>;
  for (const k of MISSION_KEYS) {
    if (!(k in a) || done.includes(k) || Object.keys(active).length >= MAX_ACTIVE_MISSIONS) continue;
    active[k] = Math.max(0, Math.min(missionDef(k).goal.count, Math.floor(Number(a[k]) || 0)));
  }
  const when = (v: unknown) => { const n = Math.floor(Number(v)); return n > 0 && Number.isSafeInteger(n) ? n : 0; };
  const srcAt = (o.at && typeof o.at === 'object' ? o.at : {}) as Record<string, unknown>;
  const at = Object.fromEntries((Object.keys(active) as MissionKey[]).map((k) => [k, when(srcAt[k])] as const).filter(([, t]) => t)) as MissionState['at'];
  const log = (Array.isArray(o.log) ? o.log : []).filter((x): x is MissionLog => !!x && typeof x === 'object' && isMissionKey((x as MissionLog).k) && !!when((x as MissionLog).t))
    .slice(0, MISSION_LOG_MAX).map((x): MissionLog => ({ k: x.k, t: when(x.t), ...(x.x ? { x: 1 } : {}) }));
  return { active, done, ...(Object.keys(at!).length ? { at } : {}), ...(log.length ? { log } : {}), ...(isFocus(o.foc) ? { foc: o.foc } : {}), tests: int(o.tests, 8), prog: Array.isArray(o.prog) ? o.prog.slice(0, 2).map((v) => int(v, 99)) : [], ...(day ? { day } : {}), ...(pass ? { pass } : {}), ...(tut ? { tut } : {}), ...(Object.keys(runs).length ? { runs } : {}) };
}

/** Capítulos da história, na ordem. */
export const STORY_KEYS = MISSION_KEYS.filter((k) => missionDef(k).fim);
/** Capítulo aberto: o primeiro que ainda não foi recebido (null = história completa). */
export const storyNext = (done: readonly MissionKey[]): MissionKey | null => STORY_KEYS.find((k) => !done.includes(k)) ?? null;
/** Para onde a missão manda navegar agora neste mar (null = nenhum lugar a visitar aqui). */
export function visitSpot(k: MissionKey, prog: number, sea: MapKey) {
  const g = missionDef(k).goal;
  return g.kind === 'visit' && g.sea === sea ? g.places[prog] ?? null : null;
}

/** Por que o capitão não pode aceitar a missão pelo nível dele ou pela ordem da história (null = pode). */
export const missionBlock = (k: MissionKey, lvl: number, done?: readonly MissionKey[]): string | null => (done && missionDef(k).after && !done.includes(missionDef(k).after as MissionKey) ? `${missionDef(k).name}: cumpra antes o capítulo anterior.` : lvl < missionDef(k).level ? `${missionDef(k).name}: requer nível ${missionDef(k).level}.` : null);

/** Texto curto do objetivo, para a interface. */
export function goalText(g: MissionGoal, names: Record<MonsterKey, string>, seaNames: Record<MapKey, string>): string {
  if (g.kind === 'boss') return 'Ajude a afundar o chefão';
  if (g.kind === 'admiral') return g.sea ? `Ajude a afundar um almirante pirata · ${seaNames[g.sea]}` : 'Ajude a afundar um almirante pirata';
  if (g.kind === 'board') return `Tome ${g.count} navios piratas na abordagem · ${seaNames[g.sea]}`;
  if (g.kind === 'visit') return `Navegue até os ${g.count} lugares marcados na carta · ${seaNames[g.sea]}`;
  if (g.kind === 'pirate') return g.sea ? `Afunde ou tome ${g.count} navios piratas · ${seaNames[g.sea]}` : `Afunde ou tome ${g.count} navios piratas`;
  if (g.element) return `Afunde ${g.count} criaturas de ${ELEMENTS[g.element].name.toLowerCase()} ${ELEMENTS[g.element].icon}`;
  if (g.sea) return `Afunde ${g.count} criaturas · ${seaNames[g.sea]}`;
  return g.monster ? `Afunde ${g.count} × ${names[g.monster]}` : `Afunde ${g.count} criaturas`;
}

/** Nome curto da facção de um contrato (para a janela de missões). */
export const contractFaction = (k: MissionKey): string | null => { const f = missionDef(k).faction; return f ? FACTIONS[f].name : null; };

/** O que o roteiro de primeiros passos manda caçar agora: a serpe, ou a criatura da missão em andamento. */
export function tutorPrey(m: MissionState): MonsterKey | null {
  const step = m.tut && !m.tut.off ? tutorNext(m.tut) : null;
  if (!step || step === 'navegar' || step === 'missao') return null;
  if (step !== 'receber') return 'serpe';
  for (const [k, n] of Object.entries(m.active) as [MissionKey, number][]) {
    const g = missionDef(k).goal;
    if (g.kind === 'kill' && g.monster && n < g.count) return g.monster;
  }
  return null;
}
