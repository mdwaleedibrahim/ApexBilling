/**
 * document-helpers.ts — shared building blocks for the bill routes: numbering, validation of stock/loss,
 * seller snapshot, line-item insert, customer linking and balance recalculation.
 */
import { randomUUID } from 'crypto';
import { getDb } from '../db/database.js';
import { normalizePhone } from '../utils/phoneHelper.js';

/** Line items of a bill, with the SKU filled in from the product when the line has none. */
export const QUERY_DOC_ITEMS = `
  SELECT di.*,
    COALESCE(
      NULLIF(di.sku, ''),
      p.sku,
      (SELECT p2.sku FROM products p2 WHERE LOWER(TRIM(p2.name)) = LOWER(TRIM(di.product_name)) LIMIT 1),
      ''
    ) as sku
  FROM document_items di
  LEFT JOIN products p ON di.product_id = p.id
  WHERE di.document_id = ?
  ORDER BY di.rowid
`;

export function generateDocNumber(db: any, type: 'INVOICE' | 'QUOTATION', prefix = 'INV', qprefix = 'QUO'): string {
  const p = type === 'INVOICE' ? prefix : qprefix;
  const year = new Date().getFullYear();
  const pattern = `${p}-${year}-%`;
  const existingNumbers = db.prepare(`SELECT doc_number FROM documents WHERE doc_number LIKE ?`).all(pattern) as Array<{ doc_number: string }>;
  let maxSeq = 0;
  for (const row of existingNumbers) {
    const parts = row.doc_number.split('-');
    if (parts.length >= 3) {
      const seq = parseInt(parts[2], 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  let nextSeq = maxSeq + 1;
  let candidate = `${p}-${year}-${String(nextSeq).padStart(4, '0')}`;
  while (db.prepare(`SELECT 1 FROM documents WHERE doc_number = ?`).get(candidate)) {
    nextSeq++;
    candidate = `${p}-${year}-${String(nextSeq).padStart(4, '0')}`;
  }
  return candidate;
}

/** Loss prevention: the bill total may not fall below the purchase cost of what is sold. */
export function checkLossPrevention(rawItems: any[], grandTotal: number): string | null {
  let totalPurchaseCost = 0;
  for (const item of rawItems) {
    const pp = parseFloat(item.purchasePrice || 0);
    const qty = parseFloat(item.quantity || 0);
    if (pp > 0 && qty > 0) totalPurchaseCost += pp * qty;
  }
  if (totalPurchaseCost > 0 && grandTotal < totalPurchaseCost - 0.01) {
    return `Discounts cannot exceed allowable limit: Grand total (₹${grandTotal.toFixed(2)}) is lower than total purchase cost (₹${totalPurchaseCost.toFixed(2)}). Loss is not allowed.`;
  }
  return null;
}

/** Frozen copy of the seller's details stored on each bill, so later profile edits never change old bills. */
export function sellerSnapshotJson(p: any): string {
  return JSON.stringify({
    id: p.id,
    business_name: p.business_name,
    trade_name: p.trade_name || null,
    gstin: p.gstin,
    pan: p.pan || null,
    phone: p.phone,
    email: p.email || null,
    address_line1: p.address_line1,
    address_line2: p.address_line2 || null,
    city: p.city,
    state_code: p.state_code,
    pincode: p.pincode,
    bank_name: p.bank_name || null,
    bank_account_no: p.bank_account_no || null,
    bank_ifsc: p.bank_ifsc || null,
    bank_branch: p.bank_branch || null,
    active_upi_id: p.active_upi_id || null,
  });
}

/** Writes the calculated line items of a bill (shared by create and edit). */
export function insertDocumentItems(db: any, docId: string, items: any[]): void {
  const insertItem = db.prepare(`
    INSERT INTO document_items (id, document_id, product_id, sku, product_name, hsn_sac, unit, quantity, unit_price, mrp,
      gross_amount, taxable_value, gst_rate, cgst_rate, cgst_amount, sgst_rate, sgst_amount, total_amount, purchase_price)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  for (const item of items) {
    let itemSku = item.sku;
    if (!itemSku && item.productId) {
      const prod: any = db.prepare(`SELECT sku FROM products WHERE id = ?`).get(item.productId);
      if (prod?.sku) itemSku = prod.sku;
    }
    if (!itemSku && item.productName) {
      const prod: any = db.prepare(`SELECT sku FROM products WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1`).get(item.productName);
      if (prod?.sku) itemSku = prod.sku;
    }
    insertItem.run(
      randomUUID(), docId, item.productId || null, itemSku || null, item.productName || 'Unnamed Item',
      item.hsnSac || null, item.unit || 'PCS',
      Number(item.quantity) || 0, Number(item.unitPrice) || 0, Number(item.mrp) || 0,
      Number(item.grossAmount) || 0, Number(item.taxableValue) || 0, Number(item.gstRate) || 0,
      Number(item.cgstRate) || 0, Number(item.cgstAmount) || 0, Number(item.sgstRate) || 0, Number(item.sgstAmount) || 0,
      Number(item.totalAmount) || 0, Number(item.purchasePrice) || 0,
    );
  }
}

export function validateStockLimits(db: any, rawItems: any[], existingDocId: string | null = null): string | null {
  const profile = db.prepare(`SELECT restrict_sales_to_stock_qty FROM seller_profile WHERE id = 1`).get() as any;
  if (!profile?.restrict_sales_to_stock_qty) return null;

  const newQuantities: Record<string, number> = {};
  for (const item of rawItems) {
    if (item.productId) {
      newQuantities[item.productId] = (newQuantities[item.productId] || 0) + item.quantity;
    }
  }

  const oldQuantities: Record<string, number> = {};
  if (existingDocId) {
    const oldItems = db.prepare(`SELECT product_id, quantity FROM document_items WHERE document_id = ?`).all(existingDocId) as any[];
    for (const item of oldItems) {
      if (item.product_id) {
        oldQuantities[item.product_id] = (oldQuantities[item.product_id] || 0) + item.quantity;
      }
    }
  }

  for (const [prodId, newQty] of Object.entries(newQuantities)) {
    const oldQty = oldQuantities[prodId] || 0;
    if (newQty > oldQty) {
      const netRequired = newQty - oldQty;
      const prod = db.prepare(`SELECT name, stock_qty FROM products WHERE id = ?`).get(prodId) as any;
      if (prod && netRequired > prod.stock_qty) {
        return `Cannot sell ${newQty} units of "${prod.name}" (Only ${prod.stock_qty} available in stock)`;
      }
    }
  }
  return null;
}

export function ensureProductInInventory(db: any, item: any): string {
  if (item.productId) {
    const existing = db.prepare(`SELECT id FROM products WHERE id = ?`).get(item.productId);
    if (existing) return item.productId;
  }
  const byName = db.prepare(`SELECT id FROM products WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))`).get(item.productName) as any;
  if (byName) {
    return byName.id;
  }
  const id = randomUUID();
  const sku = 'SKU-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 1000);
  db.prepare(`
    INSERT INTO products (id, sku, name, hsn_sac, unit, purchase_price, selling_price, mrp, tax_rate, stock_qty)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    sku,
    item.productName.trim(),
    item.hsnSac || null,
    item.unit || 'PCS',
    item.purchasePrice || 0,
    item.unitPrice || 0,
    item.mrp || 0,
    item.gstRate ?? 18,
    item.quantity || 0
  );
  return id;
}

export function saveCustomerIfPaymentComplete(db: any, docId: string | null, customerSnapshot: any, customerPhone?: string | null): string | null {
  let snap: any = {};
  try {
    snap = typeof customerSnapshot === 'string' ? JSON.parse(customerSnapshot) : (customerSnapshot || {});
  } catch {
    snap = {};
  }

  let phone = normalizePhone(customerPhone || snap.phone || '');
  let name = (snap.name || '').trim();

  // If both phone and name are empty, nothing to persist
  if (!phone && !name) return null;

  // Search if a customer with this exact phone already exists in customers table
  if (phone && !phone.startsWith('NO_PHONE_')) {
    const existingByPhone = db.prepare(`SELECT phone FROM customers WHERE phone = ?`).get(phone) as any;
    if (existingByPhone) {
      phone = existingByPhone.phone;
    }
  } else if (!phone && name) {
    // If no phone was entered, search if an existing customer with this name exists to avoid duplicate
    const existingByName = db.prepare(`SELECT phone FROM customers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1`).get(name) as any;
    if (existingByName && existingByName.phone) {
      phone = existingByName.phone;
    }
  }

  if (!phone) {
    phone = 'NO_PHONE_' + randomUUID().slice(0, 8).toUpperCase();
  }
  if (!name) {
    name = phone.startsWith('NO_PHONE_') ? 'Customer' : `Customer ${phone}`;
  }

  db.prepare(`
    INSERT INTO customers (phone, name, email, gstin, billing_address, state_code)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(phone) DO UPDATE SET
      name = CASE WHEN excluded.name != '' AND excluded.name NOT LIKE 'Customer %' THEN excluded.name ELSE customers.name END,
      email = COALESCE(excluded.email, customers.email),
      gstin = COALESCE(excluded.gstin, customers.gstin),
      billing_address = COALESCE(excluded.billing_address, customers.billing_address),
      state_code = COALESCE(excluded.state_code, customers.state_code),
      updated_at = CURRENT_TIMESTAMP
  `).run(phone, name, snap.email || null, snap.gstin || null, snap.billing_address || null, snap.state_code || '36');

  if (docId) {
    db.prepare(`UPDATE documents SET customer_phone = ? WHERE id = ?`).run(phone, docId);
  }

  return phone;
}

/** Recompute and persist outstanding_balance for a customer from live invoice data */
export function recalcCustomerBalance(db: any, phone: string | null | undefined): void {
  if (!phone || phone.startsWith('NO_PHONE_')) return;
  const row = db.prepare(`
    SELECT COALESCE(SUM(grand_total - paid_amount), 0) AS bal
    FROM documents
    WHERE customer_phone = ?
      AND doc_type = 'INVOICE'
      AND payment_status IN ('UNPAID', 'PARTIAL')
  `).get(phone) as any;
  db.prepare(`UPDATE customers SET outstanding_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE phone = ?`)
    .run(row?.bal ?? 0, phone);
}
