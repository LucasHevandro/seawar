// Catálogo do que se usa pela barra de baixo (comandos, munição, arpão, canhões, itens e mapas)
// e o estado de cada um agora: quantidade, recarga, em uso ou indisponível. A barra, os atalhos e
// os menus suspensos leem daqui, por isso mostram sempre a mesma coisa.
import { AMMO, AMMO_KEYS, AMULET, BELL, BOARD, BONUS, BONUS_MAPS, BONUS_RULES, type BonusMapKey, CARTAS, CAULDRON, FROST, HARPOON, HARPOONS, HARPOON_KEYS, type HarpoonKey, IRON, MAPS, MEND, MINE, MONSTERS, PASSIVE, PASSIVE_KEYS, PIECE_MAPS, RAID, REPAIR, REPAIR_KIT, ROCKET,
  SHIELD, SMOKE, USE_COOLDOWN, USE_KEYS, batteryOf, boardFrac, plainSalvo, reloadOf, salvoDmg,  isBeast, isBonusKey, isStockKey, pieceOf, piecesNeeded, pvpBlock,
  type AmmoKey, type MonsterKey, type PassiveKey, type UseKey, type Battery } from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';
import { icon } from './icons.ts';
import { brief, toast } from './hud.ts';
import { clanRel } from './clan.ts';
import { isMate } from './party.ts';

// ---------- ícones (SVG simples, traço claro) ----------
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const ICON = {
  attack: svg('<path d="M4 4l9 9M4 4h4M4 4v4M20 4l-9 9M20 4h-4M20 4v4"/><path d="M9 15l-4 4M15 15l4 4M7.5 12.5l4 4M16.5 12.5l-4 4"/>'),
  stop: svg('<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/><path d="M9 12h6"/>'),
  repair: svg('<path d="M14.5 6.5a4 4 0 0 0 5 5l-8.5 8.5a2.1 2.1 0 0 1-3-3z"/><path d="M4 4l4.5 4.5M3 7l4-4"/>'),
} as const;

// ---------- catálogo ----------
/** Menus suspensos da barra. */
export type Pop = 'municao' | 'arpao' | 'outros' | 'voce' | 'diversos';
export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  /** efeito em poucas palavras, no cartão */
  short?: string;
  icon: string;
  /** menu em que aparece (null = comando com botão próprio) */
  pop: Pop | null;
  use: () => void;
}

