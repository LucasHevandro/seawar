// API HTTP (contas), arquivos estáticos em produção e a ferramenta de sprites em desenvolvimento.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AuthResponse } from '@seawar/shared';
import type { AuthResult, AuthService } from '../auth.ts';
import { config } from '../config.ts';
import { Limiter, clientIp } from './ip.ts';
import { sendFile } from './static.ts';

// limite de tentativas de login, cadastro e recuperação por endereço
const attempts = new Limiter(10, 60_000), signups = new Limiter(20, 3_600_000);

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

/** Cabeçalhos de segurança das páginas e arquivos do cliente. */
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // só o próprio jogo: nenhum código, imagem ou conexão de fora
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
} as const;
/** Quem chegou por HTTPS volta sempre por HTTPS. */
const HSTS = { 'Strict-Transport-Security': 'max-age=15552000' } as const;

// a ferramenta de sprites olha o endereço da conexão, nunca X-Forwarded-For (que qualquer um pode mandar)
const isLocal = (req: http.IncomingMessage) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');

const ACCOUNT_API = new Set(['/api/register', '/api/login', '/api/recover', '/api/password', '/api/recovery']);

export function createHttpServer(auth: AuthService) {
  return http.createServer(async (req, res) => {
    try {
      let url: URL;
      try { url = new URL(req.url ?? '/', 'http://localhost'); } catch { res.writeHead(400); return res.end('endereço inválido'); }

      // ----- contas -----
      if (req.method === 'POST' && ACCOUNT_API.has(url.pathname)) {
        if (attempts.hit(clientIp(req))) return json(res, 429, { ok: false, error: 'Muitas tentativas. Aguarde um minuto.' } satisfies AuthResponse);
        let body: Record<string, unknown> | null = null;
        try { body = JSON.parse((await readBody(req, 4096)).toString('utf8')); } catch { /* recusado abaixo */ }
        if (!body || typeof body !== 'object') return json(res, 400, { ok: false, error: 'Pedido inválido.' });
        const text = (k: string) => (typeof body[k] === 'string' ? body[k] : '');
        const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
        if (url.pathname === '/api/password') {
          const r = await auth.changePassword(token, text('current'), text('password'));
          return r.ok ? json(res, 200, { ok: true }) : json(res, 400, r);
        }
        if (url.pathname === '/api/recovery') {
          const r = await auth.renewRecovery(token, text('current'));
          return json(res, r.ok ? 200 : 400, r);
        }
        if (url.pathname === '/api/register' && signups.blocked(clientIp(req))) return json(res, 429, { ok: false, error: 'Muitas contas criadas daqui. Tente mais tarde.' } satisfies AuthResponse);
        const r: AuthResult = url.pathname === '/api/register' ? await auth.register(text('username'), text('password'))
          : url.pathname === '/api/recover' ? await auth.recover(text('username'), text('code'), text('password')) : await auth.login(text('username'), text('password'));
        if (r.ok && url.pathname === '/api/register') signups.hit(clientIp(req));
        return r.ok
          ? json(res, 200, { ok: true, token: r.token, username: r.account.username, ...(r.recovery ? { recovery: r.recovery } : {}) } satisfies AuthResponse)
          : json(res, 400, { ok: false, error: r.error } satisfies AuthResponse);
      }
      if (req.method === 'POST' && url.pathname === '/api/logout') {
        const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
        if (token) await auth.logout(token);
        return json(res, 200, { ok: true });
      }

      if (req.method === 'POST' && url.pathname === '/api/logout-others') {
        const ok = await auth.logoutOthers((req.headers.authorization ?? '').replace(/^Bearer /, ''));
        return json(res, ok ? 200 : 400, ok ? { ok } : { ok, error: 'Sessão inválida ou expirada. Entre de novo.' });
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
        let rel = '/index.html';
        try { if (url.pathname !== '/') rel = decodeURIComponent(url.pathname); } catch { rel = '\0'; }
        if (rel.includes('\0')) { res.writeHead(400, SECURITY); return res.end('endereço inválido'); }
        const headers = config.trustProxy && req.headers['x-forwarded-proto'] === 'https' ? { ...SECURITY, ...HSTS } : SECURITY;
        const file = path.join(root, path.normalize(rel));
        if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
        if (await sendFile(req, res, file, url.searchParams.has('v'), headers)) return;
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(config.production ? '404' : '404 — em desenvolvimento, abra o cliente pelo Vite (npm run dev → http://localhost:5173)');
      }
      res.writeHead(405); res.end();
    } catch (e) {
      console.error('[http]', e);
      if (!res.headersSent) json(res, 500, { ok: false, error: 'Erro interno.' });
    }
  });
}
