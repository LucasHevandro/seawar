// Regras e dados do mundo compartilhados por cliente, servidor e ferramentas.
import type { ElementKey } from './factions.ts';
import type { Bonus } from './progression.ts';

export const TICK_RATE = 20;
/** Alcance da carta: capitães de fora do grupo e do clã só aparecem no minimapa até aqui. */
export const RADAR_RADIUS = 2400;
export const VIEW_RADIUS = 1100; // interest management: o servidor só envia o que está perto

export const WORLD = { w: 8600, h: 8600 } as const;

export interface Circle { x: number; y: number; r: number }

/** Meio do Mar do Farol: centro das zonas, chegada dos capitães novos e largada da regata. */
export const CENTER = { x: 4300, y: 4300 } as const;

// Ilhas fixas (bloqueiam navegação). A ordem define as chaves island_0..island_N dos sprites.
export const ISLANDS: readonly Circle[] = [
  { x: 2795, y: 2580, r: 180 }, { x: 6235, y: 2365, r: 230 }, { x: 1935, y: 5805, r: 260 }, { x: 6665, y: 6450, r: 200 },
  { x: 4515, y: 7095, r: 150 }, { x: 1290, y: 1505, r: 140 }, { x: 7525, y: 4300, r: 170 }, { x: 3655, y: 5375, r: 110 },
  // repetem os tamanhos das primeiras, na mesma ordem (usam os mesmos sprites)
  { x: 941, y: 7942, r: 180 }, { x: 645, y: 3709, r: 230 }, { x: 3507, y: 538, r: 260 }, { x: 7861, y: 8063, r: 200 }, { x: 7512, y: 564, r: 150 }, { x: 5442, y: 4905, r: 140 },
  { x: 2920, y: 8200, r: 170 }, { x: 5570, y: 480, r: 110 }, { x: 8190, y: 2530, r: 180 }, { x: 4520, y: 3010, r: 230 }, { x: 6080, y: 8110, r: 260 }, { x: 8290, y: 5830, r: 200 },
];

export type AmmoKey = 'ferro' | 'corrente' | 'brasa' | 'peconha' | 'sangria' | 'presa' | 'geada' | 'centelha' | 'lastro';

export interface AmmoDef {
  dmg: number;
  range: number;
  cooldown: number; // segundos
  speed: number;    // unidades por segundo
  slow?: number;    // segundos de lentidão no alvo
  burn?: number;    // segundos de queimadura no alvo
  /** munição de elite (comprada com pérolas) */
  elite?: true;
  /** peçonha: segundos de veneno e dano por segundo (× dano do navio); segue mesmo fora do alcance */
  poison?: number; poisonDps?: number;
  /** sangria: fração do dano causado que volta como casco para quem atirou */
  drain?: number;
  /** presa: multiplica o dano contra criaturas (não vale em navios nem fortes) */
  beast?: number;
  /** elemento da bala: fere mais as criaturas do elemento oposto (veja factions.ts) */
  element?: ElementKey;
}

export const AMMO: Record<AmmoKey, AmmoDef> = {
  ferro:    { dmg: 12, range: 380, cooldown: 1.4, speed: 650 },
  corrente: { dmg: 6,  range: 300, cooldown: 1.8, speed: 550, slow: 2.5 },
  brasa:    { dmg: 8,  range: 340, cooldown: 1.6, speed: 600, burn: 3, element: 'fogo' },
  peconha:  { dmg: 14, range: 380, cooldown: 1.4, speed: 650, elite: true, poison: 6, poisonDps: 3 },
  sangria:  { dmg: 15, range: 380, cooldown: 1.4, speed: 650, elite: true, drain: 0.3 },
  presa:    { dmg: 15, range: 380, cooldown: 1.4, speed: 650, elite: true, beast: 1.5 },
  // elementais (Mar das Cinzas em diante)
  geada:    { dmg: 10, range: 360, cooldown: 1.5, speed: 620, slow: 1, element: 'gelo' },
  centelha: { dmg: 11, range: 380, cooldown: 1.4, speed: 760, element: 'raio' },
  lastro:   { dmg: 12, range: 340, cooldown: 1.6, speed: 560, element: 'terra' },
};
export const AMMO_KEYS = Object.keys(AMMO) as AmmoKey[];
export const isAmmoKey = (k: unknown): k is AmmoKey => typeof k === 'string' && Object.hasOwn(AMMO, k);

