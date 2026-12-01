/**
 * customer.routes.ts - Phase 4: Customer Management API
 */
import type { FastifyInstance } from 'fastify';
import { getDb, withTransaction } from '../db/database.js';
import { randomUUID } from 'crypto';
import { normalizePhone } from '../utils/phoneHelper.js';

const INDIAN_STATES: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '25': 'Daman & Diu', '26': 'Dadra & NH', '27': 'Maharashtra', '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'A&N Islands', '36': 'Telangana', '37': 'Andhra Pradesh',
  '38': 'Ladakh', '97': 'Other Territory', '99': 'Centre Jurisdiction',
};

export async function customerRoutes(app: FastifyInstance) {
  // GET /api/customers/lookup?phone=...&name=... - Instant search for existing customer
  app.get<{ Querystring: { phone?: string; name?: string } }>('/api/customers/lookup', (req, reply) => {
    const db = getDb();
    const rawPhone = req.query.phone || '';
    const rawName = (req.query.name || '').trim();
    const normPhone = normalizePhone(rawPhone);

    let phoneMatch = null;
    if (normPhone && normPhone.length >= 7) {
      phoneMatch = db.prepare(`
        SELECT * FROM customers
        WHERE phone = ? OR phone LIKE ?
        LIMIT 1
      `).get(normPhone, `%${normPhone}%`);
    }

    let nameMatches: any[] = [];
    if (rawName && rawName.length >= 2) {
      nameMatches = db.prepare(`
        SELECT * FROM customers
        WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) OR name LIKE ?
        ORDER BY name COLLATE NOCASE
        LIMIT 5
      `).all(rawName, `%${rawName}%`);
    }

    return reply.send({ phoneMatch, nameMatches });
  });

  // GET /api/customers/search?q=:query
  app.get<{ Querystring: { q: string } }>('/api/customers/search', (req, reply) => {
    const q = (req.query.q || '').trim();
    const normQ = normalizePhone(q);
    const db = getDb();
    const rows = db.prepare(`
      SELECT c.*,
        COALESCE((
          SELECT SUM(d.grand_total - d.paid_amount)
          FROM documents d
          WHERE d.customer_phone = c.phone
            AND d.doc_type = 'INVOICE'
            AND d.payment_status IN ('UNPAID', 'PARTIAL')
        ), 0) AS outstanding_balance
      FROM customers c
      WHERE c.phone LIKE ? OR c.phone LIKE ? OR c.name LIKE ?
      ORDER BY c.name COLLATE NOCASE
      LIMIT 20
    `).all(`${q}%`, `${normQ}%`, `%${q}%`);
    return reply.send(rows);
  });

  // GET /api/customers
  app.get('/api/customers', (_req, reply) => {
    const db = getDb();
    // One grouped pass over unpaid invoices instead of a correlated subquery per customer
    const rows = db.prepare(`
      SELECT c.*, COALESCE(o.bal, 0) AS outstanding_balance
      FROM customers c
      LEFT JOIN (
        SELECT customer_phone, SUM(grand_total - paid_amount) AS bal
        FROM documents
        WHERE doc_type = 'INVOICE' AND payment_status IN ('UNPAID', 'PARTIAL')
        GROUP BY customer_phone
      ) o ON o.customer_phone = c.phone
      ORDER BY c.name COLLATE NOCASE
    `).all();
    return reply.send(rows);
  });

  // GET /api/customers/:phone
  app.get<{ Params: { phone: string } }>('/api/customers/:phone', (req, reply) => {
    const db = getDb();
    const phone = normalizePhone(req.params.phone);
    const customer = db.prepare(`
      SELECT c.*,
        COALESCE((
          SELECT SUM(d.grand_total - d.paid_amount)
          FROM documents d
          WHERE d.customer_phone = c.phone
            AND d.doc_type = 'INVOICE'
            AND d.payment_status IN ('UNPAID', 'PARTIAL')
        ), 0) AS outstanding_balance
      FROM customers c
      WHERE c.phone = ? OR c.phone = ?
    `).get(phone, req.params.phone);
    if (!customer) return reply.status(404).send({ error: 'Customer not found' });
    return reply.send(customer);
  });

  // POST /api/customers - Create or upsert
  app.post<{ Body: any }>('/api/customers', (req, reply) => {
    const db = getDb();
    const { phone: rawPhone, name, email, gstin, billing_address, state_code } = (req.body || {}) as any;
    const phone = normalizePhone(rawPhone);
    if (!phone || !name) return reply.status(400).send({ error: 'phone and name are required' });

    // Auto-derive state from GSTIN if available
    const cleanGstin = (gstin || '').trim().toUpperCase();
    const gstinPrefix = cleanGstin.length >= 2 ? cleanGstin.slice(0, 2) : '';
    const finalStateCode = state_code || (INDIAN_STATES[gstinPrefix] ? gstinPrefix : '36');

    db.prepare(`
      INSERT INTO customers (phone, name, email, gstin, billing_address, state_code)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(phone) DO UPDATE SET
        name = excluded.name, email = excluded.email, gstin = excluded.gstin,
        billing_address = excluded.billing_address, state_code = excluded.state_code,
        updated_at = CURRENT_TIMESTAMP
    `).run(phone, name, email || null, cleanGstin || null, billing_address || null, finalStateCode);
    const customer = db.prepare(`SELECT * FROM customers WHERE phone = ?`).get(phone);
    return reply.status(201).send(customer);
  });

  // PUT /api/customers/:phone
  app.put<{ Params: { phone: string }; Body: any }>('/api/customers/:phone', (req, reply) => {
    const db = getDb();
    const phone = normalizePhone(req.params.phone);
    const { name, email, gstin, billing_address, state_code } = (req.body || {}) as any;

    const cleanGstin = (gstin || '').trim().toUpperCase();
    const gstinPrefix = cleanGstin.length >= 2 ? cleanGstin.slice(0, 2) : '';
    const finalStateCode = state_code || (INDIAN_STATES[gstinPrefix] ? gstinPrefix : '36');

    db.prepare(`
      UPDATE customers SET name=?, email=?, gstin=?, billing_address=?, state_code=?, updated_at=CURRENT_TIMESTAMP
      WHERE phone=? OR phone=?
    `).run(name, email || null, cleanGstin || null, billing_address || null, finalStateCode, phone, req.params.phone);
    return reply.send(db.prepare(`SELECT * FROM customers WHERE phone = ? OR phone = ?`).get(phone, req.params.phone));
  });

  // DELETE /api/customers/:phone
  app.delete<{ Params: { phone: string } }>('/api/customers/:phone', (req, reply) => {
    const db = getDb();
    if (!db.prepare(`SELECT 1 FROM customers WHERE phone = ?`).get(req.params.phone)) {
      return reply.status(404).send({ error: 'Customer not found' });
    }
    // Deleting would detach the customer from their bills, hiding money they still owe
    const owing = db.prepare(`
      SELECT COUNT(*) AS c, COALESCE(SUM(grand_total - paid_amount), 0) AS bal FROM documents
      WHERE customer_phone = ? AND doc_type = 'INVOICE' AND payment_status IN ('UNPAID','PARTIAL')
    `).get(req.params.phone) as any;
    if (owing?.c > 0) {
      return reply.status(409).send({ error: `This customer has ${owing.c} unpaid bill(s) (₹${Number(owing.bal).toFixed(2)} due). Settle or cancel them before deleting the customer.` });
    }
    db.prepare(`DELETE FROM customers WHERE phone = ?`).run(req.params.phone);
    return reply.send({ success: true });
  });

  // GET /api/customers/:phone/invoices - Customer invoice history
  app.get<{ Params: { phone: string } }>('/api/customers/:phone/invoices', (req, reply) => {
    const db = getDb();
    const rows = db.prepare(`
      SELECT id, doc_type, doc_number, doc_date, grand_total, payment_status, paid_amount, reminder_count
      FROM documents WHERE customer_phone = ?
      ORDER BY doc_date DESC, created_at DESC
    `).all(req.params.phone);
    return reply.send(rows);
  });

  // GET /api/gstin/:gstin - Official Government GSTIN lookup proxy
  app.get<{ Params: { gstin: string } }>('/api/gstin/:gstin', async (req, reply) => {
    const gstin = (req.params.gstin || '').trim().toUpperCase();
    // Validate GSTIN format: 15-character alphanumeric (state 2 digits + PAN 10 + entity 1 + Z + check)
    if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
      return reply.status(400).send({ error: 'Invalid GSTIN format. Expected 15 characters, e.g. 36AMFPR5085F1ZS' });
    }

    // Extract state code strictly from the first 2 digits of the GSTIN
    const stateCode = gstin.slice(0, 2);
    const stateName = INDIAN_STATES[stateCode] || 'Unknown State';
    const govUrl = 'https://services.gst.gov.in/services/searchtp';

    // Only query official government website (services.gst.gov.in)
    const HEADERS: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Origin': 'https://services.gst.gov.in',
      'Referer': 'https://services.gst.gov.in/services/searchtp',
    };

    let tradeName = '';
    let legalName = '';
    let address = '';
    let status = '';
    let source = 'gst.gov.in';

    // 1. Attempt official government portal first
    try {
      const res = await fetch(
        `https://services.gst.gov.in/services/api/search/taxpayerDetails?gstin=${gstin}`,
        { headers: HEADERS, signal: AbortSignal.timeout(2000) }
      );
      const raw = await res.text();
      try {
        const json = JSON.parse(raw);
        if (json?.taxpayerInfo || json?.lgnm) {
          const info = json.taxpayerInfo || json;
          tradeName = info.tradeNam || info.trade_name || '';
          legalName = info.lgnm || info.legal_name || '';
          address = [info.pradr?.addr?.bnm, info.pradr?.addr?.st, info.pradr?.addr?.loc, info.pradr?.addr?.dst, info.pradr?.addr?.stcd]
            .filter(Boolean).join(', ');
          status = info.sts || '';
        }
      } catch {}
    } catch {}

    // 2. If government portal was challenged/timed out, fetch taxpayer details from Razorpay GST search
    if (!legalName && !tradeName) {
      try {
        const rpRes = await fetch(`https://razorpay.com/gst-number-search/${gstin}/`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
          },
          signal: AbortSignal.timeout(3500)
        });
        if (rpRes.ok) {
          const html = await rpRes.text();
          const regex = /<p[^>]*>([^<]+)<\/p>\s*<(?:h5|span|p)[^>]*>([^<]+)<\/(?:h5|span|p)>/gi;
          const data: Record<string, string> = {};
          let m: RegExpExecArray | null;
          while ((m = regex.exec(html)) !== null) {
            data[m[1].trim()] = m[2].trim();
          }
          legalName = data['Legal Name of Business'] || '';
          tradeName = data['Trade Name'] || legalName;
          status = data['GSTIN Status'] || '';
          const jurisdiction = data['State Jurisdiction details'] || '';
          if (jurisdiction) {
            address = `${jurisdiction}, ${stateName}`;
          }
          if (legalName) {
            source = 'razorpay.com';
          }
        }
      } catch {}
    }

    return reply.send({
      gstin,
      stateCode,
      stateName,
      tradeName,
      legalName,
      address,
      status,
      source,
      govUrl,
    });
  });
}

