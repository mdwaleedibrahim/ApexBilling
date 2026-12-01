import { generateInvoicePdfBlob } from '../pdfHelper'
import { formatINR } from '../upiHelper'
import { useDialogStore } from '../../store/useDialogStore'
import { cleanPhoneForWhatsApp } from './phone'

/**
 * Step 1: Direct WhatsApp Share
 * Directly launches WhatsApp to the contact's chat with prefilled text (no Web Share menu).
 * Exactly matches standard shareInvoiceViaWhatsApp behavior.
 */
export function openWhatsAppChat(phone: string, text: string): void {
  const cleanedPhone = cleanPhoneForWhatsApp(phone)
  const encodedText = encodeURIComponent(text)
  
  // 1. Try native desktop URI scheme first (whatsapp://)
  const nativeUri = `whatsapp://send?phone=${cleanedPhone}&text=${encodedText}`
  const a = document.createElement('a')
  a.href = nativeUri
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

/**
 * Fallback to open WhatsApp Web in a new tab if desktop client is not available
 */
export function openWhatsAppWeb(phone: string, text: string): void {
  const cleanedPhone = cleanPhoneForWhatsApp(phone)
  const encodedText = encodeURIComponent(text)
  window.open(`https://web.whatsapp.com/send?phone=${cleanedPhone}&text=${encodedText}`, '_blank')
}

/**
 * Step 2: Attachment Share
 * Shares attachments (Invoice PDF + Payment QR Code Scanner Image) via the OS Share Menu.
 * Because Step 1 opened the customer chat, the customer is positioned at the top of the WhatsApp share list.
 */
export async function shareInvoiceAndQrAttachments(params: {
  pdfBlob: Blob
  qrBlob?: Blob | null
  pdfFilename: string
  qrFilename?: string
  title?: string
}): Promise<boolean> {
  const { pdfBlob, qrBlob, pdfFilename, qrFilename, title } = params
  let shareRefused = false // the browser refused to open the share sheet (not the same as the user cancelling)

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const pdfFile = new File([pdfBlob], pdfFilename, { type: 'application/pdf' })
    const filesToShare: File[] = [pdfFile]

    if (qrBlob && qrFilename) {
      filesToShare.push(new File([qrBlob], qrFilename, { type: 'image/png' }))
    }

    const multiShareData: ShareData = {
      title: title || pdfFilename,
      files: filesToShare,
    }

    // 1. Try sharing BOTH files (Invoice PDF + QR Scanner Image)
    if (navigator.canShare && navigator.canShare(multiShareData)) {
      try {
        await navigator.share(multiShareData)
        return true
      } catch (err: any) {
        if (err?.name === 'AbortError') return false
        shareRefused = true
        console.warn('Multi-file navigator.share error, trying fallback:', err)
      }
    }

    // 2. Fallback: single-file PDF share if multi-file is rejected by platform
    const singleShareData: ShareData = {
      title: title || pdfFilename,
      files: [pdfFile],
    }
    if (navigator.canShare && navigator.canShare(singleShareData)) {
      try {
        await navigator.share(singleShareData)
        if (qrBlob && qrFilename) {
          triggerBlobDownload(qrBlob, qrFilename)
        }
        return true
      } catch (err: any) {
        if (err?.name === 'AbortError') return false
        shareRefused = true
        console.warn('Single file navigator.share error:', err)
      }
    }
  }

  // Fallback: If Web Share API is unsupported, download both files
  triggerBlobDownload(pdfBlob, pdfFilename)
  if (qrBlob && qrFilename) {
    triggerBlobDownload(qrBlob, qrFilename)
  }
  // Files were only downloaded. If the share sheet was refused, don't claim it was shared.
  return !shareRefused
}

export async function sharePdfAttachment(pdfBlob: Blob, filename: string): Promise<boolean> {
  return shareInvoiceAndQrAttachments({ pdfBlob, pdfFilename: filename })
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/**
 * Fallback to Web Share option when customer has no phone number.
 * Shares invoice details & PDF attachment through system Web Share or download.
 */
export async function shareViaWebShareFallback(
  element: HTMLElement | null,
  doc: any,
  profile: any,
  filename: string
): Promise<void> {
  const isInvoice = doc.doc_type === 'INVOICE'
  const typeLabel = isInvoice ? 'TAX INVOICE' : 'QUOTATION'
  const sellerSnap = typeof doc.seller_snapshot === 'string'
    ? (() => { try { return JSON.parse(doc.seller_snapshot) } catch { return null } })()
    : (doc.seller_snapshot || null)
  const storeName = sellerSnap?.business_name || profile?.business_name || 'ApexBill'

  let shareText = `*${typeLabel}: ${doc.doc_number}*`
  if (storeName) shareText += `\n*Store:* ${storeName}`
  if (doc.doc_date) shareText += `\n*Date:* ${doc.doc_date}`
  if (doc.grand_total != null) shareText += `\n*Total Amount:* ${formatINR(Number(doc.grand_total))}`

  // 1. Generate PDF blob if element is provided
  let pdfBlob: Blob | null = null
  if (element) {
    try {
      pdfBlob = await generateInvoicePdfBlob(element, filename, { doc, profile })
    } catch (e) {
      console.warn('PDF generation failed for web share fallback:', e)
    }
  }

  // 2. Attempt Web Share API
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    if (pdfBlob) {
      try {
        const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' })
        const shareDataWithFile: ShareData = {
          title: `${typeLabel} - ${doc.doc_number}`,
          text: shareText,
          files: [pdfFile]
        }

        if (navigator.canShare && navigator.canShare(shareDataWithFile)) {
          await navigator.share(shareDataWithFile)
          return
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        console.warn('Web share with file failed, falling back to text:', err)
      }
    }

    // Try text-only web share if file sharing wasn't supported
    try {
      const shareDataText: ShareData = {
        title: `${typeLabel} - ${doc.doc_number}`,
        text: shareText
      }
      if (!navigator.canShare || navigator.canShare(shareDataText)) {
        await navigator.share(shareDataText)
        if (pdfBlob) {
          triggerBlobDownload(pdfBlob, filename)
        }
        return
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      console.warn('Web share text failed:', err)
    }
  }

  // 3. Fallback when Web Share is unsupported on this browser/environment
  if (pdfBlob) {
    triggerBlobDownload(pdfBlob, filename)
  }
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareText)
    }
  } catch {}

  await useDialogStore.getState().show(
    `No phone number on document.\n\nInvoice details copied to clipboard${pdfBlob ? ' and PDF downloaded' : ''}.\nYou can now share the details and file through any app or email.`,
    false,
    'Share Document'
  )
}
