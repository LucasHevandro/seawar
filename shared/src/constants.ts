// Regras e dados do mundo compartilhados por cliente, servidor e ferramentas.
import type { Bonus } from './progression.ts';

export const TICK_RATE = 20;
export const VIEW_RADIUS = 1100; // interest management: o servidor só envia o que está perto

export const WORLD = { w: 4000, h: 4000 } as const;

export interface Circle { x: number; y: number; r: number }

export const HARBOR: Circle = { x: 2000, y: 2000, r: 260 }; // zona segura

// Ilhas fixas (bloqueiam navegação). A ordem define as chaves island_0..island_N dos sprites.
export const ISLANDS: readonly Circle[] = [
  { x: 1300, y: 1200, r: 180 }, { x: 2900, y: 1100, r: 230 },
  { x: 900,  y: 2700, r: 260 }, { x: 3100, y: 3000, r: 200 },
  { x: 2100, y: 3300, r: 150 }, { x: 600,  y: 700,  r: 140 },
  { x: 3500, y: 2000, r: 170 }, { x: 1700, y: 2500, r: 110 },
];

export type AmmoKey = 'ferro' | 'corrente' | 'brasa';

export interface AmmoDef {
  dmg: number;
  range: number;
  cooldown: number; // segundos
  speed: number;    // unidades por segundo
  slow?: number;    // segundos de lentidão no alvo
  burn?: number;    // segundos de queimadura no alvo
}

export const AMMO: Record<AmmoKey, AmmoDef> = {
  ferro:    { dmg: 12, range: 380, cooldown: 1.4, speed: 650 },
  corrente: { dmg: 6,  range: 300, cooldown: 1.8, speed: 550, slow: 2.5 },
  brasa:    { dmg: 8,  range: 340, cooldown: 1.6, speed: 600, burn: 3 },
};
export const AMMO_KEYS = Object.keys(AMMO) as AmmoKey[];
export const isAmmoKey = (k: unknown): k is AmmoKey => typeof k === 'string' && k in AMMO;

// ---------- navios ----------
export type ShipModelKey = 'sloop' | 'escuna' | 'bergantim' | 'fragata' | 'galeao';
export interface ShipModelDef {
  name: string;
  desc: string;
  /** casco no nível 1 do capitão, antes das melhorias */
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
}
export const SHIP_MODELS: Record<ShipModelKey, ShipModelDef> = {
  sloop: { name: 'Chalupa', desc: 'Navio inicial, equilibrado.', hp: 100, speed: 170, dmg: 1, cannons: 8, dodge: 0.08, dr: 0, ward: 0.3, level: 1, price: 0, scale: 1 },
  escuna: { name: 'Escuna Ligeira', desc: 'Casco fino e rápida: boa para fugir e perseguir.', hp: 90, speed: 210, dmg: 0.95, cannons: 4, dodge: 0.14, dr: 0, ward: 0.25, level: 4, price: 600, scale: 0.92 },
  bergantim: { name: 'Bergantim', desc: 'Dois mastros altos e casco reforçado.', hp: 165, speed: 165, dmg: 1.15, cannons: 10, dodge: 0.07, dr: 0.04, ward: 0.35, level: 8, price: 1800, scale: 1.12 },
  fragata: { name: 'Fragata', desc: 'Três mastros e bateria longa de canhões.', hp: 245, speed: 158, dmg: 1.3, cannons: 14, dodge: 0.05, dr: 0.07, ward: 0.4, level: 14, price: 4500, scale: 1.3 },
  galeao: { name: 'Galeão de Guerra', desc: 'Fortaleza flutuante: lento, mas aguenta e bate forte.', hp: 380, speed: 132, dmg: 1.5, cannons: 24, dodge: 0.03, dr: 0.1, ward: 0.45, level: 22, price: 12000, scale: 1.5 },
};
export const SHIP_KEYS = Object.keys(SHIP_MODELS) as ShipModelKey[];
export const isShipKey = (k: unknown): k is ShipModelKey => typeof k === 'string' && k in SHIP_MODELS;
export const START_MODEL: ShipModelKey = 'sloop';
/** Navios do capitão vindos do banco: só modelos conhecidos, sem repetição, sempre com a chalupa. */
export function normalizeFleet(raw: unknown): ShipModelKey[] {
  const list = Array.isArray(raw) ? raw.filter(isShipKey) : [];
  return SHIP_KEYS.filter((k) => k === START_MODEL || list.includes(k));
}

export const PLAYER_COLORS = ['#e4572e', '#29335c', '#f3a712', '#a8c686', '#669bbc', '#9b5de5', '#f15bb5', '#00bbf9'] as const;

// Contas
export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const PASSWORD_MIN = 6;
export const CHAT_MAX = 140;

// Experiência e nível
export const MAX_LEVEL = 50;
/** XP total necessário para chegar ao nível `lvl` (nível 1 = 0). */
export const xpForLevel = (lvl: number) => Math.round(100 * Math.pow(Math.max(0, lvl - 1), 1.5));
export function levelForXp(xp: number) {
  let lvl = 1;
  while (lvl < MAX_LEVEL && xp >= xpForLevel(lvl + 1)) lvl++;
  return lvl;
}
/** Cada nível acima do 1 dá +4% de casco. */
export const hpForLevel = (baseHp: number, lvl: number) => Math.round(baseHp * (1 + 0.04 * (lvl - 1)));

// Reparo em alto-mar
export const REPAIR = {
  /** segundos sem atirar nem levar dano antes de poder reparar */
  combatLock: 4,
  /** fração do casco recuperada por segundo */
  ratePerSec: 0.08,
} as const;

