// Gravações do jogo (client/public/sons, todas de domínio público; origem em ASSETS.md):
// quantas versões cada efeito tem, o que se ouve em cada mar, e quem toca tudo isso.
import type { MapKey } from '@seawar/shared';

/** Efeitos e o número de gravações de cada um (o jogo sorteia para não repetir). */
export const CLIPS = {
  canhao: 3, torre: 1, casco: 4, critico: 1, couraca: 2, pedra: 2, agua: 3, arpao: 1, arpaoAcerto: 2, foguete: 1, explosao: 2, naufragio: 1, torreCaiu: 1,
  bicho: 4, bichoMorto: 1, chefe: 1, abordagem: 1, martelo: 3, remendo: 1, escudo: 1, amuleto: 1, fumaca: 1, gelo: 1, queimando: 2,
  chegada: 1, sino: 1, trompa: 1, conquista: 1, nivel: 1, bom: 1, ruim: 1, moedas: 2, clique: 1, caldeirao: 1,
  corrente: 1, centelha: 1, visgo: 1, trovao: 2, longe: 1,
} as const;
export type Sfx = keyof typeof CLIPS;
export const SFX_KEYS = Object.keys(CLIPS) as Sfx[];

/** Laços e sua duração em segundos. Cada arquivo repete o próprio começo no fim, para a emenda não estalar. */
export const LOOPS = {
  mar: 30, caverna: 28, esteira: 14, chuva: 16, noite: 26, fogo: 26, vento: 28, fundo: 18,
  m_oceano: 76.7995, m_frio: 69.81819, m_pirata: 14.48925, m_luta: 88, m_chefe: 84,
} as const;
export type Loop = keyof typeof LOOPS;
const LEAD = 0.5;

export interface Voice {
  /** porte do navio, da torre ou do bicho (0,5 pequeno, 1 médio, 2 enorme) */
  size?: number;
  /** munição do tiro */
  ammo?: string;
  /** altura própria de cada bicho (1 = normal) */
  pitch?: number;
}

/** O que cada munição especial acrescenta ao tiro: [som, volume]. As demais só mudam a altura do canhão. */
export const AMMO_EXTRA: Record<string, [Sfx, number]> = {
  corrente: ['corrente', 0.8], brasa: ['queimando', 1.2], cinza: ['queimando', 1], centelha: ['centelha', 0.8], peconha: ['visgo', 0.6], geada: ['gelo', 0.7],
};
export const AMMO_RATE: Record<string, number> = { lastro: 0.78, presa: 1.1, sangria: 1.05 };

/** Baixa e guarda as gravações. Enquanto uma não chega, o som simplesmente não toca. */
const VERSION = 1;
export class SoundBank {
  private got = new Map<string, AudioBuffer | null>();
  constructor(readonly ac: BaseAudioContext, private base = `${import.meta.env?.BASE_URL ?? '/'}sons/`) {}
  get(name: string): AudioBuffer | null {
    const b = this.got.get(name);
    if (b === undefined) void this.load(name);
    return b ?? null;
  }
  async load(name: string) {
    if (this.got.has(name)) return;
    this.got.set(name, null);
    try {
      const r = await fetch(`${this.base}${name}.aac?v=${VERSION}`);
      if (!r.ok) throw new Error(String(r.status));
      this.got.set(name, await this.ac.decodeAudioData(await r.arrayBuffer()));
    } catch { setTimeout(() => this.got.delete(name), 20_000); } // sem rede: tenta de novo mais tarde
  }
  loadSfx() { for (const k of SFX_KEYS) for (let i = 1; i <= CLIPS[k]; i++) void this.load(`${k}_${i}`); }
  /** Solta as músicas que não servem mais: abertas, ocupam bastante memória. */
  keepMusic(names: readonly string[]) { for (const n of this.got.keys()) if (n.startsWith('m_') && this.got.get(n) && !names.includes(n)) this.got.delete(n); }
}

