// components/print/A4InvoiceTemplate.tsx — Compact, minimalist, editorial GST A4/A5 print & view layout
import { buildUpiLink, formatINR } from '../../utils/upiHelper'
import { checkFitsInA5 } from '../../utils/printHelper'
import { parsePaymentHistory, parseTerms, computeDiscountTotals } from './invoice/invoiceCalc'
import InvoiceHeader from './invoice/InvoiceHeader'
import PartyPaymentCards from './invoice/PartyPaymentCards'
import InvoiceItemsTable from './invoice/InvoiceItemsTable'
import AmountInWordsCard from './invoice/AmountInWordsCard'
import RemittanceBlock from './invoice/RemittanceBlock'
import { TermsCard, NotesCard } from './invoice/TermsAndNotes'
import TotalsSummary from './invoice/TotalsSummary'
import InvoiceFooter from './invoice/InvoiceFooter'

export { checkFitsInA5 }

export default function A4InvoiceTemplate({
  doc,
  profile,
  qrMode = 'default',
  fontScale = 1,
  pageSize = 'auto',
}: {
  doc: any
  profile?: any
  qrMode?: 'default' | 'balance'
  fontScale?: number
  pageSize?: 'auto' | 'A4' | 'A5'
}) {
  if (!doc) return null
  const sellerSnap = (() => {
    try {
      if (doc.seller_snapshot) {
        return typeof doc.seller_snapshot === 'string' ? JSON.parse(doc.seller_snapshot) : doc.seller_snapshot
      }
    } catch { }
    return null
  })()
  const seller = sellerSnap || profile || {}
  const items = doc.items || []
  const snap = (() => { try { return JSON.parse(doc.customer_snapshot) } catch { return {} } })()
  const defaultUpiAcc = profile?.upiAccounts?.find((a: any) => a.is_default) || profile?.upiAccounts?.[0]
  const upiId = doc.selected_upi_id || seller?.active_upi_id || profile?.active_upi_id || defaultUpiAcc?.upi_id || (seller?.phone ? `${seller.phone}@upi` : null)
  const payeeName = defaultUpiAcc?.payee_name || seller?.business_name || profile?.business_name || 'Merchant'

  const isQuotation = doc.doc_type === 'QUOTATION'
  const isPaid = !isQuotation && doc.payment_status === 'PAID'
  const isOverdue = !isQuotation && doc.payment_status === 'UNPAID'
  const isPartial = !isQuotation && doc.payment_status === 'PARTIAL'
  const isCredit = !isQuotation && doc.payment_mode === 'CREDIT'
  const balanceDue = Math.max(0, doc.grand_total - (doc.paid_amount || 0))


  // Parse payment history for credit invoices
  const paymentHistory = parsePaymentHistory(doc, isCredit)

  // Current partial payment: always use the current partial payment transaction amount, not total partial payments
  const currentPartialPayment = paymentHistory.length > 0
    ? (paymentHistory[paymentHistory.length - 1]?.amount || doc.paid_amount || 0)
    : (doc.paid_amount || 0)

  // QR amount calculation:
  // For partial payments: always show current partial payment
  // For updated invoices: show delta only if edited to change the total value and not set to FULL
  const isEditedWithChangedTotal = (doc.revision_number && doc.revision_number > 1) && paymentHistory.length > 1
  const isQrDelta = isEditedWithChangedTotal && doc.qr_amount_type !== 'FULL'
  const deltaAmount = isQrDelta ? (paymentHistory[paymentHistory.length - 1]?.amount || 0) : 0

  const qrAmount = (qrMode === 'balance' && balanceDue > 0)
    ? balanceDue
    : (isPartial
      ? currentPartialPayment
      : (isQrDelta && deltaAmount > 0 ? deltaAmount : doc.grand_total))

  const qrHeader = (qrMode === 'balance' && balanceDue > 0)
    ? `Scan to pay balance due (${formatINR(balanceDue)})`
    : (isPartial
      ? `Scan to pay partial (${formatINR(currentPartialPayment)})`
      : (isQrDelta && deltaAmount > 0
        ? `Scan to pay delta (${formatINR(deltaAmount)})`
        : 'Scan to pay'))

  const upiLink = upiId
    ? buildUpiLink({
      upiId,
      payeeName,
      amount: qrAmount,
      docNumber: doc.doc_number,
      note: qrMode === 'balance' ? `Invoice ${doc.doc_number} Balance Due` : undefined
    })
    : null
  const hideTax = !!doc.hide_tax_on_invoice
  const hidePrice = hideTax && !!doc.hide_price_on_invoice
  const hideDiscount = !!doc.hide_discount


  // Refined accents: Clean Indigo for Invoices, Crisp Ocean for Quotations
  const accentColor = isQuotation ? '#0284c7' : '#4338ca'

  const termsList: string[] = parseTerms(doc)

  const {
    pctDiscountRate,
    displayedDiscountPct,
    additionalRupeeDiscount,
    displayedSubtotal,
    totalSavings,
    docTaxableAmount,
    docCgstTotal,
    docSgstTotal,
  } = computeDiscountTotals(doc, items)

  const isA5 = pageSize === 'A5' || (pageSize === 'auto' && checkFitsInA5(doc, fontScale))
  const showQr = (((seller?.enable_scan_to_pay ?? profile?.enable_scan_to_pay) !== 0 && (seller?.enable_scan_to_pay ?? profile?.enable_scan_to_pay) !== false) || (qrMode === 'balance' && balanceDue > 0)) && !isQuotation && upiLink

  return (
    <div
      className={`print-container ${isA5 ? 'print-a5' : 'print-a4'} bg-white text-gray-900 relative`}
      style={{
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        color: '#0f172a',
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: '100%',
        margin: '0 auto',
        padding: isA5 ? '12px 16px' : '18px 24px',
        fontSize: `${fontScale * (isA5 ? 0.92 : 1)}em`,
        lineHeight: 1.35,
      }}
    >
      {/* Watermarks */}
      {isPaid && (
        <div style={{ position: 'absolute', top: '38%', left: '22%', opacity: 0.05, transform: 'rotate(-25deg)', fontSize: isA5 ? 75 : 110, fontWeight: 900, color: '#059669', pointerEvents: 'none', zIndex: 0, letterSpacing: '0.08em' }}>PAID</div>
      )}
      {isOverdue && (
        <div style={{ position: 'absolute', top: '38%', left: '16%', opacity: 0.05, transform: 'rotate(-25deg)', fontSize: isA5 ? 75 : 110, fontWeight: 900, color: '#dc2626', pointerEvents: 'none', zIndex: 0, letterSpacing: '0.08em' }}>OVERDUE</div>
      )}

      <InvoiceHeader doc={doc} seller={seller} isA5={isA5} isQuotation={isQuotation} accentColor={accentColor} />

      <PartyPaymentCards doc={doc} snap={snap} isA5={isA5} isQuotation={isQuotation} isPartial={isPartial} isPaid={isPaid} balanceDue={balanceDue} />

      <InvoiceItemsTable items={items} profile={profile} seller={seller} isA5={isA5} hideTax={hideTax} hidePrice={hidePrice} hideDiscount={hideDiscount} pctDiscountRate={pctDiscountRate} displayedDiscountPct={displayedDiscountPct} />

      {/* ── 4. Unified Totals & Remittance Grid ── */}
      <div className="avoid-break" style={{ display: 'grid', gridTemplateColumns: isA5 ? '1fr 215px' : '1fr 265px', gap: isA5 ? 8 : 14, alignItems: 'start', breakInside: 'avoid', pageBreakInside: 'avoid' }}>

        {/* Left Column: Words, Bank Details, QR & Notes */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: isA5 ? 6 : 8 }}>
          <AmountInWordsCard doc={doc} isA5={isA5} isQuotation={isQuotation} accentColor={accentColor} totalSavings={totalSavings} />

          <RemittanceBlock seller={seller} showQr={showQr} upiLink={upiLink} qrMode={qrMode} balanceDue={balanceDue} isA5={isA5} accentColor={accentColor} />

          <TermsCard termsList={termsList} isA5={isA5} />

          <NotesCard doc={doc} isA5={isA5} />
        </div>

        <TotalsSummary doc={doc} isA5={isA5} isPartial={isPartial} isCredit={isCredit} hideTax={hideTax} balanceDue={balanceDue} paymentHistory={paymentHistory} displayedSubtotal={displayedSubtotal} additionalRupeeDiscount={additionalRupeeDiscount} docTaxableAmount={docTaxableAmount} docCgstTotal={docCgstTotal} docSgstTotal={docSgstTotal} />
      </div>

      <InvoiceFooter doc={doc} isA5={isA5} isQuotation={isQuotation} />
    </div>
  )
}
