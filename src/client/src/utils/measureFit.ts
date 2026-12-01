// utils/measureFit.ts
// Decides A5 vs A4 by actually laying the invoice out at A5 size and measuring it, instead of guessing
// from item/line counts. Falls back to the old estimate if anything goes wrong.
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import A4InvoiceTemplate from '../components/print/A4InvoiceTemplate'
import { checkFitsInA5 } from './printHelper'

const MM_TO_PX = 96 / 25.4
const A5_MARGIN_MM = 6                                   // matches setPrintPageSize('A5')
const CONTENT_WIDTH_MM = 148 - 2 * A5_MARGIN_MM
const CONTENT_HEIGHT_PX = Math.floor((210 - 2 * A5_MARGIN_MM) * MM_TO_PX)
const SCREEN_PADDING_PX = 24                             // template padding on screen (removed when printing)

const cache = new Map<string, boolean>()

function keyOf(doc: any, fontScale: number): string {
  return [doc?.id, doc?.updated_at, doc?.grand_total, doc?.items?.length, doc?.notes?.length, fontScale].join('|')
}

const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()))

export async function measureFitsInA5(doc: any, profile: any, fontScale = 1): Promise<boolean> {
  if (!doc || typeof document === 'undefined') return checkFitsInA5(doc, fontScale)
  const key = keyOf(doc, fontScale)
  const hit = cache.get(key)
  if (hit !== undefined) return hit

  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${CONTENT_WIDTH_MM}mm;visibility:hidden;pointer-events:none;`
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    root.render(createElement(A4InvoiceTemplate, { doc, profile, fontScale, pageSize: 'A5' }))
    await nextFrame(); await nextFrame()
    try { await (document as any).fonts?.ready } catch {}
    await new Promise(r => setTimeout(r, 120))             // let async bits (QR code) settle
    const el = host.firstElementChild as HTMLElement | null
    if (!el) return checkFitsInA5(doc, fontScale)
    const height = el.scrollHeight - SCREEN_PADDING_PX
    const fits = height <= CONTENT_HEIGHT_PX - 4
    if (cache.size > 200) cache.clear()
    cache.set(key, fits)
    return fits
  } catch {
    return checkFitsInA5(doc, fontScale)
  } finally {
    try { root.unmount() } catch {}
    host.remove()
  }
}
