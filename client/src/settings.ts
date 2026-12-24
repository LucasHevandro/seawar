// Configurações do jogador (gráficos, interface, atalhos, preferências), guardadas no navegador.

/** Ações com tecla própria. Página à mostra: `slot1`..`slot10`; segunda página: `slot11`..`slot20`; conjuntos: `set1`..`set4`. */
export const KEY_ACTIONS = {
  attack: 'Atacar / parar',
  repair: 'Reparar em alto-mar',
  kit: 'Kit de reparo',
  cross: 'Viajar (na borda do mar)',
  board: 'Abordar',
  target: 'Próximo alvo',
  camUp: 'Câmera para cima', camLeft: 'Câmera para a esquerda', camDown: 'Câmera para baixo', camRight: 'Câmera para a direita',
  camFree: 'Soltar / prender a câmera',
  center: 'Centralizar a câmera',
  zoomIn: 'Aproximar',
  zoomOut: 'Afastar',
  shop: 'Loja',
  world: 'Mapa',
  skills: 'Talentos',
  league: 'Liga e eventos',
  career: 'Carreira',
  workshop: 'Oficina', tavern: 'Taverna',
  hud: 'Travar / soltar o HUD',
  mute: 'Silenciar o som',
  slot1: 'Atalho 1', slot2: 'Atalho 2', slot3: 'Atalho 3', slot4: 'Atalho 4', slot5: 'Atalho 5',
  slot6: 'Atalho 6', slot7: 'Atalho 7', slot8: 'Atalho 8', slot9: 'Atalho 9', slot10: 'Atalho 10',
  slot11: 'Página 2 · 1', slot12: 'Página 2 · 2', slot13: 'Página 2 · 3', slot14: 'Página 2 · 4', slot15: 'Página 2 · 5',
  slot16: 'Página 2 · 6', slot17: 'Página 2 · 7', slot18: 'Página 2 · 8', slot19: 'Página 2 · 9', slot20: 'Página 2 · 10',
  ship: 'Navio', missions: 'Missões', clan: 'Clã', equip: 'Equipamento do navio',
  set1: 'Conjunto I', set2: 'Conjunto II', set3: 'Conjunto III', set4: 'Conjunto IV',
  untarget: 'Soltar o alvo',
} as const;
export type KeyAction = keyof typeof KEY_ACTIONS;
export const KEY_ACTION_KEYS = Object.keys(KEY_ACTIONS) as KeyAction[];
const DEFAULT_KEYS: Record<KeyAction, string> = {
  attack: ' ', repair: 'r', kit: 'k', cross: 'f', board: 'b', target: 'Tab', center: 'c', camUp: 'ArrowUp', camLeft: 'ArrowLeft', camDown: 'ArrowDown', camRight: 'ArrowRight', camFree: 'y', zoomIn: '=', zoomOut: '-',
  shop: 'l', world: 'm', skills: 't', league: 'g', career: 'j', workshop: 'o', tavern: 'i', hud: 'u', mute: 'n',
  slot1: '1', slot2: '2', slot3: '3', slot4: '4', slot5: '5', slot6: '6', slot7: '7', slot8: '8', slot9: '9', slot10: '0',
  slot11: '', slot12: '', slot13: '', slot14: '', slot15: '', slot16: '', slot17: '', slot18: '', slot19: '', slot20: '',
  ship: 'v', missions: 'q', clan: 'x', equip: 'e',
  set1: 'F1', set2: 'F2', set3: 'F3', set4: 'F4', untarget: 'z',
};

export interface Settings {
  gfx: { water: boolean; particles: boolean; weather: boolean; glints: boolean; shake: boolean; shots: boolean; pets: boolean };
  ui: { names: boolean; tags: boolean; titles: boolean; bars: boolean; myBar: boolean; numbers: boolean; scale: number; locked: boolean };
  keys: Record<KeyAction, string>;
  prefs: { confirmPearls: boolean; autoCenter: boolean; camFree: boolean; camSpeed: number; zoom: number; combatLog: boolean; alertAttack: boolean; alertMention: boolean; alertPrivate: boolean };
  /** chat: canais que aparecem na aba Todos e capitães ignorados (nomes em minúsculas) */
  chat: { show: Record<ChatShowKey, boolean>; ignore: string[] };
  /** volumes de 0 a 1 */
  audio: { master: number; music: number; amb: number; sfx: number; mute: boolean };
  /** idioma da interface */
  lang: 'pt' | 'en';
}
export type ChatShowKey = 'geral' | 'mapa' | 'grupo' | 'cla' | 'privado' | 'sistema' | 'combate';
export const CHAT_SHOW_NAME: Record<ChatShowKey, string> = { geral: 'Geral', mapa: 'Mapa', grupo: 'Grupo', cla: 'Clã', privado: 'Privado', sistema: 'Sistema', combate: 'Combate' };
const DEFAULTS: Settings = {
  gfx: { water: true, particles: true, weather: true, glints: true, shake: true, shots: true, pets: true },
  ui: { names: true, tags: true, titles: true, bars: true, myBar: true, numbers: true, scale: 1, locked: true },
  keys: { ...DEFAULT_KEYS },
  prefs: { confirmPearls: true, autoCenter: true, camFree: false, camSpeed: 1, zoom: 1, combatLog: true, alertAttack: true, alertMention: true, alertPrivate: true },
  chat: { show: { geral: true, mapa: true, grupo: true, cla: true, privado: true, sistema: true, combate: false }, ignore: [] },
  audio: { master: 0.7, music: 0.4, amb: 0.5, sfx: 0.8, mute: false },
  lang: 'pt',
};
export const ZOOM = { min: 0.6, max: 1.5, step: 1.12 } as const;
export const CAM_SPEED = { min: 0.4, max: 2.5 } as const;
export const HUD_SCALE = { min: 0.75, max: 1.3 } as const;

