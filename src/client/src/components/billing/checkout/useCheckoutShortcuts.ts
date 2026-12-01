import { useEffect, useRef } from 'react'

/** F7 cash / F8 UPI / F4 quotation-or-unpaid keyboard shortcuts for the checkout card. */
export function useCheckoutShortcuts({ submittingRef, handleSubmit, handleUpiCheckout, paymentMode, isEditing, editingDocId, isOriginallyPaid, isTotalIncreased, grandTotal, qrAmountType, docType, setDocType }: {
  submittingRef: { current: boolean }
  handleSubmit: (mode?: string, status?: string) => void | Promise<void>
  handleUpiCheckout: () => void
  paymentMode: string
  isEditing: boolean
  editingDocId: any
  isOriginallyPaid: boolean
  isTotalIncreased: boolean
  grandTotal: number
  qrAmountType: string | null
  docType: string
  setDocType: (t: any) => void
}) {
  const handleSubmitRef = useRef(handleSubmit)
  handleSubmitRef.current = handleSubmit
  const handleUpiCheckoutRef = useRef(handleUpiCheckout)
  handleUpiCheckoutRef.current = handleUpiCheckout

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (submittingRef.current) return
      // Hide & disable F7/F8 quick checkouts when in CREDIT payment mode
      if (paymentMode === 'CREDIT') return
      // Requirement 4: disable F7/F8 if total <= 0 (new) or total unchanged (editing paid invoice)
      if (!isEditing && grandTotal <= 0) return
      if (isEditing && isOriginallyPaid && !isTotalIncreased) return

      if (e.key === 'F7') {
        e.preventDefault()
        handleSubmitRef.current('CASH', 'PAID')
      } else if (e.key === 'F8') {
        if (docType === 'INVOICE') {
          e.preventDefault()
          handleUpiCheckoutRef.current()
        }
      } else if (e.key === 'F4') {
        e.preventDefault()
        if (docType === 'INVOICE') {
          setDocType('QUOTATION')
        } else {
          handleSubmitRef.current('CASH', 'UNPAID')
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [docType, editingDocId, paymentMode, grandTotal, isEditing, isOriginallyPaid, isTotalIncreased, qrAmountType])
}
