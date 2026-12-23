// Moedas regionais: cada mar alto tem a sua, que só as criaturas de lá soltam
// e só o mercado de lá aceita.
import type { Stock } from './constants.ts';
import type { MapKey } from './maps.ts';
import type { BonusMapKey } from './bonus.ts';
import type { DesignKey } from './trophies.ts';

export type CoinKey = 'obsidiana' | 'ambar' | 'estilha' | 'selo' | 'ficha' | 'insignia'
  | 'floco' | 'concha' | 'medalha' | 'vela' | 'dobrao' | 'sucata' | 'planta';
export interface CoinDef { /** moeda da progressão: compra em toda a loja, não tem mercado próprio */ main?: true; name: [string, string]; sea: MapKey; icon: string; desc: string; /** mercado em todos os mares, com este nome */ anyPort?: true; shop?: string;
  /** moeda de temporada: o mercado só abre na temporada e a sobra vira ouro depois */ season?: true }
export const COINS: Record<CoinKey, CoinDef> = {
  dobrao: { name: ['dobrão', 'dobrões'], sea: 'tormenta', icon: '◉', main: true,
    desc: 'Ouro pesado de guerra. Vem dos piratas da Tormenta em diante, dos almirantes, do Cemitério de Naufrágios e da Fenda Vulcânica. Paga cascos grandes, canhões quebra-mar e soberanos, balas de cinza viva, lanternas, gemas do nível 8 ao 10 e o fim dos talentos e dos slots.' },
  sucata: { name: ['sucata', 'sucatas'], sea: 'principal', icon: '⚙', main: true,
    desc: 'Bronze e ferro para subir o nível dos canhões. Vem dos navios piratas e do desmanche de canhões guardados.' },
  planta: { name: ['planta de canhão', 'plantas de canhão'], sea: 'fenda', icon: '▤', main: true,
    desc: 'Desenho de fundição achado no baú da Fenda Vulcânica. Cada melhoria dos canhões soberanos gasta uma.' },
  obsidiana: { name: ['obsidiana', 'obsidianas'], sea: 'cinzas', icon: '◆',
    desc: 'Lasca de vidro vulcânico. Só as criaturas do Mar das Cinzas soltam, e só o Mercado das Cinzas aceita.' },
  ambar: { name: ['âmbar', 'âmbares'], sea: 'miragens', icon: '⬢',
    desc: 'Resina fóssil que brilha ao sol. Só as criaturas do Mar das Miragens soltam, e só o Mercado das Miragens aceita.' },
  ficha: { name: ['ficha de festa', 'fichas de festa'], sea: 'principal', icon: '✪', anyPort: true, shop: 'Barraca do Festival',
    desc: 'Ficha dos eventos: o Kraken, os baús da Corrida das Pérolas e as caçadas da Maré Dourada. A Barraca do Festival, na loja, aceita.' },
  floco: { name: ['floco de lanterna', 'flocos de lanterna'], sea: 'principal', icon: '❄', anyPort: true, season: true, shop: 'Mercado das Lanternas Geladas',
    desc: 'Moeda do Festival das Lanternas Geladas. Sai das caçadas e da Baleia das Lanternas; o que sobrar vira ouro quando a temporada acaba.' },
  concha: { name: ['concha de sol', 'conchas de sol'], sea: 'principal', icon: '🐚', anyPort: true, season: true, shop: 'Mercado da Regata',
    desc: 'Moeda da Regata do Sol. Sai das caçadas e da Tartaruga Dourada; o que sobrar vira ouro quando a temporada acaba.' },
  medalha: { name: ['medalha de aniversário', 'medalhas de aniversário'], sea: 'principal', icon: '🏅', anyPort: true, season: true, shop: 'Mercado do Aniversário',
    desc: 'Moeda do Aniversário do Farol. Sai das caçadas e do Polvo de Festa; o que sobrar vira ouro quando a temporada acaba.' },
  vela: { name: ['vela de breu', 'velas de breu'], sea: 'principal', icon: '🕯', anyPort: true, season: true, shop: 'Mercado das Brumas',
    desc: 'Moeda da Noite das Brumas Mortas. Sai das caçadas e do Galeão Afogado; o que sobrar vira ouro quando a temporada acaba.' },
  insignia: { name: ['insígnia da liga', 'insígnias da liga'], sea: 'principal', icon: '✠', anyPort: true, shop: 'Salão da Liga',
    desc: 'Vem com o prêmio de fim de temporada da liga (três por pérola do prêmio). O Salão da Liga, na loja, aceita.' },
  selo: { name: ['selo da Fenda', 'selos da Fenda'], sea: 'fenda', icon: '⬣', anyPort: true, shop: 'Loja da Fenda',
    desc: 'Selo de lava esfriada. Vem das ondas e do baú da Fenda Vulcânica e da Garganta Abissal; a Loja da Fenda, na loja, aceita.' },
  estilha: { name: ['estilha de eclipse', 'estilhas de eclipse'], sea: 'eclipse', icon: '✦',
    desc: 'Lasca de metal negro que não reflete luz. Só as criaturas do Mar do Eclipse soltam, e só o Mercado do Eclipse aceita.' },
};
export const COIN_KEYS = Object.keys(COINS) as CoinKey[];
export const isCoinKey = (k: unknown): k is CoinKey => typeof k === 'string' && Object.hasOwn(COINS, k);
export const MAX_COINS = 999_999;
export type Coins = Record<CoinKey, number>;
export const NO_COINS: Coins = { obsidiana: 0, ambar: 0, estilha: 0, selo: 0, ficha: 0, insignia: 0, floco: 0, concha: 0, medalha: 0, vela: 0, dobrao: 0, sucata: 0, planta: 0 };
export function normalizeCoins(raw: unknown): Coins {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out = { ...NO_COINS };
  for (const k of COIN_KEYS) out[k] = Math.max(0, Math.min(MAX_COINS, Math.floor(Number(r[k]) || 0)));
  return out;
}
export const coinName = (k: CoinKey, n: number) => `${n} ${COINS[k].name[n === 1 ? 0 : 1]}`;

