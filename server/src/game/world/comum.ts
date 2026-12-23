// Tipos e contas usados por todas as camadas do mar.
import type { Spot } from '../../db/repo.ts';
import {
  IRON, TICK_RATE, type HarpoonKey, type AchState, type AmmoKey, type Bonus, type BonusMapKey, type ClanRelation, type Coins, type CombatStats, type CrewState,
  type DesignState, type FortKey, type FortSlots, type FortTower, type GearState, type ItemCooldowns, type LeagueStanding, type MapKey, type MissionState, type PresetState,
  type MonsterDef, type MonsterKey, type PassiveKey, type Pieces, type Rep, type SeasonKey, type ServerMsg, type ShipModelDef, type ShipModelKey,
  type SkillState, type Stock, type StockKey, type UseKey, type Battery, type Workshop,
} from '@seawar/shared';

export const DT = 1 / TICK_RATE;

export interface Vec { x: number; y: number }

export interface ShipBase {
  id: number;
  name: string;
  model: string;
  x: number; y: number; angle: number; vx: number; vy: number;
  hp: number; maxHp: number; speed: number;
  destX: number | null; destY: number | null;
  targetId: number | null;
  cooldown: number; burnT: number; burnDps: number; burnBy: number | null;
  /** velas rasgadas ou geladas: segundos e quanto da velocidade sobra */
  slowT: number; slowTo: number;
  /** veneno (peçonha): segundos, dano por segundo e quem envenenou */
  poisonT: number; poisonDps: number; poisonBy: number | null;
  /** preso no gelo (não navega) */
  freezeT: number;
  dead: boolean; respawnT: number;
}
export interface PlayerShip extends ShipBase {
  kind: 'player';
  accountId: number;
  /** grupo de caça (null = sozinho) */
  partyId: number | null;
  color: string;
  ammo: AmmoKey;
  /** dispara no alvo quando ele está no alcance */
  attacking: boolean;
  repairing: boolean;
  /** segundos até sair de combate (0 = pode reparar) */
  combatT: number;
  model: ShipModelKey;
  /** navios comprados no estaleiro */
  fleet: ShipModelKey[];
  missions: MissionState;
  /** capitães afundados com recompensa */
  pvpKills: number;
  def: ShipModelDef;
  /** a bateria do navio em uso: quantos canhões e a média deles */
  bat: Battery;
  stock: Stock;
  /** segundos até poder usar outro kit de reparo */
  /** recarga de cada item da barra */
  itemCd: ItemCooldowns;
  /** segundos de escudo restantes */
  shieldT: number;
  /** proteção depois de renascer (s) */
  safeT: number;
  /** segundos de fumaça (mais esquiva) */
  smokeT: number;
  /** segundos até aceitar outro remendo do canhão de reparo */
  mendT: number;
  /** itens passivos ligados (pólvora, placas) */
  passives: Set<PassiveKey>;
  /** Couraça: barra azul que segura parte do dano antes do casco */
  ward: number; maxWard: number;
  /** arpão automático contra criaturas, e segundos até o próximo */
  harpoonCd: number;
  /** tipo de arpão em uso */
  harpoon: HarpoonKey;
  /** abordagem em andamento (alvo e segundos restantes) e espera até a próxima */
  boarding: { id: number; t: number } | null; boardCd: number;
  /** preso pelos ganchos de outro capitão, e segundos livre de nova abordagem depois de repelir uma */
  hookT: number; boardSafe: number;
  /** fora de combate: conta até a próxima ponta de arpão forjada a bordo */
  forgeT: number;
  /** segundos juntados para fundir a próxima salva de ferro */
  ironT: number;
  /** ouro devido pelo reparo em curso (fração que ainda não deu 1), e o que ele já custou */
  repairDue: number; repairPaid: number;
  gold: number; kills: number; deaths: number; xp: number; level: number;
  /** força do nível, de 1 a 64 (pontos de habilidade, abordagem, prêmio de PvP): veja rankFor */
  rank: number;
  /** moeda rara, talentos e predefinições; `bonus` é a soma de tudo no navio em uso */
  pearls: number; skills: SkillState; presets: PresetState; bonus: Bonus;
  /** equipamento: canhões e o nível deles, extensões */
  gear: GearState;
  /** moedas regionais e peças de mapa */
  coins: Coins; pieces: Pieces;
  /** salvas de elite acumuladas para a sobrecarga dos canhões soberanos */
  heat: number;
  /** conquistas (contadores, feitas, título) */
  ach: AchState;
  /** reputação com as facções elementais */
  rep: Rep;
  /** Liga de Capitães e designs */
  crew: CrewState; designs: DesignState;
  /** oficina: gemas e mascotes */
  ws: Workshop;
  /** liga mensal: em qual está, pontos de elite da carreira e bônus do mês (o LeagueService mantém em dia) */
  league: LeagueStanding;
  /** balas de elite disparadas desde o último ponto */
  eliteShots: number;
  /** contagem para partir para um mapa bônus ou sair dele */
  bonusCd: { k: 'entrar' | 'sair'; m: BonusMapKey; t: number } | null;
  /** Regata das Boias em andamento: próxima boia, tempo corrido, percurso e limite (s) */
  regatta: { i: number; t: number; pts: Vec[]; len: number; lim: number } | null;
  /** clã (o GameServer mantém em dia) */
  clanId: number | null; clanTag: string | null;
}