export const AMMO_LOOK: Record<AmmoKey, { name: string; ball: string; desc: string }> = {
  ferro:    { name: 'Bala de ferro', ball: 'ball-iron', desc: `Sólida e barata, comprada com ouro. Fora de combate, a tripulação funde até ${IRON.salvos} salvas de graça.` },
  corrente: { name: 'Bala de corrente', ball: 'ball-chain', desc: 'Rasga as velas: o alvo perde mais da metade da velocidade por alguns segundos.' },
  brasa:    { name: 'Bala de brasa', ball: 'ball-fire', desc: `Elite. Fogo 🔥: ${Math.round(AMMO.brasa.wood! * 100)}% a mais de dano em navios piratas e muito mais nas criaturas de gelo.` },
  peconha:  { name: 'Bala de peçonha', ball: 'ball-poison', desc: `Elite: mais dano que o ferro e envenena por ${AMMO.peconha.poison}s, mesmo fora do alcance. Compre com pérolas.` },
  sangria:  { name: 'Bala sangradora', ball: 'ball-blood', desc: `Elite: mais dano que o ferro, e ${Math.round(AMMO.sangria.drain! * 100)}% do dano causado volta como casco. Compre com pérolas.` },
  presa:    { name: 'Bala de presa', ball: 'ball-fang', desc: `Elite: ${Math.round((AMMO.presa.beast! - 1) * 100)}% a mais de dano em criaturas. Compre com pérolas.` },
  geada:    { name: 'Bala de geada', ball: 'ball-frost', desc: `Elite. Gelo ❄️: tira ${Math.round((1 - AMMO.geada.slowTo!) * 100)}% da velocidade do alvo por ${AMMO.geada.slow}s. Muito mais dano em criaturas de fogo, menos nas de gelo.` },
  cinza:    { name: 'Bala de cinza viva', ball: 'ball-ash', desc: `Elite: a mais forte. ${Math.round(AMMO.cinza.siege! * 100)}% a mais de dano contra almirantes e contra a Couraça de outros capitães. Compre com dobrões.` },
  centelha: { name: 'Bala de centelha', ball: 'ball-spark', desc: 'Raio ⚡: muito mais dano em criaturas de terra, menos nas de raio. Voa mais rápido.' },
  lastro:   { name: 'Bala de lastro', ball: 'ball-stone', desc: 'Terra ⛰️: muito mais dano em criaturas de raio, menos nas de terra.' },
};
export const HARPOON_LOOK: Record<HarpoonKey, { name: string; desc: string }> = {
  arpao: { name: 'Arpão', desc: `A única arma que fere os monstros do mar. Ataque um e o navio arpoa sozinho, 1 arpão por tiro, a até ${HARPOON.range} de distância. Fora de combate, a tripulação forja até ${HARPOON.reserve} de graça.` },
  arpao_longo: { name: 'Arpão de corda longa', desc: `Alcança monstros a até ${HARPOONS.arpao_longo.range} de distância, com ${Math.round((1 - HARPOONS.arpao_longo.dmg) * 100)}% a menos de dano. Compre com ouro.` },
  arpao_farpado: { name: 'Arpão farpado', desc: `Elite: ${Math.round((HARPOONS.arpao_farpado.dmg - 1) * 100)}% a mais de dano em monstros. Compre com pérolas.` },
  arpao_obsidiana: { name: 'Arpão de obsidiana', desc: `Elite: o mais forte. ${Math.round((HARPOONS.arpao_obsidiana.dmg - 1) * 100)}% a mais de dano em monstros, a até ${HARPOONS.arpao_obsidiana.range} de distância. Compre com dobrões.` },
};
/** Tridente na cor da ponta de cada tipo. */
export const harpoonIcon = (k: HarpoonKey) => `<span class="arp" style="color:${HARPOONS[k].color}">${icon('tridente')}</span>`;
export const PASSIVE_LOOK: Record<PassiveKey, { name: string; icon: string; desc: string }> = {
  polvora: { name: 'Pólvora fina', icon: '⚫', desc: `Passivo: clique para ligar ou desligar. Ligada, gasta 1 por salva: +${Math.round(PASSIVE.polvora.dmg * 100)}% de dano e +${Math.round(PASSIVE.polvora.acc * 100)}% de acerto.` },
  placa: { name: 'Placas de blindagem', icon: '🔩', desc: `Passivo: clique para ligar ou desligar. Ligadas, gastam 1 por golpe recebido e seguram ${Math.round(PASSIVE.placa.cut * 100)}% do dano.` },
};
const emoji = (e: string) => `<span>${e}</span>`;
const pct = (m: number) => `${Math.round(m * 100)}%`;
/** A bateria do meu navio (refeita só quando o equipamento muda). */
let batFrom: unknown[] = [], batNow: Battery;
export function myBattery(): Battery {
  const me = state.me!;
  if (batFrom[0] !== me.gear || batFrom[1] !== me.model) { batFrom = [me.gear, me.model]; batNow = batteryOf(me.gear.cn, me.gear.wl, me.model); }
  return batNow;
}

