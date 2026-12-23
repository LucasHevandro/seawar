// Mensagens trocadas pelo WebSocket (/ws). Todas em JSON com campo `type`.
import type { HarpoonKey } from './hunt.ts';
import type { CauldronPrize } from './cauldron.ts';
import type { PartyMember } from './party.ts';
import type { ClanListEntry, ClanSnap, FortKey, FortOwner, PerkKey, TowerKey } from './clan.ts';
import type { DivisionKey, EventsSnap, LeagueSnap, LeagueStanding } from './league.ts';
import type { MapKey, Passage } from './maps.ts';
import type { BonusMapKey, Pieces, RunSnap } from './bonus.ts';
import type { Coins, RegionOfferKey } from './regions.ts';
import type { AchKey, AchState } from './achievements.ts';
import type { GemId, GemKey, PetKey, Workshop } from './workshop.ts';
import type { Rep } from './factions.ts';
import type { AvatarKey, EquipCat } from './perfil.ts';
import type { MarketSnap, MarketSort } from './market.ts';
import type { CaptainKey, CrewState, DesignKey, DesignState, ExpeditionKey } from './trophies.ts';
import type { PresetState, SkillKey, SkillState } from './progression.ts';
import type { CannonKey } from './canhoes.ts';
import type { ExtId, GearState } from './gear.ts';
import type { CastleKey, ModuleKey } from './castelos.ts';
import type { RigKey } from './aparelho.ts';
import type { Focus, MissionKey, MissionState } from './missions.ts';
import type { AmmoDef, AmmoKey, Circle, ItemCooldowns, PassiveKey, ShipModelKey, UseKey, Stock, StockKey } from './constants.ts';

// ---------- cliente -> servidor ----------
/** Canais do chat: geral (todos os mares), mapa (só este mar), grupo, clã e privado. */
export type ChatChannel = 'mapa' | 'grupo' | 'cla' | 'privado';

