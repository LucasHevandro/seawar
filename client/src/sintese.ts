// Efeitos sonoros feitos por código: ruído filtrado, tons e batidas, somados na hora. Nenhum arquivo.
// Aqui só se monta o som; volume, lado, distância e limite de vozes ficam em audio.ts.
// A página client/tools/sons.html toca cada um para conferência.

/** Materiais prontos que todos os sons usam (gerados uma vez por contexto de áudio). */
export interface Kit { ac: BaseAudioContext; white: AudioBuffer; brown: AudioBuffer; strings: Map<number, AudioBuffer> }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function makeKit(ac: BaseAudioContext): Kit {
  const white = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  // ruído grave (marrom), com o fim emendado no começo para repetir sem estalo
  const n = ac.sampleRate * 7, seam = ac.sampleRate, brown = ac.createBuffer(1, n - seam, ac.sampleRate), b = brown.getChannelData(0), raw = new Float32Array(n);
  let v = 0, top = 0;
  for (let i = 0; i < n; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; raw[i] = v; top = Math.max(top, Math.abs(v)); }
  for (let i = 0; i < b.length; i++) { const k = Math.min(1, i / seam); b[i] = (raw[i]! * Math.sqrt(k) + (k < 1 ? raw[i + b.length]! * Math.sqrt(1 - k) : 0)) / top; }
  return { ac, white, brown, strings: new Map() };
}

/** Eco de mar aberto: ruído que some em pouco mais de um segundo. */
export function makeEcho(ac: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ac.sampleRate * 1.6), buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let low = 0;
    for (let i = 0; i < len; i++) { const k = i / len; low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * k); d[i] = low * Math.pow(1 - k, 3.2); }
  }
  return buf;
}

interface Burst { at?: number; dur: number; peak: number; f: number; to?: number; type?: BiquadFilterType; q?: number; attack?: number; brown?: boolean }
interface Tone { at?: number; dur: number; peak: number; f: number; to?: number; type?: OscillatorType; attack?: number; vib?: [number, number]; cut?: number }

