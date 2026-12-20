// Zonas de perigo e criaturas marinhas. Quanto mais longe do porto, mais forte o mar.
import { HARBOR, type StockKey } from './constants.ts';
import type { MapKey } from './maps.ts';

// ---------- zonas ----------
export type ZoneKey = 'calmas' | 'aberto' | 'bravo';
export interface ZoneDef {
  name: string;
  /** distância ao centro do porto: [início, fim) */
  from: number; to: number;
  /** nível sugerido para o capitão */
  level: string;
  color: string;
}
export const ZONES: Record<ZoneKey, ZoneDef> = {
  calmas: { name: 'Águas Calmas', from: 0, to: 950, level: '1–4', color: '#8fd3a8' },
  aberto: { name: 'Mar Aberto', from: 950, to: 1600, level: '5–8', color: '#f0c65a' },
  bravo:  { name: 'Mar Bravo', from: 1600, to: Infinity, level: '9+', color: '#ff7a5a' },
};
export const ZONE_KEYS: ZoneKey[] = ['calmas', 'aberto', 'bravo'];

export function zoneAt(x: number, y: number): ZoneKey {
  const d = Math.hypot(x - HARBOR.x, y - HARBOR.y);
  return ZONE_KEYS.find((k) => d < ZONES[k].to) ?? 'bravo';
}

// ---------- criaturas ----------
export type MonsterKey = 'serpe' | 'abissal' | 'brasa' | 'leviata' | 'guardiao'
  | 'enguia' | 'recifal' | 'hidra' | 'trovao' | 'devoradora' | 'colosso';

export interface LootDrop { item: StockKey; chance: number; min: number; max: number }
export interface MonsterDef {
  name: string;
  level: number;
  zone: ZoneKey;
  /** quantas vivem no mar ao mesmo tempo (o chefão é 0: aparece por evento) */
  count: number;
  hp: number; speed: number;
  dmg: number; cooldown: number; range: number;
  /** mar onde vive (padrão: o mar inicial, nas zonas). Nos outros mares a zona só nomeia a faixa */
  sea?: MapKey;
  /** distância em que percebe um capitão */
  aggro: number;
  /** mordida incendeia o alvo (usa o efeito da munição de brasa) */
  burns: boolean;
  /** chance de esquivar e redução de dano (padrão: COMBAT.npcDodge e 0) */
  dodge?: number; dr?: number;
  respawn: number;
  gold: [number, number];
  xp: [number, number];
  loot: LootDrop[];
  boss?: boolean;
  /** visual provisório: sprite da serpente com outra cor e tamanho, até chegar arte própria */
  sprite: string; hue: number; scale: number;
}

