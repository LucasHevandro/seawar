// API HTTP (contas), arquivos estáticos em produção e a ferramenta de sprites em desenvolvimento.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AuthResponse } from '@seawar/shared';
import type { AuthService } from '../auth.ts';
import { config } from '../config.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8',
};

// limite simples de tentativas de login/cadastro por IP
const attempts = new Map<string, { n: number; reset: number }>();
function tooMany(ip: string) {
  const now = Date.now(), a = attempts.get(ip);
  if (attempts.size > 10_000) for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
  if (!a || a.reset < now) { attempts.set(ip, { n: 1, reset: now + 60_000 }); return false; }
  return ++a.n > 10;
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req: http.IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []; let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/** IP de quem pediu: com TRUST_PROXY, o primeiro de X-Forwarded-For (o proxy põe o do jogador ali). */
function clientIp(req: http.IncomingMessage) {
  if (config.trustProxy) {
    const fwd = req.headers['x-forwarded-for'];
    const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? '?';
}
/** Cabeçalhos de segurança das páginas e arquivos do cliente. */
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
} as const;

// a ferramenta de sprites olha o endereço da conexão, nunca X-Forwarded-For (que qualquer um pode mandar)
const isLocal = (req: http.IncomingMessage) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');

export function createHttpServer(auth: AuthService) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');

      // ----- contas -----
      if (req.method === 'POST' && (url.pathname === '/api/register' || url.pathname === '/api/login')) {
        const ip = clientIp(req);
        if (tooMany(ip)) return json(res, 429, { ok: false, error: 'Muitas tentativas. Aguarde um minuto.' } satisfies AuthResponse);
        let body: { username?: unknown; password?: unknown };
        try { body = JSON.parse((await readBody(req, 4096)).toString('utf8')); } catch { return json(res, 400, { ok: false, error: 'Pedido inválido.' }); }
        const fn = url.pathname === '/api/register' ? auth.register.bind(auth) : auth.login.bind(auth);
        const r = await fn(String(body.username ?? ''), String(body.password ?? ''));
        return r.ok
          ? json(res, 200, { ok: true, token: r.token, username: r.account.username } satisfies AuthResponse)
          : json(res, 400, { ok: false, error: r.error } satisfies AuthResponse);
      }
      if (req.method === 'POST' && url.pathname === '/api/logout') {
        const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
        if (token) await auth.logout(token);
        return json(res, 200, { ok: true });
      }

      // ----- saúde (para a hospedagem saber que o servidor está de pé) -----
      if (req.method === 'GET' && url.pathname === '/healthz') return json(res, 200, { ok: true });

      // ----- ferramenta de sprites (só desenvolvimento, só da própria máquina) -----
      if (req.method === 'POST' && url.pathname === '/dev/save-asset') {
        if (config.production || !isLocal(req)) { res.writeHead(403); return res.end('proibido'); }
        const name = url.searchParams.get('name') ?? '';
        if (!/^[a-z0-9_-]+\.(png|webp|json)$/.test(name)) { res.writeHead(400); return res.end('nome inválido'); }
        const data = await readBody(req, 64 * 1024 * 1024);
        await fs.promises.mkdir(config.assetsDir, { recursive: true });
        await fs.promises.writeFile(path.join(config.assetsDir, name), data);
        res.writeHead(200); return res.end('ok');
      }

      // ----- cliente compilado (produção). Em dev o Vite serve o cliente. -----
      if (req.method === 'GET' || req.method === 'HEAD') {
        const root = config.clientDist;
        const rel = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
        const file = path.join(root, path.normalize(rel));
        if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
        try {
          const data = await fs.promises.readFile(file);
          const hashed = file.includes(`${path.sep}assets${path.sep}`) && /-[\w-]{8,}\.\w+$/.test(file);
          res.writeHead(200, { ...SECURITY, 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
                               'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' });
          return res.end(data);
        } catch {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end(config.production ? '404' : '404 — em desenvolvimento, abra o cliente pelo Vite (npm run dev → http://localhost:5173)');
        }
      }
      res.writeHead(405); res.end();
    } catch (e) {
      console.error('[http]', e);
      if (!res.headersSent) json(res, 500, { ok: false, error: 'Erro interno.' });
    }
  });
}
