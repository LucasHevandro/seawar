// Zonas de perigo e criaturas marinhas. Quanto mais longe do porto, mais forte o mar.
import type { ElementKey } from './factions.ts';
import { HARBOR, type StockKey } from './constants.ts';
import type { MapKey } from './maps.ts';
import type { FortKey } from './clan.ts';

// ---------- zonas ----------
export type ZoneKey = 'calmas' | 'aberto' | 'bravo';
export interface ZoneDef {
  name: string;
  /** distância ao centro do porto: [início, fim) */
  from: number; to: number;
  /** o que se encontra lá */
  hint: string;
  color: string;
}
export const ZONES: Record<ZoneKey, ZoneDef> = {
  calmas: { name: 'Águas Calmas', from: 0, to: 1950, hint: 'criaturas fracas', color: '#8fd3a8' },
  aberto: { name: 'Mar Aberto', from: 1950, to: 3300, hint: 'criaturas médias e corsários', color: '#f0c65a' },
  bravo:  { name: 'Mar Bravo', from: 3300, to: Infinity, hint: 'criaturas fortes e saqueadores', color: '#ff7a5a' },
};
export const ZONE_KEYS: ZoneKey[] = ['calmas', 'aberto', 'bravo'];

export function zoneAt(x: number, y: number): ZoneKey {
  const d = Math.hypot(x - HARBOR.x, y - HARBOR.y);
  return ZONE_KEYS.find((k) => d < ZONES[k].to) ?? 'bravo';
}

// ---------- criaturas ----------
export type MonsterKey = 'serpe' | 'abissal' | 'brasa' | 'leviata' | 'guardiao'
  | 'enguia' | 'recifal' | 'hidra' | 'trovao' | 'devoradora' | 'colosso'
  | 'corsario' | 'saqueador' | 'bucaneiro' | 'cacador'
  | 'alm_farol' | 'alm_correntes' | 'alm_tormenta'
  | 'forte_farol' | 'forte_correntes' | 'forte_tormenta'
  | 'kraken'
  | 'cinzenta' | 'vulcanica' | 'tita' | 'incendiario' | 'alm_cinzas' | 'forte_cinzas'
  | 'afogado' | 'senhor_fenda'
  | 'miragem' | 'escaravelho' | 'espirito' | 'corsario_dunas' | 'alm_miragens' | 'forte_miragens'
  | 'sombra' | 'leviata_eclipse' | 'espectral' | 'alm_eclipse' | 'forte_eclipse'
  | 'amotinado' | 'alm_motim' | 'rei_motim' | 'rainha_abismo'
  | 'mercenario'
  | 'baleia_lanternas' | 'tartaruga_dourada' | 'polvo_festa' | 'galeao_afogado'
  | 'medusa' | 'couracada' | 'corsario_algas' | 'orca' | 'narval' | 'baleeiro';

export interface LootDrop { item: StockKey; chance: number; min: number; max: number }
export interface MonsterDef {
  name: string;
  /** força, de 1 a 60: entra em saque, cristais, reputação, liga e abordagem (o nível mostrado é o do mar) */
  power: number;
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
  /** segundos, no mínimo, até outra aparecer (a espera é sorteada: veja respawnWait) */
  respawn: number;
  gold: [number, number];
  xp: [number, number];
  loot: LootDrop[];
  boss?: boolean;
  /** navio pirata: casco pintado desta cor; nascem `count` × `fleet` navios, cada um na sua rota */
  pirate?: { color: string; fleet: [number, number] };
  /** almirante: surge depois da cota de piratas afundados, com escolta deste tipo; recompensa dividida pelo dano */
  admiral?: { escort: MonsterKey };
  /** criatura de evento (Caçada ao Kraken): recompensa dividida pelo dano, como o chefão */
  event?: boolean;
  /** elemento da criatura (Mar das Cinzas em diante): veja factions.ts */
  element?: ElementKey;
  /** forte de clã: não navega nem dá recompensa; afundar troca o dono (veja clan.ts) */
  fort?: FortKey;
  /** criatura de temporada (veja seasons.ts): paga a moeda da temporada a quem divide */
  season?: true;
  /** pérolas para cada capitão que divide a recompensa (chefão e almirantes) */
  pearls?: [number, number];
  /** moeda regional do mar dela (veja regions.ts), para cada capitão que divide a recompensa */
  coin?: [number, number];
  /** visual provisório: sprite da serpente (ou do modelo de navio, nos piratas) com outra cor e tamanho, até chegar arte própria */
  sprite: string; hue: number; scale: number;
}

