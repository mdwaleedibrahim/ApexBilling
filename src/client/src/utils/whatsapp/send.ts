import { generateInvoicePdfBlob } from '../pdfHelper'
import { generatePaymentQrCardBlob } from '../qrImageHelper'
import { buildUpiLink } from '../upiHelper'
import { useDialogStore } from '../../store/useDialogStore'
import { useWhatsAppShareStore } from '../../store/useWhatsAppShareStore'
import { api } from '../api'
import { cleanPhoneForWhatsApp } from './phone'
import { generateWhatsAppMessage, generateWhatsAppReminderMessage } from './messages'
import { openWhatsAppChat, shareViaWebShareFallback } from './attachments'
import { commitPendingReminder, setPendingReminderCommit } from './reminder'

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] || '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

const AUTO_FAILURE_HELP: Record<string, string> = {
  not_on_whatsapp: 'This number is not on WhatsApp, so nothing was sent.',
  app_not_found: 'WhatsApp Desktop did not open. Make sure it is installed and signed in.',
  focus_failed: 'Could not bring WhatsApp to the front, so nothing was sent.',
  unsupported: 'Automatic sending works only when ApexBill runs on Windows.',
  busy: 'Another WhatsApp message is still being sent. Try again in a moment.',
}

/**
 * Sends message + attachments to the customer's chat in WhatsApp Desktop with no manual steps.
 * Returns true when the files went out. On any failure the modal stays open with the manual steps.
 */
async function autoSendViaDesktop(params: {
  phone: string
  text: string
  files: { name: string; blob: Blob }[]
}): Promise<boolean> {
  const store = useWhatsAppShareStore.getState()
  store.setIsAutoSharingStep2(true)
  try {
    const files = await Promise.all(params.files.map(async f => ({ name: f.name, dataBase64: await blobToBase64(f.blob) })))
    const res = await api.whatsapp.send({ phone: cleanPhoneForWhatsApp(params.phone), text: params.text, files })
    const ok = res.status === 'sent' || res.status === 'sent_unverified'
    if (ok) {
      store.setStep1Completed(true)
      store.setStep2Completed(true)
      // 'sent_unverified' still counts, but tell the user to glance at the chat
      store.setAutoShareResult(true, true, res.status === 'sent_unverified' ? res.message : null)
      return true
    }
    store.setAutoShareResult(true, false, AUTO_FAILURE_HELP[res.status] || res.message)
    return false
  } catch (e: any) {
    store.setAutoShareResult(true, false, `Could not reach the ApexBill service to send automatically (${e?.message || 'unknown error'}).`)
    return false
  } finally {
    store.setIsAutoSharingStep2(false)
  }
}

/**
 * Standard WhatsApp Share Entry Point
 */
