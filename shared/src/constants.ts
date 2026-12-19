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
export const XP_REWARD = { npcMin: 20, npcMax: 30, player: 60 } as const;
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
