// Carregador e desenhista de sprites (formato descrito em ASSETS.md).
// Qualquer entrada ausente ou que falhe ao carregar faz o jogo usar a arte procedural.
import { TAU } from './art.ts';
import type { SliceJob, SliceReply, Slices } from './sprites.worker.ts';

export type SpriteType = 'directional' | 'rotated' | 'static';

export interface SpriteDef {
  type: SpriteType;
  image: string;
  mask?: string;
  frameW: number; frameH: number;
  anchorX: number; anchorY: number;
  directions: number; frames: number; fps: number;
  scale: number;
}

interface Manifest {
  version?: number;
  projection?: { elevation: number };
  sprites?: Record<string, ManifestEntry>;
}
type ManifestEntry = Partial<SpriteDef> & {
  type: SpriteType; image: string; anchorX: number; anchorY: number;
  /** só baixa quando o jogo pedir este sprite (navios que poucos usam) */
  lazy?: boolean;
};

export interface DrawOpts {
  angle?: number; time?: number; tint?: string | null; phase?: number;
  /** escala extra (ex.: criatura maior usando o mesmo sprite) */
  scale?: number;
  /** filtro de canvas (ex.: 'hue-rotate(150deg)') para variar a cor de um sprite provisório */
  filter?: string;
  /** o filtro não muda a parte da máscara (bandeira de clã: a cor precisa sair certa) */
  pureTint?: boolean;
}

/** Teto da memória dos quadros já pintados, em pixels (4 bytes cada: uns 100 MB). */
const PAINT_MAX = 24e6;

/** Teto da memória das folhas abertas, em pixels (uns 200 MB); passando dele, sai primeiro a que está há mais tempo sem aparecer. */
const SLICES_MAX = 50e6;
/** folha usada há menos tempo que isto (ms) nunca sai, mesmo acima do teto */
const IDLE_MS = 60_000;

class SpriteStore {
  /** quando cada folha foi pedida ou desenhada pela última vez (ms) */
  private used = new Map<string, number>();
  private defs = new Map<string, SpriteDef>();
  private images = new Map<string, HTMLImageElement>();
  private masks = new Map<string, HTMLImageElement>();
  private slices = new Map<string, Slices>();
  /** quadros com cor de vela e filtro já aplicados (o mais antigo sai primeiro) */
  private painted = new Map<string, HTMLCanvasElement>();
  private paintedPx = 0;
  private worker: Worker | null = null;
  private jobs = new Map<number, { ok(s: Slices): void; fail(e: Error): void }>();
  private jobId = 0;
  /** sprites "lazy" ainda não baixados, e os que já estão baixando */
  private pending = new Map<string, ManifestEntry>();
  private loading = new Set<string>();
  private lazy = new Map<string, ManifestEntry>();
  private loadOne: (key: string, def: ManifestEntry) => Promise<void> = async () => {};
  projection: { elevation: number } | null = null;

