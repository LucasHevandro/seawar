// Criaturas marinhas, navios piratas e fortes. Cada tipo vive num mar e aparece em qualquer parte dele.
import type { ElementKey } from './factions.ts';
import type { StockKey } from './constants.ts';
import type { MapKey } from './maps.ts';
import type { FortKey } from './clan.ts';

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
  /** quantas vivem no mar ao mesmo tempo (o chefão é 0: aparece por evento) */
  count: number;
  hp: number; speed: number;
  dmg: number; cooldown: number; range: number;
  /** mar onde vive (padrão: o Mar do Farol) */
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
    name: 'Serpe Coralina', power: 1, count: 12,
    hp: 3500, speed: 110, dmg: 180, cooldown: 2, range: 220, aggro: 320, burns: false, dodge: 0, dr: 0, respawn: 15,
    gold: [540, 660], pearls: [9, 11], xp: [140, 170],
    loot: [{ item: 'corrente', chance: 0.15, min: 100, max: 200 }],
    sprite: 'serpent', hue: 0, scale: 1,
  },
  abissal: {
    name: 'Serpe Abissal', power: 5, count: 9,
    hp: 9900, speed: 125, dmg: 1400, cooldown: 1.9, range: 240, aggro: 360, burns: false, dodge: 0.1, respawn: 25,
    gold: [1400, 1700], pearls: [41, 50], xp: [350, 430],
    loot: [
      { item: 'corrente', chance: 0.3, min: 200, max: 400 },
      { item: 'brasa', chance: 0.2, min: 100, max: 240 },
      { item: 'kit', chance: 0.08, min: 1, max: 1 },
      { item: 'foguete', chance: 0.15, min: 2, max: 4 },
      { item: 'bilhete', chance: 0.03, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 60, scale: 1.2,
  },
  brasa: {
    name: 'Serpe de Brasa', power: 9, count: 7,
    hp: 19000, speed: 130, dmg: 2000, cooldown: 1.8, range: 250, aggro: 380, burns: true, dodge: 0.08, dr: 0.05, respawn: 35,
    gold: [2600, 3200], pearls: [78, 95], xp: [700, 860],
    loot: [
      { item: 'brasa', chance: 0.4, min: 300, max: 600 },
      { item: 'kit', chance: 0.15, min: 1, max: 2 },
      { item: 'mina', chance: 0.2, min: 1, max: 3 },
      { item: 'foguete', chance: 0.2, min: 3, max: 6 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: -150, scale: 1.35,
  },
  leviata: {
    name: 'Leviatã Ancestral', power: 15, count: 0, boss: true, pearls: [300, 500],
    hp: 130000, speed: 95, dmg: 3400, cooldown: 2.4, range: 300, aggro: 450, burns: true, dodge: 0.02, dr: 0.15, respawn: 0,
    gold: [18000, 22000], xp: [4300, 5300],
    loot: [
      { item: 'brasa', chance: 1, min: 800, max: 1600 },
      { item: 'kit', chance: 1, min: 2, max: 3 },
      { item: 'escudo', chance: 0.6, min: 1, max: 2 },
      { item: 'foguete', chance: 1, min: 8, max: 12 },
      { item: 'bilhete', chance: 1, min: 1, max: 2 },
    ],
    sprite: 'serpent', hue: 110, scale: 2.1,
  },
  // só aparece na última onda do Mar das Brumas
  guardiao: {
    name: 'Guardião das Brumas', power: 12, count: 0,
    hp: 52000, speed: 115, dmg: 2600, cooldown: 2, range: 280, aggro: 2000, burns: false, dodge: 0.06, dr: 0.12, respawn: 0,
    gold: [6500, 7900], pearls: [190, 240], xp: [1600, 2000],
    loot: [{ item: 'bilhete', chance: 0.25, min: 1, max: 1 }],
    sprite: 'serpent', hue: 200, scale: 1.75,
  },
  // ---------- Mar das Correntes ----------
  enguia: {
    name: 'Enguia de Corrente', power: 11, sea: 'correntes', count: 10,
    hp: 55000, speed: 145, dmg: 2200, cooldown: 1.7, range: 250, aggro: 380, burns: false, dodge: 0.12, respawn: 30,
    gold: [1900, 2300], pearls: [57, 69], xp: [610, 750],
    loot: [
      { item: 'corrente', chance: 0.25, min: 200, max: 400 },
      { item: 'kit', chance: 0.05, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.04, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 185, scale: 1.05,
  },
  recifal: {
    name: 'Serpe Recifal', power: 14, sea: 'correntes', count: 8,
    hp: 78000, speed: 130, dmg: 2600, cooldown: 1.8, range: 260, aggro: 380, burns: false, dodge: 0.08, dr: 0.05, respawn: 35,
    gold: [2500, 3100], pearls: [76, 93], xp: [850, 1000],
    loot: [
      { item: 'foguete', chance: 0.2, min: 2, max: 4 },
      { item: 'bilhete', chance: 0.05, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 140, scale: 1.15,
  },
  hidra: {
    name: 'Hidra dos Recifes', power: 17, sea: 'correntes', count: 5,
    hp: 120000, speed: 120, dmg: 3300, cooldown: 2, range: 280, aggro: 400, burns: true, dodge: 0.05, dr: 0.08, respawn: 45,
    gold: [3700, 4500], pearls: [110, 130], xp: [1200, 1500],
    loot: [
      { item: 'brasa', chance: 0.4, min: 200, max: 500 },
      { item: 'escudo', chance: 0.08, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.07, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 30, scale: 1.35,
  },
  // ---------- Mar da Tormenta ----------
  trovao: {
    name: 'Serpe do Trovão', power: 21, sea: 'tormenta', count: 9,
    hp: 160000, speed: 150, dmg: 3900, cooldown: 1.7, range: 270, aggro: 420, burns: false, dodge: 0.14, respawn: 35,
    gold: [4900, 5900], pearls: [150, 180], xp: [1700, 2000],
    loot: [
      { item: 'foguete', chance: 0.3, min: 3, max: 6 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 250, scale: 1.2,
  },
  devoradora: {
    name: 'Devoradora Negra', power: 25, sea: 'tormenta', count: 6,
    hp: 220000, speed: 135, dmg: 4700, cooldown: 1.9, range: 280, aggro: 420, burns: false, dodge: 0.08, dr: 0.1, respawn: 45,
    gold: [6600, 8100], pearls: [200, 240], xp: [2300, 2800],
    loot: [
      { item: 'kit', chance: 0.15, min: 1, max: 1 },
      { item: 'escudo', chance: 0.1, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.08, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 330, scale: 1.45,
  },
  colosso: {
    name: 'Colosso da Tormenta', power: 28, sea: 'tormenta', count: 3,
    hp: 340000, speed: 110, dmg: 5700, cooldown: 2.3, range: 300, aggro: 450, burns: true, dodge: 0.03, dr: 0.15, respawn: 60,
    gold: [10000, 13000], pearls: [310, 380], xp: [3200, 3900],
    loot: [
      { item: 'mina', chance: 0.4, min: 2, max: 4 },
      { item: 'escudo', chance: 0.2, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 280, scale: 1.9,
  },
  // ---------- Mar do Sargaço (ao sul das Correntes) ----------
  medusa: {
    name: 'Água-viva Gigante', power: 15, sea: 'sargaco', count: 10,
    hp: 88000, speed: 115, dmg: 2700, cooldown: 1.6, range: 230, aggro: 360, burns: false, dodge: 0.06, dr: 0.04, respawn: 30,
    gold: [2800, 3400], pearls: [83, 100], xp: [910, 1100],
    loot: [
      { item: 'corrente', chance: 0.3, min: 300, max: 500 },
      { item: 'kit', chance: 0.06, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.05, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 300, scale: 1.1,
  },
  couracada: {
    name: 'Tartaruga Couraçada', power: 18, sea: 'sargaco', count: 5,
    hp: 170000, speed: 95, dmg: 3500, cooldown: 2.1, range: 270, aggro: 380, burns: false, dodge: 0.02, dr: 0.18, respawn: 45,
    gold: [4300, 5300], pearls: [130, 160], xp: [1400, 1700],
    loot: [
      { item: 'escudo', chance: 0.12, min: 1, max: 1 },
      { item: 'mina', chance: 0.2, min: 1, max: 2 },
      { item: 'bilhete', chance: 0.07, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 95, scale: 1.5,
  },
  corsario_algas: {
    name: 'Corsário das Algas', power: 17, sea: 'sargaco', count: 2, pirate: { color: '#2f5a2a', fleet: [2, 3] },
    hp: 91000, speed: 145, dmg: 2200, cooldown: 1.8, range: 360, aggro: 440, burns: false, dodge: 0.07, dr: 0.08, respawn: 50,
    gold: [4100, 5000], pearls: [120, 150], xp: [1300, 1500],
    loot: [
      { item: 'foguete', chance: 0.25, min: 3, max: 5 },
      { item: 'arpao', chance: 0.3, min: 10, max: 18 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'fragata', hue: 0, scale: 1.35,
  },
  // ---------- Mar do Degelo (ao sul da Tormenta) ----------
  orca: {
    name: 'Orca Glacial', power: 25, sea: 'degelo', count: 9,
    hp: 210000, speed: 160, dmg: 4600, cooldown: 1.7, range: 270, aggro: 430, burns: false, dodge: 0.13, respawn: 35,
    gold: [6500, 7900], pearls: [190, 240], xp: [2200, 2700],
    loot: [
      { item: 'corrente', chance: 0.3, min: 400, max: 600 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.07, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 200, scale: 1.3,
  },
  narval: {
    name: 'Narval Lanceiro', power: 28, sea: 'degelo', count: 4,
    hp: 330000, speed: 130, dmg: 6000, cooldown: 2.2, range: 320, aggro: 460, burns: false, dodge: 0.06, dr: 0.14, respawn: 55,
    gold: [10000, 12000], pearls: [300, 370], xp: [3200, 3900],
    loot: [
      { item: 'escudo', chance: 0.2, min: 1, max: 1 },
      { item: 'foguete', chance: 0.3, min: 4, max: 6 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 175, scale: 1.75,
  },
  baleeiro: {
    name: 'Baleeiro Renegado', power: 26, sea: 'degelo', count: 2, pirate: { color: '#5a6a78', fleet: [2, 3] },
    hp: 140000, speed: 140, dmg: 3000, cooldown: 1.9, range: 370, aggro: 450, burns: false, dodge: 0.05, dr: 0.1, respawn: 55,
    gold: [7000, 8600], pearls: [210, 260], xp: [2300, 2800],
    loot: [
      { item: 'arpao', chance: 0.4, min: 15, max: 25 },
      { item: 'kit', chance: 0.12, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.08, min: 1, max: 1 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.55,
  },
  // ---------- Mar das Cinzas (soltam obsidiana) ----------
  cinzenta: {
    name: 'Serpe de Cinza', power: 31, element: 'raio', sea: 'cinzas', count: 9, coin: [1, 2],
    hp: 340000, speed: 150, dmg: 6500, cooldown: 1.7, range: 280, aggro: 430, burns: false, dodge: 0.12, respawn: 35,
    gold: [7800, 9500], pearls: [230, 290], xp: [2100, 2600],
    loot: [
      { item: 'foguete', chance: 0.3, min: 4, max: 7 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 15, scale: 1.25,
  },
  vulcanica: {
    name: 'Fera Vulcânica', power: 35, element: 'fogo', sea: 'cinzas', count: 6, coin: [2, 3],
    hp: 470000, speed: 135, dmg: 7500, cooldown: 1.9, range: 290, aggro: 430, burns: true, dodge: 0.07, dr: 0.12, respawn: 45,
    gold: [11000, 13000], pearls: [320, 390], xp: [2700, 3300],
    loot: [
      { item: 'mina', chance: 0.3, min: 2, max: 3 },
      { item: 'escudo', chance: 0.12, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 5, scale: 1.55,
  },
  tita: {
    name: 'Titã de Obsidiana', power: 38, element: 'terra', sea: 'cinzas', count: 3, coin: [4, 6],
    hp: 700000, speed: 105, dmg: 9100, cooldown: 2.3, range: 310, aggro: 460, burns: true, dodge: 0.03, dr: 0.18, respawn: 60,
    gold: [16000, 20000], pearls: [490, 590], xp: [3900, 4700],
    loot: [
      { item: 'kit', chance: 0.25, min: 1, max: 2 },
      { item: 'escudo', chance: 0.25, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 300, scale: 2,
  },
  // ---------- Baía do Motim (raide) ----------
  amotinado: {
    name: 'Amotinado', power: 28, sea: 'motim', count: 7, pirate: { color: '#6a4a1a', fleet: [2, 3] },
    hp: 300000, speed: 150, dmg: 8800, cooldown: 1.7, range: 300, aggro: 460, burns: false, dodge: 0.1, dr: 0.08, respawn: 30,
    gold: [6600, 8100], pearls: [200, 240], xp: [1800, 2200],
    loot: [
      { item: 'marujo', chance: 0.3, min: 2, max: 4 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
    ],
    sprite: 'galeao', hue: 35, scale: 1,
  },
  // ---------- criaturas de temporada (sobem no Mar do Farol) ----------
  baleia_lanternas: {
    name: 'Baleia das Lanternas', power: 24, count: 0, event: true, season: true, pearls: [300, 500],
    hp: 370000, speed: 90, dmg: 5200, cooldown: 2.2, range: 380, aggro: 620, burns: false, dodge: 0.04, dr: 0.15, respawn: 0,
    gold: [76000, 92000], xp: [14000, 17000], loot: [{ item: 'geada', chance: 1, min: 600, max: 1200 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'serpent', hue: 175, scale: 2.6,
  },
  tartaruga_dourada: {
    name: 'Tartaruga Dourada', power: 24, count: 0, event: true, season: true, pearls: [300, 500],
    hp: 400000, speed: 70, dmg: 4700, cooldown: 2.4, range: 360, aggro: 600, burns: false, dodge: 0.02, dr: 0.25, respawn: 0,
    gold: [76000, 92000], xp: [14000, 17000], loot: [{ item: 'brasa', chance: 1, min: 600, max: 1200 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'serpent', hue: 40, scale: 2.4,
  },
  polvo_festa: {
    name: 'Polvo de Festa', power: 24, count: 0, event: true, season: true, pearls: [300, 500],
    hp: 350000, speed: 100, dmg: 5500, cooldown: 2, range: 380, aggro: 620, burns: true, dodge: 0.05, dr: 0.12, respawn: 0,
    gold: [76000, 92000], xp: [14000, 17000], loot: [{ item: 'foguete', chance: 1, min: 3, max: 6 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'serpent', hue: 300, scale: 2.4,
  },
  galeao_afogado: {
    name: 'Galeão Afogado', power: 24, count: 0, event: true, season: true, pearls: [300, 500], pirate: { color: '#2a4a30', fleet: [1, 1] },
    hp: 400000, speed: 110, dmg: 2600, cooldown: 2, range: 380, aggro: 620, burns: false, dodge: 0.05, dr: 0.15, respawn: 0,
    gold: [76000, 92000], xp: [14000, 17000], loot: [{ item: 'peconha', chance: 1, min: 600, max: 1200 }, { item: 'kit', chance: 1, min: 2, max: 3 }],
    sprite: 'galeao', hue: 90, scale: 1.3,
  },
  /** frota mercenária de clã (veja MERC em clan.ts): não nasce sozinha, não leva dano nem dá recompensa */
  mercenario: {
    name: 'Mercenário', power: 30, count: 0, pirate: { color: '#5a5a5a', fleet: [1, 1] },
    hp: 290000, speed: 230, dmg: 2500, cooldown: 1.6, range: 320, aggro: 0, burns: false, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [],
    sprite: 'galeao', hue: 0, scale: 0.85,
  },
  alm_motim: {
    name: 'Capitão Motineiro', power: 36, sea: 'motim', count: 0, admiral: { escort: 'amotinado' }, pearls: [1000, 1600], pirate: { color: '#3a2508', fleet: [1, 1] },
    hp: 2500000, speed: 120, dmg: 8000, cooldown: 1.8, range: 340, aggro: 560, burns: true, dodge: 0.05, dr: 0.2, respawn: 0,
    gold: [76000, 92000], xp: [18000, 22000],
    loot: [
      { item: 'medalhao', chance: 0.5, min: 1, max: 1 },
      { item: 'sabre', chance: 0.6, min: 4, max: 8 },
    ],
    sprite: 'galeao', hue: 30, scale: 1.45,
  },
  rei_motim: {
    name: 'Rei das Marés Negras', power: 45, sea: 'motim', count: 0, boss: true, pearls: [2000, 3000],
    hp: 3200000, speed: 90, dmg: 8000, cooldown: 2, range: 380, aggro: 700, burns: true, dodge: 0.02, dr: 0.25, respawn: 0,
    gold: [190000, 230000], xp: [43000, 52000],
    loot: [
      { item: 'medalhao', chance: 1, min: 1, max: 2 },
      { item: 'escudo', chance: 1, min: 2, max: 3 },
    ],
    sprite: 'serpent', hue: 200, scale: 2.6,
  },
  rainha_abismo: {
    name: 'Rainha do Abismo', power: 42, element: 'gelo', count: 0,
    hp: 2000000, speed: 110, dmg: 20000, cooldown: 2.1, range: 360, aggro: 900, burns: false, dodge: 0.03, dr: 0.2, respawn: 0,
    gold: [38000, 46000], pearls: [1100, 1400], xp: [11000, 13000],
    loot: [],
    sprite: 'serpent', hue: 220, scale: 2.4,
  },
  // ---------- Mar das Miragens (soltam âmbar) ----------
  miragem: {
    name: 'Serpe das Miragens', power: 41, element: 'fogo', sea: 'miragens', count: 9, coin: [1, 2],
    hp: 810000, speed: 160, dmg: 10000, cooldown: 1.7, range: 300, aggro: 440, burns: false, dodge: 0.16, respawn: 35,
    gold: [18000, 22000], pearls: [550, 670], xp: [4700, 5800],
    loot: [
      { item: 'foguete', chance: 0.3, min: 5, max: 8 },
      { item: 'amuleto', chance: 0.1, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 45, scale: 1.4,
  },
  escaravelho: {
    name: 'Escaravelho de Areia', power: 44, element: 'terra', sea: 'miragens', count: 6, coin: [2, 3],
    hp: 1100000, speed: 120, dmg: 11000, cooldown: 2, range: 300, aggro: 440, burns: false, dodge: 0.05, dr: 0.22, respawn: 45,
    gold: [24000, 30000], pearls: [730, 890], xp: [6300, 7700],
    loot: [
      { item: 'placa', chance: 0.35, min: 10, max: 20 },
      { item: 'escudo', chance: 0.15, min: 1, max: 1 },
      { item: 'bilhete', chance: 0.06, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 75, scale: 1.7,
  },
  espirito: {
    name: 'Espírito das Dunas', power: 47, element: 'raio', sea: 'miragens', count: 3, coin: [4, 7],
    hp: 1700000, speed: 140, dmg: 14000, cooldown: 2.1, range: 330, aggro: 480, burns: true, dodge: 0.12, dr: 0.18, respawn: 60,
    gold: [37000, 45000], pearls: [1100, 1300], xp: [9000, 11000],
    loot: [
      { item: 'kit', chance: 0.3, min: 1, max: 2 },
      { item: 'amuleto', chance: 0.25, min: 1, max: 2 },
      { item: 'bilhete', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 170, scale: 2.1,
  },
  corsario_dunas: {
    name: 'Corsário das Dunas', power: 45, sea: 'miragens', count: 2, pirate: { color: '#8a6a24', fleet: [2, 3] }, coin: [2, 4],
    hp: 620000, speed: 150, dmg: 6400, cooldown: 1.8, range: 400, aggro: 470, burns: false, dodge: 0.08, dr: 0.15, respawn: 55,
    gold: [23000, 28000], pearls: [700, 850], xp: [6000, 7300],
    loot: [
      { item: 'polvora', chance: 0.3, min: 10, max: 20 },
      { item: 'bilhete', chance: 1, min: 2, max: 3 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.8,
  },
  alm_miragens: {
    name: 'Almirante Sol-Poente', power: 49, sea: 'miragens', count: 0, admiral: { escort: 'corsario_dunas' }, pearls: [1200, 1800], coin: [18, 26], pirate: { color: '#5a3f0c', fleet: [1, 1] },
    hp: 13000000, speed: 125, dmg: 28000, cooldown: 2, range: 440, aggro: 580, burns: true, dodge: 0.04, dr: 0.22, respawn: 0,
    gold: [150000, 180000], xp: [28000, 35000],
    loot: [
      { item: 'escudo', chance: 1, min: 3, max: 5 },
      { item: 'amuleto', chance: 1, min: 2, max: 3 },
      { item: 'bilhete', chance: 1, min: 3, max: 4 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.95,
  },
  // ---------- Mar do Eclipse (soltam estilhas de eclipse) ----------
  sombra: {
    name: 'Sombra Abissal', power: 52, element: 'gelo', sea: 'eclipse', count: 9, coin: [1, 2],
    hp: 1800000, speed: 165, dmg: 16000, cooldown: 1.7, range: 310, aggro: 460, burns: false, dodge: 0.18, dr: 0.1, respawn: 35,
    gold: [39000, 48000], pearls: [1200, 1400], xp: [10000, 12000],
    loot: [
      { item: 'peconha', chance: 0.3, min: 300, max: 600 },
      { item: 'kit', chance: 0.12, min: 1, max: 1 },
    ],
    sprite: 'serpent', hue: 260, scale: 1.6,
  },
  leviata_eclipse: {
    name: 'Leviatã do Eclipse', power: 56, element: 'gelo', sea: 'eclipse', count: 3, coin: [6, 10],
    hp: 4400000, speed: 100, dmg: 21000, cooldown: 2.4, range: 340, aggro: 500, burns: true, dodge: 0.04, dr: 0.26, respawn: 75,
    gold: [78000, 96000], pearls: [2300, 2900], xp: [20000, 24000],
    loot: [
      { item: 'escudo', chance: 0.3, min: 1, max: 2 },
      { item: 'sangria', chance: 0.3, min: 400, max: 800 },
      { item: 'bilhete', chance: 0.15, min: 1, max: 2 },
    ],
    sprite: 'serpent', hue: 280, scale: 2.7,
  },
  espectral: {
    name: 'Nau Espectral', power: 54, sea: 'eclipse', count: 2, pirate: { color: '#2b2a4a', fleet: [2, 3] }, coin: [3, 5],
    hp: 1200000, speed: 155, dmg: 10000, cooldown: 1.8, range: 420, aggro: 480, burns: false, dodge: 0.12, dr: 0.18, respawn: 55,
    gold: [43000, 53000], pearls: [1300, 1600], xp: [11000, 14000],
    loot: [
      { item: 'placa', chance: 0.3, min: 15, max: 25 },
      { item: 'bilhete', chance: 1, min: 2, max: 4 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.85,
  },
  alm_eclipse: {
    name: 'Almirante Meia-Noite', power: 59, sea: 'eclipse', count: 0, admiral: { escort: 'espectral' }, pearls: [2000, 3000], coin: [25, 40], pirate: { color: '#120f22', fleet: [1, 1] },
    hp: 28000000, speed: 130, dmg: 43000, cooldown: 2, range: 460, aggro: 600, burns: true, dodge: 0.05, dr: 0.25, respawn: 0,
    gold: [300000, 360000], xp: [57000, 69000],
    loot: [
      { item: 'escudo', chance: 1, min: 4, max: 6 },
      { item: 'kit', chance: 1, min: 3, max: 4 },
      { item: 'bilhete', chance: 1, min: 4, max: 5 },
    ],
    sprite: 'galeao', hue: 0, scale: 2.1,
  },
  // ---------- chefes dos mapas bônus (só na última onda) ----------
  afogado: {
    name: 'Capitão Afogado', power: 18, count: 0, pirate: { color: '#1d3a3a', fleet: [1, 1] },
    hp: 340000, speed: 120, dmg: 6000, cooldown: 2, range: 380, aggro: 2000, burns: false, dodge: 0.05, dr: 0.14, respawn: 0,
    gold: [7600, 9200], pearls: [230, 280], xp: [1900, 2300],
    loot: [{ item: 'sabre', chance: 0.5, min: 2, max: 4 }],
    sprite: 'galeao', hue: 0, scale: 1.6,
  },
  senhor_fenda: {
    name: 'Senhor da Fenda', power: 40, element: 'fogo', count: 0, coin: [6, 10],
    hp: 700000, speed: 100, dmg: 10000, cooldown: 2.2, range: 330, aggro: 2000, burns: true, dodge: 0.03, dr: 0.2, respawn: 0,
    gold: [22000, 26000], pearls: [650, 790], xp: [4700, 5800],
    loot: [{ item: 'bilhete', chance: 0.4, min: 1, max: 1 }],
    sprite: 'serpent', hue: 350, scale: 2.4,
  },
  // ---------- frotas piratas (navios: canhões de longo alcance, cada um na sua rota) ----------
  // cada navio bate bem menos que uma criatura do mesmo nível: é comum brigar com mais de um
  // (medido para o navio típico do nível: um bergantim nível 9 vence 3 corsários com 1/3 do casco)
  corsario: {
    name: 'Corsário do Recife', power: 6, count: 2, pirate: { color: '#262626', fleet: [2, 3] },
    hp: 4200, speed: 150, dmg: 450, cooldown: 1.8, range: 340, aggro: 420, burns: false, dodge: 0.05, dr: 0.05, respawn: 40,
    gold: [860, 1000], pearls: [18, 22], xp: [220, 260],
    loot: [
      { item: 'corrente', chance: 0.3, min: 200, max: 400 },
      { item: 'foguete', chance: 0.2, min: 2, max: 4 },
      { item: 'arpao', chance: 0.3, min: 5, max: 10 },
    ],
    sprite: 'escuna', hue: 0, scale: 0.92,
  },
  saqueador: {
    name: 'Saqueador Rubro', power: 10, count: 2, pirate: { color: '#7a1616', fleet: [2, 3] },
    hp: 33000, speed: 150, dmg: 900, cooldown: 1.8, range: 350, aggro: 430, burns: false, dodge: 0.08, dr: 0.1, respawn: 45,
    gold: [1600, 2000], pearls: [41, 50], xp: [430, 530],
    loot: [
      { item: 'brasa', chance: 0.3, min: 200, max: 400 },
      { item: 'kit', chance: 0.1, min: 1, max: 1 },
      { item: 'arpao', chance: 0.3, min: 8, max: 14 },
      { item: 'bilhete', chance: 0.04, min: 1, max: 1 },
    ],
    sprite: 'bergantim', hue: 0, scale: 1.12,
  },
  bucaneiro: {
    name: 'Bucaneiro das Correntes', power: 15, sea: 'correntes', count: 2, pirate: { color: '#14524f', fleet: [2, 3] },
    hp: 80000, speed: 150, dmg: 1900, cooldown: 1.8, range: 360, aggro: 440, burns: false, dodge: 0.12, dr: 0.15, respawn: 50,
    gold: [4100, 5000], pearls: [130, 150], xp: [1200, 1400],
    loot: [
      { item: 'foguete', chance: 0.25, min: 3, max: 5 },
      { item: 'escudo', chance: 0.06, min: 1, max: 1 },
      { item: 'arpao', chance: 0.3, min: 10, max: 18 },
      { item: 'bilhete', chance: 0.05, min: 1, max: 1 },
    ],
    sprite: 'fragata', hue: 0, scale: 1.3,
  },
  cacador: {
    name: 'Caçador da Tormenta', power: 24, sea: 'tormenta', count: 2, pirate: { color: '#3d2650', fleet: [2, 3] },
    hp: 140000, speed: 140, dmg: 2800, cooldown: 1.9, range: 370, aggro: 450, burns: false, dodge: 0.16, dr: 0.2, respawn: 55,
    gold: [6100, 7500], pearls: [210, 250], xp: [1900, 2300],
    loot: [
      { item: 'mina', chance: 0.25, min: 2, max: 3 },
      { item: 'kit', chance: 0.12, min: 1, max: 1 },
      { item: 'arpao', chance: 0.3, min: 12, max: 20 },
      { item: 'bilhete', chance: 0.08, min: 1, max: 1 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.5,
  },
  incendiario: {
    name: 'Incendiário das Cinzas', power: 34, sea: 'cinzas', count: 2, pirate: { color: '#5a1d0c', fleet: [2, 3] }, coin: [2, 3],
    hp: 280000, speed: 140, dmg: 4800, cooldown: 1.9, range: 380, aggro: 460, burns: true, dodge: 0.2, dr: 0.28, respawn: 55,
    gold: [11000, 14000], pearls: [470, 570], xp: [4100, 5100],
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
    name: 'Almirante Corvo-Negro', power: 14, count: 0, admiral: { escort: 'saqueador' }, pearls: [1100, 1300], pirate: { color: '#111111', fleet: [1, 1] },
    hp: 550000, speed: 135, dmg: 3500, cooldown: 1.9, range: 380, aggro: 520, burns: false, dodge: 0.12, dr: 0.18, respawn: 0,
    gold: [25000, 31000], xp: [5900, 7200],
    loot: [
      { item: 'arpao', chance: 1, min: 20, max: 30 },
      { item: 'kit', chance: 1, min: 2, max: 3 },
      { item: 'escudo', chance: 0.6, min: 1, max: 2 },
      { item: 'bilhete', chance: 1, min: 1, max: 2 },
    ],
    sprite: 'fragata', hue: 0, scale: 1.55,
  },
  alm_correntes: {
    name: 'Almirante das Marés', power: 19, sea: 'correntes', count: 0, admiral: { escort: 'bucaneiro' }, pearls: [3800, 4600], pirate: { color: '#0b3b39', fleet: [1, 1] },
    hp: 1750000, speed: 130, dmg: 7200, cooldown: 1.9, range: 390, aggro: 520, burns: false, dodge: 0.18, dr: 0.28, respawn: 0,
    gold: [68000, 83000], xp: [20000, 24000],
    loot: [
      { item: 'arpao', chance: 1, min: 25, max: 40 },
      { item: 'escudo', chance: 1, min: 1, max: 2 },
      { item: 'foguete', chance: 1, min: 6, max: 10 },
      { item: 'bilhete', chance: 1, min: 1, max: 2 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.6,
  },
  alm_tormenta: {
    name: 'Almirante Tempestade', power: 29, sea: 'tormenta', count: 0, admiral: { escort: 'cacador' }, pearls: [9900, 12000], pirate: { color: '#2a1238', fleet: [1, 1] },
    hp: 4500000, speed: 125, dmg: 14000, cooldown: 2, range: 400, aggro: 540, burns: true, dodge: 0.24, dr: 0.36, respawn: 0,
    gold: [140000, 180000], xp: [52000, 64000],
    loot: [
      { item: 'arpao', chance: 1, min: 30, max: 50 },
      { item: 'escudo', chance: 1, min: 2, max: 3 },
      { item: 'mina', chance: 1, min: 3, max: 5 },
      { item: 'bilhete', chance: 1, min: 2, max: 3 },
    ],
    sprite: 'galeao', hue: 0, scale: 1.75,
  },
  alm_cinzas: {
    name: 'Almirante Brasa-Viva', power: 39, sea: 'cinzas', count: 0, admiral: { escort: 'incendiario' }, pearls: [25000, 31000], coin: [10, 15], pirate: { color: '#3a0d05', fleet: [1, 1] },
    hp: 11000000, speed: 120, dmg: 26000, cooldown: 2, range: 420, aggro: 560, burns: true, dodge: 0.3, dr: 0.45, respawn: 0,
    gold: [320000, 390000], xp: [130000, 150000],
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
    name: 'Kraken', power: 18, count: 0, event: true, pearls: [300, 600],
    hp: 300000, speed: 95, dmg: 4200, cooldown: 2, range: 380, aggro: 620, burns: false, dodge: 0.05, dr: 0.15, respawn: 0,
    gold: [45000, 55000], xp: [8600, 11000],
    loot: [
      { item: 'kit', chance: 1, min: 2, max: 3 },
      { item: 'arpao', chance: 1, min: 20, max: 40 },
      { item: 'bilhete', chance: 0.6, min: 1, max: 2 },
    ],
    sprite: 'serpent', hue: 230, scale: 2.4,
  },
  // ---------- fortes de clã (um por mar; ficam parados na borda de uma ilha) ----------
  forte_farol: {
    name: 'Forte do Farol', power: 12, count: 0, fort: 'farol',
    hp: 230000, speed: 0, dmg: 2100, cooldown: 2.4, range: 430, aggro: 430, burns: false, dodge: 0, dr: 0.2, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 1.6,
  },
  forte_correntes: {
    name: 'Forte das Correntes', power: 20, sea: 'correntes', count: 0, fort: 'correntes',
    hp: 980000, speed: 0, dmg: 3400, cooldown: 2.4, range: 450, aggro: 450, burns: false, dodge: 0, dr: 0.22, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 1.75,
  },
  forte_tormenta: {
    name: 'Forte da Tormenta', power: 30, sea: 'tormenta', count: 0, fort: 'tormenta',
    hp: 1600000, speed: 0, dmg: 4900, cooldown: 2.4, range: 470, aggro: 470, burns: true, dodge: 0, dr: 0.25, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 1.9,
  },
  forte_cinzas: {
    name: 'Forte das Cinzas', power: 40, sea: 'cinzas', count: 0, fort: 'cinzas',
    hp: 2500000, speed: 0, dmg: 7000, cooldown: 2.4, range: 490, aggro: 490, burns: true, dodge: 0, dr: 0.27, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 2,
  },
  forte_miragens: {
    name: 'Forte das Miragens', power: 50, sea: 'miragens', count: 0, fort: 'miragens',
    hp: 4700000, speed: 0, dmg: 12000, cooldown: 2.4, range: 500, aggro: 500, burns: true, dodge: 0, dr: 0.28, respawn: 0,
    gold: [0, 0], xp: [0, 0], loot: [], sprite: 'forte', hue: 0, scale: 2.1,
  },
  forte_eclipse: {
    name: 'Forte do Eclipse', power: 60, sea: 'eclipse', count: 0, fort: 'eclipse',
    hp: 7800000, speed: 0, dmg: 18000, cooldown: 2.4, range: 510, aggro: 510, burns: true, dodge: 0, dr: 0.3, respawn: 0,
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

/** Afundou uma criatura: outra só aparece depois de uma espera sorteada, num ponto qualquer do mar. */
export const respawnWait = (def: MonsterDef, roll: number) => 15 + def.respawn * (1 + roll);

/** Nome com o artigo, para começar uma frase: "O Kraken", "A Baleia das Lanternas". */
export const withArticle = (name: string) => `${/^(Baleia|Tartaruga|Rainha|Serpe|Hidra|Enguia|Orca|Fera|Sombra|Nau|Devoradora|Água)/.test(name) ? 'A' : 'O'} ${name}`;
