// Barra inferior: status (casco, XP, canhões, reparo), barra de atalhos (1–0),
// botões de ação (atacar, parar, reparar) e bandejas por categoria.
import { play } from './audio.ts';
import { MAPS, levelPath, RAID, AMMO_KEYS, BONUS, BONUS_MAPS, PIECE_MAPS, BONUS_RULES, bonusName, piecesNeeded, isBonusKey, BOARD, HARPOON, isBeast, passageAt, seaBlock, seaName, WEAPONS, WEAPON_KEYS, WEAPON_SWAP_DELAY, ammoFor, type WeaponKey, MINE, REPAIR, REPAIR_KIT, ROCKET, SHIELD, USE_COOLDOWN, USE_KEYS, isStockKey, xpGoal, type AmmoKey,
  AMMO, AMULET, SMOKE, BELL, FROST, PASSIVE, PASSIVE_KEYS, SHIP_MODELS, MONSTERS, type MonsterKey, type PassiveKey } from '@seawar/shared';
import { send } from './net.ts';
import { state } from './state.ts';
import { $live, live } from './dom.ts';
import { icon } from './icons.ts';
import { keyLabel, settings, type KeyAction } from './settings.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- ícones (SVG simples, traço claro) ----------
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  attack: svg('<path d="M4 4l9 9M4 4h4M4 4v4M20 4l-9 9M20 4h-4M20 4v4"/><path d="M9 15l-4 4M15 15l4 4M7.5 12.5l4 4M16.5 12.5l-4 4"/>'),
  stop: svg('<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/><path d="M9 12h6"/>'),
  repair: svg('<path d="M14.5 6.5a4 4 0 0 0 5 5l-8.5 8.5a2.1 2.1 0 0 1-3-3z"/><path d="M4 4l4.5 4.5M3 7l4-4"/>'),
  ammo: svg('<circle cx="8" cy="15" r="4"/><circle cx="16" cy="15" r="4"/><circle cx="12" cy="8" r="4"/>'),
  weapon: svg('<path d="M3 13l13-6 2 4-13 6z"/><circle cx="7" cy="18" r="3"/><path d="M18 11l3-1.5"/>'),
  consumable: svg('<path d="M7 4h10M8 4c-2 3-2 13 0 16h8c2-3 2-13 0-16"/><path d="M7 9h10M7 15h10"/>'),
  map: svg('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/><path d="M17 10l2 2m0-2l-2 2"/>'),
} as const;

// ---------- catálogo ----------
type Category = 'ammo' | 'weapon' | 'consumable' | 'map';
interface ItemDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  cat: Category | 'action';
  locked?: boolean;
  use?: () => void;
}

const AMMO_LOOK: Record<AmmoKey, { name: string; ball: string; desc: string }> = {
  ferro:    { name: 'Bala de ferro', ball: 'ball-iron', desc: 'Sólida. Maior dano.' },
  corrente: { name: 'Bala de corrente', ball: 'ball-chain', desc: 'Rasga as velas: deixa o alvo lento.' },
  brasa:    { name: 'Bala de brasa', ball: 'ball-fire', desc: 'Fogo 🔥: incendeia o alvo e fere muito mais as criaturas de gelo.' },
  peconha:  { name: 'Bala de peçonha', ball: 'ball-poison', desc: `Elite: mais dano que o ferro e envenena por ${AMMO.peconha.poison}s, mesmo fora do alcance. Compre com pérolas.` },
  sangria:  { name: 'Bala sangradora', ball: 'ball-blood', desc: `Elite: mais dano que o ferro, e ${Math.round(AMMO.sangria.drain! * 100)}% do dano causado volta como casco. Compre com pérolas.` },
  presa:    { name: 'Bala de presa', ball: 'ball-fang', desc: `Elite: ${Math.round((AMMO.presa.beast! - 1) * 100)}% a mais de dano em criaturas. Compre com pérolas.` },
  geada:    { name: 'Bala de geada', ball: 'ball-frost', desc: 'Gelo ❄️: muito mais dano em criaturas de fogo, menos nas de gelo. Deixa o alvo um pouco lento.' },
  centelha: { name: 'Bala de centelha', ball: 'ball-spark', desc: 'Raio ⚡: muito mais dano em criaturas de terra, menos nas de raio. Voa mais rápido.' },
  lastro:   { name: 'Bala de lastro', ball: 'ball-stone', desc: 'Terra ⛰️: muito mais dano em criaturas de raio, menos nas de terra.' },
};
const PASSIVE_LOOK: Record<PassiveKey, { name: string; icon: string; desc: string }> = {
  polvora: { name: 'Pólvora fina', icon: '⚫', desc: `Passivo: clique para ligar ou desligar. Ligada, gasta 1 por salva: +${Math.round(PASSIVE.polvora.dmg * 100)}% de dano e +${Math.round(PASSIVE.polvora.acc * 100)}% de acerto.` },
  placa: { name: 'Placas de blindagem', icon: '🔩', desc: `Passivo: clique para ligar ou desligar. Ligadas, gastam 1 por golpe recebido e seguram ${Math.round(PASSIVE.placa.cut * 100)}% do dano.` },
};
const emoji = (e: string) => `<span>${e}</span>`;
const pct = (m: number) => `${Math.round(m * 100)}%`;
export const WEAPON_ICON: Record<WeaponKey, string> = { bronze: '💥', longo: '🔭', morteiro: '🌋', sentinela: '🏯', estandarte: '🚩', cometa: '☄️' };
/** sublegenda da arma na bandeja */
function weaponSub(k: WeaponKey) {
  const me = state.me;
  if (!me) return '';
  return me.wpn === k ? 'equipada' : me.wp.includes(k) ? 'clique para equipar' : `nível ${WEAPONS[k].level} · loja`;
}