  /** Abre e corta uma folha em segundo plano. */
  private slice(job: Omit<SliceJob, 'id'>) {
    if (!this.worker) {
      this.worker = new Worker(new URL('./sprites.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<SliceReply>) => {
        const j = this.jobs.get(e.data.id);
        this.jobs.delete(e.data.id);
        if (e.data.ok) j?.ok(e.data.out); else j?.fail(new Error(e.data.error));
      };
      this.worker.onerror = () => { for (const j of this.jobs.values()) j.fail(new Error('worker')); this.jobs.clear(); };
    }
    const id = ++this.jobId;
    return new Promise<Slices>((ok, fail) => { this.jobs.set(id, { ok, fail }); this.worker!.postMessage({ id, ...job } satisfies SliceJob); });
  }

  async load(base = '/assets/') {
    let manifest: Manifest;
    try {
      const r = await fetch(base + 'manifest.json', { cache: 'no-cache' });
      if (!r.ok) return;
      manifest = await r.json();
    } catch { return; }
    this.projection = manifest.projection ?? null;
    const v = manifest.version ? `?v=${manifest.version}` : '';
    const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => fail(new Error('não carregou ' + src));
      im.src = base + src + v;
    });
    this.loadOne = async (key, def) => {
      if (def.type === 'directional' && def.frameW && def.frameH && typeof OffscreenCanvas !== 'undefined') {
        const d = { frames: 1, directions: 1, fps: 8, scale: 1, ...def } as SpriteDef, url = (f: string) => new URL(base + f + v, location.href).href;
        try {
          this.slices.set(key, await this.slice({ image: url(d.image), ...(d.mask ? { mask: url(d.mask) } : {}), frameW: d.frameW, frameH: d.frameH, directions: d.directions, frames: d.frames }));
          this.defs.set(key, d);
          return;
        } catch (e) { console.warn('[sprites]', key, (e as Error).message, '— abrindo a folha inteira'); }
      }
      try {
        const img = await loadImg(def.image);
        const mask = def.mask ? await loadImg(def.mask).catch(() => null) : null;
        this.defs.set(key, {
          frames: 1, directions: 1, fps: 8, scale: 1, frameW: img.width, frameH: img.height, ...def,
        } as SpriteDef);
        this.images.set(key, img);
        if (mask) this.masks.set(key, mask);
      } catch (e) {
        console.warn('[sprites]', key, (e as Error).message, '— usando arte procedural');
      }
    };
    const eager: Promise<void>[] = [];
    for (const [key, def] of Object.entries(manifest.sprites ?? {})) {
      if (def.lazy) { this.pending.set(key, def); this.lazy.set(key, def); }
      else eager.push(this.loadOne(key, def));
    }
    setInterval(() => this.trimIdle(), 15_000);
    await Promise.all(eager);
  }

  /** true se o sprite está pronto. Um sprite "lazy" começa a baixar na primeira pergunta. */
  has(key: string) {
    if (this.defs.has(key)) { this.used.set(key, performance.now()); return true; }
    const def = this.pending.get(key);
    if (def && !this.loading.has(key)) {
      this.loading.add(key); this.used.set(key, performance.now());
      void this.loadOne(key, def).then(() => this.pending.delete(key));
    }
    return false;
  }
  /** Tira da memória um sprite "lazy"; ele baixa de novo (do cache do navegador) quando for pedido. */
  release(key: string) {
    const def = this.lazy.get(key), cut = this.slices.get(key);
    if (!def || !this.defs.has(key)) return;
    for (const b of [...cut?.frames ?? [], ...cut?.masks ?? []]) b.close();
    this.slices.delete(key); this.defs.delete(key); this.images.delete(key); this.masks.delete(key); this.loading.delete(key);
    this.pending.set(key, def);
  }
  /** Fecha as folhas paradas enquanto o total estiver acima do teto (voltam do cache do navegador quando forem pedidas). */
  trimIdle(now = performance.now()) {
    const size = (s: Slices) => [...s.frames, ...s.masks ?? []].reduce((a, b) => a + b.width * b.height, 0);
    let total = 0;
    for (const s of this.slices.values()) total += size(s);
    const idle = [...this.slices.keys()].filter((k) => this.lazy.has(k) && now - (this.used.get(k) ?? 0) > IDLE_MS)
      .sort((a, b) => (this.used.get(a) ?? 0) - (this.used.get(b) ?? 0));
    for (const k of idle) {
      if (total <= SLICES_MAX) return;
      total -= size(this.slices.get(k)!);
      this.release(k);
    }
  }
  /** Altura do desenho acima da âncora, em pixels no tamanho 1 (0 se ainda não baixou). */
  top(key: string) { const d = this.defs.get(key); return d ? d.anchorY * d.scale : 0; }
  get count() { return this.defs.size; }

  private pick(def: SpriteDef, angle: number, timeMs: number, phase: number) {
    let dir = 0;
    if (def.type === 'directional') {
      const a = ((angle % TAU) + TAU) % TAU;
      dir = Math.round(a / (TAU / def.directions)) % def.directions;
    }
    const frame = def.frames > 1 ? Math.floor(timeMs / 1000 * def.fps + phase * def.frames) % def.frames : 0;
    return { dir, frame };
  }

  /** Um quadro pronto: recortado, com a cor da vela e o filtro. Pintar uma vez e guardar sai muito mais barato que filtrar a cada quadro da tela. */
  private paint(key: string, def: SpriteDef, dir: number, frame: number, tint: string | null, filter: string, pure = false) {
    const ck = `${key}|${tint}|${filter}|${dir}|${frame}`, old = this.painted.get(ck);
    if (old) { this.painted.delete(ck); this.painted.set(ck, old); return old; } // volta para o fim da fila
    const cut = this.slices.get(key), i = dir * def.frames + frame, img = cut?.frames[i] ?? this.images.get(key)!, mask = cut ? cut.masks?.[i] : this.masks.get(key);
    const w = cut ? img.width : def.frameW, h = cut ? img.height : def.frameH, sx = cut ? 0 : frame * def.frameW, sy = cut ? 0 : dir * def.frameH;
    const canvasOf = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const c = canvasOf(), g = c.getContext('2d')!;
    if (filter) g.filter = filter;
    g.drawImage(img, sx, sy, w, h, 0, 0, w, h);
    if (pure && filter && mask) { // devolve a parte da máscara como era antes do filtro
      const m = canvasOf(), q = m.getContext('2d')!;
      q.drawImage(mask, sx, sy, w, h, 0, 0, w, h);
      q.globalCompositeOperation = 'source-in'; q.drawImage(img, sx, sy, w, h, 0, 0, w, h);
      g.filter = 'none'; g.drawImage(m, 0, 0);
      m.width = 0;
    }
    if (tint && mask) { // multiplica: a cor herda luz e sombra do render
      const m = canvasOf(), q = m.getContext('2d')!;
      q.drawImage(mask, sx, sy, w, h, 0, 0, w, h);
      q.globalCompositeOperation = 'source-in'; q.fillStyle = tint; q.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'multiply'; g.drawImage(m, 0, 0);
      m.width = 0;
    }
    this.painted.set(ck, c); this.paintedPx += w * h;
    for (const [k, o] of this.painted) {
      if (this.paintedPx <= PAINT_MAX || o === c) break;
      this.paintedPx -= o.width * o.height; this.painted.delete(k); o.width = 0; // solta a memória na hora
    }
    return c;
  }

  /** Desenha e devolve true; false se não houver sprite (use o fallback procedural). */
  draw(g: CanvasRenderingContext2D, key: string, x: number, y: number, { angle = 0, time = 0, tint = null, phase = 0, scale = 1, filter, pureTint }: DrawOpts = {}) {
    const def = this.defs.get(key), img = this.images.get(key), cut = this.slices.get(key);
    if (!def || !(img || cut)) return false;
    this.used.set(key, performance.now());
    if (def.type === 'static' && img) {
      const s = def.scale * scale;
      g.drawImage(img, Math.round(x - def.anchorX * s), Math.round(y - def.anchorY * s), img.width * s, img.height * s);
      return true;
    }
    const { dir, frame } = this.pick(def, angle, time, phase);
    const { frameW: fw, frameH: fh } = def, s = def.scale * scale;
    g.save();
    g.translate(x, y);
    if (def.type === 'rotated') g.rotate(angle);
    g.scale(s, s);
    const at = cut?.crops[dir] ?? { x: 0, y: 0 }, dx = at.x - def.anchorX, dy = at.y - def.anchorY;
    const dye = tint && (cut ? cut.masks : this.masks.has(key)) ? tint : null;
    if (dye || filter) g.drawImage(this.paint(key, def, dir, frame, dye, filter ?? '', pureTint), dx, dy);
    else if (cut) g.drawImage(cut.frames[dir * def.frames + frame]!, dx, dy);
    else g.drawImage(img!, frame * fw, dir * fh, fw, fh, dx, dy, fw, fh);
    g.restore();
    return true;
  }
}

export const Sprites = new SpriteStore();
