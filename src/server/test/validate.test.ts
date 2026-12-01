import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateLineItems, validateProduct, toNumber } from '../src/utils/validate.ts'

test('toNumber accepts numbers and numeric strings only', () => {
  assert.equal(toNumber('12.5'), 12.5)
  assert.equal(toNumber(3), 3)
  for (const bad of ['', ' ', 'abc', NaN, Infinity, null, undefined, {}]) assert.equal(toNumber(bad as any), null)
})

test('line items: rejects bad values, normalises numeric strings, allows negative quantity', () => {
  assert.match(validateLineItems([])!, /At least one/)
  assert.match(validateLineItems([{ productName: 'x', quantity: 'abc', unitPrice: 1, gstRate: 0 }])!, /quantity/)
  assert.match(validateLineItems([{ productName: 'x', quantity: 1, unitPrice: -1, gstRate: 0 }])!, /price/)
  assert.match(validateLineItems([{ productName: 'x', quantity: 1, unitPrice: 1, gstRate: 101 }])!, /GST/)
  assert.match(validateLineItems([{ productName: '', quantity: 1, unitPrice: 1, gstRate: 0 }])!, /name/)
  const items: any[] = [{ productName: 'x', quantity: '2', unitPrice: '10.5', gstRate: '18' }]
  assert.equal(validateLineItems(items), null)
  assert.deepEqual([items[0].quantity, items[0].unitPrice, items[0].gstRate], [2, 10.5, 18])
  assert.equal(validateLineItems([{ productName: 'x', quantity: -2, unitPrice: 10, gstRate: 0 }]), null)  // returns toggle
})

test('product validation', () => {
  assert.ok('error' in validateProduct({ sku: '', name: 'x', selling_price: 1 }))
  assert.ok('error' in validateProduct({ sku: 'a', name: 'x' }))
  assert.ok('error' in validateProduct({ sku: 'a', name: 'x', selling_price: 1, tax_rate: 500 }))
  const ok = validateProduct({ sku: ' a ', name: ' x ', selling_price: '5' })
  assert.ok('value' in ok)
  if ('value' in ok) assert.deepEqual([ok.value.sku, ok.value.name, ok.value.selling_price, ok.value.tax_rate, ok.value.unit], ['a', 'x', 5, 18, 'PCS'])
})