const ITEMS: ItemDef[] = [
  { id: 'act:attack', name: 'Atacar', desc: `Ataca o alvo ({attack}): canhões contra navios, arpão contra monstros (alcance ${HARPOON.range}, 1 arpão por tiro).`, icon: ICON.attack, cat: 'action', use: () => send({ type: 'attack', on: true }) },
  { id: 'act:stop', name: 'Parar', desc: 'Para de disparar, mantendo o alvo ({attack}).', icon: ICON.stop, cat: 'action', use: () => send({ type: 'attack', on: false }) },
  { id: 'act:board', name: 'Abordar', desc: `Lança os ganchos no navio pirata alvo ({board}). Ele precisa estar com menos de ${Math.round(BOARD.hpFrac * 100)}% do casco; pedindo a até ${BOARD.approach} de distância, o navio encosta sozinho. ${BOARD.time}s de luta no convés. A chance vem do valor de abordagem (posto + marujos + sabres; cada navio leva um limite de marujos) contra a defesa do pirata. Vencendo, o navio é seu com ${Math.round((BOARD.bonus - 1) * 100)}% a mais de ouro e saque em dobro; perdendo, o casco sofre. Alguns marujos caem em toda abordagem. Almirantes não se rendem.`,
    icon: emoji('🏴‍☠️'), cat: 'action', use: () => send({ type: 'board' }) },
  { id: 'act:repair', name: 'Reparar', desc: `Para o navio e recupera ${Math.round(REPAIR.ratePerSec * 100)}% do casco por segundo. Só fora de combate ({repair}).`, icon: ICON.repair, cat: 'action', use: () => send({ type: 'repair' }) },
  ...AMMO_KEYS.map((k): ItemDef => ({
    id: `ammo:${k}`, name: AMMO_LOOK[k].name, desc: AMMO_LOOK[k].desc, cat: 'ammo',
    icon: `<span class="ball ${AMMO_LOOK[k].ball}"></span>`, use: () => send({ type: 'ammo', ammo: k }),
  })),
  ...WEAPON_KEYS.map((k): ItemDef => ({
    id: `wpn:${k}`, name: WEAPONS[k].name, cat: 'weapon', icon: emoji(WEAPON_ICON[k]),
    desc: `${WEAPONS[k].desc}\nDano ${pct(WEAPONS[k].dmg)} · alcance ${pct(WEAPONS[k].range)} · recarga ${pct(WEAPONS[k].cooldown)}${WEAPONS[k].splash ? ` · área ${WEAPONS[k].splash}` : ''}` +
      (WEAPONS[k].price ? `\nNível ${WEAPONS[k].level} · ${WEAPONS[k].price} de ouro na loja do porto.` : '') + `\nTrocar de arma deixa os canhões ${WEAPON_SWAP_DELAY}s sem disparar.`,
    use: () => {
      if (state.me?.wp.includes(k)) send({ type: 'weapon', action: 'equip', key: k });
      else toast(`${WEAPONS[k].name}: compre na loja do porto (nível ${WEAPONS[k].level}).`, 'bad');
    },
  })),
  { id: 'item:kit', name: 'Kit de reparo', desc: `Recupera ${Math.round(REPAIR_KIT.heal * 100)}% do casco na hora, mesmo em combate. Recarga de ${REPAIR_KIT.cooldown}s.`, icon: emoji('🧰'), cat: 'consumable', use: () => send({ type: 'use', item: 'kit' }) },
  { id: 'item:mina', name: 'Mina', desc: `Cai na água atrás do navio e explode quando um inimigo passa (${MINE.dmg} de dano em área). Até ${MINE.maxPerPlayer} no mar. Recarga de ${USE_COOLDOWN.mina}s.`, icon: emoji('💣'), cat: 'consumable', use: () => send({ type: 'use', item: 'mina' }) },
  { id: 'item:foguete', name: 'Foguete', desc: `Tiro de ${ROCKET.dmg} de dano no alvo, alcance ${ROCKET.range}, fora da recarga dos canhões. Recarga de ${USE_COOLDOWN.foguete}s.`, icon: emoji('🚀'), cat: 'consumable', use: () => send({ type: 'use', item: 'foguete' }) },
  { id: 'item:escudo', name: 'Escudo', desc: `Reduz o dano recebido pela metade por ${SHIELD.time}s. Recarga de ${USE_COOLDOWN.escudo}s.`, icon: emoji('🛡️'), cat: 'consumable', use: () => send({ type: 'use', item: 'escudo' }) },
  { id: 'item:amuleto', name: 'Amuleto de coral', desc: `Recarrega ${Math.round(AMULET.ward * 100)}% da Couraça na hora, mesmo em combate. Recarga de ${USE_COOLDOWN.amuleto}s.`, icon: emoji('🔷'), cat: 'consumable', use: () => send({ type: 'use', item: 'amuleto' }) },
  { id: 'item:fumaca', name: 'Bomba de fumaça', desc: `Cobre o navio por ${SMOKE.time}s: quem atira em você tem ${Math.round(SMOKE.dodge * 100)}% a menos de acerto. Boa para fugir. Recarga de ${USE_COOLDOWN.fumaca}s.`, icon: emoji('💨'), cat: 'consumable', use: () => send({ type: 'use', item: 'fumaca' }) },
  { id: 'item:sino', name: 'Sino das Marés', desc: `Salta até ${BELL.range} na direção em que o navio navega (ou à frente), sem cair em ilhas. Bom para escapar. Recarga de ${USE_COOLDOWN.sino}s.`, icon: emoji('🔔'), cat: 'consumable', use: () => send({ type: 'use', item: 'sino' }) },
  { id: 'item:gelo', name: 'Corrente de gelo', desc: `Prende o alvo no lugar: ${FROST.npc}s em criaturas e piratas, ${FROST.player}s em capitães e chefões. Alcance ${FROST.range}. Recarga de ${USE_COOLDOWN.gelo}s.`, icon: emoji('❄️'), cat: 'consumable', use: () => send({ type: 'use', item: 'gelo' }) },
  ...PASSIVE_KEYS.map((k): ItemDef => ({
    id: `pas:${k}`, name: PASSIVE_LOOK[k].name, desc: PASSIVE_LOOK[k].desc, icon: emoji(PASSIVE_LOOK[k].icon), cat: 'consumable',
    use: () => send({ type: 'passive', item: k, on: !state.me?.pv.includes(k) }),
  })),
  { id: 'map:bilhete', name: 'Mar das Brumas', cat: 'map', icon: emoji('🌫️'),
    desc: `Use um Bilhete das Brumas no porto para abrir uma expedição só sua (e do seu grupo que estiver no porto): ${BONUS.waves.length} ondas de criaturas e um baú no fim. Nível ${BONUS.minLevel}+, ${BONUS.timeLimit / 60} minutos. A partida leva ${BONUS_RULES.countdown}s. Afundar lá dentro leva você de volta ao porto.`,
    use: () => send({ type: 'bonus', action: 'enter' }) },
  ...PIECE_MAPS.map((k): ItemDef => {
    const d = BONUS_MAPS[k];
    return { id: `map:${k}`, name: d.name, cat: 'map', icon: emoji(d.icon),
      desc: `${d.minCrew ? `Mapa de grupo: pede ${d.minCrew} capitães do grupo no porto. As criaturas miram quem mais as fere (a postura de cerco do Sentinela atrai), e o kit de reparo conserta também os companheiros perto. ` : ''}Mapa montado com ${piecesNeeded(k)} peças, que vêm dos brilhos dourados no mar (e dos mercados). Com o mapa completo, abra no porto: ${d.waves.length} ondas e um baú no fim${d.waveCoin ? `, mais ${d.waveCoin.n} selos da Fenda por onda` : ''}. Nível ${d.minLevel}+, ${d.timeLimit / 60} minutos, partida em ${BONUS_RULES.countdown}s.`,
      use: () => send({ type: 'bonus', action: 'enter', key: k }) };
  }),
  { id: 'map:motim', name: MAPS.motim.name, cat: 'map', icon: emoji('🏅'),
    desc: `Raide aberto a todos os capitães (nível ${MAPS.motim.minLevel}+), com combate entre capitães. Use um Medalhão do Motim no porto para partir. A cada ${RAID.quota} amotinados afundados surge o Capitão Motineiro; a cada ${RAID.bossEvery / 3600} horas, o Rei das Marés Negras. Afundar lá dentro leva você ao Mar do Farol; para sair inteiro, use a passagem ao sul.`,
    use: () => send({ type: 'raid' }) },
  { id: 'map:sair', name: 'Sair da expedição', cat: 'map', icon: emoji('⚓'),
    desc: `Volta ao porto depois de ${BONUS_RULES.countdown}s. A expedição continua para quem ficar.`, use: () => send({ type: 'bonus', action: 'leave' }) },
];
const byId = new Map(ITEMS.map((i) => [i.id, i]));