// ---------- mercado regional ----------
export interface RegionGive { stock?: Partial<Stock>; crystals?: number; pearls?: number; pieces?: Partial<Record<BonusMapKey, number>>; design?: DesignKey }
export interface RegionOffer { name: string; desc: string; coin: CoinKey; price: number; give: RegionGive }
export type RegionOfferKey = 'cristais' | 'perola' | 'kits' | 'escudos' | 'presas' | 'peca_fenda'
  | 'ambar_cristais' | 'ambar_perolas' | 'ambar_polvora' | 'ambar_amuletos' | 'estilha_cristais' | 'estilha_perolas' | 'estilha_elite' | 'estilha_placas'
  | 'selo_medalhao' | 'selo_cristais' | 'selo_peconha' | 'selo_abismo' | 'selo_perolas'
  | 'ficha_bilhetes' | 'ficha_foguetes' | 'ficha_gemas' | 'ficha_perolas' | 'ficha_design' | 'insignia_design'
  | 'floco_design' | 'floco_geada' | 'floco_cristais' | 'floco_perolas'
  | 'concha_design' | 'concha_brasa' | 'concha_cristais' | 'concha_perolas'
  | 'medalha_design' | 'medalha_foguetes' | 'medalha_cristais' | 'medalha_perolas'
  | 'vela_design' | 'vela_peconha' | 'vela_cristais' | 'vela_perolas'
  | 'insignia_cristais' | 'insignia_sangria' | 'insignia_medalhoes' | 'insignia_perolas';
