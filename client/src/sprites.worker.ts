// Prepara as folhas de sprites fora da linha principal. Uma folha de navio passa de 100 MB
// aberta, e abri-la no meio do jogo parava a tela por centenas de milissegundos. Aqui ela é
// aberta, cortada quadro a quadro (só a parte com desenho) e devolvida pronta para uso.
export interface SliceJob { id: number; image: string; mask?: string; frameW: number; frameH: number; directions: number; frames: number }
export interface Slices {
  /** quadros em ordem: direção × frames + quadro */
  frames: ImageBitmap[]; masks: ImageBitmap[] | null;
  /** canto do recorte de cada direção dentro do quadro inteiro */
  crops: { x: number; y: number }[];
}
export type SliceReply = { id: number; ok: true; out: Slices } | { id: number; ok: false; error: string };

const open = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} em ${url}`);
  return createImageBitmap(await r.blob());
};

async function slice(j: SliceJob): Promise<Slices> {
  const [sheet, mask] = await Promise.all([open(j.image), j.mask ? open(j.mask).catch(() => null) : null]);
  const { frameW: fw, frameH: fh } = j, probe = new OffscreenCanvas(fw, fh).getContext('2d', { willReadFrequently: true })!;
  const out: Slices = { frames: [], masks: mask ? [] : null, crops: [] };
  for (let d = 0; d < j.directions; d++) {
    // sobrepõe os quadros da direção para achar o retângulo que contém todos
    probe.clearRect(0, 0, fw, fh);
    for (let f = 0; f < j.frames; f++) probe.drawImage(sheet, f * fw, d * fh, fw, fh, 0, 0, fw, fh);
    const px = probe.getImageData(0, 0, fw, fh).data;
    let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
    for (let y = 0, i = 3; y < fh; y++) for (let x = 0; x < fw; x++, i += 4) if (px[i]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) x0 = y0 = x1 = y1 = 0; // direção vazia
    const w = x1 - x0 + 1, h = y1 - y0 + 1, cut = (b: ImageBitmap) => Promise.all(Array.from({ length: j.frames }, (_, f) => createImageBitmap(b, f * fw + x0, d * fh + y0, w, h)));
    out.crops.push({ x: x0, y: y0 });
    out.frames.push(...await cut(sheet));
    if (mask) out.masks!.push(...await cut(mask));
  }
  sheet.close(); mask?.close();
  return out;
}

const post = (m: SliceReply, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);
self.onmessage = async (e: MessageEvent<SliceJob>) => {
  const id = e.data.id;
  try { const out = await slice(e.data); post({ id, ok: true, out }, [...out.frames, ...out.masks ?? []]); }
  catch (err) { post({ id, ok: false, error: String((err as Error).message) }); }
};