const CATEGORIES: { cat: Category; label: string; icon: string }[] = [
  { cat: 'ammo', label: 'Munições', icon: ICON.ammo },
  { cat: 'weapon', label: 'Canhões', icon: ICON.weapon },
  { cat: 'consumable', label: 'Consumíveis', icon: ICON.consumable },
  { cat: 'map', label: 'Mapas bônus', icon: ICON.map },
];

/** Tem este item agora? Sem estoque (ou sem ter comprado o canhão), ele some do inventário e dos atalhos. */
function owned(id: string): boolean {
  const me = state.me, [cat, key] = id.split(':') as [string, string];
  if (!me || cat === 'act' || id === 'ammo:ferro') return true;
  if (cat === 'wpn') return me.wp.includes(key as WeaponKey);
  if (id === 'map:sair') return !MAPS[state.mapKey].persistent;
  if (cat === 'map' && isBonusKey(key)) return me.pc[key] > 0;
  const sk = id === 'map:motim' ? 'medalhao' : key;
  return !isStockKey(sk) || me.stock[sk] > 0;
}

// ---------- barra de atalhos ----------
const SLOTS = 10, ALL_SLOTS = 20;
// só munição e itens: atacar, reparar, arpão e abordar já têm botão e tecla próprios logo abaixo
const DEFAULT_QUICK = ['ammo:ferro', 'ammo:corrente', 'ammo:brasa', 'item:kit', 'item:escudo', 'item:mina', 'item:foguete', 'item:amuleto', 'item:fumaca', 'item:gelo',
  null, null, null, null, null, null, null, null, null, null];
