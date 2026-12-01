/**
 * app.ts - builds the Fastify app (plugins + routes) without starting a server, so tests can use app.inject().
 */
import { HttpError } from './utils/validate.js';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import staticPlugin from '@fastify/static';
import path from 'path';
import { fileURLToPath } from 'url';
import { billingRoutes } from './routes/billing.routes.js';
import { documentLifecycleRoutes } from './routes/document-lifecycle.routes.js';
import { posRoutes } from './routes/pos.routes.js';
import { customerRoutes } from './routes/customer.routes.js';
import { inventoryRoutes } from './routes/inventory.routes.js';
import { dashboardRoutes } from './routes/dashboard.routes.js';
import { settingsRoutes } from './routes/settings.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { whatsappRoutes } from './routes/whatsapp.routes.js';
import { pdfRoutes } from './routes/pdf.routes.js';
import { authRoutes } from './routes/auth.routes.js';
import { isPinSet, isSessionValid, sessionFromCookie } from './services/auth.service.js';


const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function buildApp(opts: { logger?: boolean } = {}) {
  const app = Fastify({
    logger: opts.logger === false ? false : { level: 'info' },
    bodyLimit: 52428800, // 50MB to support large backups and product CSV imports
  });

  // ── Plugins ────────────────────────────────────────────────────────────────
  // CORS: support local loopback (IPv4/IPv6) and LAN/desktop origins smoothly
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      try {
        const parsed = new URL(origin);
        const h = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
        if (
          h === 'localhost' ||
          h === '127.0.0.1' ||
          h === '::1' ||
          h.startsWith('127.') ||
          h.startsWith('192.168.') ||
          h.startsWith('10.') ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
          h.endsWith('.local')
        ) {
          return cb(null, true);
        }
      } catch {}
      // Any other website (e.g. a page open in the same browser) must not be able to call the API
      return cb(null, false);
    },
    credentials: true,
  });

  // Friendly, consistent errors: log the detail, never show raw SQL or stack text to the user
  app.setErrorHandler((err: any, req, reply) => {
    const msg = String(err?.message || '');
    if (err instanceof HttpError) return reply.status(err.statusCode).send({ error: err.message });
    if (err?.statusCode && err.statusCode < 500) {
      // Fastify's own client errors (bad JSON, body too large, ...)
      return reply.status(err.statusCode).send({ error: err.statusCode === 413 ? 'The request is too large.' : 'The request could not be understood.' });
    }
    req.log.error({ err }, 'request failed');
    if (/UNIQUE constraint/i.test(msg)) return reply.status(409).send({ error: 'That record already exists.' });
    if (/FOREIGN KEY constraint/i.test(msg)) return reply.status(409).send({ error: 'This record is used by other records and cannot be changed or deleted.' });
    if (/NOT NULL constraint|CHECK constraint|cannot be bound|ERR_INVALID_ARG/i.test(msg)) return reply.status(400).send({ error: 'Some required information is missing or invalid.' });
    if (/database is locked|SQLITE_BUSY/i.test(msg)) return reply.status(503).send({ error: 'The database is busy. Please try again.' });
    return reply.status(500).send({ error: 'Something went wrong. Please try again.' });
  });

  // Serve built React app from server/public
  const publicDir = path.join(__dirname, '..', 'public');
  await app.register(staticPlugin, { root: publicDir, prefix: '/' });

  // ── PIN guard: while a PIN is set, every API call needs a logged-in session ──
  // Open: health check (launcher), auth routes, and the single-use print-job fetch made by the server's own headless browser.
  app.addHook('onRequest', async (req, reply) => {
    if (req.method === 'OPTIONS') return;
    const url = req.url.split('?')[0];
    if (!url.startsWith('/api/')) return;
    if (url === '/api/health' || url.startsWith('/api/auth/') || url.startsWith('/api/pdf/job/')) return;
    if (!isPinSet()) return;
    if (isSessionValid(sessionFromCookie(req.headers.cookie))) return;
    return reply.status(401).send({ error: 'PIN required', code: 'LOCKED' });
  });

  // ── API Routes ─────────────────────────────────────────────────────────────
  await app.register(authRoutes);
  await app.register(billingRoutes);
  await app.register(documentLifecycleRoutes);
  await app.register(posRoutes);
  await app.register(customerRoutes);
  await app.register(inventoryRoutes);
  await app.register(dashboardRoutes);
  await app.register(whatsappRoutes);
  await app.register(pdfRoutes);
  await app.register(settingsRoutes);
  await app.register(adminRoutes);
  await app.register(analyticsRoutes);

  // Health check
  app.get('/api/health', () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  // SPA fallback — serve index.html for all unmatched routes
  app.setNotFoundHandler((_req, reply) => {
    reply.sendFile('index.html');
  });

  return app;
}
