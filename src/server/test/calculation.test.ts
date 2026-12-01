import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculateInvoiceTotals } from '../src/services/calculation.service.ts'

// small deterministic PRNG so failures are reproducible
function rng(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296 }

test('tax-inclusive single line splits into taxable + CGST + SGST', () => {
  const r = calculateInvoiceTotals([{ productName: 'x', quantity: 1, unitPrice: 118, gstRate: 18 }])
  assert.equal(r.taxableAmount, 100)
  assert.equal(r.cgstTotal, 9)
  assert.equal(r.sgstTotal, 9)
  assert.equal(r.grandTotal, 118)
})

test('percentage discount reduces the total', () => {
  const r = calculateInvoiceTotals([{ productName: 'x', quantity: 2, unitPrice: 100, gstRate: 18 }], 10)
  assert.equal(r.discountAmount, 20)
  assert.equal(r.grandTotal, 180)
})

test('discount is clamped to 0..100 and additional discount cannot exceed what is left', () => {
  const r = calculateInvoiceTotals([{ productName: 'x', quantity: 1, unitPrice: 100, gstRate: 0 }], 150, 50)
  assert.equal(r.discountPct, 100)
  assert.equal(r.additionalDiscount, 0)
  assert.equal(r.grandTotal, 0)
  const r2 = calculateInvoiceTotals([{ productName: 'x', quantity: 1, unitPrice: 100, gstRate: 0 }], 0, 500)
  assert.equal(r2.additionalDiscount, 100)
})

test('grand total is a whole rupee and round-off explains the difference', () => {
  const r = calculateInvoiceTotals([{ productName: 'x', quantity: 3, unitPrice: 33.33, gstRate: 5 }])
  assert.equal(Number.isInteger(r.grandTotal), true)
  assert.ok(Math.abs(r.rawGrandTotal + r.roundOff - r.grandTotal) < 0.0051)
})

test('property: taxable + CGST + SGST always equals the pre-round total (no paise gap)', () => {
  const rand = rng(42)
  const rates = [0, 5, 12, 18, 28]
  for (let t = 0; t < 3000; t++) {
    const n = 1 + Math.floor(rand() * 8)
    const items = Array.from({ length: n }, () => ({
      productName: 'x',
      quantity: Math.round(rand() * 500) / 100 + 0.01,
      unitPrice: Math.round(rand() * 99900) / 100 + 1,
      gstRate: rates[Math.floor(rand() * rates.length)],
    }))
    const disc = rand() < 0.5 ? Math.round(rand() * 200) / 10 : 0
    const extra = rand() < 0.4 ? Math.round(rand() * 5000) / 100 : 0
    const r = calculateInvoiceTotals(items, disc, extra)
    const gap = Math.abs(r.taxableAmount + r.cgstTotal + r.sgstTotal - r.rawGrandTotal)
    assert.ok(gap < 0.0051, `gap ${gap} for ${JSON.stringify({ items, disc, extra })}`)
  }
})