const STORE = 'seawar-config';
function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Settings>;
    return {
      gfx: { ...DEFAULTS.gfx, ...raw.gfx }, ui: { ...DEFAULTS.ui, ...raw.ui },
      keys: { ...DEFAULTS.keys, ...raw.keys }, prefs: { ...DEFAULTS.prefs, ...raw.prefs },
      audio: { ...DEFAULTS.audio, amb: raw.audio?.music ?? DEFAULTS.audio.amb, ...raw.audio }, lang: raw.lang === 'en' ? 'en' : 'pt', // música e mar já foram um volume só
      chat: { show: { ...DEFAULTS.chat.show, ...raw.chat?.show }, ignore: Array.isArray(raw.chat?.ignore) ? raw.chat.ignore.filter((n) => typeof n === 'string').slice(0, 100) : [] },
    };
  } catch { return structuredClone(DEFAULTS); }
}
export const settings: Settings = load();

const listeners: (() => void)[] = [];
export const onSettings = (f: () => void) => { listeners.push(f); };
export function saveSettings() {
  localStorage.setItem(STORE, JSON.stringify(settings));
  for (const f of listeners) f();
}
export function resetKeys() { settings.keys = { ...DEFAULT_KEYS }; saveSettings(); }

/** Liga a tecla à ação; quem a usava antes fica sem tecla. */
export function bindKey(action: KeyAction, k: string) {
  for (const a of KEY_ACTION_KEYS) if (settings.keys[a] === k) settings.keys[a] = '';
  settings.keys[action] = k;
}
export const CAM_KEYS = ['camUp', 'camLeft', 'camDown', 'camRight'] as const;
export type CamKey = (typeof CAM_KEYS)[number];
/** Jogos de teclas prontos para mover a câmera (na ordem de CAM_KEYS). */
export const CAM_PRESETS = { setas: ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'], wasd: ['w', 'a', 's', 'd'] } as const;
export function applyCamPreset(p: keyof typeof CAM_PRESETS) { CAM_KEYS.forEach((a, i) => bindKey(a, CAM_PRESETS[p][i]!)); saveSettings(); }

const ARROWS: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
/** Nome legível de uma tecla. */
export const keyLabel = (k: string) => ARROWS[k] ? ARROWS[k] : k === ' ' ? 'Espaço' : k === 'Tab' ? 'Tab' : k.length === 1 ? k.toUpperCase() : k;
/** A ação ligada a esta tecla (ignora maiúsculas). */
export function actionOf(key: string): KeyAction | null {
  const k = key.length === 1 ? key.toLowerCase() : key;
  for (const a of KEY_ACTION_KEYS) if (settings.keys[a] === k) return a;
  return null;
}
/** Normaliza a tecla de um evento para guardar (letras em minúsculas). */
export const normKey = (key: string) => key.length === 1 ? key.toLowerCase() : key;

/** Pergunta antes de gastar pérolas (se a preferência estiver ligada). */
export const pearlOk = (n: number, what: string) => !settings.prefs.confirmPearls || n <= 0 || confirm(`Gastar ${n} pérolas em ${what}?`);

/** Qualidade geral: cada nível liga um grupo de efeitos. */
export const QUALITY = {
  baixa: { water: false, particles: false, weather: false, glints: false, shake: false, shots: false },
  media: { water: true, particles: false, weather: true, glints: false, shake: true, shots: true },
  alta: { water: true, particles: true, weather: true, glints: true, shake: true, shots: true },
} as const;
export type Quality = keyof typeof QUALITY;
/** Nível em que os efeitos estão agora (null = personalizado). */
export function qualityOf(): Quality | null {
  for (const q of Object.keys(QUALITY) as Quality[]) if (Object.entries(QUALITY[q]).every(([k, v]) => settings.gfx[k as keyof Settings['gfx']] === v)) return q;
  return null;
}
