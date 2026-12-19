// Carregador e desenhista de sprites.
// Lê assets/manifest.json; qualquer entrada ausente ou que falhe ao carregar
// faz o jogo usar a arte procedural (art.js) no lugar — nada quebra.
//
// Tipos de sprite (detalhes em ASSETS.md):
//   "directional": folha com N direções (linhas) x F quadros de animação (colunas).
//                  Direção 0 = proa para a direita (leste); sentido horário na tela.
//   "rotated":     uma direção só (proa para a direita), girada em tempo real.
//                  Também aceita quadros de animação nas colunas.
//   "static":      imagem única sem rotação (ilhas, porto, construções).
// Opcional: "mask" = imagem do mesmo tamanho, branca onde entra a cor do jogador.

const Sprites = {
  defs: {},
  images: {},
  masks: {},
  tintCache: new Map(),
  TINT_CACHE_MAX: 800,

  async load(base = 'assets/') {
    let manifest;
    try {
      const r = await fetch(base + 'manifest.json', { cache: 'no-cache' });
      if (!r.ok) return;
      manifest = await r.json();
    } catch { return; }
    this.projection = manifest.projection || null; // ex.: { elevation: 45 }
    const loadImg = (src) => new Promise((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => fail(new Error('não carregou ' + src));
      im.src = base + src + (manifest.version ? '?v=' + manifest.version : '');
    });
    await Promise.all(Object.entries(manifest.sprites || {}).map(async ([key, def]) => {
      try {
        const img = await loadImg(def.image);
        const mask = def.mask ? await loadImg(def.mask).catch(() => null) : null;
        this.defs[key] = { frames: 1, directions: 1, fps: 8, scale: 1, ...def };
        this.images[key] = img;
        if (mask) this.masks[key] = mask;
      } catch (e) {
        console.warn('[sprites]', key, e.message, '— usando arte procedural');
      }
    }));
  },

  has(key) { return !!this.defs[key]; },

  // Escolhe linha (direção) e coluna (quadro) para o instante atual
  pick(def, angle, timeMs, phaseOffset = 0) {
    let dir = 0;
    if (def.type === 'directional') {
      const n = def.directions;
      const a = ((angle % TAU) + TAU) % TAU;
      dir = Math.round(a / (TAU / n)) % n;
    }
    const frame = def.frames > 1 ? Math.floor(timeMs / 1000 * def.fps + phaseOffset * def.frames) % def.frames : 0;
    return { dir, frame };
  },

  // Quadro da máscara pintado com a cor do jogador (cacheado por quadro+cor)
  tinted(key, def, dir, frame, color) {
    const ck = `${key}|${color}|${dir}|${frame}`;
    let c = this.tintCache.get(ck);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = def.frameW; c.height = def.frameH;
    const g = c.getContext('2d');
    g.drawImage(this.masks[key], frame * def.frameW, dir * def.frameH, def.frameW, def.frameH, 0, 0, def.frameW, def.frameH);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    if (this.tintCache.size >= this.TINT_CACHE_MAX) this.tintCache.delete(this.tintCache.keys().next().value);
    this.tintCache.set(ck, c);
    return c;
  },

  // Desenha e devolve true; devolve false se não houver sprite (use o fallback)
  draw(g, key, x, y, { angle = 0, time = 0, tint = null, phase = 0 } = {}) {
    const def = this.defs[key];
    if (!def) return false;
    const img = this.images[key];
    if (def.type === 'static') {
      const s = def.scale;
      g.drawImage(img, Math.round(x - def.anchorX * s), Math.round(y - def.anchorY * s), img.width * s, img.height * s);
      return true;
    }
    const { dir, frame } = this.pick(def, angle, time, phase);
    const s = def.scale, fw = def.frameW, fh = def.frameH;
    g.save();
    g.translate(x, y);
    if (def.type === 'rotated') g.rotate(angle);
    g.scale(s, s);
    g.drawImage(img, frame * fw, dir * fh, fw, fh, -def.anchorX, -def.anchorY, fw, fh);
    if (tint && this.masks[key]) { // multiplica: a cor do jogador herda luz e sombra do render
      g.globalCompositeOperation = 'multiply';
      g.drawImage(this.tinted(key, def, dir, frame, tint), -def.anchorX, -def.anchorY);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    return true;
  },
};