export const REGION_SHOP: Record<RegionOfferKey, RegionOffer> = {
  cristais: { name: 'Saco de cristais', desc: '5 cristais para os conveses.', coin: 'obsidiana', price: 25, give: { crystals: 5 } },
  perola: { name: 'Pérola negra', desc: '100 pérolas.', coin: 'obsidiana', price: 40, give: { pearls: 100 } },
  kits: { name: 'Caixa de reparo', desc: '2 kits de reparo.', coin: 'obsidiana', price: 12, give: { stock: { kit: 2 } } },
  escudos: { name: 'Escudos de basalto', desc: '2 escudos.', coin: 'obsidiana', price: 20, give: { stock: { escudo: 2 } } },
  presas: { name: 'Balas de presa', desc: '800 balas de presa (munição de elite contra criaturas).', coin: 'obsidiana', price: 30, give: { stock: { presa: 800 } } },
  peca_fenda: { name: '5 cartas náuticas', desc: 'Abrem o Cemitério de Naufrágios e a Fenda Vulcânica.', coin: 'obsidiana', price: 35, give: { pieces: { naufragios: 5 } } },
  ambar_cristais: { name: 'Baú de cristais', desc: '10 cristais.', coin: 'ambar', price: 30, give: { crystals: 10 } },
  ambar_perolas: { name: 'Colar de pérolas', desc: '300 pérolas.', coin: 'ambar', price: 75, give: { pearls: 300 } },
  ambar_polvora: { name: 'Barril de pólvora fina', desc: '60 cargas de pólvora fina.', coin: 'ambar', price: 25, give: { stock: { polvora: 60 } } },
  ambar_amuletos: { name: 'Amuletos do deserto', desc: '3 amuletos.', coin: 'ambar', price: 30, give: { stock: { amuleto: 3 } } },
  estilha_cristais: { name: 'Cofre de cristais', desc: '20 cristais.', coin: 'estilha', price: 35, give: { crystals: 20 } },
  estilha_perolas: { name: 'Pérolas negras', desc: '600 pérolas.', coin: 'estilha', price: 90, give: { pearls: 600 } },
  estilha_elite: { name: 'Munição do eclipse', desc: '1200 balas de peçonha e 1200 sangradoras.', coin: 'estilha', price: 45, give: { stock: { peconha: 1200, sangria: 1200 } } },
  estilha_placas: { name: 'Placas de metal negro', desc: '80 placas de blindagem.', coin: 'estilha', price: 30, give: { stock: { placa: 80 } } },
  selo_medalhao: { name: 'Medalhão do Motim', desc: 'Abre a Baía do Motim (raide).', coin: 'selo', price: 30, give: { stock: { medalhao: 1 } } },
  selo_cristais: { name: 'Cofre de cristais', desc: '12 cristais.', coin: 'selo', price: 45, give: { crystals: 12 } },
  selo_peconha: { name: 'Barril de peçonha', desc: '1600 balas de peçonha (elite).', coin: 'selo', price: 25, give: { stock: { peconha: 1600 } } },
  selo_abismo: { name: 'Peça da Garganta Abissal', desc: 'Uma peça do mapa de grupo da Garganta Abissal.', coin: 'selo', price: 20, give: { pieces: { abismo: 1 } } },
  ficha_bilhetes: { name: 'Bilhetes das Brumas', desc: '2 bilhetes das Brumas.', coin: 'ficha', price: 8, give: { stock: { bilhete: 2 } } },
  ficha_foguetes: { name: 'Fogos de festa', desc: '20 foguetes.', coin: 'ficha', price: 6, give: { stock: { foguete: 20 } } },
  ficha_gemas: { name: '2 cartas náuticas', desc: 'Abrem o Cemitério de Naufrágios e a Fenda Vulcânica.', coin: 'ficha', price: 10, give: { pieces: { naufragios: 2 } } },
  ficha_perolas: { name: 'Pérolas de festa', desc: '300 pérolas.', coin: 'ficha', price: 15, give: { pearls: 300 } },
  floco_design: { name: 'Design: Lanternas Geladas', desc: 'Casco branco com lanternas azuis (Oficina, aba Designs).', coin: 'floco', price: 90, give: { design: 'lanternas_geladas' } },
  floco_geada: { name: '3000 balas de geada', desc: 'Munição de gelo (fere mais as criaturas de fogo).', coin: 'floco', price: 25, give: { stock: { geada: 3000 } } },
  floco_cristais: { name: 'Saco de cristais', desc: '10 cristais.', coin: 'floco', price: 40, give: { crystals: 10 } },
  floco_perolas: { name: 'Pérolas geladas', desc: '800 pérolas.', coin: 'floco', price: 50, give: { pearls: 800 } },
  concha_design: { name: 'Design: Vela Solar', desc: 'Velas douradas que brilham ao sol (Oficina, aba Designs).', coin: 'concha', price: 90, give: { design: 'vela_solar' } },
  concha_brasa: { name: '3000 balas de brasa', desc: 'Munição de fogo: fere mais os navios piratas e as criaturas de gelo.', coin: 'concha', price: 25, give: { stock: { brasa: 3000 } } },
  concha_cristais: { name: 'Saco de cristais', desc: '10 cristais.', coin: 'concha', price: 40, give: { crystals: 10 } },
  concha_perolas: { name: 'Pérolas do sol', desc: '800 pérolas.', coin: 'concha', price: 50, give: { pearls: 800 } },
  medalha_design: { name: 'Design: Bandeirolas', desc: 'Cordame cheio de bandeirolas de festa (Oficina, aba Designs).', coin: 'medalha', price: 90, give: { design: 'bandeirolas' } },
  medalha_foguetes: { name: '10 foguetes', desc: 'Foguetes de longo alcance.', coin: 'medalha', price: 25, give: { stock: { foguete: 10 } } },
  medalha_cristais: { name: 'Saco de cristais', desc: '10 cristais.', coin: 'medalha', price: 40, give: { crystals: 10 } },
  medalha_perolas: { name: 'Pérolas de festa', desc: '800 pérolas.', coin: 'medalha', price: 50, give: { pearls: 800 } },
  vela_design: { name: 'Design: Casco Afogado', desc: 'Madeira verde de quem voltou do fundo (Oficina, aba Designs).', coin: 'vela', price: 90, give: { design: 'casco_afogado' } },
  vela_peconha: { name: '3000 balas de peçonha', desc: 'Munição que envenena.', coin: 'vela', price: 25, give: { stock: { peconha: 3000 } } },
  vela_cristais: { name: 'Saco de cristais', desc: '10 cristais.', coin: 'vela', price: 40, give: { crystals: 10 } },
  vela_perolas: { name: 'Pérolas de breu', desc: '800 pérolas.', coin: 'vela', price: 50, give: { pearls: 800 } },
  ficha_design: { name: 'Design: Lanternas de Festa', desc: 'Visual do navio com lanternas coloridas (Oficina, aba Designs).', coin: 'ficha', price: 60, give: { design: 'festa' } },
  insignia_design: { name: 'Design: Estandarte da Liga', desc: 'Visual do navio nas cores do Salão da Liga (Oficina, aba Designs).', coin: 'insignia', price: 80, give: { design: 'liga' } },
  insignia_cristais: { name: 'Baú de cristais', desc: '20 cristais.', coin: 'insignia', price: 30, give: { crystals: 20 } },
  insignia_sangria: { name: 'Barril sangrador', desc: '2400 balas sangradoras (elite).', coin: 'insignia', price: 20, give: { stock: { sangria: 2400 } } },
  insignia_medalhoes: { name: 'Medalhões do Motim', desc: '2 medalhões do Motim.', coin: 'insignia', price: 15, give: { stock: { medalhao: 2 } } },
  insignia_perolas: { name: 'Cofre de pérolas', desc: '1000 pérolas.', coin: 'insignia', price: 25, give: { pearls: 1000 } },
  selo_perolas: { name: 'Bolsa de pérolas', desc: '400 pérolas.', coin: 'selo', price: 40, give: { pearls: 400 } },
};
export const REGION_OFFER_KEYS = Object.keys(REGION_SHOP) as RegionOfferKey[];
export const isRegionOfferKey = (k: unknown): k is RegionOfferKey => typeof k === 'string' && Object.hasOwn(REGION_SHOP, k);
/** Moeda aceita neste mar (null = mar sem mercado regional). */
export const seaCoin = (sea: MapKey): CoinKey | null => COIN_KEYS.find((k) => COINS[k].sea === sea) ?? null;
