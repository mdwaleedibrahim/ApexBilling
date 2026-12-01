/**
 * billing.routes.ts — bills: list, read, create, edit
 */
import type { FastifyInstance } from 'fastify';
import { getDb, withTransaction } from '../db/database.js';
import { calculateInvoiceTotals } from '../services/calculation.service.js';
import { validateLineItems } from '../utils/validate.js';
import { localDateIso, localTimeIso } from '../utils/dateHelper.js';
import { deductStockForNewInvoice, reconcileStockOnEdit, restoreStockOnCancel } from '../services/stock-reconciler.service.js';
import { randomUUID } from 'crypto';
import { normalizePhone } from '../utils/phoneHelper.js';
import {
  QUERY_DOC_ITEMS, generateDocNumber, checkLossPrevention, sellerSnapshotJson, insertDocumentItems,
  validateStockLimits, ensureProductInInventory, saveCustomerIfPaymentComplete, recalcCustomerBalance,
} from '../services/document-helpers.js';

export async function billingRoutes(app: FastifyInstance) {
  // ── Documents ──────────────────────────────────────────────────────────────

  // GET /api/documents/doc-number — returns the next suggested doc number and checks if a given number exists
  app.get<{ Querystring: { type?: string; number?: string } }>(
    '/api/documents/doc-number', (req, reply) => {
      const db = getDb();
      const type = (req.query.type === 'QUOTATION' ? 'QUOTATION' : 'INVOICE') as 'INVOICE' | 'QUOTATION';
      const suggested = generateDocNumber(db, type);
      const checkNumber = req.query.number;
      let exists = false;
      if (checkNumber) {
        exists = !!db.prepare(`SELECT 1 FROM documents WHERE doc_number = ?`).get(checkNumber);
      }
      return reply.send({ suggested, exists });
    }
  );

  // GET /api/documents - list all with filters
  app.get<{ Querystring: { type?: string; status?: string; search?: string; customer_phone?: string; seller_profile_id?: string; limit?: string } }>(
    '/api/documents', (req, reply) => {
      const { type, status, search, customer_phone, seller_profile_id, limit } = req.query;
      // Item count / purchase cost are computed per returned row (correlated, uses idx_document_items_doc_id)
      // instead of aggregating every line item of every bill before LIMIT is applied.
      let sql = `SELECT d.*,
          (SELECT COUNT(*) FROM document_items di WHERE di.document_id = d.id) AS item_count,
          COALESCE((SELECT SUM(di.quantity * COALESCE(NULLIF(di.purchase_price, 0), p.purchase_price, 0))
                    FROM document_items di LEFT JOIN products p ON p.id = di.product_id
                    WHERE di.document_id = d.id), 0) AS total_purchase_cost
        FROM documents d
        WHERE 1=1`;
      const params: any[] = [];
      if (type && type !== 'undefined') { sql += ' AND d.doc_type = ?'; params.push(type); }
      if (status && status !== 'undefined') { sql += ' AND d.payment_status = ?'; params.push(status); }
      if (seller_profile_id && seller_profile_id !== 'undefined' && seller_profile_id !== 'ALL') {
        sql += ' AND d.seller_profile_id = ?';
        params.push(seller_profile_id);
      }
      if (customer_phone && customer_phone !== 'undefined') {
        sql += ' AND (d.customer_phone = ? OR d.customer_snapshot LIKE ?)';
        params.push(customer_phone, `%"phone":"${customer_phone}"%`);
      }
      if (search && search.trim() && search !== 'undefined') { sql += ' AND (d.doc_number LIKE ? OR d.customer_snapshot LIKE ?)'; params.push(`%${search.trim()}%`, `%${search.trim()}%`); }
      sql += ' ORDER BY d.doc_date DESC, d.created_at DESC';
      const safeLimit = Math.max(1, Math.min(1000, parseInt(limit || '100', 10) || 100));
      sql += ' LIMIT ?';
      params.push(safeLimit);
      return reply.send(getDb().prepare(sql).all(...params));
    }
  );


  // GET /api/documents/:id - full detail with line items
  app.get<{ Params: { id: string } }>('/api/documents/:id', (req, reply) => {
    const db = getDb();
    const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id);
    if (!doc) return reply.status(404).send({ error: 'Document not found' });
    const items = db.prepare(QUERY_DOC_ITEMS).all(req.params.id);
    return reply.send({ ...doc as any, items });
  });

  // POST /api/documents - create invoice or quotation
  app.post<{ Body: any }>('/api/documents', (req, reply) => {
    const db = getDb();
    const { doc_type = 'INVOICE', doc_date, doc_time, created_at, customer_phone, customer_snapshot, seller_profile_id, items: rawItems,
      discount_pct = 0, additional_discount = 0, payment_mode = 'CASH', payment_status = 'PAID', selected_upi_id, notes,
      terms_and_conditions, hide_tax_on_invoice = 0, hide_price_on_invoice = 0, hide_discount = 0, paid_amount = 0, partial_payment_mode,
      converting_quotation_id, qr_amount_type = 'FULL', custom_doc_number } = (req.body || {}) as any;

    { const itemErr = validateLineItems(rawItems); if (itemErr) return reply.status(400).send({ error: itemErr }); }

    const totals = calculateInvoiceTotals(rawItems, discount_pct, additional_discount);

    const lossErr = checkLossPrevention(rawItems, totals.grandTotal);
    if (lossErr) return reply.status(400).send({ error: lossErr });

    // Enforce stock restrictions if enabled
    if (doc_type === 'INVOICE' && payment_status !== 'CANCELLED') {
      const stockErr = validateStockLimits(db, totals.items);
      if (stockErr) return reply.status(400).send({ error: stockErr });
    }

    // Resolve seller profile for frozen snapshot
    let sellerProf: any = null;
    if (seller_profile_id) {
      sellerProf = db.prepare(`SELECT * FROM seller_profiles WHERE id = ?`).get(seller_profile_id);
    }
    if (!sellerProf) {
      sellerProf = db.prepare(`SELECT * FROM seller_profiles WHERE is_default = 1 LIMIT 1`).get() ||
                   db.prepare(`SELECT * FROM seller_profiles LIMIT 1`).get() ||
                   db.prepare(`SELECT * FROM seller_profile WHERE id = 1`).get();
    }
    const finalSellerProfileId = sellerProf?.id || null;
    const finalSellerSnapshot = sellerProf ? sellerSnapshotJson(sellerProf) : null;

    const id = randomUUID();
    // If a custom doc number is provided for an invoice, validate it is unique; otherwise auto-generate
    let doc_number: string;
    if (doc_type === 'INVOICE' && custom_doc_number && typeof custom_doc_number === 'string' && custom_doc_number.trim()) {
      const numCandidate = custom_doc_number.trim();
      const conflict = db.prepare(`SELECT 1 FROM documents WHERE doc_number = ?`).get(numCandidate);
      if (conflict) {
        return reply.status(409).send({ error: `An invoice with number "${numCandidate}" already exists. Please choose a different number.` });
      }
      doc_number = numCandidate;
    } else {
      doc_number = generateDocNumber(db, doc_type);
    }
    const snapshot = typeof customer_snapshot === 'string' ? customer_snapshot : JSON.stringify(customer_snapshot || {});
    const termsStr = terms_and_conditions !== undefined
      ? (typeof terms_and_conditions === 'string' ? terms_and_conditions : JSON.stringify(terms_and_conditions))
      : null;

    let finalPaidAmount = 0;
    let finalStatus = payment_status;
    if (doc_type === 'INVOICE') {
      const candidatePaid = parseFloat(paid_amount) || 0;
      if (finalStatus === 'PAID' || (candidatePaid > 0 && candidatePaid >= totals.grandTotal - 0.01)) {
        finalPaidAmount = totals.grandTotal;
        finalStatus = 'PAID';
      } else if (finalStatus === 'PARTIAL') {
        finalPaidAmount = candidatePaid;
      }
    }

    const finalDate = doc_date || localDateIso();
    const finalTime = (doc_time && String(doc_time).trim()) ? String(doc_time).trim() : localTimeIso();
    let finalCreatedAt: string | null = null;
    if (created_at) {
      const d = new Date(created_at);
      if (!isNaN(d.getTime())) {
        finalCreatedAt = d.toISOString().replace('T', ' ').slice(0, 19);
      }
    }
    if (!finalCreatedAt && doc_date) {
      const timeParts = finalTime.split(':').map(Number);
      const dateParts = finalDate.split('-').map(Number);
      const dt = new Date(dateParts[0], (dateParts[1] || 1) - 1, dateParts[2] || 1, timeParts[0] || 0, timeParts[1] || 0, timeParts[2] || 0);
      if (!isNaN(dt.getTime())) {
        finalCreatedAt = dt.toISOString().replace('T', ' ').slice(0, 19);
      }
    }

    const initialHistory = finalPaidAmount > 0 ? [{
      date: finalDate,
      amount: finalPaidAmount,
      mode: partial_payment_mode || payment_mode || 'CASH'
    }] : [];

    withTransaction(() => {
      // Ensure all items (including manual ones) exist in inventory
      for (const item of totals.items) {
        item.productId = ensureProductInInventory(db, item);
      }

      // Handle customer linking:
      // If quotation, or paid invoice, or customer details are provided, save/link customer immediately
      let finalPhone: string | null = null;
      if (doc_type === 'QUOTATION' || (doc_type === 'INVOICE' && finalStatus === 'PAID') || customer_phone) {
        finalPhone = saveCustomerIfPaymentComplete(db, null, snapshot, customer_phone);
      }

      db.prepare(`
        INSERT INTO documents (id, doc_type, doc_number, doc_date, doc_time, created_at, seller_profile_id, seller_snapshot, customer_phone, customer_snapshot,
          gross_subtotal, discount_pct, discount_amount, additional_discount, taxable_amount, cgst_total, sgst_total,
          round_off, grand_total, payment_mode, payment_status, selected_upi_id, notes, terms_and_conditions,
          hide_tax_on_invoice, hide_price_on_invoice, hide_discount, paid_amount, partial_payment_mode, payment_history, qr_amount_type)
        VALUES (?,?,?,?,?,COALESCE(?, CURRENT_TIMESTAMP),?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `).run(id, doc_type, doc_number, finalDate, finalTime, finalCreatedAt,
        finalSellerProfileId, finalSellerSnapshot,
        finalPhone, snapshot, totals.grossSubtotal, totals.discountPct, totals.discountAmount, totals.additionalDiscount,
        totals.taxableAmount, totals.cgstTotal, totals.sgstTotal, totals.roundOff, totals.grandTotal,
        payment_mode, finalStatus, selected_upi_id || null, notes || null, termsStr,
        hide_tax_on_invoice ? 1 : 0, (hide_tax_on_invoice && hide_price_on_invoice) ? 1 : 0, hide_discount ? 1 : 0, finalPaidAmount, partial_payment_mode || (finalStatus === 'PARTIAL' ? 'CASH' : null),
        JSON.stringify(initialHistory), qr_amount_type || 'FULL');

      insertDocumentItems(db, id, totals.items);

      // If converted from quotation, remove the quotation from records!
      if (converting_quotation_id) {
        db.prepare(`DELETE FROM documents WHERE id = ? AND doc_type = 'QUOTATION'`).run(converting_quotation_id);
      }

      // Deduct stock only for confirmed invoices
      if (doc_type === 'INVOICE' && payment_status !== 'CANCELLED') {
        deductStockForNewInvoice(totals.items);
      }
    });

    const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as any;
    const items = db.prepare(QUERY_DOC_ITEMS).all(id);
    // Recalc customer balance after new document
    if (doc?.customer_phone) recalcCustomerBalance(db, doc.customer_phone);
    return reply.status(201).send({ ...doc as any, items });
  });

  // PUT /api/documents/:id - edit invoice (with stock reconciliation + revision bump)
  app.put<{ Params: { id: string }; Body: any }>('/api/documents/:id', (req, reply) => {
    const db = getDb();
    const existing = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as any;
    if (!existing) return reply.status(404).send({ error: 'Document not found' });
    if (existing.payment_status === 'CANCELLED') return reply.status(400).send({ error: 'Cannot edit cancelled document' });

    const { items: rawItems, discount_pct = 0, additional_discount, payment_mode, payment_status, notes,
      terms_and_conditions, customer_phone, customer_snapshot, seller_profile_id, hide_tax_on_invoice, hide_price_on_invoice, hide_discount,
      paid_amount, partial_payment_mode, qr_amount_type, doc_date, doc_time, created_at } = (req.body || {}) as any;
    { const itemErr = validateLineItems(rawItems); if (itemErr) return reply.status(400).send({ error: itemErr }); }

    const updateDocDate = doc_date || existing.doc_date;
    const updateDocTime = (doc_time !== undefined && String(doc_time).trim()) ? String(doc_time).trim() : (existing.doc_time || localTimeIso());
    let updateCreatedAt: string | null = null;
    if (created_at) {
      const d = new Date(created_at);
      if (!isNaN(d.getTime())) updateCreatedAt = d.toISOString().replace('T', ' ').slice(0, 19);
    }
    if (!updateCreatedAt && doc_date) {
      const timeParts = updateDocTime.split(':').map(Number);
      const dateParts = updateDocDate.split('-').map(Number);
      const dt = new Date(dateParts[0], (dateParts[1] || 1) - 1, dateParts[2] || 1, timeParts[0] || 0, timeParts[1] || 0, timeParts[2] || 0);
      if (!isNaN(dt.getTime())) updateCreatedAt = dt.toISOString().replace('T', ' ').slice(0, 19);
    }

    let finalSellerProfileId = existing.seller_profile_id;
    let finalSellerSnapshot = existing.seller_snapshot;
    if (seller_profile_id && seller_profile_id !== existing.seller_profile_id) {
      const sellerProf: any = db.prepare(`SELECT * FROM seller_profiles WHERE id = ?`).get(seller_profile_id);
      if (sellerProf) {
        finalSellerProfileId = sellerProf.id;
        finalSellerSnapshot = sellerSnapshotJson(sellerProf);
      }
    }

    const finalAdditionalDiscount = additional_discount !== undefined ? (parseFloat(additional_discount) || 0) : (existing.additional_discount || 0);
    const totals = calculateInvoiceTotals(rawItems, discount_pct, finalAdditionalDiscount);
    const newStatus = payment_status || existing.payment_status;

    const lossErr = checkLossPrevention(rawItems, totals.grandTotal);
    if (lossErr) return reply.status(400).send({ error: lossErr });

    // Enforce stock restrictions if enabled
    if (existing.doc_type === 'INVOICE' && newStatus !== 'CANCELLED') {
      const stockErr = validateStockLimits(db, totals.items, req.params.id);
      if (stockErr) return reply.status(400).send({ error: stockErr });
    }

    const termsStr = terms_and_conditions !== undefined
      ? (typeof terms_and_conditions === 'string' ? terms_and_conditions : JSON.stringify(terms_and_conditions))
      : existing.terms_and_conditions;

    let finalPaidAmount = existing.paid_amount || 0;
    let finalStatus = newStatus;
    if (existing.doc_type === 'INVOICE') {
      const candidatePaid = paid_amount !== undefined ? (parseFloat(paid_amount) || 0) : (existing.paid_amount || 0);
      if (finalStatus === 'PAID' || candidatePaid >= totals.grandTotal - 0.01) {
        finalPaidAmount = totals.grandTotal;
        finalStatus = 'PAID';
      } else if (finalStatus === 'PARTIAL') {
        finalPaidAmount = candidatePaid;
      } else {
        finalPaidAmount = 0;
      }
    }

    // Payment history tracking
    let history: any[] = [];
    try {
      history = existing.payment_history ? JSON.parse(existing.payment_history) : [];
      if (!Array.isArray(history)) history = [];
    } catch {
      history = [];
    }
    if (history.length === 0 && (existing.paid_amount || 0) > 0) {
      history.push({
        date: existing.doc_date,
        amount: existing.paid_amount || 0,
        mode: existing.partial_payment_mode || existing.payment_mode || 'CASH'
      });
    }
    if (finalPaidAmount > (existing.paid_amount || 0)) {
      const delta = Math.round((finalPaidAmount - (existing.paid_amount || 0)) * 100) / 100;
      history.push({
        date: localDateIso(),
        amount: delta,
        mode: partial_payment_mode || payment_mode || existing.partial_payment_mode || 'CASH'
      });
    }

    withTransaction(() => {
      // Ensure all items (including manual ones) exist in inventory
      for (const item of totals.items) {
        item.productId = ensureProductInInventory(db, item);
      }

      // Reconcile stock if it's an invoice
      if (existing.doc_type === 'INVOICE') {
        reconcileStockOnEdit(req.params.id, totals.items.map((i: any) => ({ productId: i.productId, quantity: i.quantity })));
      }

      let finalPhone = customer_phone || existing.customer_phone;
      if (existing.doc_type === 'QUOTATION' || (existing.doc_type === 'INVOICE' && finalStatus === 'PAID') || finalPhone) {
        finalPhone = saveCustomerIfPaymentComplete(db, null, customer_snapshot || existing.customer_snapshot, finalPhone);
      }

      const finalHideTax = hide_tax_on_invoice !== undefined ? (hide_tax_on_invoice ? 1 : 0) : (existing.hide_tax_on_invoice || 0);
      const finalHidePrice = finalHideTax ? (hide_price_on_invoice !== undefined ? (hide_price_on_invoice ? 1 : 0) : (existing.hide_price_on_invoice || 0)) : 0;
      const finalHideDiscount = hide_discount !== undefined ? (hide_discount ? 1 : 0) : (existing.hide_discount || 0);

      db.prepare(`
        UPDATE documents SET doc_date=?, doc_time=?, created_at=COALESCE(?, created_at), seller_profile_id=?, seller_snapshot=?, customer_phone=?, customer_snapshot=?, gross_subtotal=?, discount_pct=?,
          discount_amount=?, additional_discount=?, taxable_amount=?, cgst_total=?, sgst_total=?, round_off=?, grand_total=?,
          payment_mode=?, payment_status=?, notes=?, terms_and_conditions=?, hide_tax_on_invoice=?, hide_price_on_invoice=?, hide_discount=?,
          paid_amount=?, partial_payment_mode=?, payment_history=?, qr_amount_type=?, revision_number=revision_number+1, updated_at=CURRENT_TIMESTAMP
        WHERE id=?
      `).run(updateDocDate, updateDocTime, updateCreatedAt, finalSellerProfileId, finalSellerSnapshot, finalPhone,
        typeof customer_snapshot === 'string' ? customer_snapshot : JSON.stringify(customer_snapshot || JSON.parse(existing.customer_snapshot)),
        totals.grossSubtotal, totals.discountPct, totals.discountAmount, totals.additionalDiscount, totals.taxableAmount,
        totals.cgstTotal, totals.sgstTotal, totals.roundOff, totals.grandTotal,
        payment_mode || existing.payment_mode, finalStatus,
        notes ?? existing.notes, termsStr, finalHideTax, finalHidePrice, finalHideDiscount,
        finalPaidAmount, partial_payment_mode !== undefined ? partial_payment_mode : existing.partial_payment_mode,
        JSON.stringify(history), qr_amount_type || 'DELTA', req.params.id);

      db.prepare(`DELETE FROM document_items WHERE document_id = ?`).run(req.params.id);
      insertDocumentItems(db, req.params.id, totals.items);
    });

    const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as any;
    const items = db.prepare(QUERY_DOC_ITEMS).all(req.params.id);
    // Recalc customer balance after edit
    if (doc?.customer_phone) recalcCustomerBalance(db, doc.customer_phone);
    return reply.send({ ...doc as any, items });
  });
}
