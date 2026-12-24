// O que se ouve em cada mar: ondas, vento, bichos e tempo (ambiente) e o tema musical, tudo gerado na hora.
// As melodias são próprias do Seawar. A música tem três ânimos: calma, combate (tambor e baixo) e chefe.
import type { MapKey } from '@seawar/shared';
import { type Kit, Pen } from './sintese.ts';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ---------- ambiente ----------
/** Sons soltos que aparecem de vez em quando, cada um num lado. */
export const CALLS = {
  gaivota: (p) => { const n = 2 + Math.floor(Math.random() * 3), k = rnd(0.9, 1.1); for (let i = 0; i < n; i++) { const at = i * rnd(0.26, 0.34); p.tone({ at, f: 1150 * k, to: 1750 * k, dur: 0.07, peak: 0.05, type: 'triangle', attack: 0.02 }); p.tone({ at: at + 0.07, f: 1750 * k, to: 980 * k, dur: 0.24, peak: 0.1, type: 'triangle', attack: 0.015, vib: [28, 60] }); } },
  madeira: (p) => { const f = rnd(110, 170); p.tone({ f, to: f * rnd(0.75, 1.3), dur: rnd(0.4, 0.8), peak: 0.09, type: 'sawtooth', cut: 600, attack: 0.12, vib: [17, 140] }); p.burst({ at: 0.1, dur: 0.4, peak: 0.07, f: 700, type: 'bandpass', q: 5, attack: 0.1 }); },
  vela: (p) => { for (let i = 0; i < 3; i++) p.burst({ at: i * rnd(0.1, 0.16), dur: 0.14, peak: 0.75 - i * 0.18, f: 520, to: 200, attack: 0.02 }); },
  sinoNevoa: (p) => p.bell(0, 330, 4, 0.16),
  buzina: (p) => { for (const [k, a] of [[1, 1], [1.007, 0.8], [2, 0.3]] as const) p.tone({ f: 82 * k, dur: 2.8, peak: 0.13 * a, type: 'sawtooth', cut: 340, attack: 0.5 }); },
  trovao: (p) => { const near = Math.random() < 0.35; if (near) p.burst({ dur: 0.16, peak: 0.55, f: 2600, to: 400, attack: 0.002 }); for (let i = 0; i < 4; i++) p.burst({ at: (near ? 0.05 : 0.2) + i * rnd(0.25, 0.6), dur: rnd(1, 2.4), peak: rnd(0.4, 0.9), f: rnd(140, 380), to: 55, brown: true, attack: rnd(0.05, 0.3) }); },
  gelo: (p) => { const f = rnd(500, 900); p.tone({ f: f * 3, to: f, dur: 0.16, peak: 0.13, attack: 0.001 }); p.tone({ at: 0.05, f: f * 2.2, to: f * 0.6, dur: 0.5, peak: 0.07, attack: 0.001 }); for (let i = 0; i < 5; i++) p.burst({ at: rnd(0, 0.5), dur: rnd(0.01, 0.04), peak: rnd(0.08, 0.25), f: rnd(1400, 4200), type: 'bandpass', q: 6, attack: 0.001 }); },
  bolhas: (p) => { const n = 4 + Math.floor(Math.random() * 6); for (let i = 0; i < n; i++) p.tone({ at: i * rnd(0.07, 0.14), f: rnd(160, 420), to: rnd(450, 900), dur: 0.09, peak: 0.1 }); },
  sapo: (p) => { const f = rnd(95, 150), n = 2 + Math.floor(Math.random() * 2); for (let i = 0; i < n; i++) p.tone({ at: i * 0.32, f, to: f * 1.25, dur: 0.2, peak: 0.12, type: 'sawtooth', cut: 850, attack: 0.03, vib: [34, 900] }); },
  grilo: (p) => { const f = rnd(3300, 4300); for (let i = 0; i < 7; i++) p.tone({ at: i * 0.055, f, dur: 0.03, peak: 0.035, attack: 0.008 }); },
  lava: (p) => { p.burst({ dur: rnd(1, 1.8), peak: 0.5, f: 220, to: 60, brown: true, attack: 0.25 }); for (let i = 0; i < 9; i++) p.burst({ at: rnd(0.1, 1.2), dur: rnd(0.01, 0.04), peak: rnd(0.06, 0.22), f: rnd(700, 2600), type: 'bandpass', q: 3, attack: 0.001 }); },
  areia: (p) => p.burst({ dur: 2.6, peak: 0.13, f: 2400, to: 5200, type: 'bandpass', q: 0.8, attack: 1 }),
  baleia: (p) => { const f = rnd(130, 190); p.tone({ f, to: f * 1.9, dur: 1.5, peak: 0.13, attack: 0.5, vib: [4.5, 25] }); p.tone({ at: 1.7, f: f * 1.7, to: f * 0.7, dur: 1.9, peak: 0.12, attack: 0.4, vib: [4, 30] }); },
  sussurro: (p) => { for (let i = 0; i < 5; i++) p.burst({ at: i * rnd(0.16, 0.3), dur: rnd(0.12, 0.26), peak: rnd(0.12, 0.28), f: rnd(1300, 3400), type: 'bandpass', q: 3, attack: 0.05 }); },
  grave: (p) => { const f = rnd(48, 66); p.tone({ f, to: f * 0.8, dur: 4, peak: 0.24, attack: 1.4, vib: [0.7, 60] }); p.tone({ f: f * 1.51, to: f * 1.4, dur: 3.6, peak: 0.08, attack: 1.6 }); },
  tambores: (p) => { for (const at of [0, 0.5, 0.75, 1.5, 2, 2.25]) p.tone({ at, f: 88, to: 46, dur: 0.35, peak: 0.24 }); },
  corrente: (p) => { for (let i = 0; i < 6; i++) p.metal(i * rnd(0.06, 0.12), rnd(700, 1300), 0.2, 0.035); },
} satisfies Record<string, (p: Pen) => void>;
export type Call = keyof typeof CALLS;