export const MONSTERS: Record<MonsterKey, MonsterDef> = {
  serpe: {
    name: 'Serpe Coralina', power: 1, zone: 'calmas', count: 12,
    hp: 60, speed: 110, dmg: 7, cooldown: 2, range: 220, aggro: 320, burns: false, respawn: 15,
    gold: [15, 35], xp: [20, 30],
    loot: [{ item: 'corrente', chance: 0.15, min: 5, max: 10 }],
    sprite: 'serpent', hue: 0, scale: 1,
  },
  abissal: {
    name: 'Serpe Abissal', power: 5, zone: 'aberto', count: 9,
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
    name: 'Serpe de Brasa', power: 9, zone: 'bravo', count: 7,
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
    name: 'Leviatã Ancestral', power: 15, zone: 'bravo', count: 0, boss: true, pearls: [3, 5],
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
    name: 'Guardião das Brumas', power: 12, zone: 'bravo', count: 0,
    hp: 900, speed: 115, dmg: 20, cooldown: 2, range: 280, aggro: 2000, burns: false, dodge: 0.06, dr: 0.12, respawn: 0,
    gold: [250, 350], xp: [300, 300],
    loot: [{ item: 'bilhete', chance: 0.25, min: 1, max: 1 }],
    sprite: 'serpent', hue: 200, scale: 1.75,
  },
  // ---------- Mar das Correntes ----------
  enguia: {
    name: 'Enguia de Corrente', power: 11, zone: 'bravo', sea: 'correntes', count: 10,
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
    name: 'Serpe Recifal', power: 14, zone: 'bravo', sea: 'correntes', count: 8,
    hp: 600, speed: 130, dmg: 20, cooldown: 1.8, range: 260, aggro: 380, burns: false, dodge: 0.08, dr: 0.05, respawn: 35,
    gold: [190, 280], xp: [240, 300],
    loot: [
      { item: 'foguete', chance: 0.2, min: 2, max: 4 },
      { item: 'bilhete', chance: 0.05, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 140, scale: 1.15,
  },
  hidra: {
    name: 'Hidra dos Recifes', power: 17, zone: 'bravo', sea: 'correntes', count: 5,
    hp: 900, speed: 120, dmg: 25, cooldown: 2, range: 280, aggro: 400, burns: true, dodge: 0.05, dr: 0.08, respawn: 45,
    gold: [280, 400], xp: [340, 420],
    loot: [
      { item: 'brasa', chance: 0.4, min: 10, max: 25 },
      { item: 'escudo', chance: 0.08, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.07, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 30, scale: 1.35,
  },
  // ---------- Mar da Tormenta ----------
  trovao: {
    name: 'Serpe do Trovão', power: 21, zone: 'bravo', sea: 'tormenta', count: 9,
    hp: 1200, speed: 150, dmg: 30, cooldown: 1.7, range: 270, aggro: 420, burns: false, dodge: 0.14, respawn: 35,
    gold: [380, 520], xp: [480, 580],
    loot: [
      { item: 'foguete', chance: 0.3, min: 3, max: 6 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 250, scale: 1.2,
  },
  devoradora: {
    name: 'Devoradora Negra', power: 25, zone: 'bravo', sea: 'tormenta', count: 6,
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
    name: 'Colosso da Tormenta', power: 28, zone: 'bravo', sea: 'tormenta', count: 3,
    hp: 2600, speed: 110, dmg: 44, cooldown: 2.3, range: 300, aggro: 450, burns: true, dodge: 0.03, dr: 0.15, respawn: 60,
    gold: [800, 1100], xp: [950, 1100],
    loot: [
      { item: 'mina', chance: 0.4, min: 2, max: 4 },
      { item: 'escudo', chance: 0.2, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 280, scale: 1.9,
  },
  // ---------- Mar do Sargaço (ao sul das Correntes) ----------
  medusa: {
    name: 'Água-viva Gigante', power: 15, zone: 'bravo', sea: 'sargaco', count: 10,
    hp: 680, speed: 115, dmg: 21, cooldown: 1.6, range: 230, aggro: 360, burns: false, dodge: 0.06, dr: 0.04, respawn: 30,
    gold: [210, 300], xp: [260, 320],
    loot: [
      { item: 'corrente', chance: 0.3, min: 15, max: 25 },
      { item: 'kit', chance: 0.06, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.05, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 300, scale: 1.1,
  },
  couracada: {
    name: 'Tartaruga Couraçada', power: 18, zone: 'bravo', sea: 'sargaco', count: 5,
    hp: 1300, speed: 95, dmg: 27, cooldown: 2.1, range: 270, aggro: 380, burns: false, dodge: 0.02, dr: 0.18, respawn: 45,
    gold: [340, 460], xp: [400, 480],
    loot: [
      { item: 'escudo', chance: 0.12, min: 1, max: 1 },
      { item: 'mina', chance: 0.2, min: 1, max: 2 },
      { item: 'bilhete', chance: 0.07, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 95, scale: 1.5,
  },
  corsario_algas: {
    name: 'Corsário das Algas', power: 17, zone: 'bravo', sea: 'sargaco', count: 2, pirate: { color: '#2f5a2a', fleet: [2, 3] },
    hp: 700, speed: 145, dmg: 11, cooldown: 1.8, range: 360, aggro: 440, burns: false, dodge: 0.07, dr: 0.08, respawn: 50,
    gold: [320, 430], xp: [360, 440],
    loot: [
      { item: 'foguete', chance: 0.25, min: 3, max: 5 },
      { item: 'arpao', chance: 0.3, min: 10, max: 18 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'fragata', hue: 0, scale: 1.35,
  },
  // ---------- Mar do Degelo (ao sul da Tormenta) ----------
  orca: {
    name: 'Orca Glacial', power: 25, zone: 'bravo', sea: 'degelo', count: 9,
    hp: 1650, speed: 160, dmg: 35, cooldown: 1.7, range: 270, aggro: 430, burns: false, dodge: 0.13, respawn: 35,
    gold: [520, 680], xp: [640, 760],
    loot: [
      { item: 'corrente', chance: 0.3, min: 20, max: 30 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.07, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 200, scale: 1.3,
  },
  narval: {
    name: 'Narval Lanceiro', power: 28, zone: 'bravo', sea: 'degelo', count: 4,
    hp: 2500, speed: 130, dmg: 46, cooldown: 2.2, range: 320, aggro: 460, burns: false, dodge: 0.06, dr: 0.14, respawn: 55,
    gold: [800, 1050], xp: [940, 1080],
    loot: [
      { item: 'escudo', chance: 0.2, min: 1, max: 1 },
      { item: 'foguete', chance: 0.3, min: 4, max: 6 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 175, scale: 1.75,
  },
  baleeiro: {
    name: 'Baleeiro Renegado', power: 26, zone: 'bravo', sea: 'degelo', count: 2, pirate: { color: '#5a6a78', fleet: [2, 3] },
    hp: 1100, speed: 140, dmg: 15, cooldown: 1.9, range: 370, aggro: 450, burns: false, dodge: 0.05, dr: 0.1, respawn: 55,
    gold: [560, 740], xp: [660, 800],
    loot: [
      { item: 'arpao', chance: 0.4, min: 15, max: 25 },
      { item: 'kit', chance: 0.12, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.08, min: 1, max: 1 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.55,
  },
  // ---------- Mar das Cinzas (soltam obsidiana) ----------
  cinzenta: {
    name: 'Serpe de Cinza', power: 31, zone: 'bravo', element: 'raio', sea: 'cinzas', count: 9, coin: [1, 2],
    hp: 2600, speed: 150, dmg: 50, cooldown: 1.7, range: 280, aggro: 430, burns: false, dodge: 0.12, respawn: 35,
    gold: [620, 820], xp: [620, 720],
    loot: [
      { item: 'foguete', chance: 0.3, min: 4, max: 7 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 15, scale: 1.25,
  },
  vulcanica: {
    name: 'Fera Vulcânica', power: 35, zone: 'bravo', element: 'fogo', sea: 'cinzas', count: 6, coin: [2, 3],
    hp: 3600, speed: 135, dmg: 58, cooldown: 1.9, range: 290, aggro: 430, burns: true, dodge: 0.07, dr: 0.12, respawn: 45,
    gold: [850, 1100], xp: [820, 920],
    loot: [
      { item: 'mina', chance: 0.3, min: 2, max: 3 },
      { item: 'escudo', chance: 0.12, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 5, scale: 1.55,
  },
  tita: {
    name: 'Titã de Obsidiana', power: 38, zone: 'bravo', element: 'terra', sea: 'cinzas', count: 3, coin: [4, 6],
    hp: 5400, speed: 105, dmg: 70, cooldown: 2.3, range: 310, aggro: 460, burns: true, dodge: 0.03, dr: 0.18, respawn: 60,
    gold: [1300, 1700], xp: [1150, 1300],
    loot: [
      { item: 'kit', chance: 0.25, min: 1, max: 2 },
      { item: 'escudo', chance: 0.25, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 300, scale: 2,
  },
  // ---------- Baía do Motim (raide) ----------
  amotinado: {
    name: 'Amotinado', power: 28, zone: 'bravo', sea: 'motim', count: 7, pirate: { color: '#6a4a1a', fleet: [2, 3] },
    hp: 2300, speed: 150, dmg: 44, cooldown: 1.7, range: 300, aggro: 460, burns: false, dodge: 0.1, dr: 0.08, respawn: 30,
    gold: [520, 700], xp: [520, 640],
    loot: [
      { item: 'marujo', chance: 0.3, min: 2, max: 4 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
    ],
    sprite: 'galeao', hue: 35, scale: 1,
  },
  // ---------- criaturas de temporada (sobem no Mar Bravo do Mar do Farol) ----------
  baleia_lanternas: {
    name: 'Baleia das Lanternas', power: 24, zone: 'bravo', count: 0, event: true, season: true, pearls: [3, 5],
    hp: 16000, speed: 90, dmg: 40, cooldown: 2.2, range: 380, aggro: 620, burns: false, dodge: 0.04, dr: 0.15, respawn: 0,
    gold: [3000, 4000], xp: [2500, 2500], loot: [{ item: 'geada', chance: 1, min: 30, max: 60 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'serpent', hue: 175, scale: 2.6,
  },
  tartaruga_dourada: {
    name: 'Tartaruga Dourada', power: 24, zone: 'bravo', count: 0, event: true, season: true, pearls: [3, 5],
    hp: 18000, speed: 70, dmg: 36, cooldown: 2.4, range: 360, aggro: 600, burns: false, dodge: 0.02, dr: 0.25, respawn: 0,
    gold: [3000, 4000], xp: [2500, 2500], loot: [{ item: 'brasa', chance: 1, min: 30, max: 60 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'serpent', hue: 40, scale: 2.4,
  },
  polvo_festa: {
    name: 'Polvo de Festa', power: 24, zone: 'bravo', count: 0, event: true, season: true, pearls: [3, 5],
    hp: 15000, speed: 100, dmg: 42, cooldown: 2, range: 380, aggro: 620, burns: true, dodge: 0.05, dr: 0.12, respawn: 0,
    gold: [3000, 4000], xp: [2500, 2500], loot: [{ item: 'foguete', chance: 1, min: 3, max: 6 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'serpent', hue: 300, scale: 2.4,
  },
  galeao_afogado: {
    name: 'Galeão Afogado', power: 24, zone: 'bravo', count: 0, event: true, season: true, pearls: [3, 5], pirate: { color: '#2a4a30', fleet: [1, 1] },
    hp: 17000, speed: 110, dmg: 44, cooldown: 2, range: 380, aggro: 620, burns: false, dodge: 0.05, dr: 0.15, respawn: 0,
    gold: [3000, 4000], xp: [2500, 2500], loot: [{ item: 'peconha', chance: 1, min: 30, max: 60 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'galeao', hue: 90, scale: 1.3,
  },
  /** frota mercenária de clã (veja MERC em clan.ts): não nasce sozinha, não leva dano nem dá recompensa */
  mercenario: {
    name: 'Mercenário', power: 30, zone: 'bravo', count: 0, pirate: { color: '#5a5a5a', fleet: [1, 1] },
    hp: 5000, speed: 230, dmg: 70, cooldown: 1.6, range: 320, aggro: 0, burns: false, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [],
    sprite: 'galeao', hue: 0, scale: 0.85,
  },
  alm_motim: {
    name: 'Capitão Motineiro', power: 36, zone: 'bravo', sea: 'motim', count: 0, admiral: { escort: 'amotinado' }, pearls: [10, 16], pirate: { color: '#3a2508', fleet: [1, 1] },
    hp: 26000, speed: 120, dmg: 95, cooldown: 1.8, range: 340, aggro: 560, burns: true, dodge: 0.05, dr: 0.2, respawn: 0,
    gold: [6000, 8000], xp: [5000, 6500],
    loot: [
      { item: 'medalhao', chance: 0.5, min: 1, max: 1 },
      { item: 'sabre', chance: 0.6, min: 4, max: 8 },
    ],
    sprite: 'galeao', hue: 30, scale: 1.45,
  },
  rei_motim: {
    name: 'Rei das Marés Negras', power: 45, zone: 'bravo', sea: 'motim', count: 0, boss: true, pearls: [20, 30],
    hp: 90000, speed: 90, dmg: 140, cooldown: 2, range: 380, aggro: 700, burns: true, dodge: 0.02, dr: 0.25, respawn: 0,
    gold: [15000, 20000], xp: [12000, 15000],
    loot: [
      { item: 'medalhao', chance: 1, min: 1, max: 2 },
      { item: 'escudo', chance: 1, min: 2, max: 3 },
    ],
    sprite: 'serpent', hue: 200, scale: 2.6,
  },
  rainha_abismo: {
    name: 'Rainha do Abismo', power: 42, zone: 'bravo', element: 'gelo', count: 0,
    hp: 30000, speed: 110, dmg: 150, cooldown: 2.1, range: 360, aggro: 900, burns: false, dodge: 0.03, dr: 0.2, respawn: 0,
    gold: [3000, 4000], xp: [3000, 4000],
    loot: [],
    sprite: 'serpent', hue: 220, scale: 2.4,
  },
  // ---------- Mar das Miragens (soltam âmbar) ----------
  miragem: {
    name: 'Serpe das Miragens', power: 41, zone: 'bravo', element: 'fogo', sea: 'miragens', count: 9, coin: [1, 2],
    hp: 6200, speed: 160, dmg: 78, cooldown: 1.7, range: 300, aggro: 440, burns: false, dodge: 0.16, respawn: 35,
    gold: [1500, 1900], xp: [1400, 1600],
    loot: [
      { item: 'foguete', chance: 0.3, min: 5, max: 8 },
      { item: 'amuleto', chance: 0.1, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 45, scale: 1.4,
  },
  escaravelho: {
    name: 'Escaravelho de Areia', power: 44, zone: 'bravo', element: 'terra', sea: 'miragens', count: 6, coin: [2, 3],
    hp: 8800, speed: 120, dmg: 88, cooldown: 2, range: 300, aggro: 440, burns: false, dodge: 0.05, dr: 0.22, respawn: 45,
    gold: [2000, 2500], xp: [1900, 2100],
    loot: [
      { item: 'placa', chance: 0.35, min: 10, max: 20 },
      { item: 'escudo', chance: 0.15, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 75, scale: 1.7,
  },
  espirito: {
    name: 'Espírito das Dunas', power: 47, zone: 'bravo', element: 'raio', sea: 'miragens', count: 3, coin: [4, 7],
    hp: 13000, speed: 140, dmg: 105, cooldown: 2.1, range: 330, aggro: 480, burns: true, dodge: 0.12, dr: 0.18, respawn: 60,
    gold: [3000, 3800], xp: [2700, 3000],
    loot: [
      { item: 'kit', chance: 0.3, min: 1, max: 2 },
      { item: 'amuleto', chance: 0.25, min: 1, max: 2 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 170, scale: 2.1,
  },
  corsario_dunas: {
    name: 'Corsário das Dunas', power: 45, zone: 'bravo', sea: 'miragens', count: 2, pirate: { color: '#8a6a24', fleet: [2, 3] }, coin: [2, 4],
    hp: 4800, speed: 150, dmg: 32, cooldown: 1.8, range: 400, aggro: 470, burns: false, dodge: 0.08, dr: 0.15, respawn: 55,
    gold: [1900, 2400], xp: [1800, 2000],
    loot: [
      { item: 'polvora', chance: 0.3, min: 10, max: 20 },
      { item: 'bilhete', chance: 1, min: 2, max: 3 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.8,
  },
  alm_miragens: {
    name: 'Almirante Sol-Poente', power: 49, zone: 'bravo', sea: 'miragens', count: 0, admiral: { escort: 'corsario_dunas' }, pearls: [12, 18], coin: [18, 26], pirate: { color: '#5a3f0c', fleet: [1, 1] },
    hp: 32000, speed: 125, dmg: 110, cooldown: 2, range: 440, aggro: 580, burns: true, dodge: 0.04, dr: 0.22, respawn: 0,
    gold: [12000, 15000], xp: [9000, 9000],
    loot: [
      { item: 'escudo', chance: 1, min: 3, max: 5 },
      { item: 'amuleto', chance: 1, min: 2, max: 3 },
      { item: 'bilhete', chance: 1, min: 3, max: 4 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.95,
  },
  // ---------- Mar do Eclipse (soltam estilhas de eclipse) ----------
  sombra: {
    name: 'Sombra Abissal', power: 52, zone: 'bravo', element: 'gelo', sea: 'eclipse', count: 9, coin: [1, 2],
    hp: 14000, speed: 165, dmg: 120, cooldown: 1.7, range: 310, aggro: 460, burns: false, dodge: 0.18, dr: 0.1, respawn: 35,
    gold: [3200, 4000], xp: [3000, 3400],
    loot: [
      { item: 'peconha', chance: 0.3, min: 15, max: 30 },
      { item: 'kit', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 260, scale: 1.6,
  },
  leviata_eclipse: {
    name: 'Leviatã do Eclipse', power: 56, zone: 'bravo', element: 'gelo', sea: 'eclipse', count: 3, coin: [6, 10],
    hp: 34000, speed: 100, dmg: 160, cooldown: 2.4, range: 340, aggro: 500, burns: true, dodge: 0.04, dr: 0.26, respawn: 75,
    gold: [6500, 8000], xp: [6000, 6600],
    loot: [
      { item: 'escudo', chance: 0.3, min: 1, max: 2 },
      { item: 'sangria', chance: 0.3, min: 20, max: 40 },
      { item: 'bilhete', chance: 0.15, min: 1, max: 2 },
    ],
    sprite: 'serpent', hue: 280, scale: 2.7,
  },
  espectral: {
    name: 'Nau Espectral', power: 54, zone: 'bravo', sea: 'eclipse', count: 2, pirate: { color: '#2b2a4a', fleet: [2, 3] }, coin: [3, 5],
    hp: 9500, speed: 155, dmg: 52, cooldown: 1.8, range: 420, aggro: 480, burns: false, dodge: 0.12, dr: 0.18, respawn: 55,
    gold: [3600, 4400], xp: [3400, 3800],
    loot: [
      { item: 'placa', chance: 0.3, min: 15, max: 25 },
      { item: 'bilhete', chance: 1, min: 2, max: 4 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.85,
  },
  alm_eclipse: {
    name: 'Almirante Meia-Noite', power: 59, zone: 'bravo', sea: 'eclipse', count: 0, admiral: { escort: 'espectral' }, pearls: [20, 30], coin: [25, 40], pirate: { color: '#120f22', fleet: [1, 1] },
    hp: 70000, speed: 130, dmg: 170, cooldown: 2, range: 460, aggro: 600, burns: true, dodge: 0.05, dr: 0.25, respawn: 0,
    gold: [25000, 30000], xp: [18000, 18000],
    loot: [
      { item: 'escudo', chance: 1, min: 4, max: 6 },
      { item: 'kit', chance: 1, min: 3, max: 4 },
      { item: 'bilhete', chance: 1, min: 4, max: 5 },
    ],
    sprite: 'galeao', hue: 0, scale: 2.1,
  },
  // ---------- chefes dos mapas bônus (só na última onda) ----------
  afogado: {
    name: 'Capitão Afogado', power: 18, zone: 'bravo', count: 0, pirate: { color: '#1d3a3a', fleet: [1, 1] },
    hp: 2600, speed: 120, dmg: 30, cooldown: 2, range: 380, aggro: 2000, burns: false, dodge: 0.05, dr: 0.14, respawn: 0,
    gold: [600, 800], xp: [600, 600],
    loot: [{ item: 'sabre', chance: 0.5, min: 2, max: 4 }],
    sprite: 'galeao', hue: 0, scale: 1.6,
  },
  senhor_fenda: {
    name: 'Senhor da Fenda', power: 40, zone: 'bravo', element: 'fogo', count: 0, coin: [6, 10],
    hp: 9000, speed: 100, dmg: 80, cooldown: 2.2, range: 330, aggro: 2000, burns: true, dodge: 0.03, dr: 0.2, respawn: 0,
    gold: [1800, 2200], xp: [1500, 1500],
    loot: [{ item: 'bilhete', chance: 0.4, min: 1, max: 1 }],
    sprite: 'serpent', hue: 350, scale: 2.4,
  },
  // ---------- frotas piratas (navios: canhões de longo alcance, cada um na sua rota) ----------
  // cada navio bate bem menos que uma criatura do mesmo nível: é comum brigar com mais de um
  // (medido para o navio típico do nível: um bergantim nível 9 vence 3 corsários com 1/3 do casco)
  corsario: {
    name: 'Corsário do Recife', power: 6, zone: 'aberto', count: 2, pirate: { color: '#262626', fleet: [2, 3] },
    hp: 150, speed: 150, dmg: 4, cooldown: 1.8, range: 340, aggro: 420, burns: false, dodge: 0.1, respawn: 40,
    gold: [70, 110], xp: [65, 85],
    loot: [
      { item: 'corrente', chance: 0.3, min: 10, max: 20 },
      { item: 'foguete', chance: 0.2, min: 2, max: 4 },
      { item: 'arpao', chance: 0.3, min: 5, max: 10 },
    ],
    sprite: 'escuna', hue: 0, scale: 0.92,
  },
  saqueador: {
    name: 'Saqueador Rubro', power: 10, zone: 'bravo', count: 2, pirate: { color: '#7a1616', fleet: [2, 3] },
    hp: 280, speed: 150, dmg: 6, cooldown: 1.8, range: 350, aggro: 430, burns: false, dodge: 0.08, dr: 0.04, respawn: 45,
    gold: [130, 190], xp: [130, 170],
    loot: [
      { item: 'brasa', chance: 0.3, min: 10, max: 20 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
      { item: 'arpao', chance: 0.3, min: 8, max: 14 },
      { item: 'bilhete', chance: 0.04, min: 1, max: 1 },
    ],
    sprite: 'bergantim', hue: 0, scale: 1.12,
  },
  bucaneiro: {
    name: 'Bucaneiro das Correntes', power: 15, zone: 'bravo', sea: 'correntes', count: 2, pirate: { color: '#14524f', fleet: [2, 3] },
    hp: 560, speed: 150, dmg: 9, cooldown: 1.8, range: 360, aggro: 440, burns: false, dodge: 0.07, dr: 0.07, respawn: 50,
    gold: [260, 360], xp: [300, 380],
    loot: [
      { item: 'foguete', chance: 0.25, min: 3, max: 5 },
      { item: 'escudo', chance: 0.06, min: 1, max: 1 },
      { item: 'arpao', chance: 0.3, min: 10, max: 18 },
      { item: 'bilhete', chance: 0.05, min: 1, max: 1 },
    ],
    sprite: 'fragata', hue: 0, scale: 1.3,
  },
  cacador: {
    name: 'Caçador da Tormenta', power: 24, zone: 'bravo', sea: 'tormenta', count: 2, pirate: { color: '#3d2650', fleet: [2, 3] },
    hp: 1000, speed: 140, dmg: 14, cooldown: 1.9, range: 370, aggro: 450, burns: false, dodge: 0.05, dr: 0.1, respawn: 55,
    gold: [500, 680], xp: [620, 760],
    loot: [
      { item: 'mina', chance: 0.25, min: 2, max: 3 },
      { item: 'kit', chance: 0.12, min: 1, max: 1 },
      { item: 'arpao', chance: 0.3, min: 12, max: 20 },
      { item: 'bilhete', chance: 0.08, min: 1, max: 1 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.5,
  },
  incendiario: {
    name: 'Incendiário das Cinzas', power: 34, zone: 'bravo', sea: 'cinzas', count: 2, pirate: { color: '#5a1d0c', fleet: [2, 3] }, coin: [2, 3],
    hp: 2100, speed: 140, dmg: 22, cooldown: 1.9, range: 380, aggro: 460, burns: true, dodge: 0.05, dr: 0.12, respawn: 55,
    gold: [800, 1050], xp: [780, 900],
    loot: [
      { item: 'mina', chance: 0.25, min: 2, max: 4 },
      { item: 'kit', chance: 0.12, min: 1, max: 1 },
      { item: 'arpao', chance: 0.3, min: 15, max: 25 },
      { item: 'bilhete', chance: 0.08, min: 1, max: 1 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.55,
  },
  // ---------- almirantes (surgem pela cota de piratas afundados no mar) ----------
  alm_farol: {
    name: 'Almirante Corvo-Negro', power: 14, zone: 'bravo', count: 0, admiral: { escort: 'saqueador' }, pearls: [2, 4], pirate: { color: '#111111', fleet: [1, 1] },
    hp: 2400, speed: 135, dmg: 24, cooldown: 1.9, range: 380, aggro: 520, burns: false, dodge: 0.04, dr: 0.14, respawn: 0,
    gold: [900, 1200], xp: [900, 900],
    loot: [
      { item: 'arpao', chance: 1, min: 20, max: 30 },
      { item: 'kit', chance: 1, min: 2, max: 3 },
      { item: 'escudo', chance: 0.6, min: 1, max: 2 },
      { item: 'bilhete', chance: 1, min: 1, max: 2 },
    ],
    sprite: 'fragata', hue: 0, scale: 1.55,
  },
  alm_correntes: {
    name: 'Almirante das Marés', power: 19, zone: 'bravo', sea: 'correntes', count: 0, admiral: { escort: 'bucaneiro' }, pearls: [4, 6], pirate: { color: '#0b3b39', fleet: [1, 1] },
    hp: 4200, speed: 130, dmg: 32, cooldown: 1.9, range: 390, aggro: 520, burns: false, dodge: 0.04, dr: 0.15, respawn: 0,
    gold: [1800, 2300], xp: [1700, 1700],
    loot: [
      { item: 'arpao', chance: 1, min: 25, max: 40 },
      { item: 'escudo', chance: 1, min: 1, max: 2 },
      { item: 'foguete', chance: 1, min: 6, max: 10 },
      { item: 'bilhete', chance: 1, min: 1, max: 2 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.6,
  },
  alm_tormenta: {
    name: 'Almirante Tempestade', power: 29, zone: 'bravo', sea: 'tormenta', count: 0, admiral: { escort: 'cacador' }, pearls: [6, 9], pirate: { color: '#2a1238', fleet: [1, 1] },
    hp: 7000, speed: 125, dmg: 46, cooldown: 2, range: 400, aggro: 540, burns: true, dodge: 0.03, dr: 0.17, respawn: 0,
    gold: [3200, 4000], xp: [3000, 3000],
    loot: [
      { item: 'arpao', chance: 1, min: 30, max: 50 },
      { item: 'escudo', chance: 1, min: 2, max: 3 },
      { item: 'mina', chance: 1, min: 3, max: 5 },
      { item: 'bilhete', chance: 1, min: 2, max: 3 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.75,
  },
  alm_cinzas: {
    name: 'Almirante Brasa-Viva', power: 39, zone: 'bravo', sea: 'cinzas', count: 0, admiral: { escort: 'incendiario' }, pearls: [8, 12], coin: [10, 15], pirate: { color: '#3a0d05', fleet: [1, 1] },
    hp: 14000, speed: 120, dmg: 72, cooldown: 2, range: 420, aggro: 560, burns: true, dodge: 0.03, dr: 0.2, respawn: 0,
    gold: [5500, 7000], xp: [4500, 4500],
    loot: [
      { item: 'arpao', chance: 1, min: 40, max: 60 },
      { item: 'escudo', chance: 1, min: 3, max: 4 },
      { item: 'kit', chance: 1, min: 2, max: 3 },
      { item: 'bilhete', chance: 1, min: 2, max: 3 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.85,
  },
  // ---------- criatura de evento (aparece na Caçada ao Kraken) ----------
  kraken: {
    name: 'Kraken', power: 18, zone: 'bravo', count: 0, event: true, pearls: [3, 6],
    hp: 9000, speed: 95, dmg: 32, cooldown: 2, range: 380, aggro: 620, burns: false, dodge: 0.05, dr: 0.15, respawn: 0,
    gold: [1800, 2400], xp: [1600, 1600],
    loot: [
      { item: 'kit', chance: 1, min: 2, max: 3 },
      { item: 'arpao', chance: 1, min: 20, max: 40 },
      { item: 'bilhete', chance: 0.6, min: 1, max: 2 },
    ],
    sprite: 'serpent', hue: 230, scale: 2.4,
  },
  // ---------- fortes de clã (um por mar; ficam parados na borda de uma ilha) ----------
  forte_farol: {
    name: 'Forte do Farol', power: 12, zone: 'aberto', count: 0, fort: 'farol',
    hp: 4000, speed: 0, dmg: 16, cooldown: 2.4, range: 430, aggro: 430, burns: false, dodge: 0, dr: 0.2, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 1.6,
  },
  forte_correntes: {
    name: 'Forte das Correntes', power: 20, zone: 'bravo', sea: 'correntes', count: 0, fort: 'correntes',
    hp: 7500, speed: 0, dmg: 26, cooldown: 2.4, range: 450, aggro: 450, burns: false, dodge: 0, dr: 0.22, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 1.75,
  },
  forte_tormenta: {
    name: 'Forte da Tormenta', power: 30, zone: 'bravo', sea: 'tormenta', count: 0, fort: 'tormenta',
    hp: 12000, speed: 0, dmg: 38, cooldown: 2.4, range: 470, aggro: 470, burns: true, dodge: 0, dr: 0.25, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 1.9,
  },
  forte_cinzas: {
    name: 'Forte das Cinzas', power: 40, zone: 'bravo', sea: 'cinzas', count: 0, fort: 'cinzas',
    hp: 19000, speed: 0, dmg: 54, cooldown: 2.4, range: 490, aggro: 490, burns: true, dodge: 0, dr: 0.27, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 2,
  },
  forte_miragens: {
    name: 'Forte das Miragens', power: 50, zone: 'bravo', sea: 'miragens', count: 0, fort: 'miragens',
    hp: 36000, speed: 0, dmg: 90, cooldown: 2.4, range: 500, aggro: 500, burns: true, dodge: 0, dr: 0.28, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 2.1,
  },
  forte_eclipse: {
    name: 'Forte do Eclipse', power: 60, zone: 'bravo', sea: 'eclipse', count: 0, fort: 'eclipse',
    hp: 60000, speed: 0, dmg: 140, cooldown: 2.4, range: 510, aggro: 510, burns: true, dodge: 0, dr: 0.3, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 2.2,
  },
};
export const MONSTER_KEYS = Object.keys(MONSTERS) as MonsterKey[];
export const isMonsterKey = (k: unknown): k is MonsterKey => typeof k === 'string' && Object.hasOwn(MONSTERS, k);

/** O chefão volta entre `min` e `max` segundos depois de afundar (e no início do servidor). */
export const BOSS_RESPAWN = { min: 6 * 60, max: 10 * 60, firstMin: 90, firstMax: 180 } as const;
/** Para dividir a recompensa do chefão, conta quem causou pelo menos esta fração do dano. */
export const BOSS_SHARE_MIN = 0.05;

// ---------- comportamento ----------
/** Monstro do mar: fica parado, não revida e só o arpão o fere. Os outros são navios (canhão) ou fortes. */
export const isBeast = (def: MonsterDef) => !def.pirate && !def.fort;
/** Recompensa dividida pelo dano de cada capitão (chefão e almirantes). */
export const splitReward = (def: MonsterDef) => !!(def.boss || def.admiral || def.event);

/** Faixa de distância ao porto onde a criatura nasce e passeia. */
export function monsterBand(zone: ZoneKey): { lo: number; hi: number } {
  const z = ZONES[zone];
  return { lo: Math.max(z.from + 80, HARBOR.r + 250), hi: Math.min(z.to - 80, 6000) };
}

/** Afundou uma criatura: outra só aparece depois de uma espera sorteada, num ponto qualquer do mar. */
export const respawnWait = (def: MonsterDef, roll: number) => 15 + def.respawn * (1 + roll);

/** Nome com o artigo, para começar uma frase: "O Kraken", "A Baleia das Lanternas". */
export const withArticle = (name: string) => `${/^(Baleia|Tartaruga|Rainha|Serpe|Hidra|Enguia|Orca|Fera|Sombra|Nau|Devoradora|Água)/.test(name) ? 'A' : 'O'} ${name}`;