let quick: (string | null)[] = DEFAULT_QUICK.map((id) => (id && byId.has(id) ? id : null));
const quickKey = () => `seawar.quickbar.${state.myName.toLowerCase()}`;
const saveQuick = () => localStorage.setItem(quickKey(), JSON.stringify(quick));

function loadQuick() {
  try {
    const saved = JSON.parse(localStorage.getItem(quickKey()) ?? 'null') as unknown;
    if (Array.isArray(saved) && (saved.length === SLOTS || saved.length === ALL_SLOTS)) {
      quick = saved.map((id) => (typeof id === 'string' && byId.has(id) && !byId.get(id)!.locked ? id : null));
      // barra salva antes da segunda barra existir: a segunda começa com o padrão
      if (quick.length === SLOTS) quick.push(...DEFAULT_QUICK.slice(SLOTS).map((id) => (id && byId.has(id) && !quick.includes(id) ? id : null)));
      // uma vez só: itens que acabaram de ser liberados vão para os espaços vazios da barra salva
      const newsKey = quickKey() + '.novos';
      if (!localStorage.getItem(newsKey)) {
        for (const id of ['item:mina', 'item:foguete', 'item:escudo']) {
          const free = quick.indexOf(null);
          if (free < 0) break;
          if (!quick.includes(id)) quick[free] = id;
        }
        localStorage.setItem(newsKey, '1');
        saveQuick();
      }
      tidyQuick();
      return;
    }
  } catch { /* usa o padrão */ }
  quick = DEFAULT_QUICK.map((id) => (id && byId.has(id) ? id : null));
}

/** Uma vez só: tira da barra salva os comandos repetidos e preenche o lugar deles com o que estava na segunda barra. */
function tidyQuick() {
  const key = quickKey() + '.enxuta';
  if (localStorage.getItem(key)) return;
  const free = quick.flatMap((id, i) => (id?.startsWith('act:') ? [i] : []));
  for (const i of free) quick[i] = null;
  for (const i of free.filter((x) => x < SLOTS)) {
    const j = quick.findIndex((id, n) => n >= SLOTS && id != null);
    if (j < 0) break;
    quick[i] = quick[j]!; quick[j] = null;
  }
  localStorage.setItem(key, '1');
  saveQuick();
}

function useItem(it: ItemDef | undefined) {
  if (!it) return;
  if (it.locked) { toast(`${it.name}: em breve.`); return; }
  it.use?.();
}

/** Troca {ação} pela tecla configurada. */
const withKeys = (t: string) => t.replace(/\{(\w+)\}/g, (_, a: string) => a in settings.keys ? keyLabel(settings.keys[a as KeyAction]) : a);
const tooltip = (it: ItemDef) => `${it.name}\n${withKeys(it.desc)}`;
const slotIcon = (it: ItemDef) => `<span class="slot-ico">${it.icon}</span>`;

function renderQuick() {
  renderBar($('quickbar'), 0);
  renderBar($('quickbar2'), SLOTS);
  renderSets();
  markBar2();
}
/** A segunda barra só aparece se tiver algo nela, ou com os itens abertos (para arrastar). */
function markBar2() { $live('quickbar2').cls('vazia', !quick.slice(SLOTS).some((id) => id && owned(id)) && !sets.some(Boolean)); }
/** Desenha os 10 espaços de uma barra a partir do espaço `from`. */
function renderBar(bar: HTMLElement, from: number) {
  bar.querySelectorAll('.qslot').forEach((el) => el.remove());
  quick.slice(from, from + SLOTS).forEach((id, j) => {
    const i = from + j;
    const it = id ? byId.get(id) : undefined;
    const b = document.createElement('button');
    b.className = 'qslot' + (it ? '' : ' empty');
    b.dataset.slot = String(i);
    if (it) { b.dataset.item = it.id; b.title = tooltip(it); }
    const key = settings.keys[`slot${i + 1}` as KeyAction];
    b.innerHTML = `<span class="key">${key ? keyLabel(key) : ''}</span>${it ? slotIcon(it) : ''}<span class="qty"></span><span class="cdmask"></span>`;
    b.draggable = !!it;
    b.onclick = () => { if (it && owned(it.id)) useItem(it); };
    b.oncontextmenu = (e) => { e.preventDefault(); if (it) { quick[i] = null; saveQuick(); renderQuick(); } };
    b.ondragstart = (e) => { if (!it || !owned(it.id)) { e.preventDefault(); return; } e.dataTransfer!.setData('text/plain', `slot:${i}`); e.dataTransfer!.effectAllowed = 'move'; };
    // arrastou um atalho para fora da barra: remove
    b.ondragend = (e) => { if (e.dataTransfer!.dropEffect === 'none' && !bar.matches(':hover')) { quick[i] = null; saveQuick(); renderQuick(); } };
    b.ondragover = (e) => { e.preventDefault(); b.classList.add('drop'); };
    b.ondragleave = () => b.classList.remove('drop');
    b.ondrop = (e) => {
      e.preventDefault(); b.classList.remove('drop');
      const data = e.dataTransfer!.getData('text/plain');
      if (data.startsWith('slot:')) {
        const from = Number(data.slice(5));
        [quick[from], quick[i]] = [quick[i]!, quick[from]!];
      } else if (data.startsWith('item:')) {
        const dropped = byId.get(data.slice(5));
        if (!dropped || dropped.locked) { toast('Esse item ainda não está disponível.', 'bad'); return; }
        const existing = quick.indexOf(dropped.id);
        if (existing >= 0) quick[existing] = quick[i]!; // já estava na barra: troca de lugar
        quick[i] = dropped.id;
      }
      saveQuick(); renderQuick();
    };
    bar.appendChild(b);
  });
}