export const ITEMS: ItemDef[] = [
  { id: 'act:attack', name: 'Atacar', desc: `Começa a atirar no alvo ({attack} ataca e para): canhões contra navios, arpão contra monstros. Só vale com o alvo dentro do alcance; o navio não se aproxima sozinho.`, icon: ICON.attack, pop: null, use: () => send({ type: 'attack', on: true }) },
  { id: 'act:stop', name: 'Parar ataque', desc: 'Para de disparar, mantendo o alvo ({attack}).', icon: ICON.stop, pop: null, use: () => send({ type: 'attack', on: false }) },
  { id: 'act:board', name: 'Abordar', desc: `Lança os ganchos no navio alvo ({board}). Ele precisa estar com menos de ${Math.round(BOARD.hpFrac * 100)}% do casco (almirante, ${Math.round(BOARD.admiral.hpFrac * 100)}%; outro capitão, ${Math.round(BOARD.captain.hpFrac * 100)}%) e a até ${BOARD.range} de distância. ${BOARD.time}s de luta no convés. A chance vem do valor de abordagem (força do nível + marujos + sabres; cada navio leva um limite de marujos) contra a defesa do pirata ou o valor de abordagem do outro capitão. Vencendo, um pirata rende ${Math.round((BOARD.bonus - 1) * 100)}% a mais de ouro e saque em dobro; um almirante, ${Math.round((BOARD.admiral.bonus - 1) * 100)}% a mais para todos. Perdendo, o casco sofre. Alguns marujos caem em toda abordagem.`,
    icon: emoji('🏴‍☠️'), pop: null, use: () => send({ type: 'board' }) },
  { id: 'act:repair', name: 'Reparar', desc: `Para o navio e recupera ${Math.round(REPAIR.ratePerSec * 100)}% do casco por segundo. Só fora de combate; clicar de novo interrompe ({repair}). A partir do nível ${REPAIR.freeBelow}, custa ${REPAIR.goldPerHp * 1000} de ouro a cada 1.000 de casco; sem ouro, segue de graça e mais devagar.`, icon: ICON.repair, pop: null, use: () => send({ type: 'repair' }) },
  ...AMMO_KEYS.map((k): ItemDef => ({
    id: `ammo:${k}`, name: AMMO_LOOK[k].name, desc: AMMO_LOOK[k].desc, pop: 'municao',
    icon: `<span class="ball ${AMMO_LOOK[k].ball}"></span>`, use: () => send({ type: 'ammo', ammo: k }),
  })),
  ...HARPOON_KEYS.map((k): ItemDef => ({
    id: `arp:${k}`, name: HARPOON_LOOK[k].name, desc: HARPOON_LOOK[k].desc, pop: 'arpao', icon: harpoonIcon(k),
    use: () => { if (state.me?.harp !== k) send({ type: 'harpoon', key: k }); else if (hunting()) send({ type: 'attack', on: true }); else toast('Arpão pronto: escolha um monstro e ataque.'); },
  })),
  { id: 'item:kit', name: 'Kit de reparo', desc: `Recupera ${Math.round(REPAIR_KIT.heal * 100)}% do casco na hora, mesmo em combate. Recarga de ${REPAIR_KIT.cooldown}s.`, icon: emoji('🧰'), pop: 'voce', short: 'Recupera casco na hora', use: () => send({ type: 'use', item: 'kit' }) },
  { id: 'item:remendo', name: 'Canhão de reparo', desc: `Conserta ${Math.round(MEND.heal * 100)}% do casco de um companheiro de grupo ou de clã, até ${MEND.range} de distância: o que estiver marcado ou o mais avariado. Vale em combate. Recarga de ${USE_COOLDOWN.remendo}s.`, icon: emoji('🪛'), pop: 'outros', short: 'Conserta o casco de um aliado', use: () => send({ type: 'use', item: 'remendo' }) },
  { id: 'item:mina', name: 'Mina', desc: `Cai na água atrás do navio e explode quando um inimigo passa (${MINE.salvos} salvas comuns de dano em área). Até ${MINE.maxPerPlayer} no mar. Recarga de ${USE_COOLDOWN.mina}s.`, icon: emoji('💣'), pop: 'outros', short: 'Explode quando um inimigo passa', use: () => send({ type: 'use', item: 'mina' }) },
  { id: 'item:foguete', name: 'Foguete', desc: `Tiro que vale ${String(ROCKET.salvos).replace('.', ',')} salva comum do seu navio, alcance ${ROCKET.range}, fora da recarga dos canhões. Recarga de ${USE_COOLDOWN.foguete}s.`, icon: emoji('🚀'), pop: 'outros', short: 'Tiro extra no alvo', use: () => send({ type: 'use', item: 'foguete' }) },
  { id: 'item:escudo', name: 'Escudo', desc: `Reduz o dano recebido pela metade por ${SHIELD.time}s. Recarga de ${USE_COOLDOWN.escudo}s.`, icon: emoji('🛡️'), pop: 'voce', short: 'Metade do dano por alguns segundos', use: () => send({ type: 'use', item: 'escudo' }) },
  { id: 'item:amuleto', name: 'Amuleto de coral', desc: `Recarrega ${Math.round(AMULET.ward * 100)}% da Couraça na hora, mesmo em combate. Recarga de ${USE_COOLDOWN.amuleto}s.`, icon: emoji('🔷'), pop: 'voce', short: 'Recarrega a Couraça', use: () => send({ type: 'use', item: 'amuleto' }) },
  { id: 'item:fumaca', name: 'Bomba de fumaça', desc: `Cobre o navio por ${SMOKE.time}s: quem atira em você tem ${Math.round(SMOKE.dodge * 100)}% a menos de acerto. Boa para fugir. Recarga de ${USE_COOLDOWN.fumaca}s.`, icon: emoji('💨'), pop: 'voce', short: 'Quem atira em você erra mais', use: () => send({ type: 'use', item: 'fumaca' }) },
  { id: 'item:sino', name: 'Sino das Marés', desc: `Salta até ${BELL.range} na direção em que o navio navega (ou à frente), sem cair em ilhas. Bom para escapar. Recarga de ${USE_COOLDOWN.sino}s.`, icon: emoji('🔔'), pop: 'diversos', short: 'Salta para a frente', use: () => send({ type: 'use', item: 'sino' }) },
  { id: 'item:gelo', name: 'Corrente de gelo', desc: `Prende o alvo no lugar: ${FROST.npc}s em criaturas e piratas, ${FROST.player}s em capitães e chefões. Alcance ${FROST.range}. Recarga de ${USE_COOLDOWN.gelo}s.`, icon: emoji('❄️'), pop: 'outros', short: 'Prende o alvo no lugar', use: () => send({ type: 'use', item: 'gelo' }) },
  ...PASSIVE_KEYS.map((k): ItemDef => ({
    id: `pas:${k}`, name: PASSIVE_LOOK[k].name, desc: PASSIVE_LOOK[k].desc, icon: emoji(PASSIVE_LOOK[k].icon), pop: 'voce',
    short: k === 'polvora' ? 'Mais dano e acerto por salva' : 'Segura parte de cada golpe',
    use: () => send({ type: 'passive', item: k, on: !state.me?.pv.includes(k) }),
  })),
  { id: 'map:bilhete', name: 'Coração das Brumas', pop: 'diversos', short: 'Expedição do grupo', icon: emoji('🌫️'),
    desc: `Use um Bilhete das Brumas para abrir uma expedição só sua (e do seu grupo que estiver neste mar, fora de combate): ${BONUS.waves.length} ondas de criaturas e um baú no fim. Nível ${BONUS.minLevel}+, ${BONUS.timeLimit / 60} minutos. A partida leva ${BONUS_RULES.countdown}s. Afundar lá dentro leva você de volta ao mar aberto.`,
    use: () => send({ type: 'bonus', action: 'enter' }) },
  ...PIECE_MAPS.map((k): ItemDef => {
    const d = BONUS_MAPS[k];
    return { id: `map:${k}`, name: d.name, pop: 'diversos', short: d.solo ? 'Expedição solo' : k === 'fenda' ? 'Expedição do grupo' : d.minCrew ? 'Mapa de grupo' : 'Mapa de peças', icon: emoji(d.icon),
      desc: k === 'fenda' ? `Expedição de alto risco para você e o seu grupo que estiver neste mar. Quem abre paga ${piecesNeeded(k)} cartas náuticas, as mesmas do Cemitério de Naufrágios. São ${d.waves.length} ondas, de criaturas e de piratas: leve arpões e munição de elite. O baú tem pérolas, dobrões, uma planta de canhão soberano e gemas de nível 5 ou 6, e cada onda paga ${d.waveCoin!.n} selos da Fenda. Nível ${d.minLevel}+, ${d.timeLimit / 60} minutos, partida em ${BONUS_RULES.countdown}s.` : k === 'naufragios' ? `Expedição só sua, mesmo em grupo. Custa ${piecesNeeded(k)} cartas náuticas, que vêm da caça nos mares de nível ${CARTAS.minLevel} em diante e dos brilhos dourados. São ${d.waves.length} ondas e um baú com pérolas, dobrões, munição de elite e gemas. Nível ${d.minLevel}+, ${d.timeLimit / 60} minutos, partida em ${BONUS_RULES.countdown}s.` : `${d.minCrew ? `Mapa de grupo: pede ${d.minCrew} capitães do grupo neste mar, fora de combate. As criaturas miram quem mais as fere, e o kit de reparo conserta também os companheiros perto. ` : ''}Mapa montado com ${piecesNeeded(k)} peças, que vêm dos brilhos dourados no mar (e dos mercados). Com o mapa completo, é só abrir: ${d.waves.length} ondas e um baú no fim${d.waveCoin ? `, mais ${d.waveCoin.n} selos da Fenda por onda` : ''}. Nível ${d.minLevel}+, ${d.timeLimit / 60} minutos, partida em ${BONUS_RULES.countdown}s.`,
      use: () => send({ type: 'bonus', action: 'enter', key: k }) };
  }),
  { id: 'map:motim', name: MAPS.motim.name, pop: 'diversos', short: 'Raide com combate livre', icon: emoji('🏅'),
    desc: `Raide aberto a todos os capitães (nível ${MAPS.motim.minLevel}+), com combate entre capitães. Use um Medalhão do Motim para partir. A cada ${RAID.quota} amotinados afundados surge o Capitão Motineiro; a cada ${RAID.bossEvery / 3600} horas, o Rei das Marés Negras. Afundar lá dentro leva você ao Mar do Farol; para sair inteiro, use a passagem ao sul.`,
    use: () => send({ type: 'raid' }) },
  { id: 'map:sair', name: 'Sair da expedição', pop: 'diversos', short: 'Volta ao mar aberto', icon: emoji('⚓'),
    desc: `Volta ao mar aberto depois de ${BONUS_RULES.countdown}s. Quem abriu a expedição guarda as ondas vencidas e pode retomar sem pagar de novo; se o grupo ficar, ela continua com ele.`, use: () => send({ type: 'bonus', action: 'leave' }) },
];
export const byId = new Map(ITEMS.map((i) => [i.id, i]));

