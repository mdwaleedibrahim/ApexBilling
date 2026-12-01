/**
 * whatsappHelper.tsx
 * Barrel: WhatsApp sending and payment reminders for WhatsApp Desktop.
 * Implementation lives in ./whatsapp/ (phone, messages, attachments, reminder, send, ShareModal).
 *
 * Normal path: the PDF (and, for reminders, the UPI QR image) is generated, then the local
 * ApexBill service drives WhatsApp Desktop to send it to the customer's chat. Fallback path: the
 * modal stays open with the manual buttons. A reminder number is only used up once really sent.
 */
export { WhatsAppIcon } from './whatsapp/WhatsAppIcon'
export { cleanPhoneForWhatsApp } from './whatsapp/phone'
export { generateWhatsAppMessage, generateWhatsAppReminderMessage } from './whatsapp/messages'
export {
  openWhatsAppChat,
  openWhatsAppWeb,
  shareInvoiceAndQrAttachments,
  sharePdfAttachment,
} from './whatsapp/attachments'
export { commitPendingReminder, discardPendingReminder } from './whatsapp/reminder'
export { shareInvoiceViaWhatsApp, sendPaymentReminderViaWhatsApp } from './whatsapp/send'
export { WhatsAppShareModal } from './whatsapp/ShareModal'
