// Regras e dados do mundo compartilhados por cliente, servidor e ferramentas.
import type { ElementKey } from './factions.ts';
import type { Bonus } from './progression.ts';
import { CELL, MIN_COOLDOWN, type Battery } from './canhoes.ts';
import type { Price } from './precos.ts';

export const TICK_RATE = 20;
/** Alcance da carta: capitães de fora do grupo e do clã só aparecem no minimapa até aqui. */
export const RADAR_RADIUS = 2400;
export const VIEW_RADIUS = 1100; // interest management: o servidor só envia o que está perto

export const WORLD = { w: 8600, h: 8600 } as const;

export interface Circle { x: number; y: number; r: number }

/** Meio do Mar do Farol: chegada dos capitães novos e largada da regata. */
export const CENTER = { x: 4300, y: 4300 } as const;

// Ilhas fixas (bloqueiam navegação). A ordem define as chaves island_0..island_N dos sprites.
export const ISLANDS: readonly Circle[] = [
  { x: 2795, y: 2580, r: 180 }, { x: 6235, y: 2365, r: 230 }, { x: 1935, y: 5805, r: 260 }, { x: 6665, y: 6450, r: 200 },
  { x: 4515, y: 7095, r: 150 }, { x: 1290, y: 1505, r: 140 }, { x: 7525, y: 4300, r: 170 }, { x: 3655, y: 5375, r: 110 },
  // repetem os tamanhos das primeiras, na mesma ordem (usam os mesmos sprites)
  { x: 941, y: 7942, r: 180 }, { x: 645, y: 3709, r: 230 }, { x: 3507, y: 538, r: 260 }, { x: 7861, y: 8063, r: 200 }, { x: 7512, y: 564, r: 150 }, { x: 5442, y: 4905, r: 140 },
  { x: 2920, y: 8200, r: 170 }, { x: 5570, y: 480, r: 110 }, { x: 8190, y: 2530, r: 180 }, { x: 4520, y: 3010, r: 230 }, { x: 6080, y: 8110, r: 260 }, { x: 8290, y: 5830, r: 200 },
];

export type AmmoKey = 'ferro' | 'corrente' | 'brasa' | 'peconha' | 'sangria' | 'presa' | 'geada' | 'cinza' | 'centelha' | 'lastro';

export interface AmmoDef {
  /** dano da bala, somado ao do canhão; cada canhão gasta uma por salva */
  dmg: number;
  range: number;
  speed: number;    // unidades por segundo
  /** segundos de lentidão no alvo e quanto da velocidade sobra */
  slow?: number; slowTo?: number;
  /** dano a mais contra navios piratas */
  wood?: number;
  /** dano a mais contra a Couraça dos capitães e contra almirantes */
  siege?: number;
  /** munição de elite (comprada com pérolas ou dobrões): o canhão multiplica o dano dela */
  elite?: true;
  /** peçonha: segundos de veneno e, a cada um, a fração do golpe que ele repete; segue mesmo fora do alcance */
  poison?: number; poisonPart?: number;
  /** sangria: fração do dano causado que volta como casco para quem atirou */
  drain?: number;
  /** presa: multiplica o dano contra criaturas (não vale em navios nem torres) */
  beast?: number;
  /** elemento da bala: fere mais as criaturas do elemento oposto (veja factions.ts) */
  element?: ElementKey;
}

export const AMMO: Record<AmmoKey, AmmoDef> = {
  ferro:    { dmg: 25, range: 380, speed: 650 },
  corrente: { dmg: 15, range: 300, speed: 550, slow: 2.5, slowTo: 0.45 },
  brasa:    { dmg: 75, range: 380, speed: 600, elite: true, wood: 0.1, element: 'fogo' },
  geada:    { dmg: 75, range: 380, speed: 620, elite: true, slow: 3, slowTo: 0.85, element: 'gelo' },
  peconha:  { dmg: 80, range: 380, speed: 650, elite: true, poison: 4, poisonPart: 0.05 },
  sangria:  { dmg: 70, range: 380, speed: 650, elite: true, drain: 0.1 },
  presa:    { dmg: 70, range: 380, speed: 650, elite: true, beast: 1.5 },
  cinza:    { dmg: 95, range: 380, speed: 650, elite: true, siege: 0.15 },
  // elementais (Mar das Cinzas em diante)
  centelha: { dmg: 40, range: 380, speed: 760, element: 'raio' },
  lastro:   { dmg: 40, range: 340, speed: 560, element: 'terra' },
};
/** Queimadura das salvas incendiárias dos inimigos: segundos, e a fração do golpe repetida a cada um. */
export const BURN = { time: 3, part: 0.05 } as const;
export const AMMO_KEYS = Object.keys(AMMO) as AmmoKey[];
export const isAmmoKey = (k: unknown): k is AmmoKey => typeof k === 'string' && Object.hasOwn(AMMO, k);