export async function shareInvoiceViaWhatsApp(
  element: HTMLElement | null,
  doc: any,
  profile: any,
  getElementAsync?: () => Promise<HTMLElement | null>
): Promise<void> {
  const snap = typeof doc.customer_snapshot === 'string'
    ? (() => { try { return JSON.parse(doc.customer_snapshot) } catch { return {} } })()
    : (doc.customer_snapshot || {})
  const phone = doc.customer_phone || snap.phone || ''
  const filename = `${doc.doc_number}.pdf`

  // Fallback to Web Share option if no phone number exists
  if (!phone || phone.startsWith('NO_PHONE_')) {
    const el = element || (getElementAsync ? await getElementAsync() : null)
    await shareViaWebShareFallback(el, doc, profile, filename)
    return
  }

  const cleanedPhone = cleanPhoneForWhatsApp(phone)
  if (!cleanedPhone) {
    await useDialogStore.getState().show(
      `The phone number "${phone}" is not valid for WhatsApp. Update the customer's number (with country code if it is not Indian) and try again.`,
      false,
      'Invalid Phone Number'
    )
    return
  }
  const sellerSnap = typeof doc.seller_snapshot === 'string'
    ? (() => { try { return JSON.parse(doc.seller_snapshot) } catch { return null } })()
    : (doc.seller_snapshot || null)
  const storeName = sellerSnap?.business_name || profile?.business_name || 'ApexBill'

  const textMsg = generateWhatsAppMessage({
    docType: doc.doc_type,
    docNumber: doc.doc_number,
    storeName
  })

  // Show progress while the PDF is prepared and sent
  const store = useWhatsAppShareStore.getState()
  store.open({
    doc,
    phone,
    cleanedPhone,
    textMsg,
    filename,
    mode: 'share',
    isGeneratingPdf: true,
    pdfBlob: null
  })

  let pdf: Blob | null = null
  try {
    const el = element || (getElementAsync ? await getElementAsync() : null)
    pdf = await generateInvoicePdfBlob(el, filename, { doc, profile })
    store.setPdfBlob(pdf)
  } catch (e) {
    console.warn('PDF generation failed:', e)
    store.setIsGeneratingPdf(false)
  }

  if (pdf) {
    await autoSendViaDesktop({ phone, text: textMsg, files: [{ name: filename, blob: pdf }] })
  } else {
    // No PDF to attach: open the chat with the text so the user can still send it
    openWhatsAppChat(phone, textMsg)
    store.setStep1Completed(true)
    store.setAutoShareResult(true, false, 'The PDF could not be prepared, so only the message was opened in WhatsApp.')
  }
}

/**
 * Creditor Payment Reminder Entry Point:
 * Orchestrates sending payment reminder to creditor with balance due, invoice PDF, and UPI QR link.
 */
