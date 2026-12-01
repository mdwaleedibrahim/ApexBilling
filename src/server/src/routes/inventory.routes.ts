/**
 * inventory.routes.ts - Phase 3: Inventory CRUD + CSV Import
 */
import { validateProduct } from '../utils/validate.js';
import { localDateIso } from '../utils/dateHelper.js';
import type { FastifyInstance } from 'fastify';
import { getDb, withTransaction } from '../db/database.js';
import { parseCsvText, upsertProducts, generateInventoryCsv } from '../services/csv-importer.service.js';
import { randomUUID } from 'crypto';

export async function inventoryRoutes(app: FastifyInstance) {
  // GET /api/inventory - list all products
  app.get('/api/inventory', (_req, reply) => {
    const rows = getDb().prepare(`SELECT * FROM products ORDER BY name COLLATE NOCASE`).all();
    return reply.send(rows);
  });

  // GET /api/inventory/search?q=
  app.get<{ Querystring: { q: string } }>('/api/inventory/search', (req, reply) => {
    const q = (req.query.q || '').trim();
    const rows = getDb().prepare(`
      SELECT * FROM products WHERE sku LIKE ? OR name LIKE ?
      ORDER BY name COLLATE NOCASE LIMIT 30
    `).all(`${q}%`, `%${q}%`);
    return reply.send(rows);
  });

  // GET /api/inventory/:id
  app.get<{ Params: { id: string } }>('/api/inventory/:id', (req, reply) => {
    const p = getDb().prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id);
    if (!p) return reply.status(404).send({ error: 'Product not found' });
    return reply.send(p);
  });

  // POST /api/inventory - create product
  app.post<{ Body: any }>('/api/inventory', (req, reply) => {
    const db = getDb();
    const v = validateProduct(req.body);
    if ('error' in v) return reply.status(400).send({ error: v.error });
    const p = v.value;
    if (db.prepare(`SELECT 1 FROM products WHERE sku = ?`).get(p.sku)) {
      return reply.status(409).send({ error: `A product with SKU "${p.sku}" already exists.` });
    }
    const id = randomUUID();
    db.prepare(`
      INSERT INTO products (id, sku, name, hsn_sac, unit, purchase_price, selling_price, mrp, tax_rate, stock_qty)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, p.sku, p.name, p.hsn_sac, p.unit, p.purchase_price, p.selling_price, p.mrp, p.tax_rate, p.stock_qty);
    return reply.status(201).send(db.prepare(`SELECT * FROM products WHERE id = ?`).get(id));
  });

  // PUT /api/inventory/:id - update product
  app.put<{ Params: { id: string }; Body: any }>('/api/inventory/:id', (req, reply) => {
    const db = getDb();
    if (!db.prepare(`SELECT 1 FROM products WHERE id = ?`).get(req.params.id)) {
      return reply.status(404).send({ error: 'Product not found' });
    }
    const v = validateProduct(req.body);
    if ('error' in v) return reply.status(400).send({ error: v.error });
    const p = v.value;
    if (db.prepare(`SELECT 1 FROM products WHERE sku = ? AND id != ?`).get(p.sku, req.params.id)) {
      return reply.status(409).send({ error: `Another product already uses SKU "${p.sku}".` });
    }
    db.prepare(`
      UPDATE products SET sku=?, name=?, hsn_sac=?, unit=?, purchase_price=?, selling_price=?, mrp=?, tax_rate=?, stock_qty=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(p.sku, p.name, p.hsn_sac, p.unit, p.purchase_price, p.selling_price, p.mrp, p.tax_rate, p.stock_qty, req.params.id);
    return reply.send(db.prepare(`SELECT * FROM products WHERE id = ?`).get(req.params.id));
  });

  // DELETE /api/inventory/:id
  app.delete<{ Params: { id: string } }>('/api/inventory/:id', (req, reply) => {
    const db = getDb();
    if (!db.prepare(`SELECT 1 FROM products WHERE id = ?`).get(req.params.id)) {
      return reply.status(404).send({ error: 'Product not found' });
    }
    // Saved bills keep their own copy of the name, SKU and prices; only the link to the product is cleared
    db.prepare(`DELETE FROM products WHERE id = ?`).run(req.params.id);
    return reply.send({ success: true });
  });

  // GET /api/inventory/export-csv - export inventory as CSV
  app.get('/api/inventory/export-csv', (_req, reply) => {
    const csv = generateInventoryCsv();
    const today = localDateIso();
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="inventory-export-${today}.csv"`)
      .send(csv);
  });

  // POST /api/inventory/import-csv - CSV batch import
  app.post<{ Body: { csv: string; stock_mode?: 'replace' | 'add' } }>('/api/inventory/import-csv', (req, reply) => {
    const { csv, stock_mode } = req.body || {};
    if (!csv) return reply.status(400).send({ error: 'csv field required' });
    const { rows, errors: parseErrors } = parseCsvText(csv);
    const result = upsertProducts(rows, stock_mode || 'replace');
    result.errors.push(...parseErrors);
    return reply.send(result);
  });
}