// ---------- conjuntos (munição, canhão e passivos salvos) ----------
interface GearSet { ammo: AmmoKey; wpn: WeaponKey; pv: PassiveKey[] }
const SETS = 4, ROMAN = ['I', 'II', 'III', 'IV'];
let sets: (GearSet | null)[] = Array(SETS).fill(null);
const setsKey = () => `seawar.conjuntos.${state.myName.toLowerCase()}`;
function loadSets() {
  try {
    const saved = JSON.parse(localStorage.getItem(setsKey()) ?? 'null') as unknown;
    sets = Array.isArray(saved) && saved.length === SETS ? saved.map((x) => (x && typeof x === 'object' ? x as GearSet : null)) : Array(SETS).fill(null);
  } catch { sets = Array(SETS).fill(null); }
}
const setText = (g: GearSet) => `${AMMO_LOOK[g.ammo].name} · ${WEAPONS[g.wpn].name}${g.pv.length ? ' · ' + g.pv.map((k) => PASSIVE_LOOK[k].name).join(', ') : ''}`;
/** Guarda no conjunto o que está em uso agora. */
export function saveSet(i: number) {
  const me = state.me;
  if (!me) return;
  sets[i] = { ammo: me.ammo, wpn: me.wpn, pv: [...me.pv] };
  localStorage.setItem(setsKey(), JSON.stringify(sets));
  toast(`Conjunto ${ROMAN[i]} salvo: ${setText(sets[i]!)}.`, 'good');
  renderSets();
}
/** Troca para a munição, o canhão e os passivos do conjunto. */
export function applySet(i: number) {
  const me = state.me, g = sets[i];
  if (!me) return;
  if (!g) { toast(`Conjunto ${ROMAN[i]} vazio: botão direito (ou Shift + clique) guarda o que você está usando.`); return; }
  if (me.ammo !== g.ammo) send({ type: 'ammo', ammo: g.ammo });
  if (me.wpn !== g.wpn) {
    if (me.wp.includes(g.wpn)) send({ type: 'weapon', action: 'equip', key: g.wpn });
    else toast(`${WEAPONS[g.wpn].name}: você não tem esse canhão.`, 'bad');
  }
  for (const k of PASSIVE_KEYS) if (me.pv.includes(k) !== g.pv.includes(k)) send({ type: 'passive', item: k, on: g.pv.includes(k) });
  toast(`Conjunto ${ROMAN[i]}: ${setText(g)}.`);
}
function renderSets() {
  const box = $('gearSets');
  box.innerHTML = sets.map((g, i) => {
    const key = settings.keys[`set${i + 1}` as KeyAction];
    return `<button class="gset${g ? '' : ' empty'}" data-set="${i}" title="${g ? `Conjunto ${ROMAN[i]}: ${setText(g)}` : `Conjunto ${ROMAN[i]} vazio`}\nClique: usar · botão direito ou Shift + clique: guardar o atual${key ? ` · tecla ${keyLabel(key)}` : ''}">${ROMAN[i]}</button>`;
  }).join('');
  box.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((b) => {
    const i = Number(b.dataset.set);
    b.onclick = (e) => (e.shiftKey ? saveSet(i) : applySet(i));
    b.oncontextmenu = (e) => { e.preventDefault(); saveSet(i); };
  });
  markSet();
  markBar2();
}
/** Destaca o conjunto igual ao que está em uso. */
function markSet() {
  const me = state.me;
  if (!me) return;
  document.querySelectorAll<HTMLElement>('#gearSets [data-set]').forEach((b) => {
    const g = sets[Number(b.dataset.set)];
    b.classList.toggle('on', !!g && g.ammo === me.ammo && g.wpn === me.wpn && PASSIVE_KEYS.every((k) => me.pv.includes(k) === g.pv.includes(k)));
  });
}

// ---------- barra principal e bandejas ----------
let openCat: Category | null = null;

function mainButton(label: string, icon: string, cls: string, onClick: () => void, title: string) {
  const b = document.createElement('button');
  b.className = `mbtn ${cls}`;
  b.title = title;
  b.innerHTML = `<span class="slot-ico">${icon}</span><span class="lbl">${label}</span>`;
  b.onclick = onClick;
  return b;
}

/** Tecla de cada comando, mostrada no canto do botão. */
const ACT_KEY: Record<string, KeyAction> = { 'act:attack': 'attack', 'act:repair': 'repair', 'act:board': 'board' };
function renderMainbar() {
  const acts = $('actionBtns'); acts.innerHTML = '';
  for (const id of ['act:attack', 'act:repair', 'act:board']) {
    const it = byId.get(id)!;
    // atacar e parar são o mesmo botão
    const use = id === 'act:attack' ? () => send({ type: 'attack', on: !state.me?.att }) : () => useItem(it);
    const b = mainButton(it.name, it.icon, id.slice(4), use, tooltip(it)), key = settings.keys[ACT_KEY[id]!];
    if (key) b.insertAdjacentHTML('beforeend', `<span class="key">${keyLabel(key)}</span>`);
    b.draggable = true;
    b.ondragstart = (e) => e.dataTransfer!.setData('text/plain', `item:${id}`);
    acts.appendChild(b);
  }
  const cats = $('catBtns'); cats.innerHTML = '';
  const bag = mainButton('Itens', icon('caixa'), 'cat', () => (openCat ? closeTray() : toggleTray(lastCat)), 'Munições, canhões, consumíveis e mapas bônus: clique para usar ou arraste para os atalhos');
  bag.insertAdjacentHTML('beforeend', '<span class="caret">▲</span>');
  cats.appendChild(bag);
}

