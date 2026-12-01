/**
 * document-lifecycle.routes.ts — cancel, payment status, reminders, quotation conversion, delete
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

export async function documentLifecycleRoutes(app: FastifyInstance) {
  // PATCH /api/documents/:id/cancel
  app.patch<{ Params: { id: string } }>('/api/documents/:id/cancel', (req, reply) => {
    const db = getDb();
    const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as any;
    if (!doc) return reply.status(404).send({ error: 'Document not found' });
    if (doc.payment_status === 'CANCELLED') return reply.send({ message: 'Already cancelled' });
    withTransaction(() => {
      if (doc.doc_type === 'INVOICE') restoreStockOnCancel(req.params.id);
      db.prepare(`UPDATE documents SET payment_status='CANCELLED', updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(req.params.id);
    });
    // Recalc customer balance after cancel
    if (doc.customer_phone) recalcCustomerBalance(db, doc.customer_phone);
    return reply.send({ success: true });
  });

  // PATCH /api/documents/:id/status
  app.patch<{ Params: { id: string }; Body: { payment_status: string; payment_mode?: string; paid_amount?: number; partial_payment_mode?: string } }>(
    '/api/documents/:id/status', (req, reply) => {
      const { payment_status, payment_mode, paid_amount, partial_payment_mode } = req.body;
      const db = getDb();
      const existing = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as any;
      if (!existing) return reply.status(404).send({ error: 'Document not found' });
      // Cancelling restores stock, so it must go through the cancel endpoint; cancelled bills are frozen.
      if (existing.payment_status === 'CANCELLED') return reply.status(400).send({ error: 'Cannot change a cancelled document' });
      if (payment_status === 'CANCELLED') return reply.status(400).send({ error: 'Use the cancel action to cancel a document' });

      withTransaction(() => {
        let finalPaid = existing.paid_amount || 0;
        let finalStatus = payment_status;
        if (finalStatus === 'PAID') {
          finalPaid = existing.grand_total;
          saveCustomerIfPaymentComplete(db, req.params.id, existing.customer_snapshot, existing.customer_phone);
        } else if (finalStatus === 'PARTIAL' && paid_amount !== undefined) {
          finalPaid = parseFloat(paid_amount as any) || 0;
          if (finalPaid >= existing.grand_total - 0.01) {
            finalPaid = existing.grand_total;
            finalStatus = 'PAID';
            saveCustomerIfPaymentComplete(db, req.params.id, existing.customer_snapshot, existing.customer_phone);
          }
        }

        let history: any[] = [];
        try {
          history = existing.payment_history ? JSON.parse(existing.payment_history) : [];
          if (!Array.isArray(history)) history = [];
        } catch { history = []; }
        if (history.length === 0 && (existing.paid_amount || 0) > 0) {
          history.push({ date: existing.doc_date, amount: existing.paid_amount || 0, mode: existing.partial_payment_mode || existing.payment_mode || 'CASH' });
        }
        if (finalPaid > (existing.paid_amount || 0)) {
          const delta = Math.round((finalPaid - (existing.paid_amount || 0)) * 100) / 100;
          history.push({ date: localDateIso(), amount: delta, mode: partial_payment_mode || payment_mode || 'CASH' });
        }

        db.prepare(`UPDATE documents SET payment_status=?, payment_mode=COALESCE(?,payment_mode), paid_amount=?, partial_payment_mode=COALESCE(?,partial_payment_mode), payment_history=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
          .run(finalStatus, payment_mode || null, finalPaid, partial_payment_mode || null, JSON.stringify(history), req.params.id);
      });
      // Recalc customer balance after status patch
      if (existing.customer_phone) recalcCustomerBalance(db, existing.customer_phone);
      return reply.send(db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id));
    }
  );

  // POST /api/documents/:id/reminder - Increment and record payment reminder count
  app.post<{ Params: { id: string } }>('/api/documents/:id/reminder', (req, reply) => {
    const db = getDb();
    const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as any;
    if (!doc) return reply.status(404).send({ error: 'Document not found' });
    const currentCount = Number(doc.reminder_count) || 0;
    const nextCount = currentCount + 1;
    db.prepare(`UPDATE documents SET reminder_count = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(nextCount, req.params.id);
    const updated = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as any;
    return reply.send({ success: true, reminder_count: nextCount, doc: updated });
  });

  // POST /api/documents/:id/convert - Convert Quotation to Invoice
  app.post<{ Params: { id: string }; Body: { payment_mode?: string; payment_status?: string; paid_amount?: number; partial_payment_mode?: string } }>(
    '/api/documents/:id/convert', (req, reply) => {
      const db = getDb();
      const quo: any = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id);
      if (!quo) return reply.status(404).send({ error: 'Quotation not found' });
      if (quo.doc_type !== 'QUOTATION') return reply.status(400).send({ error: 'Document is not a quotation' });

      const items: any[] = db.prepare(QUERY_DOC_ITEMS).all(req.params.id) as any[];
      const payment_mode = req.body?.payment_mode || 'CASH';
      const payment_status = req.body?.payment_status || 'PAID';
      const paid_amount = req.body?.paid_amount !== undefined ? req.body.paid_amount : (payment_status === 'PAID' ? quo.grand_total : 0);
      const partial_payment_mode = req.body?.partial_payment_mode || (payment_status === 'PARTIAL' ? 'CASH' : null);

      // Enforce stock restrictions if enabled
      if (payment_status !== 'CANCELLED') {
        const stockErr = validateStockLimits(db, items.map(i => ({ productId: i.product_id, quantity: i.quantity })));
        if (stockErr) return reply.status(400).send({ error: stockErr });
      }

      const invoiceId = randomUUID();
      const invoiceNum = generateDocNumber(db, 'INVOICE');

      withTransaction(() => {
        deductStockForNewInvoice(items.map(i => ({
          productId: i.product_id,
          quantity: i.quantity,
          productName: i.product_name
        })));

        let finalPhone = quo.customer_phone;
        if (payment_status === 'PAID') {
          finalPhone = saveCustomerIfPaymentComplete(db, null, quo.customer_snapshot, quo.customer_phone);
        } else if (finalPhone) {
          const exists = db.prepare('SELECT phone FROM customers WHERE phone = ?').get(finalPhone);
          if (!exists) finalPhone = null;
        }

        db.prepare(`
          INSERT INTO documents (
            id, doc_type, doc_number, parent_doc_id, revision_number, doc_date,
            seller_profile_id, seller_snapshot, customer_phone, customer_snapshot, gross_subtotal, discount_pct, discount_amount, additional_discount,
            taxable_amount, cgst_total, sgst_total, round_off, grand_total,
            payment_mode, payment_status, selected_upi_id, notes, terms_and_conditions, hide_tax_on_invoice, hide_price_on_invoice, hide_discount,
            paid_amount, partial_payment_mode
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `).run(
          invoiceId, 'INVOICE', invoiceNum, null, 1, localDateIso(),
          quo.seller_profile_id || null, quo.seller_snapshot || null,
          finalPhone, quo.customer_snapshot, quo.gross_subtotal, quo.discount_pct, quo.discount_amount, quo.additional_discount || 0,
          quo.taxable_amount, quo.cgst_total, quo.sgst_total, quo.round_off, quo.grand_total,
          payment_mode, payment_status, quo.selected_upi_id, quo.notes, quo.terms_and_conditions || null, quo.hide_tax_on_invoice || 0,
          (quo.hide_tax_on_invoice && quo.hide_price_on_invoice) ? 1 : 0, quo.hide_discount || 0,
          paid_amount, partial_payment_mode
        );

        const insertItem = db.prepare(`
          INSERT INTO document_items (id, document_id, product_id, sku, product_name, hsn_sac, unit, quantity, unit_price, mrp,
            gross_amount, taxable_value, gst_rate, cgst_rate, cgst_amount, sgst_rate, sgst_amount, total_amount, purchase_price)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `);

        for (const item of items) {
          insertItem.run(
            randomUUID(), invoiceId, item.product_id, item.sku || null, item.product_name, item.hsn_sac, item.unit || 'PCS',
            item.quantity, item.unit_price, item.mrp || 0, item.gross_amount, item.taxable_value,
            item.gst_rate, item.cgst_rate, item.cgst_amount, item.sgst_rate, item.sgst_amount, item.total_amount,
            item.purchase_price || 0
          );
        }

        // Delete the quotation from records so it is removed
        db.prepare(`DELETE FROM documents WHERE id = ?`).run(quo.id);
      });

      const newInvoice = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(invoiceId) as any;
      const newItems = db.prepare(QUERY_DOC_ITEMS).all(invoiceId);
      // Recalc customer balance after quotation-to-invoice conversion
      if (newInvoice?.customer_phone) recalcCustomerBalance(db, newInvoice.customer_phone);
      return reply.status(201).send({ ...newInvoice as any, items: newItems });
    }
  );

  // DELETE /api/documents/:id - Delete quotation or document
  app.delete<{ Params: { id: string } }>('/api/documents/:id', (req, reply) => {
    const db = getDb();
    const doc = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as any;
    if (!doc) return reply.status(404).send({ error: 'Document not found' });
    withTransaction(() => {
      if (doc.doc_type === 'INVOICE' && doc.payment_status !== 'CANCELLED') {
        restoreStockOnCancel(req.params.id);
      }
      db.prepare(`DELETE FROM documents WHERE id = ?`).run(req.params.id);
    });
    // Deleting an unpaid/partial invoice must also reduce the customer's outstanding balance
    if (doc.customer_phone) recalcCustomerBalance(db, doc.customer_phone);
    return reply.send({ success: true });
  });
}
