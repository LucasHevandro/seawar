// Arquivos do cliente compilado: comprimidos quando compensa e reaproveitados entre visitas (ETag).
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.aac': 'audio/aac', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8',
};
/** texto comprime bem; imagens e fontes já vêm comprimidas */
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);

const brotli = promisify(zlib.brotliCompress) as (b: Buffer, o: zlib.BrotliOptions) => Promise<Buffer>;
const gzip = promisify(zlib.gzip) as (b: Buffer) => Promise<Buffer>;

interface Entry { stamp: string; etag: string; size: number; raw?: Buffer; br?: Promise<Buffer>; gz?: Promise<Buffer> }
const cache = new Map<string, Entry>();

async function entryOf(file: string, stat: fs.Stats, text: boolean): Promise<Entry> {
  const stamp = `${stat.size}-${stat.mtimeMs}`, old = cache.get(file);
  if (old?.stamp === stamp) return old;
  const data = await fs.promises.readFile(file);
  const e: Entry = { stamp, etag: `"${crypto.createHash('sha256').update(data).digest('base64url').slice(0, 22)}"`, size: data.length, ...(text ? { raw: data } : {}) };
  cache.set(file, e);
  return e;
}

/** Envia o arquivo; false se ele não existe. */
export async function sendFile(req: IncomingMessage, res: ServerResponse, file: string, versioned: boolean, headers: Record<string, string>): Promise<boolean> {
  const stat = await fs.promises.stat(file).catch(() => null);
  if (!stat?.isFile()) return false;
  const ext = path.extname(file), text = TEXT.has(ext), e = await entryOf(file, stat, text);
  const accept = String(req.headers['accept-encoding'] ?? '');
  const enc = text && e.size > 1024 ? (/\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null) : null;
  const etag = enc ? e.etag.replace(/"$/, `-${enc}"`) : e.etag;
  const hashed = file.includes(`${path.sep}assets${path.sep}`) && /-[\w-]{8,}\.\w+$/.test(file);
  const head: Record<string, string | number> = {
    ...headers, 'Content-Type': TYPES[ext] ?? 'application/octet-stream', ETag: etag,
    'Cache-Control': hashed || versioned ? 'public, max-age=31536000, immutable' : 'no-cache', ...(text ? { Vary: 'Accept-Encoding' } : {}),
  };
  if (String(req.headers['if-none-match'] ?? '').split(',').some((t) => t.trim().replace(/^W\//, '') === etag)) { res.writeHead(304, head); res.end(); return true; }
  if (text) {
    const raw = e.raw!;
    const body = enc === 'br' ? await (e.br ??= brotli(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } })) : enc === 'gzip' ? await (e.gz ??= gzip(raw)) : raw;
    res.writeHead(200, { ...head, ...(enc ? { 'Content-Encoding': enc } : {}), 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }
  res.writeHead(200, { ...head, 'Content-Length': stat.size });
  if (req.method === 'HEAD') res.end();
  else pipeline(fs.createReadStream(file), res, () => {}); // quem fecha a página no meio não é erro
  return true;
}
