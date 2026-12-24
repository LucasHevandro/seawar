// HUD modular: com o HUD solto (cadeado aberto), os painéis ganham uma alça para arrastar e
// um botão para recolher. A posição e o estado ficam guardados no navegador.
import { HUD_SCALE, onSettings, saveSettings, settings } from './settings.ts';
import { applyVolumes } from './audio.ts';

/** Painéis que podem ser movidos; os marcados com `fold` também recolhem. */
const PANELS: { id: string; name: string; fold?: boolean }[] = [
  { id: 'captain', name: 'Capitão' },
  { id: 'resBar', name: 'Recursos' },
  { id: 'menu', name: 'Menu', fold: true },
  { id: 'miniwrap', name: 'Carta náutica', fold: true },
  { id: 'chat', name: 'Chat', fold: true },
  { id: 'dock', name: 'Barra do navio' },
  { id: 'targetFrame', name: 'Alvo' },
  { id: 'party', name: 'Grupo', fold: true },
  { id: 'eventBar', name: 'Evento' },
  { id: 'tutor', name: 'Primeiros passos' },
  { id: 'missionPanel', name: 'Missões', fold: true },
];
const STORE = 'seawar-hud';
type Saved = Record<string, { x?: number; y?: number; folded?: boolean }>;
let saved: Saved = {};
try { saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Saved; } catch { saved = {}; }
const persist = () => localStorage.setItem(STORE, JSON.stringify(saved));

const el = (id: string) => document.getElementById(id);
const scale = () => settings.ui.scale;

/** Coloca o painel no ponto (em px da tela), sem sair da janela. */
function place(p: HTMLElement, x: number, y: number) {
  const z = scale(), w = p.offsetWidth * z, h = p.offsetHeight * z;
  const cx = Math.max(0, Math.min(innerWidth - Math.min(w, innerWidth), x)), cy = Math.max(0, Math.min(innerHeight - Math.min(h, 40), y));
  // com zoom no elemento, left/top são lidos na escala dele
  Object.assign(p.style, { left: `${cx / z}px`, top: `${cy / z}px`, right: 'auto', bottom: 'auto', transform: 'none', margin: '0' });
  return { x: cx, y: cy };
}

function applySaved() {
  for (const { id } of PANELS) {
    const p = el(id), s = saved[id];
    if (!p) continue;
    if (s?.x != null && s.y != null) place(p, s.x, s.y);
    else for (const k of ['left', 'top', 'right', 'bottom', 'transform', 'margin']) p.style.removeProperty(k);
    p.classList.toggle('folded', !!s?.folded);
  }
}

/** Coluna da direita: carta náutica, evento e missões, um embaixo do outro, cada um com a altura que tiver.
    Painel que o jogador moveu sai da coluna, e os outros desviam dele. */
const MIN_MISSIONS = 64;
function stackRight() {
  const GAP = 6, z = scale(), narrow = innerWidth <= 1060;
  const box = (id: string) => {
    const p = el(id);
    if (!p || !p.offsetHeight) return null;
    const r = p.getBoundingClientRect();
    return { l: r.left / z, r: r.right / z, t: r.top / z, b: r.bottom / z, h: r.height / z, moved: !!p.style.top };
  };
  const moved = PANELS.map(({ id }) => box(id)).filter((o) => o?.moved).map((o) => o!);
  let next = 10;
  const chart = box('miniwrap');
  if (chart && !chart.moved) next = chart.b + GAP;
  /** Altura livre acima da barra do navio para um painel que comece em `y` (tela estreita: os dois se cruzam). */
  const dock = box('dock'), room = (p: { l: number; r: number }, y: number) => (dock && p.l < dock.r && p.r > dock.l && y < dock.b ? dock.t - GAP - y : Infinity);
  /** Sem espaço, o painel some para não cobrir os atalhos. Ele continua medido, e volta quando couber. */
  const fits = (id: string, ok: boolean) => { el(id)?.classList.toggle('no-room', !ok); return ok; };
  /** Põe o painel no primeiro lugar livre a partir de `next`. */
  const put = (id: string, prop: string) => {
    const p = box(id);
    let y = next;
    if (p && !p.moved) {
      for (let hit = true; hit;) {
        const o = moved.find((m) => m.l < p.r && m.r > p.l && m.t < y + p.h && m.b > y);
        if ((hit = !!o)) y = o!.b + GAP;
      }
      if (id === 'eventBar') { // com pouco espaço, as missões valem mais que o evento
        const ms = box('missionPanel'), after = y + p.h + GAP;
        if (fits(id, room(p, y) >= p.h && (!ms || ms.moved || room(ms, after) >= MIN_MISSIONS))) next = after;
      } else if (id === 'missionPanel') {
        const left = room(p, y);
        fits(id, left >= MIN_MISSIONS);
        document.documentElement.style.setProperty('--mp-max', left === Infinity ? 'none' : `${Math.max(MIN_MISSIONS, Math.floor(left))}px`);
      } else next = y + p.h + GAP;
    } else if (p) {
      fits(id, true);
      if (id === 'missionPanel') document.documentElement.style.setProperty('--mp-max', 'none');
    }
    document.documentElement.style.setProperty(prop, `${Math.round(y)}px`);
  };
  if (narrow) put('resBar', '--rb-top');
  put('tutor', '--tu-top');
  put('eventBar', '--ev-top');
  put('missionPanel', '--mp-top');
}