// ---------- navios ----------
export type ShipModelKey = 'sloop' | 'escuna' | 'bergantim' | 'fragata' | 'galeao';
export interface ShipModelDef {
  name: string;
  desc: string;
  /** casco no posto 1 do capitão, antes das melhorias */
  hp: number;
  speed: number;
  /** multiplicador de dano dos canhões */
  dmg: number;
  /** canhões por salva: cada um rola acerto e crítico (o dano total da salva não muda com o número) */
  cannons: number;
  /** chance base de esquivar de cada bala */
  dodge: number;
  /** fração de todo dano recebido que o casco ignora */
  dr: number;
  /** Couraça: fração do casco máximo que vira a barra azul */
  ward: number;
  /** nível do capitão para comprar */
  level: number;
  price: number;
  /** tamanho visual relativo à chalupa (usado quando o navio não tem sprite próprio) */
  scale: number;
  /** marujos que cabem no navio para a abordagem */
  crew: number;
}
export const SHIP_MODELS: Record<ShipModelKey, ShipModelDef> = {
  sloop: { name: 'Chalupa', desc: 'Navio inicial, equilibrado.', hp: 100, speed: 170, dmg: 1, cannons: 8, dodge: 0.08, dr: 0, ward: 0.3, level: 1, price: 0, scale: 1, crew: 10 },
  escuna: { name: 'Escuna Ligeira', desc: 'Casco fino e rápida: boa para fugir e perseguir.', hp: 90, speed: 210, dmg: 0.95, cannons: 4, dodge: 0.14, dr: 0, ward: 0.25, level: 1, price: 600, scale: 0.92, crew: 8 },
  bergantim: { name: 'Bergantim', desc: 'Dois mastros altos e casco reforçado.', hp: 165, speed: 165, dmg: 1.15, cannons: 10, dodge: 0.07, dr: 0.04, ward: 0.35, level: 2, price: 1800, scale: 1.12, crew: 16 },
  fragata: { name: 'Fragata', desc: 'Três mastros e bateria longa de canhões.', hp: 245, speed: 158, dmg: 1.3, cannons: 14, dodge: 0.05, dr: 0.07, ward: 0.4, level: 3, price: 4500, scale: 1.3, crew: 24 },
  galeao: { name: 'Galeão de Guerra', desc: 'Fortaleza flutuante: lento, mas aguenta e bate forte.', hp: 380, speed: 132, dmg: 1.5, cannons: 24, dodge: 0.03, dr: 0.1, ward: 0.45, level: 4, price: 12000, scale: 1.5, crew: 36 },
};
export const SHIP_KEYS = Object.keys(SHIP_MODELS) as ShipModelKey[];
export const isShipKey = (k: unknown): k is ShipModelKey => typeof k === 'string' && Object.hasOwn(SHIP_MODELS, k);
export const START_MODEL: ShipModelKey = 'sloop';
/** Navios do capitão vindos do banco: só modelos conhecidos, sem repetição, sempre com a chalupa. */
export function normalizeFleet(raw: unknown): ShipModelKey[] {
  const list = Array.isArray(raw) ? raw.filter(isShipKey) : [];
  return SHIP_KEYS.filter((k) => k === START_MODEL || list.includes(k));
}

export const PLAYER_COLORS = ['#e4572e', '#29335c', '#f3a712', '#a8c686', '#669bbc', '#9b5de5', '#f15bb5', '#00bbf9'] as const;

// Contas
export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const PASSWORD_MIN = 8;
export const CHAT_MAX = 140;

// Experiência, nível e posto
/** Um nível por mar. Sobe-se cumprindo a missão pirata do nível (veja missions.ts); mar novo é nível novo. */
export const MAX_LEVEL = 8;
/** Meta de experiência (total) de cada nível. Passar da meta é livre: a experiência continua somando. */
export const XP_GOAL = [3000, 13_000, 27_000, 57_000, 95_000, 140_000, 230_000, 380_000] as const;
export const xpGoal = (lvl: number) => XP_GOAL[Math.max(1, Math.min(MAX_LEVEL, lvl)) - 1]!;
/**
 * Posto: os degraus dentro de cada nível, para a etapa longa não ficar sem recompensa. Cada posto dá um ponto
 * de habilidade e casco. Aqui, o posto em que cada nível termina (quem está no nível não passa dele).
 */
