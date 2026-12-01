/**
 * pos.routes.ts — POS memory slots (parked carts)
 */
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db/database.js';

export async function posRoutes(app: FastifyInstance) {
  // ── POS Memory Slots ───────────────────────────────────────────────────────

  // GET /api/pos/slots - all 5 slots
  app.get('/api/pos/slots', (_req, reply) => {
    return reply.send(getDb().prepare(`SELECT * FROM pos_memory_slots ORDER BY slot_id`).all());
  });

  // PUT /api/pos/slots/:slotId - save cart state
  app.put<{ Params: { slotId: string }; Body: { cart_state: any; slot_label?: string } }>(
    '/api/pos/slots/:slotId', (req, reply) => {
      const slotId = parseInt(req.params.slotId);
      if (slotId < 1 || slotId > 5) return reply.status(400).send({ error: 'slot_id must be 1-5' });
      const cartJson = typeof req.body.cart_state === 'string' ? req.body.cart_state : JSON.stringify(req.body.cart_state);
      getDb().prepare(`
        UPDATE pos_memory_slots SET cart_state=?, slot_label=COALESCE(?,slot_label), updated_at=CURRENT_TIMESTAMP WHERE slot_id=?
      `).run(cartJson, req.body.slot_label || null, slotId);
      return reply.send({ success: true });
    }
  );
}