interface Ambience { waves: number; tone: number; wind: number; whistle: number; rain?: number; calls: [Call, number, number][] }
/** ondas e o corte delas (Hz), vento e a altura do assobio (Hz), chuva e os sons soltos [qual, de, até segundos]. */
export const AMBIENCE: Record<MapKey, Ambience> = {
  principal: { waves: 0.5, tone: 620, wind: 0.05, whistle: 520, calls: [['gaivota', 9, 24], ['madeira', 10, 26], ['vela', 14, 34]] },
  brumas: { waves: 0.36, tone: 380, wind: 0.07, whistle: 330, calls: [['sinoNevoa', 18, 40], ['buzina', 38, 80], ['madeira', 9, 22]] },
  correntes: { waves: 0.68, tone: 820, wind: 0.09, whistle: 640, calls: [['gaivota', 14, 34], ['vela', 8, 20], ['madeira', 10, 24], ['baleia', 45, 95]] },
  tormenta: { waves: 0.72, tone: 700, wind: 0.2, whistle: 700, rain: 0.13, calls: [['trovao', 7, 20], ['vela', 7, 16], ['madeira', 7, 16]] },
  sargaco: { waves: 0.26, tone: 430, wind: 0.025, whistle: 420, calls: [['bolhas', 5, 13], ['sapo', 8, 20], ['grilo', 4, 11], ['madeira', 14, 30]] },
  degelo: { waves: 0.34, tone: 520, wind: 0.17, whistle: 900, calls: [['gelo', 6, 17], ['baleia', 32, 70], ['madeira', 12, 28]] },
  cinzas: { waves: 0.34, tone: 400, wind: 0.09, whistle: 260, calls: [['lava', 5, 14], ['grave', 24, 50], ['madeira', 14, 30]] },
  miragens: { waves: 0.36, tone: 700, wind: 0.15, whistle: 480, calls: [['areia', 7, 18], ['corrente', 20, 44], ['vela', 10, 24]] },
  eclipse: { waves: 0.36, tone: 340, wind: 0.13, whistle: 230, calls: [['sussurro', 8, 20], ['grave', 12, 28], ['sinoNevoa', 40, 80]] },
  motim: { waves: 0.5, tone: 520, wind: 0.1, whistle: 420, calls: [['tambores', 14, 32], ['corrente', 10, 24], ['madeira', 8, 18]] },
  coracao: { waves: 0.3, tone: 460, wind: 0.05, whistle: 610, calls: [['bolhas', 6, 16], ['baleia', 18, 40]] },
  naufragios: { waves: 0.34, tone: 360, wind: 0.13, whistle: 290, calls: [['madeira', 4, 11], ['corrente', 9, 22], ['sussurro', 14, 34]] },
  fenda: { waves: 0.32, tone: 380, wind: 0.09, whistle: 240, calls: [['lava', 3, 9], ['grave', 12, 28]] },
  abismo: { waves: 0.28, tone: 260, wind: 0.09, whistle: 180, calls: [['grave', 8, 18], ['baleia', 22, 46], ['sussurro', 12, 28], ['bolhas', 10, 22]] },
};