const last = new Map<Sfx, number>();
/** Sorteia uma versão diferente da última. */
function pick(k: Sfx) {
  const n = CLIPS[k]; let i = 1 + Math.floor(Math.random() * n);
  if (n > 1 && i === last.get(k)) i = i % n + 1;
  last.set(k, i);
  return `${k}_${i}`;
}
function clip(bank: SoundBank, k: Sfx, out: AudioNode, t: number, vol: number, rate: number) {
  const b = bank.get(pick(k));
  if (!b) return 0;
  const s = bank.ac.createBufferSource(), g = bank.ac.createGain();
  s.buffer = b; s.playbackRate.value = rate * (0.95 + Math.random() * 0.1); g.gain.value = vol;
  s.connect(g).connect(out); s.start(t);
  return b.duration / rate;
}
/** Toca um efeito; devolve quanto ele dura (0 se a gravação ainda não chegou). */
export function sound(bank: SoundBank, k: Sfx, out: AudioNode, t: number, v: Voice = {}): number {
  const size = v.size ?? 1;
  if (k === 'canhao' || k === 'torre') {
    // navio maior: mais grave, e a salva sai em sequência
    const rate = Math.max(0.75, 1.16 - size * 0.2) * (AMMO_RATE[v.ammo ?? ''] ?? 1), extra = AMMO_EXTRA[v.ammo ?? ''];
    const len = clip(bank, k, out, t, 1, rate);
    if (k === 'canhao') for (let i = 1, at = 0; i < Math.min(3, Math.round(size * 1.6)); i++) { at += 0.07 + Math.random() * 0.1; clip(bank, k, out, t + at, 0.6, rate); }
    if (extra) clip(bank, extra[0], out, t + 0.04, extra[1], 1);
    return len && len + 0.4;
  }
  const beast = k === 'bicho' || k === 'bichoMorto' || k === 'chefe';
  return clip(bank, k, out, t, 1, beast ? (v.pitch ?? 1) * Math.max(0.7, 1.15 - size * 0.18) : 1);
}

function startLoop(bank: SoundBank, n: Loop, out: AudioNode, vol: number, fade: number, rate = 1, offset = 0) {
  const b = bank.get(n);
  if (!b) return null;
  const ac = bank.ac, t = ac.currentTime, src = ac.createBufferSource(), gain = ac.createGain();
  src.buffer = b; src.loop = true; src.loopStart = LEAD; src.loopEnd = LEAD + LOOPS[n]; src.playbackRate.value = rate;
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(vol, t + fade);
  src.connect(gain).connect(out); src.start(t, LEAD + offset % LOOPS[n]);
  return { src, gain, from: t - offset / rate };
}
type Playing = NonNullable<ReturnType<typeof startLoop>>;
function fadeOut(p: Playing, ac: BaseAudioContext, fade: number) {
  const t = ac.currentTime;
  p.gain.gain.cancelScheduledValues(t); p.gain.gain.setTargetAtTime(0, t, fade / 4); p.src.stop(t + fade * 1.3);
}

/** Um mar: laços do ambiente, sons soltos [efeito, de, até (s), volume, altura], música de cruzeiro (e sua altura) e de combate. */
interface Sea { loops: [Loop, number][]; calls: [Sfx, number, number, number, number][]; calm: Loop; rate: number; fight: Loop }
export const SEAS: Record<MapKey, Sea> = {
  principal: { loops: [['mar', 1], ['vento', 0.25]], calls: [], calm: 'm_oceano', rate: 1, fight: 'm_luta' },
  brumas: { loops: [['mar', 0.6], ['caverna', 0.5]], calls: [], calm: 'm_frio', rate: 0.94, fight: 'm_luta' },
  correntes: { loops: [['mar', 0.9], ['esteira', 0.6]], calls: [], calm: 'm_oceano', rate: 1.06, fight: 'm_pirata' },
  tormenta: { loops: [['mar', 0.9], ['chuva', 1], ['vento', 0.6]], calls: [['trovao', 9, 26, 0.8, 1]], calm: 'm_oceano', rate: 0.89, fight: 'm_luta' },
  sargaco: { loops: [['mar', 0.4], ['noite', 1]], calls: [['agua', 14, 40, 0.15, 0.8]], calm: 'm_oceano', rate: 0.94, fight: 'm_pirata' },
  degelo: { loops: [['vento', 1], ['mar', 0.5]], calls: [['gelo', 9, 28, 0.35, 0.7]], calm: 'm_frio', rate: 1, fight: 'm_luta' },
  cinzas: { loops: [['mar', 0.5], ['fogo', 0.9]], calls: [['trovao', 18, 50, 0.4, 0.75]], calm: 'm_oceano', rate: 0.84, fight: 'm_luta' },
  miragens: { loops: [['vento', 1], ['mar', 0.6]], calls: [], calm: 'm_oceano', rate: 1.12, fight: 'm_pirata' },
  eclipse: { loops: [['fundo', 0.7], ['mar', 0.6], ['vento', 0.3]], calls: [], calm: 'm_frio', rate: 0.84, fight: 'm_luta' },
  motim: { loops: [['mar', 1]], calls: [['longe', 12, 35, 0.8, 1]], calm: 'm_oceano', rate: 1, fight: 'm_pirata' },
  coracao: { loops: [['caverna', 0.9], ['fundo', 0.5]], calls: [], calm: 'm_frio', rate: 0.89, fight: 'm_luta' },
  naufragios: { loops: [['caverna', 0.7], ['mar', 0.4]], calls: [['martelo', 8, 24, 0.3, 0.5], ['corrente', 15, 40, 0.15, 0.6]], calm: 'm_frio', rate: 0.94, fight: 'm_pirata' },
  fenda: { loops: [['fogo', 1.2], ['mar', 0.4], ['fundo', 0.4]], calls: [['trovao', 12, 32, 0.5, 0.7]], calm: 'm_oceano', rate: 0.79, fight: 'm_luta' },
  abismo: { loops: [['fundo', 0.9], ['caverna', 0.7]], calls: [['chefe', 28, 75, 0.12, 0.6]], calm: 'm_frio', rate: 0.79, fight: 'm_luta' },
};

