// Tipos e contas usados por todas as camadas do mar.
import type { Spot } from '../../db/repo.ts';
import {
  HARBOR, TICK_RATE, type AchState, type AmmoKey, type Bonus, type BonusMapKey, type ClanRelation, type Coins, type CombatStats, type CrewState,
  type DesignState, type DivisionKey, type FortKey, type GearState, type Hires, type ItemCooldowns, type MapKey, type MissionState, type ModuleState,
  type MonsterDef, type MonsterKey, type PassiveKey, type Pieces, type Rep, type SeasonKey, type ServerMsg, type ShipModelDef, type ShipModelKey,
  type SkillState, type Stock, type StockKey, type TowerKey, type TrophyKey, type Upgrades, type UseKey, type WeaponKey, type Workshop,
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
  cooldown: number; slowT: number; burnT: number; burnBy: number | null;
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
  chase: boolean;
  /** dispara no alvo quando ele está no alcance */
  attacking: boolean;
  repairing: boolean;
  /** segundos até sair de combate (0 = pode reparar) */
  combatT: number;
  model: ShipModelKey;
  /** navios comprados no estaleiro */
  fleet: ShipModelKey[];
  /** armas compradas e a equipada */
  weapons: WeaponKey[];
  weapon: WeaponKey;
  missions: MissionState;
  /** capitães afundados com recompensa */
  pvpKills: number;
  def: ShipModelDef;
  /** multiplicador de dano (modelo do navio × melhoria dos canhões) */
  dmgMul: number;
  stock: Stock;
  upgrades: Upgrades;
  /** segundos até poder usar outro kit de reparo */
  /** recarga de cada item da barra */
  itemCd: ItemCooldowns;
  /** segundos de escudo restantes */
  shieldT: number;
  /** segundos de fumaça (mais esquiva) */
  smokeT: number;
  /** canhões de ponta: postura de cerco, Grito de Guerra e carga do estandarte (0 a 1) */
  siegeT: number; rallyT: number; rally: number;
  /** itens passivos ligados (pólvora, placas) */
  passives: Set<PassiveKey>;
  /** Couraça: barra azul que segura parte do dano antes do casco */
  ward: number; maxWard: number;
  /** arpão automático contra criaturas, e segundos até o próximo */
  harpoonCd: number;
  /** abordagem em andamento (alvo e segundos restantes) e espera até a próxima */
  boarding: { id: number; t: number } | null; boardCd: number;
  /** navegando para encostar no pirata e abordar */
  boardGoal: number | null;
  gold: number; kills: number; deaths: number; xp: number; level: number;
  /** degrau dentro do nível (pontos de habilidade e casco) */
  rank: number;
  /** a missão pirata do nível já está liberada (para avisar uma vez só) */
  pathOpen: boolean;
  /** moeda rara, árvore de habilidades e módulos; `bonus` é a soma deles no navio em uso */
  pearls: number; skills: SkillState; modules: ModuleState; bonus: Bonus;
  /** cristais e equipamento (níveis das armas, extensões, pontos forjados) */
  crystals: number; gear: GearState;
  /** moedas regionais e peças de mapa */
  coins: Coins; pieces: Pieces;
  /** conquistas (contadores, feitas, título) e oficiais contratados (fim do contrato, ms) */
  ach: AchState; hires: Hires;
  /** reputação com as facções elementais */
  rep: Rep;
  /** troféus nas estantes, Liga de Capitães e designs */
  trophies: TrophyKey[]; crew: CrewState; designs: DesignState;
  /** oficina: conveses, gemas e mascotes */
  ws: Workshop;
  /** divisão da liga (o servidor de rede atualiza a cada envio) */
  div: DivisionKey | null;
  /** contagem para partir para um mapa bônus (no porto) ou sair dele */
  bonusCd: { k: 'entrar' | 'sair'; m: BonusMapKey; t: number } | null;
  /** Regata das Boias em andamento: próxima boia, tempo corrido, percurso e limite (s) */
  regatta: { i: number; t: number; pts: Vec[]; len: number; lim: number } | null;
  /** clã (o GameServer mantém em dia) */
  clanId: number | null; clanTag: string | null;
}

export interface PlayerInit {
  accountId: number; name: string; color: string; model: ShipModelKey; fleet: ShipModelKey[]; weapons: WeaponKey[]; weapon: WeaponKey; missions: MissionState; pvpKills: number;
  gold: number; kills: number; deaths: number; xp: number;
  stock: Stock; upgrades: Upgrades;
  pearls?: number; skills?: SkillState; modules?: ModuleState;
  crystals?: number; gear?: GearState;
  coins?: Coins; pieces?: Pieces;
  ach?: AchState; hires?: Hires; workshop?: Workshop; rep?: Rep;
  trophies?: TrophyKey[]; crew?: CrewState; designs?: DesignState;
  clanId?: number | null; clanTag?: string | null;
  /** volta a este ponto, com o casco como estava (ausente = nasce no porto) */
  spot?: Spot | null;
}