function applyLock() {
  document.body.classList.toggle('hud-free', !settings.ui.locked);
  for (const b of [el('lockBtn'), el('barLock')]) if (b) { b.textContent = settings.ui.locked ? '🔒' : '🔓'; b.classList.toggle('on', !settings.ui.locked); }
}
function applyScale() {
  const z = Math.min(HUD_SCALE.max, Math.max(HUD_SCALE.min, settings.ui.scale));
  document.documentElement.style.setProperty('--hud', String(z));
}

/** Botão de mudo da barra superior (e a tecla M). */
export function toggleMute() { settings.audio.mute = !settings.audio.mute; saveSettings(); applyVolumes(); }
export function toggleHudLock() { settings.ui.locked = !settings.ui.locked; saveSettings(); }
/** Volta todos os painéis ao lugar de fábrica. */
export function resetLayout() { saved = {}; persist(); applySaved(); stackRight(); }

export function initLayout() {
  for (const { id, name, fold } of PANELS) {
    const p = el(id);
    if (!p) continue;
    p.classList.add('movable');
    const grip = document.createElement('span');
    grip.className = 'grip'; grip.title = `Arrastar: ${name}`; grip.textContent = '⠿';
    p.appendChild(grip);
    grip.addEventListener('mousedown', (e) => {
      if (settings.ui.locked || e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      const r = p.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
      p.classList.add('dragging');
      const move = (ev: MouseEvent) => { place(p, ev.clientX - ox, ev.clientY - oy); };
      const up = (ev: MouseEvent) => {
        removeEventListener('mousemove', move); removeEventListener('mouseup', up);
        p.classList.remove('dragging');
        const at = place(p, ev.clientX - ox, ev.clientY - oy);
        saved[id] = { ...saved[id], ...at }; persist(); stackRight();
      };
      addEventListener('mousemove', move); addEventListener('mouseup', up);
    });
    if (fold) {
      const b = document.createElement('button');
      b.className = 'fold'; b.title = `Recolher ou abrir: ${name}`; b.textContent = '▾';
      p.appendChild(b);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const folded = !p.classList.contains('folded');
        p.classList.toggle('folded', folded);
        saved[id] = { ...saved[id], folded }; persist();
      });
    }
  }
  el('lockBtn')?.addEventListener('click', toggleHudLock);
  el('barLock')?.addEventListener('click', toggleHudLock);
  el('muteBtn')?.addEventListener('click', toggleMute);
  const muteIcon = () => { const b = el('muteBtn'); if (b) { b.textContent = settings.audio.mute ? '🔇' : '🔊'; b.classList.toggle('on', settings.audio.mute); } };
  muteIcon(); onSettings(muteIcon);
  el('fullBtn')?.addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => {});
  });
  applyScale(); applyLock(); applySaved(); stackRight();
  onSettings(() => { applyScale(); applyLock(); applySaved(); stackRight(); });
  // na tela de entrada os painéis estão escondidos e sem medida: quando aparecem (ou crescem), voltam para dentro da tela
  const sizes = new ResizeObserver(() => { if (!document.querySelector('.ui.dragging')) applySaved(); stackRight(); });
  for (const { id } of PANELS) { const p = el(id); if (p) sizes.observe(p); }
  // ao redimensionar, os painéis movidos continuam dentro da tela
  addEventListener('resize', () => { applySaved(); stackRight(); });
}