export type ClientMsg =
  | { type: 'auth'; token: string; build?: string }                 // primeira mensagem obrigatória
  | { type: 'move'; x: number; y: number }
  | { type: 'target'; id: number | null }
  | { type: 'stop' }                              // para o navio onde está (ao começar a sair do jogo)
  | { type: 'ammo'; ammo: AmmoKey }
  | { type: 'harpoon'; key: HarpoonKey } // tipo de arpão em uso
  | { type: 'attack'; on: boolean }               // liga/desliga os disparos no alvo atual
  | { type: 'repair' }                            // começa a reparar (parado e fora de combate)
  | { type: 'buy'; item: StockKey; packs: number }   // loja
  | { type: 'use'; item: UseKey }                    // consumível da barra (kit, mina, foguete, escudo, amuleto, fumaça, gelo)
  | { type: 'passive'; item: PassiveKey; on: boolean } // pólvora e placas: liga/desliga
  | { type: 'gear'; action: 'cannonUp'; key: CannonKey }          // sobe o nível de todos os canhões do tipo
  | { type: 'gear'; action: 'cannonMelt'; key: CannonKey; n: number } // desmancha canhões guardados em sucata
  | { type: 'gear'; action: 'extBuy' | 'extUp'; key: ExtId; n: number } // compra extensões ou sobe um nível delas
  | { type: 'gear'; action: 'rigUp'; key: RigKey } // compra uma peça do aparelho ou sobe um nível dela
  | { type: 'preset'; action: 'new'; name?: string }                       // predefinição nova, com o que está no navio
  | { type: 'preset'; action: 'use' | 'delete'; slot: number }              // usar: só fora de combate
  | { type: 'preset'; action: 'rename'; slot: number; name: string }
  | { type: 'equip'; action: 'add' | 'remove'; cat: EquipCat; id: string; n?: number }  // equipar ou guardar uma peça (fora de combate)
  | { type: 'equip'; action: 'fill' | 'clear'; cat: EquipCat }              // enche ou esvazia a categoria
  | { type: 'equip'; action: 'clearAll' }
  | { type: 'equip'; action: 'crew'; id: 'marujo' | 'sabre'; n: number | null } // quantos piratas embarcam (null = todos os que couberem)
  | { type: 'castle'; action: 'open'; castle: CastleKey; slot: number }               // abre um nicho (pérolas)
  | { type: 'castle'; action: 'up'; castle: CastleKey; slot: number; to: number }     // sobe o nicho até o nível (pérolas)
  | { type: 'castle'; action: 'mod'; mod: ModuleKey }                                 // compra o módulo ou sobe um nível dele (ouro)
  | { type: 'castle'; action: 'fit'; castle: CastleKey; slot: number; mod: ModuleKey | null } // põe ou tira (fora de combate)
  | { type: 'castle'; action: 'fill'; castle: CastleKey }                             // enche o castelo com os melhores
  | { type: 'equip'; action: 'slots'; gun: number; ext: number } // compra encaixes extras
  | { type: 'profile'; avatar?: AvatarKey; fav?: DesignKey }                // retrato, ou marca/desmarca um design favorito
  | { type: 'rename'; name: string }                                        // troca o nome do capitão (também o de entrada)
  | { type: 'buyShip'; model: ShipModelKey }          // estaleiro: compra e já assume o navio
  | { type: 'switchShip'; model: ShipModelKey }       // estaleiro: troca por um navio já comprado
  | { type: 'mission'; action: 'accept' | 'claim' | 'abandon'; id: MissionKey } // quadro de missões
  | { type: 'focus'; id: Focus }                      // objetivo em destaque (a seta o segue)
  | { type: 'tutor'; on: boolean }                     // primeiros passos: pular ou retomar
  | { type: 'chat'; text: string; ch?: ChatChannel; to?: string }        // to: nome do capitão (privado)
  | { type: 'party'; action: 'invite' | 'kick'; id: number }
  | { type: 'party'; action: 'accept' | 'decline'; from: number }
  | { type: 'party'; action: 'leave' }
  | { type: 'cannon'; key: CannonKey; n: number }                          // compra canhões (o que couber já vai para o navio)
  /** abrir um mapa bônus (sem key = Mar das Brumas) ou sair dele; os dois com contagem */
  | { type: 'bonus'; action: 'enter' | 'leave' | 'cancel'; key?: BonusMapKey }
  | { type: 'raid' }                                   // usa um Medalhão do Motim
  /** compra no mercado regional (paga em moeda do mar) */
  | { type: 'region'; offer: RegionOfferKey }
  | { type: 'title'; key: AchKey | null }
  | { type: 'crew'; action: 'recruit' | 'collect'; key: CaptainKey }        // Liga de Capitães
  | { type: 'crew'; action: 'send'; key: CaptainKey; exp: ExpeditionKey }
  | { type: 'design'; key: DesignKey | null }                                // visual do navio
  | { type: 'cauldron'; n: 1 | 10 }                                          // Caldeirão das Marés: um lance ou dez
  | { type: 'regatta'; action: 'start' | 'stop' }                            // Regata das Boias: larga do meio do Mar do Farol ou desiste
  // oficina
  | { type: 'oficina'; action: 'gemBuy'; gem: GemKey; n?: number }
  | { type: 'oficina'; action: 'gemFuse'; id: GemId; n?: number }
  | { type: 'oficina'; action: 'gemFit'; slot: number; id: GemId }
  | { type: 'oficina'; action: 'gemUnfit'; slot: number }
  | { type: 'oficina'; action: 'petBuy' | 'petUse'; pet: PetKey }
  | { type: 'oficina'; action: 'petOff' }
  | { type: 'cross' }                               // encostado na borda: viaja para o mar vizinho
  | { type: 'board' }                              // lança os ganchos no navio pirata alvo
  | { type: 'skill'; key: SkillKey; n: number }          // compra pontos de um talento
  // ---------- clã ----------
  | { type: 'clan'; action: 'create'; name: string; tag: string; color: number }
  | { type: 'clan'; action: 'invite'; name: string }                // capitão online, pelo nome
  | { type: 'clan'; action: 'accept' | 'decline' }                  // responde ao convite recebido
  | { type: 'clan'; action: 'leave' | 'disband' }
  | { type: 'clan'; action: 'kick' | 'promote' | 'demote' | 'lead'; member: number } // conta do membro
  | { type: 'clan'; action: 'deposit' | 'withdraw'; gold: number; pearls: number; /** só no saque */ dobrao?: number }
  | { type: 'clan'; action: 'motd'; text: string }
  | { type: 'clan'; action: 'ally' | 'war' | 'peace' | 'unally' | 'pact' | 'unpact'; tag: string } // diplomacia com outro clã
  | { type: 'clan'; action: 'answer'; clan: number; accept: boolean }          // proposta de aliança ou paz
  | { type: 'clan'; action: 'list' }                                           // pede a lista de clãs
  | { type: 'clan'; action: 'perk'; perk: PerkKey }                            // compra o próximo grau do benefício (cofre)
  | { type: 'clan'; action: 'tower'; fort: FortKey; slot: number; tower: TowerKey } // constrói uma torre na ilha do clã (cofre)
  | { type: 'clan'; action: 'towerUp'; fort: FortKey; slot: number }                       // sobe a torre um nível (cofre)
  | { type: 'clan'; action: 'towerUpAll'; fort: FortKey }                                     // sobe um nível em todas as torres que o cofre pagar
  | { type: 'clan'; action: 'tax'; rate: number }                              // imposto do clã (líder)
  | { type: 'clan'; action: 'mercs' }                                          // contrata a frota mercenária (cofre)
  | { type: 'league' }                                                        // pede a tabela da liga
  | { type: 'market'; action: 'list'; q?: string; item?: StockKey; sort?: MarketSort; page?: number } // mercado dos capitães
  | { type: 'market'; action: 'collect' }
  | { type: 'market'; action: 'sell'; item: StockKey; qty: number; price: number }
  | { type: 'market'; action: 'buy' | 'cancel'; id: number };