/** Mão que desenha um som: tudo começa em `t` e sai em `out`. */
export class Pen {
  constructor(readonly kit: Kit, readonly out: AudioNode, readonly t: number) {}
  private env(peak: number, at: number, attack: number, dur: number) {
    const g = this.kit.ac.createGain(), t = this.t + at;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(1e-5, peak * 0.001), t + attack + dur);
    g.connect(this.out);
    return g;
  }
  /** Ruído filtrado (estalo, sopro, água, estrondo). */
  burst({ at = 0, dur, peak, f, to, type = 'lowpass', q = 0.8, attack = 0.003, brown }: Burst) {
    const { ac } = this.kit, t = this.t + at, end = t + attack + dur, src = ac.createBufferSource(), fl = ac.createBiquadFilter();
    src.buffer = brown ? this.kit.brown : this.kit.white; src.loop = true;
    fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, end);
    src.connect(fl).connect(this.env(peak, at, attack, dur));
    src.start(t, rnd(0, 2)); src.stop(end + 0.02);
  }
  tone({ at = 0, dur, peak, f, to, type = 'sine', attack = 0.004, vib, cut }: Tone) {
    const { ac } = this.kit, t = this.t + at, end = t + attack + dur, o = ac.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, end);
    if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg).connect(o.detune); l.start(t); l.stop(end + 0.02); }
    const g = this.env(peak, at, attack, dur);
    if (cut) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut; o.connect(fl).connect(g); } else o.connect(g);
    o.start(t); o.stop(end + 0.02);
  }
  /** Metal batido: parciais desafinados entre si, que somem em tempos diferentes. */
  metal(at: number, f: number, dur: number, peak: number) {
    [1, 2.76, 5.4, 8.93].forEach((k, i) => { if (f * k < 12000) this.tone({ at, f: f * k * rnd(0.99, 1.01), dur: dur / (1 + i * 0.8), peak: peak / (1 + i * 1.3), attack: 0.001 }); });
  }
  /** Sino de bordo. */
  bell(at: number, f: number, dur: number, peak: number) {
    ([[0.5, 0.35, 1], [1, 1, 0.8], [1.19, 0.45, 0.6], [1.5, 0.3, 0.55], [2, 0.5, 0.4], [2.74, 0.25, 0.25], [3.76, 0.15, 0.15]] as const)
      .forEach(([k, a, d]) => this.tone({ at, f: f * k, dur: dur * d, peak: peak * a, attack: 0.002 }));
  }
  /** Corda dedilhada (algoritmo de Karplus e Strong), guardada por nota. */
  string(at: number, f: number, peak: number, dur = 1.8) {
    const { ac, strings } = this.kit, key = Math.round(f * 10);
    let buf = strings.get(key);
    if (!buf) {
      const n = Math.floor(ac.sampleRate * 2), p = Math.max(2, Math.round(ac.sampleRate / f)); buf = ac.createBuffer(1, n, ac.sampleRate);
      const d = buf.getChannelData(0); let low = 0;
      for (let i = 0; i < p; i++) { low += (Math.random() * 2 - 1 - low) * 0.45; d[i] = low; }
      const keep = Math.pow(0.001, 1 / (1.7 * f)); // some em ~1,7 s em qualquer altura
      for (let i = p; i < n; i++) d[i] = keep * 0.5 * (d[i - p]! + d[Math.max(0, i - p - 1)]!);
      let mean = 0; for (let i = 0; i < p; i++) mean += d[i]! / p; // sem o desnível, que viraria um baque
      for (let i = 0; i < n; i++) d[i]! -= mean * Math.pow(keep, i / p);
      let top = 0; for (const x of d) top = Math.max(top, Math.abs(x));
      for (let i = 0; i < n; i++) d[i]! /= top || 1;
      strings.set(key, buf);
    }
    const src = ac.createBufferSource(); src.buffer = buf;
    src.connect(this.env(peak, at, 0.002, dur)); src.start(this.t + at); src.stop(this.t + at + dur + 0.05);
  }
  /** Garganta de bicho: serra grave que treme, passando por duas cavidades, com ar por cima. */
  growl(at: number, f: number, to: number, dur: number, peak: number) {
    const { ac } = this.kit, t = this.t + at, end = t + dur * 1.25, o = ac.createOscillator(), sub = ac.createOscillator(), am = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.type = 'sawtooth'; sub.type = 'square';
    for (const [osc, k] of [[o, 1], [sub, 0.502]] as const) { osc.frequency.setValueAtTime(f * k * 0.8, t); osc.frequency.linearRampToValueAtTime(f * k * 1.15, t + dur * 0.25); osc.frequency.exponentialRampToValueAtTime(to * k, end); }
    lfo.frequency.value = rnd(22, 31); lg.gain.value = 0.35; am.gain.value = 0.65; lfo.connect(lg).connect(am.gain); // ronco
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + dur * 0.18); g.gain.setValueAtTime(peak, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(peak * 0.001, end);
    for (const [k, q, a] of [[5.2, 5, 1.5], [10.5, 7, 0.9], [2, 1, 0.7]] as const) {
      const fl = ac.createBiquadFilter(), fg = ac.createGain(); fl.type = 'bandpass'; fl.Q.value = q; fg.gain.value = a;
      fl.frequency.setValueAtTime(f * k * 0.8, t); fl.frequency.linearRampToValueAtTime(f * k * 1.3, t + dur * 0.35); fl.frequency.exponentialRampToValueAtTime(f * k * 0.6, end);
      o.connect(fl); sub.connect(fl); fl.connect(fg).connect(am);
    }
    am.connect(g).connect(this.out);
    for (const x of [o, sub, lfo]) { x.start(t); x.stop(end + 0.02); }
    this.burst({ at: at + dur * 0.1, dur: dur * 0.9, peak: peak * 0.35, f: f * 12, to: f * 5, type: 'bandpass', q: 1.2, attack: dur * 0.15 });
  }
}

