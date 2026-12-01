// Integration tests: the real routes against a throw-away database (no network port is opened).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apexbill-test-'))
process.env.APPDATA = tmp          // database.ts / admin.routes.ts keep their data under APPDATA/ApexBill
process.env.HOME = tmp

let app: any
let closeDbFn: (() => void) | undefined
const J = { 'content-type': 'application/json' }
let n = 0
const sku = () => `T${Date.now()}${n++}`

before(async () => {
  const { buildApp } = await import('../src/app.ts')
  const { getDb, closeDb } = await import('../src/db/database.ts')
  closeDbFn = closeDb
  getDb()
  app = await buildApp({ logger: false })
  await app.ready()
})
after(async () => {
  await app.close()
  closeDbFn?.()
  fs.rmSync(tmp, { recursive: true, force: true })
})

const call = async (method: string, url: string, payload?: any) => {
  // like the real client: only send a JSON content-type when there is a body
  const res = await app.inject(payload === undefined ? { method, url } : { method, url, headers: J, payload: JSON.stringify(payload) })
  let body: any = null
  try { body = res.json() } catch {}
  return { status: res.statusCode, body }
}
const newProduct = async (stock = 10, extra: any = {}) =>
  (await call('POST', '/api/inventory', { sku: sku(), name: `P ${n}`, selling_price: 100, purchase_price: 60, stock_qty: stock, ...extra })).body
const stockOf = async (id: string) => (await call('GET', `/api/inventory/${id}`)).body.stock_qty
const sale = (p: any, qty: number, extra: any = {}) => ({
  doc_type: 'INVOICE', payment_status: 'PAID',
  items: [{ productId: p.id, productName: p.name, quantity: qty, unitPrice: 100, purchasePrice: 60, gstRate: 18 }], ...extra,
})

test('products: validation, duplicate SKU, 404', async () => {
  const p = await newProduct()
  assert.equal((await call('POST', '/api/inventory', { sku: p.sku, name: 'x', selling_price: 1 })).status, 409)
  assert.equal((await call('POST', '/api/inventory', { sku: sku(), name: 'x' })).status, 400)
  assert.equal((await call('PUT', `/api/inventory/${p.id}`, { sku: p.sku, name: 'x' })).status, 400)
  assert.equal((await call('DELETE', '/api/inventory/nope')).status, 404)
})

test('invoice: validation errors are 400, never 500', async () => {
  const p = await newProduct()
  assert.equal((await call('POST', '/api/documents', sale(p, 'abc' as any))).status, 400)
  assert.equal((await call('POST', '/api/documents', { doc_type: 'INVOICE', items: [] })).status, 400)
})

test('stock: sale deducts, edit reconciles, cancel restores, decimals do not drift', async () => {
  const p = await newProduct(10)
  const inv = (await call('POST', '/api/documents', sale(p, 3))).body
  assert.equal(await stockOf(p.id), 7)
  const edit = await call('PUT', `/api/documents/${inv.id}`, sale(p, 5))
  assert.equal(edit.status, 200)
  assert.equal(await stockOf(p.id), 5)
  assert.equal((await call('PATCH', `/api/documents/${inv.id}/cancel`)).status, 200)
  assert.equal(await stockOf(p.id), 10)

  const d = await newProduct(1)
  for (let i = 0; i < 3; i++) await call('POST', '/api/documents', sale(d, 0.1))
  assert.equal(await stockOf(d.id), 0.7)
})

test('cancelled bills are frozen and cannot be cancelled through the status route', async () => {
  const p = await newProduct()
  const inv = (await call('POST', '/api/documents', sale(p, 1))).body
  assert.equal((await call('PATCH', `/api/documents/${inv.id}/status`, { payment_status: 'CANCELLED' })).status, 400)
  await call('PATCH', `/api/documents/${inv.id}/cancel`)
  assert.equal((await call('PATCH', `/api/documents/${inv.id}/status`, { payment_status: 'PAID' })).status, 400)
  assert.equal((await call('PUT', `/api/documents/${inv.id}`, sale(p, 2))).status, 400)
})

test('loss prevention blocks a bill below purchase cost', async () => {
  const p = await newProduct()
  const r = await call('POST', '/api/documents', sale(p, 1, { additional_discount: 90 }))
  assert.equal(r.status, 400)
  assert.match(r.body.error, /Loss is not allowed/)
})