export async function sendPaymentReminderViaWhatsApp(
  element: HTMLElement | null,
  doc: any,
  profile: any,
  getElementAsync?: () => Promise<HTMLElement | null>,
  onReminderSent?: (newCount: number) => void
): Promise<void> {
  const snap = typeof doc.customer_snapshot === 'string'
    ? (() => { try { return JSON.parse(doc.customer_snapshot) } catch { return {} } })()
    : (doc.customer_snapshot || {})
  const phone = doc.customer_phone || snap.phone || ''
  const filename = `${doc.doc_number}.pdf`

  // Validate phone number
  if (!phone || phone.startsWith('NO_PHONE_')) {
    await useDialogStore.getState().show(
      `No phone number found for this customer on invoice ${doc.doc_number}.\n\nPlease update the customer's phone number in Customers or edit the invoice to send a WhatsApp payment reminder.`,
      false,
      'Missing Customer Phone'
    )
    return
  }

  // Calculate reminder number for this invoice (1, 2, 3...)
  const currentCount = Number(doc.reminder_count) || 0
  const reminderNumber = currentCount + 1

  // The count is saved only after the reminder actually goes out (see commitPendingReminder)
  setPendingReminderCommit(doc.id ? () => {
    api.documents.recordReminder(doc.id).then((res) => {
      if (res?.reminder_count) {
        doc.reminder_count = res.reminder_count
        onReminderSent?.(res.reminder_count)
      }
    }).catch(err => {
      console.warn('Failed to record reminder count on backend:', err)
    })
    doc.reminder_count = reminderNumber
    onReminderSent?.(reminderNumber)
  } : null)

  const cleanedPhone = cleanPhoneForWhatsApp(phone)
  if (!cleanedPhone) {
    setPendingReminderCommit(null)
    await useDialogStore.getState().show(
      `The phone number "${phone}" is not valid for WhatsApp. Update the customer's number (with country code if it is not Indian) and try again.`,
      false,
      'Invalid Phone Number'
    )
    return
  }
  const sellerSnap = typeof doc.seller_snapshot === 'string'
    ? (() => { try { return JSON.parse(doc.seller_snapshot) } catch { return null } })()
    : (doc.seller_snapshot || null)
  const seller = sellerSnap || profile || {}
  const storeName = seller?.business_name || profile?.business_name || 'ApexBill'

  const balanceDue = Math.max(0, Number(doc.grand_total || 0) - Number(doc.paid_amount || 0))
  const defaultUpiAcc = profile?.upiAccounts?.find((a: any) => a.is_default) || profile?.upiAccounts?.[0]
  const upiId = doc.selected_upi_id || seller?.active_upi_id || profile?.active_upi_id || defaultUpiAcc?.upi_id || (seller?.phone ? `${seller.phone}@upi` : null)
  const payeeName = defaultUpiAcc?.payee_name || seller?.business_name || profile?.business_name || 'Merchant'

  const upiLink = upiId
    ? buildUpiLink({
        upiId,
        payeeName,
        amount: balanceDue,
        docNumber: doc.doc_number,
        note: `Invoice ${doc.doc_number} Balance Due`
      })
    : null

  const customerName = doc.customer_name || snap.name || ''

  const textMsg = generateWhatsAppReminderMessage({
    docNumber: doc.doc_number,
    docDate: doc.doc_date,
    grandTotal: Number(doc.grand_total || 0),
    paidAmount: Number(doc.paid_amount || 0),
    balanceDue,
    customerName,
    storeName,
    upiId,
    payeeName,
    upiLink: upiLink || undefined,
    reminderNumber
  })

  const qrFilename = `${doc.doc_number}-Payment-QR.png`

  // Open the 2-step modal in reminder mode immediately
  const store = useWhatsAppShareStore.getState()
  store.open({
    doc,
    phone,
    cleanedPhone,
    textMsg,
    filename,
    qrFilename,
    mode: 'reminder',
    reminderNumber,
    balanceDue,
    upiLink,
    upiId,
    payeeName,
    isGeneratingPdf: true,
    isGeneratingQr: true,
    pdfBlob: null,
    qrBlob: null,
    qrDataUrl: null
  })

  // Generate the PDF and the QR scanner card image, then send both automatically
  let generatedPdf: Blob | null = null
  let generatedQr: Blob | null = null

  try {
    // Generate PDF and QR scanner card in parallel
    const resolvedElement = element || (getElementAsync ? await getElementAsync() : null)
    const pdfTask = generateInvoicePdfBlob(resolvedElement, filename, { doc, profile })
      .then((blob) => {
        generatedPdf = blob
        store.setPdfBlob(blob)
      })
      .catch((e) => {
        console.warn('PDF generation failed for reminder:', e)
        store.setIsGeneratingPdf(false)
      })

    const qrTask = (async () => {
      try {
        // Brief tick to ensure hidden QR canvas element is painted in the DOM
        await new Promise(r => setTimeout(r, 60))
        const qrCanvas = document.getElementById('reminder-qr-canvas') as HTMLCanvasElement | null
        const qrResult = await generatePaymentQrCardBlob({
          qrCanvasElement: qrCanvas,
          upiLink: upiLink || '',
          docNumber: doc.doc_number,
          docDate: doc.doc_date,
          grandTotal: Number(doc.grand_total || 0),
          paidAmount: Number(doc.paid_amount || 0),
          balanceDue,
          customerName,
          storeName,
          upiId,
          payeeName,
          reminderNumber
        })
        generatedQr = qrResult.blob
        store.setQrBlob(qrResult.blob, qrResult.dataUrl)
      } catch (e) {
        console.warn('QR scanner card generation error:', e)
        store.setIsGeneratingQr(false)
      }
    })()

    await Promise.all([pdfTask, qrTask])

    // 3. Send everything to the chat through WhatsApp Desktop
    if (generatedPdf) {
      const files = [{ name: filename, blob: generatedPdf }]
      if (generatedQr) files.push({ name: qrFilename, blob: generatedQr })
      const sent = await autoSendViaDesktop({ phone, text: textMsg, files })
      if (sent) commitPendingReminder()
    } else {
      openWhatsAppChat(phone, textMsg)
      store.setStep1Completed(true)
      store.setAutoShareResult(true, false, 'The invoice PDF could not be prepared, so only the reminder text was opened in WhatsApp.')
    }
  } catch (err) {
    console.error('Reminder generation failed:', err)
  }
}