// ---------- servidor -> cliente ----------
/** Navio/criatura visível (nomes curtos para economizar banda). */
export interface ShipSnap {
  id: number;
  k: 0 | 1;        // 0 = jogador, 1 = NPC
  m: string;       // modelo (chave do sprite)
  n: string;       // nome
  x: number; y: number; a: number;
  hp: number; mhp: number;
  d: 0 | 1;        // afundado
  sl: 0 | 1;       // lento
  br: 0 | 1;       // em chamas
  c?: string;      // cor do jogador
  dz?: DesignKey;  // design do navio
  pr?: RigKey;     // figura de proa no navio
  mc?: 1;          // navio mercenário de clã
  twl?: number;    // nível da torre
  lv?: number;     // nível (criatura ou capitão)
  ti?: string;     // título do capitão
  pe?: PetKey;     // mascote a bordo
  dv?: DivisionKey; // divisão da liga do capitão nesta temporada
  b?: 1;           // chefão ou almirante
  sh?: 1;          // escudo ativo
  gd?: 1;          // protegido: acabou de renascer
  fz?: 1;          // preso no gelo
  sm?: 1;          // coberto de fumaça
  pz?: 1;          // envenenado
  wd?: number; mwd?: number; // Couraça (só capitães)
  ci?: number; cl?: string;   // clã do capitão (ou dono da ilha): id e sigla
  fo?: 1;                     // torre de ilha de clã
  tw?: TowerKey;              // tipo da torre, numa ilha de clã
  rp?: 1;                     // reparando em alto-mar
}

/** Partes do navio que mudam a toda hora; o resto só vai quando muda. */
export const LIVE_SHIP = ['x', 'y', 'a', 'hp', 'd', 'sl', 'br', 'sh', 'gd', 'fz', 'sm', 'pz', 'wd', 'rp'] as const satisfies readonly (keyof ShipSnap)[];
type LiveKey = (typeof LIVE_SHIP)[number];
const LIVE = new Set<string>(LIVE_SHIP);
/** Navio no snapshot: só o id se está igual ao anterior; `r` traz as partes fixas quando são novas para quem recebe. */
export type ShipWire = number | (Pick<ShipSnap, 'id' | 'x' | 'y' | 'a' | 'hp'> & Partial<Pick<ShipSnap, LiveKey>> & { r?: Omit<ShipSnap, LiveKey | 'id'> });

/** Separa o navio nas duas partes, em JSON. Marcas desligadas (0) não viajam. */
export function splitShip(s: ShipSnap): { live: string; rare: string } {
  const live: Record<string, unknown> = { id: s.id }, rare: Record<string, unknown> = {};
  for (const k in s) {
    const v = s[k as keyof ShipSnap];
    if (!LIVE.has(k)) { if (k !== 'id') rare[k] = v; } else if (v || k === 'x' || k === 'y' || k === 'a' || k === 'hp') live[k] = v;
  }
  return { live: JSON.stringify(live), rare: JSON.stringify(rare) };
}
/** Remonta o navio com o que já se sabia dele (null = faltou a parte fixa). */
export function joinShip(w: ShipWire, prev: ShipSnap | undefined): ShipSnap | null {
  if (typeof w === 'number') return prev ?? null;
  const { r, ...live } = w;
  let fixed: Partial<ShipSnap> | undefined = r;
  if (!fixed && prev) { fixed = { ...prev }; for (const k of LIVE_SHIP) delete fixed[k]; }
  return fixed ? { d: 0, sl: 0, br: 0, ...fixed, ...live } as ShipSnap : null;
}