// ---------- alvo ----------
const target = () => { const me = state.me; return me?.target != null ? state.ships.get(me.target) : undefined; };
const monster = () => { const m = target()?.info.m; return m && m in MONSTERS ? MONSTERS[m as MonsterKey] : undefined; };
/** O alvo é um monstro do mar? (só o arpão o fere) */
export const hunting = () => { const m = monster(); return !!m && isBeast(m); };
/** Casco máximo (fração) para abordar este navio, ou 0 se ele não se aborda: monstro, forte, companheiro ou mar sem combate entre capitães. */
export function boardable(info: { id: number; k: number; m: string; ci?: number; fo?: unknown }) {
  if (info.k === 1) { const m = info.m in MONSTERS ? MONSTERS[info.m as MonsterKey] : undefined; return m?.pirate && !info.fo ? boardFrac(m.admiral ? 'almirante' : 'pirata') : 0; }
  const rel = clanRel(info.ci);
  return info.id === state.myId || isMate(info.id) || rel === 'mesmo' || rel === 'alianca' || pvpBlock(MAPS[state.mapKey]) ? 0 : boardFrac('capitao');
}
/** O alvo está vivo e a até esta distância do meu navio? */
function near(range: number) {
  const t = target(), mine = state.myId != null ? state.ships.get(state.myId) : undefined;
  return !!t && !!mine && !t.info.d && Math.hypot(t.next.x - mine.next.x, t.next.y - mine.next.y) <= range;
}
/** Capitão que não dá para enfrentar aqui (mar sem combate entre capitães). */
const truce = () => target()?.info.k === 0 && !!pvpBlock(MAPS[state.mapKey]);

