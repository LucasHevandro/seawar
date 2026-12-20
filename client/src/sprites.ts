// Carregador e desenhista de sprites (formato descrito em ASSETS.md).
// Qualquer entrada ausente ou que falhe ao carregar faz o jogo usar a arte procedural.
import { TAU } from './art.ts';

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
}

const TINT_CACHE_MAX = 800;

class SpriteStore {
  private defs = new Map<string, SpriteDef>();
  private images = new Map<string, HTMLImageElement>();
  private masks = new Map<string, HTMLImageElement>();
  private tintCache = new Map<string, HTMLCanvasElement>();
  /** sprites "lazy" ainda não baixados, e os que já estão baixando */
  private pending = new Map<string, ManifestEntry>();
  private loading = new Set<string>();
  private loadOne: (key: string, def: ManifestEntry) => Promise<void> = async () => {};
  projection: { elevation: number } | null = null;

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
      if (def.lazy) this.pending.set(key, def);
      else eager.push(this.loadOne(key, def));
    }
    await Promise.all(eager);
  }

  /** true se o sprite está pronto. Um sprite "lazy" começa a baixar na primeira pergunta. */
  has(key: string) {
    if (this.defs.has(key)) return true;
    const def = this.pending.get(key);
    if (def && !this.loading.has(key)) {
      this.loading.add(key);
      void this.loadOne(key, def).then(() => this.pending.delete(key));
    }
    return false;
  }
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

  private tinted(key: string, def: SpriteDef, dir: number, frame: number, color: string) {
    const ck = `${key}|${color}|${dir}|${frame}`;
    let c = this.tintCache.get(ck);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = def.frameW; c.height = def.frameH;
    const g = c.getContext('2d')!;
    g.drawImage(this.masks.get(key)!, frame * def.frameW, dir * def.frameH, def.frameW, def.frameH, 0, 0, def.frameW, def.frameH);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    if (this.tintCache.size >= TINT_CACHE_MAX) this.tintCache.delete(this.tintCache.keys().next().value!);
    this.tintCache.set(ck, c);
    return c;
  }

  /** Desenha e devolve true; false se não houver sprite (use o fallback procedural). */
  draw(g: CanvasRenderingContext2D, key: string, x: number, y: number, { angle = 0, time = 0, tint = null, phase = 0, scale = 1, filter }: DrawOpts = {}) {
    const def = this.defs.get(key), img = this.images.get(key);
    if (!def || !img) return false;
    if (def.type === 'static') {
      const s = def.scale;
      g.drawImage(img, Math.round(x - def.anchorX * s), Math.round(y - def.anchorY * s), img.width * s, img.height * s);
      return true;
    }
    const { dir, frame } = this.pick(def, angle, time, phase);
    const { frameW: fw, frameH: fh } = def, s = def.scale * scale;
    g.save();
    if (filter) g.filter = filter;
    g.translate(x, y);
    if (def.type === 'rotated') g.rotate(angle);
    g.scale(s, s);
    g.drawImage(img, frame * fw, dir * fh, fw, fh, -def.anchorX, -def.anchorY, fw, fh);
    if (tint && this.masks.has(key)) { // multiplica: a cor herda luz e sombra do render
      g.globalCompositeOperation = 'multiply';
      g.drawImage(this.tinted(key, def, dir, frame, tint), -def.anchorX, -def.anchorY);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    return true;
  }
}

export const Sprites = new SpriteStore();