export interface PlayerInit {
  accountId: number; name: string; color: string; model: ShipModelKey; fleet: ShipModelKey[]; missions: MissionState; pvpKills: number;
  gold: number; kills: number; deaths: number; xp: number;
  stock: Stock;
  pearls?: number; skills?: SkillState; presets?: PresetState;
  gear?: GearState;
  coins?: Coins; pieces?: Pieces;
  ach?: AchState; workshop?: Workshop; rep?: Rep;
  crew?: CrewState; designs?: DesignState; league?: LeagueStanding;
  clanId?: number | null; clanTag?: string | null;
  /** volta a este ponto, com o casco como estava (ausente = nasce no ponto de chegada do mar) */
  spot?: Spot | null;
}

export const USE_NAME: Record<UseKey, { one: string; plural: string }> = {
  remendo: { one: 'Bala de remendo', plural: 'balas de remendo' },
  kit: { one: 'Kit de reparo', plural: 'kits de reparo' },
  mina: { one: 'Mina', plural: 'minas' },
  foguete: { one: 'Foguete', plural: 'foguetes' },
  escudo: { one: 'Escudo', plural: 'escudos' },
  amuleto: { one: 'Amuleto de coral', plural: 'amuletos de coral' },
  fumaca: { one: 'Bomba de fumaça', plural: 'bombas de fumaça' },
  gelo: { one: 'Corrente de gelo', plural: 'correntes de gelo' },
  sino: { one: 'Sino das Marés', plural: 'sinos das marés' },
};
/** aviso de porão sem ferro */
export const NO_IRON = `Sem balas de ferro: compre na loja ou espere, fora de combate, a tripulação fundir até ${IRON.salvos} salvas de graça.`;
export const AMMO_NAME: Record<AmmoKey, string> = { ferro: 'balas de ferro', corrente: 'balas de corrente', brasa: 'balas de brasa', peconha: 'balas de peçonha', sangria: 'balas sangradoras', presa: 'balas de presa',
  geada: 'balas de geada', cinza: 'balas de cinza viva', centelha: 'balas de centelha', lastro: 'balas de lastro' };
