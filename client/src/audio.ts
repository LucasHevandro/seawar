// Áudio sintetizado com WebAudio: nenhum arquivo de som, tudo gerado na hora.
// Efeitos (canhão, impacto, explosão, afundamento, chegada, interface) e um fundo de mar
// com uma música calma e generativa. Volumes nas opções (geral, música, efeitos, mudo).
import { settings } from './settings.ts';
import { cam } from './state.ts';

export type Sfx = 'cannon' | 'cannonNpc' | 'hit' | 'boom' | 'sink' | 'tele' | 'click' | 'good' | 'bad' | 'coin' | 'bubble' | 'level';

let ac: AudioContext | null = null;
let master: GainNode, music: GainNode, sfx: GainNode, noise: AudioBuffer;
let started = false;

/** O navegador só deixa tocar som depois de um gesto do jogador: liga no primeiro clique ou tecla. */
export function initAudio() {
  const unlock = () => {
    if (!ac) setup();
    void ac?.resume();
    if (ac && !started) { started = true; startAmbient(); }
  };
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });
  // cliques em botões da interface
  addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) play('click'); }, { capture: true });
}

function setup() {
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return;
  ac = new C();
  master = ac.createGain(); master.connect(ac.destination);
  music = ac.createGain(); music.connect(master);
  sfx = ac.createGain(); sfx.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
}

/** Volumes das opções (chame depois de mudar). */
export function applyVolumes() {
  if (!ac) return;
  const a = settings.audio, t = ac.currentTime;
  master.gain.setTargetAtTime(a.mute ? 0 : a.master, t, 0.05);
  music.gain.setTargetAtTime(a.music * 0.5, t, 0.2);
  sfx.gain.setTargetAtTime(a.sfx, t, 0.05);
}

// ---------- peças de síntese ----------
function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
function burst(out: AudioNode, t: number, dur: number, freq: number, peak: number, type: BiquadFilterType = 'lowpass', q = 0.8) {
  const src = ac!.createBufferSource(); src.buffer = noise;
  const f = ac!.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac!.createGain(); env(g, t, peak, 0.005, dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
  return f;
}
function tone(out: AudioNode, t: number, freq: number, dur: number, peak: number, type: OscillatorType = 'sine', slide?: number) {
  const o = ac!.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  const g = ac!.createGain(); env(g, t, peak, 0.01, dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}

/** Toca um efeito. Com posição no mar, o volume cai com a distância da câmera. */
export function play(k: Sfx, x?: number, y?: number) {
  if (!ac || ac.state !== 'running' || settings.audio.mute) return;
  let vol = 1;
  if (x != null && y != null) {
    const d = Math.hypot(x - cam.x, y - cam.y);
    if (d > 1400) return;
    vol = Math.max(0.08, 1 - d / 1400);
  }
  const t = ac.currentTime, out = ac.createGain();
  out.gain.value = vol; out.connect(sfx);
  switch (k) {
    case 'cannon': burst(out, t, 0.35, 900, 0.7); tone(out, t, 120, 0.25, 0.6, 'sine', 45); break;
    case 'cannonNpc': burst(out, t, 0.25, 1800, 0.35, 'bandpass', 1.2); tone(out, t, 300, 0.18, 0.2, 'triangle', 120); break;
    case 'hit': burst(out, t, 0.18, 2200, 0.45, 'bandpass', 1); tone(out, t, 220, 0.1, 0.25, 'square', 90); break;
    case 'boom': burst(out, t, 0.9, 500, 0.9); tone(out, t, 80, 0.7, 0.8, 'sine', 30); break;
    case 'sink': burst(out, t, 1.6, 400, 0.5); tone(out, t, 160, 1.4, 0.3, 'sine', 50); for (let i = 0; i < 6; i++) tone(out, t + 0.3 + i * 0.18, 500 + Math.random() * 500, 0.08, 0.12, 'sine', 900); break;
    case 'tele': for (let i = 0; i < 5; i++) tone(out, t + i * 0.07, 520 * 2 ** (i / 4), 0.6, 0.12, 'sine'); burst(out, t, 0.8, 5000, 0.12, 'highpass'); break;
    case 'click': tone(out, t, 1400, 0.04, 0.06, 'triangle'); break;
    case 'good': tone(out, t, 660, 0.25, 0.15, 'triangle'); tone(out, t + 0.1, 990, 0.35, 0.13, 'triangle'); break;
    case 'bad': tone(out, t, 260, 0.3, 0.15, 'sawtooth', 180); break;
    case 'coin': tone(out, t, 1320, 0.12, 0.12, 'square'); tone(out, t + 0.07, 1760, 0.2, 0.1, 'square'); break;
    case 'bubble': for (let i = 0; i < 10; i++) tone(out, t + i * 0.09 + Math.random() * 0.05, 300 + Math.random() * 400, 0.1, 0.14, 'sine', 700 + Math.random() * 500); break;
    case 'level': [523, 659, 784, 1046].forEach((f, i) => tone(out, t + i * 0.11, f, 0.5, 0.15, 'triangle')); break;
  }
  setTimeout(() => out.disconnect(), 2500);
}

// ---------- fundo: ondas e música generativa ----------
function startAmbient() {
  if (!ac) return;
  // ondas: ruído grave com um filtro que abre e fecha devagar
  const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
  const g = ac.createGain(); g.gain.value = 0.12;
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 300;
  lfo.connect(lg).connect(f.frequency);
  const lfo2 = ac.createOscillator(), lg2 = ac.createGain(); lfo2.frequency.value = 0.13; lg2.gain.value = 0.06;
  lfo2.connect(lg2).connect(g.gain);
  src.connect(f).connect(g).connect(music);
  src.start(); lfo.start(); lfo2.start();
  // música: notas de uma escala pentatônica, tocadas com calma, e um acorde que muda de tempos em tempos
  const scale = [196, 220, 262, 294, 330, 392, 440, 523];
  const chords = [[98, 147, 196], [87, 131, 175], [110, 165, 220], [73, 110, 147]];
  let step = 0;
  const tick = () => {
    if (!ac) return;
    const t = ac.currentTime + 0.05;
    if (step % 16 === 0) { // acorde de fundo
      const ch = chords[(step / 16) % chords.length]!;
      for (const fr of ch) {
        const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
        const pg = ac.createGain(); pg.gain.setValueAtTime(0.0001, t); pg.gain.exponentialRampToValueAtTime(0.05, t + 2); pg.gain.exponentialRampToValueAtTime(0.0001, t + 9);
        o.connect(pg).connect(music); o.start(t); o.stop(t + 9.2);
      }
    }
    if (Math.random() < 0.45) { // nota dedilhada
      const fr = scale[Math.floor(Math.random() * scale.length)]!;
      const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = fr;
      const pg = ac.createGain(); env(pg, t, 0.07, 0.01, 1.6);
      o.connect(pg).connect(music); o.start(t); o.stop(t + 1.7);
    }
    step++;
  };
  setInterval(tick, 560);
}