export const USE_NAME: Record<UseKey, { one: string; plural: string }> = {
  kit: { one: 'Kit de reparo', plural: 'kits de reparo' },
  mina: { one: 'Mina', plural: 'minas' },
  foguete: { one: 'Foguete', plural: 'foguetes' },
  escudo: { one: 'Escudo', plural: 'escudos' },
  amuleto: { one: 'Amuleto de coral', plural: 'amuletos de coral' },
  fumaca: { one: 'Bomba de fumaça', plural: 'bombas de fumaça' },
  gelo: { one: 'Corrente de gelo', plural: 'correntes de gelo' },
  sino: { one: 'Sino das Marés', plural: 'sinos das marés' },
};
export const SPECIAL_AMMO_NAME: Record<Exclude<AmmoKey, 'ferro'>, string> = { corrente: 'balas de corrente', brasa: 'balas de brasa', peconha: 'balas de peçonha', sangria: 'balas sangradoras', presa: 'balas de presa',
  geada: 'balas de geada', centelha: 'balas de centelha', lastro: 'balas de lastro' };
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
  /** forte de clã que este navio representa (vários fortes usam a mesma criatura) */
  fortKey?: FortKey;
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
/** Píer do porto: losango que liga as pontas dos quatro braços (cada um com 180). O navio não entra em `solid` e contorna por `skirt`. */
export const DOCK = { solid: 222, skirt: 236 } as const;
/** distância até o centro do losango: a soma dos lados, não a reta */
export const dockDist = (p: Vec, h: Vec) => Math.abs(p.x - h.x) + Math.abs(p.y - h.y);
/** O trecho reto a→b passa por dentro do losango de raio v? */
export function crossesDock(a: Vec, b: Vec, h: Vec, v: number): boolean {
  let lo = 0, hi = 1;
  for (const sx of [1, -1]) for (const sy of [1, -1]) {
    const da = sx * (a.x - h.x) + sy * (a.y - h.y) - v, db = sx * (b.x - h.x) + sy * (b.y - h.y) - v;
    if (da >= 0 && db >= 0) return false;
    if (da > 0) lo = Math.max(lo, da / (da - db)); else if (db > 0) hi = Math.min(hi, da / (da - db));
  }
  return hi - lo > 1e-6;
}
/** até onde um navio atacado persegue quem atirou */
export const CHASE_MIN = 700;
export const STOCK_NAME: Record<StockKey, [string, string]> = {
  corrente: ['bala de corrente', 'balas de corrente'],
  brasa: ['bala de brasa', 'balas de brasa'],
  peconha: ['bala de peçonha', 'balas de peçonha'],
  sangria: ['bala sangradora', 'balas sangradoras'],
  presa: ['bala de presa', 'balas de presa'],
  geada: ['bala de geada', 'balas de geada'],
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
  kit: ['kit de reparo', 'kits de reparo'],
  mina: ['mina', 'minas'],
  foguete: ['foguete', 'foguetes'],
  escudo: ['escudo', 'escudos'],
  bilhete: ['Bilhete das Brumas', 'Bilhetes das Brumas'],
  arpao: ['arpão', 'arpões'],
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
  /** Um forte trocou de dono (null = ficou sem dono). */
  fortTaken?(key: FortKey, clanId: number | null, helpers: PlayerShip[]): void;
  /** O capitão de clã ganhou experiência (parte vai para o clã). */
  clanXp?(ship: PlayerShip, xp: number): void;
  /** Pontos de liga para o capitão (caça, PvP, fortes, Brumas, missões, baús). */
  score?(ship: PlayerShip, points: number): void;
  /** O capitão terminou a Regata das Boias (tempo em ms, comprimento do percurso). */
  regatta?(ship: PlayerShip, ms: number, len: number): void;
}

export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const inHarbor = (s: Vec) => dist(s, HARBOR) < HARBOR.r;

export type HitSource = AmmoKey | 'foguete' | 'mina' | 'arpao';
export interface PendingHit {
  t: number; shooterId: number; targetId: number;
  /** dano médio da salva (antes de acerto, crítico e redução) */
  dmg: number; ammo: AmmoKey | 'foguete' | 'arpao';
  /** atributos do atirador no momento do disparo; sem eles (foguete) o tiro sempre acerta */
  att?: CombatStats;
  /** morteiro: cai neste ponto e atinge a área (o alvo pode ter saído de lá) */
  at?: Vec; splash?: number;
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
}
/** Sem serviço de clãs: só o próprio clã conta. */
export const sameClanOnly = (a: number | null, b: number | null): ClanRelation | null => (a != null && a === b ? 'mesmo' : null);
export const newShared = (): SharedState => ({ nextId: 1, time: 0, players: new Map(), parties: new Map(), nextPartyId: 1, invites: new Map(), clanRel: sameClanOnly, goldMul: 1, clanBonus: () => ({}) });

/** Forte de clã neste mar. */
export interface Fort { key: FortKey; npc: NpcShip; owner: number | null; ownerTag: string | null; ownerColor: string | null; shieldT: number; quietT: number; tower: TowerKey | null; towerLvl: number }