export const MONSTERS: Record<MonsterKey, MonsterDef> = {
  serpe: {
    name: 'Serpe Coralina', level: 1, zone: 'calmas', count: 12,
    hp: 60, speed: 110, dmg: 7, cooldown: 2, range: 220, aggro: 320, burns: false, respawn: 15,
    gold: [15, 35], xp: [20, 30],
    loot: [{ item: 'corrente', chance: 0.15, min: 5, max: 10 }],
    sprite: 'serpent', hue: 0, scale: 1,
  },
  abissal: {
    name: 'Serpe Abissal', level: 5, zone: 'aberto', count: 9,
    hp: 170, speed: 125, dmg: 11, cooldown: 1.9, range: 240, aggro: 360, burns: false, dodge: 0.1, respawn: 25,
    gold: [45, 80], xp: [55, 75],
    loot: [
      { item: 'corrente', chance: 0.3, min: 10, max: 20 },
      { item: 'brasa', chance: 0.2, min: 5, max: 12 },
      { item: 'kit', chance: 0.08, min: 1, max: 1 },
      { item: 'foguete', chance: 0.15, min: 2, max: 4 },
      { item: 'bilhete', chance: 0.03, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 60, scale: 1.2,
  },
  brasa: {
    name: 'Serpe de Brasa', level: 9, zone: 'bravo', count: 7,
    hp: 320, speed: 130, dmg: 15, cooldown: 1.8, range: 250, aggro: 380, burns: true, dodge: 0.08, dr: 0.05, respawn: 35,
    gold: [90, 150], xp: [110, 150],
    loot: [
      { item: 'brasa', chance: 0.4, min: 15, max: 30 },
      { item: 'kit', chance: 0.15, min: 1, max: 2 },
      { item: 'mina', chance: 0.2, min: 1, max: 3 },
      { item: 'foguete', chance: 0.2, min: 3, max: 6 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: -150, scale: 1.35,
  },
  leviata: {
    name: 'Leviatã Ancestral', level: 15, zone: 'bravo', count: 0, boss: true,
    hp: 2200, speed: 95, dmg: 26, cooldown: 2.4, range: 300, aggro: 450, burns: true, dodge: 0.02, dr: 0.15, respawn: 0,
    gold: [700, 1000], xp: [800, 800],
    loot: [
      { item: 'brasa', chance: 1, min: 40, max: 80 },
      { item: 'kit', chance: 1, min: 2, max: 3 },
      { item: 'escudo', chance: 0.6, min: 1, max: 2 },
      { item: 'foguete', chance: 1, min: 8, max: 12 },
      { item: 'bilhete', chance: 1, min: 1, max: 2 },
    ],
    sprite: 'serpent', hue: 110, scale: 2.1,
  },
  // só aparece na última onda do Mar das Brumas
  guardiao: {
    name: 'Guardião das Brumas', level: 12, zone: 'bravo', count: 0,
    hp: 900, speed: 115, dmg: 20, cooldown: 2, range: 280, aggro: 2000, burns: false, dodge: 0.06, dr: 0.12, respawn: 0,
    gold: [250, 350], xp: [300, 300],
    loot: [{ item: 'bilhete', chance: 0.25, min: 1, max: 1 }],
    sprite: 'serpent', hue: 200, scale: 1.75,
  },
  // ---------- Mar das Correntes (nível 10+) ----------
  enguia: {
    name: 'Enguia de Corrente', level: 11, zone: 'bravo', sea: 'correntes', count: 10,
    hp: 420, speed: 145, dmg: 17, cooldown: 1.7, range: 250, aggro: 380, burns: false, dodge: 0.12, respawn: 30,
    gold: [140, 210], xp: [170, 220],
    loot: [
      { item: 'corrente', chance: 0.25, min: 10, max: 20 },
      { item: 'kit', chance: 0.05, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.04, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 185, scale: 1.05,
  },
  recifal: {
    name: 'Serpe Recifal', level: 14, zone: 'bravo', sea: 'correntes', count: 8,
    hp: 600, speed: 130, dmg: 20, cooldown: 1.8, range: 260, aggro: 380, burns: false, dodge: 0.08, dr: 0.05, respawn: 35,
    gold: [190, 280], xp: [240, 300],
    loot: [
      { item: 'foguete', chance: 0.2, min: 2, max: 4 },
      { item: 'bilhete', chance: 0.05, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 140, scale: 1.15,
  },
  hidra: {
    name: 'Hidra dos Recifes', level: 17, zone: 'bravo', sea: 'correntes', count: 5,
    hp: 900, speed: 120, dmg: 25, cooldown: 2, range: 280, aggro: 400, burns: true, dodge: 0.05, dr: 0.08, respawn: 45,
    gold: [280, 400], xp: [340, 420],
    loot: [
      { item: 'brasa', chance: 0.4, min: 10, max: 25 },
      { item: 'escudo', chance: 0.08, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.07, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 30, scale: 1.35,
  },
  // ---------- Mar da Tormenta (nível 20+) ----------
  trovao: {
    name: 'Serpe do Trovão', level: 21, zone: 'bravo', sea: 'tormenta', count: 9,
    hp: 1200, speed: 150, dmg: 30, cooldown: 1.7, range: 270, aggro: 420, burns: false, dodge: 0.14, respawn: 35,
    gold: [380, 520], xp: [480, 580],
    loot: [
      { item: 'foguete', chance: 0.3, min: 3, max: 6 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 250, scale: 1.2,
  },
  devoradora: {
    name: 'Devoradora Negra', level: 25, zone: 'bravo', sea: 'tormenta', count: 6,
    hp: 1700, speed: 135, dmg: 36, cooldown: 1.9, range: 280, aggro: 420, burns: false, dodge: 0.08, dr: 0.1, respawn: 45,
    gold: [520, 700], xp: [650, 780],
    loot: [
      { item: 'kit', chance: 0.15, min: 1, max: 1 },
      { item: 'escudo', chance: 0.1, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.08, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 330, scale: 1.45,
  },
  colosso: {
    name: 'Colosso da Tormenta', level: 28, zone: 'bravo', sea: 'tormenta', count: 3,
    hp: 2600, speed: 110, dmg: 44, cooldown: 2.3, range: 300, aggro: 450, burns: true, dodge: 0.03, dr: 0.15, respawn: 60,
    gold: [800, 1100], xp: [950, 1100],
    loot: [
      { item: 'mina', chance: 0.4, min: 2, max: 4 },
      { item: 'escudo', chance: 0.2, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 280, scale: 1.9,
  },
};
export const MONSTER_KEYS = Object.keys(MONSTERS) as MonsterKey[];
export const isMonsterKey = (k: unknown): k is MonsterKey => typeof k === 'string' && k in MONSTERS;

/** O chefão volta entre `min` e `max` segundos depois de afundar (e no início do servidor). */
export const BOSS_RESPAWN = { min: 6 * 60, max: 10 * 60, firstMin: 90, firstMax: 180 } as const;
/** Para dividir a recompensa do chefão, conta quem causou pelo menos esta fração do dano. */
export const BOSS_SHARE_MIN = 0.05;

// ---------- comportamento ----------
/** Criaturas deixam em paz capitães com esta diferença de nível ou mais, a não ser que levem tiro deles. */
export const IGNORE_GAP = 6;
/** A criatura ignora este capitão? (o chefão nunca ignora ninguém) */
export const monsterIgnores = (def: MonsterDef, captainLevel: number) => !def.boss && captainLevel - def.level >= IGNORE_GAP;

/** Faixa de distância ao porto onde a criatura nasce e passeia. */
export function monsterBand(zone: ZoneKey): { lo: number; hi: number } {
  const z = ZONES[zone];
  return { lo: Math.max(z.from + 80, HARBOR.r + 250), hi: Math.min(z.to - 80, 3000) };
}
/** A criatura não persegue ninguém para dentro de uma zona mais calma que a dela (com esta folga). */
export const ZONE_GRACE = 120;