/** Última categoria aberta, para a janela de itens voltar onde estava. */
let lastCat: Category = 'ammo';
function toggleTray(cat: Category) {
  openCat = openCat === cat ? null : cat;
  lastCat = cat;
  renderTray();
}
export function closeTray() {
  if (!openCat) return false;
  openCat = null; renderTray();
  return true;
}

/** O que a janela de itens está mostrando: mudou o estoque, redesenha. */
let trayIds = '';
function renderTray() {
  document.querySelectorAll<HTMLElement>('#catBtns .mbtn').forEach((b) => b.classList.toggle('on', !!openCat));
  document.body.classList.toggle('tray-open', !!openCat);
  const tray = $('tray');
  tray.hidden = !openCat;
  if (!openCat) return;
  $('trayTitle').innerHTML = CATEGORIES.map((c) => `<button data-tcat="${c.cat}" class="${c.cat === openCat ? 'on' : ''}">${c.icon}${c.label}</button>`).join('');
  $('trayTitle').querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onclick = () => { if (b.dataset.tcat !== openCat) toggleTray(b.dataset.tcat as Category); }; });
  const list = $('trayItems'), mine = ITEMS.filter((i) => i.cat === openCat && owned(i.id));
  list.innerHTML = mine.length ? '' : '<p class="tray-empty">Nada aqui por enquanto. A loja do porto vende e a caçada também traz.</p>';
  trayIds = mine.map((i) => i.id).join();
  for (const it of mine) {
    const wrap = document.createElement('div'); wrap.className = 'titem-wrap';
    const b = document.createElement('button');
    const notOwned = it.id.startsWith('wpn:') && !state.me?.wp.includes(it.id.slice(4) as WeaponKey);
    b.className = 'titem' + (it.locked ? ' locked' : '') + (notOwned ? ' unowned' : '');
    b.dataset.item = it.id; b.title = tooltip(it);
    b.innerHTML = slotIcon(it) + (it.locked ? '<span class="lockbadge">🔒</span>' : '') + '<span class="qty"></span><span class="cdmask"></span>';
    b.draggable = !it.locked;
    b.ondragstart = (e) => { e.dataTransfer!.setData('text/plain', `item:${it.id}`); e.dataTransfer!.effectAllowed = 'copy'; };
    b.onclick = () => useItem(it);
    const sub = it.locked ? 'em breve' : it.id.startsWith('wpn:') ? weaponSub(it.id.slice(4) as WeaponKey) : '';
    wrap.append(b);
    wrap.insertAdjacentHTML('beforeend', `<div class="nm">${it.name}${sub ? `<small>${sub}</small>` : ''}</div>`);
    list.appendChild(wrap);
  }
  updateDock();
}

// ---------- aviso rápido ----------
let toastTimer = 0;
export function toast(text: string, kind?: 'good' | 'bad') {
  const t = $('toast');
  t.textContent = text;
  t.className = kind ?? '';
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2600);
}

