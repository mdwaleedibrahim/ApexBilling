// Pure helpers for A4InvoiceTemplate (no markup)

export const formatPaymentDate = (dStr: string) => {
  if (!dStr) return ''
  const parts = dStr.split('T')[0].split('-')
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`
  }
  const d = new Date(dStr)
  if (isNaN(d.getTime())) return dStr
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}-${month}-${year}`
}

// Parse payment history for credit invoices
export function parsePaymentHistory(doc: any, isCredit: boolean): Array<{ date: string; amount: number; mode?: string }> {
  try {
    if (doc.payment_history) {
      const parsed = typeof doc.payment_history === 'string' ? JSON.parse(doc.payment_history) : doc.payment_history
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch { }
  if ((doc.paid_amount || 0) > 0 && isCredit) {
    return [{ date: doc.doc_date, amount: doc.paid_amount || 0, mode: doc.partial_payment_mode || 'CASH' }]
  }
  return []
}

export function parseTerms(doc: any): string[] {
  if (!doc.terms_and_conditions) return []
  try {
    const parsed = typeof doc.terms_and_conditions === 'string'
      ? JSON.parse(doc.terms_and_conditions)
      : doc.terms_and_conditions
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function computeDiscountTotals(doc: any, items: any[]) {
  // Document discount percentage and rate (applied via discount % panel)
  const docDiscountPct = parseFloat(doc.discount_pct) || 0
  const pctDiscountRate = docDiscountPct > 0
    ? (docDiscountPct / 100)
    : (doc.gross_subtotal > 0 && (doc.discount_amount || 0) > 0
      ? ((doc.discount_amount || 0) / doc.gross_subtotal)
      : 0)
  const displayedDiscountPct = docDiscountPct > 0
    ? docDiscountPct
    : Math.round(pctDiscountRate * 100)

  // Additional flat rupee discount (applied via ₹ panel)
  const additionalRupeeDiscount = parseFloat(doc.additional_discount) || 0

  // Displayed subtotal: net after percentage discount, before flat rupee discount
  const pctDiscountAmount = doc.discount_amount != null
    ? parseFloat(doc.discount_amount)
    : ((doc.gross_subtotal || 0) * pctDiscountRate)
  const displayedSubtotal = Math.max(0, (doc.gross_subtotal || 0) - pctDiscountAmount)

  // Total customer savings across MRP markdown, percent discount, and rupee discount
  const totalSavings = items.reduce((sum: number, item: any) => {
    const mrp = parseFloat(item.mrp) || 0
    const origPrice = parseFloat(item.unit_price) || 0
    const qty = parseFloat(item.quantity) || 0
    const displayedPrice = origPrice * (1 - pctDiscountRate)
    const basePrice = mrp > origPrice ? mrp : origPrice
    const itemSaving = (basePrice - displayedPrice) * qty
    return itemSaving > 0.005 ? sum + itemSaving : sum
  }, 0) + additionalRupeeDiscount

  // Overall bill taxable amount, CGST, and SGST (recalculated after deducting additional_discount from Grand Total)
  const additionalDiscountRate = (additionalRupeeDiscount > 0 && displayedSubtotal > 0)
    ? (additionalRupeeDiscount / displayedSubtotal)
    : 0

  const summaryTax = items.reduce(
    (acc: { taxable: number; cgst: number; sgst: number }, item: any) => {
      const origPrice = parseFloat(item.unit_price) || 0
      const displayedPrice = origPrice * (1 - pctDiscountRate)
      const qty = parseFloat(item.quantity) || 1
      const lineTotal = qty * displayedPrice
      const gstRate = parseFloat(item.gst_rate) || 0
      const gstFactor = 1 + gstRate / 100

      if (additionalDiscountRate > 0) {
        const postAddlGross = lineTotal * (1 - additionalDiscountRate)
        const postTaxable = postAddlGross / gstFactor
        const postGst = postAddlGross - postTaxable
        acc.taxable += postTaxable
        acc.cgst += postGst / 2
        acc.sgst += postGst / 2
      } else {
        const lineTaxable = gstFactor > 0 ? (lineTotal / gstFactor) : lineTotal
        const lineGst = lineTotal - lineTaxable
        acc.taxable += lineTaxable
        acc.cgst += lineGst / 2
        acc.sgst += lineGst / 2
      }
      return acc
    },
    { taxable: 0, cgst: 0, sgst: 0 }
  )

  const docTaxableAmount = (doc.taxable_amount != null && additionalDiscountRate === 0)
    ? doc.taxable_amount
    : summaryTax.taxable
  const docCgstTotal = (doc.cgst_total != null && additionalDiscountRate === 0)
    ? doc.cgst_total
    : summaryTax.cgst
  const docSgstTotal = (doc.sgst_total != null && additionalDiscountRate === 0)
    ? doc.sgst_total
    : summaryTax.sgst

  return {
    pctDiscountRate,
    displayedDiscountPct,
    additionalRupeeDiscount,
    displayedSubtotal,
    totalSavings,
    docTaxableAmount,
    docCgstTotal,
    docSgstTotal,
  }
}