const loop = (kit: Kit, buf: AudioBuffer, rate: number) => { const s = kit.ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * buf.duration); return s; };

/** Liga o ambiente de um mar em `out`, crescendo aos poucos. `calls` devolve a saída (já de um lado) de cada som solto. */
export class SeaAmbience {
  private nodes: (AudioScheduledSourceNode)[] = [];
  private gain: GainNode; private wake: GainNode; private next = new Map<Call, number>(); private spec: Ambience;
  constructor(private kit: Kit, private out: AudioNode, sea: MapKey, fade = 3) {
    const { ac } = kit, a = this.spec = AMBIENCE[sea], t = ac.currentTime;
    this.gain = ac.createGain(); this.gain.gain.setValueAtTime(0, t); this.gain.gain.linearRampToValueAtTime(1, t + fade); this.gain.connect(out);
    const lfo = (freq: number, depth: number, to: AudioParam) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = freq; g.gain.value = depth; o.connect(g).connect(to); o.start(); this.nodes.push(o); };
    // ondas: duas camadas, uma de cada lado, que vêm e vão em tempos diferentes
    for (const [pan, rate, beat] of [[-0.55, 1, 0.083], [0.55, 0.87, 0.117]] as const) {
      const s = loop(kit, kit.brown, rate), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
      f.type = 'lowpass'; f.frequency.value = a.tone; g.gain.value = a.waves * 0.62; p.pan.value = pan;
      lfo(beat, a.tone * 0.45, f.frequency); lfo(beat, a.waves * 0.26, g.gain);
      s.connect(f).connect(g).connect(p).connect(this.gain); this.nodes.push(s);
      // espuma da crista
      const hs = loop(kit, kit.white, 0.8 * rate), hf = ac.createBiquadFilter(), hg = ac.createGain();
      hf.type = 'bandpass'; hf.frequency.value = a.tone * 3.4; hf.Q.value = 0.5; hg.gain.value = a.waves * 0.022; lfo(beat, a.waves * 0.02, hg.gain);
      hs.connect(hf).connect(hg).connect(p); this.nodes.push(hs);
    }
    // vento: sopro largo e um assobio que sobe e desce
    for (const [q, vol, k] of [[0.7, 1, 1], [9, 1.5, 1.7]] as const) {
      const s = loop(kit, kit.white, 0.9), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'bandpass'; f.Q.value = q; f.frequency.value = a.whistle * k; g.gain.value = a.wind * vol * 0.6;
      lfo(0.061 * k, a.whistle * 0.3 * k, f.frequency); lfo(0.047 * k, a.wind * vol * 0.4, g.gain); lfo(0.19, a.wind * vol * 0.12, g.gain);
      s.connect(f).connect(g).connect(this.gain); this.nodes.push(s);
    }
    if (a.rain) { const s = loop(kit, kit.white, 1), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.value = 2200; g.gain.value = a.rain * 0.5; lfo(0.07, a.rain * 0.15, g.gain); s.connect(f).connect(g).connect(this.gain); this.nodes.push(s); }
    // água cortada pela proa: só se ouve navegando
    const s = loop(kit, kit.white, 0.7), f = ac.createBiquadFilter(); this.wake = ac.createGain(); this.wake.gain.value = 0;
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.5; lfo(0.31, 220, f.frequency); s.connect(f).connect(this.wake).connect(this.gain); this.nodes.push(s);
    for (const [c, from, to] of a.calls) this.next.set(c, t + rnd(from * 0.3, to * 0.7));
  }
  /** Chame de tempos em tempos: marca os sons soltos e ajusta a água da proa (velocidade de 0 a 1). */
  tick(speed: number) {
    const { ac } = this.kit, t = ac.currentTime;
    this.wake.gain.setTargetAtTime(speed * 0.085, t, 0.6);
    for (const [c, from, to] of this.spec.calls) {
      if (t < this.next.get(c)!) continue;
      this.next.set(c, t + rnd(from, to));
      const pan = ac.createStereoPanner(), g = ac.createGain(); pan.pan.value = rnd(-0.8, 0.8); g.gain.value = rnd(0.45, 1);
      g.connect(pan).connect(this.gain); CALLS[c](new Pen(this.kit, g, t + 0.02));
      setTimeout(() => pan.disconnect(), 9000);
    }
  }
  stop(fade = 3) {
    const t = this.kit.ac.currentTime;
    this.gain.gain.cancelScheduledValues(t); this.gain.gain.setTargetAtTime(0, t, fade / 4);
    for (const n of this.nodes) n.stop(t + fade * 1.5);
    setTimeout(() => this.gain.disconnect(), fade * 1500 + 200);
  }
}