export const LEVEL_RANK = [10, 15, 20, 25, 30, 40, 50, 60] as const;
export const MAX_RANK = 60;
export const topRank = (lvl: number) => LEVEL_RANK[Math.max(1, Math.min(MAX_LEVEL, lvl)) - 1]!;
/** Posto em que se chega ao nível. */
export const startRank = (lvl: number) => (lvl <= 1 ? 1 : topRank(lvl - 1));
/** XP total de cada posto: vai de uma meta à outra, com degraus cada vez maiores dentro do nível. */
const RANK_XP: number[] = Array.from({ length: MAX_RANK }, (_, i) => {
  const rank = i + 1, lvl = LEVEL_RANK.findIndex((top) => rank <= top) + 1, step = (r: number) => Math.pow(r - 1, 1.5);
  const from = lvl > 1 ? xpGoal(lvl - 1) : 0, a = step(startRank(lvl)), b = step(topRank(lvl));
  return Math.ceil(from + (step(rank) - a) / (b - a) * (xpGoal(lvl) - from) - 1e-6);
});
export const xpForRank = (rank: number) => RANK_XP[Math.max(1, Math.min(MAX_RANK, rank)) - 1]!;
export function rankFor(level: number, xp: number) {
  const top = topRank(level);
  let r = 1;
  while (r < top && xp >= xpForRank(r + 1)) r++;
  return r;
}
/** Cada posto acima do 1 dá +4% de casco. */
export const hpForRank = (baseHp: number, rank: number) => Math.round(baseHp * (1 + 0.04 * (rank - 1)));

// Reparo em alto-mar
export const REPAIR = {
  /** segundos sem atirar nem levar dano antes de poder reparar */
  combatLock: 4,
  /** fração do casco recuperada por segundo */
  ratePerSec: 0.08,
} as const;

// ---------- Loja ----------
/** Itens com estoque. O ferro é infinito e não entra aqui. */
export type StockKey = 'corrente' | 'brasa' | 'peconha' | 'sangria' | 'presa' | 'geada' | 'centelha' | 'lastro' | 'kit' | 'mina' | 'foguete' | 'escudo'
  | 'amuleto' | 'fumaca' | 'gelo' | 'sino' | 'polvora' | 'placa' | 'marujo' | 'sabre' | 'bilhete' | 'arpao' | 'medalhao';
export const STOCK_KEYS: StockKey[] = ['corrente', 'brasa', 'peconha', 'sangria', 'presa', 'geada', 'centelha', 'lastro', 'kit', 'mina', 'foguete', 'escudo',
  'amuleto', 'fumaca', 'gelo', 'sino', 'polvora', 'placa', 'marujo', 'sabre', 'bilhete', 'arpao', 'medalhao'];
export type Stock = Record<StockKey, number>;
export const MAX_STOCK = 9999;
/** Estoque de uma conta nova (e de contas antigas que ainda não tinham o item). */
export const START_STOCK: Stock = { corrente: 60, brasa: 40, peconha: 0, sangria: 0, presa: 0, geada: 0, centelha: 0, lastro: 0, kit: 2, mina: 3, foguete: 5, escudo: 1,
  amuleto: 0, fumaca: 0, gelo: 0, sino: 0, polvora: 0, placa: 0, marujo: 10, sabre: 0, bilhete: 0, arpao: 30, medalhao: 0 };
export const isStockKey = (k: unknown): k is StockKey => typeof k === 'string' && (STOCK_KEYS as string[]).includes(k);