// ---------- navios ----------
export type ShipModelKey = 'sloop' | 'escuna' | 'bergantim' | 'fragata' | 'galeao';
export interface ShipModelDef {
  name: string;
  desc: string;
  hp: number;
  /** Couraça: a barra azul que segura parte do dano antes do casco */
  ward: number;
  speed: number;
  /** slots de canhão (os extras comprados somam) */
  cannons: number;
  /** nível do capitão para comprar */
  level: number;
  price: Price;
  /** tamanho visual relativo à chalupa (usado quando o navio não tem sprite próprio) */
  scale: number;
  /** marujos que cabem no navio para a abordagem */
  crew: number;
}
export const SHIP_MODELS: Record<ShipModelKey, ShipModelDef> = {
  sloop: { name: 'Chalupa', desc: 'Navio inicial, equilibrado.', hp: 25_000, ward: 5000, speed: 170, cannons: 20, level: 1, price: {}, scale: 1, crew: 10 },
  escuna: { name: 'Escuna Ligeira', desc: 'O casco mais rápido: boa para fugir e perseguir.', hp: 40_000, ward: 10_000, speed: 197, cannons: 30, level: 5, price: { gold: 25_000 }, scale: 0.92, crew: 8 },
  bergantim: { name: 'Bergantim', desc: 'Dois mastros altos, casco reforçado e ainda ligeiro.', hp: 85_000, ward: 25_000, speed: 181, cannons: 55, level: 12, price: { gold: 120_000, pearls: 4500 }, scale: 1.12, crew: 16 },
  fragata: { name: 'Fragata', desc: 'Três mastros e bateria longa de canhões.', hp: 160_000, ward: 55_000, speed: 166, cannons: 90, level: 22, price: { pearls: 25_000, dobrao: 400 }, scale: 1.3, crew: 24 },
  galeao: { name: 'Galeão de Guerra', desc: 'Fortaleza flutuante: lento, mas aguenta e bate forte.', hp: 280_000, ward: 100_000, speed: 152, cannons: 130, level: 32, price: { pearls: 60_000, dobrao: 1800 }, scale: 1.5, crew: 36 },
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

// Experiência e nível
export const MAX_LEVEL = 40;
/** Experiência para ir do nível `n` ao seguinte: a curva da planilha, 500 × n^2,45 arredondado na centena. */
export const xpStep = (n: number) => Math.round(500 * Math.pow(n, 2.45) / 100) * 100;
const LEVEL_XP: number[] = [0];
for (let n = 1; n < MAX_LEVEL; n++) LEVEL_XP.push(LEVEL_XP[n - 1]! + xpStep(n));
/** Experiência total com que se chega ao nível. */
export const xpAt = (lvl: number) => LEVEL_XP[Math.max(1, Math.min(MAX_LEVEL, lvl)) - 1]!;
/**
 * Força do capitão pelo nível, de 1 a 64: conta em abordagem e prêmio de PvP.
 * Cada nível vale 1 e cada Teste de Ascensão, mais 3.
 */
export const rankFor = (lvl: number) => { const l = Math.max(1, Math.min(MAX_LEVEL, lvl)); return l + 3 * Math.floor(l / 5); };
// Reparo em alto-mar
export const REPAIR = {
  /** segundos sem atirar nem levar dano antes de poder reparar */
  combatLock: 8,
  /** fração do casco recuperada por segundo */
  ratePerSec: 0.08,
  /** ouro por ponto de casco recuperado, a partir do nível `freeBelow` */
  goldPerHp: 0.005,
  freeBelow: 5,
  /** sem ouro o reparo não para: segue de graça, nesta fração da velocidade */
  broke: 0.4,
} as const;
/** Bala de ferro: compra-se com ouro, mas fora de combate a tripulação funde até `salvos` salvas da bateria em uso, de graça, uma a cada `forge` segundos. */
export const IRON = { salvos: 10, forge: 6 } as const;
/** Quanto custa em ouro recuperar `hp` pontos de casco, antes dos descontos. */
export const repairGold = (hp: number, level: number) => (level < REPAIR.freeBelow ? 0 : hp * REPAIR.goldPerHp);

// ---------- Loja ----------
/** Itens com estoque. */
export type StockKey = 'ferro' | 'corrente' | 'brasa' | 'peconha' | 'sangria' | 'presa' | 'geada' | 'cinza' | 'centelha' | 'lastro' | 'kit' | 'mina' | 'foguete' | 'escudo'
  | 'amuleto' | 'fumaca' | 'gelo' | 'sino' | 'polvora' | 'placa' | 'marujo' | 'sabre' | 'bilhete' | 'arpao' | 'arpao_longo' | 'arpao_farpado' | 'arpao_obsidiana' | 'medalhao' | 'remendo';
export const STOCK_KEYS: StockKey[] = ['ferro', 'corrente', 'brasa', 'peconha', 'sangria', 'presa', 'geada', 'cinza', 'centelha', 'lastro', 'kit', 'mina', 'foguete', 'escudo',
  'amuleto', 'fumaca', 'gelo', 'sino', 'polvora', 'placa', 'marujo', 'sabre', 'bilhete', 'arpao', 'arpao_longo', 'arpao_farpado', 'arpao_obsidiana', 'medalhao', 'remendo'];
export type Stock = Record<StockKey, number>;
export const MAX_STOCK = 999_999;
/** Estoque de uma conta nova (e de contas antigas que ainda não tinham o item). */
export const START_STOCK: Stock = { ferro: 3000, corrente: 1200, brasa: 800, peconha: 0, sangria: 0, presa: 0, geada: 0, cinza: 0, centelha: 0, lastro: 0, kit: 2, mina: 3, foguete: 5, escudo: 1,
  amuleto: 0, fumaca: 0, gelo: 0, sino: 0, polvora: 0, placa: 0, marujo: 10, sabre: 0, bilhete: 0, arpao: 30, arpao_longo: 0, arpao_farpado: 0, arpao_obsidiana: 0, medalhao: 0, remendo: 0 };
export const isStockKey = (k: unknown): k is StockKey => typeof k === 'string' && (STOCK_KEYS as string[]).includes(k);

/** `pearls` e `dobrao`: o preço é em pérolas ou dobrões (munição de elite), sem desconto. */
export interface ShopItem { key: StockKey; name: string; desc: string; pack: number; price: number; pearls?: true; dobrao?: true; group: 'municao' | 'elite' | 'combate' | 'tripulacao' | 'outros' }
export const SHOP_ITEMS: ShopItem[] = [
  { key: 'ferro', group: 'municao', name: 'Balas de ferro', desc: `A bala do dia a dia: sólida e barata. Fora de combate, a tripulação funde até ${IRON.salvos} salvas de graça.`, pack: 1000, price: 2500 },
  { key: 'corrente', group: 'municao', name: 'Balas de corrente', desc: 'Rasgam as velas: o alvo perde mais da metade da velocidade por alguns segundos.', pack: 1000, price: 4000 },
  { key: 'centelha', group: 'municao', name: 'Balas de centelha', desc: 'Elemento raio: muito mais dano em criaturas de terra, menos nas de raio. Voam mais rápido.', pack: 1000, price: 5000 },
  { key: 'lastro', group: 'municao', name: 'Balas de lastro', desc: 'Elemento terra: muito mais dano em criaturas de raio, menos nas de terra.', pack: 1000, price: 5000 },
  { key: 'arpao', group: 'municao', name: 'Arpões', desc: 'A única arma que fere os monstros do mar: ataque um e o navio dispara sozinho. Não ferem navios. Fora de combate, a tripulação forja até 20 de graça.', pack: 25, price: 600 },
  { key: 'arpao_longo', group: 'municao', name: 'Arpões de corda longa', desc: 'Alcançam monstros de muito mais longe, com 10% a menos de dano.', pack: 25, price: 1000 },
  { key: 'arpao_farpado', group: 'elite', name: 'Arpões farpados', desc: 'Pontas que não soltam: 40% a mais de dano em monstros.', pack: 25, price: 500, pearls: true },
  { key: 'arpao_obsidiana', group: 'elite', name: 'Arpões de obsidiana', desc: 'Os mais fortes: 80% a mais de dano em monstros e alcance um pouco maior.', pack: 25, price: 10, dobrao: true },
  { key: 'brasa', group: 'elite', name: 'Balas de brasa', desc: 'Elite, elemento fogo: 10% a mais de dano em navios piratas e muito mais nas criaturas de gelo.', pack: 1000, price: 450, pearls: true },
  { key: 'geada', group: 'elite', name: 'Balas de geada', desc: 'Elite, elemento gelo: tiram 15% da velocidade do alvo por 3 segundos. Muito mais dano em criaturas de fogo, menos nas de gelo.', pack: 1000, price: 550, pearls: true },
  { key: 'peconha', group: 'elite', name: 'Balas de peçonha', desc: 'Mais dano que o ferro e envenenam: o alvo segue perdendo casco mesmo fora do alcance.', pack: 1000, price: 700, pearls: true },
  { key: 'sangria', group: 'elite', name: 'Balas sangradoras', desc: 'Mais dano que o ferro, e parte do dano causado volta como casco para você.', pack: 1000, price: 700, pearls: true },
  { key: 'presa', group: 'elite', name: 'Balas de presa', desc: 'Serrilhadas para caça: 50% a mais de dano em criaturas (em navios valem como ferro reforçado).', pack: 1000, price: 450, pearls: true },
  { key: 'cinza', group: 'elite', name: 'Balas de cinza viva', desc: 'A mais forte das de elite: 15% a mais de dano contra almirantes e contra a Couraça de outros capitães.', pack: 1000, price: 18, dobrao: true },
  { key: 'polvora', group: 'combate', name: 'Pólvora fina', desc: 'Item passivo: ligada na barra, gasta 1 por salva e dá mais dano e acerto aos canhões.', pack: 50, price: 1200 },
  { key: 'placa', group: 'combate', name: 'Placas de blindagem', desc: 'Item passivo: ligadas na barra, gastam 1 por golpe recebido e seguram parte do dano.', pack: 25, price: 1400 },
  { key: 'kit', group: 'combate', name: 'Kit de reparo', desc: 'Recupera parte do casco na hora, mesmo em combate.', pack: 1, price: 350 },
  { key: 'remendo', group: 'combate', name: 'Balas de remendo', desc: 'Para o canhão de reparo: tábuas e piche que consertam o casco de um companheiro de grupo ou de clã, mesmo em combate.', pack: 5, price: 1500 },
  { key: 'amuleto', group: 'combate', name: 'Amuleto de coral', desc: 'Recarrega metade da Couraça na hora, mesmo em combate.', pack: 1, price: 600 },
  { key: 'escudo', group: 'combate', name: 'Escudo', desc: 'Reduz o dano recebido pela metade por alguns segundos.', pack: 1, price: 550 },
  { key: 'fumaca', group: 'combate', name: 'Bomba de fumaça', desc: 'Cobre o navio de fumaça: quem atira em você erra muito mais por alguns segundos.', pack: 1, price: 500 },
  { key: 'sino', group: 'combate', name: 'Sino das Marés', desc: 'Um redemoinho leva o navio num salto até o ponto para onde ele navega (ou à frente). Bom para escapar de emboscadas.', pack: 1, price: 900 },
  { key: 'gelo', group: 'combate', name: 'Corrente de gelo', desc: 'Prende o alvo no lugar por alguns segundos (menos em capitães e chefões).', pack: 1, price: 700 },
  { key: 'mina', group: 'combate', name: 'Minas', desc: 'Ficam na água e explodem quando um inimigo passa.', pack: 5, price: 700 },
  { key: 'foguete', group: 'combate', name: 'Foguetes', desc: 'Tiro longo e forte no alvo, fora da recarga dos canhões.', pack: 10, price: 900 },
  { key: 'marujo', group: 'tripulacao', name: 'Marujos', desc: 'Tripulação de abordagem. Cada navio leva um limite; alguns caem em cada abordagem.', pack: 10, price: 800 },
  { key: 'sabre', group: 'tripulacao', name: 'Sabres', desc: 'Armam os marujos: cada marujo com sabre luta por dois.', pack: 10, price: 1500 },
  { key: 'medalhao', group: 'outros', name: 'Medalhão do Motim', desc: 'Abre a Baía do Motim (raide, nível 25+) na barra, em Outros itens. Afundar lá dentro leva você de volta ao Mar do Farol.', pack: 1, price: 500, pearls: true },
  { key: 'bilhete', group: 'outros', name: 'Bilhete das Brumas', desc: 'Abre uma expedição ao Coração das Brumas para você e seu grupo (na barra, em Outros itens).', pack: 1, price: 1500 },
];
export const MAX_PACKS_PER_BUY = 25;

export const REPAIR_KIT = {
  /** fração do casco recuperada */
  heal: 0.4,
  /** segundos entre um kit e outro */
  cooldown: 20,
} as const;

// ---------- consumíveis de uso ----------
/** Itens usados pela barra (tecla ou clique), cada um com recarga própria. */
export type UseKey = 'kit' | 'mina' | 'foguete' | 'escudo' | 'amuleto' | 'fumaca' | 'gelo' | 'sino' | 'remendo';
export const USE_KEYS: UseKey[] = ['kit', 'mina', 'foguete', 'escudo', 'amuleto', 'fumaca', 'gelo', 'sino', 'remendo'];
export const isUseKey = (k: unknown): k is UseKey => typeof k === 'string' && (USE_KEYS as string[]).includes(k);
/** Recarga de cada item, em segundos. */
export const USE_COOLDOWN: Record<UseKey, number> = { kit: REPAIR_KIT.cooldown, mina: 4, foguete: 10, escudo: 45, amuleto: 30, fumaca: 40, gelo: 25, sino: 60, remendo: 12 };
export type ItemCooldowns = Record<UseKey, number>;
export const NO_COOLDOWNS: ItemCooldowns = { kit: 0, mina: 0, foguete: 0, escudo: 0, amuleto: 0, fumaca: 0, gelo: 0, sino: 0, remendo: 0 };

export const MINE = {
  /** dano no centro, em salvas comuns do dono; cai até a metade na borda da explosão */
  salvos: 3,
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

/** Foguete: vale esta quantidade de salvas comuns do navio. */
export const ROCKET = { salvos: 1.5, range: 560, speed: 900 } as const;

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
/** Segundos sem levar dano depois de renascer; atacar encerra antes. */
export const RESPAWN_SAFE = 10;
/**
 * Canhão de reparo: conserta `heal` do casco do aliado, no máximo `cap` do casco de quem atira (navio pequeno não
 * enche um galeão), e o mesmo navio só aceita outro remendo depois de `fresh` segundos, venha de quem vier.
 */
export const MEND = { range: 450, speed: 700, heal: 0.15, cap: 0.35, fresh: 6 } as const;
/** Corrente de gelo: prende o alvo (segundos) em criaturas e piratas, capitães e chefões. */
export const FROST = { range: 450, npc: 3, player: 1.5, boss: 1.5 } as const;

// ---------- itens passivos ----------
/** Ligados na barra: gastam sozinhos enquanto houver no porão. */
export type PassiveKey = 'polvora' | 'placa';
export const PASSIVE_KEYS: PassiveKey[] = ['polvora', 'placa'];
export const isPassiveKey = (k: unknown): k is PassiveKey => typeof k === 'string' && (PASSIVE_KEYS as string[]).includes(k);
/** Pólvora: +dano e +acerto por salva. Placa: fração do dano de cada golpe que ela segura. */
export const PASSIVE = { polvora: { dmg: 0.15, acc: 0.05 }, placa: { cut: 0.25 } } as const;

/** Atributos finais do navio: casco + talentos, extensões, gemas e o resto dos bônus (`b`). O nível do capitão não dá atributo. */
export function shipStats(model: ShipModelDef, b?: Pick<Bonus, 'hp' | 'speed' | 'ward' | 'hull' | 'shield' | 'knots'>) {
  return {
    maxHp: Math.round(model.hp * (1 + (b?.hp ?? 0)) + (b?.hull ?? 0)),
    speed: Math.round(model.speed * (1 + (b?.speed ?? 0)) + (b?.knots ?? 0)),
    maxWard: Math.round(model.ward * (1 + (b?.ward ?? 0)) + (b?.shield ?? 0)),
  };
}
/** Uma salva inteira com esta bala, se todos os canhões acertarem um alvo sem defesa. */
export const salvoDmg = (bat: Battery, ammo: AmmoDef) => bat.n * (bat.dmg + ammo.dmg * (ammo.elite ? bat.elite : 1));
/** Dano de uma salva comum: medida dos arpões, foguetes e minas, para crescerem com o navio. */
export const plainSalvo = (bat: Battery) => Math.max(1000, salvoDmg(bat, AMMO.ferro));
/** Alcance que a bateria e os talentos somam ao de qualquer munição. */
export const extraReach = (bat: Battery, b?: Pick<Bonus, 'range'>) => Math.round((bat.range + (b?.range ?? 0)) * CELL);
/** Segundos entre salvas, já com a redução dos talentos. */
export const reloadOf = (bat: Battery, cut = 0) => Math.max(MIN_COOLDOWN, bat.cooldown * (1 - cut));

/** Limpa dados vindos do banco ou da rede: chaves conhecidas, inteiros dentro dos limites. */
export function normalizeStock(raw: unknown): Stock {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...START_STOCK };
  for (const k of STOCK_KEYS) if (k in o) out[k] = Math.max(0, Math.min(MAX_STOCK, Math.floor(Number(o[k]) || 0)));
  return out;
}