export interface Voice {
  /** porte do navio, da torre ou do bicho (0,5 pequeno, 1 médio, 2 enorme) */
  size?: number;
  /** munição do tiro ou do impacto */
  ammo?: string;
  /** altura própria de cada bicho (1 = normal) */
  pitch?: number;
}
/** Tempero de cada munição por cima do tiro e do impacto. As que faltam (ferro) são só pólvora e madeira. */
export const AMMO_SOUND: Record<string, (p: Pen, at: number, v: number) => void> = {
  corrente: (p, at, v) => { for (let i = 0; i < 5; i++) p.metal(at + i * rnd(0.03, 0.055), rnd(900, 1700), 0.14, 0.1 * v); },
  brasa: (p, at, v) => { p.burst({ at, dur: 0.55, peak: 0.4 * v, f: 700, to: 2600, type: 'bandpass', q: 0.7, attack: 0.09 }); for (let i = 0; i < 6; i++) p.burst({ at: at + rnd(0.1, 0.5), dur: 0.02, peak: 0.25 * v, f: rnd(2000, 5000), type: 'highpass' }); },
  peconha: (p, at, v) => { for (let i = 0; i < 6; i++) p.tone({ at: at + i * 0.05 + rnd(0, 0.03), f: rnd(180, 340), to: rnd(480, 800), dur: 0.07, peak: 0.16 * v }); p.burst({ at, dur: 0.5, peak: 0.12 * v, f: 5200, type: 'highpass', attack: 0.05 }); },
  sangria: (p, at, v) => { p.tone({ at, f: 1900, to: 700, dur: 0.22, peak: 0.1 * v, type: 'triangle' }); p.burst({ at, dur: 0.16, peak: 0.35 * v, f: 3200, to: 1100, type: 'bandpass', q: 2 }); },
  presa: (p, at, v) => { for (const k of [0, 0.045, 0.1]) p.burst({ at: at + k, dur: 0.05, peak: 0.8 * v, f: rnd(1300, 2100), type: 'bandpass', q: 1.6 }); },
  geada: (p, at, v) => { for (let i = 0; i < 6; i++) p.tone({ at: at + i * 0.035, f: rnd(2300, 5200), dur: rnd(0.15, 0.45), peak: 0.055 * v, attack: 0.001 }); p.burst({ at, dur: 0.35, peak: 0.16 * v, f: 6500, type: 'highpass' }); },
  cinza: (p, at, v) => { p.burst({ at, dur: 0.75, peak: 0.24 * v, f: 3800, to: 900, type: 'bandpass', q: 0.6, attack: 0.05 }); p.tone({ at, f: 70, to: 42, dur: 0.5, peak: 0.25 * v }); },
  centelha: (p, at, v) => { for (let i = 0; i < 9; i++) p.burst({ at: at + rnd(0, 0.28), dur: rnd(0.008, 0.03), peak: rnd(0.2, 0.45) * v, f: rnd(2500, 7000), type: 'highpass' }); p.tone({ at, f: 118, dur: 0.28, peak: 0.09 * v, type: 'sawtooth', cut: 2400, vib: [47, 300] }); },
  lastro: (p, at, v) => { p.tone({ at, f: 74, to: 30, dur: 0.55, peak: 0.5 * v }); p.metal(at + 0.01, 320, 0.3, 0.1 * v); },
};