test('customers: balance follows unpaid bills, delete is blocked while money is owed', async () => {
  const phone = '98765' + String(Date.now()).slice(-5)
  const p = await newProduct()
  const inv = (await call('POST', '/api/documents', sale(p, 2, {
    payment_status: 'UNPAID', customer_phone: phone, customer_snapshot: { name: 'Test', phone },
  }))).body
  const bal = async () => (await call('GET', `/api/customers/${phone}`)).body.outstanding_balance
  assert.equal(await bal(), 200)
  assert.equal((await call('DELETE', `/api/customers/${phone}`)).status, 409)
  assert.equal((await call('DELETE', `/api/documents/${inv.id}`)).status, 200)
  assert.equal(await bal(), 0)
  assert.equal((await call('DELETE', `/api/customers/${phone}`)).status, 200)
})

test('a sold product can be deleted; the bill keeps its line', async () => {
  const p = await newProduct()
  const inv = (await call('POST', '/api/documents', sale(p, 1))).body
  assert.equal((await call('DELETE', `/api/inventory/${p.id}`)).status, 200)
  const doc = (await call('GET', `/api/documents/${inv.id}`)).body
  assert.equal(doc.items.length, 1)
  assert.equal(doc.items[0].product_id, null)
  assert.equal(doc.items[0].product_name, p.name)
})

test('quotation to invoice keeps the additional discount', async () => {
  const q = (await call('POST', '/api/documents', {
    doc_type: 'QUOTATION', additional_discount: 25,
    items: [{ productName: 'Q item', quantity: 2, unitPrice: 100, gstRate: 18 }],
  })).body
  assert.equal(q.additional_discount, 25)
  const inv = (await call('POST', `/api/documents/${q.id}/convert`, { payment_status: 'UNPAID' })).body
  assert.equal(inv.additional_discount, 25)
  assert.equal(inv.grand_total, q.grand_total)
})

test('admin: destructive actions need confirmation, restore validates before wiping', async () => {
  assert.equal((await call('POST', '/api/admin/cleanup', { scope: 'billing' })).status, 400)
  assert.equal((await call('POST', '/api/admin/backup/restore', { profile: {} })).status, 400)
  const bad = await call('POST', '/api/admin/backup/restore', {
    confirm: true, profile: {}, documents: [{ id: 'a', doc_number: '1' }, { id: 'a', doc_number: '2' }],
  })
  assert.equal(bad.status, 400)
  assert.match(bad.body.error, /duplicate/)
  const before = (await call('GET', '/api/inventory')).body.length
  assert.ok(before > 0, 'nothing may have been wiped by the rejected restore')
})

test('admin: snapshot works, then is rate limited', async () => {
  const first = await call('POST', '/api/admin/backup/snapshot', {})
  assert.equal(first.status, 200)
  const info = (await call('GET', '/api/admin/system-info')).body
  assert.ok(info.backupSummary.total >= 1)
  assert.equal((await call('POST', '/api/admin/backup/snapshot', {})).status, 429)
})

test('errors are friendly: bad JSON is 400 with a plain message', async () => {
  const res = await app.inject({ method: 'POST', url: '/api/documents', headers: J, payload: '{bad' })
  assert.equal(res.statusCode, 400)
  assert.doesNotMatch(res.body, /position|SQLITE|constraint/i)
})

test('database migration rebuilds document_items with ON DELETE SET NULL and keeps rows', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const { migrateDocumentItemsProductFk } = await import('../src/db/database.ts')
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(`
    CREATE TABLE products (id TEXT PRIMARY KEY);
    CREATE TABLE documents (id TEXT PRIMARY KEY);
    CREATE TABLE document_items (
      id TEXT PRIMARY KEY,
      document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id),
      product_name TEXT NOT NULL
    );
    CREATE INDEX idx_document_items_doc_id ON document_items(document_id);
    INSERT INTO products VALUES ('p1'); INSERT INTO documents VALUES ('d1');
    INSERT INTO document_items VALUES ('i1','d1','p1','Widget');
  `)
  assert.throws(() => db.exec(`DELETE FROM products WHERE id='p1'`), /FOREIGN KEY/)
  migrateDocumentItemsProductFk(db)
  migrateDocumentItemsProductFk(db)   // running twice is harmless
  db.exec(`DELETE FROM products WHERE id='p1'`)
  const row = db.prepare('SELECT product_id, product_name FROM document_items').get() as any
  assert.equal(row.product_id, null)
  assert.equal(row.product_name, 'Widget')
  assert.equal((db.prepare(`SELECT COUNT(*) c FROM sqlite_master WHERE name='idx_document_items_doc_id'`).get() as any).c, 1)
})