export interface NpcShip extends ShipBase {
  kind: 'npc';
  type: MonsterKey;
  def: MonsterDef;
  /** segundos até escolher outro rumo (navios) */
  wanderT: number;
  /** navegando sem rumo para um ponto sorteado */
  roaming: boolean;
  /** segundos sem ser atacado (depois de CALM, esquece e se recupera) */
  calmT: number;
  /** dano recebido de cada jogador (divide a recompensa do chefão) */
  dmgBy: Map<number, number>;
  /** almirante e escolta: navegam juntos e se defendem (os outros navios andam sozinhos: null) */
  fleet: number | null;
  /** escolta de almirante: não renasce */
  temp: boolean;
  /** torre de uma ilha de clã: a ilha e a posição */
  fortKey?: FortKey; slot?: number;
  /** segundos preso por ganchos de abordagem (não navega) */
  heldT: number;
  /** frota mercenária de clã: segue e atira pelo capitão que contratou */
  merc?: { owner: number; until: number; tag: string; color: string; slot: number };
}
export type Ship = PlayerShip | NpcShip;

/** segundos sem levar tiro para um NPC esquecer a briga e recuperar o casco */
export const CALM = 20;
/** folga, a partir da praia, com que os navios contornam as ilhas */
export const SKIRT = 72;
/** até onde um navio atacado persegue quem atirou */
export const CHASE_MIN = 700;
export const STOCK_NAME: Record<StockKey, [string, string]> = {
  ferro: ['bala de ferro', 'balas de ferro'],
  corrente: ['bala de corrente', 'balas de corrente'],
  brasa: ['bala de brasa', 'balas de brasa'],
  peconha: ['bala de peçonha', 'balas de peçonha'],
  sangria: ['bala sangradora', 'balas sangradoras'],
  presa: ['bala de presa', 'balas de presa'],
  geada: ['bala de geada', 'balas de geada'], cinza: ['bala de cinza viva', 'balas de cinza viva'],
  centelha: ['bala de centelha', 'balas de centelha'],
  lastro: ['bala de lastro', 'balas de lastro'],
  amuleto: ['amuleto de coral', 'amuletos de coral'],
  fumaca: ['bomba de fumaça', 'bombas de fumaça'],
  sino: ['sino das marés', 'sinos das marés'],
  gelo: ['corrente de gelo', 'correntes de gelo'],
  polvora: ['saco de pólvora fina', 'sacos de pólvora fina'],
  placa: ['placa de blindagem', 'placas de blindagem'],
  marujo: ['marujo', 'marujos'],
  sabre: ['sabre', 'sabres'],
  remendo: ['bala de remendo', 'balas de remendo'],
  kit: ['kit de reparo', 'kits de reparo'],
  mina: ['mina', 'minas'],
  foguete: ['foguete', 'foguetes'],
  escudo: ['escudo', 'escudos'],
  bilhete: ['Bilhete das Brumas', 'Bilhetes das Brumas'],
  arpao: ['arpão', 'arpões'],
  arpao_longo: ['arpão de corda longa', 'arpões de corda longa'],
  arpao_farpado: ['arpão farpado', 'arpões farpados'],
  arpao_obsidiana: ['arpão de obsidiana', 'arpões de obsidiana'],
  medalhao: ['Medalhão do Motim', 'Medalhões do Motim'],
};

export interface WorldEvents {
  /** Mensagem para todos os jogadores perto de `pos`. */
  near(pos: Vec, msg: ServerMsg): void;
  /** Mensagem para todos os jogadores conectados. */
  broadcast(msg: ServerMsg): void;
  /** Ouro, abates ou mortes de um jogador mudaram (para salvar no banco). */
  progress(ship: PlayerShip): void;
  /** Aviso só para este jogador. */
  notify(ship: PlayerShip, text: string, kind?: 'bad' | 'good'): void;
  /** Mensagem só para este jogador. */
  to(ship: PlayerShip, msg: ServerMsg): void;
  /** O capitão precisa voltar ao mar principal (expedição acabou ou afundou na instância). */
  exit?(ship: PlayerShip): void;
  /** A contagem do líder acabou: leva o grupo (já pago) para uma instância nova deste mapa bônus. */
  enterBonus?(leader: PlayerShip, crew: PlayerShip[], key: BonusMapKey): void;
  /** O capitão entrou numa passagem: leva para o mar `to`, no ponto `at`. */
  travel?(ship: PlayerShip, to: MapKey, at: Vec): void;
  /** Uma torre caiu, mas a ilha ainda tem outras. */
  towerDown?(key: FortKey, slot: number, tower: FortTower, killer: PlayerShip | null): void;
  /** Uma ilha trocou de dono (null = ficou sem dono). */
  fortTaken?(key: FortKey, clanId: number | null, helpers: PlayerShip[]): void;
  /** O capitão de clã ganhou experiência (parte vai para o clã). */
  clanXp?(ship: PlayerShip, xp: number): void;
  /** Pontos de elite para o capitão (munição de elite, almirantes, PvP, ilhas, expedições). */
  score?(ship: PlayerShip, points: number): void;
  /** O capitão terminou a Regata das Boias (tempo em ms, comprimento do percurso). */
  regatta?(ship: PlayerShip, ms: number, len: number): void;
}

