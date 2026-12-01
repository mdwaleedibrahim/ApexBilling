// utils/pdfHelper.ts — Generate A4 PDF from an HTML element
// @ts-ignore
import html2pdf from 'html2pdf.js'

function cleanupBlankTrailingPage(worker: any) {
  return worker.toPdf().get('pdf').then((pdf: any) => {
    try {
      const totalPages = pdf.internal.getNumberOfPages()
      if (totalPages > 1) {
        const canvas = worker.prop?.canvas
        const pageSize = worker.prop?.pageSize
        if (canvas && pageSize?.inner?.ratio) {
          const pxFullHeight = canvas.height
          const pxPageHeight = Math.floor(canvas.width * pageSize.inner.ratio)
          const remainder = pxFullHeight % pxPageHeight
          // If remainder is very small (less than 60px on scale-2 canvas, representing < 8mm of empty subpixel overflow),
          // remove the superfluous trailing blank page.
          if (remainder > 0 && remainder < 60) {
            pdf.deletePage(totalPages)
          }
        }
      }
    } catch (e) {
      console.warn('Could not inspect PDF pages for trimming:', e)
    }
  })
}

const FONT_SCALE_KEY = 'apexbill_a4_font_scale'

function readFontScale(): number {
  try {
    const v = parseFloat(localStorage.getItem(FONT_SCALE_KEY) || '')
    return Number.isFinite(v) && v >= 0.5 && v <= 1.5 ? v : 1
  } catch { return 1 }
}

/**
 * Preferred: the server prints the invoice with headless Edge/Chrome, giving a real vector PDF
 * (selectable text, true A4/A5 page, rows never split across pages, small file).
 */
async function generateVectorPdfBlob(doc: any, profile: any, element?: HTMLElement | null): Promise<Blob> {
  // Respect a manual A4/A5 choice made in the preview; otherwise let the template decide.
  let pageSize: 'auto' | 'A4' | 'A5' = 'auto'
  if (element) {
    if (element.classList.contains('print-a5') || element.querySelector('.print-a5')) pageSize = 'A5'
    else if (element.classList.contains('print-a4') || element.querySelector('.print-a4')) pageSize = 'A4'
  }
  const res = await fetch('/api/pdf/invoice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ doc, profile, fontScale: readFontScale(), pageSize }),
  })
  if (!res.ok) throw new Error(`PDF service returned ${res.status}`)
  const blob = await res.blob()
  if (blob.size < 500) throw new Error('PDF service returned an empty file')
  return new Blob([blob], { type: 'application/pdf' })
}

/** Screenshot-based fallback (html2pdf). Text is not selectable and long invoices can split rows. */
/**
 * html2canvas silently drops some text nodes (the invoice's customer and payment cards lost their
 * names and labels). Wrapping every text node in its own <span> in the screenshot copy makes all text render.
 */
function wrapBareTextNodes(root: HTMLElement | null) {
  if (!root) return
  const doc = root.ownerDocument
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const targets: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text
    const parent = t.parentElement
    if (!parent || !t.nodeValue || !t.nodeValue.trim()) continue
    const tag = parent.tagName
    if (tag === 'SCRIPT' || tag === 'STYLE') continue
    targets.push(t)
  }
  for (const t of targets) {
    const span = doc.createElement('span')
    span.textContent = t.nodeValue
    t.parentNode?.replaceChild(span, t)
  }
}

/**
 * The screenshot is sliced into pages at fixed heights, which used to cut the summary block ("Amount in words",
 * totals, QR, terms) and table rows in half. Before the screenshot is taken, any block that would straddle a page
 * boundary is pushed down to the start of the next page (only blocks shorter than one page are moved).
 */