/** `pearls`: o preço é em pérolas (munição de elite), sem desconto de Pechincha. */
export interface ShopItem { key: StockKey; name: string; desc: string; pack: number; price: number; pearls?: true; group: 'municao' | 'elite' | 'combate' | 'tripulacao' | 'outros' }
export const SHOP_ITEMS: ShopItem[] = [
  { key: 'corrente', group: 'municao', name: 'Balas de corrente', desc: 'Deixam o alvo lento.', pack: 50, price: 40 },
  { key: 'brasa', group: 'municao', name: 'Balas de brasa', desc: 'Elemento fogo: incendeiam o alvo e ferem muito mais as criaturas de gelo.', pack: 50, price: 60 },
  { key: 'geada', group: 'municao', name: 'Balas de geada', desc: 'Elemento gelo: muito mais dano em criaturas de fogo, menos nas de gelo. Deixam o alvo um pouco lento.', pack: 50, price: 90 },
  { key: 'centelha', group: 'municao', name: 'Balas de centelha', desc: 'Elemento raio: muito mais dano em criaturas de terra, menos nas de raio. Voam mais rápido.', pack: 50, price: 90 },
  { key: 'lastro', group: 'municao', name: 'Balas de lastro', desc: 'Elemento terra: muito mais dano em criaturas de raio, menos nas de terra.', pack: 50, price: 90 },
  { key: 'arpao', group: 'municao', name: 'Arpões', desc: 'A única arma que fere os monstros do mar: ataque um e o navio dispara sozinho. Não ferem navios. Fora de combate, a tripulação forja até 20 de graça.', pack: 25, price: 60 },
  { key: 'peconha', group: 'elite', name: 'Balas de peçonha', desc: 'Mais dano que o ferro e envenenam: o alvo segue perdendo casco mesmo fora do alcance.', pack: 50, price: 2, pearls: true },
  { key: 'sangria', group: 'elite', name: 'Balas sangradoras', desc: 'Mais dano que o ferro, e parte do dano causado volta como casco para você.', pack: 50, price: 2, pearls: true },
  { key: 'presa', group: 'elite', name: 'Balas de presa', desc: 'Serrilhadas para caça: 50% a mais de dano em criaturas (em navios valem como ferro reforçado).', pack: 50, price: 1, pearls: true },
  { key: 'polvora', group: 'combate', name: 'Pólvora fina', desc: 'Item passivo: ligada na barra, gasta 1 por salva e dá mais dano e acerto aos canhões.', pack: 50, price: 120 },
  { key: 'placa', group: 'combate', name: 'Placas de blindagem', desc: 'Item passivo: ligadas na barra, gastam 1 por golpe recebido e seguram parte do dano.', pack: 25, price: 140 },
  { key: 'kit', group: 'combate', name: 'Kit de reparo', desc: 'Recupera parte do casco na hora, mesmo em combate.', pack: 1, price: 35 },
  { key: 'amuleto', group: 'combate', name: 'Amuleto de coral', desc: 'Recarrega metade da Couraça na hora, mesmo em combate.', pack: 1, price: 60 },
  { key: 'escudo', group: 'combate', name: 'Escudo', desc: 'Reduz o dano recebido pela metade por alguns segundos.', pack: 1, price: 55 },
  { key: 'fumaca', group: 'combate', name: 'Bomba de fumaça', desc: 'Cobre o navio de fumaça: quem atira em você erra muito mais por alguns segundos.', pack: 1, price: 50 },
  { key: 'sino', group: 'combate', name: 'Sino das Marés', desc: 'Um redemoinho leva o navio num salto até o ponto para onde ele navega (ou à frente). Bom para escapar de emboscadas.', pack: 1, price: 90 },
  { key: 'gelo', group: 'combate', name: 'Corrente de gelo', desc: 'Prende o alvo no lugar por alguns segundos (menos em capitães e chefões).', pack: 1, price: 70 },
  { key: 'mina', group: 'combate', name: 'Minas', desc: 'Ficam na água e explodem quando um inimigo passa.', pack: 5, price: 70 },
  { key: 'foguete', group: 'combate', name: 'Foguetes', desc: 'Tiro longo e forte no alvo, fora da recarga dos canhões.', pack: 10, price: 90 },
  { key: 'marujo', group: 'tripulacao', name: 'Marujos', desc: 'Tripulação de abordagem. Cada navio leva um limite; alguns caem em cada abordagem.', pack: 10, price: 80 },
  { key: 'sabre', group: 'tripulacao', name: 'Sabres', desc: 'Armam os marujos: cada marujo com sabre luta por dois.', pack: 10, price: 150 },
  { key: 'medalhao', group: 'outros', name: 'Medalhão do Motim', desc: 'Abre a Baía do Motim (raide, nível 5+) na barra, em Outros itens. Afundar lá dentro leva você de volta ao Mar do Farol.', pack: 1, price: 5, pearls: true },
  { key: 'bilhete', group: 'outros', name: 'Bilhete das Brumas', desc: 'Abre o Mar das Brumas para você e seu grupo (na barra, em Outros itens).', pack: 1, price: 150 },
];
export const MAX_PACKS_PER_BUY = 10;

