/**
 * pdf-render.service.ts
 *
 * Renders an invoice to a real (vector) PDF with the same engine that prints it: headless Edge/Chrome.
 * The browser opens ApexBill's own print-only page (/?printJob=TOKEN), so the PDF matches the print
 * preview exactly: selectable text, correct A4/A5 page size, rows never cut across pages,
 * repeated table header, "Page x of y", and a file several times smaller than a screenshot-based PDF.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

export interface InvoicePrintPayload {
  doc: unknown
  profile?: unknown
  fontScale?: number
  pageSize?: 'auto' | 'A4' | 'A5'
}

const jobs = new Map<string, { payload: InvoicePrintPayload; expires: number }>()
const JOB_TTL_MS = 2 * 60_000

export function takePrintJob(token: string): InvoicePrintPayload | null {
  const j = jobs.get(token)
  if (!j || j.expires < Date.now()) { jobs.delete(token); return null }
  return j.payload
}

function findBrowser(): string | null {
  const env = process.env.APEXBILL_BROWSER
  const candidates = [
    env,
    // Windows: Edge ships with Windows 10/11, Chrome is the alternative
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    // Linux / macOS (development)
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ]
  for (const c of candidates) { if (c && fs.existsSync(c)) return c }
  return null
}

let queue: Promise<unknown> = Promise.resolve()

/** One render at a time: browsers are heavy and a shop PC is not a render farm. */
export function renderInvoicePdf(payload: InvoicePrintPayload, port: number): Promise<Buffer> {
  const run = () => doRender(payload, port)
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}

async function doRender(payload: InvoicePrintPayload, port: number): Promise<Buffer> {
  const browser = findBrowser()
  if (!browser) throw new Error('No Edge or Chrome found for PDF rendering')

  const token = randomUUID()
  jobs.set(token, { payload, expires: Date.now() + JOB_TTL_MS })
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apexbill-pdf-'))
  const out = path.join(dir, 'invoice.pdf')

  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--no-pdf-header-footer',        // current flag
    '--print-to-pdf-no-header',      // older Edge/Chrome builds
    '--run-all-compositor-stages-before-draw',
    '--virtual-time-budget=10000',
    `--user-data-dir=${path.join(dir, 'profile')}`,
    `--print-to-pdf=${out}`,
  ]
  if (typeof process.getuid === 'function' && process.getuid() === 0) args.push('--no-sandbox')
  // APEXBILL_PRINT_BASE lets development point at the Vite dev server instead of the built bundle
  const base = process.env.APEXBILL_PRINT_BASE || `http://127.0.0.1:${port}`
  args.push(`${base}/?printJob=${token}`)

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(browser, args, { stdio: 'ignore', windowsHide: true })
      const timer = setTimeout(() => { child.kill(); reject(new Error('PDF rendering timed out')) }, 45_000)
      child.on('error', e => { clearTimeout(timer); reject(e) })
      child.on('exit', () => { clearTimeout(timer); resolve() })
    })
    const buf = fs.existsSync(out) ? fs.readFileSync(out) : null
    if (!buf || buf.length < 500 || buf.subarray(0, 4).toString() !== '%PDF') throw new Error('Browser did not produce a PDF')
    return buf
  } finally {
    jobs.delete(token)
    try { fs.rmSync(dir, { recursive: true, force: true }) } catch {}
  }
}
