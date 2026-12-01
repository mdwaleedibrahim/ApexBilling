import { formatINR, formatDate } from '../upiHelper'

/**
 * Generates direct share text with ONLY doc number & store name
 */
export function generateWhatsAppMessage(doc: { docType: string; docNumber: string; storeName?: string }): string {
  const isInvoice = doc.docType === 'INVOICE'
  const typeLabel = isInvoice ? 'TAX INVOICE' : 'QUOTATION'
  
  let msg = `*${typeLabel}: ${doc.docNumber}*`
  if (doc.storeName) {
    msg += `\n*Store:* ${doc.storeName}`
  }
  return msg
}

/**
 * Generates direct payment reminder message for creditor with balance due, invoice details and UPI deep link
 */
export function generateWhatsAppReminderMessage(params: {
  docNumber: string
  docDate?: string
  grandTotal: number
  paidAmount: number
  balanceDue: number
  customerName?: string
  storeName?: string
  upiId?: string | null
  payeeName?: string | null
  upiLink?: string | null
  reminderNumber?: number
}): string {
  const {
    docNumber,
    docDate,
    grandTotal,
    paidAmount,
    balanceDue,
    customerName,
    storeName,
    upiId,
    payeeName,
    upiLink,
    reminderNumber
  } = params

  const reminderNum = reminderNumber && reminderNumber > 0 ? reminderNumber : 1
  let msg = `🔔 *PAYMENT REMINDER - ${reminderNum}*`
  if (storeName) {
    msg += `\n*From:* ${storeName}`
  }
  if (customerName && customerName.trim()) {
    msg += `\n\nDear *${customerName.trim()}*,`
  } else {
    msg += `\n\nDear Customer,`
  }
  msg += `\nThis is a gentle reminder regarding the outstanding balance for your invoice.`
  msg += `\n\n📄 *Invoice No:* ${docNumber}`
  if (docDate) {
    msg += `\n📅 *Invoice Date:* ${formatDate(docDate)}`
  }
  msg += `\n💰 *Total Amount:* ${formatINR(grandTotal)}`
  if (paidAmount > 0) {
    msg += `\n✅ *Amount Paid:* ${formatINR(paidAmount)}`
  }
  msg += `\n⚠️ *Balance Due: ${formatINR(balanceDue)}*`

  if (upiId) {
    msg += `\n\n━━━━━━━━━━━━━━━━━━━━`
    msg += `\n⚡ *Instant UPI Payment Details*`
    msg += `\n*UPI ID:* \`${upiId}\``
    if (payeeName) {
      msg += `\n*Payee:* ${payeeName}`
    }
    msg += `\n*Amount to Pay:* ${formatINR(balanceDue)}`
    if (upiLink) {
      msg += `\n*UPI Pay Link:* ${upiLink}`
    }
    msg += `\n━━━━━━━━━━━━━━━━━━━━`
  }

  msg += `\n\nPlease find your invoice attached with the payment QR code. Kindly clear the outstanding balance at your earliest convenience.`
  msg += `\nThank you for your business!`
  return msg
}