/** Mina na água: [id, x, y, 1 se é sua] */
export type MineSnap = [number, number, number, 0 | 1];

export interface MeSnap {
  id: number;
  gold: number;
  kills: number;
  ammo: AmmoKey;
  target: number | null;
  cd: number;      // recarga restante
  respawn: number; // segundos para voltar (0 = vivo)
  xp: number;      // XP total
  lvl: number;
  rk: number; // força do nível, de 1 a 64 (abordagem e prêmio de PvP)
  att: 0 | 1;      // atacando o alvo
  rep: 0 | 1;      // reparando
  combat: number;  // segundos até poder reparar (0 = fora de combate)
  stock: Stock;    // munição especial e consumíveis
  icd: ItemCooldowns; // segundos até poder usar de novo cada item
  fleet: ShipModelKey[]; // navios comprados
  model: ShipModelKey;   // navio em uso
  ms: MissionState;      // missões em andamento e as de jornada já feitas
  tu?: [number, number]; // onde está a caça mais próxima que o roteiro ou o objetivo em destaque pede
  safe?: number;         // segundos de proteção depois de renascer (ausente = sem proteção)
  pt?: PartyMember[];    // grupo de caça (ausente fora de grupo)
  run?: RunSnap;         // expedição num mapa bônus
  bc?: { k: 'entrar' | 'sair'; m: BonusMapKey; t: number }; // contagem para entrar ou sair de um mapa bônus
  rg?: import('./regatta.ts').RegattaRun; // Regata das Boias em andamento
  co: Coins;             // moedas regionais
  pc: Pieces;            // peças de mapa
  ach: AchState;         // conquistas
  fr: Rep;               // reputação com as facções elementais
  spd: number;           // velocidade máxima do navio agora
  lg: LeagueStanding;    // liga, pontos de elite da carreira e bônus do mês
  cw: CrewState;         // capitães contratados e expedições
  dsn: DesignState;      // designs do navio
  pk: number;            // capitães afundados (com recompensa)
  ws: Workshop;          // oficina: gemas e mascotes
  /** recarga do arpão (s) */
  harp: HarpoonKey;      // tipo de arpão em uso
  hcd: number;           // segundos até o próximo arpão
  bcd: number;           // segundos até poder abordar de novo
  brd?: number;          // abordagem em andamento: segundos restantes
  pearls: number;        // moeda rara
  sk: SkillState;        // talentos
  ps: PresetState;       // predefinições do navio
  lp: number;            // pontos de elite no mês
  pv: PassiveKey[];      // itens passivos ligados
  gear: GearState;       // níveis dos canhões e extensões
  ov?: number;           // sobrecarga: salvas de elite acumuladas (só com canhões soberanos)
  rx: number;            // alcance a mais dos canhões e talentos, somado ao da munição
  bp: number;            // valor de abordagem (nível + marujos + sabres)
}

/** Partes de `me` que podem faltar: ausente = acabou. Vêm em todo snapshot enquanto valem. */
export const OPTIONAL_ME = ['tu', 'safe', 'pt', 'run', 'bc', 'rg', 'brd', 'ov'] as const satisfies readonly (keyof MeSnap)[];
type OptionalMe = (typeof OPTIONAL_ME)[number];
/** Partes grandes de `me` que quase nunca mudam. */
export const RARE_ME = ['stock', 'fleet', 'ms', 'co', 'pc', 'ach', 'fr', 'lg', 'cw', 'dsn', 'ws', 'sk', 'ps', 'gear'] as const satisfies readonly (keyof MeSnap)[];
export type RareMe = (typeof RARE_ME)[number];
/** O que mudou em `me` desde o último snapshot. Fora `id` e as opcionais, o que não vem continua como estava. */
export type MeDelta = Pick<MeSnap, 'id' | OptionalMe> & Partial<Omit<MeSnap, 'id' | OptionalMe>>;

/** Capitão na carta: id, x, y e 1 se é do mesmo clã. */
export type ChartMark = [id: number, x: number, y: number, clan?: 1];
/** Um capitão deste mar, para o ranking (sem dizer onde ele está). */
export interface RankEntry { id: number; n: string; k: number; c: string; pk: number; lv: number }