const AMB = 1.6, WAKE = 0.9, MUSIC = 1.6;
/** Ambiente de um mar: laços, água na proa conforme a velocidade e os sons soltos. */
export class SeaAmbience {
  private on = new Map<Loop, Playing>(); private next: number[]; private out: GainNode;
  constructor(private bank: SoundBank, to: AudioNode, private sea: MapKey, private fade = 3) {
    this.out = bank.ac.createGain(); this.out.connect(to);
    this.next = SEAS[sea].calls.map(([, a]) => bank.ac.currentTime + a * (0.4 + Math.random()));
  }
  tick(speed: number) {
    const def = SEAS[this.sea], t = this.bank.ac.currentTime;
    for (const [n, v] of def.loops) if (!this.on.has(n)) this.begin(n, v * AMB);
    if (!this.on.has('esteira')) this.begin('esteira', 0);
    const base = def.loops.find(([n]) => n === 'esteira')?.[1] ?? 0;
    this.on.get('esteira')?.gain.gain.setTargetAtTime((base + speed * WAKE) * AMB, t, 0.8);
    def.calls.forEach(([k, a, b, vol, rate], i) => {
      if (t < this.next[i]!) return;
      this.next[i] = t + a + Math.random() * (b - a);
      const pan = this.bank.ac.createStereoPanner(); pan.pan.value = Math.random() * 1.4 - 0.7; pan.connect(this.out);
      clip(this.bank, k, pan, t, vol, rate);
    });
  }
  private begin(n: Loop, vol: number) { const p = startLoop(this.bank, n, this.out, vol, this.fade, 1, Math.random() * LOOPS[n]); if (p) this.on.set(n, p); }
  stop(fade = 3) {
    for (const p of this.on.values()) fadeOut(p, this.bank.ac, fade);
    this.on.clear(); this.out.gain.setTargetAtTime(0, this.bank.ac.currentTime, fade / 3);
  }
}

/** Ânimo da música: 0 cruzeiro, 1 combate, 2 chefe. */
export type Mood = 0 | 1 | 2;
export const trackFor = (sea: MapKey, m: Mood): Loop => m === 2 ? 'm_chefe' : m === 1 ? SEAS[sea].fight : SEAS[sea].calm;
/** Música de um mar: uma faixa por ânimo, com passagem suave. A de cruzeiro continua de onde parou. */
export class SeaMusic {
  private now: Playing | null = null; private track: Loop | null = null; private calmAt = 0; private mood: Mood = 0;
  constructor(private bank: SoundBank, private out: AudioNode, private sea: MapKey, private fade = 4) {}
  setMood(m: Mood) { this.mood = m; }
  tick() {
    const want = trackFor(this.sea, this.mood), rate = this.mood ? 1 : SEAS[this.sea].rate;
    if (want === this.track || !this.bank.get(want)) return; // a faixa nova ainda está chegando: segue a atual
    const calm = SEAS[this.sea].calm;
    if (this.now) {
      if (this.track === calm) this.calmAt = (this.bank.ac.currentTime - this.now.from) * SEAS[this.sea].rate;
      fadeOut(this.now, this.bank.ac, this.mood ? 1.5 : 4);
    }
    this.now = startLoop(this.bank, want, this.out, MUSIC, this.mood ? 1 : this.fade, rate, want === calm ? this.calmAt : 0);
    this.track = want; this.bank.keepMusic([want, calm]);
  }
  stop(fade = 3) { if (this.now) fadeOut(this.now, this.bank.ac, fade); this.now = this.track = null; }
}
