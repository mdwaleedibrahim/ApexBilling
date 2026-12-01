import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apexbill-csv-'))
process.env.APPDATA = tmp
process.env.HOME = tmp

const { parseCsvText } = await import('../src/services/csv-importer.service.ts')

after(() => {
  fs.rmSync(tmp, { recursive: true, force: true })
})

test('parses quoted commas, escaped quotes, quoted newlines, BOM and CRLF', () => {
  const csv = '﻿SKU,Name,Price,Stock\r\nA1,"Cable, 2m",120.5,10\r\nA2,"Two\nline",5,3\r\n\r\nA3,"He said ""hi""",9,1\r\n'
  const { rows, errors } = parseCsvText(csv)
  assert.deepEqual(errors, [])
  assert.deepEqual(rows.map(r => [r.sku, r.name, r.selling_price]), [['A1', 'Cable, 2m', 120.5], ['A2', 'Two\nline', 5], ['A3', 'He said "hi"', 9]])
})

test('reports bad rows with the real line number and keeps going', () => {
  const { rows, errors } = parseCsvText('SKU,Name,Price\nOK,Fine,5\n,Missing sku,1\nBAD,Bad price,abc\n')
  assert.equal(rows.length, 1)
  assert.deepEqual(errors.map(e => e.row), [3, 4])
})

test('needs a header and at least one data row', () => {
  assert.equal(parseCsvText('SKU,Name,Price').errors.length, 1)
})

test('accepts common header names', () => {
  const { rows } = parseCsvText('Item Name,Cost,Rate,GST %,Qty,SKU\nWidget,40,50,12,7,W1\n')
  assert.deepEqual([rows[0].name, rows[0].purchase_price, rows[0].selling_price, rows[0].tax_rate, rows[0].stock_qty], ['Widget', 40, 50, 12, 7])
})