// ---------- música ----------
const MODES = { jonio: [0, 2, 4, 5, 7, 9, 11], dorico: [0, 2, 3, 5, 7, 9, 10], eolio: [0, 2, 3, 5, 7, 8, 10], frigio: [0, 1, 3, 5, 7, 8, 10], lidio: [0, 2, 4, 6, 7, 9, 11], mixolidio: [0, 2, 4, 5, 7, 9, 10], harmonico: [0, 2, 3, 5, 7, 8, 11], arabe: [0, 1, 4, 5, 7, 8, 10] } as const;
type Lead = 'corda' | 'flauta' | 'sino' | 'fole';
export interface Theme {
  /** nota de base (MIDI) */
  root: number; mode: keyof typeof MODES;
  /** passos por minuto; cada compasso tem 6 passos (6 por 8, balanço de mar) */
  bpm: number;
  /** grau do acorde de cada um dos 4 compassos, em cada frase */
  a: [number, number, number, number]; b: [number, number, number, number];
  /** 24 passos: grau da escala (0 a 9), a e b (um e dois abaixo da base), "." silêncio */
  tuneA: string; tuneB: string;
  lead: Lead;
}
export const THEMES: Record<MapKey, Theme> = {
  principal: { root: 62, mode: 'mixolidio', bpm: 190, a: [0, 6, 3, 0], b: [3, 0, 6, 0], tuneA: '0.24.4' + '3.1a..' + '3.35.4' + '2..0..', tuneB: '5.54.3' + '4.42.0' + '1.13.1' + '0.....', lead: 'corda' },
  brumas: { root: 57, mode: 'eolio', bpm: 138, a: [0, 5, 3, 4], b: [5, 6, 0, 0], tuneA: '4..2.0' + '5..4..' + '3..5.3' + '4.....', tuneB: '5..7.5' + '6..4..' + '2.10.a' + '0.....', lead: 'flauta' },
  correntes: { root: 64, mode: 'dorico', bpm: 214, a: [0, 3, 0, 6], b: [2, 3, 6, 0], tuneA: '012.4.' + '5.43.5' + '4.2.0.' + '1.3.1.', tuneB: '6.4.2.' + '5.3.5.' + '4.3.1.' + '0..0..', lead: 'fole' },
  tormenta: { root: 57, mode: 'harmonico', bpm: 208, a: [0, 0, 5, 4], b: [3, 0, 4, 0], tuneA: '0..4..' + '3.21.0' + '5..7..' + '6.4...', tuneB: '7.5.3.' + '4.2.0.' + '1.a.1.' + '0.....', lead: 'fole' },
  sargaco: { root: 55, mode: 'dorico', bpm: 150, a: [0, 0, 3, 0], b: [6, 3, 6, 0], tuneA: '0.2..4' + '..2.0.' + '3.5..3' + '..2...', tuneB: '1..3.1' + '5..3..' + '4.31.a' + '0.....', lead: 'corda' },
  degelo: { root: 67, mode: 'lidio', bpm: 126, a: [0, 1, 0, 4], b: [5, 1, 4, 0], tuneA: '4..7..' + '5..3..' + '4..2..' + '1.....', tuneB: '7..5..' + '8..5..' + '6..4..' + '7.....', lead: 'sino' },
  cinzas: { root: 52, mode: 'frigio', bpm: 160, a: [0, 1, 0, 6], b: [5, 1, 6, 0], tuneA: '0..1..' + '3.1...' + '0..4..' + '3.1.a.', tuneB: '5..4.3' + '4.3.1.' + '3..1.a' + '0.....', lead: 'corda' },
  miragens: { root: 57, mode: 'arabe', bpm: 176, a: [0, 1, 0, 0], b: [3, 1, 6, 0], tuneA: '0.12..' + '3.21..' + '2.45.4' + '2.....', tuneB: '5.65.3' + '4.32.1' + '3.21.a' + '0.....', lead: 'corda' },
  eclipse: { root: 54, mode: 'frigio', bpm: 116, a: [0, 5, 0, 1], b: [3, 5, 1, 0], tuneA: '7..4..' + '5.....' + '4..0..' + '1.....', tuneB: '3..5..' + '7..5..' + '3..1..' + '0.....', lead: 'sino' },
  motim: { root: 57, mode: 'dorico', bpm: 224, a: [0, 0, 6, 6], b: [2, 6, 3, 0], tuneA: '0.00.2' + '4.42.0' + 'a.aa.1' + '3.31.a', tuneB: '4.45.6' + '6.53.1' + '5.54.3' + '0.....', lead: 'fole' },
  coracao: { root: 62, mode: 'lidio', bpm: 144, a: [0, 4, 1, 0], b: [5, 1, 4, 0], tuneA: '2..4.7' + '6..4..' + '5..3.1' + '2.....', tuneB: '7..9.7' + '5..8..' + '6.4.3.' + '4.....', lead: 'flauta' },
  naufragios: { root: 55, mode: 'eolio', bpm: 122, a: [0, 3, 5, 4], b: [5, 3, 4, 0], tuneA: '0..2..' + '3..2.0' + '5..4..' + '4.....', tuneB: '7..5..' + '5..3..' + '4..1..' + '0.....', lead: 'fole' },
  fenda: { root: 50, mode: 'harmonico', bpm: 196, a: [0, 5, 0, 4], b: [3, 5, 4, 0], tuneA: '0.2.4.' + '5.4.3.' + '4.2.0.' + '6.4...', tuneB: '7.5.3.' + '5.7.5.' + '6.4.1.' + '0.....', lead: 'corda' },
  abismo: { root: 49, mode: 'frigio', bpm: 112, a: [0, 1, 5, 0], b: [3, 1, 6, 0], tuneA: '4.....' + '5..3..' + '4..2..' + '0.....', tuneB: '7.....' + '5..4..' + '3..1..' + '0.....', lead: 'flauta' },
};
const degree = (c: string) => (c === '.' ? null : c === 'a' ? -1 : c === 'b' ? -2 : Number(c));
/** Frequência de um grau da escala do tema. */
export function pitch(th: Theme, deg: number, octave = 0) {
  const m = MODES[th.mode], o = Math.floor(deg / 7);
  return 440 * 2 ** ((th.root + m[deg - o * 7]! + 12 * (o + octave) - 69) / 12);
}
/** Compassos do ciclo: a melodia toca em 16 e descansa em 8, para não cansar. */
const FORM = ['A', 'A', 'B', 'A', '-', '-'] as const;
export type Mood = 0 | 1 | 2;