/** Está disponível neste lugar? (sair da expedição só existe dentro de uma) */
export const present = (id: string) => id !== 'map:sair' || !MAPS[state.mapKey].persistent;

/** Há o que usar? Item sem saldo não entra nas listas da barra (expedição parada no meio sempre entra). */
export function inStock(id: string): boolean {
  const me = state.me, [cat, key] = id.split(':') as [string, string];
  if (!me || cat === 'act' || cat === 'win' || id === 'map:sair') return true;
  if (cat !== 'map') return !isStockKey(key) || me.stock[key] > 0;
  if (savedRun(key)) return true;
  return isBonusKey(key) && key !== 'coracao' ? me.pc[pieceOf(key)] > 0 : me.stock[key === 'motim' ? 'medalhao' : 'bilhete'] > 0;
}

/** Expedição minha parada no meio (o cartão do Coração das Brumas chama-se bilhete). */
const savedRun = (key: string) => state.me?.ms.runs?.[(key === 'bilhete' ? 'coracao' : key) as BonusMapKey];

// ---------- estado de cada item ----------
export interface ItemState {
  /** quantidade mostrada no canto */
  qty: string;
  /** não daria para usar agora: aparece apagado */
  off: boolean;
  /** em uso, equipado ou ligado */
  on: boolean;
  /** recarga: 1 = acabou de usar, 0 = pronto */
  cd: number;
  /** segundos que faltam, quando vale mostrar */
  wait: number;
}
export function stateOf(id: string): ItemState {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  const st: ItemState = { qty: '', off: true, on: false, cd: 0, wait: 0 };
  if (!me || !mine) return st;
  const [cat, key] = id.split(':') as [string, string], dead = !!mine.d;
  const stock = (k: string) => { if (!isStockKey(k)) return 0; st.qty = brief(me.stock[k]); return me.stock[k]; };
  if (cat === 'act') {
    if (key === 'attack') { st.on = !!me.att; st.off = dead || truce() || !near(hunting() ? HARPOONS[me.harp].range : AMMO[me.ammo].range + me.rx); }
    if (key === 'stop') st.off = !me.att;
    if (key === 'repair') {
      st.on = !!me.rep; st.off = dead || (!me.rep && (me.combat > 0 || mine.hp >= mine.mhp));
      if (me.rep) st.cd = 1 - mine.hp / mine.mhp; else if (me.combat > 0) { st.cd = Math.min(1, me.combat / REPAIR.combatLock); st.wait = me.combat; }
    }
    if (key === 'board') {
      const t = target()?.info;
      st.on = me.brd != null; st.wait = me.brd ?? me.bcd; st.cd = me.brd != null ? 1 : me.bcd / BOARD.cooldown;
      st.off = dead || (me.brd == null && (me.bcd > 0 || !(t && t.hp <= t.mhp * boardable(t) && near(BOARD.range))));
    }
    return st;
  }
  if (cat === 'ammo') {
    const k = key as AmmoKey;
    st.off = stock(k) <= 0 || dead;
    st.on = me.ammo === k;
    if (st.on) st.cd = Math.min(1, me.cd / Math.max(reloadOf(myBattery()), me.cd));
    return st;
  }
  if (cat === 'arp') { st.off = stock(key) <= 0 || dead; st.on = me.harp === key; if (st.on) st.cd = Math.min(1, me.hcd / HARPOON.cooldown); return st; }
  if (cat === 'pas') { st.off = stock(key) <= 0; st.on = me.pv.includes(key as PassiveKey); return st; }
  if (cat === 'item') {
    st.off = stock(key) <= 0 || dead;
    if ((USE_KEYS as readonly string[]).includes(key)) { st.cd = Math.min(1, me.icd[key as UseKey] / USE_COOLDOWN[key as UseKey]); st.wait = me.icd[key as UseKey]; }
    if (key === 'kit') st.off ||= mine.hp >= mine.mhp;
    if (key === 'amuleto') st.off ||= !mine.mwd || (mine.wd ?? 0) >= mine.mwd;
    if (key === 'foguete') st.off ||= truce() || hunting() || !near(ROCKET.range);
    if (key === 'gelo') st.off ||= truce() || !near(FROST.range);
    st.off ||= st.cd > 0;
    return st;
  }
  if (cat === 'map') {
    const away = !MAPS[state.mapKey].persistent; // já está numa expedição
    if (key === 'sair') { st.off = !away || dead; return st; }
    const busy = dead || away || me.combat > 0 || !!me.bc;
    const saved = savedRun(key);
    if (saved) { st.qty = '▶'; st.off = busy; return st; }
    if (isBonusKey(key) && key !== 'coracao') { const need = piecesNeeded(key); const have = me.pc[pieceOf(key)]; st.qty = `${have}/${need}`; st.off = have < need || me.lvl < BONUS_MAPS[key].minLevel || busy; return st; }
    st.off = stock(key === 'motim' ? 'medalhao' : 'bilhete') <= 0 || me.lvl < (key === 'motim' ? MAPS.motim.minLevel : BONUS.minLevel) || busy;
    return st;
  }
  if (id === 'win:caldeirao') st.off = me.lvl < CAULDRON.level;
  else st.off = false;
  return st;
}

const secs = (n: number) => String(+n.toFixed(1)).replace('.', ',') + 's';
/** Linha curta do cartão: dano e tiro na munição e no arpão; efeito nos demais. */
export function shortOf(it: ItemDef) {
  const me = state.me, [cat, key] = it.id.split(':') as [string, string];
  if (!me) return '';
  if (cat === 'ammo') { const a = AMMO[key as AmmoKey], b = myBattery(); return `Dano: ${brief(salvoDmg(b, a))} · Tiro: ${secs(reloadOf(b))} · Alcance: ${a.range + (state.me?.rx ?? 0)}`; }
  if (cat === 'arp') { const h = HARPOONS[key as HarpoonKey]; return `Dano: ${brief(HARPOON.salvos * h.dmg * plainSalvo(myBattery()))} · Alcance: ${h.range}`; }
  if (cat === 'map' && savedRun(key)) return `Retomar: ${savedRun(key)!.w}/${BONUS_MAPS[key === 'bilhete' ? 'coracao' : key as BonusMapKey].waves.length} ondas vencidas`;
  if (cat === 'pas') return me.pv.includes(key as PassiveKey) ? 'Ligado: ' + it.short!.toLowerCase() : it.short!;
  return it.short ?? '';
}
