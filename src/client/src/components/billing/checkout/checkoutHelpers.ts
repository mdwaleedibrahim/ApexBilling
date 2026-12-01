/** Pure helpers used when building the document payload at checkout. */

export function resolveFinalTerms({ selectedTerms, editingDocId, docType, sellerProfile }: {
  selectedTerms: string[] | undefined
  editingDocId: any
  docType: string
  sellerProfile: any
}): string[] {
  // Safety check: ensure quotation terms are submitted for quotations, and invoice terms for invoices
  let finalTerms = selectedTerms || []
  if (!editingDocId) {
    const isQuotation = docType === 'QUOTATION'
    let invTerms: string[] = []
    let quotTerms: string[] = []
    try {
      const invParsed = typeof sellerProfile?.invoice_terms === 'string' ? JSON.parse(sellerProfile.invoice_terms) : sellerProfile?.invoice_terms
      invTerms = Array.isArray(invParsed) && invParsed.length ? invParsed : ["Goods once sold can't be returned", "Goods can be exchanged with valid bill within 7 days of purchase", "All disputes are subjected to Nalgonda jurisdiction only"]
    } catch { invTerms = ["Goods once sold can't be returned", "Goods can be exchanged with valid bill within 7 days of purchase", "All disputes are subjected to Nalgonda jurisdiction only"] }
    try {
      const quotParsed = typeof sellerProfile?.quotation_terms === 'string' ? JSON.parse(sellerProfile.quotation_terms) : sellerProfile?.quotation_terms
      quotTerms = Array.isArray(quotParsed) && quotParsed.length ? quotParsed : ["Quotation valid for 3 days only"]
    } catch { quotTerms = ["Quotation valid for 3 days only"] }

    if (isQuotation && (finalTerms.length === 0 || finalTerms.every((t: string) => invTerms.includes(t) && !quotTerms.includes(t)))) {
      finalTerms = quotTerms
    } else if (!isQuotation && (finalTerms.length === 0 || finalTerms.every((t: string) => quotTerms.includes(t) && !invTerms.includes(t)))) {
      finalTerms = invTerms
    }
  }
  return finalTerms
}

export function computeFinalPayment({ pm, ps, isOriginallyPaid, isTotalIncreased, totals, deltaAmount, paidAmount, partialPaymentMode, store }: {
  pm: string
  ps: string
  isOriginallyPaid: boolean
  isTotalIncreased: boolean
  totals: { grandTotal: number }
  deltaAmount: number
  paidAmount: number
  partialPaymentMode: string | null
  store: { originalGrandTotal?: number | null; previouslyPaidAmount?: number | null }
}): { finalPaidAmount: number; finalPartialMode: string | null; finalPaymentStatus: string } {
  let finalPaidAmount = 0
  let finalPartialMode = null
  let finalPaymentStatus = ps

  if (isOriginallyPaid && !isTotalIncreased) {
    // Requirement 3: Total is same on previously settled invoice
    finalPaidAmount = totals.grandTotal
    finalPaymentStatus = 'PAID'
    finalPartialMode = null
  } else if (isOriginallyPaid && isTotalIncreased) {
    // Requirement 3: Total increased on previously settled invoice
    if (pm === 'CASH' || pm === 'UPI') {
      finalPaidAmount = totals.grandTotal
      finalPaymentStatus = 'PAID'
      finalPartialMode = pm === 'UPI' ? 'UPI' : 'CASH'
    } else if (pm === 'CREDIT') {
      if (ps === 'PAID') {
        finalPaidAmount = totals.grandTotal
        finalPaymentStatus = 'PAID'
        finalPartialMode = partialPaymentMode || 'CASH'
      } else if (ps === 'PARTIAL') {
        const added = Math.min(deltaAmount, Math.max(0, paidAmount))
        finalPaidAmount = (store.originalGrandTotal || 0) + added
        finalPaymentStatus = finalPaidAmount >= totals.grandTotal - 0.01 ? 'PAID' : 'PARTIAL'
        finalPartialMode = partialPaymentMode || 'CASH'
      } else {
        // UNPAID on the delta:
        finalPaidAmount = store.originalGrandTotal || 0
        finalPaymentStatus = 'PARTIAL'
        finalPartialMode = null
      }
    }
  } else if (pm === 'CREDIT') {
    if (ps === 'PARTIAL') {
      finalPaidAmount = Math.min(totals.grandTotal, (store.previouslyPaidAmount || 0) + Math.max(0, paidAmount))
      finalPartialMode = partialPaymentMode || 'CASH'
      // Requirement 4: If credit is fully paid, set status as PAID
      if (finalPaidAmount >= totals.grandTotal - 0.01) {
        finalPaymentStatus = 'PAID'
      }
    } else if (ps === 'PAID') {
      finalPaidAmount = totals.grandTotal
      finalPartialMode = partialPaymentMode || 'CASH'
      finalPaymentStatus = 'PAID'
    } else {
      finalPaidAmount = 0
      finalPartialMode = null
      finalPaymentStatus = 'UNPAID'
    }
  } else if (ps === 'PAID') {
    finalPaidAmount = totals.grandTotal
  }
  return { finalPaidAmount, finalPartialMode, finalPaymentStatus }
}

export function buildDocCreatedAt(docDate: string, docTime: string): string | undefined {
  let docCreatedAt: string | undefined = undefined
  if (docDate) {
    const timeParts = (docTime && docTime.trim() ? docTime.trim() : '12:00').split(':').map(Number)
    const dateParts = docDate.split('-').map(Number)
    const dt = new Date(dateParts[0], (dateParts[1] || 1) - 1, dateParts[2] || 1, timeParts[0] || 0, timeParts[1] || 0, 0)
    if (!isNaN(dt.getTime())) docCreatedAt = dt.toISOString()
  }
  return docCreatedAt
}
