// Mesa de som do jogo: volumes, de que lado e a que distância cada som vem, limite de vozes,
// e a troca de ambiente e de música quando o navio muda de mar ou entra em combate.
// As gravações e o que se ouve em cada mar estão em sons.ts.
import type { MapKey } from '@seawar/shared';
import { settings } from './settings.ts';
import { type Mood, SeaAmbience, SeaMusic, type Sfx, sound, SoundBank, type Voice } from './sons.ts';
import { cam } from './state.ts';
export type { Sfx } from './sons.ts';

let ac: AudioContext | null = null, bank: SoundBank;
let master: GainNode, music: GainNode, amb: GainNode, sfx: GainNode, echo: GainNode;
let sea: MapKey = 'principal', mood: Mood = 0, speed = 0, calmAt = 0, fightAt = 0;
let ambience: SeaAmbience | null = null, tune: SeaMusic | null = null;

/** O navegador só deixa tocar som depois de um gesto do jogador: liga no primeiro clique ou tecla. */
export function initAudio() {
  const unlock = () => { if (!ac) setup(); if (ac?.state === 'suspended') void ac.resume(); };
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });
  addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) play('clique'); }, { capture: true }); // botões da interface
}

/** Eco ao ar livre: chiado que vai sumindo e perdendo o brilho. */
function makeEcho(ac: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ac.sampleRate * 1.6), buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let low = 0;
    for (let i = 0; i < len; i++) { const k = i / len; low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * k); d[i] = low * Math.pow(1 - k, 3.2); }
  }
  return buf;
}

function setup() {
  if (!window.AudioContext) return;
  ac = new AudioContext(); bank = new SoundBank(ac); bank.loadSfx();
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

/** Liga o que tem volume e desliga o que não tem. */
function tick() {
  if (!ac || ac.state !== 'running') return;
  const a = settings.audio, on = !a.mute && a.master > 0;
  if (on && a.amb > 0) (ambience ??= new SeaAmbience(bank, amb, sea)).tick(speed); else if (ambience) { ambience.stop(1); ambience = null; }
  if (on && a.music > 0) {
    if (!tune) { tune = new SeaMusic(bank, music, sea); tune.setMood(mood); }
    tune.tick();
  } else if (tune) { tune.stop(1); tune = null; }
}

/** O navio passou para outro mar: o ambiente e a música trocam aos poucos. */
export function setSea(k: MapKey) {
  if (k === sea) return;
  sea = k; ambience?.stop(); tune?.stop(); ambience = tune = null;
}
/** Situação do navio: velocidade (0 a 1) e perigo. Luta rápida não troca a música, e a calma demora a voltar;
    um chefão entra na hora. */
export function setScene(v: number, danger: Mood) {
  speed = v;
  const now = performance.now();
  if (!danger) fightAt = 0; else fightAt ||= now;
  if (danger >= mood) calmAt = now + 15_000; else if (now < calmAt) return;
  if (danger === 1 && mood === 0 && now - fightAt < 4000) return;
  if (danger !== mood) { mood = danger; tune?.setMood(mood); }
}

/** Distância em que ainda se ouve, e lado e volume de um ponto do mar. */
const FAR = 1500;
export function placeSound(dx: number, dy: number) {
  const d = Math.hypot(dx, dy) / FAR;
  return d >= 1 ? null : { vol: Math.max(0.06, (1 - d) ** 1.5), pan: Math.max(-0.85, Math.min(0.85, dx / 800)), cut: 700 + 17000 * (1 - d) ** 3, echo: 0.1 + 0.4 * d };
}
/** Vozes tocando agora e a última vez de cada som: numa batalha cheia, só as mais próximas entram. */
const MAX_VOICES = 22, GAP: Partial<Record<Sfx, number>> = { casco: 45, pedra: 60, critico: 60, couraca: 70, agua: 70, canhao: 35, torre: 60, bicho: 110, moedas: 150, bom: 200, ruim: 200, sino: 2500, trompa: 4000 };
const lastAt = new Map<Sfx, number>();
let voices = 0;

/** Toca um som. Com posição no mar, vem do lado certo, e longe fica mais baixo e abafado. */
export function play(k: Sfx, x?: number, y?: number, v: Voice = {}) {
  if (!ac || ac.state !== 'running' || settings.audio.mute || settings.audio.sfx <= 0) return;
  const at = x != null && y != null ? placeSound(x - cam.x, y - cam.y) : { vol: 1, pan: 0, cut: 0, echo: 0 }, now = performance.now();
  if (!at || now - (lastAt.get(k) ?? -1e9) < (GAP[k] ?? 30)) return;
  if (voices >= MAX_VOICES || (voices > MAX_VOICES * 0.6 && at.vol < 0.35)) return;
  const out = ac.createGain(), pan = ac.createStereoPanner(); out.gain.value = at.vol; pan.pan.value = at.pan;
  if (at.cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = at.cut; out.connect(f).connect(pan); } else out.connect(pan);
  pan.connect(sfx);
  if (at.echo) { const e = ac.createGain(); e.gain.value = at.echo; pan.connect(e).connect(echo); }
  const len = sound(bank, k, out, ac.currentTime + 0.005, v) * 1000;
  setTimeout(() => pan.disconnect(), len + 2500);
  if (!len) return; // a gravação ainda está chegando
  lastAt.set(k, now); voices++;
  setTimeout(() => { voices--; }, Math.min(900, len)); // o corpo do som; o que resta é só cauda
}