// ---------- Loja do porto ----------
/** Itens com estoque. O ferro é infinito e não entra aqui. */
export type StockKey = 'corrente' | 'brasa' | 'kit' | 'mina' | 'foguete' | 'escudo' | 'bilhete' | 'arpao';
export const STOCK_KEYS: StockKey[] = ['corrente', 'brasa', 'kit', 'mina', 'foguete', 'escudo', 'bilhete', 'arpao'];
export type Stock = Record<StockKey, number>;
export const MAX_STOCK = 9999;
/** Estoque de uma conta nova (e de contas antigas que ainda não tinham o item). */
export const START_STOCK: Stock = { corrente: 60, brasa: 40, kit: 2, mina: 3, foguete: 5, escudo: 1, bilhete: 0, arpao: 30 };
export const isStockKey = (k: unknown): k is StockKey => typeof k === 'string' && (STOCK_KEYS as string[]).includes(k);

export interface ShopItem { key: StockKey; name: string; desc: string; pack: number; price: number }
export const SHOP_ITEMS: ShopItem[] = [
  { key: 'corrente', name: 'Balas de corrente', desc: 'Deixam o alvo lento.', pack: 50, price: 40 },
  { key: 'brasa', name: 'Balas de brasa', desc: 'Incendeiam o alvo.', pack: 50, price: 60 },
  { key: 'kit', name: 'Kit de reparo', desc: 'Recupera parte do casco na hora, mesmo em combate.', pack: 1, price: 35 },
  { key: 'mina', name: 'Minas', desc: 'Ficam na água e explodem quando um inimigo passa.', pack: 5, price: 70 },
  { key: 'foguete', name: 'Foguetes', desc: 'Tiro longo e forte no alvo, fora da recarga dos canhões.', pack: 10, price: 90 },
  { key: 'escudo', name: 'Escudo', desc: 'Reduz o dano recebido pela metade por alguns segundos.', pack: 1, price: 55 },
  { key: 'arpao', name: 'Arpões', desc: 'Disparados sozinhos contra criaturas, junto com os canhões (liga e desliga no botão Arpão). Não ferem navios.', pack: 25, price: 60 },
  { key: 'bilhete', name: 'Bilhete das Brumas', desc: 'Abre o Mar das Brumas para você e seu grupo (pela bandeja Mapa bônus).', pack: 1, price: 150 },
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
export type UseKey = 'kit' | 'mina' | 'foguete' | 'escudo';
export const USE_KEYS: UseKey[] = ['kit', 'mina', 'foguete', 'escudo'];
export const isUseKey = (k: unknown): k is UseKey => typeof k === 'string' && (USE_KEYS as string[]).includes(k);
/** Recarga de cada item, em segundos. */
export const USE_COOLDOWN: Record<UseKey, number> = { kit: REPAIR_KIT.cooldown, mina: 4, foguete: 10, escudo: 45 };
export type ItemCooldowns = Record<UseKey, number>;
export const NO_COOLDOWNS: ItemCooldowns = { kit: 0, mina: 0, foguete: 0, escudo: 0 };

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

/** Atributos finais do navio: modelo + nível do capitão + melhorias + habilidades e módulos (`b`). */
export function shipStats(model: ShipModelDef, level: number, up: Upgrades, b?: Pick<Bonus, 'hp' | 'speed' | 'dmg' | 'ward'>) {
  return {
    maxHp: Math.round(hpForLevel(model.hp, level) * (1 + UPGRADES.casco.perLevel * up.casco + (b?.hp ?? 0))),
    speed: Math.round(model.speed * (1 + UPGRADES.velas.perLevel * up.velas + (b?.speed ?? 0))),
    dmgMul: model.dmg * (1 + UPGRADES.canhoes.perLevel * up.canhoes + (b?.dmg ?? 0)),
    maxWard: Math.round(hpForLevel(model.hp, level) * model.ward * (1 + UPGRADES.couraca.perLevel * up.couraca + (b?.ward ?? 0))),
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
export type WeaponKey = 'bronze' | 'longo' | 'morteiro';
export interface WeaponDef {
  name: string;
  desc: string;
  level: number;
  price: number;
  dmg: number; range: number; cooldown: number; speed: number;
  /** somados à chance de acerto e de crítico */
  acc: number; crit: number;
  /** morteiro: a bala cai no ponto mirado e atinge todos neste raio (dano cai até a metade na borda) */
  splash?: number;
}
export const WEAPONS: Record<WeaponKey, WeaponDef> = {
  bronze: { name: 'Canhões de bronze', desc: 'Equilibrados. Vêm com todo navio.', level: 1, price: 0,
    dmg: 1, range: 1, cooldown: 1, speed: 1, acc: 0, crit: 0 },
  longo: { name: 'Canhão longo', desc: 'Alcance bem maior e bala mais rápida; dano um pouco menor e recarga mais lenta.', level: 6, price: 1200,
    dmg: 0.85, range: 1.45, cooldown: 1.15, speed: 1.3, acc: 0.06, crit: 0.04 },
  morteiro: { name: 'Morteiro', desc: 'Bala em arco que cai onde o alvo estava e explode em área. Lento: alvo em movimento pode escapar.', level: 10, price: 2800,
    dmg: 1.4, range: 1.15, cooldown: 2, speed: 0.55, acc: -0.08, crit: 0, splash: 110 },
};
export const WEAPON_KEYS = Object.keys(WEAPONS) as WeaponKey[];
export const isWeaponKey = (k: unknown): k is WeaponKey => typeof k === 'string' && k in WEAPONS;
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