export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Chamada dezenas de milhares de vezes por segundo: a raiz direta é bem mais rápida que Math.hypot. */
export const dist = (a: Vec, b: Vec) => { const x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); };
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

export type HitSource = AmmoKey | 'foguete' | 'mina' | 'arpao';
export interface PendingHit {
  t: number; shooterId: number; targetId: number;
  /** dano médio da salva (antes de acerto, crítico e redução) */
  dmg: number; ammo: AmmoKey | 'foguete' | 'arpao';
  /** atributos do atirador no momento do disparo; sem eles (foguete) o tiro sempre acerta */
  att?: CombatStats;
}
export interface Mine { id: number; owner: number; x: number; y: number; armT: number; life: number }

/** Estado comum a todos os mares (o principal e as instâncias): ids, capitães online e grupos. */
export interface SharedState {
  nextId: number;
  /** relógio do mar principal, em segundos (convites e recompensas de PvP contam por ele) */
  time: number;
  players: Map<number, PlayerShip>;
  parties: Map<number, { id: number; leader: number; members: number[] }>;
  nextPartyId: number;
  /** convites pendentes: convidado → (quem convidou → vence em) */
  invites: Map<number, Map<number, number>>;
  /** relação entre dois clãs (o GameServer liga ao serviço de clãs) */
  clanRel: (a: number | null, b: number | null) => ClanRelation | null;
  /** parte do ouro de caça que vai ao cofre do clã (já somada lá) */
  clanTax?: (accountId: number, gold: number) => number;
  /** temporada do calendário valendo agora (EventService atualiza) */
  season?: SeasonKey | null;
  /** multiplicador do ouro das caçadas (Maré Dourada) */
  goldMul: number;
  /** bônus dos benefícios do clã (o GameServer liga ao serviço de clãs) */
  clanBonus: (clanId: number | null) => Partial<Bonus>;
  /** ilhas do clã */
  clanForts: (clanId: number | null) => readonly FortKey[];
  /** caça paga neste mar: o dono da ilha dele recebe o pedágio */
  fortToll?: (sea: MapKey, gold: number, dobrao: number) => void;
}
/** Sem serviço de clãs: só o próprio clã conta. */
export const sameClanOnly = (a: number | null, b: number | null): ClanRelation | null => (a != null && a === b ? 'mesmo' : null);
export const newShared = (): SharedState => ({ nextId: 1, time: 0, players: new Map(), parties: new Map(), nextPartyId: 1, invites: new Map(), clanRel: sameClanOnly, goldMul: 1, clanBonus: () => ({}), clanForts: () => [] });

/** Ilha de clã neste mar. */
export interface Fort { key: FortKey; owner: number | null; ownerTag: string | null; ownerColor: string | null; shieldT: number; quietT: number;
  /** por posição: a torre e o navio parado que a representa (null = vazia) */
  towers: FortSlots; npcs: (NpcShip | null)[];
  /** dano de cada conta neste cerco */
  siege: Map<number, number>;
  /** de quanto em quanto olha quem chega, e as contas já avisadas */
  lookT: number; warned: Set<number> }