export class SeaMusic {
  private gain: GainNode; private calm: GainNode; private war: GainNode; private boss: GainNode;
  private th: Theme; private step = 0; private at: number;
  constructor(private kit: Kit, out: AudioNode, sea: MapKey, fade = 4) {
    const { ac } = kit, t = ac.currentTime, g = (v: number, to: AudioNode) => { const n = ac.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.th = THEMES[sea]; this.at = t + 0.3;
    this.gain = g(0, out); this.gain.gain.setValueAtTime(0, t); this.gain.gain.linearRampToValueAtTime(1.5, t + fade);
    this.calm = g(1.25, this.gain); this.war = g(0, this.gain); this.boss = g(0, this.gain);
  }
  setMood(m: Mood) {
    const t = this.kit.ac.currentTime;
    this.calm.gain.setTargetAtTime(m ? 0.8 : 1.25, t, m ? 0.5 : 2.5); this.war.gain.setTargetAtTime(m ? 0.75 : 0, t, m ? 0.5 : 2); this.boss.gain.setTargetAtTime(m === 2 ? 1 : 0, t, m === 2 ? 0.5 : 2);
  }
  /** Escreve as notas até `ahead` segundos à frente. */
  tick(ahead: number, mood: Mood) {
    const now = this.kit.ac.currentTime, len = 60 / this.th.bpm;
    if (this.at < now) this.at = now + 0.05; // a aba dormiu: retoma daqui, sem despejar o atraso
    for (; this.at < now + ahead; this.at += len, this.step++) this.write(this.at, len, mood);
  }
  private write(t: number, len: number, mood: Mood) {
    const { th, kit } = this, bar = Math.floor(this.step / 6), s = this.step % 6, part = FORM[Math.floor(bar / 4) % FORM.length]!, chord = (part === 'B' ? th.b : th.a)[bar % 4]!;
    const calm = new Pen(kit, this.calm, t), war = new Pen(kit, this.war, t), boss = new Pen(kit, this.boss, t);
    if (s === 0) for (const [i, d] of [0, 2, 4].entries()) for (const k of [0.997, 1.003]) // acorde sustentado
      calm.tone({ f: pitch(th, chord + d, -1) * k, dur: len * 7.5, peak: 0.036 - i * 0.005, type: 'sawtooth', cut: 520, attack: len * 2 });
    if (s === 0) calm.string(0, pitch(th, chord, -2), 0.2, 2);
    if (part === '-' && (s === 2 || s === 4)) calm.string(0, pitch(th, chord + (s === 2 ? 2 : 4), 0), 0.08, 1.4); // descanso: só o acorde dedilhado
    const n = part === '-' ? null : degree((part === 'A' ? th.tuneA : th.tuneB)[(bar % 4) * 6 + s]!);
    if (n !== null) this.lead(calm, pitch(th, n), len);
    if (mood >= 1) {
      war.string(0, pitch(th, chord + (s === 4 ? 4 : 0), -2), s % 3 ? 0.13 : 0.26, 0.5); // baixo galopando
      if (s === 0 || s === 3) { war.tone({ f: s ? 92 : 78, to: 42, dur: 0.32, peak: s ? 0.3 : 0.42, attack: 0.002 }); war.burst({ dur: 0.07, peak: 0.1, f: 320 }); }
      if (s === 2 || s === 5) war.burst({ dur: 0.07, peak: s === 5 ? 0.09 : 0.05, f: 1900, type: 'bandpass', q: 0.8 });
    }
    if (mood === 2) {
      if (s === 0) for (const d of [0, 4]) for (const k of [0.995, 1.005]) boss.tone({ f: pitch(th, chord + d, -2) * k, dur: len * 4, peak: 0.1, type: 'sawtooth', cut: 640, attack: 0.05 }); // metais graves
      if (s === 1 || s === 4 || s === 5) boss.tone({ f: 118, to: 70, dur: 0.16, peak: 0.2, attack: 0.002 });
      if (s === 0 && bar % 4 === 0) boss.burst({ dur: 1.4, peak: 0.1, f: 3800, type: 'highpass', attack: 0.01 });
    }
  }
  private lead(p: Pen, f: number, len: number) {
    if (this.th.lead === 'corda') { p.string(0, f, 0.24, 1.6); return; }
    if (this.th.lead === 'sino') { p.tone({ f, dur: 2.2, peak: 0.075 }); p.tone({ f: f * 2.76, dur: 0.7, peak: 0.02 }); p.tone({ f: f * 2, dur: 1.2, peak: 0.022 }); return; }
    if (this.th.lead === 'flauta') { p.tone({ f, dur: len * 3.4, peak: 0.085, type: 'triangle', attack: 0.07, vib: [4.8, 12] }); p.burst({ dur: len * 1.6, peak: 0.018, f: f * 2, type: 'bandpass', q: 3, attack: 0.05 }); return; }
    for (const [k, a] of [[0.996, 1], [1.005, 0.9], [2, 0.25]] as const) p.tone({ f: f * k, dur: len * 2.6, peak: 0.042 * a, type: 'sawtooth', cut: 1700, attack: 0.04 }); // fole
  }
  stop(fade = 3) {
    const t = this.kit.ac.currentTime; this.gain.gain.cancelScheduledValues(t); this.gain.gain.setTargetAtTime(0, t, fade / 4);
    setTimeout(() => this.gain.disconnect(), fade * 1500);
  }
}