/** Um canhão: estalo da pólvora, corpo do tiro, pancada grave e o ronco que sobra no ar. */
function gun(p: Pen, at: number, size: number, v: number) {
  const k = rnd(0.9, 1.1) / Math.pow(size, 0.35);
  p.burst({ at, dur: 0.045, peak: 0.5 * v, f: 2600 * k, type: 'highpass', attack: 0.001 });
  p.burst({ at, dur: 0.3 + 0.12 * size, peak: 0.95 * v, f: 2400 * k, to: 170 * k, q: 0.9 });
  p.tone({ at, f: 135 * k, to: 38 * k, dur: 0.26 + 0.1 * size, peak: 0.85 * v, attack: 0.002 });
  p.burst({ at: at + 0.05, dur: 0.6 + 0.35 * size, peak: 0.55 * v, f: 420 * k, to: 90, brown: true, attack: 0.04 });
}
/** Madeira quebrando. */
function wood(p: Pen, at: number, v: number) {
  const k = rnd(0.85, 1.15);
  p.burst({ at, dur: 0.05, peak: 0.55 * v, f: 1700 * k, type: 'bandpass', q: 2.2, attack: 0.001 });
  for (let i = 0; i < 4; i++) p.burst({ at: at + rnd(0.02, 0.16), dur: rnd(0.02, 0.06), peak: rnd(0.2, 0.5) * v, f: rnd(700, 2600), type: 'bandpass', q: 5, attack: 0.001 });
  p.tone({ at, f: 190 * k, to: 70, dur: 0.13, peak: 0.55 * v, type: 'triangle', attack: 0.001 });
}
/** Água caindo de volta. */
function water(p: Pen, at: number, v: number) {
  p.burst({ at, dur: 0.42, peak: 0.42 * v, f: 700, to: 2100, type: 'bandpass', q: 0.6, attack: 0.03 });
  p.burst({ at: at + 0.16, dur: 0.6, peak: 0.2 * v, f: 3600, to: 1500, type: 'bandpass', q: 0.5, attack: 0.12 });
  for (let i = 0; i < 4; i++) p.tone({ at: at + rnd(0.15, 0.6), f: rnd(500, 900), to: rnd(1000, 1700), dur: 0.05, peak: 0.05 * v });
}
/** Trompa de guerra: notas longas de metal soprado. */
function horn(p: Pen, notes: [number, number, number][], v: number) {
  for (const [at, f, dur] of notes) for (const [k, a] of [[1, 1], [1.004, 0.7], [0.5, 0.6]] as const) p.tone({ at, f: f * k, dur, peak: 0.17 * a * v, type: 'sawtooth', attack: 0.09, cut: 900, vib: [5, 9] });
}
/** Martelada de reparo. */
function hammer(p: Pen, at: number, v: number) {
  p.burst({ at, dur: 0.035, peak: 0.5 * v, f: rnd(1000, 1300), type: 'bandpass', q: 6, attack: 0.001 });
  p.tone({ at, f: rnd(290, 340), to: 180, dur: 0.07, peak: 0.4 * v, type: 'triangle', attack: 0.001 });
}
const glitter = (p: Pen, base: number, v: number, n = 5) => { for (let i = 0; i < n; i++) p.tone({ at: i * 0.06, f: base * [1, 1.25, 1.5, 2, 2.5, 3][i % 6]!, dur: 0.55, peak: 0.1 * v, type: 'sine' }); };

