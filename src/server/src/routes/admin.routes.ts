/**
 * admin.routes.ts — Admin, System Maintenance, Data Persistence & Backup/Restore
 */
import { localDateIso } from '../utils/dateHelper.js';
import type { FastifyInstance } from 'fastify'
import fs from 'fs'
import path from 'path'
import { getDb, withTransaction } from '../db/database.js'

const DB_DIR = path.join(process.env.APPDATA || process.env.HOME || '.', 'ApexBill')
const DB_PATH = path.join(DB_DIR, 'billing_app.db')
const BACKUP_DIR = path.join(DB_DIR, 'backups')

if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true })
}

/**
 * Consistent copy of the live database. A plain file copy misses committed data that still sits in the
 * WAL file, so snapshots made that way can be silently out of date. VACUUM INTO writes a complete copy.
 */
export function snapshotDatabase(targetPath: string): void {
  getDb().exec(`VACUUM INTO '${targetPath.replace(/'/g, "''")}'`)
}

const KEEP_AUTO_SNAPSHOTS = 14

/** Daily automatic snapshot (taken at startup and then every 6 hours if none exists for today). */
export function startAutoBackups(log: (m: string) => void = console.log): void {
  const run = () => {
    try {
      const today = localDateIso()
      const files = fs.readdirSync(BACKUP_DIR).filter(f => /^auto_\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort()
      if (!files.includes(`auto_${today}.db`)) {
        snapshotDatabase(path.join(BACKUP_DIR, `auto_${today}.db`))
        log(`[ApexBill] Automatic backup created: auto_${today}.db`)
      }
      const all = fs.readdirSync(BACKUP_DIR).filter(f => /^auto_\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort()
      for (const old of all.slice(0, Math.max(0, all.length - KEEP_AUTO_SNAPSHOTS))) {
        try { fs.rmSync(path.join(BACKUP_DIR, old)) } catch {}
      }
    } catch (e: any) {
      log(`[ApexBill] Automatic backup failed: ${e?.message || e}`)
    }
  }
  run()
  setInterval(run, 6 * 60 * 60 * 1000).unref()
}

type BackupKind = 'auto' | 'snapshot' | 'pre_restore' | 'pre_cleanup'
function backupKind(name: string): BackupKind | null {
  if (!name.endsWith('.db')) return null
  if (name.startsWith('auto_')) return 'auto'
  if (name.startsWith('snapshot_')) return 'snapshot'
  if (name.startsWith('pre_restore_')) return 'pre_restore'
  if (name.startsWith('pre_cleanup_')) return 'pre_cleanup'
  return null
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return []
  const out: { name: string; kind: BackupKind; bytes: number; mtime: number }[] = []
  for (const f of fs.readdirSync(BACKUP_DIR)) {
    const kind = backupKind(f)
    if (!kind) continue
    try { const st = fs.statSync(path.join(BACKUP_DIR, f)); out.push({ name: f, kind, bytes: st.size, mtime: st.mtimeMs }) } catch {}
  }
  return out
}

function summarizeBackups() {
  const all = listBackups()
  const byKind: Record<string, number> = { auto: 0, snapshot: 0, pre_restore: 0, pre_cleanup: 0 }
  for (const b of all) byKind[b.kind]++
  const mb = (n: number) => Math.round((n / (1024 * 1024)) * 100) / 100
  const day = 30 * 24 * 3600 * 1000
  const olderThan = (months: number) => all.filter(b => b.mtime < Date.now() - months * day)
  return {
    total: all.length,
    totalSizeMb: mb(all.reduce((a, b) => a + b.bytes, 0)),
    byKind,
    oldest: all.length ? new Date(Math.min(...all.map(b => b.mtime))).toISOString() : null,
    olderThan: [1, 3, 6].map(m => ({ months: m, count: olderThan(m).length, sizeMb: mb(olderThan(m).reduce((a, b) => a + b.bytes, 0)) })),
  }
}

/** One heavy admin action at a time, and a short cool-down so repeated calls cannot hammer the disk. */
let adminBusy = false
const lastRun: Record<string, number> = {}
function guardAdmin(action: string, cooldownMs: number): string | null {
  if (adminBusy) return 'Another maintenance task is running. Please wait a moment.'
  const wait = (lastRun[action] || 0) + cooldownMs - Date.now()
  if (wait > 0) return `Please wait ${Math.ceil(wait / 1000)} seconds before doing this again.`
  return null
}

const ARRAY_KEYS = ['sellerProfiles', 'sellerBankAccounts', 'upiAccounts', 'products', 'customers', 'documents', 'documentItems', 'memorySlots'] as const

/** Checks the backup file's structure BEFORE anything is deleted. */
function validateBackupPayload(payload: any): string | null {
  if (!payload || typeof payload !== 'object' || !payload.profile || typeof payload.profile !== 'object') return 'Invalid backup file format.'
  for (const k of ARRAY_KEYS) {
    if (payload[k] !== undefined && !Array.isArray(payload[k])) return `Invalid backup file: "${k}" must be a list.`
  }
  const ids = new Set<string>()
  for (const d of payload.documents || []) {
    if (!d || typeof d.id !== 'string' || !d.id || typeof d.doc_number !== 'string') return 'Invalid backup file: a bill is missing its id or number.'
    if (ids.has(d.id)) return 'Invalid backup file: duplicate bill ids.'
    ids.add(d.id)
  }
  for (const it of payload.documentItems || []) {
    if (!it || typeof it.document_id !== 'string' || !ids.has(it.document_id)) return 'Invalid backup file: a bill line refers to a bill that is not in the file.'
  }
  const skus = new Set<string>()
  for (const p of payload.products || []) {
    if (!p || typeof p.sku !== 'string' || typeof p.name !== 'string') return 'Invalid backup file: a product is missing its SKU or name.'
    if (skus.has(p.sku)) return 'Invalid backup file: duplicate product SKUs.'
    skus.add(p.sku)
  }
  return null
}

export async function adminRoutes(app: FastifyInstance) {
  // POST /api/admin/backup/trim — delete backup copies older than N months (the newest copy is always kept)
  app.post<{ Body: { olderThanMonths?: number } }>('/api/admin/backup/trim', (req, reply) => {
    const months = Number(req.body?.olderThanMonths)
    if (![1, 3, 6].includes(months)) return reply.status(400).send({ error: 'olderThanMonths must be 1, 3 or 6' })
    const all = listBackups().sort((a, b) => b.mtime - a.mtime)
    const newest = all[0]?.name
    const cutoff = Date.now() - months * 30 * 24 * 3600 * 1000
    let deleted = 0, freedBytes = 0
    for (const b of all) {
      if (b.name === newest || b.mtime >= cutoff) continue
      try { fs.rmSync(path.join(BACKUP_DIR, b.name)); deleted++; freedBytes += b.bytes } catch {}
    }
    return reply.send({ success: true, deleted, freedMb: Math.round((freedBytes / (1024 * 1024)) * 100) / 100 })
  })

  // GET /api/admin/system-info
  app.get('/api/admin/system-info', (_req, reply) => {
    const db = getDb()

    let dbSize = 0
    let lastModified = ''
    if (fs.existsSync(DB_PATH)) {
      const stats = fs.statSync(DB_PATH)
      dbSize = Math.round((stats.size / (1024 * 1024)) * 100) / 100 // Size in MB
      lastModified = stats.mtime.toISOString()
    }

    const journalMode = (db.prepare('PRAGMA journal_mode').get() as any)?.journal_mode || 'WAL'
    const invoiceCount = (db.prepare("SELECT COUNT(*) as c FROM documents WHERE doc_type='INVOICE'").get() as any)?.c || 0
    const quotationCount = (db.prepare("SELECT COUNT(*) as c FROM documents WHERE doc_type='QUOTATION'").get() as any)?.c || 0
    const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as any)?.c || 0
    const customerCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as any)?.c || 0
    const upiCount = (db.prepare('SELECT COUNT(*) as c FROM seller_upi_accounts').get() as any)?.c || 0

    // List recent snapshot files
    const snapshots = fs.existsSync(BACKUP_DIR)
      ? fs.readdirSync(BACKUP_DIR).filter(f => f.endsWith('.db') || f.endsWith('.json')).map(f => {
        const s = fs.statSync(path.join(BACKUP_DIR, f))
        return { name: f, sizeMb: Math.round((s.size / (1024 * 1024)) * 100) / 100, createdAt: s.mtime.toISOString() }
      }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10)
      : []

    return reply.send({
      dbPath: DB_PATH,
      dbSizeMb: dbSize,
      journalMode,
      lastModified,
      counts: {
        invoices: invoiceCount,
        quotations: quotationCount,
        products: productCount,
        customers: customerCount,
        upiAccounts: upiCount,
      },
      snapshots,
      backupSummary: summarizeBackups(),
    })
  })

  // GET /api/admin/backup/export — Full System JSON Backup
  app.get('/api/admin/backup/export', (_req, reply) => {
    const db = getDb()

    const profile = db.prepare('SELECT * FROM seller_profile WHERE id=1').get()
    const sellerProfiles = db.prepare('SELECT * FROM seller_profiles').all()
    const sellerBankAccounts = db.prepare('SELECT * FROM seller_bank_accounts').all()
    const upiAccounts = db.prepare('SELECT * FROM seller_upi_accounts').all()
    const products = db.prepare('SELECT * FROM products').all()
    const customers = db.prepare('SELECT * FROM customers').all()
    const documents = db.prepare('SELECT * FROM documents').all()
    const documentItems = db.prepare('SELECT * FROM document_items').all()
    const memorySlots = db.prepare('SELECT * FROM pos_memory_slots').all()

    const backupPayload = {
      app: 'ApexBill',
      version: '1.0.0',
      exported_at: new Date().toISOString(),
      data: {
        profile,
        sellerProfiles,
        sellerBankAccounts,
        upiAccounts,
        products,
        customers,
        documents,
        documentItems,
        memorySlots,
      },
    }

    reply
      .header('Content-Type', 'application/json')
      .header('Content-Disposition', `attachment; filename="ApexBill_Full_Backup_${localDateIso()}.json"`)
      .send(backupPayload)
  })

  // POST /api/admin/backup/restore — Full System JSON Restore with Transaction Rollback Protection
  app.post<{ Body: any }>('/api/admin/backup/restore', (req, reply) => {
    const body = (req.body || {}) as any
    const payload = body.data || body

    if (body.confirm !== true) return reply.status(400).send({ error: 'Restore must be confirmed.' })
    const invalid = validateBackupPayload(payload)
    if (invalid) return reply.status(400).send({ error: invalid })
    const blocked = guardAdmin('restore', 10_000)
    if (blocked) return reply.status(429).send({ error: blocked })

    const db = getDb()
    adminBusy = true
    try {

    // 1. Create safety snapshot before restoring
    try {
      const emergencyBackup = path.join(BACKUP_DIR, `pre_restore_${Date.now()}.db`)
      snapshotDatabase(emergencyBackup)
    } catch { }

    // 2. Perform transactional wipe & repopulate
    withTransaction(() => {
      // Clear existing records
      db.prepare('DELETE FROM document_items').run()
      db.prepare('DELETE FROM documents').run()
      db.prepare('DELETE FROM customers').run()
      db.prepare('DELETE FROM products').run()
      db.prepare('DELETE FROM seller_upi_accounts').run()
      db.prepare('DELETE FROM seller_profiles').run()
      db.prepare('DELETE FROM seller_bank_accounts').run()
      db.prepare('DELETE FROM pos_memory_slots').run()

      // Restore Profile
      if (payload.profile) {
        const p = payload.profile
        db.prepare(`
          UPDATE seller_profile SET
            business_name=?, trade_name=?, gstin=?, pan=?, phone=?, email=?,
            address_line1=?, address_line2=?, city=?, state_code=?, pincode=?,
            bank_name=?, bank_account_no=?, bank_ifsc=?, bank_branch=?, active_upi_id=?,
            enable_scan_to_pay=?, show_purchase_price_in_pos=?, show_profit_loss_in_pos=?,
            show_profit_in_records=?,
            restrict_sales_to_stock_qty=?, show_hsn_column=?, invoice_terms=?, quotation_terms=?, updated_at=CURRENT_TIMESTAMP
          WHERE id=1
        `).run(
          p.business_name, p.trade_name || null, p.gstin, p.pan || null, p.phone, p.email || null,
          p.address_line1, p.address_line2 || null, p.city, p.state_code, p.pincode,
          p.bank_name || null, p.bank_account_no || null, p.bank_ifsc || null, p.bank_branch || null,
          p.active_upi_id || null, p.enable_scan_to_pay ?? 1,
          p.show_purchase_price_in_pos ?? 1, p.show_profit_loss_in_pos ?? 1,
          p.show_profit_in_records ?? 1,
          p.restrict_sales_to_stock_qty ?? 0,
          p.show_hsn_column ?? 1,
          p.invoice_terms ? (typeof p.invoice_terms === 'string' ? p.invoice_terms : JSON.stringify(p.invoice_terms)) : null,
          p.quotation_terms ? (typeof p.quotation_terms === 'string' ? p.quotation_terms : JSON.stringify(p.quotation_terms)) : null
        )
      }

      // Restore Bank Accounts
      if (Array.isArray(payload.sellerBankAccounts)) {
        const insertBank = db.prepare(`
          INSERT INTO seller_bank_accounts (id, bank_name, account_number, ifsc_code, branch_name, account_holder, is_default)
          VALUES (?,?,?,?,?,?,?)
        `)
        for (const b of payload.sellerBankAccounts) {
          insertBank.run(b.id, b.bank_name, b.account_number, b.ifsc_code, b.branch_name || null, b.account_holder || null, b.is_default ? 1 : 0)
        }
      }

      // Restore Seller Profiles
      if (Array.isArray(payload.sellerProfiles)) {
        const insertProf = db.prepare(`
          INSERT INTO seller_profiles (
            id, business_name, trade_name, gstin, pan, phone, email,
            address_line1, address_line2, city, state_code, pincode,
            bank_account_id, bank_name, bank_account_no, bank_ifsc, bank_branch,
            active_upi_id, is_default
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `)
        for (const sp of payload.sellerProfiles) {
          insertProf.run(
            sp.id, sp.business_name, sp.trade_name || null, sp.gstin, sp.pan || null,
            sp.phone, sp.email || null, sp.address_line1, sp.address_line2 || null,
            sp.city, sp.state_code || '36', sp.pincode,
            sp.bank_account_id || null, sp.bank_name || null, sp.bank_account_no || null,
            sp.bank_ifsc || null, sp.bank_branch || null,
            sp.active_upi_id || null, sp.is_default ? 1 : 0
          )
        }
      }

      // Restore UPI Accounts
      if (Array.isArray(payload.upiAccounts)) {
        const insertUpi = db.prepare('INSERT INTO seller_upi_accounts (id, upi_id, payee_name, label, is_default) VALUES (?,?,?,?,?)')
        for (const u of payload.upiAccounts) {
          insertUpi.run(u.id, u.upi_id, u.payee_name, u.label, u.is_default ? 1 : 0)
        }
      }

      // Restore Products
      if (Array.isArray(payload.products)) {
        const insertProd = db.prepare(`
          INSERT INTO products (id, sku, name, hsn_sac, unit, purchase_price, selling_price, tax_rate, stock_qty)
          VALUES (?,?,?,?,?,?,?,?,?)
        `)
        for (const pr of payload.products) {
          insertProd.run(pr.id, pr.sku, pr.name, pr.hsn_sac || null, pr.unit || 'PCS', pr.purchase_price || 0, pr.selling_price, pr.tax_rate ?? 18, pr.stock_qty || 0)
        }
      }

      // Restore Customers
      if (Array.isArray(payload.customers)) {
        const insertCust = db.prepare(`
          INSERT INTO customers (phone, name, email, gstin, billing_address, state_code, outstanding_balance)
          VALUES (?,?,?,?,?,?,?)
        `)
        for (const c of payload.customers) {
          insertCust.run(c.phone, c.name, c.email || null, c.gstin || null, c.billing_address || null, c.state_code || '36', c.outstanding_balance || 0)
        }
      }

      // Restore Documents
      if (Array.isArray(payload.documents)) {
        const insertDoc = db.prepare(`
          INSERT INTO documents (id, doc_type, doc_number, parent_doc_id, doc_date,
            seller_profile_id, seller_snapshot, customer_phone, customer_snapshot,
            gross_subtotal, discount_pct, discount_amount, taxable_amount, cgst_total, sgst_total,
            round_off, grand_total, payment_mode, payment_status, selected_upi_id, revision_number, notes, terms_and_conditions, hide_tax_on_invoice, hide_price_on_invoice, hide_discount,
            paid_amount, partial_payment_mode, payment_history, qr_amount_type, reminder_count)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `)
        for (const d of payload.documents) {
          insertDoc.run(
            d.id, d.doc_type, d.doc_number, d.parent_doc_id || null, d.doc_date,
            d.seller_profile_id || null,
            d.seller_snapshot ? (typeof d.seller_snapshot === 'string' ? d.seller_snapshot : JSON.stringify(d.seller_snapshot)) : null,
            d.customer_phone || null,
            typeof d.customer_snapshot === 'string' ? d.customer_snapshot : JSON.stringify(d.customer_snapshot || {}),
            d.gross_subtotal, d.discount_pct || 0, d.discount_amount || 0, d.taxable_amount,
            d.cgst_total || 0, d.sgst_total || 0, d.round_off || 0, d.grand_total,
            d.payment_mode || 'CASH', d.payment_status || 'PAID', d.selected_upi_id || null,
            d.revision_number || 1, d.notes || null,
            d.terms_and_conditions ? (typeof d.terms_and_conditions === 'string' ? d.terms_and_conditions : JSON.stringify(d.terms_and_conditions)) : null,
            d.hide_tax_on_invoice ? 1 : 0,
            (d.hide_tax_on_invoice && d.hide_price_on_invoice) ? 1 : 0,
            d.hide_discount ? 1 : 0,
            d.paid_amount || 0,
            d.partial_payment_mode || null,
            d.payment_history ? (typeof d.payment_history === 'string' ? d.payment_history : JSON.stringify(d.payment_history)) : '[]',
            d.qr_amount_type || 'FULL',
            d.reminder_count || 0
          )
        }
      }

      // Restore Document Items
      if (Array.isArray(payload.documentItems)) {
        const insertItem = db.prepare(`
          INSERT INTO document_items (id, document_id, product_id, sku, product_name, hsn_sac, unit, quantity, unit_price, mrp,
            gross_amount, taxable_value, gst_rate, cgst_rate, cgst_amount, sgst_rate, sgst_amount, total_amount, purchase_price)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `)
        for (const item of payload.documentItems) {
          insertItem.run(
            item.id, item.document_id, item.product_id || null, item.sku || null, item.product_name, item.hsn_sac || null,
            item.unit || 'PCS', item.quantity, item.unit_price, item.mrp || 0, item.gross_amount, item.taxable_value,
            item.gst_rate, item.cgst_rate || 0, item.cgst_amount || 0, item.sgst_rate || 0, item.sgst_amount || 0,
            item.total_amount, item.purchase_price || 0
          )
        }
      }

      // Restore Memory Slots
      if (Array.isArray(payload.memorySlots)) {
        const insertSlot = db.prepare('INSERT OR REPLACE INTO pos_memory_slots (slot_id, slot_label, cart_state) VALUES (?,?,?)')
        for (const ms of payload.memorySlots) {
          insertSlot.run(ms.slot_id, ms.slot_label || `Slot ${ms.slot_id}`, typeof ms.cart_state === 'string' ? ms.cart_state : JSON.stringify(ms.cart_state || {}))
        }
      }
    })
    } finally {
      adminBusy = false
      lastRun['restore'] = Date.now()
    }

    return reply.send({ success: true, message: 'System restored successfully!' })
  })

  // POST /api/admin/backup/snapshot — Create Instant Snapshot Copy
  app.post('/api/admin/backup/snapshot', (_req, reply) => {
    const blocked = guardAdmin('snapshot', 5_000)
    if (blocked) return reply.status(429).send({ error: blocked })
    lastRun['snapshot'] = Date.now()
    try {
      const nowStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const snapshotName = `snapshot_${nowStr}.db`
      const targetPath = path.join(BACKUP_DIR, snapshotName)
      snapshotDatabase(targetPath)
      return reply.send({ success: true, snapshot: snapshotName })
    } catch (err: any) {
      return reply.status(500).send({ error: err?.message || 'Failed to create snapshot' })
    }
  })

  // POST /api/admin/cleanup — Wipe selected data (billing | inventory | all)
  app.post<{ Body: { scope: string; confirm?: boolean } }>('/api/admin/cleanup', (req, reply) => {
    const db = getDb()
    const { scope, confirm } = (req.body || {}) as any
    if (!['billing', 'inventory', 'customers', 'all'].includes(scope)) {
      return reply.status(400).send({ error: 'scope must be: billing | inventory | customers | all' })
    }
    if (confirm !== true) return reply.status(400).send({ error: 'Deleting data must be confirmed.' })
    const blocked = guardAdmin('cleanup', 10_000)
    if (blocked) return reply.status(429).send({ error: blocked })
    lastRun['cleanup'] = Date.now()
    // Wiping data is irreversible: always keep a safety copy first
    try { snapshotDatabase(path.join(BACKUP_DIR, `pre_cleanup_${scope}_${Date.now()}.db`)) } catch {}
    db.exec('BEGIN')
    try {
      if (scope === 'billing' || scope === 'all') {
        db.prepare('DELETE FROM document_items').run()
        db.prepare('DELETE FROM documents').run()
        db.prepare('UPDATE customers SET outstanding_balance = 0').run()
        db.prepare(`UPDATE pos_memory_slots SET slot_label = 'Slot ' || slot_id, cart_state = '{"items":[],"customer":null,"discountPct":0,"paymentMode":"CASH"}'`).run()
      }
      if (scope === 'inventory' || scope === 'all') {
        db.prepare('UPDATE document_items SET product_id = NULL').run()
        db.prepare('DELETE FROM products').run()
      }
      if (scope === 'customers' || scope === 'all') {
        db.prepare('DELETE FROM customers').run()
      }
      db.exec('COMMIT')
      return reply.send({ success: true, scope })
    } catch (err: any) {
      db.exec('ROLLBACK')
      return reply.status(500).send({ error: err?.message || 'Cleanup failed' })
    }
  })
}
