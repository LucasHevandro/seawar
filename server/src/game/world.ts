// Simulação autoritativa do mar. Não sabe nada de rede nem de banco:
// avisa o que aconteceu pelos callbacks de WorldEvents.
import type { Spot } from '../db/repo.ts';
import { isExtKey, isWeaponKey,
  AMMO, HARBOR, ISLANDS, MAX_PACKS_PER_BUY, MAX_STOCK, REPAIR, REPAIR_KIT, SHIP_MODELS, SHOP_ITEMS, TICK_RATE,
  MINE, NO_COOLDOWNS, ROCKET, SHIELD, USE_COOLDOWN, USE_KEYS, isAmmoKey, AMULET, SMOKE, BELL, RESPAWN_HP, FROST, PASSIVE, type PassiveKey,
  type ItemCooldowns, type UseKey,
  monsterBand, 
  BOSS_RESPAWN, BOSS_SHARE_MIN, MAX_ACTIVE_MISSIONS, missionDef, MONSTERS, MONSTER_KEYS, UPGRADES, WORLD, ZONES, PVP, pvpBlock, pvpReward, PARTY, partyShare, type PartyMember, MAPS, seaBlock, type MapDef, type MapKey, BONUS_RULES, BONUS_MAPS, isBonusKey, piecesNeeded, bonusName, PIECE_MAPS, GLINT, WRECK, CAULDRON, CAULDRON_ELITE, cauldronCost, rollCauldron, type CauldronPrize, type CauldronPrizeKey, MAX_PIECES, NO_PIECES, type BonusDef, type BonusMapKey, type Pieces, type RunSnap,
  COINS, MAX_COINS, NO_COINS, coinName, REGION_SHOP, isRegionOfferKey, type Coins, type CoinKey, WEAPONS, WEAPON_SWAP_DELAY, ammoFor, type AmmoDef, type WeaponKey,
  CRYSTAL, MAX_CRYSTALS, WEAPON_UP, weaponUpCost, EXTENSIONS, EXT_SLOTS, MAX_EXT, extFitted, forgeCost, FORGE, cloneGear, NO_GEAR, type GearState,
  HARPOON, isBeast, passageAt, arrivalAt, BOARD, boardChance, boardCrew, boardPower, boardDefense, ADMIRAL, splitReward,
  ACHIEVEMENTS, ACH_KEYS, achDef, cloneAch, NO_ACH, isAchKey, type AchState, type AchStat, type AchMeasure,
  HIRES, HIRE, isHireKey, hireBonus, addBonus, type Hires,
  DECK, DECKS, GEM, GEM_KEYS, PETS, PIECES, cloneWorkshop, gemId, gemName, isDeckKey, isGemKey, isPetKey, isPieceKey, newWorkshop, parseGem,
  pieceUpCost, slotUpCost, workshopBonus, type GemId, type GemKey, type Workshop,
  FORTS, FORT, FORT_PERKS, TOWERS, patchMul, REGATTA, MEDAL_ICON, regattaCourse, courseLength, regattaTimes, regattaMedal, fmtRace, seasonKey, type FortKey, type TowerKey, type ClanRelation, LEAGUE, PEARL_RACE,
  bonusOf, priceWith, skillBlock, cloneSkills, NO_SKILLS, SKILL_SHEETS, cloneModules, NO_MODULES, PRESET_NAMES, PRESET_NAME_MAX, type EquipPreset, respecCost, spentPoints, SKILLS, MODULES, MODULE_KEYS, MODULE_SLOTS, MAX_MODULES, MAX_PEARLS, PIRATE_PEARL, PIRATE_MODULE, fittedCount, bonusText,
  type Bonus, type ModuleKey, type ModuleState, type ExtKey, type SkillKey, type SkillState,
  levelForXp, playerLevel, levelCap, shipStats, upgradeMax, playerCombat, monsterCombat, WEAPON_FX, rollSalvo, hitChance, absorb, WARD, type CombatStats,
  type MissionKey, type MissionState, type MonsterDef, type MonsterKey, type ZoneKey,
  type AmmoKey, type ServerMsg, type ShipModelDef, type ShipModelKey, type ShipSnap, type Stock, type StockKey, type UpgradeKey, type Upgrades,
  TROPHIES, CAPTAINS, EXPEDITIONS, CREW, DESIGNS, DESIGN_DROP, trophyBonus, trophyUnlocked, shelvesFor, tripHours, cloneCrew,
  isTrophyKey, isCaptainKey, isExpeditionKey, isDesignKey,
  type TrophyKey, type CaptainKey, type ExpeditionKey, type CrewState, type DesignKey, type DivisionKey, type DesignState,
  FESTA, seaName, isFriendlyRel, towerFx, MERC, SEASON, SEASONS, SEASON_COINS, seasonOfCoin, type SeasonKey, RAID, ELEMENTS, FACTIONS, REP, elementMul, factionHunting, repTier, type FactionKey, type Rep,
} from '@seawar/shared';

export const DT = 1 / TICK_RATE;

interface Vec { x: number; y: number }