// ---------- atualização a cada snapshot ----------
const bar = (id: string, frac: number) => $live(id).css('width', (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%');
let lastLvl = 0;

let lastWeapons = '';
export function updateDock() {
  const me = state.me, mine = state.myId != null ? state.ships.get(state.myId)?.info : undefined;
  if (!me || !mine) return;
  markSet();
  if (openCat && ITEMS.filter((i) => i.cat === openCat && owned(i.id)).map((i) => i.id).join() !== trayIds) renderTray();
  document.querySelectorAll<HTMLElement>('.qslot[data-item]').forEach((el) => { // atalho sem estoque: o espaço fica vazio até o item voltar
    const has = owned(el.dataset.item!);
    if (el.classList.contains('empty') !== has) return;
    el.classList.toggle('empty', !has);
    el.title = has ? tooltip(byId.get(el.dataset.item!)!) : '';
  });
  markBar2();
  $live('quickbar2').hidden = !settings.ui.bar2;

  bar('dHp', mine.hp / mine.mhp);
  $live('dWard').css('width', `${mine.mwd ? Math.max(0, Math.min(1, (mine.wd ?? 0) / mine.mwd)) * 100 : 0}%`);
  $live('dHpText').textContent = `${mine.hp} / ${mine.mhp}`;
  live($('dHp').parentElement!).title = `Casco ${mine.hp} / ${mine.mhp}${mine.mwd ? ` · Couraça (faixa azul) ${mine.wd ?? 0} / ${mine.mwd}: segura parte de cada dano e se recupera fora de combate` : ''}`;

  const base = me.lvl > 1 ? xpGoal(me.lvl - 1) : 0, path = levelPath(me.lvl, me.xp, me.ms.done), ended = me.ms.done.includes(path.pirate);
  const pct = Math.max(0, me.xp - base) / (path.goal - base);
  bar('dXp', Math.min(1, pct));
  $live('dXpText').textContent = ended ? 'Jornada completa' : path.open ? 'Missão pirata liberada!' : path.xpOk ? `Meta alcançada · missões ${path.need.length - path.missing.length}/${path.need.length}` : `${Math.floor(pct * 100)}%`;
  live($('dXp').parentElement!).title = `Experiência: ${me.xp} · meta do nível ${me.lvl}: ${path.goal} (o que passar da meta continua contando)\nMissões do nível: ${path.need.length - path.missing.length} de ${path.need.length}\nPosto ${me.rk}: cada posto dá um ponto de habilidade e mais casco`;
  live($('dXp').parentElement!).cls('capped', path.open && !ended);
  $live('dLvl').textContent = String(me.lvl);
  $live('capLvl').textContent = String(me.lvl);
  if (lastLvl && me.lvl > lastLvl) { const b = $('lvlBadge'); b.classList.remove('up'); void b.offsetWidth; b.classList.add('up'); play('level'); }
  lastLvl = me.lvl;

  const tgt = me.target != null ? state.ships.get(me.target)?.info : undefined;
  const mon = tgt?.k === 1 && tgt.m && tgt.m in MONSTERS ? MONSTERS[tgt.m as MonsterKey] : undefined;
  // caçando monstro, o medidor é o do arpão
  const hunting = !!mon && isBeast(mon), cd = hunting ? me.hcd : me.cd;
  const ammo = state.ammo[me.ammo] ? ammoFor(me.ammo, me.wpn) : undefined;
  const cdFrac = hunting ? Math.min(1, me.hcd / HARPOON.cooldown) : ammo ? Math.min(1, me.cd / Math.max(ammo.cooldown, me.cd)) : 0;
  $live('dCdName').textContent = hunting ? 'Arpão' : 'Canhões';
  // arma trocada ou comprada: refaz a bandeja aberta e marca a equipada
  const wkey = me.wpn + me.wp.join();
  if (wkey !== lastWeapons) { lastWeapons = wkey; if (openCat === 'weapon') renderTray(); }
  document.querySelectorAll<HTMLElement>('[data-item^="wpn:"]').forEach((el) => live(el).cls('on', el.dataset.item === `wpn:${me.wpn}`));
  bar('dCd', 1 - cdFrac);
  live($('dCd').parentElement!).cls('ready', cd <= 0);
  $live('dCdText').textContent = hunting ? `${me.stock.arpao} arpões` : cd > 0 ? `${cd.toFixed(1)}s` : me.att ? 'Disparando' : '';

  const rep = $('dRep').parentElement!, full = mine.hp >= mine.mhp;
  live(rep).cls('busy', !!me.rep);
  live(rep).cls('locked', !me.rep && me.combat > 0);
  if (me.rep) { bar('dRep', mine.hp / mine.mhp); $live('dRepText').textContent = `Reparando ${Math.floor(mine.hp / mine.mhp * 100)}%`; }
  else if (me.combat > 0) { bar('dRep', 1 - me.combat / REPAIR.combatLock); $live('dRepText').textContent = `Em combate ${Math.ceil(me.combat)}s`; }
  else { bar('dRep', 1); $live('dRepText').textContent = full ? '' : `Disponível (${keyLabel(settings.keys.repair)})`; }

  // estados dos botões e slots
  const setOn = (sel: string, on: boolean) => document.querySelectorAll<HTMLElement>(sel).forEach((el) => live(el).cls('on', on));
  setOn('.mbtn.attack, [data-item="act:attack"]', !!me.att);
  const atkBtn = document.querySelector<HTMLElement>('.mbtn.attack');
  const beast = !!mon && isBeast(mon), atkState = me.att ? 'Parar' : beast ? 'Arpoar' : 'Atacar';
  if (atkBtn && atkBtn.dataset.att !== atkState) { // o mesmo botão ataca (canhão ou arpão) e para
    atkBtn.dataset.att = atkState;
    atkBtn.querySelector('.lbl')!.textContent = atkState;
    atkBtn.querySelector('.slot-ico')!.innerHTML = me.att ? ICON.stop : beast ? icon('tridente') : ICON.attack;
  }
  // comandos que não fariam nada agora ficam apagados
  const dim = (sel: string, on: boolean) => { const el = document.querySelector<HTMLElement>(sel); if (el) live(el).cls('dim', on); };
  dim('.mbtn.attack', !me.att && !tgt);
  dim('.mbtn.repair', full && !me.rep);
  dim('.mbtn.board', me.brd == null && !(mon?.pirate && !mon.admiral && tgt!.hp < tgt!.mhp * BOARD.hpFrac));
  setOn('.mbtn.stop, [data-item="act:stop"]', !me.att && me.target != null);
  setOn('.mbtn.repair, [data-item="act:repair"]', !!me.rep);
  const brdBtn = document.querySelector<HTMLElement>('.mbtn.board');
  if (brdBtn) {
    live(brdBtn).cls('on', me.brd != null);
    live(brdBtn).cls('wait', me.brd != null || me.bcd > 0);
    live(brdBtn).data('wait', me.brd != null ? ` ${Math.ceil(me.brd)}s` : ` ${Math.ceil(me.bcd)}s`);
  }
  document.querySelectorAll<HTMLElement>('[data-item="act:board"] .cdmask').forEach((m) => { live(m).css('transform', `scaleY(${me.brd != null ? 1 : me.bcd / BOARD.cooldown})`); });
  const repBtn = document.querySelector<HTMLElement>('.mbtn.repair')!;
  live(repBtn).cls('wait', !me.rep && me.combat > 0);
  live(repBtn).data('wait', ` ${Math.ceil(me.combat)}s`);
  for (const k of AMMO_KEYS) setOn(`[data-item="ammo:${k}"]`, me.ammo === k);
  for (const k of PASSIVE_KEYS) setOn(`[data-item="pas:${k}"]`, me.pv.includes(k));
  if (brdBtn) live(brdBtn).title = `Abordar (${keyLabel(settings.keys.board)}) · valor de abordagem ${me.bp}: posto ${me.rk} + ${Math.min(me.stock.marujo, SHIP_MODELS[me.model].crew)} marujos (de ${SHIP_MODELS[me.model].crew}) + ${Math.min(me.stock.sabre, me.stock.marujo, SHIP_MODELS[me.model].crew)} sabres`;
  document.querySelectorAll<HTMLElement>('[data-item^="ammo:"] .cdmask').forEach((m) => { live(m).css('transform', `scaleY(${cdFrac})`); });
  for (const k of USE_KEYS) {
    document.querySelectorAll<HTMLElement>(`[data-item="item:${k}"] .cdmask`).forEach((m) => { live(m).css('transform', `scaleY(${me.icd[k] / USE_COOLDOWN[k]})`); });
  }
  // quantidades: ferro é infinito; o resto vem do estoque
  document.querySelectorAll<HTMLElement>('[data-item]').forEach((el) => {
    const q = el.querySelector<HTMLElement>('.qty');
    if (!q) return;
    const key = el.dataset.item!.split(':')[1]!;
    if (el.dataset.item === 'ammo:ferro') { live(q).textContent = '∞'; return; }
    if (el.dataset.item!.startsWith('map:') && isBonusKey(key)) { // peças do mapa: tenho/preciso
      const need = piecesNeeded(key);
      live(q).textContent = `${me.pc[key]}/${need}`;
      live(el).cls('out', me.pc[key] < need);
      return;
    }
    const sk = el.dataset.item === 'map:motim' ? 'medalhao' : key; // o raide mostra os medalhões
    if (!isStockKey(sk)) { live(q).textContent = ''; return; }
    live(q).textContent = String(me.stock[sk]);
    live(el).cls('out', me.stock[sk] <= 0);
    if (sk !== key) return;
    live(el).cls('out', me.stock[key] <= 0);
  });
}

/** Encostado na borda que leva a outro mar: botão de viajar (com o motivo, quando não dá). */
export function updateEdge() {
  const me = state.me, s = state.myId != null ? state.ships.get(state.myId) : undefined, el = $('edgeGo') as HTMLButtonElement;
  const g = me && s && !s.info.d && state.world ? passageAt({ ...state.world, passages: state.passages }, s.next) : null;
  live(el).hidden = !g;
  if (!g || !me) return;
  const why = seaBlock(g.to, me.lvl) ?? (me.combat > 0 ? `Em combate: espere ${Math.ceil(me.combat)}s` : null), key = settings.keys.cross;
  const html = `<b>Viajar para ${seaName(g.to, 'o')}</b><small>${why ?? (key ? `tecla ${keyLabel(key)}` : 'clique para partir')}</small>`;
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  live(el).disabled = !!why;
}
$('edgeGo').addEventListener('click', () => { send({ type: 'cross' }); $('edgeGo').blur(); });

/** Contagem para partir para um mapa bônus ou sair dele. */
export function updateBonusCountdown() {
  const c = state.me?.bc, el = $('bonusCd');
  live(el).hidden = !c;
  if (!c) return;
  const what = c.k === 'entrar' ? `Partida para ${bonusName(c.m)}` : `Deixando ${bonusName(c.m)}`;
  const text = `${BONUS_MAPS[c.m].icon} ${what} em <b>${c.t}s</b>${c.k === 'entrar' ? ' · fique no porto' : ''}`;
  if (el.dataset.text !== text) { el.dataset.text = text; el.innerHTML = `<span>${text}</span><button id="bonusCdX" title="Cancelar">✕</button>`; }
}

/** Ações de combate da barra (pelas teclas configuradas nas opções). */
export function dockAction(a: KeyAction) {
  switch (a) {
    case 'attack': send({ type: 'attack', on: !state.me?.att }); return true;
    case 'repair': send({ type: 'repair' }); return true;
    case 'kit': send({ type: 'use', item: 'kit' }); return true;
    case 'cross': if (!$('edgeGo').hidden) send({ type: 'cross' }); return true;
    case 'board': send({ type: 'board' }); return true;
  }
  const set = /^set(\d)$/.exec(a);
  if (set) { applySet(Number(set[1]) - 1); return true; }
  const slot = /^slot(\d+)$/.exec(a);
  if (slot) { const i = Number(slot[1]) - 1; const id = quick[i]; if (id && owned(id)) useItem(byId.get(id)); return true; }
  return false;
}
/** Redesenha a barra de atalhos (as teclas mudaram nas opções). */
export function refreshQuickKeys() { if (state.myId != null) { renderQuick(); renderMainbar(); } }

/** Chamado a cada entrada no jogo (o nome do capitão define os atalhos salvos). */
export function initDock() {
  loadQuick();
  loadSets();
  renderQuick();
  renderMainbar();
  openCat = null; renderTray();
  lastLvl = 0;
}

// clicar fora fecha a bandeja
document.addEventListener('mousedown', (e) => {
  if (openCat && !(e.target as HTMLElement).closest('#tray, #catBtns, #quickbar, #quickbar2')) closeTray();
});

// cancelar a contagem do mapa bônus
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#bonusCdX')) send({ type: 'bonus', action: 'cancel' });
});
