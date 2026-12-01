/**
 * index.ts - Fastify Server Entry Point (Port 54321)
 */
import './nodeCheck.js';
import { getDb } from './db/database.js';
import { startAutoBackups } from './routes/admin.routes.js';
import { buildApp } from './app.js';

const PORT = 54321;
// Only this computer can reach ApexBill unless LAN access is switched on (set APEXBILL_HOST=0.0.0.0)
const HOST = process.env.APEXBILL_HOST || '127.0.0.1';

const app = await buildApp();

// ── Bootstrap ──────────────────────────────────────────────────────────────
try {
  // Initialize DB on startup
  getDb();
  startAutoBackups();

  await app.listen({ port: PORT, host: HOST });
  console.log(`\n  ✅  ApexBill Server running at http://localhost:${PORT}\n`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