interface ShipBase {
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

const USE_NAME: Record<UseKey, { one: string; plural: string }> = {
  kit: { one: 'Kit de reparo', plural: 'kits de reparo' },
  mina: { one: 'Mina', plural: 'minas' },
  foguete: { one: 'Foguete', plural: 'foguetes' },
  escudo: { one: 'Escudo', plural: 'escudos' },
  amuleto: { one: 'Amuleto de coral', plural: 'amuletos de coral' },
  fumaca: { one: 'Bomba de fumaça', plural: 'bombas de fumaça' },
  gelo: { one: 'Corrente de gelo', plural: 'correntes de gelo' },
  sino: { one: 'Sino das Marés', plural: 'sinos das marés' },
};
const SPECIAL_AMMO_NAME: Record<Exclude<AmmoKey, 'ferro'>, string> = { corrente: 'balas de corrente', brasa: 'balas de brasa', peconha: 'balas de peçonha', sangria: 'balas sangradoras', presa: 'balas de presa',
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
const CALM = 20;
/** folga, a partir da praia, com que os navios contornam as ilhas */
const SKIRT = 72;
/** Píer do porto: losango que liga as pontas dos quatro braços (cada um com 180). O navio não entra em `solid` e contorna por `skirt`. */
const DOCK = { solid: 222, skirt: 236 } as const;
/** distância até o centro do losango: a soma dos lados, não a reta */
const dockDist = (p: Vec, h: Vec) => Math.abs(p.x - h.x) + Math.abs(p.y - h.y);
/** O trecho reto a→b passa por dentro do losango de raio v? */
function crossesDock(a: Vec, b: Vec, h: Vec, v: number): boolean {
  let lo = 0, hi = 1;
  for (const sx of [1, -1]) for (const sy of [1, -1]) {
    const da = sx * (a.x - h.x) + sy * (a.y - h.y) - v, db = sx * (b.x - h.x) + sy * (b.y - h.y) - v;
    if (da >= 0 && db >= 0) return false;
    if (da > 0) lo = Math.max(lo, da / (da - db)); else if (db > 0) hi = Math.min(hi, da / (da - db));
  }
  return hi - lo > 1e-6;
}
/** até onde um navio atacado persegue quem atirou */
const CHASE_MIN = 700;
const STOCK_NAME: Record<StockKey, [string, string]> = {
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

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const inHarbor = (s: Vec) => dist(s, HARBOR) < HARBOR.r;

type HitSource = AmmoKey | 'foguete' | 'mina' | 'arpao';
interface PendingHit {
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

export class World {
  readonly ships = new Map<number, Ship>();
  private pending: PendingHit[] = [];
  readonly mines: Mine[] = [];
  /** relógio da simulação, em segundos */
  get time() { return this.shared.time; }
  /** último abate recompensado de cada par atacante:vítima (contas), no relógio da simulação */
  private pvpRecent = new Map<string, number>();
  /** sorteio das salvas (os testes trocam por um valor fixo) */
  rng: () => number = Math.random;
  /** segundos até o chefão aparecer (Infinity = desligado, como nos testes) */
  bossT = Infinity;
  /** navios piratas afundados desde o último almirante (neste mar) */
  pirateSunk = 0;
  /** fortes de clã deste mar */
  readonly forts = new Map<FortKey, Fort>();
  /** baús da Corrida das Pérolas boiando neste mar */
  readonly chests: { id: number; x: number; y: number }[] = [];
  /** brilhos com peças de mapa (mares permanentes) e o tempo até repor os que foram pegos */
  readonly glints: { id: number; x: number; y: number }[] = [];
  readonly wrecks: { id: number; x: number; y: number }[] = [];
  private wreckT: number[] = [];
  private glintT: number[] = [];

  /** `populate = false` cria um mar vazio (testes). */
  constructor(private ev: WorldEvents, populate = true, readonly map: MapDef = MAPS.principal, readonly shared: SharedState = newShared()) {
    if (map.raid) this.bossT = RAID.bossEvery; // o superchefe do raide
    if (!populate || !map.persistent) return;
    for (const k of Object.keys(FORTS) as FortKey[]) if (FORTS[k].sea === map.key) this.spawnFort(k);
    for (const k of MONSTER_KEYS) {
      if ((MONSTERS[k].sea ?? 'principal') !== map.key) continue;
      for (let i = 0; i < MONSTERS[k].count; i++) {
        if (MONSTERS[k].pirate) this.spawnFleet(k); else this.spawnMonster(k);
      }
    }
    this.spawnGlints(GLINT.perSea);
    this.spawnWrecks(WRECK.perSea);
    if (map.key === 'principal') this.bossT = rand(BOSS_RESPAWN.firstMin, BOSS_RESPAWN.firstMax); // o Leviatã é do mar inicial
  }

  // ---------- criação ----------
  /** Nasce entre os píeres do porto (diagonais), nunca em cima deles. */
  harborSpawn() {
    const h = this.map.harbor;
    if (!h) { // mar sem porto: chegam em volta do ponto de entrada
      const a = rand(0, Math.PI * 2), d = rand(60, 160);
      return { x: this.map.spawn.x + Math.cos(a) * d, y: this.map.spawn.y + Math.sin(a) * d, angle: a };
    }
    const a = Math.PI / 4 + Math.floor(Math.random() * 4) * Math.PI / 2 + rand(-0.25, 0.25), d = rand(168, 190);
    return { x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d, angle: a };
  }
  /** Em cima do píer? */
  private onDock(p: Vec) { const h = this.map.harbor; return !!h && dockDist(p, h) < DOCK.solid; }
  /** Dentro do porto deste mar? */
  inPort(s: Vec) { const h = this.map.harbor; return !!h && dist(s, h) < h.r; }

  /** Faixa onde a criatura vive: no mar inicial, o anel da zona; nos outros, o mar todo longe do porto. */
  private band(def: MonsterDef) {
    if ((def.sea ?? 'principal') === 'principal') return { c: HARBOR as Vec, ...monsterBand(def.zone) };
    const h = this.map.harbor;
    return { c: (h ?? this.map.spawn) as Vec, lo: (h?.r ?? 0) + 350, hi: Math.hypot(this.map.w, this.map.h) };
  }

  /** Ponto válido para a criatura: dentro da faixa, no mapa, fora das ilhas e longe das passagens. */
  private validSpot(p: Vec, def: MonsterDef) {
    const { c, lo, hi } = this.band(def), d = dist(p, c), h = this.map.harbor;
    // navio anda pelo mar todo (só não nasce colado no porto); monstro fica na faixa da zona dele
    return (def.pirate ? !h || dist(p, h) > h.r + 250 : d >= lo && d <= hi) && p.x >= 150 && p.y >= 150 && p.x <= this.map.w - 150 && p.y <= this.map.h - 150
      && !this.map.islands.some((is) => dist(p, is) < is.r + 80)
      && !this.map.passages.some((g) => dist(p, g) < g.r + 250);
  }

  /**
   * Ponto livre na faixa da zona, espalhado: sorteia por área (não por raio, que amontoa perto do porto)
   * e, entre alguns candidatos, fica com o mais longe das outras criaturas.
   */
  freeSpot(def: MonsterDef): Vec {
    const { c, lo, hi } = this.band(def);
    const others = [...this.ships.values()].filter((o) => o.kind === 'npc' && !o.dead);
    let best: Vec | null = null, bestGap = -1;
    for (let i = 0, found = 0; i < 600 && found < 30; i++) {
      const a = rand(0, Math.PI * 2), d = Math.sqrt(rand(lo * lo, hi * hi));
      const p = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
      if (!this.validSpot(p, def)) continue;
      found++;
      const gap = others.reduce((g, o) => Math.min(g, dist(p, o)), Infinity);
      if (gap > bestGap) { best = p; bestGap = gap; }
    }
    return best ?? { x: c.x + Math.min(lo + 100, this.map.w / 2 - 200), y: c.y };
  }

  private base(): Omit<ShipBase, 'id' | 'name' | 'model' | 'hp' | 'maxHp' | 'speed'> {
    return { x: 0, y: 0, angle: 0, vx: 0, vy: 0, destX: null, destY: null, targetId: null,
             cooldown: 0, slowT: 0, burnT: 0, burnBy: null, poisonT: 0, poisonDps: 0, poisonBy: null, freezeT: 0, dead: false, respawnT: 0 };
  }

  addPlayer(p: PlayerInit): PlayerShip {
    const def = SHIP_MODELS[p.model];
    const skills: SkillState = cloneSkills(p.skills ?? NO_SKILLS);
    const modules: ModuleState = cloneModules(p.modules ?? NO_MODULES);
    const gear = cloneGear(p.gear ?? NO_GEAR);
    const bonus = bonusOf(skills, modules, p.model, gear, p.weapon, addBonus(addBonus(addBonus(this.shared.clanBonus(p.clanId ?? null), hireBonus(p.hires ?? {})), workshopBonus(p.workshop ?? newWorkshop())), trophyBonus(p.trophies ?? [])));
    const level = playerLevel(p.xp, p.missions.done), st = shipStats(def, level, p.upgrades, bonus);
    const s: PlayerShip = {
      ...this.base(), ...this.harborSpawn(), id: this.shared.nextId++, kind: 'player',
      accountId: p.accountId, name: p.name, color: p.color, model: p.model, fleet: [...p.fleet], weapons: [...p.weapons], weapon: p.weapon,
      missions: { active: { ...p.missions.active }, done: [...p.missions.done] },
      hp: st.maxHp, maxHp: st.maxHp, speed: st.speed, dmgMul: st.dmgMul, def, ward: st.maxWard, maxWard: st.maxWard,
      ammo: 'ferro', chase: false, attacking: false, repairing: false, combatT: 0,
      harpoonCd: 0, boarding: null, boardCd: 0, boardGoal: null,
      stock: { ...p.stock }, upgrades: { ...p.upgrades }, itemCd: { ...NO_COOLDOWNS }, shieldT: 0, smokeT: 0, siegeT: 0, rallyT: 0, rally: 0, passives: new Set(), partyId: null,
      gold: p.gold, kills: p.kills, deaths: p.deaths, xp: p.xp, level, pvpKills: p.pvpKills,
      pearls: p.pearls ?? 0, skills, modules, bonus, crystals: p.crystals ?? 0, gear,
      coins: { ...NO_COINS, ...p.coins }, pieces: { ...NO_PIECES, ...p.pieces }, bonusCd: null, regatta: null,
      ach: cloneAch(p.ach ?? NO_ACH), hires: { ...p.hires }, rep: { ...p.rep }, trophies: [...(p.trophies ?? [])], crew: cloneCrew(p.crew ?? {}),
      designs: { owned: [...(p.designs?.owned ?? [])], on: p.designs?.on ?? null }, ws: p.workshop ? cloneWorkshop(p.workshop) : newWorkshop(), div: null, clanId: p.clanId ?? null, clanTag: p.clanTag ?? null,
    };
    if (p.spot) this.resume(s, p.spot);
    this.ships.set(s.id, s);
    this.shared.players.set(s.id, s);
    return s;
  }

  /** Recoloca o navio onde ele parou; se o ponto virou terra ou píer, no lugar navegável mais próximo. */
  private resume(s: PlayerShip, at: Spot) {
    let p: Vec = { x: clamp(at.x, 40, this.map.w - 40), y: clamp(at.y, 40, this.map.h - 40) };
    if (this.onDock(p) || this.map.islands.some((is) => dist(p, is) < is.r + 29)) p = this.shore(p, p);
    s.x = p.x; s.y = p.y; s.angle = at.angle;
    // o casco não volta cheio: senão bastaria reconectar no meio da luta para se reparar
    s.hp = Math.max(1, Math.round(s.maxHp * at.hp)); s.ward = Math.round(s.maxWard * at.ward);
  }
  /** Onde e como o navio está, para ser salvo (null = afundado: volta pelo porto). */
  spotOf(s: PlayerShip): Spot | null {
    if (s.dead || !this.map.persistent) return null;
    return { x: Math.round(s.x), y: Math.round(s.y), angle: +s.angle.toFixed(2), hp: s.hp / s.maxHp, ward: s.maxWard ? s.ward / s.maxWard : 0 };
  }

  /** Recalcula casco, velocidade e dano após subir de nível ou comprar melhoria. O casco ganho já vem reparado. */
  private refreshStats(s: PlayerShip) {
    s.bonus = bonusOf(s.skills, s.modules, s.model, s.gear, s.weapon, this.extraBonus(s));
    const st = shipStats(s.def, s.level, s.upgrades, s.bonus);
    const extra = st.maxHp - s.maxHp;
    s.maxHp = st.maxHp; s.speed = st.speed; s.dmgMul = st.dmgMul;
    if (!s.dead) s.hp = Math.min(s.maxHp, s.hp + Math.max(0, extra));
    s.ward = Math.min(st.maxWard, s.ward + Math.max(0, st.maxWard - s.maxWard)); s.maxWard = st.maxWard;
  }

  /** O clã do capitão (ou os benefícios dele) mudou: recalcula os bônus. */
  clanChanged(s: PlayerShip) { this.refreshStats(s); }
  /** Bônus de fora do navio: benefícios do clã e oficiais contratados. */
  extraBonus(s: PlayerShip) { return addBonus(addBonus(addBonus(this.shared.clanBonus(s.clanId), hireBonus(s.hires)), workshopBonus(s.ws)), trophyBonus(s.trophies)); }

  // ---------- oficina: conveses, gemas e mascotes ----------
  private addGem(p: PlayerShip, k: GemKey, lvl: number) {
    const id = gemId(k, lvl), have = p.ws.bag[id] ?? 0;
    if (have >= GEM.maxBag) return null;
    p.ws.bag[id] = have + 1;
    return `gema ${gemName(id)}`;
  }
  private randomGem(p: PlayerShip, lvl: number) { return this.addGem(p, GEM_KEYS[Math.floor(Math.random() * GEM_KEYS.length)]!, lvl); }
  commandWorkshop(s: PlayerShip, msg: { action: string; deck?: unknown; slot?: unknown; piece?: unknown; gem?: unknown; id?: unknown; where?: unknown; pet?: unknown }) {
    if (s.dead) return;
    const w = s.ws, no = (t: string) => { this.ev.notify(s, t, 'bad'); };
    const done = (t?: string) => { this.refreshStats(s); if (t) this.ev.notify(s, t, 'good'); this.ev.progress(s); };
    // mascote sobe e desce em qualquer lugar
    if (msg.action === 'petUse') {
      if (!isPetKey(msg.pet) || !w.pets.includes(msg.pet)) return;
      w.on = msg.pet; return done(`${PETS[msg.pet].name} a bordo.`);
    }
    if (msg.action === 'petOff') { w.on = null; return done(); }
    if (!this.inPort(s)) return no('A oficina só atende no porto.');
    const slot = Math.floor(Number(msg.slot));
    switch (msg.action) {
      case 'slotUp': {
        if (!isDeckKey(msg.deck) || !(slot >= 0 && slot < DECK.slots)) return;
        const cur = w.slots[msg.deck][slot]!, c = slotUpCost(cur);
        if (!c) return no('Esse encaixe já está no nível máximo.');
        if (s.level < c.level) return no(`O encaixe nível ${cur + 1} pede capitão nível ${c.level}.`);
        if (s.gold < c.gold) return no(`Ouro insuficiente: custa ${c.gold}.`);
        if (s.crystals < c.crystals) return no(`Cristais insuficientes: custa ${c.crystals}.`);
        s.gold -= c.gold; s.crystals -= c.crystals; w.slots[msg.deck][slot] = cur + 1;
        return done(`${DECKS[msg.deck].name}: encaixe ${slot + 1} ${cur ? `no nível ${cur + 1}` : 'aberto'}.`);
      }
      case 'pieceBuy': {
        if (!isPieceKey(msg.piece)) return;
        if (w.pieces[msg.piece]) return no('Você já tem essa peça. Suba o nível dela.');
        const price = priceWith(DECK.pieceGold, s.bonus);
        if (s.gold < price) return no(`Ouro insuficiente: custa ${price}.`);
        s.gold -= price; w.pieces[msg.piece] = 1;
        return done(`Peça comprada: ${PIECES[msg.piece].name}. Encaixe no ${DECKS[PIECES[msg.piece].deck].name}.`);
      }
      case 'pieceUp': {
        if (!isPieceKey(msg.piece)) return;
        const cur = w.pieces[msg.piece] ?? 0, c = pieceUpCost(cur);
        if (!cur) return no('Compre a peça primeiro.');
        if (!c) return no('Essa peça já está no nível máximo.');
        if (s.gold < c.gold) return no(`Ouro insuficiente: custa ${c.gold}.`);
        if (s.crystals < c.crystals) return no(`Cristais insuficientes: custa ${c.crystals}.`);
        s.gold -= c.gold; s.crystals -= c.crystals; w.pieces[msg.piece] = cur + 1;
        return done(`${PIECES[msg.piece].name} subiu para o nível ${cur + 1}.`);
      }
      case 'pieceFit': case 'pieceUnfit': {
        if (!isDeckKey(msg.deck) || !(slot >= 0 && slot < DECK.slots)) return;
        const d = msg.deck;
        if (msg.action === 'pieceUnfit') { w.fit[d][slot] = null; return done(); }
        if (!isPieceKey(msg.piece) || !w.pieces[msg.piece]) return;
        if (PIECES[msg.piece].deck !== d) return no(`${PIECES[msg.piece].name} não encaixa no ${DECKS[d].name}.`);
        if (!w.slots[d][slot]) return no('Abra o encaixe primeiro.');
        const was = w.fit[d].indexOf(msg.piece);
        if (was >= 0) w.fit[d][was] = null; // mudar de encaixe no mesmo convés
        w.fit[d][slot] = msg.piece;
        return done();
      }
      case 'gemBuy': {
        if (!isGemKey(msg.gem)) return;
        if (s.pearls < GEM.pearls) return no(`Uma gema custa ${GEM.pearls} pérolas.`);
        const got = this.addGem(s, msg.gem, 1);
        if (!got) return no('Você já tem gemas demais dessa.');
        s.pearls -= GEM.pearls;
        return done(`Você comprou: ${got}.`);
      }
      case 'gemFuse': {
        const g = parseGem(msg.id);
        if (!g) return;
        const id = gemId(g.k, g.lvl);
        if (g.lvl >= GEM.maxLevel) return no('Essa gema já está no nível máximo.');
        if ((w.bag[id] ?? 0) < GEM.fuse) return no(`Fundir pede ${GEM.fuse} gemas iguais guardadas.`);
        const price = GEM.fuseGold(g.lvl);
        if (s.gold < price) return no(`Ouro insuficiente: fundir custa ${price}.`);
        const next = gemId(g.k, g.lvl + 1);
        if ((w.bag[next] ?? 0) >= GEM.maxBag) return no('Você já tem gemas demais do nível seguinte.');
        s.gold -= price;
        w.bag[id] = (w.bag[id] ?? 0) - GEM.fuse;
        if (!w.bag[id]) delete w.bag[id];
        w.bag[next] = (w.bag[next] ?? 0) + 1;
        return done(`Fundiu ${GEM.fuse} gemas: ${gemName(next)}.`);
      }
      case 'gemFit': case 'gemUnfit': {
        const arr = msg.where === 'pet' ? w.pet : msg.where === 'ship' ? w.ship : null;
        if (!arr || !(slot >= 0 && slot < arr.length)) return;
        const back = (id: GemId | null) => { if (id) w.bag[id] = (w.bag[id] ?? 0) + 1; };
        if (msg.action === 'gemUnfit') { back(arr[slot]!); arr[slot] = null; return done(); }
        const g = parseGem(msg.id);
        if (!g) return;
        const id = gemId(g.k, g.lvl);
        if (!w.bag[id]) return no('Essa gema não está guardada.');
        w.bag[id]! -= 1;
        if (!w.bag[id]) delete w.bag[id];
        back(arr[slot]!);
        arr[slot] = id;
        return done();
      }
      case 'petBuy': {
        if (!isPetKey(msg.pet)) return;
        const d = PETS[msg.pet];
        if (w.pets.includes(msg.pet)) return no(`Você já tem: ${d.name}.`);
        if (s.level < d.level) return no(`${d.name} pede capitão nível ${d.level}.`);
        if (s.pearls < d.pearls) return no(`Faltam ${d.pearls - s.pearls} pérolas.`);
        s.pearls -= d.pearls; w.pets.push(msg.pet); w.on ??= msg.pet;
        return done(`${d.name} agora é seu${w.on === msg.pet ? ' e já está a bordo' : ''}.`);
      }
    }
  }

  // ---------- conquistas ----------
  private achValue(s: PlayerShip, m: AchMeasure) { return m === 'pvp' ? s.pvpKills : m === 'nivel' ? s.level : s.ach.stats[m]; }
  /** Soma ao contador e confere as conquistas. */
  private bumpAch(s: PlayerShip, k: AchStat, n = 1) { s.ach.stats[k] += n; this.checkAch(s); }
  /** Paga as conquistas recém-cumpridas (pérolas e, às vezes, um título). */
  checkAch(s: PlayerShip) {
    let any = false;
    for (const k of ACH_KEYS) {
      if (s.ach.done.includes(k)) continue;
      const d = achDef(k);
      if (this.achValue(s, d.measure) < d.goal) continue;
      s.ach.done.push(k); any = true;
      const got = this.addPearls(s, d.pearls);
      this.ev.notify(s, `🏆 Conquista: ${d.name}! +${got}.${d.title ? ` Título liberado: «${d.title}» (Carreira › Conquistas).` : ''}`, 'good');
    }
    if (any) this.ev.progress(s);
  }
  /** Usa o título de uma conquista feita (null = nenhum). */
  commandTitle(s: PlayerShip, key: unknown) {
    if (key == null) { s.ach.title = null; this.ev.progress(s); return; }
    if (!isAchKey(key) || !s.ach.done.includes(key) || !achDef(key).title) { this.ev.notify(s, 'Esse título ainda não é seu.', 'bad'); return; }
    s.ach.title = key;
    this.ev.notify(s, `Título: «${achDef(key).title}».`, 'good');
    this.ev.progress(s);
  }

  // ---------- oficiais contratados ----------
  /** relógio real em ms (os testes trocam): contratos vencem por ele */
  now: () => number = Date.now;
  private hireCheckT = 1;
  /** Contrata (ou renova) um oficial na taverna do porto, pagando em ouro ou pérolas. */
  commandHire(s: PlayerShip, key: unknown, pay: unknown) {
    if (!isHireKey(key)) return;
    const d = HIRES[key], now = this.now(), cur = s.hires[key] ?? 0;
    if (!this.inPort(s)) { this.ev.notify(s, 'Oficiais se contratam na taverna do porto.', 'bad'); return; }
    if (s.level < d.level) { this.ev.notify(s, `O ${d.name} só embarca com capitães a partir do nível ${d.level}.`, 'bad'); return; }
    const aboard = Object.values(s.hires).filter((t) => (t ?? 0) > now).length;
    if (cur <= now && aboard >= HIRE.max) { this.ev.notify(s, `Cabem só ${HIRE.max} oficiais a bordo. Espere um contrato acabar.`, 'bad'); return; }
    if (cur - now > HIRE.hours * 3600e3) { this.ev.notify(s, `O contrato do ${d.name} já está renovado.`, 'bad'); return; }
    if (pay === 'pearls') {
      if (s.pearls < d.pearls) { this.ev.notify(s, `Faltam ${d.pearls - s.pearls} pérolas.`, 'bad'); return; }
      s.pearls -= d.pearls;
    } else {
      if (s.gold < d.gold) { this.ev.notify(s, `Faltam ${d.gold - s.gold} de ouro.`, 'bad'); return; }
      s.gold -= d.gold;
    }
    s.hires[key] = Math.max(now, cur) + HIRE.hours * 3600e3;
    this.refreshStats(s);
    this.ev.notify(s, `${d.name} a bordo${cur > now ? ' (contrato renovado)' : ''} por mais ${HIRE.hours} h.`, 'good');
    this.ev.progress(s);
  }
  // ---------- troféus, Liga de Capitães e designs ----------
  /** Design novo na coleção (null se já tinha). */
  addDesign(p: PlayerShip, k: DesignKey) {
    if (p.designs.owned.includes(k)) return null;
    p.designs.owned.push(k);
    this.ev.notify(p, `🎨 Design novo: ${DESIGNS[k].name}! Use em Navio › Oficina, aba Designs.`, 'good');
    return `o design ${DESIGNS[k].name}`;
  }
  /** Caldeirão das Marés: lances de pérolas por prêmios sorteados (no porto). */
  commandCauldron(s: PlayerShip, n: unknown) {
    const no = (t: string) => this.ev.notify(s, t, 'bad');
    const count = n === 10 ? 10 : 1, cost = cauldronCost(count);
    if (!this.inPort(s)) return no('O Caldeirão das Marés fica no porto.');
    if (s.level < CAULDRON.level) return no(`O caldeirão só aceita capitães a partir do nível ${CAULDRON.level}.`);
    if (s.pearls < cost) return no(`Faltam pérolas: o lance custa ${cost}.`);
    s.pearls -= cost;
    const prizes: CauldronPrize[] = [];
    for (let i = 0; i < count; i++) {
      const k = rollCauldron(Math.random());
      prizes.push({ k, text: this.cauldronPrize(s, k) });
    }
    this.ev.to(s, { type: 'cauldron', prizes });
    this.ev.progress(s);
  }
  private cauldronPrize(s: PlayerShip, k: CauldronPrizeKey): string {
    const r = (a: number, b: number) => Math.floor(rand(a, b + 1));
    switch (k) {
      case 'ouro': { const g = r(800, 2500) + s.level * 60; s.gold += g; return `${g} de ouro`; }
      case 'cristais': { const c = r(3, 8); s.crystals += c; return `${c} cristais`; }
      case 'kit': { const q = Math.min(r(2, 4), MAX_STOCK - s.stock.kit); s.stock.kit += q; return `${q} kits de reparo`; }
      case 'elite': {
        const a = CAULDRON_ELITE[Math.floor(Math.random() * CAULDRON_ELITE.length)]!, q = Math.min(r(20, 40), MAX_STOCK - s.stock[a]);
        s.stock[a] += q; return `${q} ${STOCK_NAME[a][1]}`;
      }
      case 'peca': {
        const open = PIECE_MAPS.filter((m) => s.level >= BONUS_MAPS[m].minLevel && s.pieces[m] < MAX_PIECES);
        if (!open.length) { s.crystals += 4; return '4 cristais (nenhum mapa bônus aberto para o seu nível)'; }
        const m = open[Math.floor(Math.random() * open.length)]!; s.pieces[m]++;
        return `1 peça ${bonusName(m, 'do')} (${s.pieces[m]}/${piecesNeeded(m)})`;
      }
      case 'gema': return this.randomGem(s, 1) ?? (s.crystals += 3, '3 cristais (a bolsa de gemas está cheia)');
      case 'gema_rara': return this.randomGem(s, 2) ?? (s.crystals += 8, '8 cristais (a bolsa de gemas está cheia)');
      case 'perolas': { s.pearls += 20; return '20 pérolas'; }
      case 'design': {
        if (s.designs.owned.includes('espuma_mares')) { s.pearls += CAULDRON.designRefund; return `${CAULDRON.designRefund} pérolas (você já tinha o design Espuma das Marés)`; }
        return this.addDesign(s, 'espuma_mares') ?? 'o design Espuma das Marés';
      }
    }
  }
  commandDesign(s: PlayerShip, key: unknown) {
    if (key === null) { s.designs.on = null; this.ev.progress(s); return; }
    if (!isDesignKey(key) || !s.designs.owned.includes(key)) return;
    s.designs.on = key;
    this.ev.notify(s, `Design em uso: ${DESIGNS[key].name}.`, 'good');
    this.ev.progress(s);
  }
  /** Põe ou tira um troféu da estante. */
  commandTrophy(s: PlayerShip, key: unknown, on: boolean) {
    if (!isTrophyKey(key)) return;
    const shelf = s.trophies, i = shelf.indexOf(key);
    if (!on) { if (i >= 0) { shelf.splice(i, 1); this.refreshStats(s); this.ev.progress(s); } return; }
    if (i >= 0) return;
    if (!trophyUnlocked(key, { stats: s.ach.stats, pvp: s.pvpKills, level: s.level })) { this.ev.notify(s, `${TROPHIES[key].name}: ainda não liberado. ${TROPHIES[key].desc}`, 'bad'); return; }
    if (shelf.length >= shelvesFor(s.level)) { this.ev.notify(s, `As estantes estão cheias (${shelvesFor(s.level)}). Tire um troféu antes.`, 'bad'); return; }
    shelf.push(key);
    this.refreshStats(s);
    this.ev.notify(s, `${TROPHIES[key].icon} ${TROPHIES[key].name} na estante.`, 'good');
    this.ev.progress(s);
  }
  /** Liga de Capitães: contratar, mandar em expedição e receber na volta (no porto). */
  commandCrew(s: PlayerShip, action: unknown, key: unknown, exp?: unknown) {
    if (!isCaptainKey(key) || s.dead) return;
    const d = CAPTAINS[key], m = s.crew[key], no = (t: string) => this.ev.notify(s, t, 'bad');
    if (!this.inPort(s)) { no('A Liga de Capitães se reúne no porto.'); return; }
    if (action === 'recruit') {
      if (m) return;
      if (s.level < d.level) { no(`${d.name} só navega com capitães a partir do nível ${d.level}.`); return; }
      if (d.gold && s.gold < d.gold) { no(`Faltam ${d.gold - s.gold} de ouro.`); return; }
      if (d.pearls && s.pearls < d.pearls) { no(`Faltam ${d.pearls - s.pearls} pérolas.`); return; }
      s.gold -= d.gold ?? 0; s.pearls -= d.pearls ?? 0;
      s.crew[key] = { lvl: 1, xp: 0 };
      this.ev.notify(s, `${d.icon} ${d.name} entrou para a sua Liga de Capitães.`, 'good');
    } else if (action === 'send') {
      if (!m || !isExpeditionKey(exp)) return;
      const e = EXPEDITIONS[exp];
      if (m.trip) { no(`${d.name} já está em viagem.`); return; }
      if (s.level < e.level) { no(`${e.name} pede capitão de nível ${e.level}.`); return; }
      if (m.lvl < e.capLevel) { no(`${e.name} pede ${d.name} no nível ${e.capLevel} (agora ${m.lvl}).`); return; }
      m.trip = { exp, end: this.now() + tripHours(key, exp) * 3600e3 };
      this.ev.notify(s, `${d.name} partiu: ${e.name}, volta em ${tripHours(key, exp)} h.`, 'good');
    } else if (action === 'collect') {
      if (!m?.trip) return;
      if (m.trip.end > this.now()) { no(`${d.name} ainda está em viagem.`); return; }
      const e = EXPEDITIONS[m.trip.exp], mul = 1 + CREW.perLevel * (m.lvl - 1);
      const r = (a: [number, number], extra = 1) => Math.floor(rand(a[0], a[1] + 1) * mul * extra);
      const gold = r(e.gold, d.perk === 'gold' ? 1.3 : 1), loot = d.perk === 'loot' ? 1.3 : 1;
      s.gold += gold;
      const parts = [`${gold} de ouro`];
      if (e.pearls) parts.push(this.addPearls(s, r(e.pearls) + (d.perk === 'pearls' ? 2 : 0)));
      if (e.crystals) parts.push(this.addCrystals(s, r(e.crystals, loot)));
      if (e.coin) parts.push(this.addCoins(s, e.coin.key, r(e.coin.n, loot)));
      for (const it of e.items ?? []) {
        const q = Math.min(r([it.min, it.max], loot), MAX_STOCK - s.stock[it.item]);
        if (q > 0) { s.stock[it.item] += q; parts.push(`${q} ${STOCK_NAME[it.item][q === 1 ? 0 : 1]}`); }
      }
      if (e.piece && Math.random() < e.piece.chance * loot && s.pieces[e.piece.map] < MAX_PIECES) { s.pieces[e.piece.map]++; parts.push(`1 peça ${bonusName(e.piece.map, 'do')}`); }
      if (e.gem && Math.random() < e.gem * loot) { const g = this.randomGem(s, 2); if (g) parts.push(g); }
      delete m.trip;
      if (m.lvl < CREW.maxLevel) {
        m.xp += e.xp;
        while (m.xp >= CREW.xpPerLevel && m.lvl < CREW.maxLevel) { m.xp -= CREW.xpPerLevel; m.lvl++; parts.push(`${d.name} subiu para o nível ${m.lvl}`); }
        if (m.lvl >= CREW.maxLevel) m.xp = 0;
      }
      this.ev.notify(s, `${d.icon} ${d.name} voltou de ${e.name}: ${parts.join(', ')}.`, 'good');
    } else return;
    this.ev.progress(s);
  }

  /** Uma vez por segundo: contratos vencidos saem do navio; conquistas de nível e PvP. */
  private tickHires() {
    if ((this.hireCheckT -= DT) > 0) return;
    this.hireCheckT = 1;
    const now = this.now();
    for (const o of this.ships.values()) {
      if (o.kind !== 'player') continue;
      let gone = false;
      for (const k of Object.keys(o.hires) as (keyof Hires)[]) {
        if ((o.hires[k] ?? 0) > now) continue;
        delete o.hires[k]; gone = true;
        this.ev.notify(o, `O contrato do ${HIRES[k].name} acabou: ele desembarcou.`);
      }
      if (gone) { this.refreshStats(o); this.ev.progress(o); }
      this.checkAch(o);
    }
  }

  /** Capitão desconectou: sai do mar e do grupo. */
  removeShip(id: number) {
    const gone = this.ships.get(id);
    if (gone?.kind === 'player') {
      if (gone.partyId != null) this.leaveParty(gone, 'saiu do mar');
      this.shared.players.delete(id);
    }
    this.detach(id);
  }

  /** Tira o navio deste mar sem desconectar (vai para outro mar): continua no grupo. */
  detach(id: number) {
    this.ships.delete(id);
    for (let i = this.mines.length - 1; i >= 0; i--) if (this.mines[i]!.owner === id) this.mines.splice(i, 1);
    for (let i = this.pending.length - 1; i >= 0; i--) if (this.pending[i]!.targetId === id && !this.pending[i]!.at) this.pending.splice(i, 1);
    for (const o of this.ships.values()) {
      if (o.targetId !== id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = o.chase = false;
    }
  }

  /** Recebe um capitão vindo de outro mar, no ponto de chegada deste. */
  attach(s: PlayerShip, at?: Vec) {
    Object.assign(s, at && !this.onDock(at) ? { x: at.x, y: at.y } : this.harborSpawn());
    s.vx = s.vy = 0; s.destX = s.destY = null; s.targetId = null;
    s.attacking = s.chase = s.repairing = false; s.regatta = null; // trocar de mar encerra a regata
    s.dead = false; s.respawnT = 0; s.slowT = s.burnT = s.poisonT = s.freezeT = 0; s.burnBy = s.poisonBy = null;
    if (s.hp <= 0) { s.hp = Math.ceil(s.maxHp * RESPAWN_HP); s.ward = s.maxWard; }
    this.ships.set(s.id, s);
    this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) });
  }

  /** Cria uma criatura na zona dela (ou em `at`, nos testes). */
  spawnMonster(type: MonsterKey, at?: Vec): NpcShip {
    const def = MONSTERS[type], p = at ?? this.freeSpot(def);
    const s: NpcShip = {
      ...this.base(), id: this.shared.nextId++, kind: 'npc', type, def, model: type, name: def.name,
      x: p.x, y: p.y, angle: rand(0, Math.PI * 2), hp: def.hp, maxHp: def.hp, speed: def.speed,
      wanderT: 0, roaming: false, calmT: 0, dmgBy: new Map(), fleet: null, temp: false, heldT: 0,
    };
    this.ships.set(s.id, s);
    return s;
  }

  // ---------- eventos ----------
  /** Criatura de evento (Kraken): nasce na zona dela e avisa todos os mares. */
  spawnEventMonster(type: MonsterKey, at?: Vec): NpcShip {
    const m = this.spawnMonster(type, at);
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `O ${m.name} subiu no ${ZONES[m.def.zone].name} ${seaName(this.map.key, 'do')}! Siga a ☠ na carta náutica.` });
    return m;
  }
  /** Criatura de evento viva (de um tipo, se dado). */
  eventMonsterAlive(type?: MonsterKey) { return [...this.ships.values()].some((o) => o.kind === 'npc' && o.def.event && (!type || o.type === type) && !o.dead); }
  /** Fim do evento: a criatura volta ao fundo. */
  removeEventMonsters(type?: MonsterKey) {
    for (const o of [...this.ships.values()]) if (o.kind === 'npc' && o.def.event && (!type || o.type === type)) this.removeShip(o.id);
  }
  /** Ponto em mar aberto: longe do porto, das ilhas e das passagens (null = não achou). */
  private openSpot(): Vec | null {
    const h = this.map.harbor;
    for (let k = 0; k < 60; k++) {
      const p = { x: rand(200, this.map.w - 200), y: rand(200, this.map.h - 200) };
      if (h && dist(p, h) < h.r + 250) continue;
      if (this.map.islands.some((is) => dist(p, is) < is.r + 80)) continue;
      if (this.map.passages.some((g) => dist(p, g) < g.r + 150)) continue;
      return p;
    }
    return null;
  }
  /** Corrida das Pérolas: espalha baús fora do porto e das ilhas. */
  spawnChests(n: number = PEARL_RACE.chestsPerSea) {
    for (let i = 0; i < n; i++) {
      const p = this.openSpot();
      if (p) this.chests.push({ id: this.shared.nextId++, ...p });
    }
  }
  /** Brilhos no mar: cada um guarda uma peça de mapa. */
  spawnGlints(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.openSpot();
      if (p) this.glints.push({ id: this.shared.nextId++, ...p });
    }
  }
  private tickGlints() {
    for (let i = this.glintT.length - 1; i >= 0; i--) {
      if ((this.glintT[i]! -= DT) > 0) continue;
      this.glintT.splice(i, 1);
      this.spawnGlints(1);
    }
  }
  /** Destroços boiando (mares permanentes). */
  spawnWrecks(n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.openSpot();
      if (p) this.wrecks.push({ id: this.shared.nextId++, ...p });
    }
  }
  private tickWrecks() {
    for (let i = this.wreckT.length - 1; i >= 0; i--) {
      if ((this.wreckT[i]! -= DT) > 0) continue;
      this.wreckT.splice(i, 1);
      this.spawnWrecks(1);
    }
  }
  private pickWreck(s: PlayerShip) {
    const i = this.wrecks.findIndex((w) => dist(w, s) < WRECK.pickup);
    if (i < 0) return;
    this.wrecks.splice(i, 1);
    if (this.map.persistent) this.wreckT.push(rand(WRECK.respawn[0], WRECK.respawn[1]));
    const g = Math.floor(rand(WRECK.gold[0], WRECK.gold[1] + 1) + WRECK.goldPerLevel * this.map.minLevel);
    s.gold += g;
    const parts = [`${g} de ouro`];
    const add = (k: StockKey, n: number) => { const q = Math.min(n, MAX_STOCK - s.stock[k]); if (q > 0) { s.stock[k] += q; parts.push(`${q} ${STOCK_NAME[k][q === 1 ? 0 : 1]}`); } };
    if (Math.random() < WRECK.kit) add('kit', 1);
    if (Math.random() < WRECK.marujo) add('marujo', Math.floor(rand(1, 4)));
    if (Math.random() < WRECK.ammo) add((['corrente', 'brasa', 'peconha'] as const)[Math.floor(Math.random() * 3)]!, Math.floor(rand(10, 26)));
    this.ev.notify(s, `📦 Destroços recolhidos: ${parts.join(', ')}.`, 'good');
    this.ev.progress(s);
  }
  private pickGlint(s: PlayerShip) {
    const i = this.glints.findIndex((g) => dist(g, s) < GLINT.pickup);
    if (i < 0) return;
    this.glints.splice(i, 1);
    if (this.map.persistent) this.glintT.push(rand(GLINT.respawn[0], GLINT.respawn[1]));
    const fort = this.holdsFortHere(s);
    this.glintReward(s, fort);
    // forte do clã neste mar: às vezes o brilho rende duas vezes
    if (fort && Math.random() < FORT_PERKS.glintExtra) { this.ev.notify(s, '🏰 O forte do seu clã guarda este mar: o brilho rendeu em dobro.', 'good'); this.glintReward(s, fort); }
    this.ev.progress(s);
  }
  private glintReward(s: PlayerShip, fort: boolean) {
    const open = PIECE_MAPS.filter((k) => s.level >= BONUS_MAPS[k].minLevel && s.pieces[k] < MAX_PIECES);
    if (!open.length) {
      const g = Math.floor(rand(GLINT.gold[0], GLINT.gold[1] + 1) * (fort ? 1 + FORT_PERKS.glintGold : 1));
      s.gold += g;
      const next = Math.min(...PIECE_MAPS.map((k) => BONUS_MAPS[k].minLevel));
      this.ev.notify(s, `O brilho era só um punhado de moedas: ${g} de ouro. Peças de mapa aparecem a partir do nível ${next}.`, 'good');
    } else {
      const k = open[Math.floor(Math.random() * open.length)]!, need = piecesNeeded(k);
      s.pieces[k]++;
      this.ev.notify(s, `Peça de mapa: ${BONUS_MAPS[k].name} (${s.pieces[k]}/${need}).${s.pieces[k] === need ? ' Mapa completo! Abra pela barra (Mapa bônus) quando estiver no porto.' : ''}`, 'good');
    }
  }
  clearChests() { this.chests.length = 0; }
  private pickChest(s: PlayerShip) {
    const i = this.chests.findIndex((c) => dist(c, s) < PEARL_RACE.pickup);
    if (i < 0) return;
    const c = this.chests.splice(i, 1)[0]!;
    const got = this.addPearls(s, Math.floor(rand(PEARL_RACE.pearls[0], PEARL_RACE.pearls[1] + 1)));
    this.ev.notify(s, `Baú das pérolas: ${got} e ${this.addCoins(s, 'ficha', FESTA.chest)}!`, 'good');
    this.ev.score?.(s, LEAGUE.chest);
    this.ev.progress(s);
  }

  /** Põe o forte no lugar dele (sem dono). */
  spawnFort(key: FortKey): Fort {
    const def = FORTS[key], npc = this.spawnMonster(def.monster, def.at);
    npc.angle = Math.PI / 2; npc.wanderT = Infinity; npc.fortKey = key; npc.name = def.name;
    const f: Fort = { key, npc, owner: null, ownerTag: null, ownerColor: null, shieldT: 0, quietT: 0, tower: null, towerLvl: 1 };
    this.forts.set(key, f);
    return f;
  }
  /** Muda o dono (ao ligar o servidor, ou quando o clã some). shieldT: segundos de trégua. */
  setFortOwner(key: FortKey, clan: { id: number; tag: string; color: string } | null, shieldT = 0, tower: TowerKey | null = null, lvl = 1) {
    const f = this.forts.get(key);
    if (!f) return;
    f.owner = clan?.id ?? null; f.ownerTag = clan?.tag ?? null; f.ownerColor = clan?.color ?? null;
    f.shieldT = Math.max(0, shieldT);
    this.setFortTower(key, clan ? tower : null, lvl);
  }
  /** Torre do forte: muda o casco na hora (mantendo a fração de vida). */
  setFortTower(key: FortKey, tower: TowerKey | null, lvl = 1) {
    const f = this.forts.get(key);
    if (!f) return;
    f.tower = tower; f.towerLvl = tower ? lvl : 1;
    const n = f.npc, frac = n.maxHp > 0 ? n.hp / n.maxHp : 1;
    n.maxHp = Math.round(n.def.hp * (1 + towerFx(tower, f.towerLvl).hp));
    n.hp = Math.max(1, Math.round(n.maxHp * frac));
  }
  /** O clã do capitão é dono de algum forte neste mar? (benefícios de brilho e munição) */
  holdsFortHere(s: PlayerShip) { return s.clanId != null && [...this.forts.values()].some((f) => f.owner === s.clanId); }
  private fortOf(s: Ship): Fort | undefined {
    return s.kind === 'npc' && s.fortKey ? this.forts.get(s.fortKey) : undefined;
  }
  /** null se o capitão pode atacar o forte; senão, o motivo. */
  fortWhy(att: PlayerShip, f: Fort): string | null {
    const name = FORTS[f.key].name;
    if (att.clanId == null) return 'Só capitães de clã atacam fortes.';
    if (att.level < PVP.minLevel) return `Fortes só a partir do nível ${PVP.minLevel}.`;
    const rel = f.owner != null ? this.shared.clanRel(att.clanId, f.owner) : null;
    if (rel === 'mesmo') return `O ${name} é do seu clã.`;
    if (rel === 'alianca') return `O ${name} é de um clã aliado.`;
    if (rel === 'pacto') return `O ${name} é de um clã com quem vocês têm pacto de não agressão.`;
    if (f.shieldT > 0) return `O ${name} está em trégua por mais ${Math.ceil(f.shieldT / 60)} min.`;
    return null;
  }
  /** O forte atira em quem o atacou e, se tiver dono, nos clãs em guerra com ele. */
  private fortThink(s: NpcShip, f: Fort) {
    if (f.shieldT > 0) f.shieldT = Math.max(0, f.shieldT - DT);
    f.quietT += DT;
    const tw = towerFx(f.tower, f.towerLvl);
    if (f.quietT > FORT.regenDelay && s.hp < s.maxHp) {
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * FORT.regen * (1 + tw.regen) * DT);
      if (s.hp >= s.maxHp) s.dmgBy.clear();
    }
    s.destX = s.destY = null;
    const range = s.def.range * (1 + tw.range);
    const hostile = (o: Ship | undefined): o is PlayerShip => {
      if (!o || o.kind !== 'player' || o.dead || this.inPort(o) || dist(s, o) > range) return false;
      const rel = f.owner != null ? this.shared.clanRel(o.clanId, f.owner) : null;
      if (isFriendlyRel(rel)) return false;
      return s.dmgBy.has(o.id) || rel === 'guerra';
    };
    let t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!hostile(t)) {
      t = undefined; let best = Infinity;
      for (const o of this.ships.values()) if (hostile(o) && dist(s, o) < best) { best = dist(s, o); t = o; }
    }
    s.targetId = t?.id ?? null;
    if (t && s.cooldown <= 0) { this.fire(s, t, s.def.burns ? 'brasa' : 'ferro', s.def.dmg * (1 + tw.dmg)); s.cooldown = s.def.cooldown; }
  }
  /** Casco do forte chegou a zero: passa para o clã que mais bateu (sem contar o dono e aliados). */
  private captureFort(s: NpcShip, f: Fort) {
    const byClan = new Map<number, number>(), helpers = new Map<number, PlayerShip[]>();
    for (const [id, d] of s.dmgBy) {
      const p = this.shared.players.get(id);
      if (!p || p.clanId == null) continue;
      const rel = f.owner != null ? this.shared.clanRel(p.clanId, f.owner) : null;
      if (isFriendlyRel(rel)) continue;
      byClan.set(p.clanId, (byClan.get(p.clanId) ?? 0) + d);
      helpers.set(p.clanId, [...(helpers.get(p.clanId) ?? []), p]);
    }
    let winner: number | null = null, best = 0;
    for (const [c, d] of byClan) if (d > best) { best = d; winner = c; }
    s.hp = s.maxHp; s.dmgBy.clear(); s.targetId = null; s.burnT = s.slowT = s.poisonT = s.freezeT = 0; s.cooldown = 3;
    for (const o of this.ships.values()) {
      if (o.targetId !== s.id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = o.chase = false;
    }
    this.ev.near(s, { type: 'blast', x: s.x, y: s.y, r: 200 });
    if (winner == null) return; // ninguém de clã derrubou: o forte só se reergue
    const team = helpers.get(winner)!;
    const first = team[0]!;
    this.setFortOwner(f.key, { id: winner, tag: first.clanTag ?? '?', color: first.color }, FORT.shield);
    f.quietT = 0;
    for (const p of team) {
      if (this.ships.get(p.id) !== p) continue;
      this.ev.notify(p, `Seu clã tomou o ${FORTS[f.key].name}! +${FORT.captureXp} XP.`, 'good');
      this.gainXp(p, FORT.captureXp);
      this.ev.score?.(p, LEAGUE.fort);
      this.bumpAch(p, 'fortes');
      this.ev.progress(p);
    }
    this.ev.fortTaken?.(f.key, winner, team);
  }

  /** Navios piratas de um tipo: cada um nasce longe dos outros e segue a própria rota (em `at`, nos testes, nascem perto). */
  spawnFleet(type: MonsterKey, at?: Vec, size?: number): NpcShip[] {
    const def = MONSTERS[type], [lo, hi] = def.pirate?.fleet ?? [1, 1];
    const n = size ?? Math.floor(rand(lo, hi + 1)), out: NpcShip[] = [];
    for (let i = 0; i < n; i++) {
      const m = this.spawnMonster(type, at ? (i === 0 ? at : this.nearSpot(at, def, 110)) : this.freeSpot(def));
      if (def.admiral) m.fleet = m.id; // a escolta entra nesta frota
      out.push(m);
    }
    return out;
  }
  /** Ponto válido perto de `c` (para companheiros de frota); sem nenhum, o próprio centro. */
  private nearSpot(c: Vec, def: MonsterDef, r: number): Vec {
    for (let i = 0; i < 12; i++) {
      const a = rand(0, Math.PI * 2), d = rand(r * 0.6, r * 1.4), p = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
      if (this.validSpot(p, def)) return p;
    }
    return { x: c.x + rand(-40, 40), y: c.y + rand(-40, 40) };
  }

  private admiralAlive() {
    for (const s of this.ships.values()) if (s.kind === 'npc' && s.def.admiral && !s.dead) return true;
    return false;
  }
  /** A cota de piratas afundados chegou: o almirante do mar vem com escolta. */
  spawnAdmiral(): NpcShip | null {
    const key = MONSTER_KEYS.find((k) => MONSTERS[k].admiral && (MONSTERS[k].sea ?? 'principal') === this.map.key);
    if (!key) return null;
    const def = MONSTERS[key], [boss] = this.spawnFleet(key, undefined, 1);
    for (let i = 0; i < ADMIRAL.escort; i++) {
      const e = this.spawnMonster(def.admiral!.escort, this.nearSpot(boss!, MONSTERS[def.admiral!.escort], 130));
      e.fleet = boss!.fleet; e.temp = true;
    }
    this.pirateSunk = 0;
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `O ${def.name} chegou ${seaName(this.map.key, 'ao')} com sua escolta! Os piratas querem vingança.` });
    return boss!;
  }

  private bossAlive() {
    for (const s of this.ships.values()) if (s.kind === 'npc' && s.def.boss) return true;
    return false;
  }

  private spawnBoss() {
    const boss = this.spawnMonster(this.map.raid ? 'rei_motim' : 'leviata');
    const where = this.map.key === 'principal' ? `no ${ZONES[boss.def.zone].name}` : seaName(this.map.key, 'no');
    this.ev.broadcast({ type: 'announce', kind: 'boss', text: `O ${boss.name} emergiu ${where}! Siga a ☠ na carta náutica e junte a frota.` });
  }

  // ---------- comandos dos jogadores ----------
  commandMove(s: PlayerShip, x: number, y: number) {
    if (s.dead || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const p = this.shore({ x: clamp(x, 0, this.map.w), y: clamp(y, 0, this.map.h) }, s);
    s.destX = p.x; s.destY = p.y;
    s.chase = false;
    if (s.boarding) { s.boarding = null; this.ev.notify(s, 'Abordagem cancelada: você soltou os ganchos.', 'bad'); }
    s.boardGoal = null;
    this.stopRepair(s);
  }
  /** Para o navio onde está, sem deslizar, e desiste de perseguir ou abordar. */
  commandStop(s: PlayerShip) {
    s.destX = s.destY = null; s.vx = s.vy = 0;
    s.chase = false; s.boardGoal = null;
  }
  /** Escolher um alvo só marca: os disparos começam com commandAttack. Trocar de alvo cessa o fogo. */
  commandTarget(s: PlayerShip, id: number | null) {
    if (s.dead) return;
    const t = id == null ? undefined : this.ships.get(id), next = t && t.id !== s.id && !t.dead ? t.id : null;
    if (next === s.targetId) return; // clicar de novo no mesmo alvo não interrompe o ataque
    if (s.chase) s.destX = s.destY = null; // ia atrás do alvo antigo
    s.targetId = next;
    s.chase = s.attacking = false;
  }
  commandAttack(s: PlayerShip, on: boolean) {
    if (s.dead) return;
    if (!on) { s.attacking = false; s.chase = false; return; }
    if (s.targetId == null) { this.ev.notify(s, 'Escolha um alvo antes de atacar.', 'bad'); return; }
    const t = this.ships.get(s.targetId);
    const fort = t ? this.fortOf(t) : undefined;
    const why = t?.kind === 'player' ? this.pvpWhy(s, t) : fort ? this.fortWhy(s, fort) : null;
    if (why) { this.ev.notify(s, why, 'bad'); return; }
    s.attacking = s.chase = true;
    this.stopRepair(s);
  }
  /** Lança os ganchos no navio pirata alvo (pouco casco e colado nele). A luta no convés dura BOARD.time. */
  commandBoard(s: PlayerShip) {
    if (s.dead || s.boarding) return;
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    const no = (why: string) => { this.ev.notify(s, why, 'bad'); };
    if (!t || t.dead || t.kind !== 'npc' || !t.def.pirate) return no('Escolha um navio pirata para abordar.');
    if (t.def.admiral) return no('Almirantes não se rendem: afunde a nau capitânia a canhão.');
    if (this.inPort(s)) return no('Não há abordagem dentro do porto.');
    if (s.boardCd > 0) return no(`Sua tripulação ainda se recupera: ${Math.ceil(s.boardCd)}s.`);
    if (t.hp > t.maxHp * BOARD.hpFrac) return no(`O ${t.name} ainda está forte: baixe o casco dele para menos de ${Math.round(BOARD.hpFrac * 100)}%.`);
    const d = dist(s, t);
    if (d > BOARD.approach) return no('Longe demais para abordar: chegue mais perto do navio.');
    if (d > BOARD.range) { // encosta sozinho e lança os ganchos ao chegar
      if (s.boardGoal !== t.id) this.ev.notify(s, `Encostando no ${t.name} para a abordagem...`);
      s.boardGoal = t.id; s.attacking = s.chase = false;
      return;
    }
    s.boardGoal = null;
    s.boarding = { id: t.id, t: BOARD.time };
    s.attacking = s.chase = false; s.destX = s.destY = null;
    s.combatT = REPAIR.combatLock;
    this.stopRepair(s);
    this.ev.notify(s, `Ganchos lançados! Luta no convés do ${t.name} (${Math.round(this.boardOdds(s, t) * 100)}% de chance)...`);
  }

  /** Chance de tomar o navio: diferença de nível + habilidade Abordador. */
  private boardOdds(s: PlayerShip, t: NpcShip) { return boardChance(this.boardPowerOf(s), boardDefense(t.def.level), s.bonus.board); }
  /** Valor de abordagem agora: nível + marujos que cabem no navio + sabres. */
  boardPowerOf(s: PlayerShip) { const c = boardCrew(s.stock.marujo, s.stock.sabre, s.def.crew); return boardPower(s.level, c.crew, c.sabres); }
  /** Marujos (e sabres junto) que caem na luta. */
  private boardLoss(s: PlayerShip, frac: number) {
    const c = boardCrew(s.stock.marujo, s.stock.sabre, s.def.crew);
    const men = Math.ceil(c.crew * frac), blades = Math.ceil(c.sabres * frac);
    s.stock.marujo -= men; s.stock.sabre -= blades;
    this.ev.progress(s);
    return men ? ` Caíram ${men} marujo${men === 1 ? '' : 's'}${blades ? ` e ${blades} sabre${blades === 1 ? '' : 's'}` : ''}.` : '';
  }

  /** Abordagem em andamento: segura os dois navios; no fim, toma o navio ou a tripulação é repelida. */
  private tickBoarding(s: PlayerShip) {
    const b = s.boarding!, t = this.ships.get(b.id);
    if (!t || t.dead || t.kind !== 'npc' || dist(s, t) > BOARD.range * 1.4) {
      s.boarding = null; s.boardCd = 5;
      this.ev.notify(s, 'A abordagem falhou: o navio escapou dos ganchos.', 'bad');
      return;
    }
    s.destX = s.destY = null; s.combatT = REPAIR.combatLock;
    t.heldT = 0.3;
    b.t -= DT;
    if (b.t > 0) return;
    s.boarding = null; s.boardCd = BOARD.cooldown;
    if (this.rng() < this.boardOdds(s, t)) {
      this.ev.notify(s, `Você tomou o ${t.name}! O porão dele é seu.${this.boardLoss(s, BOARD.winLoss)}`, 'good');
      this.sink(t, s.id, true);
    } else {
      const lost = Math.round(s.maxHp * BOARD.failDmg);
      s.hp = Math.max(1, s.hp - lost);
      this.ev.near(s, { type: 'hit', id: s.id, dmg: lost, ammo: 'ferro' });
      this.ev.notify(s, `Sua tripulação foi repelida do ${t.name} (-${lost} de casco).${this.boardLoss(s, BOARD.failLoss)}`, 'bad');
    }
  }

  commandAmmo(s: PlayerShip, ammo: AmmoKey) {
    if (s.dead) return;
    if (ammo !== 'ferro' && s.stock[ammo] <= 0) {
      this.ev.notify(s, `Sem ${SPECIAL_AMMO_NAME[ammo]}. Compre na loja do porto.`, 'bad');
      return;
    }
    s.ammo = ammo;
  }

  // ---------- loja (só dentro do porto) ----------
  commandBuy(s: PlayerShip, key: StockKey, packs: number) {
    const item = SHOP_ITEMS.find((i) => i.key === key);
    if (!item || s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'A loja só atende dentro do porto.', 'bad'); return; }
    const n = Math.floor(packs);
    if (!(n >= 1 && n <= MAX_PACKS_PER_BUY)) return;
    const qty = Math.min(item.pack * n, MAX_STOCK - s.stock[key]);
    if (qty <= 0) { this.ev.notify(s, 'O porão está cheio desse item.', 'bad'); return; }
    if (item.pearls) { // munição de elite: em pérolas, por pacote inteiro
      const packs = Math.ceil(qty / item.pack), price = item.price * packs;
      if (s.pearls < price) { this.ev.notify(s, `Pérolas insuficientes: custa ${price}.`, 'bad'); return; }
      s.pearls -= price;
      s.stock[key] += qty;
      this.ev.notify(s, `Comprou ${qty}× ${item.name} por ${price} pérola${price === 1 ? '' : 's'}.`, 'good');
      this.ev.progress(s);
      return;
    }
    const price = priceWith(Math.ceil(item.price * qty / item.pack), s.bonus);
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: custa ${price}.`, 'bad'); return; }
    s.gold -= price;
    s.stock[key] += qty;
    this.ev.notify(s, `Comprou ${qty}× ${item.name} por ${price} de ouro.`, 'good');
    this.ev.progress(s);
  }

  commandUpgrade(s: PlayerShip, key: UpgradeKey) {
    const def = UPGRADES[key];
    if (!def || s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'Melhorias só são feitas no porto.', 'bad'); return; }
    const lvl = s.upgrades[key];
    if (lvl >= upgradeMax(key)) { this.ev.notify(s, `${def.name} já está no máximo.`); return; }
    const price = priceWith(def.costs[lvl]!, s.bonus);
    if (s.gold < price) { this.ev.notify(s, `Ouro insuficiente: custa ${price}.`, 'bad'); return; }
    s.gold -= price;
    s.upgrades[key] = lvl + 1;
    this.refreshStats(s);
    this.ev.notify(s, `${def.name}: nível ${lvl + 1}.`, 'good');
    this.ev.progress(s);
  }

  // ---------- habilidades ----------
  commandSkill(s: PlayerShip, action: 'learn' | 'reset' | 'sheet', key?: SkillKey, sheet?: number) {
    if (s.dead) return;
    if (action === 'sheet') {
      const i = Math.floor(Number(sheet)), cur = s.skills.sheet ?? 0;
      if (!(i >= 0 && i < SKILL_SHEETS.length) || i === cur) return;
      if (!this.inPort(s)) { this.ev.notify(s, 'Trocar de folha de habilidades só no porto.', 'bad'); return; }
      const sheets = SKILL_SHEETS.map((_, j) => (j === cur ? { ...s.skills.ranks } : s.skills.sheets?.[j] ?? null));
      const ranks = sheets[i] ?? {};
      sheets[i] = null;
      s.skills = { ranks, respecs: s.skills.respecs, ...(i ? { sheet: i } : {}), sheets };
      this.refreshStats(s);
      this.ev.notify(s, `${SKILL_SHEETS[i]} em uso.${spentPoints(ranks) ? '' : ' Ela está vazia: distribua os pontos na árvore.'}`, 'good');
      this.ev.progress(s);
      return;
    }
    if (action === 'learn') {
      if (!key || !SKILLS[key]) return;
      const why = skillBlock(s.skills, s.level, key, s.gear.forged);
      if (why) { this.ev.notify(s, why, 'bad'); return; }
      const d = SKILLS[key], r = (s.skills.ranks[key] ?? 0) + 1;
      s.skills.ranks[key] = r;
      this.refreshStats(s);
      this.ev.notify(s, `${d.name} ${r}/${d.max}: ${bonusText(d.stat, d.per * r)}.`, 'good');
      this.ev.progress(s);
      return;
    }
    if (!this.inPort(s)) { this.ev.notify(s, 'Redistribuir habilidades só no porto.', 'bad'); return; }
    if (spentPoints(s.skills.ranks) === 0) { this.ev.notify(s, 'Nenhum ponto gasto para redistribuir.'); return; }
    const cost = respecCost(s.skills.respecs);
    if (s.pearls < cost) { this.ev.notify(s, `Redistribuir custa ${cost} pérolas.`, 'bad'); return; }
    s.pearls -= cost;
    s.skills = { ...s.skills, ranks: {}, respecs: s.skills.respecs + 1 }; // só a folha em uso; as outras ficam como estão
    this.refreshStats(s);
    this.ev.notify(s, cost ? `Pontos devolvidos por ${cost} pérolas.` : 'Pontos devolvidos (a primeira vez é grátis).', 'good');
    this.ev.progress(s);
  }

  // ---------- módulos ----------
  commandModule(s: PlayerShip, action: 'buy' | 'fit' | 'unfit', key?: ModuleKey, slot?: number) {
    if (s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, action === 'buy' ? 'O joalheiro só atende no porto.' : 'Módulos só se encaixam no porto.', 'bad'); return; }
    const m = s.modules;
    if (action === 'buy') {
      const d = key ? MODULES[key] : undefined;
      if (!d || !key) return;
      if ((m.owned[key] ?? 0) >= MAX_MODULES) { this.ev.notify(s, 'Você já tem módulos demais desse tipo.', 'bad'); return; }
      if (s.pearls < d.pearls) { this.ev.notify(s, `${d.name} custa ${d.pearls} pérolas.`, 'bad'); return; }
      s.pearls -= d.pearls;
      m.owned[key] = (m.owned[key] ?? 0) + 1;
      this.ev.notify(s, `Você comprou: ${d.name}. Encaixe em Navio › Equipamento.`, 'good');
      this.ev.progress(s);
      return;
    }
    const n = MODULE_SLOTS[s.model], i = Math.floor(Number(slot));
    if (!(i >= 0 && i < n)) return;
    const slots = m.fit[s.model] ?? Array.from({ length: n }, () => null);
    if (action === 'unfit') {
      if (!slots[i]) return;
      slots[i] = null;
    } else {
      if (!key || !MODULES[key]) return;
      const free = (m.owned[key] ?? 0) - fittedCount(m, key) + (slots[i] === key ? 1 : 0);
      if (free <= 0) { this.ev.notify(s, `Nenhum ${MODULES[key].name} livre: tire de outro navio ou consiga mais um.`, 'bad'); return; }
      slots[i] = key;
    }
    m.fit[s.model] = slots;
    this.refreshStats(s);
    this.ev.progress(s);
  }

  // ---------- Regata das Boias ----------
  /** Larga (no porto do Mar do Farol) ou desiste da regata. */
  commandRegatta(s: PlayerShip, action: 'start' | 'stop') {
    if (action === 'stop') {
      if (!s.regatta) return;
      s.regatta = null;
      this.ev.notify(s, 'Você desistiu da regata.');
      return;
    }
    if (s.dead) return;
    if (s.regatta) { this.ev.notify(s, 'Você já está na regata: siga as boias.', 'bad'); return; }
    if (this.map.key !== 'principal' || !this.map.harbor) { this.ev.notify(s, 'A Regata das Boias larga do porto do Mar do Farol.', 'bad'); return; }
    if (!this.inPort(s)) { this.ev.notify(s, 'A largada é no porto: volte ao farol para correr.', 'bad'); return; }
    if (s.bonusCd) { this.ev.notify(s, 'Termine a viagem para o mapa bônus antes.', 'bad'); return; }
    const pts = regattaCourse(seasonKey(Date.now()), { w: this.map.w, h: this.map.h, islands: this.map.islands, harbor: this.map.harbor });
    const len = courseLength(pts, this.map.harbor), times = regattaTimes(len);
    s.regatta = { i: 0, t: 0, pts, len, lim: times.limit };
    this.ev.notify(s, `🚩 Largada! Passe pelas ${pts.length - 1} boias na ordem e volte ao farol. Ouro em ${fmtRace(times.ouro * 1000)}, prata em ${fmtRace(times.prata * 1000)}, bronze em ${fmtRace(times.bronze * 1000)}.`, 'good');
  }
  private tickRegatta(s: PlayerShip) {
    const r = s.regatta!;
    if (s.dead) { s.regatta = null; this.ev.notify(s, 'Seu navio afundou: a regata acabou.', 'bad'); return; }
    r.t += DT;
    if (r.t > r.lim) { s.regatta = null; this.ev.notify(s, 'O tempo da regata acabou. Tente de novo pelo porto.', 'bad'); return; }
    const b = r.pts[r.i]!;
    // a chegada é entrar no porto: o farol fica em cima do píer
    if (r.i === r.pts.length - 1 ? !this.inPort(s) : dist(s, b) > REGATTA.radius) return;
    r.i++;
    if (r.i < r.pts.length) {
      this.ev.notify(s, r.i === r.pts.length - 1 ? `🚩 Boia ${r.i}/${r.pts.length - 1}! Agora volte ao farol.` : `🚩 Boia ${r.i}/${r.pts.length - 1} · ${fmtRace(r.t * 1000)}`);
      return;
    }
    // chegada
    s.regatta = null;
    const ms = Math.round(r.t * 1000), medal = regattaMedal(r.t, r.len);
    const gold = Math.round((REGATTA.gold + REGATTA.goldPerLevel * s.level) * (medal === 'ouro' ? 2 : medal === 'prata' ? 1.5 : medal === 'bronze' ? 1.2 : 1));
    s.gold += gold;
    this.ev.notify(s, `🏁 Chegada em ${fmtRace(ms)}${medal ? ` ${MEDAL_ICON[medal]} medalha de ${medal}` : ''}! ${gold} de ouro.`, 'good');
    this.ev.regatta?.(s, ms, r.len);
    this.ev.progress(s);
  }

  // ---------- predefinições de equipamento ----------
  /** Guarda o que está encaixado no navio em uso (extensões e módulos), ou encaixa uma predefinição guardada. */
  commandPreset(s: PlayerShip, action: 'save' | 'load', slot: number, name?: string) {
    if (s.dead) return;
    const i = Math.floor(Number(slot));
    if (!(i >= 0 && i < PRESET_NAMES.length)) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'Predefinições de equipamento só se trocam no porto.', 'bad'); return; }
    const m = s.modules, g = s.gear;
    const pre = PRESET_NAMES.map((_, j) => m.pre?.[j] ?? null);
    if (action === 'save') {
      const n = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX) || pre[i]?.n || PRESET_NAMES[i]!;
      const p: EquipPreset = { n, ext: [...(g.ext.fit[s.model] ?? [])], mod: [...(m.fit[s.model] ?? [])] };
      if (!p.ext.some(Boolean) && !p.mod.some(Boolean)) { this.ev.notify(s, 'Nada encaixado neste navio para guardar.', 'bad'); return; }
      pre[i] = p; m.pre = pre;
      this.ev.notify(s, `Predefinição "${n}" guardada.`, 'good');
      this.ev.progress(s);
      return;
    }
    const p = pre[i];
    if (!p) { this.ev.notify(s, 'Predefinição vazia: encaixe as peças e guarde primeiro.', 'bad'); return; }
    // tira tudo deste navio e encaixa na ordem guardada, com o que estiver livre
    const en = EXT_SLOTS[s.model], mn = MODULE_SLOTS[s.model];
    g.ext.fit[s.model] = Array.from({ length: en }, () => null);
    m.fit[s.model] = Array.from({ length: mn }, () => null);
    const miss: string[] = [];
    p.ext.forEach((k, j) => {
      if (!k) return;
      if (j >= en) { miss.push(EXTENSIONS[k].name); return; }
      if ((g.ext.owned[k] ?? 0) - extFitted(g, k) > 0) g.ext.fit[s.model]![j] = k; else miss.push(EXTENSIONS[k].name);
    });
    p.mod.forEach((k, j) => {
      if (!k) return;
      if (j >= mn) { miss.push(MODULES[k].name); return; }
      if ((m.owned[k] ?? 0) - fittedCount(m, k) > 0) m.fit[s.model]![j] = k; else miss.push(MODULES[k].name);
    });
    this.refreshStats(s);
    this.ev.notify(s, miss.length ? `Predefinição "${p.n}" encaixada, mas faltou: ${miss.join(', ')} (em outro navio ou sem encaixe).` : `Predefinição "${p.n}" encaixada.`, miss.length ? undefined : 'good');
    this.ev.progress(s);
  }

  // ---------- equipamento ----------
  commandGear(s: PlayerShip, msg: { action: string; key?: unknown; slot?: unknown }) {
    if (s.dead) return;
    const no = (t: string) => { this.ev.notify(s, t, 'bad'); };
    const g = s.gear;
    if (msg.action === 'forge') {
      const cost = forgeCost(g.forged);
      if (cost == null) return no(`A forja já deu todos os ${FORGE.max} pontos extras.`);
      if (s.crystals < cost) return no(`Forjar um ponto custa ${cost} cristais.`);
      s.crystals -= cost; g.forged++;
      this.ev.notify(s, `Ponto de habilidade forjado (${g.forged}/${FORGE.max}). Gaste em Navio › Habilidades.`, 'good');
      this.ev.progress(s);
      return;
    }
    if (!this.inPort(s)) return no('Armeiro e estaleiro só atendem no porto.');
    if (msg.action === 'weaponUp') {
      const k = msg.key;
      if (!isWeaponKey(k)) return;
      const w = WEAPONS[k];
      if (!s.weapons.includes(k)) return no(`Você ainda não tem: ${w.name}.`);
      const cur = g.wl[k] ?? 0, c = weaponUpCost(k, cur);
      if (!c) return no(`${w.name} já está no nível máximo (${WEAPON_UP.max}).`);
      if (s.level < c.level) return no(`${w.name} nível ${cur + 1} pede capitão nível ${c.level}.`);
      if (s.gold < c.gold) return no(`Ouro insuficiente: custa ${c.gold}.`);
      if (s.crystals < c.crystals) return no(`Cristais insuficientes: custa ${c.crystals}.`);
      s.gold -= c.gold; s.crystals -= c.crystals;
      g.wl[k] = cur + 1;
      this.refreshStats(s);
      this.ev.notify(s, `${w.name} subiu para o nível ${cur + 1}.`, 'good');
      this.ev.progress(s);
      return;
    }
    if (msg.action === 'extBuy') {
      const k = msg.key;
      if (!isExtKey(k)) return;
      const d = EXTENSIONS[k];
      if ((g.ext.owned[k] ?? 0) >= MAX_EXT) return no('Você já tem peças demais desse tipo.');
      if (s.level < d.level) return no(`${d.name} pede capitão nível ${d.level}.`);
      const price = priceWith(d.gold, s.bonus);
      if (s.gold < price) return no(`Ouro insuficiente: custa ${price}.`);
      if (s.crystals < d.crystals) return no(`Cristais insuficientes: custa ${d.crystals}.`);
      s.gold -= price; s.crystals -= d.crystals;
      g.ext.owned[k] = (g.ext.owned[k] ?? 0) + 1;
      this.ev.notify(s, `Você comprou: ${d.name}. Encaixe em Navio › Equipamento.`, 'good');
      this.ev.progress(s);
      return;
    }
    const n = EXT_SLOTS[s.model], i = Math.floor(Number(msg.slot));
    if (!(i >= 0 && i < n)) return;
    const slots = g.ext.fit[s.model] ?? Array.from({ length: n }, () => null);
    if (msg.action === 'extUnfit') {
      if (!slots[i]) return;
      slots[i] = null;
    } else if (msg.action === 'extFit') {
      const k = msg.key;
      if (!isExtKey(k)) return;
      const free = (g.ext.owned[k] ?? 0) - extFitted(g, k) + (slots[i] === k ? 1 : 0);
      if (free <= 0) return no(`Nenhuma ${EXTENSIONS[k].name} livre: tire de outro navio ou compre outra.`);
      slots[i] = k;
    } else return;
    g.ext.fit[s.model] = slots;
    this.refreshStats(s);
    this.ev.progress(s);
  }
  private addCrystals(p: PlayerShip, n: number) {
    const add = Math.min(n, MAX_CRYSTALS - p.crystals);
    p.crystals += add;
    return `${add} ${add === 1 ? 'cristal' : 'cristais'}`;
  }

  private addCoins(p: PlayerShip, k: CoinKey, n: number) {
    const add = Math.min(n, MAX_COINS - p.coins[k]);
    p.coins[k] += add;
    return coinName(k, add);
  }
  /** Soma reputação com uma facção e avisa quando sobe de patamar. */
  addRep(p: PlayerShip, k: FactionKey, n: number) {
    const before = p.rep[k] ?? 0, after = Math.min(REP.max, before + n);
    p.rep[k] = after;
    const t0 = repTier(before), t1 = repTier(after);
    if (t1 > t0) {
      const extra = t1 === REP.contracts ? ' Contratos da facção liberados no quadro de missões.' : t1 === REP.dmgTier ? ` Mais dano nas criaturas de ${ELEMENTS[ELEMENTS[FACTIONS[k].element].opposite].name.toLowerCase()}.` : '';
      this.ev.notify(p, `${FACTIONS[k].name}: agora você é ${REP.names[t1]}!${extra}`, 'good');
    }
    return `${after - before} de reputação (${FACTIONS[k].name})`;
  }
  private addPearls(p: PlayerShip, n: number) {
    const add = Math.min(n, MAX_PEARLS - p.pearls);
    p.pearls += add;
    return `${add} pérola${add === 1 ? '' : 's'}`;
  }
  private addModule(p: PlayerShip, k: ModuleKey) {
    if ((p.modules.owned[k] ?? 0) >= MAX_MODULES) return null;
    p.modules.owned[k] = (p.modules.owned[k] ?? 0) + 1;
    return `módulo ${MODULES[k].name}`;
  }

  // ---------- quadro de missões ----------
  commandMission(s: PlayerShip, action: 'accept' | 'claim' | 'abandon', id: MissionKey) {
    const def = missionDef(id), ms = s.missions, prog = ms.active[id];
    if (action === 'abandon') {
      if (prog == null) return;
      delete ms.active[id];
      this.ev.notify(s, `Missão abandonada: ${def.name}.`);
      this.ev.progress(s);
      return;
    }
    if (!this.inPort(s)) { this.ev.notify(s, 'O quadro de missões fica no porto.', 'bad'); return; }
    if (action === 'accept') {
      if (prog != null) return;
      if (ms.done.includes(id)) { this.ev.notify(s, 'Você já cumpriu esta missão.', 'bad'); return; }
      if (s.level < def.level) { this.ev.notify(s, `${def.name}: requer nível ${def.level}.`, 'bad'); return; }
      if (def.faction && repTier(s.rep[def.faction] ?? 0) < REP.contracts) {
        this.ev.notify(s, `${def.name}: requer ser ${REP.names[REP.contracts]} da ${FACTIONS[def.faction].name}.`, 'bad'); return;
      }
      if (Object.keys(ms.active).length >= MAX_ACTIVE_MISSIONS) {
        this.ev.notify(s, `No máximo ${MAX_ACTIVE_MISSIONS} missões ao mesmo tempo.`, 'bad'); return;
      }
      ms.active[id] = 0;
      this.ev.notify(s, `Missão aceita: ${def.name}.`, 'good');
      this.ev.progress(s);
      return;
    }
    // receber a recompensa
    if (prog == null) return;
    if (prog < def.goal.count) { this.ev.notify(s, `Ainda falta: ${prog}/${def.goal.count}.`, 'bad'); return; }
    delete ms.active[id];
    if (!def.repeat) ms.done.push(id);
    s.gold += def.reward.gold;
    const parts = [`${def.reward.gold} de ouro`, `${def.reward.xp} XP`];
    for (const [item, qty] of Object.entries(def.reward.stock ?? {}) as [StockKey, number][]) {
      const add = Math.min(qty, MAX_STOCK - s.stock[item]);
      if (add <= 0) continue;
      s.stock[item] += add;
      parts.push(`${add} ${STOCK_NAME[item][add === 1 ? 0 : 1]}`);
    }
    if (def.reward.pearls) parts.push(this.addPearls(s, def.reward.pearls));
    if (def.reward.rep && def.faction) parts.push(this.addRep(s, def.faction, def.reward.rep));
    this.ev.notify(s, `Recompensa de "${def.name}": ${parts.join(', ')}.`, 'good');
    this.ev.score?.(s, LEAGUE.mission);
    this.gainXp(s, def.reward.xp);
    this.ev.progress(s);
  }

  /** Conta uma criatura afundada nas missões ativas do capitão. */
  private missionProgress(p: PlayerShip, victim: NpcShip) {
    for (const id of Object.keys(p.missions.active) as MissionKey[]) {
      const def = missionDef(id), g = def.goal, cur = p.missions.active[id]!;
      if (cur >= g.count) continue;
      const counts = g.kind === 'boss' ? !!victim.def.boss : g.kind === 'admiral' ? !!victim.def.admiral : g.kind === 'pirate' ? !!victim.def.pirate
        : g.element ? victim.def.element === g.element : g.monster ? g.monster === victim.type : !victim.def.pirate; // "criaturas" não conta navios
      if (!counts) continue;
      p.missions.active[id] = cur + 1;
      if (cur + 1 >= g.count) this.ev.notify(p, `Missão cumprida: ${def.name}! Receba a recompensa no porto.`, 'good');
    }
  }

  // ---------- estaleiro ----------
  /** Compra um navio novo (porto, nível e ouro) e já embarca nele. */
  commandBuyShip(s: PlayerShip, model: ShipModelKey) {
    const def = SHIP_MODELS[model];
    if (!def || s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'O estaleiro só atende dentro do porto.', 'bad'); return; }
    if (s.fleet.includes(model)) { this.commandSwitchShip(s, model); return; }
    if (s.level < def.level) { this.ev.notify(s, `${def.name}: requer nível ${def.level}.`, 'bad'); return; }
    if (s.gold < def.price) { this.ev.notify(s, `Ouro insuficiente: faltam ${def.price - s.gold}.`, 'bad'); return; }
    s.gold -= def.price;
    s.fleet.push(model);
    this.ev.notify(s, `Você comprou: ${def.name}!`, 'good');
    this.commandSwitchShip(s, model, true);
  }

  /** Compra uma arma no porto e já a equipa. */
  commandBuyWeapon(s: PlayerShip, key: WeaponKey) {
    const def = WEAPONS[key];
    if (!def || s.dead) return;
    if (s.weapons.includes(key)) { this.commandEquipWeapon(s, key); return; }
    if (!this.inPort(s)) { this.ev.notify(s, 'O armeiro só atende dentro do porto.', 'bad'); return; }
    if (s.level < def.level) { this.ev.notify(s, `${def.name}: requer nível ${def.level}.`, 'bad'); return; }
    if (s.gold < def.price) { this.ev.notify(s, `Ouro insuficiente: faltam ${def.price - s.gold}.`, 'bad'); return; }
    if (def.crystals && s.crystals < def.crystals) { this.ev.notify(s, `Cristais insuficientes: faltam ${def.crystals - s.crystals}.`, 'bad'); return; }
    if (def.coin && s.coins[def.coin.key] < def.coin.n) { this.ev.notify(s, `Faltam ${coinName(def.coin.key, def.coin.n - s.coins[def.coin.key])}.`, 'bad'); return; }
    s.gold -= def.price;
    if (def.crystals) s.crystals -= def.crystals;
    if (def.coin) s.coins[def.coin.key] -= def.coin.n;
    s.weapons.push(key);
    this.ev.notify(s, `Você comprou: ${def.name}!`, 'good');
    this.commandEquipWeapon(s, key);
    this.ev.progress(s);
  }

  /** Troca a arma equipada (em qualquer lugar); os canhões ficam alguns segundos sem disparar. */
  commandEquipWeapon(s: PlayerShip, key: WeaponKey) {
    const def = WEAPONS[key];
    if (!def || s.dead || s.weapon === key) return;
    if (!s.weapons.includes(key)) { this.ev.notify(s, `Você ainda não tem: ${def.name}. Compre no porto.`, 'bad'); return; }
    s.weapon = key;
    this.refreshStats(s); // o nível da arma entra nos bônus
    s.cooldown = Math.max(s.cooldown, WEAPON_SWAP_DELAY);
    this.ev.notify(s, `Arma equipada: ${def.name}.`);
    this.ev.progress(s);
  }

  /** Troca de navio no porto. O casco proporcional é mantido (o porto repara o resto). */
  commandSwitchShip(s: PlayerShip, model: ShipModelKey, quiet = false) {
    const def = SHIP_MODELS[model];
    if (!def || s.dead) return;
    if (!this.inPort(s)) { this.ev.notify(s, 'Só dá para trocar de navio dentro do porto.', 'bad'); return; }
    if (!s.fleet.includes(model)) { this.ev.notify(s, `Você ainda não tem: ${def.name}.`, 'bad'); return; }
    if (s.model === model) return;
    const frac = s.hp / s.maxHp;
    s.model = model; s.def = def;
    s.bonus = bonusOf(s.skills, s.modules, model, s.gear, s.weapon, this.extraBonus(s)); // cada navio tem os próprios módulos e extensões
    const st = shipStats(def, s.level, s.upgrades, s.bonus);
    s.maxHp = st.maxHp; s.speed = st.speed; s.dmgMul = st.dmgMul;
    s.hp = Math.max(1, Math.round(st.maxHp * frac));
    s.maxWard = st.maxWard; s.ward = Math.min(s.ward, s.maxWard);
    if (!quiet) this.ev.notify(s, `Agora você comanda: ${def.name}.`, 'good');
    this.ev.progress(s);
  }

  // ---------- consumíveis da barra ----------
  /** Usa um item do porão. Cada item tem recarga própria; a recarga só começa se o uso deu certo. */
  commandUse(s: PlayerShip, item: UseKey) {
    if (s.dead) return;
    const name = USE_NAME[item];
    if (s.stock[item] <= 0) { this.ev.notify(s, `Sem ${name.plural}. Compre na loja do porto.`, 'bad'); return; }
    if (s.itemCd[item] > 0) { this.ev.notify(s, `${name.one} em recarga: ${Math.ceil(s.itemCd[item])}s.`, 'bad'); return; }
    const ok = item === 'kit' ? this.useKit(s) : item === 'mina' ? this.useMine(s) : item === 'foguete' ? this.useRocket(s)
      : item === 'escudo' ? this.useShield(s) : item === 'amuleto' ? this.useAmulet(s) : item === 'fumaca' ? this.useSmoke(s) : item === 'sino' ? this.useBell(s) : this.useFrost(s);
    if (!ok) return;
    s.stock[item]--;
    s.itemCd[item] = USE_COOLDOWN[item];
    this.ev.progress(s);
  }
  /** Kit de reparo: cura na hora, funciona em combate. */
  private useKit(s: PlayerShip) {
    // mapa de grupo: o kit também conserta os companheiros por perto (quem cura)
    const mates = this.bonusDef?.minCrew ? this.partyOf(s).filter((m) => m !== s && this.ships.get(m.id) === m && !m.dead && m.hp < m.maxHp && dist(m, s) <= BONUS_RULES.kitRange) : [];
    if (s.hp >= s.maxHp && !mates.length) { this.ev.notify(s, 'O casco já está inteiro.'); return false; }
    s.hp = Math.min(s.maxHp, s.hp + s.maxHp * REPAIR_KIT.heal);
    this.ev.near(s, { type: 'fx', kind: 'kit', id: s.id });
    for (const m of mates) {
      m.hp = Math.min(m.maxHp, m.hp + m.maxHp * REPAIR_KIT.heal * BONUS_RULES.kitShare);
      this.ev.near(m, { type: 'fx', kind: 'kit', id: m.id });
      this.ev.notify(m, `${s.name} consertou o seu casco.`, 'good');
    }
    return true;
  }
  /** Mina: cai na água atrás do navio e arma depois de um instante. */
  private useMine(s: PlayerShip) {
    if (this.inPort(s)) { this.ev.notify(s, 'Não dá para lançar minas no porto.', 'bad'); return false; }
    const mine = this.mines.filter((m) => m.owner === s.id);
    if (mine.length >= MINE.maxPerPlayer) this.mines.splice(this.mines.indexOf(mine[0]!), 1); // a mais antiga afunda
    this.mines.push({ id: this.shared.nextId++, owner: s.id, x: s.x - Math.cos(s.angle) * 45, y: s.y - Math.sin(s.angle) * 45, armT: MINE.arm, life: MINE.life });
    return true;
  }
  /** Foguete: tiro longo no alvo atual, independente da recarga dos canhões. */
  private useRocket(s: PlayerShip) {
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead) { this.ev.notify(s, 'Escolha um alvo para o foguete.', 'bad'); return false; }
    if (this.inPort(t)) { this.ev.notify(s, 'O alvo está protegido no porto.', 'bad'); return false; }
    if (t.kind === 'npc' && isBeast(t.def)) { this.ev.notify(s, 'Foguete não fere monstro: só o arpão.', 'bad'); return false; }
    const why = t.kind === 'player' ? this.pvpWhy(s, t) : null;
    if (why) { this.ev.notify(s, why, 'bad'); return false; }
    const d = dist(s, t);
    if (d > ROCKET.range) { this.ev.notify(s, `Alvo longe demais para o foguete (${Math.round(d)} de ${ROCKET.range}).`, 'bad'); return false; }
    const flight = d / ROCKET.speed;
    this.pending.push({ t: flight, shooterId: s.id, targetId: t.id, dmg: ROCKET.dmg * s.dmgMul, ammo: 'foguete' });
    this.ev.near(s, { type: 'rocket', from: s.id, to: t.id, x1: s.x, y1: s.y, x2: t.x, y2: t.y, flight });
    s.combatT = REPAIR.combatLock;
    this.stopRepair(s, 'Reparo interrompido: você disparou.');
    return true;
  }
  /** Escudo: metade do dano por alguns segundos. */
  private useShield(s: PlayerShip) {
    s.shieldT = SHIELD.time;
    this.ev.near(s, { type: 'fx', kind: 'escudo', id: s.id });
    return true;
  }

  /** Amuleto: recarrega parte da Couraça na hora. */
  private useAmulet(s: PlayerShip) {
    if (s.ward >= s.maxWard) { this.ev.notify(s, 'A Couraça já está cheia.'); return false; }
    s.ward = Math.min(s.maxWard, s.ward + s.maxWard * AMULET.ward);
    this.ev.near(s, { type: 'fx', kind: 'amuleto', id: s.id });
    return true;
  }
  /** Fumaça: quem atira no navio erra muito mais por alguns segundos. */
  private useSmoke(s: PlayerShip) {
    s.smokeT = SMOKE.time;
    this.ev.near(s, { type: 'fx', kind: 'fumaca', id: s.id });
    return true;
  }
  /** Sino das Marés: salta na direção do destino (ou à frente), até BELL.range, sem cair numa ilha. */
  useBell(s: PlayerShip) {
    if (s.freezeT > 0) { this.ev.notify(s, 'O gelo prende o navio: o redemoinho não o leva.', 'bad'); return false; }
    if (s.boarding) { this.ev.notify(s, 'Não dá para saltar no meio de uma abordagem.', 'bad'); return false; }
    const going = s.destX != null && s.destY != null && Math.hypot(s.destX - s.x, s.destY - s.y) > 10;
    const ang = going ? Math.atan2(s.destY! - s.y, s.destX! - s.x) : s.angle;
    const want = going ? Math.min(BELL.range, Math.hypot(s.destX! - s.x, s.destY! - s.y)) : BELL.range;
    const m = 60;
    for (let d = Math.max(want, BELL.min); d >= BELL.min; d -= 40) {
      const q = { x: s.x + Math.cos(ang) * d, y: s.y + Math.sin(ang) * d };
      if (q.x < m || q.y < m || q.x > this.map.w - m || q.y > this.map.h - m) continue;
      if (this.map.islands.some((is) => dist(q, is) < is.r + 60) || this.onDock(q)) continue;
      this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) });
      s.x = q.x; s.y = q.y; s.vx = s.vy = 0;
      if (going && Math.hypot(s.destX! - q.x, s.destY! - q.y) < 30) s.destX = s.destY = null;
      this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) });
      return true;
    }
    this.ev.notify(s, 'Não há mar livre para saltar nessa direção.', 'bad');
    return false;
  }
  /** Gelo: prende o alvo no lugar (menos tempo em capitães e chefões). */

  private useFrost(s: PlayerShip) {
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead) { this.ev.notify(s, 'Escolha um alvo para a corrente de gelo.', 'bad'); return false; }
    if (this.inPort(t) || this.inPort(s)) { this.ev.notify(s, 'Não há combate no porto.', 'bad'); return false; }
    if (this.fortOf(t)) { this.ev.notify(s, 'Fortes não se movem: o gelo não faz efeito.', 'bad'); return false; }
    const why = t.kind === 'player' ? this.pvpWhy(s, t) : null;
    if (why) { this.ev.notify(s, why, 'bad'); return false; }
    const d = dist(s, t);
    if (d > FROST.range) { this.ev.notify(s, `Alvo longe demais para o gelo (${Math.round(d)} de ${FROST.range}).`, 'bad'); return false; }
    t.freezeT = Math.max(t.freezeT, t.kind === 'player' ? FROST.player : splitReward(t.def) ? FROST.boss : FROST.npc);
    t.vx = t.vy = 0;
    if (t.kind === 'player') { t.combatT = REPAIR.combatLock; this.ev.notify(t, `${s.name} prendeu seu navio no gelo!`, 'bad'); }
    s.combatT = REPAIR.combatLock;
    this.stopRepair(s, 'Reparo interrompido: você atacou.');
    this.ev.near(t, { type: 'fx', kind: 'gelo', id: t.id, from: s.id });
    return true;
  }
  /** Liga ou desliga pólvora e placas. */
  commandPassive(s: PlayerShip, item: PassiveKey, on: boolean) {
    if (on === s.passives.has(item)) return;
    const name = item === 'polvora' ? 'Pólvora fina' : 'Placas de blindagem';
    if (!on) { s.passives.delete(item); this.ev.notify(s, `${name}: desligada${item === 'placa' ? 's' : ''}.`); return; }
    s.passives.add(item);
    if (s.stock[item] <= 0) this.ev.notify(s, `${name} ligada${item === 'placa' ? 's' : ''}, mas não há no porão. Compre na loja do porto.`, 'bad');
    else this.ev.notify(s, item === 'polvora' ? 'Pólvora fina ligada: gasta 1 por salva.' : 'Placas de blindagem ligadas: gastam 1 por golpe recebido.', 'good');
  }

  /** Minas: armam, envelhecem e explodem quando um navio de outro capitão chega perto. */
  private tickMines() {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i]!;
      m.life -= DT;
      if (m.life <= 0) { this.mines.splice(i, 1); continue; }
      if (m.armT > 0) { m.armT -= DT; continue; }
      let hit = false;
      for (const o of this.ships.values()) {
        if (o.id !== m.owner && !o.dead && !(o.kind === 'npc' && isBeast(o.def)) && !this.inPort(o) && !this.allyOf(m.owner, o) && dist(o, m) < MINE.trigger) { hit = true; break; }
      }
      if (!hit) continue;
      this.mines.splice(i, 1);
      this.ev.near(m, { type: 'blast', x: m.x, y: m.y, r: MINE.blast });
      const owner = this.ships.get(m.owner), mul = owner?.kind === 'player' ? owner.dmgMul : 1;
      for (const o of [...this.ships.values()]) {
        const d = dist(o, m);
        if (o.id === m.owner || o.dead || d > MINE.blast || this.allyOf(m.owner, o)) continue;
        this.damage(o, MINE.dmg * mul * (1 - 0.5 * d / MINE.blast), owner ? m.owner : null, 'mina', m);
      }
    }
  }
  /** Reparo em alto-mar: o navio para, larga o ataque e recupera o casco aos poucos. */
  commandRepair(s: PlayerShip) {
    if (s.dead || s.repairing) return;
    if (s.hp >= s.maxHp) { this.ev.notify(s, 'O casco já está inteiro.'); return; }
    if (s.combatT > 0) { this.ev.notify(s, `Em combate: espere ${Math.ceil(s.combatT)}s para reparar.`, 'bad'); return; }
    s.repairing = true;
    s.attacking = s.chase = false;
    s.destX = s.destY = null;
  }
  private stopRepair(s: PlayerShip, why?: string) {
    if (!s.repairing) return;
    s.repairing = false;
    if (why) this.ev.notify(s, why, 'bad');
  }

  // ---------- simulação ----------
  tick() {
    if (this.map.key === 'principal') this.shared.time += DT;
    this.tickRun();
    this.tickHires();
    if (this.glintT.length) this.tickGlints();
    if (this.wreckT.length) this.tickWrecks();
    if (this.bossT !== Infinity && !this.bossAlive()) {
      this.bossT -= DT;
      if (this.bossT <= 0) { this.spawnBoss(); this.bossT = this.map.raid ? RAID.bossEvery : rand(BOSS_RESPAWN.min, BOSS_RESPAWN.max); }
    }
    for (const s of this.ships.values()) {
      if (s.dead) {
        s.respawnT -= DT;
        if (s.respawnT > 0) continue;
        if (s.kind === 'npc' && (splitReward(s.def) || s.temp || !this.map.persistent)) this.removeShip(s.id); // chefão e almirante voltam por evento; escoltas e instâncias não renascem
        else if (s.kind === 'player' && !this.map.persistent) {
          // afundou na instância: volta ao porto (o mar principal o recebe já inteiro)
          s.respawnT = Infinity; // um aviso só, mesmo se a troca de mar demorar
          this.ev.notify(s, 'Seu navio afundou nas Brumas. A corrente levou você de volta ao porto.', 'bad');
          this.ev.exit?.(s);
        } else if (s.kind === 'player' && this.map.raid) {
          // afundou no raide: volta ao Mar do Farol e precisa de outro medalhão
          s.respawnT = Infinity;
          this.ev.notify(s, `Seu navio afundou ${seaName(this.map.key, 'no')}. Para voltar, use outro Medalhão do Motim.`, 'bad');
          this.ev.travel?.(s, 'principal', MAPS.principal.harbor!);
        } else this.respawn(s);
        continue;
      }
      s.cooldown -= DT;
      if (s.slowT > 0) s.slowT -= DT;
      if (s.burnT > 0) {
        s.burnT -= DT;
        this.damage(s, 2.5 * DT, s.burnBy, null);
        if (s.dead) continue;
      }
      if (s.poisonT > 0) {
        s.poisonT -= DT;
        this.damage(s, s.poisonDps * DT, s.poisonBy, null);
        if (s.dead) continue;
      }
      if (s.freezeT > 0) s.freezeT = Math.max(0, s.freezeT - DT);
      if (s.kind === 'npc') this.npcThink(s);
      else this.playerThink(s);
      this.move(s);
    }
    this.tickMines();
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const h = this.pending[i]!;
      h.t -= DT;
      if (h.t > 0) continue;
      this.pending.splice(i, 1);
      if (h.at && h.splash) { this.splash(h); continue; }
      const t = this.ships.get(h.targetId);
      if (t && !t.dead) this.hitWith(t, h, h.dmg);
    }
  }

  private playerThink(s: PlayerShip) {
    if (s.combatT > 0) s.combatT = Math.max(0, s.combatT - DT);
    for (const k of USE_KEYS) if (s.itemCd[k] > 0) s.itemCd[k] = Math.max(0, s.itemCd[k] - DT);
    if (s.harpoonCd > 0) s.harpoonCd = Math.max(0, s.harpoonCd - DT);
    if (s.boardCd > 0) s.boardCd = Math.max(0, s.boardCd - DT);
    if (s.shieldT > 0) s.shieldT = Math.max(0, s.shieldT - DT);
    if (s.smokeT > 0) s.smokeT = Math.max(0, s.smokeT - DT);
    if (s.siegeT > 0) s.siegeT = Math.max(0, s.siegeT - DT);
    if (s.rallyT > 0) s.rallyT = Math.max(0, s.rallyT - DT);
    if (s.stock.arpao < HARPOON.reserve && this.inPort(s)) s.stock.arpao = HARPOON.reserve;
    if (this.inPort(s)) s.hp = Math.min(s.maxHp, s.hp + Math.max(15, s.maxHp * 0.04) * DT); // porto repara o casco (cerca de 25 s do zero ao cheio)
    if (s.bonusCd && this.tickBonusCd(s)) return; // partiu ou saiu: o navio já está em outro mar
    if (this.chests.length && !s.dead) this.pickChest(s);
    if (this.glints.length && !s.dead) this.pickGlint(s);
    if (s.regatta) this.tickRegatta(s);
    if (this.wrecks.length && !s.dead) this.pickWreck(s);
    if (s.combatT <= 0 && s.ward < s.maxWard) s.ward = Math.min(s.maxWard, s.ward + s.maxWard * (this.inPort(s) ? WARD.regenPort : WARD.regen) * DT);
    if (s.repairing) {
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * REPAIR.ratePerSec * (1 + s.bonus.repair) * DT);
      if (s.hp >= s.maxHp) { s.repairing = false; this.ev.notify(s, 'Reparo concluído.', 'good'); }
      return;
    }
    if (s.boarding) { this.tickBoarding(s); return; }
    if (s.boardGoal != null) {
      const g = this.ships.get(s.boardGoal);
      if (!g || g.dead || g.kind !== 'npc' || s.targetId !== g.id) s.boardGoal = null;
      else if (dist(s, g) <= BOARD.range) this.commandBoard(s);
      else { s.destX = g.x; s.destY = g.y; return; }
    }
    const t = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!t || t.dead || !s.attacking) return;
    if (t.kind === 'npc' && isBeast(t.def)) { this.harpoonAt(s, t); return; } // monstro: só o arpão
    if (t.kind === 'player') { // o alvo fugiu para a zona segura (ou o atacante entrou nela): cessar fogo
      const why = this.pvpWhy(s, t);
      if (why) { s.attacking = s.chase = false; s.destX = s.destY = null; this.ev.notify(s, `Cessar fogo: ${why}`, 'bad'); return; }
    }
    const a = ammoFor(s.ammo, s.weapon);
    // persegue até entrar no alcance (clicar no mar cancela)
    if (s.chase) {
      if (dist(s, t) > a.range * 0.85) { s.destX = t.x; s.destY = t.y; }
      else s.destX = s.destY = null;
    }
    if (!this.inPort(s) && dist(s, t) <= a.range && s.cooldown <= 0) {
      if (s.ammo !== 'ferro') {
        // munição especial gasta estoque; acabou, volta para o ferro
        if (s.stock[s.ammo] <= 0) {
          this.ev.notify(s, `Acabaram as ${SPECIAL_AMMO_NAME[s.ammo]}. Voltando ao ferro.`, 'bad');
          s.ammo = 'ferro';
          return;
        }
        if (!(this.holdsFortHere(s) && Math.random() < FORT_PERKS.ammoSave)) { s.stock[s.ammo]--; this.ev.progress(s); } // forte do clã aqui: às vezes a bala sai de graça
      }
      let dmg = a.dmg * s.dmgMul, powder = false;
      if (t.kind === 'npc' && t.def.element) {
        dmg *= elementMul(a.element, t.def.element); // munição elemental contra o elemento da criatura
        const f = factionHunting(t.def.element);
        if (repTier(s.rep[f] ?? 0) >= REP.dmgTier) dmg *= 1 + REP.dmg; // facção Honrada: as presas dela sofrem mais
      }
      if (s.passives.has('polvora') && s.stock.polvora > 0) {
        s.stock.polvora--; powder = true; dmg *= 1 + PASSIVE.polvora.dmg;
        if (s.stock.polvora === 0) this.ev.notify(s, 'Acabou a pólvora fina.', 'bad');
        this.ev.progress(s);
      }
      const sp = WEAPONS[s.weapon].special;
      if (s.rallyT > 0) dmg *= 1 + WEAPON_FX.estandarte.dmg;
      if (sp === 'cometa' && a.elite) dmg *= 1 + WEAPON_FX.cometa.elite;
      this.fire(s, t, s.ammo, dmg, a, WEAPONS[s.weapon].splash, powder ? PASSIVE.polvora.acc : 0);
      if (sp === 'cerco') s.siegeT = WEAPON_FX.cerco.time;
      if (sp === 'estandarte' && a.elite) this.chargeRally(s);
      s.cooldown = a.cooldown * (1 - s.bonus.cooldown);
      s.combatT = REPAIR.combatLock;
    }
  }

  /** Canhões Estandarte: cada salva de elite enche a carga; cheia, ergue o Grito de Guerra para o capitão e o grupo por perto. */
  private chargeRally(s: PlayerShip) {
    const fx = WEAPON_FX.estandarte;
    s.rally = Math.min(1, s.rally + fx.perSalvo);
    if (s.rally < 1 - 1e-9) return;
    s.rally = 0;
    const crew = s.partyId == null ? [s] : this.partyOf(s).filter((p) => !p.dead && this.ships.get(p.id) === p && dist(p, s) <= fx.range);
    for (const p of crew) {
      p.rallyT = fx.time;
      this.ev.notify(p, p === s ? 'Grito de Guerra! Mais dano e acerto para você e o grupo.' : `${s.name} ergueu o Grito de Guerra: mais dano e acerto!`, 'good');
    }
  }

  /** Caça ao monstro: chega ao alcance e arpoa, com recarga própria; gasta 1 do estoque por tiro. */
  private harpoonAt(s: PlayerShip, t: NpcShip) {
    const d = dist(s, t);
    if (s.chase) {
      if (d > HARPOON.range * 0.85) { s.destX = t.x; s.destY = t.y; }
      else s.destX = s.destY = null;
    }
    if (s.harpoonCd > 0 || d > HARPOON.range || this.inPort(s)) return;
    if (s.stock.arpao <= 0) {
      s.attacking = s.chase = false; s.destX = s.destY = null;
      this.ev.notify(s, `Sem arpões no porão: só eles ferem monstros. O porto completa até ${HARPOON.reserve} de graça.`, 'bad');
      return;
    }
    s.stock.arpao--;
    let dmg = HARPOON.dmg * s.dmgMul * (1 + s.bonus.harpoon);
    // a ponta leva a munição escolhida: presa e elementais gastam 1 bala por arpão
    const a = AMMO[s.ammo];
    if (s.ammo !== 'ferro' && (a.beast || (a.element && t.def.element)) && s.stock[s.ammo] > 0) {
      s.stock[s.ammo]--;
      dmg *= (a.beast ?? 1) * (t.def.element ? elementMul(a.element, t.def.element) : 1);
    }
    if (t.def.element && repTier(s.rep[factionHunting(t.def.element)] ?? 0) >= REP.dmgTier) dmg *= 1 + REP.dmg; // facção Honrada: as presas dela sofrem mais
    s.harpoonCd = HARPOON.cooldown * (1 - s.bonus.cooldown);
    s.combatT = REPAIR.combatLock;
    this.throwHarpoon(s, t, s.id, dmg, this.combatOf(s));
    this.ev.progress(s);
  }
  private throwHarpoon(from: Ship, t: NpcShip, shooterId: number, dmg: number, att: CombatStats) {
    const flight = dist(from, t) / HARPOON.speed;
    this.pending.push({ t: flight, shooterId, targetId: t.id, dmg, ammo: 'arpao', att });
    this.ev.near(from, { type: 'harpoon', from: from.id, to: t.id, x1: from.x, y1: from.y, x2: t.x, y2: t.y, flight });
  }

  /** Navios só brigam com quem atirou neles (ou na frota) e está fora do porto. */
  private foeOf(s: NpcShip, o: Ship | undefined): o is PlayerShip {
    return !!o && o.kind === 'player' && !o.dead && !this.inPort(o) && s.dmgBy.has(o.id);
  }

  private npcThink(s: NpcShip) {
    if (s.merc) { this.mercThink(s); return; }
    const fort = this.fortOf(s);
    if (fort) { this.fortThink(s, fort); return; }
    if (isBeast(s.def)) { // monstro: parado, não revida
      s.targetId = null; s.destX = s.destY = null; s.vx = s.vy = 0;
      this.calmDown(s);
      return;
    }
    if (!this.map.persistent) { this.arenaThink(s); return; }
    if (s.heldT > 0) this.thinkHeld(s);
    else this.huntThink(s);
  }
  /** Moeda de temporada que sobrou de uma temporada encerrada vira ouro (no login e quando a temporada acaba). */
  convertSeasonCoins(p: PlayerShip) {
    let gold = 0;
    const parts: string[] = [];
    for (const c of SEASON_COINS) {
      const n = p.coins[c];
      if (!n || seasonOfCoin(c) === this.shared.season) continue;
      gold += n * SEASON.leftoverGold; parts.push(coinName(c, n));
      p.coins[c] = 0;
    }
    if (!gold) return 0;
    p.gold += gold;
    this.ev.notify(p, `A temporada acabou: ${parts.join(', ')} viraram ${gold.toLocaleString('pt-BR')} de ouro.`, 'good');
    this.ev.progress(p);
    return gold;
  }

  // ---------- frota mercenária ----------
  /** Põe a frota mercenária em volta do capitão. false fora do mar aberto. */
  spawnMercs(p: PlayerShip, clan: { tag: string; color: string }, n: number, seconds: number): boolean {
    if (!this.map.persistent || this.inPort(p) || p.dead || !this.ships.has(p.id)) return false;
    for (const o of [...this.ships.values()]) if (o.kind === 'npc' && o.merc?.owner === p.id) this.removeShip(o.id); // contrato novo troca a frota
    for (let i = 0; i < n; i++) {
      const a = p.angle + Math.PI + (i - (n - 1) / 2) * 0.9;
      const m = this.spawnMonster('mercenario', { x: p.x + Math.cos(a) * MERC.follow, y: p.y + Math.sin(a) * MERC.follow });
      m.temp = true; m.wanderT = Infinity; m.name = 'Mercenário'; // o cliente já mostra a sigla do clã
      m.merc = { owner: p.id, until: this.shared.time + seconds, tag: clan.tag, color: clan.color, slot: i };
    }
    return true;
  }
  /** Segue o capitão e, quando ele ataca, atira no alvo dele (o tiro conta como dele: regras de PvP e de forte valem). */
  private mercThink(s: NpcShip) {
    const m = s.merc!, owner = this.ships.get(m.owner);
    if (!owner || owner.kind !== 'player' || owner.dead || this.shared.time >= m.until) {
      if (owner?.kind === 'player' && !owner.dead && m.slot === 0) this.ev.notify(owner, 'O contrato da frota mercenária acabou: os navios foram embora.');
      this.removeShip(s.id);
      return;
    }
    const t = owner.targetId != null ? this.ships.get(owner.targetId) : undefined;
    const valid = owner.attacking && t && !t.dead && !(t.kind === 'npc' && t.merc) && !this.inPort(t) && dist(owner, t) < 1200
      && (t.kind === 'npc' ? !this.fortOf(t) || !this.fortWhy(owner, this.fortOf(t)!) : !this.pvpWhy(owner, t));
    if (valid) {
      const d = dist(s, t);
      const reach = t.kind === 'npc' && isBeast(t.def) ? HARPOON.range : s.def.range;
      if (d > reach * 0.85) { s.destX = t.x; s.destY = t.y; } else s.destX = s.destY = null;
      s.targetId = t.id;
      if (d <= HARPOON.range && s.cooldown <= 0 && t.kind === 'npc' && isBeast(t.def)) {
        this.throwHarpoon(s, t, owner.id, s.def.dmg, this.combatOf(s));
        s.cooldown = s.def.cooldown;
      } else if (d <= s.def.range && s.cooldown <= 0 && !(t.kind === 'npc' && isBeast(t.def))) {
        const flight = d / AMMO.ferro.speed;
        this.pending.push({ t: flight, shooterId: owner.id, targetId: t.id, dmg: s.def.dmg, ammo: 'ferro', att: this.combatOf(s) });
        this.ev.near(s, { type: 'shot', from: s.id, to: t.id, x1: s.x, y1: s.y, x2: t.x, y2: t.y, flight, ammo: 'ferro' });
        s.cooldown = s.def.cooldown;
      }
      return;
    }
    s.targetId = null;
    const a = owner.angle + Math.PI + (m.slot - 1) * 0.9, gx = owner.x + Math.cos(a) * MERC.follow, gy = owner.y + Math.sin(a) * MERC.follow;
    if (Math.hypot(gx - s.x, gy - s.y) > 40) { s.destX = gx; s.destY = gy; } else s.destX = s.destY = null;
  }

  /** Preso pelos ganchos: não navega, mas os canhões continuam. */
  private thinkHeld(s: NpcShip) {
    s.heldT -= DT;
    this.huntThink(s);
    s.destX = s.destY = null;
  }
  /** Navio: navega sem rumo pelo mar todo; atacado, revida até quem atirou sumir de vista. */
  private huntThink(s: NpcShip) {
    const def = s.def, reach = Math.max(CHASE_MIN, def.aggro * 1.8);
    let target = s.targetId != null ? this.ships.get(s.targetId) : undefined;
    if (!this.foeOf(s, target) || dist(s, target) > reach) {
      if (s.targetId != null) { s.destX = s.destY = null; s.roaming = false; s.wanderT = 0; } // desistiu: volta a vagar
      target = undefined; s.targetId = null;
      let best = reach;
      for (const id of s.dmgBy.keys()) {
        const o = this.ships.get(id);
        if (this.foeOf(s, o) && dist(s, o) <= best) { target = o; best = dist(s, o); }
      }
      if (target) s.targetId = target.id;
    }
    if (!target) { this.calmDown(s); this.roam(s); return; }
    s.calmT = 0; s.roaming = false; s.wanderT = 0;
    const d = dist(s, target);
    if (d > def.range * 0.8) { s.destX = target.x; s.destY = target.y; } else s.destX = s.destY = null;
    if (d < def.range && s.cooldown <= 0) {
      this.fire(s, target, def.burns ? 'brasa' : 'ferro', def.dmg);
      s.cooldown = def.cooldown;
    }
  }
  /** Sem levar tiro por um tempo, esquece quem atacou e recupera o casco (fora das expedições). */
  private calmDown(s: NpcShip) {
    if (!this.map.persistent || (s.hp >= s.maxHp && !s.dmgBy.size)) return;
    if ((s.calmT += DT) < CALM) return;
    s.dmgBy.clear();
    s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.05 * DT);
  }
  /** Sem rumo: cruza o mar de ponto em ponto, cada navio na sua rota. Só a escolta acompanha o almirante, em cunha. */
  private roam(s: NpcShip) {
    if ((s.wanderT -= DT) > 0 && !(s.roaming && s.destX == null)) return;
    const lead = this.leaderOf(s);
    if (lead !== s) {
      const slot = s.id - lead.id, side = slot % 2 ? 1 : -1, back = 60 + 45 * Math.abs(slot), a = lead.angle;
      const g = { x: lead.x - Math.cos(a) * back - Math.sin(a) * side * 85, y: lead.y - Math.sin(a) * back + Math.cos(a) * side * 85 };
      if (dist(s, g) > 45) { s.destX = g.x; s.destY = g.y; } else s.destX = s.destY = null;
      s.wanderT = 0.5;
      return;
    }
    if (s.roaming) { s.roaming = false; s.wanderT = rand(1, 3); return; } // chegou: uma pausa e outro rumo
    const p = this.course(s);
    if (!p) { s.wanderT = 2; return; }
    s.destX = p.x; s.destY = p.y; s.roaming = true;
    s.wanderT = dist(s, p) / Math.max(20, s.speed) * 1.6 + 5; // preso em algum canto: troca de rumo
  }
  private leaderOf(s: NpcShip): NpcShip {
    if (s.fleet == null) return s;
    let lead = s;
    for (const o of this.ships.values()) if (o.kind === 'npc' && !o.dead && o.fleet === s.fleet && o.id < lead.id) lead = o;
    return lead;
  }
  /** Ponto sorteado no mar todo, com caminho reto livre de ilhas e do porto. */
  private course(s: Vec): Vec | null {
    const blocks = [...this.map.islands.map((i) => ({ ...i, r: i.r + 70 })), ...(this.map.harbor ? [{ ...this.map.harbor, r: this.map.harbor.r + 120 }] : [])]
      .filter((c) => dist(s, c) > c.r); // o que já está em volta do navio não conta
    let spare: Vec | null = null;
    for (let k = 0; k < 30; k++) {
      const p = this.openSpot();
      if (!p || dist(p, s) < 500) continue;
      spare ??= p;
      const dx = p.x - s.x, dy = p.y - s.y, len = dx * dx + dy * dy;
      if (blocks.every((c) => { const t = clamp(((c.x - s.x) * dx + (c.y - s.y) * dy) / len, 0, 1); return Math.hypot(s.x + dx * t - c.x, s.y + dy * t - c.y) > c.r; })) return p;
    }
    return spare;
  }

  /** Leva o ponto para fora do píer, pelo lado (quadrante) em que ele está. */
  private offDock(p: Vec, v: number, side: Vec = p): Vec {
    const h = this.map.harbor;
    if (!h || dockDist(p, h) >= v) return { x: p.x, y: p.y };
    const sx = side.x < h.x ? -1 : 1, sy = side.y < h.y ? -1 : 1, push = (v - sx * (p.x - h.x) - sy * (p.y - h.y)) / 2;
    return { x: p.x + sx * push, y: p.y + sy * push };
  }
  /** Com o píer no caminho, o próximo ponto do rodeio mais curto pelas pontas; senão, o próprio destino. */
  private aroundDock(s: Vec, to: Vec): Vec {
    const h = this.map.harbor;
    if (!h) return to;
    const v = clamp(Math.min(dockDist(s, h), dockDist(to, h)) - 1, DOCK.solid - 4, DOCK.skirt);
    if (!crossesDock(s, to, h, v)) return to;
    const tips = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => ({ x: h.x + x! * (DOCK.skirt + 1), y: h.y + y! * (DOCK.skirt + 1) }));
    let best = to, len = Infinity;
    for (let i = 0; i < 4; i++) {
      const a = tips[i]!;
      if (crossesDock(s, a, h, v)) continue;
      const first = dist(s, a);
      if (!crossesDock(a, to, h, v) && first + dist(a, to) < len) { len = first + dist(a, to); best = a; }
      for (const j of [(i + 1) % 4, (i + 3) % 4]) { // duas pontas: destino do outro lado
        const b = tips[j]!;
        if (!crossesDock(b, to, h, v) && first + dist(a, b) + dist(b, to) < len) { len = first + dist(a, b) + dist(b, to); best = a; }
      }
    }
    return best;
  }
  /** Clicou em terra: o destino passa a ser a praia mais próxima do clique (no meio da ilha, a do lado do navio). */
  private shore(p: Vec, s: Vec): Vec {
    const h = this.map.harbor;
    if (h && dockDist(p, h) < DOCK.skirt) return this.offDock(dockDist(p, h) < 60 ? h : p, DOCK.skirt, dockDist(p, h) < 60 ? s : p);
    for (const is of this.map.islands) {
      const min = is.r + SKIRT, d = dist(p, is);
      if (d >= min) continue;
      const from = d > is.r * 0.35 ? p : s, a = Math.atan2(from.y - is.y, from.x - is.x);
      return { x: is.x + Math.cos(a) * min, y: is.y + Math.sin(a) * min };
    }
    return p;
  }
  /** Rumo até o destino: com uma ilha no caminho, sai pela tangente dela e acompanha a costa, pelo lado mais curto. */
  private heading(s: Vec, to: Vec): number {
    const dx = to.x - s.x, dy = to.y - s.y, len = dx * dx + dy * dy, straight = Math.atan2(dy, dx);
    let first = 1, block: { x: number; y: number; r: number } | undefined, ring = 0;
    for (const is of this.map.islands) {
      const t = ((is.x - s.x) * dx + (is.y - s.y) * dy) / len;
      if (t <= 0 || t >= first && t > 1) continue; // ficou para trás, ou está depois do destino
      const r = clamp(dist(to, is) - 1, is.r + 32, is.r + SKIRT), k = Math.min(t, 1);
      if (Math.hypot(s.x + dx * k - is.x, s.y + dy * k - is.y) >= r) continue;
      if (!block || t < first) { block = is; first = t; ring = r; }
    }
    if (!block) return straight;
    const d = dist(s, block), center = Math.atan2(block.y - s.y, block.x - s.x);
    const turn = Math.atan2(Math.sin(straight - center), Math.cos(straight - center)), side = turn >= 0 ? 1 : -1;
    // longe: tangente do anel; colado: paralelo à costa, abrindo um pouco para voltar ao anel
    const off = d > ring ? Math.asin(ring / d) : Math.PI / 2 + Math.min(0.5, (ring - d) / 40);
    return center + side * off;
  }

  private move(s: Ship) {
    if (s.freezeT > 0) { s.vx = s.vy = 0; return; } // preso no gelo
    if (s.destX == null || s.destY == null) { s.vx *= 0.9; s.vy *= 0.9; }
    else {
      const d = Math.hypot(s.destX - s.x, s.destY - s.y), player = s.kind === 'player';
      // o capitão navega sempre na mesma velocidade, na curva e na chegada; só as criaturas e navios do mar freiam ao chegar
      const arrive = player ? 1 : clamp(d / 110, 0.15, 1);
      const sp = s.speed * (s.slowT > 0 ? 0.45 : 1) * arrive * patchMul(this.map, s); // algas prendem, o degelo empurra
      if (player && d <= Math.max(12, sp * DT)) { s.x = s.destX; s.y = s.destY; s.destX = s.destY = null; s.vx = s.vy = 0; } // para no ponto, sem passar dele
      else if (d < 12) { s.destX = s.destY = null; }
      else {
        // gira aos poucos em direção ao destino (sensação de navio)
        let diff = this.heading(s, this.aroundDock(s, { x: s.destX, y: s.destY })) - s.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        // perto do destino gira mais rápido: com o raio de curva maior que a distância, o navio ficaria orbitando o ponto
        const turn = Math.max(3, 2.5 * sp / d) * DT;
        s.angle += clamp(diff, -turn, turn);
        s.vx = Math.cos(s.angle) * sp; s.vy = Math.sin(s.angle) * sp;
      }
    }
    s.x = clamp(s.x + s.vx * DT, 40, this.map.w - 40);
    s.y = clamp(s.y + s.vy * DT, 40, this.map.h - 40);
    if (this.onDock(s)) Object.assign(s, this.offDock(s, DOCK.solid));
    for (const is of this.map.islands) { // garantia: ninguém entra na ilha (o rumo já a contorna)
      const d = dist(s, is), min = is.r + 30;
      if (d < min && d > 0) { s.x = is.x + (s.x - is.x) / d * min; s.y = is.y + (s.y - is.y) / d * min; }
    }
  }

  private fire(shooter: Ship, target: Ship, ammo: AmmoKey, dmgOverride?: number, def: AmmoDef = AMMO[ammo], splash?: number, accBonus = 0) {
    const d = dist(shooter, target), flight = d / def.speed;
    const at = splash ? { x: target.x, y: target.y } : undefined; // morteiro mira o ponto, não o navio
    this.pending.push({ t: flight, shooterId: shooter.id, targetId: target.id, dmg: dmgOverride ?? def.dmg, ammo, at, splash, att: accBonus ? { ...this.combatOf(shooter), acc: this.combatOf(shooter).acc + accBonus } : this.combatOf(shooter) });
    this.ev.near(shooter, { type: 'shot', from: shooter.id, to: target.id, x1: shooter.x, y1: shooter.y, x2: target.x, y2: target.y, flight, ammo,
      ...(splash ? { splash } : {}) });
  }

  /** Bala de morteiro caiu: atinge quem estiver na área (menos quem atirou); dano cai até a metade na borda. */
  private splash(h: PendingHit) {
    const at = h.at!, r = h.splash!;
    this.ev.near(at, { type: 'blast', x: at.x, y: at.y, r });
    for (const o of [...this.ships.values()]) {
      if (o.id === h.shooterId || o.dead) continue;
      const d = dist(o, at);
      if (d > r) continue;
      this.hitWith(o, h, h.dmg * (1 - 0.5 * d / r), at);
    }
  }

  /** Atributos de combate do navio agora (arma, melhorias e modelo). */
  combatOf(s: Ship): CombatStats {
    if (s.kind !== 'player') return monsterCombat(s.def);
    const c = playerCombat(s.def, s.upgrades, s.weapon, s.bonus);
    if (s.smokeT > 0) c.dodge += SMOKE.dodge;
    if (s.siegeT > 0) c.dr = Math.min(0.75, c.dr + WEAPON_FX.cerco.dr);
    if (s.rallyT > 0) c.acc += WEAPON_FX.estandarte.acc;
    return c;
  }

  /** Bala ou salva chegou: rola acerto e crítico contra a esquiva do alvo. */
  private hitWith(target: Ship, h: PendingHit, total: number, from?: Vec) {
    if (target.dead || this.inPort(target)) return;
    if (!h.att) { this.damage(target, total, h.shooterId, h.ammo, from); return; }
    const dodge = this.combatOf(target).dodge, r = rollSalvo(total, h.att, dodge, this.rng);
    if (r.hits === 0) {
      this.provoke(target, h.shooterId); // errou, mas foi um ataque
      if (target.kind === 'player' && !this.pvpBlocked(target, h.shooterId, from)) target.combatT = REPAIR.combatLock;
      // a parte da falha que vem da esquiva do alvo aparece como "Esquivou"
      // (a salva toda erra só se cada canhão errar)
      const guns = Math.max(1, h.att.guns), missNo = (1 - hitChance(h.att.acc, 0)) ** guns, missDodge = (1 - hitChance(h.att.acc, dodge)) ** guns;
      const dodged = dodge > 0 && missDodge > 0 && this.rng() < (missDodge - missNo) / missDodge;
      this.ev.near(target, { type: 'hit', id: target.id, dmg: 0, ammo: h.ammo, miss: 1, ...(dodged ? { dg: 1 as const } : {}) });
      return;
    }
    this.damage(target, r.dmg, h.shooterId, h.ammo, from, r.crits > 0);
  }

  private pvpBlocked(target: PlayerShip, shooterId: number | null, from?: Vec) {
    if (shooterId == null) return false;
    const att = this.ships.get(shooterId);
    return att?.kind === 'player' && !!this.pvpWhy(att, target, from ?? att);
  }

  private damage(target: Ship, amount: number, shooterId: number | null, ammo: HitSource | null, from?: Vec, crit = false) {
    if (target.dead || this.inPort(target)) return;
    if (target.kind === 'npc' && target.merc) return; // mercenários não afundam: vão embora quando o contrato acaba
    if (target.kind === 'player' && this.pvpBlocked(target, shooterId, from)) return; // regra de PvP vale até para tiros já no ar
    if (target.kind === 'npc' && isBeast(target.def) && ammo && ammo !== 'arpao') return; // couro de monstro: só o arpão entra
    const fort = this.fortOf(target);
    if (fort) {
      const att = shooterId != null ? this.ships.get(shooterId) : undefined;
      if (att?.kind !== 'player' || this.fortWhy(att, fort)) return; // só capitão de clã, fora da trégua, fere o forte
      fort.quietT = 0;
    }
    if (target.kind === 'player' && target.shieldT > 0) amount *= SHIELD.pass;
    if (ammo && target.kind === 'player' && target.passives.has('placa') && target.stock.placa > 0) { // placa segura parte de cada golpe
      amount *= 1 - PASSIVE.placa.cut;
      if (--target.stock.placa === 0) this.ev.notify(target, 'Acabaram as placas de blindagem.', 'bad');
      this.ev.progress(target);
    }
    // redução de dano; nos capitães a Couraça segura parte do resto
    let warded = 0;
    if (target.kind === 'player') {
      const a = absorb(amount, this.combatOf(target).dr, target.ward);
      warded = a.ward; target.ward -= a.ward; amount = a.hp;
    } else amount *= 1 - this.combatOf(target).dr;
    target.hp -= amount;
    if (target.kind === 'npc' && shooterId != null && this.ships.get(shooterId)?.kind === 'player') {
      target.dmgBy.set(shooterId, (target.dmgBy.get(shooterId) ?? 0) + Math.min(amount, target.hp + amount));
      this.provoke(target, shooterId);
    }
    if (target.kind === 'player') {
      target.combatT = REPAIR.combatLock;
      this.stopRepair(target, 'Reparo interrompido: seu navio foi atingido.');
    }
    if (ammo) {
      const a = isAmmoKey(ammo) ? AMMO[ammo] : null;
      if (a?.slow) target.slowT = a.slow;
      if (a?.burn) { target.burnT = a.burn; target.burnBy = shooterId; }
      const shooter = shooterId != null ? this.ships.get(shooterId) : undefined;
      if (a?.poison) {
        target.poisonT = a.poison; target.poisonBy = shooterId;
        target.poisonDps = (a.poisonDps ?? 0) * (shooter?.kind === 'player' ? shooter.dmgMul : 1);
      }
      if (a?.drain && shooter && !shooter.dead && !fort) shooter.hp = Math.min(shooter.maxHp, shooter.hp + (amount + warded) * a.drain);
      this.ev.near(target, { type: 'hit', id: target.id, dmg: Math.round(amount + warded), ammo, ...(crit ? { crit: 1 as const } : {}), ...(warded >= 1 ? { wd: Math.round(warded) } : {}) });
    }
    if (target.hp <= 0) this.sink(target, shooterId);
  }

  /** Um capitão atacou este NPC: ele passa a revidar (e, com almirante, a escolta também). */
  private provoke(target: Ship, shooterId: number | null) {
    if (target.kind !== 'npc' || shooterId == null || this.ships.get(shooterId)?.kind !== 'player') return;
    target.calmT = 0;
    if (!target.def.pirate || target.merc) return;
    if (!target.dmgBy.has(shooterId)) target.dmgBy.set(shooterId, 0);
    if (target.fleet != null) this.alertFleet(target, shooterId);
  }
  /** Atacaram um navio da frota: os companheiros perto vêm defender. */
  private alertFleet(hurt: NpcShip, shooterId: number) {
    for (const o of this.ships.values()) {
      if (o.kind !== 'npc' || o === hurt || o.dead || o.fleet !== hurt.fleet || o.targetId != null || dist(o, hurt) > 1200) continue;
      if (!o.dmgBy.has(shooterId)) o.dmgBy.set(shooterId, 0);
      o.targetId = shooterId;
    }
  }

  private sink(s: Ship, killerId: number | null, boarded = false) {
    const fort = this.fortOf(s);
    if (fort && s.kind === 'npc') { this.captureFort(s, fort); return; }
    s.dead = true; s.hp = 0; s.targetId = null; s.destX = s.destY = null;
    const killer = killerId != null ? this.ships.get(killerId) : undefined;
    if (killer?.kind === 'player') killer.kills++;
    if (s.kind === 'npc') {
      this.rewardMonster(s, killer?.kind === 'player' ? killer : undefined, boarded);
      if (s.def.pirate && !s.def.admiral && this.map.persistent && ++this.pirateSunk >= (this.map.raid ? RAID.quota : ADMIRAL.quota) && !this.admiralAlive()) this.spawnAdmiral();
    }
    else if (killer?.kind === 'player') this.rewardPvp(killer, s);
    if (s.kind === 'player') { s.deaths++; s.attacking = s.chase = s.repairing = false; s.shieldT = s.smokeT = s.siegeT = s.rallyT = s.rally = 0; this.ev.progress(s); }
    s.poisonT = s.burnT = s.freezeT = 0;
    for (const o of this.ships.values()) {
      if (o.targetId !== s.id) continue;
      o.targetId = null;
      if (o.kind === 'player') o.attacking = o.chase = false;
    }
    this.ev.near(s, { type: 'sunk', id: s.id, by: killer?.name });
    s.respawnT = s.kind === 'npc' ? (splitReward(s.def) || s.temp || !this.map.persistent ? 3 : s.def.respawn) : 5;
  }

  // ---------- passagens entre mares ----------
  /** Encostado na borda, o capitão pede para viajar ao mar vizinho: precisa de nível, prova e estar fora de combate. */
  commandCross(s: PlayerShip) {
    if (s.dead) return;
    const g = passageAt(this.map, s);
    if (!g) { this.ev.notify(s, 'Para viajar, encoste na borda do mar que leva a outro mapa.', 'bad'); return; }
    const why = seaBlock(g.to, s.level, s.missions.done)
      ?? (s.combatT > 0 ? 'Em combate não dá para viajar: espere o canhoneio acabar.' : null);
    if (why) { this.ev.notify(s, why, 'bad'); return; }
    s.attacking = s.chase = false; s.targetId = null;
    this.ev.travel?.(s, g.to, arrivalAt(this.map, g, s));
  }

  // ---------- Mar das Brumas ----------
  /** expedição em andamento (só nas instâncias do mapa bônus) */
  run: { wave: number; st: RunSnap['st']; next: number; t: number; crew: Set<number>; scale: number; endT: number } | null = null;

  /**
   * Quem entra nas Brumas com `s`: ele e os companheiros que estão no porto (nível mínimo).
   * Gasta o bilhete do líder. null = não pode (o motivo já foi avisado).
   */
  /** Mapa bônus desta instância (null nos mares permanentes). */
  get bonusDef(): BonusDef | null { return isBonusKey(this.map.key) ? BONUS_MAPS[this.map.key] : null; }

  /** Por que o líder não pode abrir este mapa bônus agora (null = pode). Não gasta nada. */
  bonusBlock(s: PlayerShip, key: BonusMapKey): string | null {
    const def = BONUS_MAPS[key];
    if (!this.map.persistent || s.dead) return `Você já está numa expedição.`;
    if (!this.inPort(s)) return `${cap(bonusName(key))} se abre a partir do porto.`;
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (party && party.leader !== s.id) return `Só o líder do grupo abre ${bonusName(key)}.`;
    if (s.level < def.minLevel) return `${cap(bonusName(key))} é para capitães a partir do nível ${def.minLevel}.`;
    if (def.minCrew) {
      const here = this.partyOf(s).filter((m) => m === s || (this.ships.get(m.id) === m && !m.dead && this.inPort(m) && m.level >= def.minLevel)).length;
      if (here < def.minCrew) return `${cap(bonusName(key))} é um mapa de grupo: pede ${def.minCrew} capitães do grupo no porto, nível ${def.minLevel}+ (agora: ${here}).`;
    }
    if ('ticket' in def.cost) {
      if (s.stock.bilhete <= 0) return 'Você precisa de um Bilhete das Brumas (loja do porto).';
    } else if (s.pieces[key] < def.cost.pieces) {
      return `Faltam peças: você tem ${s.pieces[key]}/${def.cost.pieces} do mapa ${bonusName(key, 'do')}. Elas vêm dos brilhos no mar.`;
    }
    return null;
  }

  /** O líder abre o mapa bônus: paga o bilhete ou as peças e devolve quem vai junto (o grupo que está no porto). */
  bonusCrew(s: PlayerShip, key: BonusMapKey = 'brumas'): PlayerShip[] | null {
    const def = BONUS_MAPS[key], why = this.bonusBlock(s, key);
    if (why) { this.ev.notify(s, why, 'bad'); return null; }
    const ready = (m: PlayerShip) => m === s || (this.ships.get(m.id) === m && !m.dead && this.inPort(m) && m.level >= def.minLevel);
    const crew = this.partyOf(s).filter(ready);
    for (const m of this.partyOf(s)) {
      if (!ready(m)) this.ev.notify(m, `${s.name} abriu ${bonusName(key)}, mas só entra quem está no porto e tem nível ${def.minLevel}+.`, 'bad');
    }
    if ('ticket' in def.cost) s.stock.bilhete--;
    else s.pieces[key] -= def.cost.pieces;
    this.ev.progress(s);
    return crew;
  }

  /** Usa um Medalhão do Motim no porto de um mar permanente e leva o capitão à Baía do Motim. */
  commandRaid(s: PlayerShip) {
    const m = MAPS.motim;
    if (s.dead || !this.map.persistent || this.map.raid) { this.ev.notify(s, 'O medalhão só vale no porto de um mar aberto.', 'bad'); return; }
    if (!this.inPort(s)) { this.ev.notify(s, `Use o medalhão dentro do porto para partir para ${seaName('motim', 'o')}.`, 'bad'); return; }
    if (s.level < m.minLevel) { this.ev.notify(s, `${seaName('motim', 'O')} é para capitães a partir do nível ${m.minLevel}.`, 'bad'); return; }
    if (s.stock.medalhao <= 0) { this.ev.notify(s, 'Você precisa de um Medalhão do Motim (loja do porto, Loja da Fenda ou almirantes).', 'bad'); return; }
    if (!this.ev.travel) return;
    s.stock.medalhao--;
    this.ev.notify(s, `Medalhão aceito: rumo ${seaName('motim', 'ao')}. A cada ${RAID.quota} amotinados afundados o Capitão Motineiro aparece.`, 'good');
    this.ev.progress(s);
    this.ev.travel(s, 'motim', m.harbor!);
  }

  /** Pedido de entrar (no porto), sair (na expedição) ou cancelar a contagem. */
  commandBonus(s: PlayerShip, action: 'enter' | 'leave' | 'cancel', key: BonusMapKey = 'brumas') {
    if (action === 'cancel') {
      if (s.bonusCd) { s.bonusCd = null; this.ev.notify(s, 'Contagem cancelada.'); }
      return;
    }
    if (s.bonusCd) { this.ev.notify(s, `Contagem em andamento: ${Math.ceil(s.bonusCd.t)}s.`, 'bad'); return; }
    const n = BONUS_RULES.countdown;
    if (action === 'leave') {
      const def = this.bonusDef;
      if (!def || s.dead) return;
      s.bonusCd = { k: 'sair', m: def.key, t: n };
      this.ev.notify(s, `Saindo ${bonusName(def.key, 'do')} em ${n}s.`);
      return;
    }
    const why = this.bonusBlock(s, key);
    if (why) { this.ev.notify(s, why, 'bad'); return; }
    const def = BONUS_MAPS[key];
    s.bonusCd = { k: 'entrar', m: key, t: n };
    this.ev.notify(s, `${def.name}: partida em ${n}s. Fique no porto.`, 'good');
    for (const m of this.partyOf(s)) {
      if (m !== s && this.ships.get(m.id) === m) this.ev.notify(m, `${s.name} parte para ${bonusName(key)} em ${n}s: quem estiver no porto vai junto.`, 'good');
    }
  }

  /** Conta a partida ou a saída. Devolve true se o navio deixou este mar. */
  private tickBonusCd(s: PlayerShip): boolean {
    const c = s.bonusCd!, def = BONUS_MAPS[c.m];
    if (s.dead) { s.bonusCd = null; return false; }
    if (c.k === 'entrar' && !this.inPort(s)) {
      s.bonusCd = null;
      this.ev.notify(s, `Você saiu do porto: a partida para ${bonusName(c.m)} foi cancelada.`, 'bad');
      return false;
    }
    c.t -= DT;
    if (c.t > 0) return false;
    s.bonusCd = null;
    if (c.k === 'sair') {
      this.ev.notify(s, `Você deixou ${bonusName(c.m)}.`);
      this.ev.exit?.(s);
      return true;
    }
    const crew = this.bonusCrew(s, c.m);
    if (!crew || !this.ev.enterBonus) return false;
    this.ev.enterBonus(s, crew, c.m);
    return true;
  }

  /** Começa a expedição com estes capitães (já presos a este mar). */
  startRun(crew: PlayerShip[]) {
    const def = this.bonusDef!;
    this.run = { wave: 0, st: 'pausa', next: 5, t: def.timeLimit, crew: new Set(crew.map((s) => s.id)),
      scale: 1 + BONUS_RULES.hpPerExtra * (crew.length - 1), endT: 0 };
    for (const s of crew) {
      this.ev.notify(s, `${def.name}: ${def.waves.length} ondas e um baú no fim. Vocês têm ${def.timeLimit / 60} minutos.`, 'good');
    }
  }

  private crewHere() {
    return [...this.ships.values()].filter((o): o is PlayerShip => o.kind === 'player');
  }

  private tickRun() {
    const r = this.run;
    if (!r) return;
    const def = this.bonusDef!, crew = this.crewHere();
    if (r.st === 'vitoria' || r.st === 'derrota') {
      r.endT -= DT;
      if (r.endT <= 0) { r.endT = Infinity; for (const p of crew) this.ev.exit?.(p); }
      return;
    }
    r.t -= DT;
    if (r.t <= 0) { this.endRun(false, `O tempo acabou: ${bonusName(def.key)} engoliu a expedição.`); return; }
    if (!crew.some((p) => !p.dead)) { this.endRun(false, `Toda a frota afundou ${bonusName(def.key, 'no')}.`); return; }
    if (r.st === 'pausa') {
      r.next -= DT;
      if (r.next <= 0) this.spawnWave();
    } else if (![...this.ships.values()].some((o) => o.kind === 'npc' && !o.dead)) {
      if (r.wave >= def.waves.length) { this.endRun(true); return; }
      r.st = 'pausa'; r.next = BONUS_RULES.pause;
      const wc = def.waveCoin;
      for (const p of crew) {
        const got = wc && !p.dead ? ` +${this.addCoins(p, wc.key, wc.n)}.` : '';
        this.ev.notify(p, `Onda ${r.wave} vencida!${got} A próxima vem em ${BONUS_RULES.pause}s.`, 'good');
        if (got) this.ev.progress(p);
      }
    }
  }

  private spawnWave() {
    const r = this.run!, def = this.bonusDef!;
    r.wave++; r.st = 'onda';
    const wave = def.waves[r.wave - 1]!, c = this.map.spawn;
    for (const [type, n] of wave.monsters) {
      for (let i = 0; i < n; i++) {
        let p = { x: c.x + 800, y: c.y };
        for (let k = 0; k < 50; k++) { // em volta do centro, fora dos rochedos
          const a = rand(0, Math.PI * 2), d = rand(700, 1000);
          const q = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
          if (q.x < 120 || q.y < 120 || q.x > this.map.w - 120 || q.y > this.map.h - 120) continue;
          if (this.map.islands.some((is) => dist(q, is) < is.r + 60)) continue;
          p = q; break;
        }
        const m = this.spawnMonster(type, p);
        m.hp = m.maxHp = Math.round(m.def.hp * r.scale);
      }
    }
    for (const p of this.crewHere()) this.ev.notify(p, `Onda ${r.wave}/${def.waves.length}: ${wave.name}.`, 'bad');
  }

  /** Fim da expedição. Vitória: cada capitão presente abre o baú. */
  private endRun(win: boolean, text?: string) {
    const r = this.run!, def = this.bonusDef!;
    r.st = win ? 'vitoria' : 'derrota';
    r.endT = BONUS_RULES.exitDelay;
    for (const o of [...this.ships.values()]) if (o.kind === 'npc') this.removeShip(o.id);
    for (const p of this.crewHere()) {
      p.bonusCd = null;
      if (!win) { this.ev.notify(p, `${text ?? 'A expedição falhou.'} Voltando ao porto.`, 'bad'); continue; }
      const c = def.chest, gold = Math.floor(rand(c.gold[0], c.gold[1] + 1)), xp = Math.floor(rand(c.xp[0], c.xp[1] + 1));
      p.gold += gold;
      const parts = [`${gold} de ouro`, `${xp} XP`];
      for (const drop of c.items) {
        if (Math.random() >= drop.chance) continue;
        const qty = Math.min(Math.floor(rand(drop.min, drop.max + 1)), MAX_STOCK - p.stock[drop.item]);
        if (qty <= 0) continue;
        p.stock[drop.item] += qty;
        parts.push(`${qty} ${STOCK_NAME[drop.item][qty === 1 ? 0 : 1]}`);
      }
      parts.push(this.addPearls(p, Math.floor(rand(c.pearls[0], c.pearls[1] + 1))));
      parts.push(this.addCrystals(p, c.crystals));
      for (let i = 0; i < 2; i++) { const gem = this.randomGem(p, i === 0 ? 2 : 1); if (gem) parts.push(gem); }
      if (c.coins) parts.push(this.addCoins(p, c.coins.key, Math.floor(rand(c.coins.n[0], c.coins.n[1] + 1))));
      const dz: DesignKey | null = def.key === 'abismo' ? 'abismo' : def.key === 'fenda' ? 'brasa' : null;
      if (dz && Math.random() < DESIGN_DROP[dz as keyof typeof DESIGN_DROP]) { const got = this.addDesign(p, dz); if (got) parts.push(got); }
      this.ev.notify(p, `${def.win} Baú: ${parts.join(', ')}.`, 'good');
      this.ev.score?.(p, LEAGUE.brumas);
      this.bumpAch(p, 'expedicoes');
      this.gainXp(p, xp);
      this.ev.progress(p);
    }
  }

  /** Placar da expedição para o cliente. */
  runSnap(): RunSnap | undefined {
    const r = this.run, def = this.bonusDef;
    if (!r || !def) return undefined;
    const wave = def.waves[Math.max(0, r.wave - 1)]!;
    return { k: def.key, wave: r.wave, waves: def.waves.length, name: r.wave ? wave.name : 'Preparem-se',
      left: [...this.ships.values()].filter((o) => o.kind === 'npc' && !o.dead).length,
      t: Math.max(0, Math.ceil(r.t)), next: r.st === 'pausa' ? Math.ceil(r.next) : r.st === 'onda' ? 0 : Math.ceil(r.endT), st: r.st };
  }

  /** Compra no mercado regional: só no porto do mar dono da moeda. */
  commandRegion(s: PlayerShip, offer: unknown) {
    if (!isRegionOfferKey(offer)) return;
    const o = REGION_SHOP[offer];
    if (!this.inPort(s) || (this.map.coin !== o.coin && !COINS[o.coin].anyPort)) { this.ev.notify(s, `Esse mercado fica no porto do ${MAPS[COINS[o.coin].sea].name}.`, 'bad'); return; }
    const sk = seasonOfCoin(o.coin);
    if (sk && this.shared.season !== sk) { this.ev.notify(s, `O ${COINS[o.coin].shop} só abre durante ${SEASONS[sk].name}.`, 'bad'); return; }
    if (s.coins[o.coin] < o.price) { this.ev.notify(s, `Faltam ${coinName(o.coin, o.price - s.coins[o.coin])}.`, 'bad'); return; }
    const g = o.give;
    for (const [k, n] of Object.entries(g.stock ?? {}) as [StockKey, number][]) {
      if (s.stock[k] + n > MAX_STOCK) { this.ev.notify(s, 'Porão cheio para esse item.', 'bad'); return; }
    }
    for (const [k, n] of Object.entries(g.pieces ?? {}) as [BonusMapKey, number][]) {
      if (s.pieces[k] + n > MAX_PIECES) { this.ev.notify(s, 'Você já tem peças demais desse mapa.', 'bad'); return; }
    }
    if (g.design && s.designs.owned.includes(g.design)) { this.ev.notify(s, `Você já tem o design ${DESIGNS[g.design].name}.`, 'bad'); return; }
    s.coins[o.coin] -= o.price;
    if (g.design) this.addDesign(s, g.design);
    for (const [k, n] of Object.entries(g.stock ?? {}) as [StockKey, number][]) s.stock[k] += n;
    for (const [k, n] of Object.entries(g.pieces ?? {}) as [BonusMapKey, number][]) s.pieces[k] += n;
    if (g.crystals) this.addCrystals(s, g.crystals);
    if (g.pearls) this.addPearls(s, g.pearls);
    this.ev.notify(s, `Mercado das Cinzas: ${o.name} por ${coinName(o.coin, o.price)}.`, 'good');
    this.ev.progress(s);
  }

  /** Navios das expedições: vagam e só revidam; miram quem mais os feriu (a postura de cerco atrai). */
  private arenaThink(s: NpcShip) {
    let target: PlayerShip | undefined, threat = -1;
    for (const id of s.dmgBy.keys()) {
      const o = this.ships.get(id);
      if (!this.foeOf(s, o)) continue;
      const t = s.dmgBy.get(id)! * (o.siegeT > 0 ? BONUS_RULES.siegeThreat : 1);
      if (t > threat) { threat = t; target = o; }
    }
    s.targetId = target?.id ?? null;
    if (!target) { this.roam(s); return; }
    s.roaming = false; s.wanderT = 0;
    const d = dist(s, target);
    if (d > s.def.range * 0.8) { s.destX = target.x; s.destY = target.y; } else s.destX = s.destY = null;
    if (d < s.def.range && s.cooldown <= 0) {
      this.fire(s, target, s.def.burns ? 'brasa' : 'ferro', s.def.dmg * BONUS_RULES.dmgMul);
      s.cooldown = s.def.cooldown;
    }
  }

  // ---------- grupo de caça ----------

  /** Capitães do grupo de `s` (só ele, se estiver sozinho). */
  partyOf(s: PlayerShip): PlayerShip[] {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (!party) return [s];
    return party.members.map((id) => this.shared.players.get(id)).filter((o): o is PlayerShip => o?.kind === 'player');
  }
  /** `o` é do mesmo grupo que o capitão `ownerId`? */
  private allyOf(ownerId: number, o: Ship) {
    const owner = this.shared.players.get(ownerId);
    if (owner?.kind !== 'player' || o.kind !== 'player') return false;
    const rel = this.shared.clanRel(owner.clanId, o.clanId);
    return (owner.partyId != null && owner.partyId === o.partyId) || rel === 'mesmo' || rel === 'alianca';
  }
  /** Regras de PvP mais a do grupo: companheiro não se ataca. */
  private pvpWhy(att: PlayerShip, vic: PlayerShip, from: Vec = att) {
    if (att.partyId != null && att.partyId === vic.partyId) return `${vic.name} é do seu grupo.`;
    const rel = this.shared.clanRel(att.clanId, vic.clanId);
    if (rel === 'mesmo') return `${vic.name} é do seu clã.`;
    if (rel === 'alianca') return `${vic.name} é de um clã aliado.`;
    if (rel === 'pacto') return `${vic.name} é de um clã com quem vocês têm pacto de não agressão.`;
    if (rel === 'guerra') { // clãs em guerra se enfrentam até nas Águas Calmas (o porto continua protegido)
      if (this.map.key !== 'principal' && !this.map.pvp) return 'Aqui capitães não se enfrentam.';
      return pvpBlock({ ...att, x: -1e5, y: -1e5 }, { ...vic, x: -1e5, y: -1e5 });
    }
    if (this.map.key === 'principal') return pvpBlock(att, vic, from);
    if (!this.map.pvp) return 'Aqui capitães não se enfrentam.';
    // nos outros mares só o nível protege (o porto já protege à parte)
    return pvpBlock({ ...att, x: -1e5, y: -1e5 }, { ...vic, x: -1e5, y: -1e5 });
  }
  private tellParty(partyId: number, text: string, kind?: 'bad' | 'good', except?: PlayerShip) {
    const party = this.shared.parties.get(partyId);
    if (!party) return;
    for (const id of party.members) {
      const m = this.shared.players.get(id);
      if (m?.kind === 'player' && m !== except) this.ev.notify(m, text, kind);
    }
  }

  commandPartyInvite(s: PlayerShip, targetId: number) {
    const t = this.ships.get(targetId);
    if (!t || t.kind !== 'player' || t === s) return;
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (party && party.leader !== s.id) { this.ev.notify(s, 'Só o líder do grupo pode convidar.', 'bad'); return; }
    if (t.partyId != null && t.partyId === s.partyId) { this.ev.notify(s, `${t.name} já está no seu grupo.`); return; }
    if (t.partyId != null) { this.ev.notify(s, `${t.name} já está em outro grupo.`, 'bad'); return; }
    if (party && party.members.length >= PARTY.max) { this.ev.notify(s, `O grupo já tem ${PARTY.max} capitães.`, 'bad'); return; }
    const mine = this.shared.invites.get(t.id) ?? new Map<number, number>();
    if ((mine.get(s.id) ?? 0) > this.time) { this.ev.notify(s, `Convite para ${t.name} ainda aguardando resposta.`); return; }
    mine.set(s.id, this.time + PARTY.inviteTtl);
    this.shared.invites.set(t.id, mine);
    this.ev.to(t, { type: 'partyInvite', from: s.id, name: s.name });
    this.ev.notify(s, `Convite enviado para ${t.name}.`);
  }

  commandPartyAnswer(s: PlayerShip, fromId: number, accept: boolean) {
    const mine = this.shared.invites.get(s.id), until = mine?.get(fromId);
    mine?.delete(fromId);
    const from = this.shared.players.get(fromId);
    if (until == null || until < this.time || !from || from.kind !== 'player') {
      if (accept) this.ev.notify(s, 'O convite venceu.', 'bad');
      return;
    }
    if (!accept) { this.ev.notify(from, `${s.name} recusou o convite.`); return; }
    if (s.partyId != null) { this.ev.notify(s, 'Saia do seu grupo antes de entrar em outro.', 'bad'); return; }
    let party = from.partyId != null ? this.shared.parties.get(from.partyId) : undefined;
    if (party && party.leader !== from.id) { this.ev.notify(s, 'Quem convidou não lidera mais o grupo.', 'bad'); return; }
    if (party && party.members.length >= PARTY.max) { this.ev.notify(s, 'O grupo ficou cheio.', 'bad'); return; }
    if (!party) {
      party = { id: this.shared.nextPartyId++, leader: from.id, members: [from.id] };
      this.shared.parties.set(party.id, party);
      from.partyId = party.id;
    }
    party.members.push(s.id);
    s.partyId = party.id;
    this.shared.invites.delete(s.id); // entrou: os outros convites caem
    // companheiros que se miravam param de atirar
    for (const m of this.partyOf(s)) {
      const t = m.targetId != null ? this.shared.players.get(m.targetId) : undefined;
      if (t?.kind === 'player' && t.partyId === party.id) { m.targetId = null; m.attacking = m.chase = false; }
    }
    this.tellParty(party.id, `${s.name} entrou no grupo.`, 'good', s);
    this.ev.notify(s, `Você entrou no grupo de ${from.name}. A recompensa das criaturas é dividida entre quem estiver perto.`, 'good');
  }

  commandPartyLeave(s: PlayerShip) {
    if (s.partyId == null) return;
    this.leaveParty(s, 'saiu do grupo');
    this.ev.notify(s, 'Você saiu do grupo.');
  }

  commandPartyKick(s: PlayerShip, id: number) {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    const t = this.shared.players.get(id);
    if (!party || party.leader !== s.id || !t || t.kind !== 'player' || t.partyId !== party.id || t === s) return;
    this.leaveParty(t, 'foi retirado do grupo');
    this.ev.notify(t, `${s.name} tirou você do grupo.`, 'bad');
  }

  private leaveParty(s: PlayerShip, why: string) {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    s.partyId = null;
    if (!party) return;
    party.members = party.members.filter((id) => id !== s.id);
    if (party.members.length <= 1) { // sozinho não é grupo
      for (const id of party.members) {
        const m = this.shared.players.get(id);
        if (m?.kind === 'player') { m.partyId = null; this.ev.notify(m, `${s.name} ${why}. O grupo se desfez.`); }
      }
      this.shared.parties.delete(party.id);
      return;
    }
    let text = `${s.name} ${why}.`;
    if (party.leader === s.id) {
      party.leader = party.members[0]!;
      text += ` ${this.shared.players.get(party.leader)?.name ?? '?'} agora lidera o grupo.`;
    }
    this.tellParty(party.id, text);
  }

  /** O grupo de `s` como o cliente vê (undefined fora de grupo). */
  partySnap(s: PlayerShip): PartyMember[] | undefined {
    const party = s.partyId != null ? this.shared.parties.get(s.partyId) : undefined;
    if (!party) return undefined;
    return this.partyOf(s).map((m) => ({ id: m.id, n: m.name, c: m.color, lv: m.level, hp: Math.ceil(m.hp), mhp: m.maxHp,
      x: Math.round(m.x), y: Math.round(m.y), lead: m.id === party.leader ? 1 : 0, d: m.dead ? 1 : 0, ...(this.ships.get(m.id) === m ? {} : { o: 1 as const }) }));
  }

  /** Abate de capitão: recompensa pelo nível da vítima, uma vez a cada PVP.repeatCooldown pelo mesmo adversário. */
  private rewardPvp(killer: PlayerShip, victim: PlayerShip) {
    const key = `${killer.accountId}:${victim.accountId}`, last = this.pvpRecent.get(key);
    this.ev.notify(victim, `Você foi afundado pelo capitão ${killer.name}.`, 'bad');
    if (last != null && this.time - last < PVP.repeatCooldown) {
      this.ev.notify(killer, `Você afundou ${victim.name} de novo. Sem recompensa por enquanto (${Math.ceil((PVP.repeatCooldown - (this.time - last)) / 60)} min).`);
      return;
    }
    this.pvpRecent.set(key, this.time);
    const r = pvpReward(victim.level);
    killer.gold += r.gold;
    killer.pvpKills++;
    this.checkAch(killer);
    this.ev.score?.(killer, LEAGUE.pvp(victim.level));
    this.ev.notify(killer, `Você afundou o capitão ${victim.name}: ${r.gold} de ouro, ${r.xp} XP.`, 'good');
    this.gainXp(killer, r.xp);
    this.ev.progress(killer);
  }

  /**
   * Recompensa de uma criatura. Normal: tudo para quem afundou (ou, se ninguém, para quem mais bateu).
   * Chefão: ouro e XP divididos pelo dano de cada um (mínimo BOSS_SHARE_MIN), e cada um rola o saque.
   */
  private rewardMonster(s: NpcShip, killer: PlayerShip | undefined, boarded = false) {
    const def = s.def;
    const shares = new Map<PlayerShip, number>();
    /** quem rola o saque (no chefão, todos) */
    let looter: PlayerShip | null = null;
    const present = (id: number) => { const p = this.ships.get(id); return p?.kind === 'player' ? p : undefined; };
    if (splitReward(def)) {
      const total = [...s.dmgBy.values()].reduce((a, b) => a + b, 0);
      for (const [id, dmg] of s.dmgBy) {
        const p = present(id);
        if (p && total > 0 && dmg / total >= BOSS_SHARE_MIN) shares.set(p, dmg);
      }
      const sum = [...shares.values()].reduce((a, b) => a + b, 0);
      for (const [p, dmg] of shares) shares.set(p, dmg / sum);
    } else {
      let who = killer;
      if (!who) {
        const top = [...s.dmgBy].sort((a, b) => b[1] - a[1])[0];
        who = top ? present(top[0]) : undefined;
      }
      if (who) {
        // grupo: quem está perto divide, com bônus por companheiro
        const crew = this.partyOf(who).filter((p) => !p.dead && this.ships.get(p.id) === p && dist(p, s) <= PARTY.shareRange);
        const each = partyShare(crew.length);
        for (const p of crew) shares.set(p, each);
        looter = who;
      }
    }
    const mul = boarded ? BOARD.bonus : 1; // navio tomado: o porão inteiro
    const gold = Math.floor(rand(def.gold[0], def.gold[1] + 1) * mul * this.shared.goldMul);
    const xp = Math.floor(rand(def.xp[0], def.xp[1] + 1) * mul);
    // almirante: o módulo raro vai para quem mais bateu
    const top = def.admiral ? [...shares].sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;
    for (const [p, share] of shares) {
      const g = Math.max(1, Math.round(gold * share * (1 + p.bonus.gold))), x = Math.max(1, Math.round(xp * share * (1 + p.bonus.xp)));
      const tax = this.shared.clanTax?.(p.accountId, g) ?? 0;
      p.gold += g - tax;
      const parts = [`${g - tax} de ouro${tax ? ` (+${tax} ao cofre do clã)` : ''}`, `${x} XP`];
      for (const drop of boarded ? [...def.loot, ...def.loot] : def.loot) {
        if (looter && p !== looter) break;
        if (Math.random() >= drop.chance * (1 + p.bonus.loot)) continue;
        const qty = Math.min(Math.floor(rand(drop.min, drop.max + 1)), MAX_STOCK - p.stock[drop.item]);
        if (qty <= 0) continue;
        p.stock[drop.item] += qty;
        parts.push(`${qty} ${STOCK_NAME[drop.item][qty === 1 ? 0 : 1]}`);
      }
      if (def.pearls) parts.push(this.addPearls(p, Math.floor(rand(def.pearls[0], def.pearls[1] + 1))));
      const coin = MAPS[def.sea ?? this.map.key].coin;
      const prey = def.element ? factionHunting(def.element) : null;
      const coinMul = (boarded ? 2 : 1) * (prey ? 1 + REP.coin[repTier(p.rep[prey] ?? 0)] : 1);
      if (def.coin && coin) parts.push(this.addCoins(p, coin, Math.floor(rand(def.coin[0], def.coin[1] + 1) * coinMul)));
      if (prey) parts.push(this.addRep(p, prey, REP.perKill(def.level)));
      // fichas de festa: o Kraken paga a todos; na Maré Dourada, às vezes, quem saqueia
      if (def.season && this.shared.season) parts.push(this.addCoins(p, SEASONS[this.shared.season].coin, Math.floor(rand(SEASON.boss[0], SEASON.boss[1] + 1))));
      else if (def.event) parts.push(this.addCoins(p, 'ficha', Math.floor(rand(FESTA.kraken[0], FESTA.kraken[1] + 1))));
      else if (this.shared.goldMul > 1 && p === looter && !def.fort && Math.random() < FESTA.tide) parts.push(this.addCoins(p, 'ficha', 1));
      // temporada: quem saqueia pode levar a moeda dela (mais chance nas presas de nível alto)
      if (this.shared.season && !def.season && !def.fort && p === looter && Math.random() < SEASON.drop + SEASON.dropPerLevel * def.level)
        parts.push(this.addCoins(p, SEASONS[this.shared.season].coin, 1 + Math.floor(def.level / 20)));
      if (def.season && this.shared.season && Math.random() < 0.1) { const got = this.addDesign(p, SEASONS[this.shared.season].design); if (got) parts.push(got); }
      if (splitReward(def)) parts.push(this.addCrystals(p, Math.floor(rand(CRYSTAL.boss[0], CRYSTAL.boss[1] + 1))));
      else if (p === looter && !def.fort && Math.random() < (def.pirate ? CRYSTAL.pirate * (boarded ? 2 : 1) : CRYSTAL.creature(def.level))) parts.push(this.addCrystals(p, 1));
      { // gemas: chefões e almirantes dão uma a cada um; o resto, às vezes, a quem saqueia
        const gem = splitReward(def) ? this.randomGem(p, Math.random() < 0.3 ? 2 : 1)
          : p === looter && !def.fort && Math.random() < (def.pirate ? GEM.pirate : GEM.creature(def.level)) ? this.randomGem(p, 1) : null;
        if (gem) parts.push(gem);
      }
      if (p === looter && def.pirate && !def.admiral) { // pirata comum: às vezes uma pérola ou um módulo
        if (Math.random() < PIRATE_PEARL * (boarded ? 2 : 1)) parts.push(this.addPearls(p, 1));
        if (Math.random() < PIRATE_MODULE * (boarded ? 2 : 1)) {
          const common = MODULE_KEYS.filter((k) => !MODULES[k].rare), got = this.addModule(p, common[Math.floor(Math.random() * common.length)]!);
          if (got) parts.push(got);
        }
      }
      if (def.admiral && Math.random() < RAID.medalDrop && p.stock.medalhao < MAX_STOCK) { p.stock.medalhao++; parts.push('1 Medalhão do Motim'); }
      { // designs: o superchefe do raide (garantido para quem mais bateu) e os almirantes
        const dz: DesignKey | null = s.type === 'rei_motim' ? 'motim' : def.admiral ? 'capitania' : null;
        const best = [...shares].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (dz && (Math.random() < DESIGN_DROP[dz as keyof typeof DESIGN_DROP] || (dz === 'motim' && p === best))) { const got = this.addDesign(p, dz); if (got) parts.push(got); }
      }
      if (p === top) {
        const rare = MODULE_KEYS.filter((k) => MODULES[k].rare), got = this.addModule(p, rare[Math.floor(Math.random() * rare.length)]!);
        if (got) parts.push(got);
      }
      this.ev.notify(p, `${p === looter || !looter ? (boarded && p === looter ? 'Porão tomado' : 'Saque') : 'Parte do grupo'}: ${parts.join(', ')}.`, 'good');
      this.missionProgress(p, s);
      if (!def.fort) this.bumpAch(p, def.admiral ? 'almirantes' : def.boss || def.event ? 'chefoes' : def.pirate ? 'piratas' : 'criaturas');
      this.ev.score?.(p, splitReward(def) ? LEAGUE.boss : LEAGUE.creature(def));
      this.gainXp(p, x); // depois do saque, para o aviso de nível novo aparecer por último
      this.ev.progress(p);
    }
    if (splitReward(def)) {
      const who = [...shares.keys()].map((p) => p.name);
      this.ev.broadcast({ type: 'announce', kind: 'good',
        text: who.length ? `O ${def.name} afundou! Glória a ${who.join(', ')}.` : `O ${def.name} afundou.` });
    }
    s.dmgBy.clear();
  }

  private gainXp(s: PlayerShip, amount: number) {
    const before = levelForXp(s.xp);
    s.xp += amount;
    if (s.clanId != null && amount > 0) this.ev.clanXp?.(s, amount);
    const lvl = playerLevel(s.xp, s.missions.done), cap = levelCap(s.missions.done);
    if (before <= cap && levelForXp(s.xp) > cap) { // chegou no teto: avisa uma vez
      this.ev.notify(s, `Você já tem experiência para passar do nível ${cap}, mas precisa da Prova de capitão. Pegue no quadro de missões do porto. A experiência fica guardada.`, 'bad');
    }
    if (lvl === s.level) return;
    s.level = lvl;
    this.refreshStats(s);
    this.ev.notify(s, `Nível ${lvl}! O casco ficou mais resistente (${s.maxHp}).`, 'good');
    this.checkAch(s);
  }

  private respawn(s: Ship) {
    s.dead = false; s.hp = s.kind === 'player' ? Math.ceil(s.maxHp * RESPAWN_HP) : s.maxHp; s.slowT = s.burnT = s.poisonT = s.freezeT = 0; s.vx = s.vy = 0;
    if (s.kind === 'player') { Object.assign(s, this.harborSpawn()); s.ward = s.maxWard; this.ev.near(s, { type: 'tele', x: Math.round(s.x), y: Math.round(s.y) }); }
    else {
      const p = this.freeSpot(s.def);
      s.x = p.x; s.y = p.y; s.dmgBy.clear(); s.heldT = 0; s.destX = s.destY = null; s.wanderT = 0; s.roaming = false; s.calmT = 0;
    }
  }

  // ---------- serialização ----------
  /** Como o navio vai no snapshot (fortes levam dono e trégua). */
  pack = (s: Ship): ShipSnap => {
    const f = this.fortOf(s);
    if (f) return { ...World.pack(s), fo: 1, ...(f.tower ? { tw: f.tower, twl: f.towerLvl } : {}), ...(f.owner != null ? { ci: f.owner, cl: f.ownerTag ?? '', c: f.ownerColor ?? '#ccc' } : {}), ...(f.shieldT > 0 ? { sh: 1 as const } : {}) };
    return World.pack(s);
  };
  static pack(s: Ship): ShipSnap {
    return {
      id: s.id, k: s.kind === 'npc' ? 1 : 0, m: s.model, n: s.name,
      x: Math.round(s.x), y: Math.round(s.y), a: +s.angle.toFixed(2),
      hp: Math.ceil(s.hp), mhp: s.maxHp, d: s.dead ? 1 : 0,
      sl: s.slowT > 0 ? 1 : 0, br: s.burnT > 0 ? 1 : 0,
      ...(s.freezeT > 0 ? { fz: 1 as const } : {}), ...(s.poisonT > 0 ? { pz: 1 as const } : {}), ...(s.kind === 'player' && s.smokeT > 0 ? { sm: 1 as const } : {}),
      ...(s.kind === 'player' ? { c: s.color, ...(s.designs.on ? { dz: s.designs.on } : {}), lv: s.level, ...(s.ach.title ? { ti: achDef(s.ach.title).title } : {}), ...(s.ws.on ? { pe: s.ws.on } : {}), ...(s.div ? { dv: s.div } : {}), wd: Math.ceil(s.ward), mwd: s.maxWard, ...(s.shieldT > 0 ? { sh: 1 as const } : {}), ...(s.repairing ? { rp: 1 as const } : {}), ...(s.siegeT > 0 ? { sg: 1 as const } : {}), ...(s.rallyT > 0 ? { ry: 1 as const } : {}), ...(s.clanId != null ? { ci: s.clanId, cl: s.clanTag ?? '' } : {}) } : { lv: s.def.level, ...(s.merc ? { c: s.merc.color, cl: s.merc.tag, mc: 1 as const } : s.def.pirate ? { c: s.def.pirate.color } : {}), ...(splitReward(s.def) ? { b: 1 as const } : {}) }),
    };
  }

  static distance = dist;
}
