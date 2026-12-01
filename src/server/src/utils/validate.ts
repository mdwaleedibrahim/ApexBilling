/**
 * validate.ts — small hand-written request validators (no extra dependencies).
 * Each returns an error message for the user, or null when the input is fine.
 */
export class HttpError extends Error {
  constructor(public statusCode: number, message: string) { super(message) }
}

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** Accepts numbers and numeric strings ("12.5"); rejects "", "abc", NaN, Infinity. */
export function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') { const n = Number(v); return Number.isFinite(n) ? n : null }
  return null
}

const MAX_ITEMS = 500

/** Line items of an invoice or quotation. Negative quantities are allowed (returns/credits are a supported toggle). */
export function validateLineItems(items: unknown): string | null {
  if (!Array.isArray(items) || items.length === 0) return 'At least one item is required.'
  if (items.length > MAX_ITEMS) return `A bill can have at most ${MAX_ITEMS} items.`
  for (let i = 0; i < items.length; i++) {
    const it: any = items[i]
    const row = `Item ${i + 1}`
    if (!it || typeof it !== 'object') return `${row} is invalid.`
    if (typeof it.productName !== 'string' || !it.productName.trim()) return `${row}: product name is required.`
    const qty = toNumber(it.quantity)
    if (qty === null) return `${row}: quantity must be a number.`
    const price = toNumber(it.unitPrice)
    if (price === null || price < 0) return `${row}: price must be a number, 0 or more.`
    const gst = toNumber(it.gstRate ?? 0)
    if (gst === null || gst < 0 || gst > 100) return `${row}: GST rate must be between 0 and 100.`
    if (it.purchasePrice !== undefined && it.purchasePrice !== null && it.purchasePrice !== '') {
      const pp = toNumber(it.purchasePrice)
      if (pp === null || pp < 0) return `${row}: purchase price must be a number, 0 or more.`
    }
    // normalise so the calculation engine and database always get real numbers
    it.quantity = qty
    it.unitPrice = price
    it.gstRate = gst
  }
  return null
}

export interface ProductInput {
  sku: string; name: string; hsn_sac: string | null; unit: string
  purchase_price: number; selling_price: number; mrp: number; tax_rate: number; stock_qty: number
}

export function validateProduct(body: any): { error: string } | { value: ProductInput } {
  const b = body || {}
  const sku = typeof b.sku === 'string' ? b.sku.trim() : ''
  const name = typeof b.name === 'string' ? b.name.trim() : ''
  if (!sku) return { error: 'SKU is required.' }
  if (!name) return { error: 'Product name is required.' }
  if (sku.length > 64) return { error: 'SKU is too long (max 64 characters).' }
  if (name.length > 255) return { error: 'Product name is too long (max 255 characters).' }
  const selling = toNumber(b.selling_price)
  if (selling === null || selling < 0) return { error: 'Selling price must be a number, 0 or more.' }
  const opt = (v: unknown, label: string, min: number, max: number, dflt: number) => {
    if (v === undefined || v === null || v === '') return dflt
    const n = toNumber(v)
    if (n === null || n < min || n > max) throw new HttpError(400, `${label} must be a number between ${min} and ${max}.`)
    return n
  }
  try {
    return {
      value: {
        sku, name,
        hsn_sac: b.hsn_sac ? String(b.hsn_sac).trim() || null : null,
        unit: b.unit ? String(b.unit).trim() || 'PCS' : 'PCS',
        selling_price: selling,
        purchase_price: opt(b.purchase_price, 'Purchase price', 0, 1e9, 0),
        mrp: opt(b.mrp, 'MRP', 0, 1e9, 0),
        tax_rate: opt(b.tax_rate, 'GST rate', 0, 100, 18),
        stock_qty: opt(b.stock_qty, 'Stock', -1e9, 1e9, 0),
      },
    }
  } catch (e: any) {
    return { error: e.message }
  }
}