export interface Welcome {
  type: 'welcome';
  id: number;
  name: string;
  world: { w: number; h: number };
  islands: readonly Circle[];
  /** passagens do mar inicial (os outros mares chegam na mensagem `map`) */
  passages: Passage[];
  ammo: Record<AmmoKey, AmmoDef>;
  acc: AccountInfo;
}
/** Conta: número, quando foi criada e a partir de quando dá para trocar de nome (ms; 0 = já dá). */
export interface AccountInfo { id: number; since: number; rename: number }

export type ServerMsg =
  | Welcome
  | { type: 'auth_error'; reason: string }
  | { type: 'kicked'; reason: string; build?: string } // build: a página é de outra versão, e esta é a publicada
  | { type: 'restart' }                              // o servidor vai reiniciar (atualização)
  | { type: 'renamed'; name: string; acc: AccountInfo }
  /** t: relógio do jogo no servidor (ms simulados), para o cliente mover tudo no ritmo certo */
  | { type: 'snap'; t: number; ships: ShipWire[]; me: MeDelta; mines: MineSnap[]; /** outros capitães na carta */
      mini?: ChartMark[]; /** só quando muda */ rank?: RankEntry[]; online?: number;
      /** posição do chefão vivo (vem junto do minimapa; ausente = nenhum no mar) */
      boss?: [number, number];
      /** baús da Corrida das Pérolas por perto: [id, x, y] */
      chests?: [number, number, number][];
      /** brilhos com peças de mapa por perto: [id, x, y] */
      glints?: [number, number, number][];
      /** destroços por perto: [id, x, y] */
      wrecks?: [number, number, number][] }
  | { type: 'shot'; from: number; to: number; x1: number; y1: number; x2: number; y2: number; flight: number; ammo: AmmoKey }
  /** dmg inclui o que a Couraça segurou (wd); miss = a salva toda errou */
  /** efeito de item: amuleto e fumaça no próprio navio, gelo de `from` em `id` */
  | { type: 'fx'; kind: 'amuleto' | 'fumaca' | 'gelo' | 'kit' | 'escudo'; id: number; from?: number }
  | { type: 'hit'; id: number; dmg: number; ammo: AmmoKey | 'foguete' | 'mina' | 'arpao'; crit?: 1; miss?: 1; wd?: number; dg?: 1 }
  | { type: 'harpoon'; key: HarpoonKey; from: number; to: number; x1: number; y1: number; x2: number; y2: number; flight: number }
  | { type: 'mend'; from: number; to: number; x1: number; y1: number; x2: number; y2: number; flight: number } // canhão de reparo
  | { type: 'rocket'; from: number; to: number; x1: number; y1: number; x2: number; y2: number; flight: number }
  | { type: 'blast'; x: number; y: number; r: number }                     // explosão de mina
  | { type: 'cauldron'; prizes: CauldronPrize[] }                          // o que saiu do caldeirão
  | { type: 'tele'; x: number; y: number }                                 // pilar de luz: navio chegou (passagem, renascer)
  | { type: 'sunk'; id: number; by?: string }
  | { type: 'notice'; text: string; kind?: 'bad' | 'good' }   // aviso só para este jogador
  | { type: 'announce'; text: string; kind?: 'boss' | 'good' } // evento do mundo, para todos
  | { type: 'chat'; from: string; color: string; text: string; ch?: ChatChannel; to?: string } // to: no privado, para quem foi (cópia de quem mandou)
  /** seu clã mudou (null = você não tem clã) */
  | { type: 'clan'; clan: ClanSnap | null }
  | { type: 'clanInvite'; clan: string; tag: string; from: string }
  /** lista pública de clãs e donos das ilhas (ao entrar e quando muda) */
  | { type: 'clans'; list: ClanListEntry[]; forts: Record<FortKey, FortOwner | null> }
  | { type: 'league'; league: LeagueSnap }
  | { type: 'market'; market: MarketSnap }
  | { type: 'events'; events: EventsSnap }
  | { type: 'partyInvite'; from: number; name: string }
  /** o navio passou para outro mar: o cliente troca o mapa */
  | { type: 'map'; key: MapKey; name: string; world: { w: number; h: number }; islands: readonly Circle[]; passages: Passage[] };

// ---------- API HTTP ----------
export interface AuthRequest { username: string; password: string }
/** `recovery`: código novo para trocar a senha esquecida; só aparece nesta resposta. */
export type AuthResponse = { ok: true; token: string; username: string; recovery?: string } | { ok: false; error: string };
