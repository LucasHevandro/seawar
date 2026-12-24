// Mesa de som do jogo: volumes, de que lado e a que distância cada som vem, limite de vozes,
// e a troca de ambiente e de música quando o navio muda de mar ou entra em combate.
// Os sons em si são montados em sintese.ts (efeitos) e mares-som.ts (ambiente e temas).
import type { MapKey } from '@seawar/shared';
import { type Mood, SeaAmbience, SeaMusic } from './mares-som.ts';
import { settings } from './settings.ts';
import { type Kit, makeEcho, makeKit, Pen, type Sfx, sound, type Voice } from './sintese.ts';
import { cam } from './state.ts';
export type { Sfx } from './sintese.ts';

let ac: AudioContext | null = null, kit: Kit;
let master: GainNode, music: GainNode, amb: GainNode, sfx: GainNode, echo: GainNode;
let sea: MapKey = 'principal', mood: Mood = 0, speed = 0, calmAt = 0;
let ambience: SeaAmbience | null = null, tune: SeaMusic | null = null;

/** O navegador só deixa tocar som depois de um gesto do jogador: liga no primeiro clique ou tecla. */
export function initAudio() {
  const unlock = () => { if (!ac) setup(); if (ac?.state === 'suspended') void ac.resume(); };
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });
  addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) play('clique'); }, { capture: true }); // botões da interface
}

function setup() {
  if (!window.AudioContext) return;
  ac = new AudioContext(); kit = makeKit(ac);
  const bus = (to: AudioNode) => { const g = ac!.createGain(); g.connect(to); return g; };
  // muitas salvas juntas não estouram: o compressor segura o pico
  const limit = ac.createDynamicsCompressor(); limit.threshold.value = -14; limit.knee.value = 10; limit.ratio.value = 6; limit.attack.value = 0.003; limit.release.value = 0.2; limit.connect(ac.destination);
  master = bus(limit); music = bus(master); amb = bus(master); sfx = bus(master);
  const conv = ac.createConvolver(); conv.buffer = makeEcho(ac); echo = ac.createGain(); echo.connect(conv).connect(sfx);
  master.gain.value = music.gain.value = amb.gain.value = sfx.gain.value = 0;
  applyVolumes();
  setInterval(tick, 200);
}

/** Volumes das opções (chame depois de mudar). */
export function applyVolumes() {
  if (!ac) return;
  const a = settings.audio, t = ac.currentTime;
  master.gain.setTargetAtTime(a.mute ? 0 : a.master, t, 0.05);
  music.gain.setTargetAtTime(a.music, t, 0.2); amb.gain.setTargetAtTime(a.amb, t, 0.2); sfx.gain.setTargetAtTime(a.sfx, t, 0.05);
}

/** Liga o que tem volume, desliga o que não tem, e escreve as próximas notas. */
function tick() {
  if (!ac || ac.state !== 'running') return;
  const a = settings.audio, on = !a.mute && a.master > 0;
  if (on && a.amb > 0) (ambience ??= new SeaAmbience(kit, amb, sea)).tick(speed); else if (ambience) { ambience.stop(1); ambience = null; }
  if (on && a.music > 0) {
    if (!tune) { tune = new SeaMusic(kit, music, sea); tune.setMood(mood); }
    tune.tick(document.hidden ? 1.6 : 0.5, mood); // aba escondida: o navegador só acorda uma vez por segundo
  } else if (tune) { tune.stop(1); tune = null; }
}

/** O navio passou para outro mar: o ambiente e a música trocam aos poucos. */
export function setSea(k: MapKey) {
  if (k === sea) return;
  sea = k; ambience?.stop(); tune?.stop(); ambience = tune = null;
}
/** Situação do navio: velocidade (0 a 1) e perigo. A calma só volta uns segundos depois da luta. */
export function setScene(v: number, danger: Mood) {
  speed = v;
  const now = performance.now();
  if (danger >= mood) calmAt = now + 6000; else if (now < calmAt) return;
  if (danger !== mood) { mood = danger; tune?.setMood(mood); }
}

/** Distância em que ainda se ouve, e lado e volume de um ponto do mar. */
const FAR = 1500;
export function placeSound(dx: number, dy: number) {
  const d = Math.hypot(dx, dy) / FAR;
  return d >= 1 ? null : { vol: Math.max(0.06, (1 - d) ** 1.5), pan: Math.max(-0.85, Math.min(0.85, dx / 800)), cut: 700 + 17000 * (1 - d) ** 3, echo: 0.1 + 0.4 * d };
}
/** Vozes tocando agora e a última vez de cada som: numa batalha cheia, só as mais próximas entram. */
const MAX_VOICES = 22, GAP: Partial<Record<Sfx, number>> = { acerto: 45, critico: 60, couraca: 70, agua: 70, canhao: 35, torre: 60, bicho: 110, moedas: 150, bom: 200, ruim: 200, sino: 2500, trompa: 4000 };
const lastAt = new Map<Sfx, number>();
let voices = 0;

/** Toca um som. Com posição no mar, vem do lado certo, e longe fica mais baixo e abafado. */
export function play(k: Sfx, x?: number, y?: number, v: Voice = {}) {
  if (!ac || ac.state !== 'running' || settings.audio.mute || settings.audio.sfx <= 0) return;
  const at = x != null && y != null ? placeSound(x - cam.x, y - cam.y) : { vol: 1, pan: 0, cut: 0, echo: 0 }, now = performance.now();
  if (!at || now - (lastAt.get(k) ?? -1e9) < (GAP[k] ?? 30)) return;
  if (voices >= MAX_VOICES || (voices > MAX_VOICES * 0.6 && at.vol < 0.35)) return;
  lastAt.set(k, now); voices++;
  const out = ac.createGain(), pan = ac.createStereoPanner(); out.gain.value = at.vol; pan.pan.value = at.pan;
  if (at.cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = at.cut; out.connect(f).connect(pan); } else out.connect(pan);
  pan.connect(sfx);
  if (at.echo) { const e = ac.createGain(); e.gain.value = at.echo; pan.connect(e).connect(echo); }
  sound(k, new Pen(kit, out, ac.currentTime + 0.005), v);
  setTimeout(() => { voices--; }, 700); // o corpo do som; o que resta é só cauda
  setTimeout(() => pan.disconnect(), 4500);
}