export const REPAIR_KIT = {
  /** fração do casco recuperada */
  heal: 0.4,
  /** segundos entre um kit e outro */
  cooldown: 20,
} as const;

// ---------- consumíveis de uso ----------
/** Itens usados pela barra (tecla ou clique), cada um com recarga própria. */
export type UseKey = 'kit' | 'mina' | 'foguete' | 'escudo' | 'amuleto' | 'fumaca' | 'gelo' | 'sino';
export const USE_KEYS: UseKey[] = ['kit', 'mina', 'foguete', 'escudo', 'amuleto', 'fumaca', 'gelo', 'sino'];
export const isUseKey = (k: unknown): k is UseKey => typeof k === 'string' && (USE_KEYS as string[]).includes(k);
/** Recarga de cada item, em segundos. */
export const USE_COOLDOWN: Record<UseKey, number> = { kit: REPAIR_KIT.cooldown, mina: 4, foguete: 10, escudo: 45, amuleto: 30, fumaca: 40, gelo: 25, sino: 60 };
export type ItemCooldowns = Record<UseKey, number>;
export const NO_COOLDOWNS: ItemCooldowns = { kit: 0, mina: 0, foguete: 0, escudo: 0, amuleto: 0, fumaca: 0, gelo: 0, sino: 0 };

export const MINE = {
  /** dano no centro; cai até a metade na borda da explosão */
  dmg: 55,
  /** distância em que um inimigo detona a mina */
  trigger: 48,
  /** raio da explosão */
  blast: 90,
  /** segundos até armar depois de lançada */
  arm: 1.2,
  /** segundos boiando antes de afundar sozinha */
  life: 90,
  /** minas do mesmo capitão no mar ao mesmo tempo */
  maxPerPlayer: 4,
} as const;

export const ROCKET = { dmg: 34, range: 560, speed: 900 } as const;

export const SHIELD = {
  /** segundos de duração */
  time: 8,
  /** fração do dano que passa pelo escudo */
  pass: 0.5,
} as const;

/** Amuleto de coral: fração da Couraça máxima recarregada na hora. */
export const AMULET = { ward: 0.5 } as const;
/** Bomba de fumaça: esquiva somada por alguns segundos. */
export const SMOKE = { time: 6, dodge: 0.3 } as const;
/** Sino das Marés: salto de até `range` na direção em que o navio navega. */
export const BELL = { range: 650, min: 120 } as const;
/** Ao afundar, o navio volta ao mar aberto com esta fração do casco. */
export const RESPAWN_HP = 0.4;
/** Corrente de gelo: prende o alvo (segundos) em criaturas e piratas, capitães e chefões. */
export const FROST = { range: 450, npc: 3, player: 1.5, boss: 1.5 } as const;

// ---------- itens passivos ----------
/** Ligados na barra: gastam sozinhos enquanto houver no porão. */
export type PassiveKey = 'polvora' | 'placa';
export const PASSIVE_KEYS: PassiveKey[] = ['polvora', 'placa'];
export const isPassiveKey = (k: unknown): k is PassiveKey => typeof k === 'string' && (PASSIVE_KEYS as string[]).includes(k);
/** Pólvora: +dano e +acerto por salva. Placa: fração do dano de cada golpe que ela segura. */
export const PASSIVE = { polvora: { dmg: 0.15, acc: 0.05 }, placa: { cut: 0.25 } } as const;

