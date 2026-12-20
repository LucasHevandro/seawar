// Regras e dados do mundo compartilhados por cliente, servidor e ferramentas.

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

export interface ShipModelDef { name: string; hp: number; speed: number; cannons: number }
export const SHIP_MODELS: Record<string, ShipModelDef> = {
  sloop: { name: 'Chalupa', hp: 100, speed: 170, cannons: 8 },
};
export const START_MODEL = 'sloop';

export const PLAYER_COLORS = ['#e4572e', '#29335c', '#f3a712', '#a8c686', '#669bbc', '#9b5de5', '#f15bb5', '#00bbf9'] as const;

// Contas
export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const PASSWORD_MIN = 6;
export const CHAT_MAX = 140;

// Experiência e nível
/** XP por afundar outro capitão (criaturas: veja MONSTERS). */
export const XP_PVP = 60;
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
export type StockKey = 'corrente' | 'brasa' | 'kit';
export const STOCK_KEYS: StockKey[] = ['corrente', 'brasa', 'kit'];
export type Stock = Record<StockKey, number>;
export const MAX_STOCK = 9999;
/** Estoque de uma conta nova (e de contas antigas que ainda não tinham o item). */
export const START_STOCK: Stock = { corrente: 60, brasa: 40, kit: 2 };
export const isStockKey = (k: unknown): k is StockKey => typeof k === 'string' && (STOCK_KEYS as string[]).includes(k);

export interface ShopItem { key: StockKey; name: string; desc: string; pack: number; price: number }
export const SHOP_ITEMS: ShopItem[] = [
  { key: 'corrente', name: 'Balas de corrente', desc: 'Deixam o alvo lento.', pack: 50, price: 40 },
  { key: 'brasa', name: 'Balas de brasa', desc: 'Incendeiam o alvo.', pack: 50, price: 60 },
  { key: 'kit', name: 'Kit de reparo', desc: 'Recupera parte do casco na hora, mesmo em combate.', pack: 1, price: 35 },
];
export const MAX_PACKS_PER_BUY = 10;

export const REPAIR_KIT = {
  /** fração do casco recuperada */
  heal: 0.4,
  /** segundos entre um kit e outro */
  cooldown: 20,
} as const;

export type UpgradeKey = 'casco' | 'canhoes' | 'velas';
export const UPGRADE_KEYS: UpgradeKey[] = ['casco', 'canhoes', 'velas'];
export type Upgrades = Record<UpgradeKey, number>;
export const NO_UPGRADES: Upgrades = { casco: 0, canhoes: 0, velas: 0 };
export const isUpgradeKey = (k: unknown): k is UpgradeKey => typeof k === 'string' && (UPGRADE_KEYS as string[]).includes(k);

export interface UpgradeDef { name: string; desc: string; perLevel: number; costs: number[] }
/** costs[n] = preço para ir do nível n ao n+1. O tamanho define o nível máximo. */
export const UPGRADES: Record<UpgradeKey, UpgradeDef> = {
  casco:   { name: 'Casco reforçado', desc: '+8% de casco por nível.', perLevel: 0.08, costs: [80, 160, 300, 500, 800] },
  canhoes: { name: 'Canhões calibrados', desc: '+6% de dano por nível.', perLevel: 0.06, costs: [100, 200, 360, 600, 950] },
  velas:   { name: 'Velas de lona fina', desc: '+5% de velocidade por nível.', perLevel: 0.05, costs: [70, 140, 260, 450, 700] },
};
export const upgradeMax = (k: UpgradeKey) => UPGRADES[k].costs.length;

/** Atributos finais do navio: modelo + nível do capitão + melhorias. */
export function shipStats(model: ShipModelDef, level: number, up: Upgrades) {
  return {
    maxHp: Math.round(hpForLevel(model.hp, level) * (1 + UPGRADES.casco.perLevel * up.casco)),
    speed: Math.round(model.speed * (1 + UPGRADES.velas.perLevel * up.velas)),
    dmgMul: 1 + UPGRADES.canhoes.perLevel * up.canhoes,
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