function keepBlocksWhole(doc: Document, isA5: boolean) {
  const container = doc.querySelector('.print-container') as HTMLElement | null
  if (!container) return
  const pageW = isA5 ? 148 : 210
  const usableH = isA5 ? 210 - 12 : 297 - 20            // paper height minus the top/bottom margins used above
  const pageHeightPx = container.getBoundingClientRect().width * usableH / pageW
  if (!(pageHeightPx > 100)) return
  const view = doc.defaultView
  // A spacer inside a flex/grid parent would become a cell of it, so push the whole row instead
  const anchorOf = (el: HTMLElement): HTMLElement => {
    let a = el
    while (a.parentElement && a.parentElement !== container && view) {
      const d = view.getComputedStyle(a.parentElement).display
      if (!/flex|grid/.test(d)) break
      a = a.parentElement
    }
    return a
  }
  const anchors = new Set<HTMLElement>()
  container.querySelectorAll<HTMLElement>('.avoid-break, tbody tr').forEach(el => anchors.add(anchorOf(el)))
  for (const el of anchors) {
    const origin = container.getBoundingClientRect().top
    const r = el.getBoundingClientRect()
    const top = r.top - origin
    const bottom = r.bottom - origin
    if (r.height <= 0 || r.height >= pageHeightPx) continue
    const startPage = Math.floor(top / pageHeightPx)
    const endPage = Math.floor((bottom - 0.5) / pageHeightPx)
    if (endPage > startPage) {
      const target = (startPage + 1) * pageHeightPx
      // A real spacer element (not a margin) so neighbouring margins cannot collapse and swallow the push
      const isRow = el.tagName === 'TR'
      const spacer = doc.createElement(isRow ? 'tr' : 'div')
      const sizer = isRow ? spacer.appendChild(doc.createElement('td')) : spacer
      if (isRow) (sizer as HTMLTableCellElement).colSpan = 100
      sizer.style.cssText = `height:${target - top}px;margin:0;padding:0;border:0;`
      el.parentNode?.insertBefore(spacer, el)
      for (let i = 0; i < 3; i++) {
        const newTop = el.getBoundingClientRect().top - container.getBoundingClientRect().top
        if (newTop >= target - 0.5) break
        sizer.style.height = `${parseFloat(sizer.style.height) + (target - newTop)}px`
      }
    }
  }
}

async function generateRasterPdfBlob(element: HTMLElement, filename: string): Promise<Blob> {
  const isA5 = element.classList.contains('print-a5') || !!element.querySelector('.print-a5')
  const opt = {
    margin: isA5 ? [6, 0, 6, 0] : [10, 0, 10, 0],
    filename,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: {
      scale: 2,
      useCORS: true,
      logging: false,
      scrollY: 0,
      scrollX: 0,
      onclone: (clonedDoc: Document) => {
        const style = clonedDoc.createElement('style')
        style.innerHTML = `
          body > div[style*="visibility: hidden"] img,
          body > div[style*="visibility:hidden"] img { display: inline !important; }
          .print-container, .print-container.print-a5, .print-container.print-a4 {
            padding-top: 0 !important; padding-bottom: 0 !important; width: 100% !important; max-width: 100% !important;
          }
          .items-table-wrapper { overflow: visible !important; border-radius: 0 !important; }
          .items-table-wrapper table { table-layout: auto !important; width: 100% !important; }
        `
        clonedDoc.head?.appendChild(style)
        wrapBareTextNodes(clonedDoc.body)
        keepBlocksWhole(clonedDoc, isA5)
      }
    },
    jsPDF: { unit: 'mm', format: isA5 ? 'a5' : 'a4', orientation: 'portrait' },
    pagebreak: { mode: [] }
  }
  // @ts-ignore
  let worker = html2pdf().set(opt).from(element)
  worker = cleanupBlankTrailingPage(worker)
  return worker.outputPdf('blob')
}

/**
 * Generates the invoice PDF. With `ctx` (the document and seller profile) the vector path is tried
 * first; the old screenshot method is used only if that is unavailable (e.g. no Edge/Chrome).
 */
export async function generateInvoicePdfBlob(
  element: HTMLElement | null,
  filename: string,
  ctx?: { doc: any; profile?: any },
): Promise<Blob> {
  if (ctx?.doc) {
    try {
      return await generateVectorPdfBlob(ctx.doc, ctx.profile, element)
    } catch (e) {
      console.warn('Vector PDF unavailable, falling back to screenshot PDF:', e)
    }
  }
  if (!element) throw new Error('No invoice element available for PDF fallback')
  return generateRasterPdfBlob(element, filename)
}