export type UpgradeKey = 'casco' | 'canhoes' | 'velas' | 'mira' | 'couraca';
export const UPGRADE_KEYS: UpgradeKey[] = ['casco', 'canhoes', 'velas', 'mira', 'couraca'];
export type Upgrades = Record<UpgradeKey, number>;
export const NO_UPGRADES: Upgrades = { casco: 0, canhoes: 0, velas: 0, mira: 0, couraca: 0 };
export const isUpgradeKey = (k: unknown): k is UpgradeKey => typeof k === 'string' && (UPGRADE_KEYS as string[]).includes(k);

export interface UpgradeDef { name: string; desc: string; perLevel: number; costs: number[] }
/** costs[n] = preço para ir do nível n ao n+1. O tamanho define o nível máximo. */
export const UPGRADES: Record<UpgradeKey, UpgradeDef> = {
  casco:   { name: 'Casco reforçado', desc: '+8% de casco por nível.', perLevel: 0.08, costs: [80, 160, 300, 500, 800] },
  canhoes: { name: 'Canhões calibrados', desc: '+6% de dano por nível.', perLevel: 0.06, costs: [100, 200, 360, 600, 950] },
  velas:   { name: 'Velas de lona fina', desc: '+5% de velocidade por nível.', perLevel: 0.05, costs: [70, 140, 260, 450, 700] },
  mira:    { name: 'Luneta de artilheiro', desc: '+2% de acerto e +1% de crítico por nível.', perLevel: 0.02, costs: [120, 240, 420, 680, 1050] },
  couraca: { name: 'Couraça de cobre', desc: '+12% de Couraça e +1% de redução de dano por nível.', perLevel: 0.12, costs: [110, 220, 400, 650, 1000] },
};
export const upgradeMax = (k: UpgradeKey) => UPGRADES[k].costs.length;

/** Atributos finais do navio: modelo + posto do capitão + melhorias + habilidades e módulos (`b`). */
export function shipStats(model: ShipModelDef, rank: number, up: Upgrades, b?: Pick<Bonus, 'hp' | 'speed' | 'dmg' | 'ward'>) {
  return {
    maxHp: Math.round(hpForRank(model.hp, rank) * (1 + UPGRADES.casco.perLevel * up.casco + (b?.hp ?? 0))),
    speed: Math.round(model.speed * (1 + UPGRADES.velas.perLevel * up.velas + (b?.speed ?? 0))),
    dmgMul: model.dmg * (1 + UPGRADES.canhoes.perLevel * up.canhoes + (b?.dmg ?? 0)),
    maxWard: Math.round(hpForRank(model.hp, rank) * model.ward * (1 + UPGRADES.couraca.perLevel * up.couraca + (b?.ward ?? 0))),
  };
}

/** Limpa dados vindos do banco ou da rede: chaves conhecidas, inteiros dentro dos limites. */
export function normalizeStock(raw: unknown): Stock {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...START_STOCK };
  for (const k of STOCK_KEYS) if (k in o) out[k] = Math.max(0, Math.min(MAX_STOCK, Math.floor(Number(o[k]) || 0)));
  return out;
}
export function normalizeUpgrades(raw: unknown): Upgrades {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...NO_UPGRADES };
  for (const k of UPGRADE_KEYS) out[k] = Math.max(0, Math.min(upgradeMax(k), Math.floor(Number(o[k]) || 0)));
  return out;
}