/** Cada som do jogo. */
export const SOUNDS = {
  // ---- combate ----
  /** canhão de capitão ou pirata: navio maior, salva mais longa e mais grave */
  canhao: (p, o) => {
    const size = o.size ?? 1, n = Math.max(1, Math.min(4, Math.round(size * 2)));
    for (let i = 0; i < n; i++) gun(p, i ? i * rnd(0.045, 0.085) : 0, size, i ? 0.55 : 1);
    AMMO_SOUND[o.ammo ?? '']?.(p, 0.02, 1);
  },
  /** torre de ilha: canhão pesado, com a pedra respondendo */
  torre: (p, o) => { gun(p, 0, 1.6, 1.05); p.burst({ at: 0.16, dur: 0.7, peak: 0.35, f: 600, to: 120, brown: true, attack: 0.05 }); AMMO_SOUND[o.ammo ?? '']?.(p, 0.02, 0.8); },
  /** criatura atacando: rosnado curto e o jato d'água */
  bicho: (p, o) => { const s = o.size ?? 1, k = (o.pitch ?? 1) / Math.pow(s, 0.4); p.growl(0, 92 * k, 60 * k, 0.4, 0.5); p.burst({ at: 0.05, dur: 0.3, peak: 0.4, f: 1500, to: 600, type: 'bandpass', q: 0.8, attack: 0.03 }); },
  acerto: (p, o) => { const s = o.size ?? 1; wood(p, 0, 0.8 * s); p.burst({ dur: 0.22, peak: 0.5 * s, f: 900, to: 160 }); AMMO_SOUND[o.ammo ?? '']?.(p, 0.01, 0.6); },
  critico: (p, o) => { wood(p, 0, 1.1); wood(p, 0.06, 0.8); p.tone({ f: 110, to: 36, dur: 0.4, peak: 0.8, attack: 0.002 }); p.burst({ dur: 0.45, peak: 0.7, f: 1500, to: 130 }); AMMO_SOUND[o.ammo ?? '']?.(p, 0.01, 0.7); },
  /** a Couraça segurou: pancada em metal */
  couraca: (p) => { const f = rnd(230, 290); p.metal(0, f, 0.55, 0.3); p.burst({ dur: 0.05, peak: 0.35, f: 2400, type: 'bandpass', q: 1.5, attack: 0.001 }); p.tone({ f: 150, to: 80, dur: 0.12, peak: 0.35 }); },
  /** tiro perdido na água */
  agua: (p) => water(p, 0, 1),
  arpao: (p) => { p.tone({ f: 330, to: 120, dur: 0.16, peak: 0.35, type: 'triangle' }); p.burst({ dur: 0.05, peak: 0.45, f: 1400, type: 'bandpass', q: 3 }); p.burst({ at: 0.04, dur: 0.5, peak: 0.28, f: 1500, to: 3400, type: 'bandpass', q: 2, attack: 0.08 }); for (let i = 0; i < 7; i++) p.burst({ at: 0.06 + i * 0.045, dur: 0.012, peak: 0.16, f: 2600, type: 'bandpass', q: 6 }); },
  arpaoAcerto: (p) => { p.burst({ dur: 0.1, peak: 0.7, f: 750, to: 240 }); p.tone({ f: 210, to: 75, dur: 0.14, peak: 0.5, type: 'triangle' }); water(p, 0.03, 0.45); },
  foguete: (p) => { p.burst({ dur: 0.9, peak: 0.45, f: 900, to: 4200, type: 'bandpass', q: 1.1, attack: 0.05 }); p.tone({ at: 0.05, f: 500, to: 1700, dur: 0.8, peak: 0.1, type: 'sawtooth', cut: 2600 }); p.burst({ dur: 0.12, peak: 0.6, f: 700 }); },
  explosao: (p) => { p.burst({ dur: 0.06, peak: 0.6, f: 2200, type: 'highpass', attack: 0.001 }); p.burst({ dur: 1, peak: 1, f: 1900, to: 90 }); p.tone({ f: 95, to: 26, dur: 0.8, peak: 0.95, attack: 0.002 }); p.burst({ at: 0.1, dur: 1.5, peak: 0.8, f: 380, to: 70, brown: true, attack: 0.08 }); water(p, 0.45, 0.7); },
  // ---- navio ----
  naufragio: (p) => {
    p.burst({ dur: 0.8, peak: 0.7, f: 1200, to: 100 }); p.tone({ f: 80, to: 30, dur: 0.6, peak: 0.6 });
    for (let i = 0; i < 3; i++) { wood(p, 0.15 + i * 0.28, 0.7 - i * 0.15); p.tone({ at: 0.3 + i * 0.4, f: rnd(170, 230), to: rnd(90, 130), dur: 0.5, peak: 0.1, type: 'sawtooth', cut: 800, vib: [11, 120] }); } // casco gemendo
    p.burst({ at: 0.5, dur: 1.7, peak: 0.45, f: 500, to: 1300, type: 'bandpass', q: 0.5, attack: 0.5 });
    for (let i = 0; i < 9; i++) p.tone({ at: 0.9 + i * 0.13 + rnd(0, 0.06), f: rnd(220, 420), to: rnd(520, 900), dur: 0.09, peak: 0.12 });
  },
  bichoMorto: (p, o) => { const s = o.size ?? 1, k = (o.pitch ?? 1) / Math.pow(s, 0.4); p.growl(0, 105 * k, 34 * k, 1.1, 0.75); water(p, 0.6, 1); for (let i = 0; i < 6; i++) p.tone({ at: 1.1 + i * 0.12, f: rnd(200, 360), to: rnd(450, 750), dur: 0.09, peak: 0.1 }); },
  torreCaiu: (p) => { p.burst({ dur: 1.1, peak: 0.95, f: 1500, to: 80 }); p.tone({ f: 85, to: 24, dur: 0.9, peak: 0.9 }); for (let i = 0; i < 14; i++) p.burst({ at: 0.1 + i * 0.09 + rnd(0, 0.07), dur: rnd(0.04, 0.12), peak: rnd(0.2, 0.55) * (1 - i / 18), f: rnd(250, 900), type: 'bandpass', q: 2.5 }); p.burst({ at: 0.2, dur: 1.8, peak: 0.7, f: 300, to: 70, brown: true, attack: 0.2 }); },
  chefe: (p, o) => { const k = o.pitch ?? 1; p.growl(0, 74 * k, 30 * k, 2.1, 0.95); p.growl(0.12, 49 * k, 24 * k, 2.2, 0.6); p.burst({ dur: 2.2, peak: 0.5, f: 200, to: 60, brown: true, attack: 0.3 }); },
  abordagem: (p) => { for (const at of [0, 0.13, 0.3]) { p.metal(at, rnd(480, 760), 0.3, 0.22); wood(p, at + 0.02, 0.45); } p.burst({ at: 0.05, dur: 0.6, peak: 0.22, f: 1200, to: 2800, type: 'bandpass', q: 2, attack: 0.1 }); for (let i = 0; i < 4; i++) p.metal(0.6 + i * 0.16 + rnd(0, 0.06), rnd(1500, 2300), 0.18, 0.14); },
  martelo: (p) => { hammer(p, 0, 0.8); hammer(p, rnd(0.24, 0.3), 0.6); },
  remendo: (p) => { hammer(p, 0, 0.8); hammer(p, 0.17, 0.8); hammer(p, 0.34, 1); p.tone({ at: 0.42, f: 520, dur: 0.4, peak: 0.12, type: 'triangle' }); p.tone({ at: 0.5, f: 780, dur: 0.5, peak: 0.1, type: 'triangle' }); },
  escudo: (p) => { p.tone({ f: 140, to: 420, dur: 0.6, peak: 0.25, type: 'sawtooth', cut: 1300, attack: 0.1 }); p.metal(0.1, 520, 0.9, 0.14); p.burst({ dur: 0.6, peak: 0.12, f: 1800, to: 5200, type: 'bandpass', q: 1.5, attack: 0.2 }); },
  amuleto: (p) => { glitter(p, 587, 1.1, 6); p.burst({ dur: 1, peak: 0.12, f: 900, to: 2600, type: 'bandpass', attack: 0.3 }); },
  fumaca: (p) => { p.tone({ f: 170, to: 60, dur: 0.18, peak: 0.55 }); p.burst({ dur: 1.4, peak: 0.42, f: 2600, to: 500, type: 'bandpass', q: 0.5, attack: 0.08 }); },
  gelo: (p) => { for (let i = 0; i < 12; i++) p.burst({ at: rnd(0, 0.35), dur: rnd(0.01, 0.05), peak: rnd(0.25, 0.6), f: rnd(1800, 5200), type: 'bandpass', q: 7, attack: 0.001 }); AMMO_SOUND.geada!(p, 0.1, 1.7); p.tone({ f: 240, to: 70, dur: 0.25, peak: 0.35, type: 'triangle' }); },
  queimando: (p) => { p.burst({ dur: 0.9, peak: 0.2, f: 700, to: 1100, type: 'bandpass', q: 0.6, attack: 0.25 }); for (let i = 0; i < 8; i++) p.burst({ at: rnd(0, 0.9), dur: rnd(0.008, 0.025), peak: rnd(0.12, 0.35), f: rnd(1500, 4500), type: 'bandpass', q: 3, attack: 0.001 }); },
  chegada: (p) => { glitter(p, 440, 0.9, 6); p.burst({ dur: 1.1, peak: 0.16, f: 700, to: 5200, type: 'bandpass', q: 0.8, attack: 0.35 }); water(p, 0.4, 0.4); },
  // ---- avisos ----
  sino: (p) => { p.bell(0, 740, 2.2, 0.26); p.bell(0.34, 740, 2.4, 0.22); },
  trompa: (p) => { horn(p, [[0, 147, 0.7], [0.55, 220, 1.7]], 1.15); p.tone({ f: 72, to: 48, dur: 0.6, peak: 0.45 }); },
  conquista: (p) => { horn(p, [[0, 196, 0.35], [0.24, 196, 0.35], [0.48, 262, 0.5], [0.85, 330, 0.45], [1.2, 392, 2]], 1.1); for (const at of [0, 0.48, 1.2]) p.tone({ at, f: 95, to: 45, dur: 0.45, peak: 0.55 }); p.bell(1.2, 784, 2.2, 0.12); },
  nivel: (p) => { [294, 370, 440, 587].forEach((f, i) => { p.string(i * 0.12, f, 0.5); p.tone({ at: i * 0.12, f, dur: 0.6, peak: 0.12, type: 'triangle' }); }); p.bell(0.48, 587, 1.8, 0.16); },
  bom: (p) => { p.string(0, 440, 0.4, 0.8); p.string(0.1, 659, 0.42, 1.2); },
  ruim: (p) => { p.tone({ f: 165, to: 120, dur: 0.28, peak: 0.32, type: 'triangle' }); p.burst({ dur: 0.06, peak: 0.35, f: 500, type: 'bandpass', q: 2 }); },
  moedas: (p) => { for (let i = 0; i < 5; i++) p.metal(i * rnd(0.05, 0.08), rnd(1900, 2900), 0.22, 0.13 - i * 0.015); },
  clique: (p) => { p.burst({ dur: 0.018, peak: 0.22, f: 1900, type: 'bandpass', q: 3, attack: 0.001 }); p.tone({ f: 420, to: 260, dur: 0.03, peak: 0.12, type: 'triangle', attack: 0.001 }); },
  caldeirao: (p) => { for (let i = 0; i < 16; i++) p.tone({ at: i * 0.075 + rnd(0, 0.05), f: rnd(130, 380), to: rnd(420, 900), dur: 0.1, peak: 0.17 }); p.burst({ dur: 1.3, peak: 0.22, f: 420, to: 800, attack: 0.2 }); glitter(p, 659, 0.5, 4); },
} satisfies Record<string, (p: Pen, o: Voice) => void>;
export type Sfx = keyof typeof SOUNDS;
export const SFX_KEYS = Object.keys(SOUNDS) as Sfx[];
/** Acerto de volume entre os sons, medido um a um: canhões e quedas na frente, avisos no meio, interface ao fundo. */
const LEVEL: Partial<Record<Sfx, number>> = {
  canhao: 0.7, torre: 0.75, bicho: 1.1, acerto: 2, critico: 0.75, couraca: 0.9, agua: 1.9, arpao: 1.8, arpaoAcerto: 1.4, foguete: 1.8, explosao: 0.55,
  naufragio: 0.85, torreCaiu: 0.65, chefe: 0.75, abordagem: 1.9, martelo: 1.7, remendo: 1.6, amuleto: 1.4, gelo: 1.6, queimando: 1.6, chegada: 1.5, sino: 0.8, trompa: 0.8, conquista: 0.75, moedas: 1.7, caldeirao: 1.4, clique: 1.6,
};
export function sound(k: Sfx, p: Pen, o: Voice = {}) {
  const g = p.kit.ac.createGain(); g.gain.value = LEVEL[k] ?? 1; g.connect(p.out);
  (SOUNDS[k] as (p: Pen, o: Voice) => void)(new Pen(p.kit, g, p.t), o);
}