// ---------- armas ----------
// A arma muda como as balas saem: multiplica dano, alcance, recarga e velocidade da munição.
export type WeaponKey = 'bronze' | 'longo' | 'morteiro' | 'sentinela' | 'estandarte' | 'cometa';
/** Mecânica própria dos canhões de ponta (veja WEAPON_FX). */
export type WeaponSpecial = 'cerco' | 'estandarte' | 'cometa';
export interface WeaponDef {
  name: string;
  desc: string;
  level: number;
  price: number;
  /** custo extra: cristais e moeda regional */
  crystals?: number;
  coin?: { key: import('./regions.ts').CoinKey; n: number };
  special?: WeaponSpecial;
  dmg: number; range: number; cooldown: number; speed: number;
  /** somados à chance de acerto e de crítico */
  acc: number; crit: number;
  /** morteiro: a bala cai no ponto mirado e atinge todos neste raio (dano cai até a metade na borda) */
  splash?: number;
}
export const WEAPONS: Record<WeaponKey, WeaponDef> = {
  bronze: { name: 'Canhões de bronze', desc: 'Equilibrados. Vêm com todo navio.', level: 1, price: 0,
    dmg: 1, range: 1, cooldown: 1, speed: 1, acc: 0, crit: 0 },
  longo: { name: 'Canhão longo', desc: 'Alcance bem maior e bala mais rápida; dano um pouco menor e recarga mais lenta.', level: 2, price: 1200,
    dmg: 0.85, range: 1.45, cooldown: 1.15, speed: 1.3, acc: 0.06, crit: 0.04 },
  morteiro: { name: 'Morteiro', desc: 'Bala em arco que cai onde o alvo estava e explode em área. Lento: alvo em movimento pode escapar.', level: 3, price: 2800,
    dmg: 1.4, range: 1.15, cooldown: 2, speed: 0.55, acc: -0.08, crit: 0, splash: 110 },
  // ---------- canhões de ponta ----------
  sentinela: { name: 'Canhões Sentinela', level: 7, price: 60000, crystals: 20, coin: { key: 'ambar', n: 150 }, special: 'cerco',
    desc: 'Peças pesadas de defesa. Cada salva põe o navio em postura de cerco: segura mais dano por alguns segundos.',
    dmg: 1.3, range: 1.2, cooldown: 0.95, speed: 1.1, acc: 0.1, crit: 0.05 },
  estandarte: { name: 'Canhões Estandarte', level: 7, price: 90000, crystals: 30, coin: { key: 'ambar', n: 250 }, special: 'estandarte',
    desc: 'Disparar munição de elite enche o estandarte. Cheio, ele ergue o Grito de Guerra: mais dano e acerto para você e o seu grupo por perto.',
    dmg: 1.4, range: 1.2, cooldown: 0.9, speed: 1.1, acc: 0.1, crit: 0.07 },
  cometa: { name: 'Canhões Cometa', level: 8, price: 150000, crystals: 45, coin: { key: 'estilha', n: 250 }, special: 'cometa',
    desc: 'O ápice da artilharia: o maior alcance de todos, o dano mais alto e um bônus extra com munição de elite.',
    dmg: 1.55, range: 1.5, cooldown: 0.9, speed: 1.35, acc: 0.12, crit: 0.08 },
};
/** Efeitos dos canhões de ponta. */
export const WEAPON_FX = {
  /** Sentinela: cada salva dá redução de dano por `time` segundos */
  cerco: { time: 5, dr: 0.08 },
  /** Estandarte: carga por salva de elite; cheio, o Grito de Guerra dura `time` para você e o grupo em `range` */
  estandarte: { perSalvo: 0.1, time: 20, dmg: 0.12, acc: 0.05, range: 900 },
  /** Cometa: dano extra com munição de elite */
  cometa: { elite: 0.2 },
} as const;
export const WEAPON_KEYS = Object.keys(WEAPONS) as WeaponKey[];
export const isWeaponKey = (k: unknown): k is WeaponKey => typeof k === 'string' && Object.hasOwn(WEAPONS, k);
export const START_WEAPON: WeaponKey = 'bronze';
/** Segundos sem disparar depois de trocar de arma. */
export const WEAPON_SWAP_DELAY = 3;

/** Munição como sai desta arma. */
export function ammoFor(ammo: AmmoKey, weapon: WeaponKey): AmmoDef {
  const a = AMMO[ammo], w = WEAPONS[weapon];
  return { ...a, dmg: +(a.dmg * w.dmg).toFixed(1), range: Math.round(a.range * w.range),
    cooldown: +(a.cooldown * w.cooldown).toFixed(2), speed: Math.round(a.speed * w.speed) };
}

/** Armas compradas, vindas do banco: só chaves conhecidas, sem repetir, sempre com a de bronze. */
export function normalizeWeapons(raw: unknown): WeaponKey[] {
  const list = Array.isArray(raw) ? raw.filter(isWeaponKey) : [];
  return [...new Set<WeaponKey>([START_WEAPON, ...list])];
}
